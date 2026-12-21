// People, part two: the crowd. People walk on a graph made from the map's
// roads: on the pavements of streets with them (never on the kerb stones),
// anywhere across a lane, Nakamise and the temple paths, the market street
// and Ueno Park's paths. They keep to their side, turn at junctions without
// crossing main roads, keep apart and pass each other, step aside and slow
// for the walker, and stop now and then to browse, read a phone or chat.
// Some ride city bicycles. How many walk where depends on the place and the
// light. Everyone within PEOPLE_RANGE of the walker is simulated on the CPU
// (cheap: positions, headings, phases) and drawn by people-body.js on the
// GPU, close, near, mid and far versions chosen per person by distance.
// The crowd at a place is made from seeds, so arriving there twice gives the
// same first view. Nobody blocks the walker: people are not obstacles. The
// close version, with fingers and the finest face and hair, is drawn within
// 4.5 m. The near one extends to 11 m, then the mid one to 24 m.
// The far figure takes a sixth of the mid one's triangles.

// Each step of the crowd runs these for everyone, so they make no garbage:
// a plain length (Math.hypot allocates in V8) and, for crowdPoint, an
// optional array to write into.
const crowdLen = (x, z) => Math.sqrt(x * x + z * z),
  crowdEmpty = (list) => (list.length = 0),
  crowdAt = [0, 0];
const PEOPLE_RANGE = 165,
  PEOPLE_CLOSE = 4.5,
  PEOPLE_NEAR = 11,
  PEOPLE_MID = 24,
  // How far past its band (and the band's fade) a level's list reaches: a
  // list is remade whenever life moves and each half metre the eye moves.
  PEOPLE_MARGIN = 2,
  PEOPLE_AGENTS = 280,
  PEOPLE_CAP = 470,
  PEOPLE_BIKES = 48;
const crowd = {
  ready: false,
  failed: false,
  nodes: null,
  edges: null,
  grid: null,
  agents: [],
  members: [],
  lods: [],
  bikeLods: [],
  shadow: null,
  local: null,
  mode: -1,
  at: [NaN, NaN],
  listAt: [NaN, NaN],
  cells: new Map(),
  frustum: null,
  matrix: null,
  pending: false,
  spawned: 0,
};
// Places with more people than their streets alone suggest: station fronts,
// the temple gate and the shopping streets. [x, z, radius, factor]
const crowdBusy = [
  [-25.6, -34.9, 95, 2.2],
  [-1086, 1482, 120, 2],
  [-1945, -40, 150, 1.6],
  [-1965, 420, 110, 1.4],
  [-756, -9, 160, 1.5],
  [-269, 738, 110, 1.3],
  [-1095, -1102, 110, 1.3],
  [-503, -2070, 110, 1.3],
  [196, -34, 120, 1.2],
];
const CROWD_STREET = 0,
  CROWD_LANE = 1,
  CROWD_TEMPLE = 2,
  CROWD_PARK = 3,
  CROWD_MARKET = 4;
const crowdMarket = (x, z) => Math.abs(x + 1980) < 30 && z > 0 && z < 420;
// What kind of walk a road segment is, and the band of offsets from its
// middle where people walk (both sides of a street: lo..hi on each).
function crowdKind(e) {
  const w = widths[e.k],
    x = e.mx,
    z = e.mz;
  if (!inside(x, z, data.border) || (typeof kerbWet === 'function' ? kerbWet(x, z) : false)) return (e.kind = -1);
  if (templeWay(x, z)) {
    e.kind = CROWD_TEMPLE;
    e.lo = 0;
    e.hi = z > -300 ? 2.5 : 6.5;
  } else if (pavedPath(x, z)) {
    e.kind = CROWD_PARK;
    e.lo = 0;
    e.hi = Math.max(0.8, w * 0.8 - 0.45);
  } else if (crowdMarket(x, z) && e.k <= 2) {
    e.kind = CROWD_MARKET;
    e.lo = Math.max(0.4, w / 2 - 1.7);
    e.hi = w / 2 + 1.2;
  } else if (e.k >= 2) {
    e.kind = CROWD_STREET;
    e.lo = w / 2 + 0.52;
    e.hi = w / 2 + 1.3;
  } else {
    e.kind = CROWD_LANE;
    e.lo = 0;
    e.hi = Math.max(0.5, w / 2 - 0.4);
  }
  return e.kind;
}
// People per metre of the segment, by day.
function crowdDensity(e) {
  const x = e.mx,
    z = e.mz;
  let d = [e.k >= 3 ? 0.12 : 0.07, 0.02, z > -300 ? 2 : 0.7, 0.3, 2.8][e.kind];
  if ((e.kind === CROWD_STREET || e.kind === CROWD_LANE) && shoppingArea(x, z)) d *= 2;
  for (const [bx, bz, r, f] of crowdBusy) if (crowdLen(x - bx, z - bz) < r) d *= f;
  return d;
}
// The light: fewer people at golden hour, far fewer at night but for the
// market and the izakaya streets; the temple grounds empty late at night.
function crowdLight(e, n) {
  if (n === 0) return 1;
  const shops = e.kind !== CROWD_TEMPLE && shoppingArea(e.mx, e.mz);
  if (n === 1) return e.kind === CROWD_MARKET ? 1 : e.kind === CROWD_TEMPLE ? 0.8 : 0.78;
  return e.kind === CROWD_MARKET ? 0.75 : e.kind === CROWD_TEMPLE ? (e.mz > -300 ? 0.14 : 0.05) : e.kind === CROWD_PARK ? 0.07 : shops ? 0.5 : e.kind === CROWD_LANE ? 0.3 : 0.27;
}
function crowdGraph() {
  const nodes = [],
    keyed = new Map(),
    edges = [],
    grid = new Map();
  const node = (x, z) => {
    const key = Math.round(x * 10) + ',' + Math.round(z * 10);
    let i = keyed.get(key);
    if (i === undefined) {
      i = nodes.length;
      keyed.set(key, i);
      nodes.push({ x, z, e: [] });
    }
    return i;
  };
  for (const [k, ...p] of data.roads)
    for (let i = 0; i + 3 < p.length; i += 2) {
      const a = node(p[i], p[i + 1]),
        b = node(p[i + 2], p[i + 3]),
        A = nodes[a],
        B = nodes[b],
        len = crowdLen(B.x - A.x, B.z - A.z);
      if (a === b || len < 0.6) continue;
      const e = { a, b, k, len, ux: (B.x - A.x) / len, uz: (B.z - A.z) / len, mx: (A.x + B.x) / 2, mz: (A.z + B.z) / 2, kind: 0, lo: 0, hi: 0, day: 0, p: p.slice(i, i + 4), seats: undefined };
      if (crowdKind(e) < 0) continue;
      e.day = crowdDensity(e);
      const id = edges.length;
      edges.push(e);
      A.e.push(id);
      B.e.push(id);
      const steps = Math.ceil(len / 16);
      const seen = new Set();
      for (let j = 0; j <= steps; j++) {
        const c = hash(A.x + ((B.x - A.x) * j) / steps, A.z + ((B.z - A.z) * j) / steps, 32);
        if (seen.has(c)) continue;
        seen.add(c);
        if (!grid.has(c)) grid.set(c, []);
        grid.get(c).push(id);
      }
    }
  Object.assign(crowd, { nodes, edges, grid });
}
// The point at s along edge e (in the direction of travel dir) at offset
// o, written into out when given.
function crowdPoint(e, dir, s, o, out) {
  const S = crowd.nodes[dir > 0 ? e.a : e.b],
    ux = e.ux * dir,
    uz = e.uz * dir,
    p = out || [0, 0];
  p[0] = S.x + ux * s + uz * o;
  p[1] = S.z + uz * s - ux * o;
  return p;
}
function crowdFloor(x, z) {
  return templeWay(x, z) ? 0.024 : -0.016;
}

// Looks. Colours seen in a Tokyo crowd: mostly black, navy, grey, white and
// beige, muted colours and the odd bright one. [hex, weight]
const crowdColours = {
  // Skin: East Asian tones, from fair to olive and tanned, and the tones of
  // visitors from everywhere (skinTourist).
  skin: [['#dbb59c', 6], ['#d3ad92', 7], ['#caa286', 6], ['#be9678', 4], ['#ae8769', 2], ['#e6c8b3', 1.2], ['#96674e', 0.5], ['#6b4733', 0.4], ['#4f3428', 0.2]],
  skinTourist: [['#dbb59c', 4], ['#d3ad92', 4], ['#caa286', 3], ['#e9cbb7', 3], ['#f0d6c6', 1.5], ['#be9678', 2], ['#9a6a4f', 1.2], ['#6b4733', 0.8], ['#4f3428', 0.6]],
  // Dyed browns, popular with the young: mostly cool, ashy ones, a few
  // warmer.
  dyed: [['#4a3a30', 4], ['#5a4637', 4], ['#6a5242', 3], ['#7a5f4a', 2], ['#5c3f2c', 1.5], ['#3e2f27', 2]],
  hair: [['#1a1411', 40], ['#221913', 24], ['#2f2119', 14], ['#45301f', 9], ['#5e4532', 4], ['#76573d', 1.5], ['#563c2b', 4], ['#654936', 3], ['#8b6b4f', 1], ['#a88560', 0.5], ['#4b2a26', 0.8]],
  grey: [['#85827d', 3], ['#9c9993', 3], ['#b3b0aa', 2], ['#5d5955', 2], ['#4a4744', 1]],
  top: [['#f1f0eb', 14], ['#e3dfd5', 6], ['#1c1c1e', 15], ['#38393c', 8], ['#88898b', 6], ['#bcbcb8', 5], ['#1f2a42', 9], ['#2c3b56', 3], ['#ccb999', 5], ['#ad8859', 3], ['#5d5f40', 3], ['#8e8365', 3], ['#4a6380', 4], ['#a8bdd4', 3], ['#5a4130', 3], ['#682a31', 2], ['#2e4939', 2], ['#d6a8a2', 2], ['#c3993b', 1], ['#b02b2a', 1], ['#2e5cae', 1], ['#d4732e', 1], ['#e6d8b6', 3]],
  bottom: [['#1a1a1c', 20], ['#21283a', 12], ['#38393d', 8], ['#77787a', 5], ['#c2b291', 7], ['#3b5170', 9], ['#2a3950', 6], ['#6c85a3', 3], ['#594535', 3], ['#e6e2d8', 2], ['#4a4b3a', 3]],
  skirt: [['#1a1a1c', 10], ['#23283a', 6], ['#c8b794', 6], ['#6e6961', 4], ['#58603f', 3], ['#6a4939', 3], ['#d5b5b0', 2], ['#b6ccbf', 1], ['#e8e3d7', 3]],
  coat: [['#1c1c1e', 10], ['#23283a', 8], ['#b6926a', 5], ['#5e5f62', 6], ['#c8b28e', 6], ['#4c4e3a', 3], ['#594233', 3], ['#8a8e92', 3]],
  suit: [['#2c2e32', 10], ['#212739', 10], ['#18191b', 6], ['#54575c', 4]],
  shoes: [['#151515', 30], ['#2d2118', 12], ['#ebeae5', 18], ['#898987', 5], ['#c6b598', 4], ['#3a4357', 3]],
  bag: [['#151517', 20], ['#4a3325', 10], ['#c7b593', 8], ['#23283a', 5], ['#b38a5d', 6], ['#e8e6df', 5], ['#6c6e71', 4], ['#792d2d', 2]],
  kimono: [['#2a3a6a', 6], ['#1f2740', 4], ['#c97f94', 5], ['#a7322f', 4], ['#8d7bb0', 3], ['#e8e2d4', 4], ['#4e7a5a', 3], ['#d9b44f', 2], ['#3f6c8c', 3]],
  obi: [['#c53b2e', 5], ['#e0b84a', 5], ['#f0ece0', 3], ['#2a2a40', 3], ['#d77a9a', 3]],
  bright: [['#d4442f', 2], ['#2f6fd0', 2], ['#e8c43a', 1], ['#3fa36a', 1], ['#e2e2e2', 1], ['#ff7a3c', 1]],
  parasol: [['#151517', 4], ['#f0eee8', 3], ['#c8b896', 2], ['#3b4a6a', 1]],
  // Winter: wool coats, overcoats over suits, down jackets, elders' quilted
  // jackets and coats, children's puffers; knits and shirts beneath;
  // scarves, knit hats, children's hats and mittens; trolleys, suitcases.
  wool: [['#1c1c1e', 12], ['#23283a', 9], ['#3a3b3f', 6], ['#5e5f62', 4], ['#8a8e92', 2], ['#b6926a', 6], ['#c8b28e', 5], ['#9b7b5a', 3], ['#594233', 3], ['#4c4e3a', 3], ['#e6e0d4', 2], ['#6e2e33', 1.5], ['#2e3b33', 1.5]],
  overcoat: [['#1c1c1e', 10], ['#23283a', 8], ['#3a3b3f', 6], ['#5e5f62', 3], ['#b6926a', 2], ['#594233', 1.5]],
  down: [['#141416', 18], ['#1f2537', 8], ['#3b3c3e', 4], ['#5c5a45', 3], ['#c4b493', 3], ['#e9e6de', 2], ['#7a1f24', 1], ['#c9a13a', 0.6], ['#2a4a7a', 1], ['#40513f', 1.5], ['#8a8e92', 1]],
  elder: [['#6e655c', 3], ['#a29482', 3], ['#3f4652', 3], ['#5c4a3e', 3], ['#8a6e7a', 2], ['#4a5a4e', 2], ['#c4b8a4', 2], ['#2a2b30', 2], ['#7a5a6a', 1]],
  child: [['#c8392e', 3], ['#2c5fae', 3], ['#e6b52e', 2], ['#e47fa0', 3], ['#3f8a5a', 2], ['#1d2a4a', 3], ['#ece9e2', 1], ['#7b5ea8', 1.5], ['#e07a3a', 1]],
  knit: [['#e9e4d8', 6], ['#c9b79a', 4], ['#7d7f84', 4], ['#2b2c30', 5], ['#5b4636', 3], ['#7a2c30', 2], ['#2e4a3c', 2], ['#3f4a66', 3], ['#d8c9a6', 3], ['#a9a39a', 2]],
  shirt: [['#f2f2ef', 10], ['#dfe8f2', 5], ['#e9e7e0', 3], ['#c9d6e6', 1]],
  scarf: [['#1c1c1e', 5], ['#5e5f62', 4], ['#9a9a96', 3], ['#e5e0d5', 3], ['#7a2a2e', 3], ['#2a3350', 3], ['#b8946a', 3], ['#c9b48a', 2], ['#3c5a46', 2], ['#c44a3a', 1], ['#d9a73a', 1], ['#8a6e8a', 1]],
  hat: [['#1c1c1e', 6], ['#5e5f62', 3], ['#e5e0d5', 3], ['#7a2a2e', 2], ['#2a3350', 3], ['#b8946a', 2], ['#3c5a46', 2], ['#c9b48a', 2]],
  childHat: [['#e5e0d5', 3], ['#c8392e', 2], ['#e47fa0', 2], ['#2c5fae', 2], ['#e6b52e', 2], ['#1d2a4a', 2], ['#7a8a96', 1]],
  trolley: [['#2a2b30', 3], ['#4a3a4e', 2], ['#3f4652', 2], ['#6e2e33', 2], ['#5c4a3e', 2], ['#2e3b33', 1]],
  suitcase: [['#1a1a1c', 5], ['#3a3d42', 3], ['#b9bcc0', 3], ['#1f2a44', 2], ['#7a2a2e', 1], ['#c9b48a', 1], ['#2f6a8a', 1], ['#d8d4cc', 1]],
  frame: [['#e9e8e3', 6], ['#c9cbcd', 5], ['#18191b', 5], ['#2a3a5c', 3], ['#7a2a2a', 2], ['#b9d4c8', 2], ['#e8d9a8', 1], ['#d9b8bd', 1], ['#5d6b4a', 1]],
};
const crowdHex = (h) => parseInt(h.slice(1), 16);
function crowdPickIndex(rnd, list) {
  let total = 0;
  for (const c of list) total += c[1];
  let r = rnd() * total;
  for (let i = 0; i < list.length; i++) if ((r -= list[i][1]) <= 0) return i;
  return 0;
}
const crowdPick = (rnd, list) => crowdHex(list[crowdPickIndex(rnd, list)][0]);
const crowdGauss = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 1.41;
const Z_BIT = (z) => 1 << z;
// One person's looks: 28 floats (body, style, look, colours A and B, extra,
// winter wear) and the speed they like to walk. kind: 'adult', 'child',
// 'elder', 'student', 'worker', 'commuter', 'tourist', 'jogger', 'rider'.
// December in Tokyo: coats and down jackets, mostly dark, scarves, knit
// hats, gloves; at night (n 2, the streets wet) umbrellas, many of them
// clear vinyl.
function crowdLook(rnd, kind, place, n, out, at) {
  const Z = PEOPLE_ZONES,
    F3 = PEOPLE_F3;
  const fem = kind === 'worker' ? rnd() < 0.15 : kind === 'jogger' ? rnd() < 0.4 : rnd() < 0.52;
  let H = fem ? 1.585 + 0.055 * crowdGauss(rnd) : 1.71 + 0.06 * crowdGauss(rnd),
    build = 1 + 0.07 * crowdGauss(rnd),
    stoop = rnd() * 0.025,
    head = 1,
    speed = 1.15 + rnd() * 0.32;
  if (kind === 'elder') {
    H -= 0.045;
    build += 0.04;
    stoop = 0.06 + rnd() * 0.12;
    speed = 0.75 + rnd() * 0.3;
  }
  if (kind === 'child') {
    H = 1.05 + rnd() * 0.38;
    build = 0.95 + rnd() * 0.06;
    head = 1 + (1.62 - H) * 0.42;
    speed = 1.2 + rnd() * 0.3;
  }
  if (kind === 'student') {
    H -= 0.01;
    speed = 1.2 + rnd() * 0.3;
  }
  if (kind === 'commuter' || kind === 'worker') speed = 1.32 + rnd() * 0.28;
  if (kind === 'tourist') speed = 0.95 + rnd() * 0.3;
  if (kind === 'jogger') speed = 2.5 + rnd() * 0.6;
  H = clamp(H, kind === 'child' ? 1 : 1.48, 1.88);
  let flags = 0,
    skirtHem = 0.47,
    legHem = 0.07,
    sleeve = 0.84,
    topHem = rnd() < 0.5 ? 0.9 : 0.98,
    flare = 0.3;
  const C = crowdColours;
  let skin = crowdPick(rnd, kind === 'tourist' ? C.skinTourist : C.skin),
    hair = kind === 'elder' ? crowdPick(rnd, rnd() < 0.75 ? C.grey : C.hair) : crowdPick(rnd, C.hair),
    top = crowdPick(rnd, C.top),
    bottom = crowdPick(rnd, C.bottom),
    shoes = crowdPick(rnd, C.shoes),
    bag = crowdPick(rnd, C.bag),
    accent = crowdPick(rnd, C.bag),
    legwear = skin,
    inner = crowdPick(rnd, C.knit),
    scarf = crowdPick(rnd, C.scarf),
    hat = crowdPick(rnd, C.hat);
  // Winter wear (PEOPLE_F3): the outer layer and its front, a tie, gloves,
  // boots, a check, hands in pockets, fur on a hood, and the things worn
  // or carried (bits of zones 20 and up).
  let outer = 0,
    front = 0,
    f3 = 0,
    tk = -1,
    pleats = false;
  const wear = (z) => (f3 |= 1 << (z - 8));
  // A skirt takes the accent colour; the legs under it are in tights (most,
  // in winter) or bare with socks.
  const skirt = (hem, f, colour) => {
    flags |= Z_BIT(Z.skirt);
    skirtHem = hem;
    flare = f;
    accent = colour ?? crowdPick(rnd, C.skirt);
    if (rnd() < 0.7) {
      bottom = legwear = crowdHex(rnd() < 0.7 ? '#1b1b1d' : rnd() < 0.5 ? '#3a3330' : '#b89c84');
      legHem = 0.95;
    } else {
      bottom = skin;
      legHem = 0.1;
      legwear = rnd() < 0.5 ? skin : crowdHex(rnd() < 0.6 ? '#e9e7e2' : '#1b1b1d');
    }
  };
  // A coat long enough to need its own skirt (to the knee or below): over a
  // skirt it hides it, the tights showing below.
  const longCoat = (hem) => {
    if (flags & Z_BIT(Z.skirt) && skirtHem > 0) {
      if (legHem < 0.9) (bottom = legwear = crowdHex('#1b1b1d')), (legHem = 0.95);
    }
    flags |= Z_BIT(Z.skirt);
    skirtHem = -hem;
    flare = 0.16 + rnd() * 0.1;
    topHem = 0.8;
  };
  const coat = (kindOf, list) => {
    outer = kindOf;
    top = crowdPick(rnd, list);
    topHem = skirtHem < 0 ? 0.8 : 0.86 + rnd() * 0.04;
  };
  // Hair.
  if (fem && kind !== 'jogger') {
    const r = rnd();
    // Elders mostly short, or a bun; rarely long hair.
    if (kind === 'elder') flags |= r < 0.35 ? Z_BIT(Z.bob) : r < 0.4 ? Z_BIT(Z.long) : r < 0.6 ? Z_BIT(Z.bun) : 0;
    else flags |= r < 0.35 ? Z_BIT(Z.bob) : r < 0.63 ? Z_BIT(Z.long) : r < 0.78 ? Z_BIT(Z.bun) : r < 0.9 ? Z_BIT(Z.tail) : 0;
    if (rnd() < 0.7) flags |= 4;
  } else if (fem) flags |= Z_BIT(Z.tail);
  else if (rnd() < (kind === 'elder' ? 0.05 : 0.3)) flags |= 4;
  // Clothes by kind.
  if (kind === 'commuter') {
    // A dark suit, white or pale blue shirt and a tie; over it an overcoat
    // (most), a down jacket, or nothing.
    const suit = crowdPick(rnd, C.suit),
      r = rnd();
    top = bottom = suit;
    topHem = 0.84;
    tk = 3;
    inner = crowdPick(rnd, C.shirt);
    shoes = crowdHex(rnd() < 0.8 ? '#141414' : '#2d2118');
    if (fem && rnd() < 0.45) skirt(0.45, 0.12, suit);
    if (r < 0.62) {
      coat(1, C.overcoat);
      if (rnd() < 0.75) longCoat(0.48 + rnd() * 0.1);
      front = 1;
      if (!fem) wear(Z.collar);
    } else if (r < 0.8) {
      coat(2, C.down);
      front = 3;
      topHem = 0.84;
    } else {
      outer = 3;
      front = 1;
    }
    if (!fem && front === 1 && rnd() < 0.85) f3 |= (1 << F3.tie) | (Math.floor(rnd() * 4) << F3.tieColour);
    if (rnd() < 0.4) wear(Z.scarf);
    if (rnd() < 0.15) f3 |= 1 << F3.gloves;
    if (fem && rnd() < 0.3) f3 |= 1 << F3.boots;
    if (rnd() < 0.5) flags |= Z_BIT(Z.handBag), (bag = crowdHex(rnd() < 0.7 ? '#141416' : '#3b2a20'));
    else if (rnd() < 0.6) flags |= Z_BIT(Z.shoulderBag) | (1 << 22), (bag = crowdHex('#151517'));
  } else if (kind === 'student') {
    // A school uniform: a navy or black blazer over a shirt with a tie or
    // ribbon, grey or check skirt or trousers, loafers; a duffle or a dark
    // coat over it, a scarf.
    const blazer = crowdHex(rnd() < 0.7 ? '#1e2233' : '#22201f');
    top = blazer;
    bottom = crowdHex(rnd() < 0.6 ? '#3f4249' : '#24283a');
    topHem = 0.86;
    tk = 3;
    inner = crowdHex('#eeeeea');
    outer = 3;
    front = 1;
    f3 |= (1 << F3.tie) | ((rnd() < 0.5 ? 0 : 1) << F3.tieColour);
    shoes = crowdHex(rnd() < 0.7 ? '#1b1512' : '#3a2a1e');
    if (fem) {
      skirt(0.55, 0.42, crowdHex(rnd() < 0.5 ? '#3f4249' : rnd() < 0.5 ? '#24283a' : '#4a3f3a'));
      pleats = true;
      if (legHem < 0.9) (bottom = skin), (legwear = crowdHex(rnd() < 0.7 ? '#1f2333' : '#e9e7e2')), (legHem = 0.42);
    }
    if (rnd() < 0.6) {
      // Winter: a navy duffle or dark coat, or a black down jacket.
      if (rnd() < 0.65) {
        coat(1, [['#1d2236', 6], ['#1c1c1e', 3], ['#5a4a3a', 1], ['#c8b28e', 1]]);
        front = rnd() < 0.6 ? 0 : 2;
        inner = blazer;
        if (rnd() < 0.5) wear(Z.hood);
      } else {
        coat(2, [['#141416', 6], ['#1f2537', 2], ['#3b3c3e', 1]]);
        front = 3;
      }
      topHem = 0.84;
    }
    if (rnd() < 0.7) {
      wear(Z.scarf);
      if (rnd() < 0.5) wear(Z.scarfEnds);
      if (fem && rnd() < 0.45) f3 |= 1 << F3.check;
    }
    if (rnd() < 0.2) f3 |= 1 << F3.gloves;
    if (rnd() < 0.6) flags |= Z_BIT(Z.shoulderBag) | (1 << 22), (bag = crowdHex('#1c1f2b'));
    else flags |= Z_BIT(Z.backpack) | (1 << 23), (bag = crowdHex('#1a1a1c'));
  } else if (kind === 'worker') {
    // A padded work jacket over the uniform, a cap.
    const uniform = crowdHex(['#4b5a4a', '#273047', '#5d6670', '#3b3f45'][Math.floor(rnd() * 4)]);
    top = bottom = uniform;
    topHem = 0.9;
    accent = uniform;
    flags |= Z_BIT(Z.cap);
    shoes = crowdHex('#1c1c1c');
    tk = rnd() < 0.6 ? 2 : 0;
    if (rnd() < 0.7) (outer = 2), (front = 3), (top = rnd() < 0.5 ? uniform : crowdHex('#1c1d22'));
    if (rnd() < 0.5) f3 |= 1 << F3.gloves;
  } else if (kind === 'jogger') {
    top = crowdPick(rnd, rnd() < 0.5 ? C.bright : C.top);
    bottom = crowdHex('#151517');
    legHem = 0.07;
    legwear = crowdHex('#151517');
    shoes = crowdPick(rnd, [['#ebeae5', 4], ['#2a2a2c', 2], ['#3b6fd0', 1], ['#d84a32', 1]]);
    topHem = 0.92;
    tk = 2;
    if (rnd() < 0.3) wear(Z.beanie);
    if (rnd() < 0.3) f3 |= 1 << F3.gloves;
  } else if (kind === 'child') {
    // A bright puffer zipped up (or a duffle), a knit hat with a bobble,
    // mittens; schoolchildren with a randoseru.
    top = crowdPick(rnd, C.child);
    bottom = crowdPick(rnd, C.bottom);
    inner = crowdPick(rnd, C.knit);
    if (fem && rnd() < 0.35) skirt(0.58, 0.45, crowdPick(rnd, C.skirt));
    shoes = crowdPick(rnd, [['#ebeae5', 3], ['#e05a4a', 1], ['#2d5fb0', 1], ['#1c1c1c', 1], ['#e891a8', 1]]);
    if (rnd() < 0.78) {
      outer = 2;
      front = 3;
      topHem = 0.84;
      if (rnd() < 0.4) wear(Z.hood), rnd() < 0.4 && (f3 |= 1 << F3.fur);
    } else {
      outer = 1;
      front = 0;
      top = crowdPick(rnd, [['#1d2236', 3], ['#b6926a', 2], ['#8a2a2e', 2], ['#c8b28e', 1]]);
      topHem = 0.84;
      wear(Z.hood);
    }
    hat = crowdPick(rnd, C.childHat);
    if (rnd() < 0.5) {
      wear(Z.beanie);
      if (rnd() < 0.7) wear(Z.bobble);
    }
    if (rnd() < 0.45) f3 |= 1 << F3.gloves;
    if (rnd() < 0.25) wear(Z.scarf);
    if (rnd() < 0.3) f3 |= 1 << F3.boots;
    if (H > 1.18 && rnd() < 0.4) flags |= Z_BIT(Z.backpack) | (1 << 23), (bag = crowdPick(rnd, [['#1a1a1c', 3], ['#9b2423', 3], ['#5a3a2a', 2], ['#c99aa6', 1], ['#2b4a7a', 1]]));
  } else {
    // Adults, elders and visitors.
    const r = rnd();
    if (fem && r < 0.3) skirt([0.32, 0.25, 0.17, 0.47][Math.floor(rnd() * 4)], 0.18 + rnd() * 0.3, crowdPick(rnd, C.skirt));
    else if (fem && r < 0.36) {
      // A dress: the skirt takes the top's colour.
      skirt([0.5, 0.36, 0.2][Math.floor(rnd() * 3)], 0.2 + rnd() * 0.25);
      skirtHem = -skirtHem;
      topHem = 0.6;
    }
    const dress = skirtHem < 0;
    // The layer under the coat.
    const ri = rnd();
    tk = ri < 0.5 ? 1 : ri < 0.75 ? 3 : 0;
    inner = tk === 3 ? crowdPick(rnd, C.shirt) : crowdPick(rnd, C.knit);
    if (kind === 'elder') {
      // Quilted jackets and wool coats in muted colours; a flat cap or a
      // knit hat.
      if (rnd() < 0.55) coat(2, C.elder), (front = rnd() < 0.8 ? 3 : 2);
      else {
        coat(1, C.elder);
        front = rnd() < 0.6 ? 0 : 2;
        if (fem && !dress && rnd() < 0.4) longCoat(0.45 + rnd() * 0.1);
        if (rnd() < 0.5) wear(Z.collar);
      }
      if (!fem && rnd() < 0.35) flags |= Z_BIT(Z.cap), (accent = crowdPick(rnd, [['#c8b896', 2], ['#5a5752', 2], ['#2b2d33', 1], ['#e8e4da', 1], ['#6b5646', 1]]));
      else if (rnd() < 0.3) wear(Z.beanie);
      if (rnd() < 0.4) wear(Z.scarf);
      if (rnd() < 0.2) f3 |= 1 << F3.gloves;
    } else if (rnd() < 0.92) {
      const ro = rnd();
      if (ro < 0.42) {
        // A wool coat: open over a knit, closed, or with its lapels.
        coat(1, C.wool);
        front = rnd() < 0.45 ? 0 : rnd() < 0.7 ? 2 : 1;
        if (!dress && rnd() < (fem ? 0.65 : 0.45)) longCoat(0.42 + rnd() * 0.18);
        if (rnd() < 0.4) wear(Z.collar);
      } else if (ro < 0.85) {
        // A down jacket, long on many women.
        coat(2, C.down);
        front = rnd() < 0.82 ? 3 : 2;
        if (fem && !dress && rnd() < 0.35) longCoat(0.36 + rnd() * 0.16);
        if (rnd() < 0.35) wear(Z.hood), rnd() < 0.45 && (f3 |= 1 << F3.fur);
      } else {
        // A jacket: tailored, or a blouson zipped up.
        if (rnd() < 0.5) (outer = 3), (front = 2), (top = crowdPick(rnd, C.wool));
        else (tk = 2), (top = crowdPick(rnd, C.down)), (inner = top);
      }
    } else top = inner;
    if (kind !== 'elder') {
      if (rnd() < 0.45) {
        wear(Z.scarf);
        if (rnd() < 0.4) wear(Z.scarfEnds);
        if (rnd() < 0.25) f3 |= 1 << F3.check;
      }
      if (rnd() < (kind === 'tourist' ? 0.25 : 0.12)) {
        wear(Z.beanie);
        if (rnd() < 0.2) wear(Z.bobble);
      }
      if (rnd() < 0.12) f3 |= 1 << F3.gloves;
    }
    if (fem && rnd() < 0.4) (f3 |= 1 << F3.boots), (shoes = crowdHex(rnd() < 0.6 ? '#151515' : rnd() < 0.6 ? '#4a3325' : '#8a7158'));
    else if (!fem && rnd() < 0.1) f3 |= 1 << F3.boots;
    if (place === CROWD_TEMPLE && kind === 'tourist' && n === 0 && rnd() < 0.1) {
      // Rented kimono at the temple, a shawl over it.
      top = crowdPick(rnd, C.kimono);
      accent = crowdPick(rnd, C.obi);
      flags |= Z_BIT(Z.skirt) | Z_BIT(Z.sleeve) | Z_BIT(Z.obi) | (1 << 21);
      flags &= ~(Z_BIT(Z.bob) | Z_BIT(Z.long) | Z_BIT(Z.tail));
      if (fem) flags |= Z_BIT(Z.bun);
      skirtHem = -0.07;
      flare = 0.04;
      topHem = 0.6;
      legHem = 0.95;
      shoes = crowdHex(rnd() < 0.5 ? '#b08a5a' : '#ece9e2');
      speed *= 0.85;
      outer = front = 0;
      f3 &= (1 << (Z.scarf - 8)) | (1 << F3.check);
      tk = 0;
    }
    const bagRoll = rnd();
    if (!(flags & Z_BIT(Z.obi))) {
      if (bagRoll < (kind === 'tourist' ? 0.3 : 0.14)) flags |= Z_BIT(Z.backpack) | (1 << 23);
      else if (bagRoll < 0.45) flags |= Z_BIT(Z.shoulderBag) | (1 << 22) | (rnd() < 0.5 ? 1 << 20 : 0);
      else if (bagRoll < 0.62) flags |= Z_BIT(Z.handBag);
    }
    // Things carried: a stick, a walker or a shopping trolley; a camera, a
    // suitcase on the streets.
    if (kind === 'elder') {
      const rc = rnd();
      if (rc < 0.12) wear(Z.stick), (speed *= 0.85);
      else if (fem && rc < 0.28 && place !== CROWD_TEMPLE) wear(Z.walker), (flags &= ~Z_BIT(Z.handBag)), (bag = crowdPick(rnd, C.trolley)), (speed = 0.55 + rnd() * 0.2);
      else if (rc < 0.4 && place !== CROWD_TEMPLE) {
        wear(Z.suitcase);
        bag = crowdPick(rnd, C.trolley);
        if (rnd() < 0.6) f3 |= 1 << F3.check;
        flags &= ~Z_BIT(Z.handBag);
        speed *= 0.9;
      }
    }
    if (kind === 'tourist') {
      if (rnd() < 0.3) wear(Z.camera);
      if ((place === CROWD_STREET || place === CROWD_LANE) && rnd() < 0.14) {
        wear(Z.suitcase);
        bag = crowdPick(rnd, C.suitcase);
        flags &= ~Z_BIT(Z.handBag);
        f3 &= ~(1 << F3.check);
      }
    }
  }
  if (kind === 'rider') flags &= ~(Z_BIT(Z.handBag) | Z_BIT(Z.umbrella));
  // Hands in the coat's pockets, as a habit.
  if (outer && kind !== 'child' && rnd() < 0.22) f3 |= 1 << F3.pockets;
  // Masks.
  if (kind !== 'jogger' && rnd() < (kind === 'elder' ? 0.3 : kind === 'commuter' ? 0.24 : kind === 'tourist' ? 0.07 : 0.16)) flags |= rnd() < 0.72 ? 1 : rnd() < 0.6 ? 3 : 2;
  const look = rnd();
  // Fabrics and small things (PEOPLE_F2 in people-body.js), drawn after
  // the rest so a seed keeps its colours: the top (T-shirt, knit, jacket,
  // shirt) and trousers (twill, denim, suit wool, sportswear) by kind and
  // colour, where the hair parts, eyelids, stubble, leather shoes, bare legs.
  const F = PEOPLE_F2,
    blue = ((bottom & 255) > ((bottom >> 16) & 255) + 18) && rnd() < 0.85;
  let bk = blue ? 1 : 0,
    f2 = 0;
  if (kind === 'commuter' || kind === 'student') bk = 2;
  else if (kind === 'worker' || kind === 'jogger') bk = 3;
  else if (kind === 'child') tk = tk < 0 ? (rnd() < 0.6 ? 0 : 1) : tk;
  else if (!blue && ((bottom >> 16) & 255) < 70 && rnd() < 0.4) bk = 2;
  if (tk < 0) tk = rnd() < 0.5 ? 1 : 0;
  const part = rnd();
  f2 |= tk | (bk << F.bottom) | (part < 0.3 ? 1 << F.partMiddle : part < 0.62 ? 1 << F.partRight : 0) | (pleats ? 1 << F.pleats : 0);
  if (rnd() < 0.45) f2 |= 1 << F.lid;
  if (!fem && kind !== 'child' && kind !== 'student' && rnd() < 0.28) f2 |= 1 << F.stubble;
  const darkShoes = ((shoes >> 16) & 255) < 60;
  if (kind === 'commuter' || f3 & (1 << F3.boots) || (darkShoes && rnd() < (kind === 'student' ? 0.8 : kind === 'elder' ? 0.6 : 0.4))) f2 |= 1 << F.leather;
  if (legwear === skin) f2 |= 1 << F.bare;
  // The day's weather in this light (weatherUmbrellas in weather.js) says
  // how many carry an umbrella, [open, open or furled]: in the rain most
  // walk under one (a clear one from a convenience store, often) and a few
  // carry one furled; in a drizzle about half open theirs; after the rain or
  // under a grey sky some carry one furled; on a dry day or night (null)
  // hardly anyone does.
  const busy = f3 & ((1 << (Z.walker - 8)) | (1 << (Z.suitcase - 8)) | (1 << (Z.stick - 8))),
    rainy = typeof weatherUmbrellas === 'function' ? weatherUmbrellas(n) : n === 2 ? [0.78, 0.86] : null;
  if (rainy && kind !== 'rider' && kind !== 'child' && kind !== 'jogger' && !busy && !(flags & Z_BIT(Z.obi))) {
    const ru = rnd();
    if (ru < rainy[0]) {
      flags |= Z_BIT(Z.umbrella);
      f2 |= (1 + crowdPickIndex(rnd, PEOPLE_UMBRELLAS)) << F.umbrella;
    } else if (ru < rainy[1]) wear(Z.folded), (accent = crowdPick(rnd, [['#151517', 4], ['#23283a', 2], ['#5a1f2a', 1], ['#3a3c40', 2]]));
  } else if (!rainy && kind !== 'rider' && kind !== 'child' && kind !== 'jogger' && !busy && rnd() < 0.04) wear(Z.folded), (accent = crowdPick(rnd, [['#151517', 4], ['#23283a', 2], ['#5a1f2a', 1], ['#3a3c40', 2]]));
  if (flags & Z_BIT(Z.umbrella)) f3 &= ~(1 << F3.pockets);
  // A scarf wound up high leaves no room for a turned-up collar.
  if (f3 & (1 << (Z.scarf - 8))) f3 &= ~(1 << (Z.collar - 8));
  if (!outer) f3 &= ~((1 << F3.pockets) | (1 << (Z.hood - 8)) | (1 << (Z.collar - 8)));
  f3 |= outer | (front << F3.front);
  // Something in the right hand (PEOPLE_F2 item), from the look so the seed
  // keeps the rest: a paper shopping bag, most at the market and the
  // temple's shops; a coffee cup, mostly by day on the way to work or school.
  const hands = busy | (f3 & (1 << (Z.folded - 8)));
  if (kind !== 'child' && kind !== 'rider' && kind !== 'jogger' && !hands && !(flags & (Z_BIT(Z.umbrella) | Z_BIT(Z.obi)))) {
    const ri = (look * 7919.31) % 1,
      shop = place === CROWD_MARKET ? 0.24 : place === CROWD_TEMPLE ? 0.15 : place === CROWD_LANE ? 0.08 : 0.07,
      cup = (kind === 'commuter' || kind === 'student' || kind === 'worker' ? 0.1 : kind === 'elder' ? 0.015 : 0.05) * (n === 2 ? 0.4 : 1);
    if (ri < shop) f2 |= 1 << F.item;
    else if (ri < shop + cup) f2 |= 2 << F.item;
  }
  // The face's age, make-up, permed or balding hair, dyed browns and grey
  // coming in, and the build (slim, average or heavy), from the look so the
  // seed keeps the rest (PEOPLE_F2).
  const h1 = (look * 4723.17) % 1,
    h2 = (look * 9127.71) % 1,
    h3 = (look * 1361.37) % 1,
    h4 = (look * 7753.13) % 1,
    age = kind === 'elder' ? 2 : kind === 'child' || kind === 'student' ? 0 : kind === 'jogger' ? (h1 < 0.7 ? 0 : 1) : h1 < 0.42 ? 0 : h1 < 0.88 ? 1 : 2;
  f2 |= age << F.age;
  if (fem && kind !== 'child' && age < 2 && h2 < (kind === 'student' ? 0.12 : 0.62)) f2 |= 1 << F.makeup;
  if (fem && age === 2 && h3 < 0.6) f2 |= 1 << F.curl;
  if (!fem && kind !== 'child' && age >= 1 && h3 < (age === 2 ? 0.45 : 0.14)) f2 |= 1 << F.bald;
  if (age === 0 && kind !== 'child' && kind !== 'student' && h3 > (fem ? 0.6 : 0.85)) hair = crowdHex(C.dyed[Math.floor(h2 * C.dyed.length)][0]);
  else if (age === 1 && h3 > 0.86 && kind !== 'elder') hair = crowdHex(h2 < 0.5 ? '#4f4b47' : '#3e3a36');
  if (kind !== 'child') {
    if (h4 < (kind === 'elder' ? 0.3 : kind === 'commuter' || kind === 'worker' ? 0.22 : 0.16)) (build += 0.13 + 0.06 * h2), (f2 |= 1 << F.heavy);
    else if (h4 > (fem ? 0.72 : 0.82)) build -= 0.05 + 0.03 * h2;
  }
  const morph = (k) => clamp(crowdGauss(rnd) * 0.55 * k, -1, 1);
  out.set([H, build, fem ? 1 : kind === 'child' ? 0.15 : 0, head, flags, skirtHem, legHem, sleeve, topHem, flare, stoop, look, skin, hair, top, bottom, shoes, bag, accent, legwear, f2, kind === 'child' ? -0.6 : morph(1), morph(1), 0, inner, scarf, hat, f3], at);
  return speed;
}
// Who walks here, by place and light.
function crowdKindOf(rnd, place, n, x, z) {
  const r = rnd();
  if (place === CROWD_TEMPLE) return r < 0.62 ? 'tourist' : r < 0.82 ? 'adult' : r < 0.94 ? 'elder' : 'student';
  if (place === CROWD_PARK) return n === 0 && r < 0.08 ? 'jogger' : r < 0.55 ? 'adult' : r < 0.72 ? 'tourist' : r < 0.9 ? 'elder' : 'student';
  if (place === CROWD_MARKET) return r < 0.55 ? 'adult' : r < 0.75 ? 'tourist' : r < 0.88 ? 'elder' : r < 0.95 ? 'commuter' : 'worker';
  if (place === CROWD_LANE) return r < 0.4 ? 'adult' : r < 0.66 ? 'elder' : r < 0.8 && n === 0 ? 'student' : r < 0.88 ? 'worker' : 'adult';
  const station = crowdBusy.slice(1, 4).some(([bx, bz, rr]) => crowdLen(x - bx, z - bz) < rr);
  if (n === 2) return r < 0.5 ? 'adult' : r < 0.82 ? 'commuter' : r < 0.92 ? 'worker' : 'elder';
  return r < 0.42 ? 'adult' : r < (station ? 0.72 : 0.6) ? 'commuter' : r < 0.74 ? 'elder' : r < 0.86 ? 'student' : r < 0.92 ? 'worker' : 'tourist';
}
// The stride (both steps) for a person of height H at speed v, in metres,
// as the figure's shader takes it; and each person's own longer or shorter
// stride, from their look (pStrideK in people-body.js).
const crowdStride = (H, v, kimono) => H * (0.5 + 0.26 * v) * (kimono ? 0.66 : 1);
const crowdStrideK = (look) => 0.93 + 0.14 * ((look * 13.7) % 1);

// Meshes: four levels of the figure, two of the bicycle, and the shade
// under everyone, each instanced from its own list.
function crowdReady() {
  if (crowd.ready) return true;
  if (crowd.failed || typeof T === 'undefined' || !renderer || !data.roads) return false;
  try {
    crowdGraph();
  } catch (e) {
    crowd.failed = true;
    console.warn('people: no walk graph', e);
    return false;
  }
  const renderCap = PEOPLE_CAP + market.people.length + 18;
  // Pose once per simulation step. Each eye can see a different set of
  // people, at different distances, even when the player is standing still.
  const poses = (cap, stride) => ({ cap, stride, count: 0, buffer: { array: new Float32Array(cap * stride) } });
  crowd.poses = poses(renderCap, 40);
  crowd.cycles = poses(PEOPLE_BIKES + 1, 8);
  crowd.bounds = new T.Sphere(new T.Vector3(), 1.6);
  crowd.bands = [[0, PEOPLE_CLOSE], [PEOPLE_CLOSE, PEOPLE_NEAR], [PEOPLE_NEAR, PEOPLE_MID], [PEOPLE_MID, PEOPLE_RANGE]];
  crowd.lods = crowd.bands.map(([a, b], level) => crowdMesh(peopleBody(level), peopleMaterial(level), a, b, renderCap, 40, [
    ['pMove', 0], ['pGait', 4], ['pBody', 8], ['pStyle', 12], ['pLook', 16], ['pColA', 20], ['pColB', 24], ['pExtra', 28], ['pWear', 32], ['pAct', 36],
  ]));
  crowd.bikeLods = [[0, 42], [42, PEOPLE_RANGE]].map(([a, b], lod) =>
    crowdMesh(typeof bicycleRidden === 'function' ? bicycleRidden(lod) : peopleBikeBody(lod), peopleBikeMaterial(), a, b, PEOPLE_BIKES + 1, 8, [['bMove', 0], ['bGait', 4]]),
  );
  const quad = new T.BufferGeometry();
  quad.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  quad.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  quad.setIndex([0, 2, 1, 0, 3, 2]);
  crowd.shadow = crowdMesh(quad, peopleShadowMaterial(), 0, PEOPLE_RANGE, renderCap + PEOPLE_BIKES, 8, [['sMove', 0], ['sSize', 4]]);
  crowd.shadow.renderOrder = 2;
  crowd.meshes = [...crowd.lods, ...crowd.bikeLods, crowd.shadow];
  // Sun shadows from the same list (people-body.js).
  {
    const g = new T.InstancedBufferGeometry();
    for (const [k, v] of Object.entries(crowd.shadow.geometry.attributes)) g.setAttribute(k, v);
    g.setIndex(crowd.shadow.geometry.index);
    g.instanceCount = 0;
    const sunMesh = new T.Mesh(g, peopleSunMaterial());
    Object.assign(sunMesh, { frustumCulled: false, visible: false, receiveShadow: true, castShadow: false, renderOrder: 2 });
    scene.add(sunMesh);
    crowd.sun = sunMesh;
  }
  // Before each render of the main view, ahead of three's culling: a light
  // change makes a new crowd for the new light, and once the eye has moved
  // the lists follow it (with life asleep nothing else would).
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, view, target) {
    before.call(this, r, s, view, target);
    if (!crowd.local) return;
    if (view === camera) {
      if (typeof shadowAim === 'function') crowd.sun.material.userData.sun.value.set(...shadowAim()).normalize();
      if (crowd.mode !== mode) peopleStream(true);
      else if (crowdLen(view.position.x - crowd.listAt[0], view.position.z - crowd.listAt[1]) > 0.5) crowdLists();
    }
    crowdView(view);
  };
  for (let i = 0; i < PEOPLE_AGENTS; i++) crowd.agents.push({ on: false, members: [] });
  for (let i = 0; i < PEOPLE_CAP; i++) crowd.members.push({ on: false, data: new Float32Array(28), agent: null, hold: null, talk: false, hy: 0 });
  // Persistent identities never occupy a slot the crowd can recycle.
  crowd.drawMembers = [...market.people,...crowd.members];
  crowd.frustum = new T.Frustum();
  crowd.matrix = new T.Matrix4();
  crowd.ready = true;
  return true;
}
function crowdMesh(geo, material, near, far, cap, stride, fields) {
  const g = new T.InstancedBufferGeometry();
  for (const [k, v] of Object.entries(geo.attributes)) g.setAttribute(k, v);
  g.setIndex(geo.index);
  const buffer = new T.InstancedInterleavedBuffer(new Float32Array(cap * stride), stride, 1);
  buffer.setUsage(T.DynamicDrawUsage);
  for (const [name, offset] of fields) g.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, offset));
  g.instanceCount = 0;
  const mesh = new T.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.receiveShadow = !material.isShaderMaterial;
  mesh.castShadow = false;
  // Drawn first among the opaque: the background behind a person is then
  // left undrawn.
  mesh.renderOrder = -1;
  // The band and its cross-fades (people-body.js): drawn from PEOPLE_FADE
  // inside the near edge to PEOPLE_FADE past the far one.
  const lod = material.userData.lod || material.uniforms?.peopleLod;
  if (lod) lod.value.set(Math.max(0, near - PEOPLE_FADE) ** 2, (far + PEOPLE_FADE) ** 2, near, far);
  mesh.userData = { buffer, stride, cap, count: 0 };
  scene.add(mesh);
  return mesh;
}

// The walk band of the local streets, weighted by how many people walk
// there now, for spawning.
function crowdLocal(x, z) {
  const list = [],
    cum = [];
  let total = 0;
  const r = Math.ceil(PEOPLE_RANGE / 32) + 1,
    seen = new Set();
  for (let i = -r; i <= r; i++)
    for (let j = -r; j <= r; j++)
      for (const id of crowd.grid.get(hash(x + i * 32, z + j * 32, 32)) || []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const e = crowd.edges[id];
        const d = crowdLen(e.mx - x, e.mz - z);
        if (d > PEOPLE_RANGE - 5) continue;
        // Fewer far away, where people are small and mostly hidden: the
        // budget goes to the streets about the walker.
        const w = e.len * e.day * crowdLight(e, mode) * (1 - 0.55 * Math.min(1, Math.max(0, (d - 50) / 110)));
        if (w <= 0) continue;
        total += w;
        list.push(id);
        cum.push(total);
      }
  crowd.local = { list, cum, total, x, z };
}
function crowdSample(rnd) {
  const L = crowd.local,
    t = rnd() * L.total;
  let lo = 0,
    hi = L.cum.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (L.cum[m] < t) lo = m + 1;
    else hi = m;
  }
  return L.list[lo];
}
// An offset in the band of edge e, on side `side` (+1 the walker's left).
function crowdOffset(e, rnd, side, spread = 0) {
  if (e.lo > 0) return side * (e.lo + spread + rnd() * Math.max(0.01, e.hi - e.lo - 2 * spread));
  const hi = Math.max(0.2, e.hi - spread);
  if (e.kind === CROWD_LANE) return side * hi * (0.55 + 0.45 * rnd());
  return side * hi * rnd() ** 0.8;
}
// Makes a new walker group, or a standing one, at a sampled spot. far:
// keep out of the near view (a refill while the walker is about).
function crowdSpawn(rnd, far) {
  const agent = crowd.agents.find((a) => !a.on);
  if (!agent || !crowd.local.total) return false;
  for (let tries = 0; tries < (far ? 14 : 6); tries++) {
    const id = crowdSample(rnd),
      e = crowd.edges[id],
      dir = rnd() < 0.5 ? 1 : -1,
      s = rnd() * e.len,
      place = e.kind,
      bike = (place === CROWD_STREET || place === CROWD_LANE || place === CROWD_PARK) && rnd() < (place === CROWD_LANE ? 0.14 : 0.08) && mode !== 2,
      size = bike ? 1 : crowdGroupSize(rnd, place),
      spread = size === 1 ? 0 : size === 2 ? 0.3 : 0.55,
      side = rnd() < (place === CROWD_STREET ? 0.5 : 0.62) ? 1 : -1,
      o = crowdOffset(e, rnd, side, spread),
      [x, z] = crowdPoint(e, dir, s, o),
      d = crowdLen(x - player.x, z - player.z);
    if (d > PEOPLE_RANGE - 3 || d < (far ? 40 : 3)) continue;
    if (far && d < 95 && crowdSeen(x, z)) continue;
    if (!crowdOpen(x, z, 0.36 + spread)) continue;
    const free = crowd.members.filter((m) => !m.on).length;
    if (free < size) return false;
    Object.assign(agent, {
      on: true, edge: id, dir, s, o, ot: o, x, z, h: Math.atan2(e.ux * dir, -e.uz * dir), v: 0, vt: 0,
      next: -1, ndir: 1, no: 0, state: 0, timer: 4 + rnd() * 30, check: rnd() * 0.35, place, bike,
      spread, side, turn: 0, stand: 0, pose: 0, seed: Math.floor(rnd() * 1e9), blend: 0, lean: 0, squeeze: 0, hs: Math.atan2(e.ux * dir, -e.uz * dir),
      zeb: null, zebNext: null, cx: null, seat: null,
    });
    agent.members.length = 0;
    const familyChild = size >= 2 && rnd() < (place === CROWD_TEMPLE || place === CROWD_PARK ? 0.22 : 0.1) && mode !== 2;
    let slowest = Infinity;
    for (let i = 0; i < size; i++) {
      const m = crowd.members.find((q) => !q.on),
        kind = bike ? 'rider' : i === size - 1 && familyChild ? 'child' : familyChild ? (place === CROWD_TEMPLE && rnd() < 0.5 ? 'tourist' : 'adult') : crowdKindOf(rnd, place, mode, x, z),
        speed = crowdLook(rnd, kind, place, mode, m.data, 0);
      slowest = Math.min(slowest, speed);
      Object.assign(m, {
        on: true, agent, i, kind, glance:0, greeted:null, phase: rnd(), speed: 0, x, z, h: agent.h, pose: 0, param: 0,
        lat: size === 1 ? 0 : size === 2 ? (i ? 0.3 : -0.3) : (i - 1) * 0.55, fore: size === 3 && i === 1 ? -0.25 : (rnd() - 0.5) * 0.2 * (size > 1), turn: 0,
        kimono: !!(m.data[4] & (1 << PEOPLE_ZONES.obi)), hold: null, talk: size > 1 && !bike && rnd() < 0.55, hy: 0,
      });
      agent.members.push(m);
    }
    if (familyChild) {
      // A child walks beside a parent, hand in hand: on the parent's right
      // unless that hand holds something.
      const child = agent.members[size - 1],
        parent = agent.members[size - 2],
        busy = (parent.data[4] & (1 << PEOPLE_ZONES.umbrella)) || (parent.data[27] & (15 << 16)),
        side = busy ? -1 : 1;
      if (size === 2) (parent.lat = -0.37 * side), (child.lat = 0.37 * side);
      else (agent.members[0].lat = -0.62 * side), (parent.lat = 0.02 * side), (child.lat = 0.76 * side), (agent.members[0].fore = -0.15);
      parent.fore = child.fore = 0;
      child.hold = parent;
      parent.hold = child;
      agent.spread = Math.max(agent.spread, size === 2 ? 0.4 : 0.62);
    }
    agent.v0 = bike ? (place === CROWD_STREET ? 2.2 + rnd() * 0.7 : 2.6 + rnd() * 1.1) : slowest * (size > 1 ? 0.92 : 1) * (place === CROWD_TEMPLE ? 0.88 : 1);
    agent.cart = agent.members.some((m) => m.data[27] & (1 << (PEOPLE_ZONES.walker - 8)));
    if (bike) agent.members[0].phase = rnd();
    // Some mean to cross the street at the zebra by its far end.
    agent.zeb = crowdZebraIntent(agent, id, dir > 0 ? e.b : e.a, 0.25);
    // Some stand: browsing, reading a phone, chatting, looking about.
    if (!bike && agent.members[0].kind !== 'jogger' && rnd() < (place === CROWD_TEMPLE || place === CROWD_MARKET ? 0.3 : 0.2)) crowdStand(agent, rnd, rnd() * 25);
    else {
      agent.v = agent.vt = agent.v0;
      if (!bike && size === 1 && rnd() < 0.13) agent.pose = 1;
    }
    crowdPlace(agent, 0);
    crowd.spawned++;
    return true;
  }
  return false;
}
function crowdGroupSize(rnd, place) {
  const r = rnd();
  if (place === CROWD_TEMPLE) return r < 0.45 ? 1 : r < 0.83 ? 2 : 3;
  if (place === CROWD_PARK || place === CROWD_MARKET) return r < 0.55 ? 1 : r < 0.9 ? 2 : 3;
  if (place === CROWD_LANE) return r < 0.88 ? 1 : 2;
  return r < 0.74 ? 1 : r < 0.95 ? 2 : 3;
}
// Whether a point is in the camera's view (with a margin).
function crowdSeen(x, z) {
  const c = camera.position,
    dx = x - c.x,
    dz = z - c.z,
    fx = Math.sin(player.yaw),
    fz = -Math.cos(player.yaw),
    d = crowdLen(dx, dz) || 1;
  return (dx * fx + dz * fz) / d > Math.cos(((camera.fov * camera.aspect) / 2 + 12) * (PI / 180));
}
// A group stops: to browse a shop front or stall, read a phone, wait or
// chat, facing the right way.
function crowdStand(a, rnd, time) {
  a.state = 1;
  a.v = a.vt = 0;
  a.timer = time ?? 6 + rnd() * 26;
  const e = crowd.edges[a.edge],
    browse = (a.place === CROWD_STREET || a.place === CROWD_TEMPLE || a.place === CROWD_MARKET) && rnd() < 0.6;
  a.stand = browse ? 1 : a.members.length > 1 ? 2 : rnd() < 0.55 ? 3 : 0;
  // A group stands round in a ring to chat only where the ring is clear.
  if (a.stand === 2)
    for (let i = 0, n = a.members.length; i < n; i++) {
      const ang = (i / n) * 2 * PI + a.seed,
        r = n === 2 ? 0.42 : 0.5;
      if (!crowdClear(a.x + Math.sin(ang) * r, a.z - Math.cos(ang) * r, 0.25)) a.stand = 0;
    }
  if (browse) {
    // Toward the outer edge, facing the shops on that side.
    const side = Math.sign(a.o) || 1;
    if (e.lo > 0) a.ot = side * (e.hi - 0.05 - a.spread);
    else a.ot = side * Math.max(Math.abs(a.o), e.hi - 0.35 - a.spread);
    a.face = a.h + (side > 0 ? -PI / 2 : PI / 2);
  } else a.face = a.h + (rnd() - 0.5) * 1.2;
  for (const m of a.members) {
    m.pose = a.stand === 3 ? 1 : 0;
    m.param = a.stand === 1 ? (rnd() < 0.3 ? 2 : 1) : a.stand === 2 ? 4 : 0;
  }
}
// Puts the members of a group around its point: side by side when walking,
// in a ring facing in when chatting, in a row facing the shops when
// browsing. blend eases between the two.
function crowdPlace(a, dt) {
  if (a.state >= 3) return;
  const k = a.state === 1 && a.stand === 2 ? 1 : 0;
  a.blend += clamp(k - a.blend, -dt * 1.2, dt * 1.2);
  if (!dt) a.blend = k;
  const n = a.members.length,
    h = a.state === 1 ? a.face : a.h,
    fx = Math.sin(h),
    fz = -Math.cos(h),
    lx = -fz,
    lz = fx;
  for (let i = 0; i < n; i++) {
    const m = a.members[i];
    m.sq = m.sq ?? 1;
    m.sq += clamp((a.squeeze > 0 ? 0 : m.room ?? 1) - m.sq, -dt * 3, dt * 3);
    if (!dt) m.sq = m.room ?? 1;
    // In single file the others fall in behind along the way the group has
    // been going (not where it is turning to that moment).
    const lat = m.lat * m.sq,
      back = (1 - m.sq) * 0.75 * i;
    let x = a.x + lx * lat + fx * m.fore - Math.sin(a.hs) * back,
      z = a.z + lz * lat + fz * m.fore + Math.cos(a.hs) * back,
      mh = h + m.turn + (a.state ? 0 : Math.sin(m.phase * 0.3 + i) * 0.02);
    if (a.blend > 0 && n > 1) {
      const ang = (i / n) * 2 * PI + a.seed,
        r = n === 2 ? 0.42 : 0.5,
        cx = a.x + Math.sin(ang) * r,
        cz = a.z - Math.cos(ang) * r;
      x += (cx - x) * a.blend;
      z += (cz - z) * a.blend;
      const toward = Math.atan2(a.x - cx, -(a.z - cz));
      mh = mh + crowdAngle(toward - mh) * a.blend;
    }
    // Nobody in a group (a child trailing in single file, say) steps into
    // the walker: their place keeps 0.6 m off.
    if (n > 1) {
      const px = x - player.x,
        pz = z - player.z,
        pd = crowdLen(px, pz);
      if (pd < 0.6 && pd > 1e-3) (x += (px * (0.6 - pd)) / pd), (z += (pz * (0.6 - pd)) / pd);
    }
    // Never into anything: a member whose place is blocked waits a moment
    // and falls in behind.
    if (n > 1 && m.x !== undefined && crowdSolid(x, z)) {
      m.room = 0;
      if (!crowdSolid(m.x, m.z)) continue;
    }
    // Group members can be well to one side of the group centre. Keep
    // shoulders clear of a shopkeeper even when walking abreast.
    const seller=clearOfStaff(x,z,.55);
    if(seller) {
      const towardX=x-seller.x,towardZ=z-seller.z,d=Math.hypot(towardX,towardZ);
      const u=seller.x+.55*(d>1e-5?towardX/d:lx),v=seller.z+.55*(d>1e-5?towardZ/d:lz);
      if(crowdClear(u,v,.22)) { x=u; z=v; }
      else if(m.x!==undefined && dt>0) { m.room=0; continue; }
    }
    m.x = x;
    m.z = z;
    m.h = mh;
  }
}
const crowdAngle = (d) => Math.atan2(Math.sin(d), Math.cos(d));

// The next edge at the end of this one: on to a busy street ahead, round
// the corner on the walker's own side, never across a main road (except
// across a lane); a dead end turns round.
function crowdPlan(a) {
  const E = crowd.edges,
    e = E[a.edge],
    end = a.dir > 0 ? e.b : e.a,
    N = crowd.nodes[end],
    ux = e.ux * a.dir,
    uz = e.uz * a.dir,
    side = Math.sign(a.ot || a.o) || 1,
    rnd = random(a.seed + end * 7);
  a.seed = (a.seed * 1103515245 + 12345) >>> 0;
  let pick = -1,
    pickDir = 1,
    best = -1,
    via = null;
  // Straight on past a side street on this side is allowed where that
  // street has a signalised zebra: round the corner, over it and back.
  const zebras = a.bike ? null : crowdZebras(end);
  const arms = N.e.map((id) => {
    const f = E[id],
      dir = f.a === end ? 1 : -1;
    return { id, f, dir, vx: f.ux * dir, vz: f.uz * dir };
  });
  for (const arm of arms) {
    if (arm.id === a.edge) continue;
    const { f, vx, vz } = arm,
      dot = ux * vx + uz * vz,
      cross = ux * vz - uz * vx;
    if (a.bike && f.kind === CROWD_TEMPLE) continue;
    const lanes = e.k <= 1 && f.k <= 1;
    let ok = true,
      block = null;
    if (dot > 0.6) {
      // Straight on crosses the arms on this side.
      for (const g of arms)
        if (g.id !== arm.id && g.id !== a.edge && g.f.k >= 2 && (ux * g.vz - uz * g.vx) * side < 0 && !lanes && e.kind === CROWD_STREET) {
          ok = false;
          block = block ? -1 : g;
        }
    } else if (cross * side > 0 && e.k >= 2 && e.kind === CROWD_STREET) ok = false;
    const over = !ok && block && block !== -1 && zebras && zebras.has(block.id) ? block : null;
    if (!ok && !over) continue;
    const w = (0.25 + f.day * 8) * (dot > 0.6 ? 1.6 : 1) * (0.5 + rnd());
    if (w > best) {
      best = w;
      pick = arm.id;
      pickDir = arm.dir;
      via = over;
    }
  }
  if (via) {
    pick = via.id;
    pickDir = via.dir;
  }
  if (pick < 0) {
    // Turn round on the same side of the street.
    a.next = a.edge;
    a.ndir = -a.dir;
    a.no = -a.o;
    a.uturn = true;
    return;
  }
  const f = E[pick];
  a.next = pick;
  a.ndir = pickDir;
  a.uturn = false;
  a.zebNext = via ? { edge: pick, z: zebras.get(pick), after: 1 } : crowdZebraIntent(a, pick, end, 0.35);
  const frac = e.lo > 0 ? clamp((Math.abs(a.ot) - e.lo) / Math.max(0.01, e.hi - e.lo), 0, 1) : clamp(Math.abs(a.ot) / Math.max(0.2, e.hi), 0, 1);
  if (f.lo > 0) a.no = side * (f.lo + a.spread + frac * Math.max(0, f.hi - f.lo - 2 * a.spread));
  else a.no = side * Math.min(Math.max(f.hi - a.spread, 0.1), e.lo > 0 ? f.hi * (0.4 + 0.5 * frac) : Math.abs(a.ot));
}

// clear() (src/engine.js) for the crowd, with the same answers but cheap
// enough for every step of a few hundred people: each outline's bounds are
// checked before the outline, and the ward's border is looked up by 16 m
// cell (a cell that no border edge comes near is all inside or all out).
const crowdBounds = new WeakMap(),
  crowdCellBoxes = new WeakMap(),
  crowdBorderCells = new Map(),
  crowdNone = [];
let crowdWaterBoxes = null;
function crowdBox(path) {
  let b = crowdBounds.get(path);
  if (!b) {
    b = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < path.length; i += 2) {
      b[0] = Math.min(b[0], path[i]);
      b[1] = Math.max(b[1], path[i]);
      b[2] = Math.min(b[2], path[i + 1]);
      b[3] = Math.max(b[3], path[i + 1]);
    }
    crowdBounds.set(path, b);
  }
  return b;
}
function crowdInBorder(x, z) {
  const B = data.border,
    cx = Math.floor(x / 16),
    cz = Math.floor(z / 16),
    key = cx * 100003 + cz;
  let c = crowdBorderCells.get(key);
  if (c === undefined) {
    const x0 = cx * 16,
      z0 = cz * 16;
    c = inside(x0 + 8, z0 + 8, B) ? 1 : 0;
    for (let i = 0, j = B.length - 2; i < B.length; j = i, i += 2)
      if (Math.max(B[i], B[j]) >= x0 && Math.min(B[i], B[j]) <= x0 + 16 && Math.max(B[i + 1], B[j + 1]) >= z0 && Math.min(B[i + 1], B[j + 1]) <= z0 + 16) {
        c = -1;
        break;
      }
    crowdBorderCells.set(key, c);
  }
  return c < 0 ? inside(x, z, B) : c === 1;
}
function crowdWet(x, z) {
  const W = data.water,
    B = crowdWaterBoxes && crowdWaterBoxes.length === W.length * 4 ? crowdWaterBoxes : (crowdWaterBoxes = Float64Array.from(W.flatMap((w) => crowdBox(w[0]))));
  for (let i = 0, k = 0; i < W.length; i++, k += 4) {
    if (x < B[k] || x > B[k + 1] || z < B[k + 2] || z > B[k + 3]) continue;
    const w = W[i];
    if (!inside(x, z, w[0])) continue;
    let hole = false;
    for (let j = 1; j < w.length && !hole; j++) hole = inside(x, z, w[j]);
    if (!hole) return true;
  }
  return false;
}
// Buildings, stalls, walls and street furniture at the walker's test points
// round a spot (and at a second radius r2, if given).
function crowdSolid(x, z, r = 0.21, r2 = 0) {
  if (typeof sprintReserved==='function' && sprintReserved(x,z,Math.max(r,r2))) return true;
  if (typeof freightBlocks==='function' && freightBlocks(x,z,Math.max(r,r2))) return true;
  if (typeof doorBlocks==='function' && z>-335 && z<-30 && Math.abs(x-axis(z))<16 && doorBlocks(x,z,r)) return true;
  const list = solids.get(hash(x, z));
  if (!list || !list.length) return false;
  // The cell's bounding boxes side by side, made once per cell.
  let B = crowdCellBoxes.get(list);
  if (!B || B.length !== list.length * 4) crowdCellBoxes.set(list, (B = Float64Array.from(list.flatMap((path) => crowdBox(path)))));
  const R = Math.max(r, r2);
  for (let i = 0, k = 0; i < list.length; i++, k += 4) {
    if (x + R < B[k] || x - R > B[k + 1] || z + R < B[k + 2] || z - R > B[k + 3]) continue;
    const path = list[i];
    if (solidAt(x, z, path) || solidAt(x - r, z, path) || solidAt(x + r, z, path) || solidAt(x, z + r, path) || solidAt(x, z - r, path)) return true;
    if (r2 && (solidAt(x - r2, z, path) || solidAt(x + r2, z, path) || solidAt(x, z + r2, path) || solidAt(x, z - r2, path))) return true;
  }
  return false;
}
// Where the walker could stand (clear(x, z, r)).
const crowdClear = (x, z, r = 0.21) => crowdInBorder(x, z) && !crowdSolid(x, z, r) && !crowdWet(x, z);
// Room for a person to stand: clear at a body's width and at the walker's
// own test points (a thin post can slip between the one set of points).
const crowdOpen = (x, z, r = 0.3) => crowdInBorder(x, z) && !crowdSolid(x, z, 0.21, r) && !crowdWet(x, z);
// One step of the crowd.
function crowdUpdate(dt) {
  const E = crowd.edges,
    wx = player.x,
    wz = player.z,
    cells = crowd.cells;
  // The 3 m cells' lists are emptied and kept for the next step; the map
  // is cleared only when it has gathered many more cells than the crowd
  // stands in.
  if (cells.size > 4096) cells.clear();
  else cells.forEach(crowdEmpty);
  for (const a of crowd.agents) {
    if (!a.on) continue;
    const key = Math.floor(a.x / 3) * 100003 + Math.floor(a.z / 3);
    let c = cells.get(key);
    if (!c) cells.set(key, (c = []));
    c.push(a);
  }
  for (const m of market.people) if (m.on) {
    const key = Math.floor(m.x / 3) * 100003 + Math.floor(m.z / 3);
    let cell=cells.get(key);
    if(!cell) cells.set(key,cell=[]);
    cell.push(m.agent);
  }
  const tick = (crowd.tick = (crowd.tick || 0) + 1);
  crowd.t = (crowd.t || 0) + dt;
  // Now and then someone goes to pray at Sensō-ji (people-places.js).
  if (crowd.t - (crowd.prayT ?? -9) > 2) {
    crowd.prayT = crowd.t;
    crowdPrayers(false);
  }
  for (const a of crowd.agents) {
    if (!a.on) continue;
    if (a.members.some(m=>m.impactPose) || (typeof homes!=='undefined' && homes.alarms.has(a))) continue;
    const d = crowdLen(a.x - wx, a.z - wz);
    if (d > PEOPLE_RANGE + 8) {
      crowdDrop(a);
      continue;
    }
    // Far groups, and groups out of sight beyond arm's reach, steer less
    // often (in larger steps); legs move every frame.
    const seen = d < 15 || crowdSeen(a.x, a.z),
      k = dt === 0 || (d < 45 && seen) ? 1 : d < 90 && seen ? 2 : d < 90 ? 3 : 4;
    a.acc = (a.acc || 0) + dt;
    if ((tick + (a.seed & 3)) % k === 0) {
      const t = a.acc;
      a.acc = 0;
      if (a.state === 1) crowdStill(a, t);
      else if (a.state === 2) crowdCross(a, t);
      else if (a.state === 3) crowdSit(a, t);
      else if (a.state === 4) crowdRite(a, t);
      else crowdWalk(a, t, E, cells);
      if (a.on) crowdPlace(a, t);
    }
    // Phases: each member's stride by their own height.
    for (const m of a.members) {
      if (a.bike) {
        m.phase = (m.phase + (a.v / (4 * PI * peopleBikeGeometry.wheel)) * dt) % 1;
        m.speed = a.v;
        if(m.glance>0 || m.hy) {
          const angle=crowdAngle(Math.atan2(player.x-m.x,m.z-player.z)-m.h);
          const goal=m.glance>0 && Math.abs(angle)<2.2 ? -clamp(angle,-.66,.66) : 0;
          m.hy+=(goal-m.hy)*Math.min(1,dt*5);
          m.glance=Math.max(0,m.glance-dt);
          if(!m.glance && Math.abs(m.hy)<.001) m.hy=0;
        }
      } else {
        // The ankle in pFoot travels back exactly one scaled stride per
        // cycle in stance. Advance by the ground the body covered, even
        // when the group turns, a queue stops, or a wall cuts a step short.
        const near=d<15 && dt>0 && m.footX!==undefined;
        const travel=near ? Math.min(Math.hypot(m.x-m.footX,m.z-m.footZ),dt*4) : a.v*dt;
        m.footX=m.x; m.footZ=m.z;
        const requested=near ? travel/dt : a.v;
        m.speed = a.state === 1 ? Math.max(0,m.speed-dt*2)
          : near ? m.speed+clamp(requested-m.speed,-3.2*dt,2.5*dt) : a.v;
        const S = crowdStride(m.data[0], m.speed, m.kimono) * crowdStrideK(m.data[11]),
          walkW = Math.max(.30,T.MathUtils.smoothstep(m.speed,.05,.42));
        m.phase = (m.phase + travel / (S * walkW)) % 1;
        if (dt > 0) crowdHead(a, m, dt);
      }
    }
  }
}
// Where each walker's head turns (pAct.x in people-body.js), eased: ahead
// into a turn before the body follows, at the walker coming close in front
// (some people), toward a friend now and then while talking, toward the
// shop fronts now and then on a shopping street. Positive is to the left.
function crowdHead(a, m, dt) {
  let want = 0;
  if(a.state===3 && m.chat>0) {
    m.chat=Math.max(0,m.chat-dt);
    const rel=crowdAngle(Math.atan2(player.x-m.x,m.z-player.z)-m.h);
    if(Math.abs(rel)<1.55) want=-clamp(rel,-.62,.62);
    if(!m.chat) m.param=0;
  }
  if (a.state === 0 || a.state === 2) {
    want = -clamp((a.lead || 0) * 0.9, -0.7, 0.7);
    const dx = player.x - m.x,
      dz = player.z - m.z,
      d = crowdLen(dx, dz),
      rel = crowdAngle(Math.atan2(dx, -dz) - m.h),
      k = (a.seed >>> (m.i * 4)) & 15,
      t = crowd.t + k * 1.7,
      e = a.edge >= 0 ? crowd.edges[a.edge] : null;
    if (e && e.shops === undefined) e.shops = e.kind === CROWD_MARKET || e.kind === CROWD_TEMPLE || (e.kind === CROWD_STREET && shoppingArea(e.mx, e.mz));
    if (k < 5 && d > 2.2 && d < 7.5 && Math.abs(rel) < 1.2) want = -clamp(rel, -0.75, 0.75);
    else if (m.talk && a.members.length > 1 && (m.sq ?? 1) > 0.85 && Math.sin(t * 0.37) > 0.1) want = a.members[m.i ? m.i - 1 : 1].lat > m.lat ? -0.55 : 0.55;
    else if (a.state === 0 && e && e.shops && Math.sin(t * 0.45) > 0.8) want = (Math.sign(a.o) || 1) * 0.7;
  }
  m.hy += (want - m.hy) * Math.min(1, dt * 3);
}
function crowdDrop(a) {
  for (const m of a.members) if (m.impactPose) {
    impact.people.delete(m);
    delete m.impactPose;
  }
  a.on = false;
  if (a.seat) a.seat.busy = null;
  a.seat = a.cx = a.zeb = a.zebNext = a.rite = null;
  for (const m of a.members) (m.on = false), (m.hold = null), (m.talk = false), (m.hy = 0), (m.y = undefined), (m.furl = undefined), (m.umbT = 0);
  a.members.length = 0;
  a.lead = 0;
}
// A standing group: the timer runs; the walker brushing past makes them
// shift a little; when it runs out they walk on.
function crowdStill(a, dt) {
  a.timer -= dt;
  const e = crowd.edges[a.edge];
  // Ease to the stand offset.
  const d = a.ot - a.o;
  if (Math.abs(d) > 0.01) {
    const step = clamp(d, -0.5 * dt, 0.5 * dt),
      [x, z] = crowdPoint(e, a.dir, a.s, a.o + step);
    if (crowdOpen(x, z)) {
      a.o += step;
      a.x = x;
      a.z = z;
    } else a.ot = a.o;
  }
  a.h += crowdAngle(a.face - a.h) * Math.min(1, dt * 2);
  a.hs = a.h;
  const wx = a.x - player.x,
    wz = a.z - player.z,
    wd = crowdLen(wx, wz);
  if (wd < 0.95 && wd > 0.01) {
    const nx = a.x + (wx / wd) * 0.5 * dt,
      nz = a.z + (wz / wd) * 0.5 * dt;
    if (crowdOpen(nx, nz)) {
      a.x = nx;
      a.z = nz;
    }
  }
  if (a.timer <= 0 && a.stand === 4) {
    // A queue breaks up while nobody is looking.
    if (wd > 25 && !crowdSeen(a.x, a.z)) crowdDrop(a);
    else a.timer = 15;
  } else if (a.timer <= 0) {
    a.state = 0;
    a.vt = a.v0;
    a.timer = 15 + ((a.seed >>> 3) % 40);
    for (const m of a.members) m.pose = a.members.length === 1 && (a.seed & 7) === 0 ? 1 : 0;
    // Back onto the walk line, which may have moved on.
    const ux = e.ux * a.dir,
      uz = e.uz * a.dir,
      S = crowd.nodes[a.dir > 0 ? e.a : e.b];
    a.s = clamp((a.x - S.x) * ux + (a.z - S.z) * uz, 0, e.len);
    a.o = (a.x - S.x) * uz - (a.z - S.z) * ux;
    a.ot = clamp(Math.abs(a.o), e.lo + a.spread, Math.max(e.lo + a.spread, e.hi - a.spread)) * (Math.sign(a.o) || 1);
    if (!(e.lo > 0)) a.ot = clamp(a.o, -e.hi, e.hi);
  }
}
// Sideways steps tried round an obstacle ahead.
const crowdSteps = [0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.8, -1.8];
// Project a crossing pedestrian onto the bicycle's path. Reserve the
// length of the front wheel and some space for a step. Ignore people
// already moving away and resume as soon as both clear the path.
function cycleClearance(speed,along,lat,forward,sideways,spread=0) {
  if (along<=0 || along>6 || forward>speed+.35) return Infinity;
  const reach=.69+spread;
  const eta=clamp((along-.55)/Math.max(.5,speed-forward),0,1.8);
  if(Math.abs(lat)>reach && Math.abs(lat+sideways*eta)>reach &&
      lat*(lat+sideways*eta)>0) return Infinity;
  if(Math.abs(lat)>reach && eta===0) return Infinity;
  return Math.max(0,along-1.42-spread+Math.min(0,forward)*Math.min(.5,eta));
}
function crowdWalk(a, dt, E, cells) {
  let e = E[a.edge];
  const S = crowd.nodes[a.dir > 0 ? e.a : e.b],
    ux = e.ux * a.dir,
    uz = e.uz * a.dir;
  // Progress along the edge, from the walker's own position.
  a.s = (a.x - S.x) * ux + (a.z - S.z) * uz;
  // Near the zebra this walker means to cross: over to the kerb to wait.
  if (a.zeb) {
    const Z = a.zeb.z;
    if (a.zeb.edge !== a.edge) a.zeb = null;
    else if (Math.abs((a.dir === Z.dir ? a.s : e.len - a.s) - Z.dc) < Z.wide / 2 + 1.8 && crowdCrossStart(a)) return;
  }
  const look = a.bike ? 2.6 : 1.7;
  if (a.s + look > e.len && a.next < 0) crowdPlan(a);
  // Switch to the planned edge once past this one's end, or round the
  // corner onto the next.
  if (a.next >= 0) {
    const f = E[a.next],
      S2 = crowd.nodes[a.ndir > 0 ? f.a : f.b],
      vx = f.ux * a.ndir,
      vz = f.uz * a.ndir,
      s2 = (a.x - S2.x) * vx + (a.z - S2.z) * vz;
    if (a.s >= e.len - 0.05 || (!a.uturn && s2 >= -Math.abs(a.no) && a.s > e.len - 4)) {
      a.edge = a.next;
      a.dir = a.ndir;
      a.next = -1;
      a.s = s2;
      a.o = (a.x - S2.x) * vz - (a.z - S2.z) * vx;
      a.ot = a.no;
      a.uturn = false;
      // A crossing planned at the turn, or perhaps one by this street's far end.
      a.zeb = a.zebNext && a.zebNext.edge === a.edge ? a.zebNext : crowdZebraIntent(a, a.edge, a.dir > 0 ? E[a.edge].b : E[a.edge].a, 0.2);
      a.zebNext = null;
      return crowdWalk(a, 0, E, cells);
    }
  }
  // The carrot: a point ahead on the walk line, on the next edge if needed;
  // quicker to the side with the walker close ahead.
  if(typeof freightAvoid==='function') freightAvoid(a,ux,uz);
  if(typeof bikeGiveWay==='function') bikeGiveWay(a,ux,uz);
  const quick = a.squeeze > 0 ? 1.5 : 0.7;
  a.o += clamp(a.ot - a.o, -quick * dt, quick * dt);
  if (a.squeeze > 0) a.squeeze -= dt;
  const carrot = a.s + look <= e.len || a.next < 0 ? crowdPoint(e, a.dir, Math.min(a.s + look, e.len), a.o, crowdAt) : crowdPoint(E[a.next], a.ndir, a.s + look - e.len, a.no, crowdAt),
    cx = carrot[0],
    cz = carrot[1];
  // Speed: the group's own, slowed by people ahead and by the walker.
  let vt = a.v0;
  const hx = Math.sin(a.h),
    hz = -Math.cos(a.h),
    width = 0.5 + 2 * a.spread;
  let shift = 0, bikeGap=Infinity;
  const kx = Math.floor((a.x + hx * 1.5) / 3),
    kz = Math.floor((a.z + hz * 1.5) / 3);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const cell = cells.get((kx + i) * 100003 + kz + j) || crowdNone;
      for (let q = 0; q < cell.length; q++) {
        const b = cell[q];
        if (b === a) continue;
        const rx = b.x - a.x,
          rz = b.z - a.z,
          along = rx * hx + rz * hz,
          lat = rz * hx - rx * hz,
          room = (width + 0.5 + 2 * b.spread) / 2 + 0.15;
        if(a.bike && !b.bike && along>0 && along<=6) {
          const vx=Math.sin(b.h)*b.v,vz=-Math.cos(b.h)*b.v;
          bikeGap=Math.min(bikeGap,cycleClearance(a.v,along,lat,vx*hx+vz*hz,vz*hx-vx*hz,b.spread));
        }
        if (along <= 0 || along > (a.bike ? 5 : 2.6) || Math.abs(lat) > room) continue;
        const same = Math.sin(b.h) * hx - Math.cos(b.h) * hz;
        if(b.staff) {
          const side=lat>0?1:-1;
          shift+=side*1.4;
          a.squeeze=.85;
          if(along<1.5) vt=Math.min(vt,Math.max(0,(along-.65)*1.65));
        }
        if (b.state === 0 && same > 0.5) {
          if (b.v < vt) vt = Math.max(b.v, along < 1.1 ? b.v * 0.8 : b.v);
          if (a.v0 > b.v + 0.15) shift += (lat > 0 ? 1 : -1) * 0.5;
        } else shift += (b.state === 0 && same < -0.3 ? 1 : lat > 0 ? 1 : -1) * 0.6 * (1 - along / 3);
      }
    }
  // The walker: give way, step aside and slow down; the walker comes first
  // (others nearby only nudge the way out).
  {
    const rx = player.x - a.x,
      rz = player.z - a.z,
      along = rx * hx + rz * hz,
      lat = rz * hx - rx * hz,
      room = width / 2 + 0.55;
    if(a.bike) bikeGap=Math.min(bikeGap,cycleClearance(a.v,along,lat,0,0,.11));
    if (along > -0.3 && along < 6 && Math.abs(lat) < room) {
      const away = lat > 0 ? 1 : -1;
      shift = away * 1.2 + 0.25 * shift;
      if (along < 2.4) vt = Math.min(vt, a.v0 * (0.35 + 0.25 * along));
      // Close ahead: fall into single file and get out of the way sooner.
      if (along < 4) a.squeeze = 0.8;
      // Right in front: a quick step to the side.
      // (A wide group, a family hand in hand, or a walker pushed ahead
      // needs more room.)
      const clear = Math.max(0.75, 0.45 + a.spread);
      if (!a.bike && along < 1.6 + (a.cart ? 0.8 : 0) && Math.abs(lat) < clear && dt > 0) {
        const side = Math.min(dt, clear - Math.abs(lat)),
          nx = a.x + hz * away * side,
          nz = a.z - hx * away * side;
        if (crowdOpen(nx, nz, 0.3 + a.spread)) {
          a.x = nx;
          a.z = nz;
          a.o += away * side;
          a.ot = a.o + away * 0.2;
        }
        vt = Math.min(vt, a.v0 * 0.2);
      }
    }
  }
  if (shift) {
    // Within the band, or off the pavement's edge if it must.
    const lo = e.lo > 0 ? e.lo + a.spread - 0.3 : 0,
      hi = e.hi - a.spread,
      sgn = Math.sign(a.ot) || 1;
    let o = a.ot + clamp(shift, -1, 1) * 0.6;
    if (e.lo > 0) o = sgn * clamp(o * sgn, lo, hi);
    else o = clamp(o, -hi, hi);
    const rate = a.squeeze > 0 ? 2 : 1.2;
    a.ot += clamp(o - a.ot, -rate * dt, rate * dt);
  } else if (e.lo > 0) {
    const sgn = Math.sign(a.ot) || 1;
    a.ot = sgn * clamp(Math.abs(a.ot), e.lo + a.spread, Math.max(e.lo + a.spread, e.hi - a.spread));
  }
  // Look ahead for walls, stalls and street furniture now and then.
  a.check -= dt;
  if (a.check <= 0) {
    a.check = 0.3 + (a.seed % 7) * 0.02;
    const reach = a.bike ? 2.2 : 1.25,
      tx = a.x + (cx - a.x) / look * reach,
      tz = a.z + (cz - a.z) / look * reach,
      r = 0.3 + a.spread;
    if (!crowdClear(tx, tz, r)) {
      let found = null;
      const sgn = Math.sign(a.ot) || 1,
        lo = e.lo > 0 ? Math.max(0.35, widths[e.k] / 2 - 0.9) : 0,
        hi = e.hi + (e.lo > 0 ? 0 : 0.4);
      for (const d of crowdSteps) {
        let o = a.ot + d;
        if (e.lo > 0 && (o * sgn < lo || o * sgn > hi)) continue;
        if (!(e.lo > 0) && Math.abs(o) > hi) continue;
        const q = crowdPoint(e, a.dir, a.s + reach, o, crowdAt);
        if (crowdClear(q[0], q[1], r)) {
          found = o;
          break;
        }
      }
      if (found !== null) a.ot = found;
      else {
        // Nowhere to pass: stop a moment, then go back.
        a.next = a.edge;
        a.ndir = -a.dir;
        a.no = -a.o;
        a.uturn = true;
        a.edge = a.next;
        a.dir = a.ndir;
        a.next = -1;
        a.o = a.no;
        a.ot = a.no;
        a.s = e.len - a.s;
        crowdStand(a, random(a.seed), 2 + (a.seed % 5));
        a.face = a.h + PI;
        return;
      }
    }
    // Now and then stop to browse, phone or wait.
    a.timer -= 0.3;
    if (a.timer <= 0 && !a.bike && a.members[0].kind !== 'jogger') {
      const rnd = random(a.seed++);
      if (rnd() < (a.place === CROWD_TEMPLE || a.place === CROWD_MARKET ? 0.45 : a.place === CROWD_STREET && shoppingArea(a.x, a.z) ? 0.35 : 0.12) && crowdClear(a.x, a.z, 0.4 + a.spread)) {
        crowdStand(a, rnd);
        return;
      }
      a.timer = 10 + rnd() * 40;
    }
  }
  if (bikeGap<Infinity) vt=Math.min(vt,Math.sqrt(5.6*bikeGap),bikeGap*2.8);
  a.vt = vt;
  a.v += clamp(a.vt - a.v, -(a.bike?3.6:2.2)*dt, (a.bike ? 1.2 : 0.9) * dt);
  if(a.bike && dt>0) a.v=Math.min(a.v,bikeGap/dt);
  // Steer toward the carrot, a turn at a time.
  const want = Math.atan2(cx - a.x, -(cz - a.z)),
    rate = a.bike ? 1.3 : 2.6,
    turn = clamp(crowdAngle(want - a.h), -rate * dt, rate * dt);
  a.h += turn;
  a.hs += crowdAngle(a.h - a.hs) * Math.min(1, dt * 1.2);
  a.turn = dt > 0 ? turn / dt : 0;
  // How far the way ahead still turns from the heading: the head leads.
  a.lead = crowdAngle(want - a.h);
  const step = a.v * dt,
    nx = a.x + Math.sin(a.h) * step,
    nz = a.z - Math.cos(a.h) * step;
  // Never into anything: every 0.3 m, make sure of the next 0.3 m and hold
  // still rather than step into an obstacle.
  if (step > 0) {
    a.gone = (a.gone || 0) + step;
    const ax = nx + Math.sin(a.h) * 0.35,
      az = nz - Math.cos(a.h) * 0.35;
    if (crowdSolid(nx, nz, 0.21, 0.27) || (a.gone >= 0.3 && !crowdClear(ax, az, 0.3))) {
      a.v = 0;
      a.check = 0;
    } else {
      if (a.gone >= 0.3) {
        a.gone = 0;
        // Side by side where there is room, in single file where not.
        if (a.members.length > 1) {
          const lx = Math.cos(a.h),
            lz = Math.sin(a.h);
          for (const m of a.members) m.room = crowdClear(ax + lx * m.lat, az + lz * m.lat, 0.26) ? 1 : 0;
        }
      }
      a.x = nx;
      a.z = nz;
    }
  }
  if (a.bike) a.lean += (clamp(a.turn * a.v * 0.08, -0.3, 0.3) - a.lean) * Math.min(1, dt * 4);
}
// Spawning. A travel or a load makes the place's crowd from its seed; a
// walk tops it up where the walker is not looking and lets the far ones go.
function crowdPopulate(full) {
  const { x, z } = player;
  crowdLocal(x, z);
  const want = Math.min(PEOPLE_AGENTS, Math.round(crowd.local.total));
  if (full) {
    for (const a of crowd.agents) if (a.on) crowdDrop(a);
    crowd.mode = mode;
    crowd.t = 0;
    const rnd = random(Math.abs(Math.floor(x / 9) * 7919 + Math.floor(z / 9) * 104729 + mode * 31337) + 1);
    // Some sit on benches and the fountain's rim; a few queue at shops.
    crowdSeatPeople(rnd, false);
    for (let i = 0, q = 0; i < 8 && q < 3; i++) if (crowdQueueUp(rnd)) q++;
    // Some at prayer at Sensō-ji.
    crowdPrayers(true);
    for (let i = 0; i < want * 1.3 && crowd.agents.filter((a) => a.on).length < want; i++) crowdSpawn(rnd, false);
    // Let the first moments play out unseen so groups have spread and
    // turned at corners, the same way every time.
    for (let i = 0; i < 6; i++) crowdUpdate(0.25);
    // Nobody close in front of the walker on arrival: those there go, and
    // others come in out of sight.
    const fx = Math.sin(player.yaw),
      fz = -Math.cos(player.yaw);
    let gone = 0;
    for (const a of crowd.agents)
      if (a.on && a.members.some((m) => {
        const dx = m.x - x,
          dz = m.z - z,
          f = dx * fx + dz * fz;
        return crowdLen(dx, dz) < 1.5 || (f > 0 && f < 3.5 && Math.abs(dx * fz - dz * fx) < 1.4);
      })) {
        crowdDrop(a);
        gone++;
      }
    for (let i = 0; i < gone * 3 && gone > 0; i++) if (crowdSpawn(rnd, true) && --gone <= 0) break;
    crowdUpdate(0);
  } else {
    let n = crowd.agents.filter((a) => a.on).length;
    const rnd = random(crowd.spawned * 2654435761 + 7);
    for (let i = 0; i < 40 && n < want; i++) if (crowdSpawn(rnd, true)) n++;
    // Now and then, benches out of sight fill up again.
    if (rnd() < 0.15) crowdSeatPeople(rnd, true);
  }
}
// Compact only visible instances into GPU buffers. The former vertex-only
// discard still ran the full vertex shader for every offscreen pedestrian.
// Keep the shadow list intact since a shadow can enter from outside the view.
function crowdView(view) {
  const sphere = crowd.bounds, c = view.position;
  crowd.matrix.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
  crowd.frustum.setFromProjectionMatrix(crowd.matrix);
  function stream(source, meshes) {
    const { stride, count, buffer: { array } } = source;
    for (const m of meshes) m.userData.count = 0;
    for (let i = 0; i < count * stride; i += stride) {
      sphere.center.set(array[i], array[i + 1] + .9, array[i + 2]);
      if (!crowd.frustum.intersectsSphere(sphere)) continue;
      const d2 = (array[i] - c.x) ** 2 + (array[i + 2] - c.z) ** 2;
      for (const mesh of meshes) {
        const band = mesh.material.userData.lod.value;
        if (d2 < band.x || d2 >= band.y) continue;
        const l = mesh.userData, out = l.buffer.array, start = l.count++ * stride;
        for (let k = 0; k < stride; k++) out[start + k] = array[i + k];
      }
    }
    for (const m of meshes) crowdUpload(m);
  }
  stream(crowd.poses, crowd.lods);
  stream(crowd.cycles, crowd.bikeLods);
}
function crowdUpload(mesh) {
  const { buffer, count, stride } = mesh.userData;
  mesh.geometry.instanceCount = count;
  mesh.visible = count > 0;
  if (!count) return;
  buffer.clearUpdateRanges();
  buffer.addUpdateRange(0, count * stride);
  buffer.needsUpdate = true;
}
const crowdRow = new Float32Array(40),
  crowdBikeRow = new Float32Array(8),
  crowdShadeRow = new Float32Array(8);
function crowdWrite(L, values) {
  if (L.count >= L.cap) return;
  L.buffer.array.set(values, L.count * L.stride);
  L.count++;
}
function crowdLists() {
  const c = camera.position,
    sh = crowd.shadow.userData,
    write = crowdWrite,
    row = crowdRow,
    bike = crowdBikeRow,
    shade = crowdShadeRow,
    dark = [0.6, 0.5, 0.36][mode];
  crowd.poses.count = crowd.cycles.count = sh.count = 0;
  // The crowd's time since the last lists (a new crowd: none, all at once).
  const dt = crowd.listT === undefined || crowd.t < crowd.listT ? -1 : crowd.t - crowd.listT;
  crowd.listT = crowd.t;
  const walkers=typeof streetCast==='function'?streetCast():crowd.drawMembers;
  for (const m of walkers) {
    if (!m.on) continue;
    const a = m.agent,
      d = crowdLen(m.x - c.x, m.z - c.z);
    if (d > PEOPLE_RANGE + 2) continue;
    const y = m.y ?? crowdFloor(m.x, m.z),
      kind = a.bike ? 2 : m.pose === 1 && ((m.data[20] >> PEOPLE_F2.item) & 3) !== 0 ? 0 : m.pose;
    row[0] = m.x;
    row[1] = y;
    row[2] = m.z;
    row[3] = m.h;
    row[4] = m.phase;
    row[5] = a.bike ? a.v : m.speed;
    row[6] = kind;
    // Walking friends talk now and then (4: gestures and nods).
    // At prayer, the seconds into it.
    row[7] = a.bike ? a.lean : a.state === 1 || a.state >= 3 ? m.param : m.talk ? 4 : 0;
    row.set(m.data, 8);
    row[36] = m.hy;
    crowdHold(m, a, row, dt);
    // Under a roof an umbrella comes down furled (pExtra.w, a seat's height
    // on a seat, which holds no umbrella).
    if (kind !== 3 && m.data[4] & (1 << PEOPLE_ZONES.umbrella)) row[31] = crowdFurl(m, dt);
    const reaction=m.impactPose;
    if(reaction){
      row[0]=reaction.x; row[1]=reaction.y; row[2]=reaction.z; row[3]=reaction.h;
      row[5]=0; row[6]=-1-reaction.angle; row[7]=reaction.stagger;
      row[36]=reaction.stagger*.36; row[37]=row[38]=row[39]=0;
    }
    write(crowd.poses, row);
    // A sitter's shade lies under the seat, behind the feet.
    const back = kind === 3 ? 0.28 : 0;
    shade[0] = m.x - Math.sin(m.h) * back;
    // The square's sand is at zero, 16 mm above the street base.
    // Lift the decals there without changing the seat height or gait.
    let floor=y;
    if(y<0 && Math.abs(m.x+1951)<70 && Math.abs(m.z+692)<85) {
      const dx=m.x+1951,dz=m.z+692;
      const u=dx*.872745+dz*.488177,v=dz*.872745-dx*.488177;
      if(Math.abs(u)<30 && v> -48 && v<72) floor=0;
    }
    shade[1] = floor;
    shade[2] = m.z + Math.cos(m.h) * back;
    shade[3] = m.h;
    const H = m.data[0];
    shade[4] = a.bike ? 0.36 : 0.28 + 0.06 * H;
    shade[5] = back ? .65 : a.bike ? 1.0 : 0.3 + 0.18 * Math.min(1, m.speed);
    shade[6] = dark;
    shade[7] = back ? m.data[23]+.53*H : a.bike ? 1.75 : H;
    if(reaction){
      const flat=Math.sin(reaction.angle)*.75;
      shade[0]=reaction.x-Math.sin(reaction.h)*flat;
      shade[2]=reaction.z+Math.cos(reaction.h)*flat;
      shade[3]=reaction.h; shade[5]+=.88*flat; shade[6]*=1/(1+reaction.y*2);
    }
    write(sh, shade);
    if (a.bike && !reaction) {
      bike[0] = m.x;
      bike[1] = y;
      bike[2] = m.z;
      bike[3] = m.h;
      bike[4] = m.phase;
      bike[5] = a.v;
      bike[6] = m.data[15];
      bike[7] = a.lean;
      // The frame colour rides in the rider's bottom colour slot's place.
      bike[6] = a.frame ?? (a.frame = crowdPick(random(a.seed), crowdColours.frame));
      write(crowd.cycles, bike);
    }
  }
  crowdUpload(crowd.shadow);
  crowd.sun.geometry.instanceCount = sh.count;
  crowd.sun.visible = sh.count > 0 && mode !== 2;
  // At night it rains: umbrellas and the uncovered wet, drops falling.
  peopleWetUniform().value = mode === 2 ? 1 : 0;
  crowd.sun.material.userData.tint.value.set(...[[0.34, 0.38, 0.48, 1], [0.4, 0.4, 0.5, 0.95], [1, 1, 1, 0]][mode]);
  crowd.listAt = [c.x, c.z];
}
// Holding hands (a child and a parent): both hands go to one point between
// them, a little toward the parent and ahead, at the height of the parent's
// hanging hand; written as the target in each one's own body (pAct.yzw in
// people-body.js), or zero, not holding, apart, in single file or a ring.
// The hands go to the hold, and let go, over a quarter of a second (k, sent
// with the head's turn in row 36); the hold point stays as it was while they
// let go. Without dt (asked from outside the lists), as things are now.
function crowdHold(m, a, row, dt) {
  const p = m.hold;
  let on = !!p && p.on && p.agent === a && a.state !== 3 && !(a.blend > 0.2) && (m.sq ?? 1) >= 0.85 && (p.sq ?? 1) >= 0.85;
  const gap = on ? crowdLen(p.x - m.x, p.z - m.z) : 0;
  if (gap > 1.1 || gap < 0.3) on = false;
  if (dt !== undefined) m.hk = dt < 0 ? +on : clamp((m.hk ?? 0) + (on ? 4 : -4) * dt, 0, 1);
  if (on) crowdHoldAt(m, p, gap, (m.ht = m.ht || [0, 0, 0]));
  const k = dt === undefined ? +on : m.hk;
  row[37] = row[38] = row[39] = 0;
  if (!(k > 0) || !m.ht) return;
  row[36] = clamp(m.hy ?? 0, -0.75, 0.75) + 2 * Math.max(1, Math.round(k * 20));
  row[37] = m.ht[0];
  row[38] = m.ht[1];
  row[39] = m.ht[2];
}
// Umbrellas under cover. People lower and furl them a step under a roof
// that runs on ahead (the viaduct's deck, a station or temple roof, an
// arcade, a market's tarps or a stall's eaves), stand under one furled, and
// put them up again a step or two before they walk out into the rain. The
// rain's cover map (rain.js: the height at which the rain stops, painted
// round the walker) is read back once each time it is painted. The furl
// eases over about a second; a new crowd, or someone first seen with a map,
// starts as they would be.
const crowdCover = { at: null, data: null, w: 0, h: 0, x: 0, z: 0, k: 0 };
function crowdCoverAt(x, z) {
  const s = typeof rainState === 'object' && rainState ? rainState : null,
    C = crowdCover;
  if (!s || !s.coverCanvas || !s.coverAt || !s.coverFrame) return -1;
  if (C.at !== s.coverAt) {
    C.at = s.coverAt;
    const cv = s.coverCanvas,
      f = s.coverFrame.value;
    try {
      C.data = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data;
    } catch {
      C.data = null;
    }
    C.w = cv.width;
    C.h = cv.height;
    C.x = f.x;
    C.z = f.y;
    C.k = f.z;
  }
  if (!C.data) return -1;
  const u = (x - C.x) * C.k + 0.5,
    v = (z - C.z) * C.k + 0.5;
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return -1;
  return C.data[(Math.floor(v * C.h) * C.w + Math.floor(u * C.w)) * 4] * (32 / 255);
}
// Covered at d metres along the walk: over head height there and a step to
// either side, so walking along a wall or a cover's edge does not count.
function crowdUnder(m, d) {
  const fx = Math.sin(m.h),
    fz = -Math.cos(m.h),
    x = m.x + fx * d,
    z = m.z + fz * d,
    sx = -fz * 0.3,
    sz = fx * 0.3;
  return crowdCoverAt(x, z) > 2.05 && crowdCoverAt(x + sx, z + sz) > 2.05 && crowdCoverAt(x - sx, z - sz) > 2.05;
}
function crowdFurl(m, dt) {
  const known = crowdCoverAt(m.x, m.z) >= 0;
  let t = m.umbT || 0;
  // The counter is always covered, even before the rain grid streams in.
  if (m.who && m.dist < m.path[2].d + .4) t = 1;
  else if (!known) t = 0;
  else if (!t) t = crowdUnder(m, 0) && crowdUnder(m, -0.4) && crowdUnder(m, 0.9) && crowdUnder(m, 2.5) ? 1 : 0;
  else if (!crowdUnder(m, 0) || !crowdUnder(m, 1.6)) t = 0;
  m.umbT = t;
  if (dt < 0 || m.furl === undefined || (known && !m.furlKnown)) m.furl = t;
  else if (dt > 0) m.furl = clamp(m.furl + (t ? 1 : -1.35) * dt / (0.9 + 0.5 * ((m.data[11] * 31.7) % 1)), 0, 1);
  m.furlKnown = known;
  return m.furl;
}
function crowdHoldAt(m, p, gap, out) {
  const parent = m.kind === 'child' ? p : m,
    child = parent === m ? p : m,
    k = 0.04 / gap,
    px = (m.x + p.x) / 2 + (parent.x - child.x) * k + Math.sin(parent.h) * 0.06,
    pz = (m.z + p.z) / 2 + (parent.z - child.z) * k - Math.cos(parent.h) * 0.06,
    hs = m.data[0] / 1.7,
    c = Math.cos(m.h),
    s = Math.sin(m.h),
    dx = px - m.x,
    dz = pz - m.z;
  out[0] = (-c * dx - s * dz) / hs;
  out[1] = (0.475 * parent.data[0]) / hs;
  out[2] = (s * dx - c * dz) / hs;
}
// True when anyone near enough to matter is in the camera's view.
function crowdInView() {
  camera.updateMatrixWorld();
  crowd.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  crowd.frustum.setFromProjectionMatrix(crowd.matrix);
  const sphere = crowdInView.sphere || (crowdInView.sphere = new T.Sphere(new T.Vector3(), 1.4));
  for (const m of crowd.drawMembers) {
    if (!m.on) continue;
    if (crowdLen(m.x - player.x, m.z - player.z) > PEOPLE_RANGE) continue;
    sphere.center.set(m.x, 0.9, m.z);
    if (crowd.frustum.intersectsSphere(sphere)) return true;
  }
  return false;
}
// Called after the city updates (src/city.js): on travel and load a new
// crowd for the place, on a walk a top-up and the lists.
function peopleStream(force) {
  if (!crowdReady()) return;
  residentUpdate(0);
  if(typeof homeStream==='function')homeStream();
  const moved = crowdLen(player.x - crowd.at[0], player.z - crowd.at[1]);
  if (force || crowd.mode !== mode || !(moved < 60)) crowdPopulate(true);
  else crowdPopulate(false);
  crowd.at = [player.x, player.z];
  crowdLists();
  dirty = true;
}
lifeMovers.push({
  people: true,
  move(dt) {
    if (!crowd.ready || !crowd.local) return false;
    if (crowd.mode !== mode) {
      peopleStream(true);
      return true;
    }
    residentUpdate(dt);
    crowdUpdate(dt);
    // With the follow camera the final pose list is rebuilt once, after
    // player movement and reactions and before the reflection passes.
    if(typeof followView==='undefined')crowdLists();
    return crowdInView();
  },
});
