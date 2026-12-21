// House, apartment and office fronts (detail layer). Street walls get one
// entrance each: a genkan door with a porch, an old house's lattice door, a
// small apartment's steel stair and corridor, an apartment block's glass
// doors, or an office lobby. Side and back walls get utilities only. One
// seeded plan per wall drives both the drawing (houseFront) and the
// obstacles (homeBlocks), and everything painted sits on one canvas atlas.
const homeSize = 1024;
// Atlas cells in canvas pixels [x, y, w, h]; each has a 4 px gutter around it.
const homeCells = {
  doorWood: [4, 4, 120, 248],
  doorPale: [132, 4, 120, 248],
  doorSteel: [260, 4, 120, 248],
  koshi: [388, 4, 248, 248],
  autoDoor: [644, 4, 248, 248],
  frosted: [900, 4, 120, 120],
  intercom: [900, 132, 56, 56],
  lamp: [964, 132, 56, 56],
  vent: [900, 196, 56, 56],
  meter: [964, 196, 56, 56],
  block: [4, 260, 248, 184],
  boards: [260, 260, 248, 184],
  mailbank: [516, 260, 248, 184],
  letterbox: [772, 260, 120, 88],
  panel: [900, 260, 120, 184],
  heater: [772, 356, 120, 88],
  plant0: [4, 452, 120, 120],
  plant1: [132, 452, 120, 120],
  plant2: [260, 452, 120, 120],
  plant3: [388, 452, 120, 120],
  hedge: [516, 452, 248, 120],
  bike: [772, 452, 248, 120],
  louvre: [4, 580, 248, 120],
  tin: [260, 580, 120, 248],
  plaque: [388, 580, 120, 56],
  officeDoor: [516, 580, 248, 248],
  tiles: [772, 580, 248, 248],
  styro: [388, 644, 120, 56],
  ivy0: [4, 836, 120, 184],
  ivy1: [132, 836, 120, 184],
  kawara: [260, 836, 248, 40],
  solar: [260, 884, 248, 136],
  punched: [516, 836, 248, 184],
  ribbed: [772, 836, 248, 184],
};
// Painted windows of the ground storey, as the façade shader draws them:
// each wall repeats its cell max(1, round(w / 5)) times, two bays per cell.
const homeRects = [
  [0.14, 0.3, 0.86, 0.8],
  [0.27, 0.34, 0.73, 0.78],
  [0.1, 0.06, 0.9, 0.84],
  [0.16, 0.3, 0.84, 0.78],
  [0.0, 0.25, 1.0, 0.96],
  [0.2, 0.32, 0.8, 0.78],
  [0.03, 0.36, 0.97, 0.8],
  [0.26, 0.38, 0.74, 0.76],
  [0, 0, 0, 0],
];
function homeWindows(w, first, f) {
  const rect = f >= 6 ? homeRects[f - 6] : [0.12, 0.23, 0.87, 0.75],
    n = 2 * Math.max(1, Math.round(w / 5)),
    bay = w / n,
    list = [];
  for (let j = 0; j < n; j++)
    list.push({
      x: (j + 0.5) * bay - w / 2,
      half: ((rect[2] - rect[0]) * bay) / 2,
      top: -0.08 + rect[3] * (first + 0.08),
      bottom: -0.08 + rect[1] * (first + 0.08),
      pier: (1 - rect[2] + rect[0]) * bay,
      edge: (j + 1) * bay - w / 2,
    });
  return list;
}
// A vertical quad facing +z with an atlas cell, or part of one (cut is
// [x0, y0, x1, y1] in fractions of the cell, y up).
function homeFace(x0, y0, x1, y1, z, cell, tint = white, cut) {
  const [cx, cy, cw, ch] = homeCells[cell],
    [a, b, c, d] = cut || [0, 0, 1, 1],
    u0 = (cx + a * cw) / homeSize,
    u1 = (cx + c * cw) / homeSize,
    v0 = 1 - (cy + ch - b * ch) / homeSize,
    v1 = 1 - (cy + ch - d * ch) / homeSize;
  quad(pos(x0, y0, z), pos(x1, y0, z), pos(x1, y1, z), pos(x0, y1, z), tint, 'homeAtlas', u1 - u0, v1 - v0, u0, v0);
}
// A tiled run of a cell that stands for cellW × cellH metres.
function homeTiled(x0, y0, x1, y1, z, cell, cellW, cellH, tint = white) {
  for (let x = x0; x < x1 - 0.01; x += cellW)
    for (let y = y0; y < y1 - 0.01; y += cellH) {
      const X = Math.min(x1, x + cellW),
        Y = Math.min(y1, y + cellH);
      homeFace(x, y, X, Y, z, cell, tint, [0, 0, (X - x) / cellW, (Y - y) / cellH]);
    }
}
// A potted plant: the pot as a box and two crossed sprites of foliage.
function homePot(...args) {
  return cityPart('Planter', () => drawHomePot(...args));
}
function drawHomePot(x, z, s, kind, pot) {
  // A turned pot with a rim, soil, a saucer and a plant (streets-life.js).
  if (typeof lifePot === 'function') {
    const [u, v] = world(x, z),
      r = random(Math.abs(Math.floor(u * 131 + v * 71)) + 1),
      R = 0.14 * s;
    lifePot(x, z, R, R * (1.05 + r() * 0.4), (pot % 7) + kind, lifePickPlant(R, r), r);
    return;
  }
  const ph = 0.22 * s,
    pw = 0.26 * s;
  box(x, 0, z, pw, ph, pw, pot);
  const cell = 'plant' + kind,
    size = 0.62 * s,
    y = ph * 0.55;
  homeFace(x - size / 2, y, x + size / 2, y + size, z, cell);
  at(x, z, PI / 2, () => homeFace(-size / 2, y, size / 2, y + size, 0, cell));
}
// A bicycle parked at (x, z), turned by yaw from lying along the wall.
function homeBike(x, z, yaw, tint) {
  if (typeof bicycleAt === 'function' && bicycleAt(x, z, yaw)) return;
  at(x, z, yaw, () => homeFace(-0.9, 0, 0.9, 1.08, 0, 'bike', tint));
}
// Outline paths of all buildings, to measure the room in front of a wall.
let homeOutlines = null;
function homeBuilding(u, v) {
  if (!homeOutlines) {
    homeOutlines = new Set();
    for (const s of sectors.values()) for (const b of s.buildings) homeOutlines.add(b.p);
  }
  for (const path of solids.get(hash(u, v)) || []) if (homeOutlines.has(path) && inside(u, v, path)) return true;
  return false;
}
// How far out from the wall at local x things may stand: half the gap to the
// building opposite less a walking lane, and never onto a road's carriageway.
function homeDepth(x, roads) {
  let depth = 0.9;
  for (let z = 0.3; z <= 3.3; z += 0.3) {
    const [u, v] = world(x, z);
    if (homeBuilding(u, v)) depth = Math.min(depth, z / 2 - 0.75);
    for (const [a, b, c, d, k] of roads) {
      const t = clamp(((u - a) * (c - a) + (v - b) * (d - b)) / ((a - c) ** 2 + (b - d) ** 2 || 1), 0, 1);
      if (Math.hypot(a + t * (c - a) - u, b + t * (d - b) - v) < widths[k] * 0.5 + (k < 2 ? 0.9 : 0.15))
        depth = Math.min(depth, z - 0.3);
    }
    if (depth < z) break;
  }
  return Math.max(0, depth);
}
// The plan for one wall, cached by building and wall position: kind of front,
// entrance position, and the solid footprints that homeBlocks registers.
const homePlans = new Map();
function homePlan(w, h, first, floors, f, seed) {
  const [u, v] = world(0, 0),
    id = seed + ':' + Math.round(u * 10) + ':' + Math.round(v * 10) + ':' + Math.round(w * 10);
  if (homePlans.has(id)) return homePlans.get(id);
  const r = random((seed ^ Math.imul(Math.round(u * 7), 73856093) ^ Math.imul(Math.round(v * 7), 19349663)) >>> 0),
    rb = random(seed ^ 0x2f6a91),
    cell = f >= 6 ? f - 6 : -1,
    front = streetFacing(),
    plan = { front, solids: [], seed: (r() * 1e9) | 0, at: [u, v, ...world(0, 1)] };
  homePlans.set(id, plan);
  // Things the wall already has: the drain pipe at the left end, and a ground
  // compressor beside it on some walls (buildingDetail).
  plan.left = -w / 2 + (w > 4.5 && seed % 3 === 1 ? 1.5 : w > 5 ? 0.45 : 0.25);
  plan.right = w / 2 - 0.25;
  const office = cell === facadeCell.curtain || cell === facadeCell.brown || f === 2,
    old = floors <= 2 && (cell === facadeCell.mortar || cell === facadeCell.alc || f === 3) && rb() < 0.45,
    flat = (cell === facadeCell.alc || cell === facadeCell.mortar) && floors >= 2 && floors <= 3 && rb() < 0.4;
  if (!front) {
    plan.kind = 'side';
    homeEscapePlan(plan, w, floors, f, seed);
    return plan;
  }
  const roads = [];
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) roads.push(...(sectors.get(hash(u + i * size, v + j * size, size))?.roads || []));
  plan.depthL = homeDepth(-w / 4, roads);
  plan.depthR = homeDepth(w / 4, roads);
  plan.depthC = homeDepth(0, roads);
  plan.depth = Math.min(plan.depthL, plan.depthR, plan.depthC);
  plan.kind = office && floors >= 3 ? 'office' : floors >= 4 ? 'block' : flat && w > first * 1.18 + 4.5 && plan.depth > 0.85 ? 'flat' : old ? 'old' : 'house';
  const wins = homeWindows(w, first, f);
  // The entrance covers one painted window, chosen away from both ends.
  const usable = wins.filter((o) => o.x - o.half > plan.left + 0.2 && o.x + o.half < plan.right - 0.1);
  const pickFrom = usable.length ? usable : wins;
  const door = pickFrom[Math.floor(r() * pickFrom.length)];
  plan.door = clamp(door.x, plan.left + 1, plan.right - 1);
  plan.win = door;
  plan.wins = wins;
  if (plan.kind === 'flat') {
    plan.run = first * 1.18;
    plan.stair = w / 2 - plan.run - 0.35;
    const low = plan.run * Math.min(1, 1.95 / first);
    plan.solids.push([plan.stair + plan.run - low / 2, 0.44, low, 0.9]);
    const cx0 = -w / 2 + 0.1;
    // Ground-floor doors replace every other painted window.
    plan.flatDoors = [];
    for (const o of wins)
      if (o.x - o.half > cx0 + 0.15 && o.x + o.half < plan.stair - 0.1 && !plan.flatDoors.some((p) => o.x - p.x < 3))
        plan.flatDoors.push(o);
    plan.flatBikes = [];
    for (let x = cx0 + 0.9; x < plan.stair - 0.8; x += 0.62)
      if (r() < 0.45 && !plan.flatDoors.some((o) => Math.abs(o.x - x) < o.half + 0.75)) plan.flatBikes.push(x);
    if (plan.flatBikes.length) {
      const a = Math.min(...plan.flatBikes) - 0.8,
        b = Math.max(...plan.flatBikes) + 0.8;
      plan.solids.push([(a + b) / 2, 0.45, b - a, 0.9]);
    }
    plan.door = null;
    return plan;
  }
  const d = plan.depth;
  plan.fence = null;
  plan.garage = null;
  if (plan.kind === 'house' && w > 7.5 && r() < 0.3) {
    // A garage under a roller shutter at the far end from the door.
    const gw = 2.4 + r() * 0.4,
      onRight = plan.door < 0;
    const g0 = onRight ? Math.max(plan.door + 1.1, plan.right - 0.1 - gw) : plan.left + 0.1,
      g1 = onRight ? plan.right - 0.1 : Math.min(plan.door - 1.1, plan.left + 0.1 + gw);
    if (g1 - g0 > 2.2) plan.garage = [g0, g1];
  }
  if ((plan.kind === 'house' || plan.kind === 'old') && !plan.garage && d >= 0.8 && w > 4 && r() < (plan.kind === 'old' ? 0.3 : 0.62)) {
    // A low wall or fence 0.8 m out, with a gap for the gate before the door.
    plan.fence = { z: Math.min(0.88, d), type: r() < 0.55 ? 'block' : r() < 0.6 ? 'louvre' : 'hedge', h: 1 + r() * 0.25 };
    const g0 = plan.door - 0.62,
      g1 = plan.door + 0.62,
      fz = plan.fence.z + 0.06;
    if (g0 - plan.left > 0.3) plan.solids.push([(plan.left + g0) / 2, fz / 2, g0 - plan.left, fz]);
    if (plan.right - g1 > 0.3) plan.solids.push([(plan.right + g1) / 2, fz / 2, plan.right - g1, fz]);
  }
  // A bicycle against the wall, on the side of the door with more room.
  plan.bike = null;
  if (!plan.fence && !plan.garage && plan.kind !== 'office' && d >= 0.65 && r() < 0.55) {
    const roomL = plan.door - 0.7 - plan.left,
      roomR = plan.right - plan.door - 0.7;
    const side = roomR > roomL ? 1 : -1,
      room = Math.max(roomL, roomR);
    if (room > 1.9) {
      const x = side > 0 ? plan.door + 0.7 + 0.95 + r() * (room - 1.9) : plan.door - 0.7 - 0.95 - r() * (room - 1.9);
      plan.bike = { x, z: 0.42, tint: [0xffffff, 0xcfe0ff, 0xffd9d0, 0xd9e8c9, 0x9a9a9a][Math.floor(r() * 5)] };
      plan.solids.push([x, 0.35, 1.8, 0.6]);
    }
  }
  if (plan.kind === 'block' && d >= 0.85 && w > 10) {
    // Covered bicycle parking along the far side from the drain pipe.
    const x1 = plan.right - 0.2,
      x0 = Math.max(plan.door + 2.1, x1 - 4.5);
    if (x1 - x0 > 2.4) {
      plan.rack = [x0, x1];
      plan.solids.push([(x0 + x1) / 2, 0.45, x1 - x0, 0.9]);
    }
  }
  if (plan.kind === 'block' || plan.kind === 'office') {
    plan.recess = d >= 0.4 ? 0.4 : 0.12;
    if (d >= 0.4) for (const s of [-1, 1]) plan.solids.push([plan.door + s * 1.07, 0.2, 0.3, 0.4]);
    if (plan.kind === 'block' && d >= 0.4) {
      plan.pillar = plan.door - 1.25;
      plan.solids.push([plan.pillar, 0.66, 0.3, 0.22]);
    }
  }
  if ((plan.kind === 'block' || plan.kind === 'office') && d >= 0.55) {
    // Planters either side of the entrance.
    plan.planters = [];
    for (const s of [-1, 1]) {
      const x = plan.door + s * (plan.kind === 'office' ? 1.9 : 2.0);
      if (x - 0.65 > plan.left && x + 0.65 < plan.right && !(plan.rack && x + 0.65 > plan.rack[0])) {
        plan.planters.push(x);
        plan.solids.push([x, 0.28, 1.2, 0.5]);
      }
    }
  }
  homeShelfPlan(plan);
  homeBalconyPlan(plan, w, floors, f);
  return plan;
}
// A small steel balcony on the first floor of some two- and three-storey
// houses, in front of one painted window away from the wall ends.
function homeBalconyPlan(plan, w, floors, f) {
  const r = random((plan.seed ^ 0x6c8e9cf5) >>> 0),
    cell = f >= 6 ? f - 6 : -1;
  if (!(plan.kind === 'house' || plan.kind === 'old') || floors < 2 || floors > 3 || w < 4.5 || r() > 0.42) return;
  if (cell < 0 || [facadeCell.curtain, facadeCell.brown, facadeCell.beige, facadeCell.utility].includes(cell)) return;
  const rect = facadeCells[cell][1],
    bays = Math.max(1, Math.round(w / 3.6)),
    bw = w / bays,
    k = Math.floor(r() * bays),
    x0 = Math.max(-w / 2 + 0.4, -w / 2 + (k + rect[0]) * bw - 0.35),
    x1 = Math.min(w / 2 - 0.45, -w / 2 + (k + rect[2]) * bw + 0.35);
  if (x1 - x0 < 1.6) return;
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 4)
    for (const z of [0.25, 0.6, 1.0]) if (homeBuilding(...world(x, z))) return;
  plan.balcony = [x0, x1];
}
// A steel fire escape on a side wall of some mid-rise blocks, at the left
// end, where nothing stands within 2.4 m of the wall and no road is close.
function homeEscapePlan(plan, w, floors, f, seed) {
  const cell = f >= 6 ? f - 6 : -1,
    r = random((plan.seed ^ 0x7e5ca9e1) >>> 0);
  if (floors < 4 || floors > 9 || w < 9.5 || r() > 0.42) return;
  if ([1, 3, 5].includes(f) || cell === facadeCell.beige || cell === facadeCell.curtain) return;
  const x0 = -w / 2 + (w > 4.5 && seed % 3 === 1 ? 1.45 : 0.45),
    len = 4.3,
    depth = 0.9,
    own = typeof reliefBuilding === 'function' ? reliefBuilding(seed)?.p : null;
  for (let x = x0 - 0.3; x <= x0 + len + 0.3; x += 0.4)
    for (let z = 0.3; z <= 2.4; z += 0.3) {
      const [u, v] = world(x, z);
      if (homeBuilding(u, v) || (z <= 1.5 && nearRoad(u, v)) || !inside(u, v, data.border)) return;
      for (const path of solids.get(hash(u, v)) || []) if (path !== own && fixedSolids.has(path) && inside(u, v, path)) return;
    }
  plan.escape = { x0, len, depth };
  plan.solids.push([x0 + len / 2, depth / 2 + 0.03, len, depth + 0.06]);
  plan.left = Math.max(plan.left, x0 + len + 0.3);
}
// A two-tier shelf of bonsai and small pots beside the door of old houses
// (and a few others), on the side with more room.
function homeShelfPlan(plan) {
  const r = random((plan.seed ^ 0x3b9ac9ff) >>> 0),
    old = plan.kind === 'old';
  if (!(old || (plan.kind === 'house' && r() < 0.22)) || plan.fence || plan.garage || plan.depth < 0.5 || r() > 0.7) return;
  // Keep clear of the letterbox beside the door, and of an old house's
  // umbrella stand on the other side (homeGenkan).
  const dw = old ? 1.7 : 0.88,
    side = plan.door + dw / 2 + 0.3 < plan.right ? 1 : -1,
    gap = old ? 1.45 : 1.0;
  let spans = [
    [plan.left + 0.1, plan.door - gap],
    [plan.door + gap, plan.right - 0.1],
  ];
  if (old) spans = [side > 0 ? spans[1] : spans[0]];
  spans = spans.filter(([a, b]) => !(plan.bike && a < plan.bike.x + 1.05 && b > plan.bike.x - 1.05));
  if (!spans.length) return;
  const [a, b] = spans.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0],
    len = Math.min(1.9, b - a);
  if (len < 0.9) return;
  const x0 = plan.door < (a + b) / 2 ? a : b - len;
  plan.shelf = [x0, x0 + len];
  plan.solids.push([x0 + len / 2, 0.22, len, 0.44]);
}
// Obstacles for the plan, registered by the city layer (src/city.js house()).
function homeBlocks(w, h, first, floors, f, seed) {
  const plan = homePlan(w, h, first, floors, f, seed);
  for (const [x, z, sw, sd] of plan.solids) obstacle(x, z, sw, sd);
}
// Ground spans that wallClutter took on this wall (shutters, mailboxes, meters).
let homeTakenSpans = [];
function homeTaken(x0, x1) {
  homeTakenSpans.push([x0, x1]);
}
// Draws the plan (detail layer, from buildingDetail).
function houseFront(w, h, first, floors, f, seed) {
  const plan = homePlan(w, h, first, floors, f, seed),
    r = random(plan.seed);
  const spans = homeTakenSpans;
  homeTakenSpans = [];
  if (plan.kind === 'side') return homeSide(w, h, first, floors, f, seed, plan, r, spans);
  if (plan.kind === 'flat') return homeFlat(w, h, first, floors, plan, r);
  if (plan.kind === 'block') homeLobby(w, first, plan, r, false);
  else if (plan.kind === 'office') homeLobby(w, first, plan, r, true);
  else homeGenkan(w, first, plan, r, plan.kind === 'old');
  if (plan.fence) homeFence(w, plan, r);
  if (plan.bike) homeBike(plan.bike.x, plan.bike.z, 0, plan.bike.tint);
  if (plan.rack) homeRack(plan, r);
  for (const x of plan.planters || []) {
    box(x, 0, 0.28, 1.2, 0.42, 0.5, 0xbdb4a5);
    homeFace(x - 0.62, 0.38, x + 0.62, 0.98, 0.3, 'hedge', 0xe6f0d8);
    homeFace(x - 0.62, 0.38, x + 0.62, 0.9, 0.12, 'hedge', 0xc9d9bd);
  }
  if (plan.garage) {
    const [g0, g1] = plan.garage,
      top = Math.min(2.4, first - 0.35);
    utilityQuad(g0, 0, g1, top, 0.035, 0);
    box((g0 + g1) / 2, top, 0.16, g1 - g0 + 0.12, 0.32, 0.32, 0x9a9d9e);
    for (const s of [g0, g1]) box(s, 0, 0.05, 0.07, top, 0.09, 0x878a8b);
    floor((g0 + g1) / 2, 0.01, 0.45, g1 - g0, 0.9, 0xbdb4a5);
  }
  if (plan.kind !== 'old' && !plan.fence) homePots(plan, r, w, 0.6);
  // Meters and the gas riser that wallClutter leaves to this layer on fronts.
  let meters = null;
  if (plan.kind !== 'office') {
    meters = homeSpot(plan, 0.5);
    if (meters !== null) homeMeters(meters, first);
  }
  if (plan.kind === 'house' || plan.kind === 'old') homeExtras(w, h, first, floors, f, plan, meters);
}
// Iron grilles over the ground-floor windows, the bonsai shelf and a creeper
// up the wall end away from the door. Seeded apart from the older choices.
function homeExtras(w, h, first, floors, f, plan, meters) {
  const r = random((plan.seed ^ 0x1d2c3b4a) >>> 0),
    cell = f >= 6 ? f - 6 : -1,
    painted = cell >= 0 && ![facadeCell.curtain, facadeCell.brown, facadeCell.beige, facadeCell.utility].includes(cell);
  if (painted && r() < (plan.kind === 'old' ? 0.75 : 0.55)) {
    const tint = [0x9a9d9c, 0x6f6a62, 0xb9b8b0][Math.floor(r() * 3)];
    for (const o of plan.wins) {
      if (o === plan.win || Math.abs(o.x - plan.door) < o.half + 1.0 || o.top - o.bottom < 0.4) continue;
      if (o.x - o.half < plan.left - 0.1 || o.x + o.half > plan.right + 0.1) continue;
      if (plan.garage && o.x + o.half > plan.garage[0] - 0.1 && o.x - o.half < plan.garage[1] + 0.1) continue;
      homeGrille(o, tint);
    }
  }
  if (plan.shelf) homeShelf(plan, r);
  if (plan.balcony) homeBalcony(plan, first, random((plan.seed ^ 0x2b7e1516) >>> 0));
  if (r() < (plan.kind === 'old' ? 0.6 : 0.3)) {
    // The end of the wall away from the door, out to the first window edge.
    const right = plan.door < 0,
      bays = Math.max(1, Math.round(w / 3.6)),
      rect = f >= 6 ? facadeCells[f - 6][1] : [0.2, 0.2, 0.8, 0.8],
      upper = floors > 1 ? (right ? 1 - rect[2] : rect[0]) * (w / bays) : 9,
      ground = right ? w / 2 - (plan.wins.at(-1).x + plan.wins.at(-1).half) : plan.wins[0].x - plan.wins[0].half + w / 2,
      span = Math.min(upper, ground, 1.4) - (right ? 0.08 : 0.3);
    const end = right ? w / 2 - 0.06 : -w / 2 + 0.3,
      x0 = right ? end - span : end,
      x1 = right ? end : end + span;
    const used =
      (meters !== null && meters > x0 - 0.4 && meters < x1 + 0.4) ||
      (plan.shelf && plan.shelf[1] > x0 && plan.shelf[0] < x1) ||
      (plan.garage && plan.garage[1] > x0 - 0.2 && plan.garage[0] < x1 + 0.2);
    if (span > 0.42 && !used) reliefIvy(x0, x1, Math.min(h - 0.1, 2.2 + r() * 4), Math.floor(r() * 2));
  }
}
// The first-floor balcony of plan.balcony: slab, rails, and laundry on a
// pole between two wall brackets, or a futon over the rail.
function homeBalcony(plan, first, r) {
  const [x0, x1] = plan.balcony,
    cx = (x0 + x1) / 2,
    len = x1 - x0,
    d = 0.82,
    metal = [0xb7b9b8, 0x8d8a84, 0x5b5148, 0xd8d6cf][Math.floor(r() * 4)];
  box(cx, first - 0.12, d / 2, len, 0.12, d, 0xb9b3a7);
  wall(cx, first, d, len, 1.0, metal, 'rails', Math.max(1, Math.round(len / 0.7)), 1);
  for (const x of [x0 + 0.02, x1 - 0.02]) at(x, d / 2, PI / 2, () => wall(0, first, 0, d, 1.0, metal, 'rails', 1.2, 1));
  box(cx, first + 1.0, d, len + 0.04, 0.05, 0.06, metal);
  for (const x of [x0 + 0.02, x1 - 0.02]) box(x, first + 1.0, d / 2, 0.05, 0.05, d, metal);
  if (r() < 0.78) {
    const y = first + 1.78;
    for (const x of [x0 + 0.12, x1 - 0.12]) strut([x, y + 0.12, 0.02], [x, y, 0.56], 0.04, 0x9fa3a6);
    strut([x0 + 0.1, y, 0.56], [x1 - 0.1, y, 0.56], 0.035, 0x9fa3a6);
    for (let x = x0 + 0.25; x < x1 - 0.42; x += 0.3 + r() * 0.24)
      if (r() < 0.82) {
        const cw = 0.24 + r() * 0.28,
          ch = 0.35 + r() * 0.5,
          tint = laundryColors[Math.floor(r() * 8)];
        // Clothes on hangers swing in the wind (wind.js).
        if (typeof windLinen === 'function') windLinen(x + cw / 2, y - 0.04 - ch, 0.56, cw, ch, tint, windPhase(x, y));
        else wall(x + cw / 2, y - 0.04 - ch, 0.56, cw, ch, tint);
      }
    if (typeof windSpot === 'function') windSpot(...pos(cx, y - 0.4, 0.56), len / 2, 40);
  } else {
    const fw = Math.min(len - 0.3, 1 + r() * 0.5),
      tint = [0xf1eee6, 0xe7c9c4, 0xc9d6e6, 0xe9dfc2][Math.floor(r() * 4)];
    wall(cx, first + 0.36, d + 0.05, fw, 0.66, tint);
    quad(pos(cx - fw / 2, first + 1.02, d + 0.05), pos(cx + fw / 2, first + 1.02, d + 0.05), pos(cx + fw / 2, first + 1.02, d - 0.08), pos(cx - fw / 2, first + 1.02, d - 0.08), tint);
    wall(cx, first + 0.55, d - 0.08, fw, 0.47, tint);
  }
  if (r() < 0.5) for (let x = x0 + 0.3; x < x0 + Math.min(1.4, len - 0.5); x += 0.36) reliefPot(x, first, d - 0.22, 0.6 + r() * 0.35, Math.floor(r() * 4));
}
// A window grille: a frame top and bottom and a run of iron bars.
function homeGrille(o, tint) {
  const x0 = o.x - o.half - 0.05,
    x1 = o.x + o.half + 0.05,
    y0 = o.bottom - 0.05,
    y1 = o.top + 0.05;
  wall(o.x, y0, 0.075, x1 - x0, y1 - y0, tint, 'rails', Math.max(1, Math.round((x1 - x0) / 0.8)), 1);
  reliefLedge(x0, x1, y1 - 0.02, y1 + 0.03, 0, 0.1, tint);
  reliefLedge(x0, x1, y0 - 0.03, y0 + 0.02, 0, 0.1, tint);
  for (const x of [x0, x1 - 0.03]) reliefLedge(x, x + 0.03, y0, y1, 0, 0.1, tint, 'top bottom');
}
// The bonsai shelf of plan.shelf: two stepped boards on posts with pots.
function homeShelf(plan, r) {
  const [x0, x1] = plan.shelf,
    cx = (x0 + x1) / 2,
    len = x1 - x0,
    wood = 0x7b5b40,
    post = 0x5a4232;
  box(cx, 0.36, 0.25, len, 0.035, 0.34, wood);
  box(cx, 0.7, 0.12, len, 0.035, 0.2, wood);
  for (const x of [x0 + 0.04, x1 - 0.04]) {
    box(x, 0, 0.38, 0.05, 0.36, 0.05, post);
    box(x, 0, 0.12, 0.05, 0.7, 0.05, post);
  }
  for (const [y, z] of [[0.395, 0.27], [0.735, 0.12]])
    for (let x = x0 + 0.16; x < x1 - 0.12; x += 0.26 + r() * 0.14)
      if (r() < 0.85) homeBonsai(x, y, z, 0.75 + r() * 0.5, r);
}
// A bonsai or small plant in a shallow glazed pot standing at height y.
function homeBonsai(x, y, z, s, r) {
  if (typeof lifePot === 'function') {
    const R = 0.085 * s,
      species = r() < 0.6 ? 'pine' : ['aspidistra', 'fern', 'pansy', 'grass'][Math.floor(r() * 4)];
    lifePot(x, z, R, R * 0.75, 5 + Math.floor(r() * 3), [species, R * lifePlantSize[species] * 0.9], r, y, false);
    return;
  }
  const pot = [0x6a3f2c, 0x34495e, 0x8d6e4f, 0x2f3a33, 0xa8a49a][Math.floor(r() * 5)],
    size = 0.34 * s,
    kind = r() < 0.6 ? 3 : Math.floor(r() * 3);
  box(x, y, z, 0.2 * s, 0.07 * s, 0.14 * s, pot);
  homeFace(x - size / 2, y + 0.04 * s, x + size / 2, y + 0.04 * s + size, z, 'plant' + kind);
  at(x, z, PI / 2, () => homeFace(-size * 0.35, y + 0.04 * s, size * 0.35, y + 0.04 * s + size, 0, 'plant' + kind));
}
// A free place on the wall for something width wide: a wall end or a pier
// between painted windows, as far from the door as possible.
function homeSpot(plan, width) {
  const list = [plan.right - 0.3, plan.left + 0.3];
  for (const o of plan.wins.slice(0, -1)) if (o.pier > width + 0.25) list.push(o.edge);
  let best = null,
    far = 1.4;
  for (const x of list) {
    const gap = Math.abs(x - plan.door);
    if (gap < far || x - width / 2 < plan.left - 0.2 || x + width / 2 > plan.right + 0.2) continue;
    if (plan.bike && Math.abs(x - plan.bike.x) < 1.2) continue;
    if (plan.garage && x > plan.garage[0] - 0.4 && x < plan.garage[1] + 0.4) continue;
    if (plan.rack && x > plan.rack[0] - 0.4) continue;
    if (plan.planters && plan.planters.some((p) => Math.abs(p - x) < 0.9)) continue;
    if (plan.shelf && x > plan.shelf[0] - 0.4 && x < plan.shelf[1] + 0.4) continue;
    best = x;
    far = gap;
  }
  return best;
}
// Electric and gas meters on a wall at local x, with the yellow gas riser.
function homeMeters(x, first) {
  box(x, 1.28, 0.07, 0.24, 0.3, 0.12, 0xd8d6cd);
  homeFace(x - 0.11, 1.3, x + 0.11, 1.56, 0.132, 'meter');
  box(x, 0.55, 0.08, 0.3, 0.36, 0.16, 0xdedbd2);
  homeFace(x - 0.14, 0.57, x + 0.14, 0.89, 0.162, 'meter', 0xfff4dc);
  box(x + 0.22, 0, 0.06, 0.05, Math.min(first, 2.6), 0.05, 0xd6b443);
  box(x + 0.11, 0.42, 0.06, 0.22, 0.05, 0.05, 0xd6b443);
}
// Rows of pots along the wall, away from the door, sized to the room there.
function homePots(plan, r, w, chance) {
  if (r() > chance) return;
  const d = Math.min(plan.depthL, plan.depthR),
    big = d > 0.5 ? 1 : 0.75,
    pots = [0x9a5a3a, 0x7d4a33, 0x3d4a5a, 0xb9b3a7, 0x2f3a2f];
  for (const s of [-1, 1]) {
    if (r() < (plan.kind === 'old' ? 0.1 : 0.35)) continue;
    let x = plan.door + s * (plan.kind === 'old' ? 1.15 + r() * 0.6 : 0.85),
      n = 2 + Math.floor(r() * (plan.kind === 'old' ? 7 : 4));
    for (let i = 0; i < n; i++) {
      const sc = (0.7 + r() * 0.6) * big;
      x += s * 0.3 * sc;
      if (x < plan.left + 0.2 || x > plan.right - 0.2) break;
      if (plan.bike && Math.abs(x - plan.bike.x) < 1.05) break;
      if (plan.garage && x > plan.garage[0] - 0.3 && x < plan.garage[1] + 0.3) break;
      if (plan.planters && plan.planters.some((p) => Math.abs(x - p) < 0.85)) break;
      if (plan.shelf && x > plan.shelf[0] - 0.25 && x < plan.shelf[1] + 0.25) break;
      homePot(x, 0.24 + 0.1 * sc, sc, Math.floor(r() * 4), pots[Math.floor(r() * 5)]);
      x += s * (0.3 * sc + 0.04);
    }
  }
}
// The entrance of a house: a door in a frame set into a clad surround, a step
// up to it, a canopy, a porch light, intercom and letterbox. Old houses get a
// sliding lattice door, board cladding below the windows and an alley garden.
function homeGenkan(w, first, plan, r, old) {
  const x = plan.door,
    win = plan.win,
    dw = old ? 1.7 : 0.88,
    dh = old ? 1.9 : 2.02,
    y0 = 0.28,
    top = Math.min(first - 0.22, Math.max(y0 + dh + 0.32, win.top + 0.08)),
    sw = Math.max(dw + 0.62, 2 * win.half + 0.16),
    frame = old ? 0x4a3628 : [0x6b6a66, 0x3e3a36, 0x8d8a84, 0x5a4636][Math.floor(r() * 4)];
  // The surround hides the painted window behind it.
  if (old) homeTiled(x - sw / 2, 0, x + sw / 2, top, 0.012, 'boards', 1.6, 1.2, 0xd9c7b4);
  else {
    const clad = r();
    if (clad < 0.4) homeTiled(x - sw / 2, 0, x + sw / 2, top, 0.012, 'tiles', 1.2, 1.2, [0xffffff, 0xe8e2d8, 0xd6d0c8][Math.floor(r() * 3)]);
    else if (clad < 0.7) homeTiled(x - sw / 2, 0, x + sw / 2, top, 0.012, 'boards', 1.6, 1.2, 0xf0d8bc);
    else wall(x, 0, 0.012, sw, top, [0xe9e4da, 0xd9d4ca, 0xc9c0b2][Math.floor(r() * 3)]);
  }
  box(x, top - 0.06, 0.03, sw + 0.04, 0.06, 0.06, 0x8d8a84);
  // Frame: jambs and head stand 0.16 m proud of the door leaf.
  for (const s of [-1, 1]) box(x + s * (dw / 2 + 0.05), y0, 0.1, 0.1, dh + 0.08, 0.2, frame);
  box(x, y0 + dh, 0.1, dw + 0.2, 0.1, 0.2, frame);
  homeFace(x - dw / 2, y0, x + dw / 2, y0 + dh, 0.03, old ? 'koshi' : ['doorWood', 'doorPale', 'doorWood'][Math.floor(r() * 3)]);
  // Door handle with some depth.
  if (!old) box(x + dw / 2 - 0.12, y0 + 0.75, 0.07, 0.035, 0.42, 0.05, 0xc9c9c4);
  // Porch slab level with the plinth, and a step down to the street.
  const pd = Math.min(0.62, Math.max(0.35, plan.depthC));
  box(x, 0, pd / 2, dw + 0.5, y0, pd, 0xbdb4a5);
  box(x, 0, pd + 0.12, dw + 0.3, 0.13, 0.26, 0xc2bbb1);
  // Canopy: a slab on modern houses, a small tiled roof on old ones.
  const cy = Math.min(first - 0.1, y0 + dh + 0.24),
    cd = old ? 0.7 : 0.62 + r() * 0.3;
  if (old) {
    quad(pos(x - dw / 2 - 0.45, cy + 0.32, 0.02), pos(x + dw / 2 + 0.45, cy + 0.32, 0.02), pos(x + dw / 2 + 0.45, cy, cd), pos(x - dw / 2 - 0.45, cy, cd), 0x4c4f55, 'plain');
    box(x, cy - 0.04, cd - 0.03, dw + 0.92, 0.06, 0.08, 0x3a3d42);
    for (const s of [-1, 1]) strut([x + s * (dw / 2 + 0.3), cy + 0.25, 0.02], [x + s * (dw / 2 + 0.3), cy - 0.02, cd - 0.08], 0.05, 0x4a3628);
  } else {
    box(x, cy, cd / 2, dw + 0.7, 0.09, cd, [0xd8d4cc, 0x8d8a84, 0x55524e][Math.floor(r() * 3)]);
    box(x, cy - 0.01, cd / 2, dw + 0.5, 0.012, cd - 0.1, 0xf4f1ea);
  }
  // Porch light beside the door; a few become street lights at night.
  const side = x + dw / 2 + 0.3 < plan.right ? 1 : -1,
    lx = x + side * (dw / 2 + 0.24);
  box(lx, y0 + 1.62, 0.06, 0.12, 0.2, 0.1, 0x3a3836);
  homeFace(lx - 0.07, y0 + 1.6, lx + 0.07, y0 + 1.84, 0.115, 'lamp');
  if (r() < 0.45) luminaire(lx, 0.5, 0.26, y0 + 1.7);
  // Intercom on the other side, letterbox under the light.
  const ix = x - side * (dw / 2 + 0.2);
  box(ix, 1.32, 0.03, 0.1, 0.16, 0.04, 0xe8e6e0);
  homeFace(ix - 0.05, 1.32, ix + 0.05, 1.48, 0.052, 'intercom');
  if (!plan.fence) {
    const bx = x + side * (dw / 2 + 0.3);
    box(bx, 0.95, 0.09, 0.34, 0.4, 0.16, [0x3a3836, 0xb8b6b0, 0x5a4636, 0x6f2b25][Math.floor(r() * 4)]);
    homeFace(bx - 0.17, 0.95, bx + 0.17, 1.35, 0.172, 'letterbox');
  }
  if (old) {
    // Board cladding below the windows, an umbrella stand and the alley garden.
    const low = Math.min(0.95, plan.wins[0].bottom - 0.05);
    if (low > 0.45) {
      if (x - sw / 2 - plan.left > 0.3) homeTiled(plan.left - 0.2, 0.27, x - sw / 2, low, 0.016, 'boards', 1.6, 1.2, 0xc9b7a4);
      if (plan.right - x - sw / 2 > 0.3) homeTiled(x + sw / 2, 0.27, plan.right + 0.2, low, 0.016, 'boards', 1.6, 1.2, 0xc9b7a4);
    }
    homePots(plan, r, w, 1);
    homePots(plan, r, w, 0.5);
    const bx = x - side * (dw / 2 + 0.45);
    if (bx > plan.left && bx < plan.right) {
      pole(bx, 0, 0.3, 0.13, 0.3, [0xb83a2c, 0x3c5b8a][Math.floor(r() * 2)], 8, 0.15);
      box(bx + side * 0.4, 0, 0.3, 0.42, 0.16, 0.3, 0xf2f2ee);
      homeFace(bx + side * 0.4 - 0.2, 0.16, bx + side * 0.4 + 0.2, 0.34, 0.3, 'styro');
    }
  }
}
// A low block wall, louvred fence or hedge 0.8 m out, with gate posts.
function homeFence(w, plan, r) {
  const { z, type, h } = plan.fence,
    g0 = plan.door - 0.62,
    g1 = plan.door + 0.62,
    runs = [
      [plan.left, g0],
      [g1, plan.right],
    ];
  for (const [a, b] of runs) {
    if (b - a < 0.3) continue;
    if (type === 'block') {
      homeTiled(a, 0, b, h, z + 0.06, 'block', 1.6, 1.2);
      homeTiled(a, 0, b, h, z - 0.06, 'block', 1.6, 1.2, 0xd8d8d4);
      box((a + b) / 2, h, z, b - a, 0.05, 0.14, 0xa9a69e);
    } else if (type === 'louvre') {
      box((a + b) / 2, 0, z, b - a, 0.4, 0.14, 0xa9a69e);
      homeTiled(a, 0.4, b, h + 0.15, z + 0.03, 'louvre', 1.6, 0.75);
      for (let x = a + 0.04; x < b; x += 1.6) box(x, 0.4, z, 0.06, h - 0.25, 0.06, 0x3c3a36);
    } else {
      box((a + b) / 2, 0, z, b - a, 0.3, 0.2, 0xbdb4a5);
      for (const dz of [0.1, -0.08]) homeTiled(a, 0.2, b, h + 0.1, z + dz, 'hedge', 1.6, h - 0.09, dz > 0 ? 0xd4e4c4 : 0xb8c8a8);
    }
    // Returns back to the house at the ends.
    for (const e of [a, b])
      if (e === plan.left || e === plan.right) box(e, 0, (z + 0.13) / 2, 0.12, type === 'hedge' ? 0.3 : 0.5, z - 0.13, 0xa9a69e);
  }
  // Gate posts, the letterbox and intercom on one of them, an open gate leaf.
  const post = type === 'hedge' ? 0xbdb4a5 : [0xbdb4a5, 0x8d8a84, 0xc9c1b4][Math.floor(r() * 3)];
  for (const s of [-1, 1]) box(plan.door + s * 0.62, 0, z, 0.22, h + 0.18, 0.22, post);
  const bx = plan.door + 0.62;
  box(bx, h - 0.22, z + 0.15, 0.3, 0.32, 0.1, 0x3a3836);
  homeFace(bx - 0.15, h - 0.22, bx + 0.15, h + 0.1, z + 0.201, 'letterbox');
  homeFace(plan.door - 0.67, h - 0.2, plan.door - 0.57, h - 0.04, z + 0.112, 'intercom');
  at(plan.door - 0.5, z, -PI / 2 + 0.35, () => wall(0.27, 0.08, 0, 0.54, h - 0.1, 0xbbbdba, 'rails', 6, 1));
  // Shrubs in the strip behind the fence.
  for (const [a, b] of runs)
    for (let x = a + 0.5; x < b - 0.4; x += 1.1 + r() * 1.2)
      if (r() < 0.6) homeFace(x - 0.5, 0.2, x + 0.5, h + 0.35 + r() * 0.4, z * 0.5, 'plant' + Math.floor(r() * 2), 0xdfe8d0);
}
// Glass doors of an apartment block or office: clad surround, recessed
// frame, canopy with a downlight, steps, intercom panel and mailboxes.
function homeLobby(w, first, plan, r, office) {
  const x = plan.door,
    win = plan.win,
    dw = 1.8,
    dh = 2.2,
    y0 = 0.16,
    top = Math.min(first - 0.12, Math.max(2.75, win.top + 0.1)),
    sw = Math.max(3, 2 * win.half + 0.3),
    clad = office ? [0x9d9a93, 0x6e6c6a, 0xc4c2bc][Math.floor(r() * 3)] : [0xffffff, 0xe6dccb, 0xcfc6b8][Math.floor(r() * 3)];
  homeTiled(x - sw / 2, 0, x + sw / 2, top, 0.012, 'tiles', 1.2, 1.2, clad);
  // Side walls of the recess and the frame.
  for (const s of [-1, 1]) {
    box(x + s * (dw / 2 + 0.17), 0, plan.recess / 2, 0.3, top, plan.recess, clad === 0xffffff ? 0xe9e4da : clad);
    box(x + s * (dw / 2 + 0.03), y0, 0.05, 0.06, dh, 0.1, office ? 0x3a3c40 : 0xb9bcbd);
  }
  box(x, y0 + dh, 0.05, dw + 0.06, 0.1, 0.1, office ? 0x3a3c40 : 0xb9bcbd);
  homeFace(x - dw / 2, y0, x + dw / 2, y0 + dh, 0.03, office ? 'officeDoor' : 'autoDoor');
  // A transom over the door, then the canopy slab and its downlight.
  wall(x, y0 + dh + 0.1, 0.03, dw, top - y0 - dh - 0.1, 0x2b3b48);
  const cy = Math.min(first - 0.08, top + 0.02),
    cd = 1.25;
  box(x, cy, cd / 2, sw + 0.3, 0.16, cd, office ? 0x6e6c6a : 0xd8d4cc);
  box(x, cy - 0.005, cd / 2 + 0.25, 0.3, 0.01, 0.3, cream, 'glow');
  luminaire(x, 0.7, office ? 0.35 : 0.42, cy - 0.1);
  // Steps.
  box(x, 0, 0.42, dw + 1.2, y0, 0.84, 0xbdb4a5);
  box(x, 0, 0.98, dw + 1.4, 0.08, 0.3, 0xc2bbb1);
  if (office) {
    box(x - dw / 2 - 0.72, 1.35, 0.02, 0.5, 0.3, 0.02, 0xc9c9c4);
    homeFace(x - dw / 2 - 0.96, 1.36, x - dw / 2 - 0.48, 1.64, 0.032, 'plaque');
    return;
  }
  // Intercom panel on a short pillar, mailboxes on the clad wall beside it.
  if (plan.pillar !== undefined) {
    const px = plan.pillar;
    box(px, 0, 0.66, 0.3, 1.3, 0.22, 0x8d8a84);
    homeFace(px - 0.13, 0.78, px + 0.13, 1.22, 0.772, 'panel');
  } else {
    box(x - dw / 2 - 0.5, 0.95, 0.03, 0.3, 0.46, 0.04, 0x8d8a84);
    homeFace(x - dw / 2 - 0.63, 0.97, x - dw / 2 - 0.37, 1.39, 0.052, 'panel');
  }
  const mx = x + dw / 2 + 0.36 + 0.55;
  if (mx + 0.6 < plan.right && !(plan.rack && mx + 0.6 > plan.rack[0])) {
    box(mx, 0.55, 0.1, 1.1, 1.05, 0.2, 0xa9adb0);
    homeFace(mx - 0.53, 0.58, mx + 0.53, 1.57, 0.202, 'mailbank');
  }
}
// Covered bicycle parking: a polycarbonate roof on steel posts over bikes
// standing at an angle to the wall.
function homeRack(plan, r) {
  const [x0, x1] = plan.rack;
  for (const x of [x0 + 0.1, x1 - 0.1]) box(x, 0, 0.85, 0.07, 2.05, 0.07, 0x5b6066);
  quad(pos(x0, 2.25, 0), pos(x1, 2.25, 0), pos(x1, 2.05, 1.05), pos(x0, 2.05, 1.05), 0xcfe3e8);
  box((x0 + x1) / 2, 2.02, 1.0, x1 - x0, 0.06, 0.08, 0x5b6066);
  box((x0 + x1) / 2, 0.05, 0.25, x1 - x0, 0.05, 0.05, 0x8d9093);
  for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.55 + r() * 0.15)
    if (r() < 0.8) homeBike(x, 0.45, -0.52, [0xffffff, 0xcfe0ff, 0xffd9d0, 0x9a9a9a, 0xd9e8c9][Math.floor(r() * 5)]);
}
// A small apartment block (apāto): a steel stair up to an open corridor along
// the street wall, steel doors between the windows, a row of letterboxes.
function homeFlat(w, h, first, floors, plan, r) {
  const steel = [0x5b6066, 0x6b5b4b, 0x4c5a52][Math.floor(r() * 3)],
    run = plan.run,
    xc = plan.stair,
    n = Math.round(first / 0.2);
  for (const zz of [0.06, 0.94])
    quad(pos(xc + run, -0.02, zz), pos(xc, first - 0.12, zz), pos(xc, first + 0.12, zz), pos(xc + run, 0.22, zz), steel);
  for (let i = 1; i < n; i++) {
    const t = i / n,
      x = xc + run * (1 - t),
      y = first * t;
    floor(x, y, 0.5, 0.24, 0.84, 0x6d7177);
    wall(x + 0.12, y - first / n, 0.5, 0.02, first / n, 0x5b6066);
  }
  strut([xc + run, 0.9, 0.98], [xc, first + 0.95, 0.98], 0.05, steel);
  for (let k = 0; k < 4; k++) {
    const x = xc + run * (1 - (k + 0.5) / 4);
    strut([x, first * ((k + 0.5) / 4) + 0.02, 0.98], [x, first * ((k + 0.5) / 4) + 0.95, 0.98], 0.03, steel);
  }
  // Corridor slab, its rail and the posts that carry it.
  const cx0 = -w / 2 + 0.1,
    cx1 = xc + 0.05;
  box((cx0 + cx1) / 2, first - 0.16, 0.5, cx1 - cx0, 0.16, 1.0, 0xa9a69e);
  wall((cx0 + cx1) / 2, first, 1.0, cx1 - cx0, 1.0, 0xbbbdba, 'rails', Math.round((cx1 - cx0) / 0.65), 1);
  box((cx0 + cx1) / 2, first + 1.0, 1.0, cx1 - cx0, 0.05, 0.06, steel);
  box((cx0 + cx1) / 2, first - 0.2, 1.0, cx1 - cx0, 0.04, 0.03, 0x8d9093);
  // Doors on both storeys at the piers between painted windows.
  const upper = Math.max(0.5, Math.round(w / 3.6) / 2),
    bayUp = w / (2 * upper);
  const doors = (bay, list, y) => {
    for (const x of list) {
      if (x - 0.5 < cx0 || x + 0.5 > (y ? cx1 : xc) - 0.2) continue;
      box(x, y + 0.02, 0.04, 0.86, 2.0, 0.08, 0x8d8a84);
      homeFace(x - 0.39, y + 0.02, x + 0.39, y + 1.98, 0.085, 'doorSteel', [0xffffff, 0xe0e8f0, 0xf0e6d8][Math.floor(r() * 3)]);
      box(x + 0.62, y + 2.05, 0.08, 0.16, 0.12, 0.1, 0x3a3836);
      homeFace(x + 0.56, y + 2.04, x + 0.68, y + 2.16, 0.131, 'lamp');
    }
  };
  for (const o of plan.flatDoors) {
    // A clad alcove over the painted window, a steel door and a small frosted window.
    const pw = Math.max(1.3, 2 * o.half + 0.14),
      top = Math.max(2.25, o.top + 0.06);
    wall(o.x, 0, 0.01, pw, top, 0xd9d4ca);
    box(o.x, top - 0.05, 0.04, pw + 0.04, 0.06, 0.08, 0x9d9a93);
    if (pw > 1.45) {
      const fx = o.x + pw / 2 - 0.3;
      homeFace(fx - 0.2, 1.3, fx + 0.2, 1.85, 0.02, 'frosted');
    }
  }
  doors(0, plan.flatDoors.map((o) => o.x - (2 * o.half + 0.14 > 1.45 ? 0.25 : 0)), 0);
  const ups = [];
  for (let j = 1; j < 2 * upper; j++) ups.push(j * bayUp - w / 2);
  doors(bayUp, ups, first);
  // Mailboxes and meters on the wall under the high end of the stair.
  box(xc + 0.62, 0.66, 0.12, 1.04, 0.6, 0.24, 0xa9adb0);
  homeFace(xc + 0.12, 0.7, xc + 1.12, 1.24, 0.242, 'mailbank', 0xffffff, [0, 0.5, 1, 1]);
  homeMeters(xc + 1.45, Math.min(first, 1.75));
  for (const x of plan.flatBikes) homeBike(x, 0.5, -0.5, [0xffffff, 0xcfe0ff, 0xffd9d0, 0x9a9a9a][Math.floor(r() * 4)]);
  luminaire(xc + run * 0.5, 0.6, 0.22, first - 0.3);
}
// Side and back walls: a wall-hung water heater, a frosted bathroom window
// behind a grille, a vent hood and gas pipes, kept clear of wallClutter's.
function homeSide(w, h, first, floors, f, seed, plan, r, spans) {
  if (plan.escape) reliefEscape(plan.escape, h, first, floors);
  if (w < 4) return;
  const green = random((plan.seed ^ 0x44f1a3c5) >>> 0);
  if (floors <= 4 && green() < 0.22) {
    // A creeper patch spreading from one end of the wall.
    const iw = Math.min(2.4, (plan.right - plan.left) * 0.4),
      atRight = green() < 0.5 || plan.escape,
      x0 = atRight ? plan.right + 0.15 - iw : plan.left - 0.1;
    if (iw > 0.8 && !spans.some(([a, b]) => x0 + iw > a && x0 < b)) {
      reliefIvy(x0, x0 + iw, Math.min(h - 0.2, 2.6 + green() * 3.5), Math.floor(green() * 2));
      spans.push([x0, x0 + iw]);
    }
  }
  const wins = homeWindows(w, first, f),
    piers = wins.slice(0, -1).filter((o) => o.pier > 0.75 && o.edge > plan.left + 0.4 && o.edge < plan.right - 0.4);
  if (floors <= 3 && piers.length && r() < 0.6) {
    const p = piers[Math.floor(r() * piers.length)],
      ww = Math.min(0.6, p.pier - 0.2),
      y = Math.min(first - 0.95, 1.55);
    box(p.edge, y - 0.04, 0.03, ww + 0.08, 0.66, 0.05, 0x9a9d9c);
    homeFace(p.edge - ww / 2, y, p.edge + ww / 2, y + 0.58, 0.058, 'frosted');
    box(p.edge, y - 0.06, 0.06, ww + 0.14, 0.03, 0.1, 0xb7b9b8);
    if (r() < 0.6) {
      box(p.edge, y + 0.85, 0.08, 0.2, 0.2, 0.14, 0xc4c2bc);
      homeFace(p.edge - 0.1, y + 0.85, p.edge + 0.1, y + 1.05, 0.151, 'vent');
    }
  }
  if (floors <= 4 && r() < 0.65) {
    // Wall-hung gas water heater with its pipes, where the wall is free.
    for (let k = 0; k < 4; k++) {
      const x = plan.left + 0.5 + r() * Math.max(0, plan.right - plan.left - 1);
      if (spans.some(([a, b]) => x + 0.5 > a && x - 0.5 < b) || wins.some((o) => Math.abs(o.x - x) < o.half + 0.3 && o.bottom < 0.97)) continue;
      box(x, 0.28, 0.13, 0.46, 0.64, 0.24, 0xf1efe8);
      homeFace(x - 0.23, 0.29, x + 0.23, 0.91, 0.252, 'heater');
      for (const [dx, tint] of [
        [-0.12, 0xd6b443],
        [0, 0xd8d6cd],
        [0.12, 0xd8d6cd],
      ])
        box(x + dx, 0.92, 0.1, 0.03, 0.3, 0.03, tint);
      box(x - 0.12, 1.2, 0.07, 0.42, 0.035, 0.035, 0xd6b443);
      box(x + 0.09, 1.2, 0.07, 0.035, Math.min(first, 2.6) - 1.2, 0.035, 0xd6b443);
      break;
    }
  }
}
function homeMaterials() {
  const lit = [];
  const map = paint(homeSize, homeSize, (c) => {
    for (const [name, [x, y, w, h]] of Object.entries(homeCells)) {
      c.save();
      c.translate(x, y);
      c.beginPath();
      c.rect(-4, -4, w + 8, h + 8);
      c.clip();
      homePainters[name.replace(/\d$/, '')](c, w, h, Number(name.slice(-1)) || 0, lit);
      c.restore();
    }
  });
  // The night map: lobby glass, lamps and panel lights, black elsewhere.
  const glow = paint(homeSize, homeSize, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, homeSize, homeSize);
    for (const [name, x, y, w, h, colour] of lit) {
      const [cx, cy] = homeCells[name];
      c.fillStyle = colour;
      c.fillRect(cx + x, cy + y, w, h);
    }
  });
  glow.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  material('homeAtlas', map, { alphaTest: 0.5, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0 });
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  // Street life's sheet (streets-life.js) shares this material's program.
  if (typeof lifeMaterials === 'function') lifeMaterials();
}
function homeLights(n) {
  materials.homeAtlas.emissiveIntensity = [0.04, 0.7, 1.25][n];
  if (typeof lifeLights === 'function') lifeLights(n);
}
// Canvas painters for the atlas cells, in cell pixels (y down).
function homeGrain(c, w, h, n, seed, light, dark) {
  const r = random(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.5 ? light : dark;
    c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}
function homeLeaves(c, x, y, rx, ry, n, seed, greens) {
  const r = random(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * 2 * PI,
      d = Math.sqrt(r());
    c.fillStyle = greens[Math.floor(r() * greens.length)];
    c.beginPath();
    c.ellipse(x + Math.cos(a) * d * rx, y + Math.sin(a) * d * ry, 3 + r() * 5, 2 + r() * 3, r() * PI, 0, 2 * PI);
    c.fill();
  }
}
const homePainters = {
  ivy(c, w, h, k) {
    // Stems climbing from the foot, leaf masses thick low down, a ragged top.
    const r = random(71 + k * 13),
      greens = ['#2c4f24', '#3b6b2e', '#4f8a3a', '#24401d', '#5e8f41', '#33582a'];
    c.strokeStyle = '#4a3b2a';
    c.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      let x = w * (0.1 + 0.8 * r()),
        y = h + 4;
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 0; j < 9; j++) {
        x += (r() - 0.5) * 16;
        y -= h * (0.05 + r() * 0.08);
        c.lineTo(x, y);
      }
      c.stroke();
    }
    for (let i = 0; i < 34; i++) {
      const t = Math.pow(r(), 0.8),
        y = h * (1.02 - t * 0.9),
        spread = w * (0.5 - 0.22 * t);
      homeLeaves(c, w / 2 + (r() - 0.5) * spread * 1.7, y, 12 + r() * 16, 9 + r() * 12, 34, 900 + k * 50 + i, greens);
    }
  },
  kawara(c, w, h) {
    // Round tile ends under the eave line, each with a raised rim.
    c.fillStyle = '#3f4247';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#2b2d31';
    c.fillRect(-4, h - 9, w + 8, 13);
    for (let x = 0; x < w + 12; x += 21) {
      c.fillStyle = '#26282c';
      c.beginPath();
      c.arc(x + 1, h / 2 + 2, 10, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#585c62';
      c.beginPath();
      c.arc(x, h / 2, 9.5, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#6c7177';
      c.beginPath();
      c.arc(x - 2, h / 2 - 2, 5, 0, 2 * PI);
      c.fill();
    }
  },
  solar(c, w, h) {
    // A flat-plate collector: aluminium frame, dark glass over the tubes.
    c.fillStyle = '#c9ccce';
    c.fillRect(-4, -4, w + 8, h + 8);
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1d2a3a');
    g.addColorStop(0.5, '#2f4258');
    g.addColorStop(1, '#16202c');
    c.fillStyle = g;
    c.fillRect(7, 7, w - 14, h - 14);
    c.fillStyle = '#5a6d80';
    for (let x = 14; x < w - 10; x += 9) c.fillRect(x, 9, 2, h - 18);
    c.fillStyle = '#ffffff1f';
    c.beginPath();
    c.moveTo(w * 0.2, 7);
    c.lineTo(w * 0.45, 7);
    c.lineTo(w * 0.25, h - 7);
    c.lineTo(0, h - 7);
    c.fill();
    c.fillStyle = '#a9adb0';
    c.fillRect(w / 2 - 2, 7, 4, h - 14);
  },
  doorWood(c, w, h) {
    c.fillStyle = '#5b3f2c';
    c.fillRect(-4, -4, w + 8, h + 8);
    const r = random(31);
    for (let x = 0; x < w; x += 2) {
      c.fillStyle = 'rgba(' + (r() < 0.5 ? '30,18,10,' : '140,100,70,') + (0.08 + r() * 0.12) + ')';
      c.fillRect(x, 0, 2, h);
    }
    c.fillStyle = '#d7dde0';
    c.fillRect(14, 26, 12, 190);
    c.fillStyle = '#ffffff55';
    c.fillRect(14, 26, 4, 190);
    c.fillStyle = '#2b1d14';
    c.fillRect(12, 24, 16, 2);
    c.fillRect(12, 216, 16, 2);
    c.fillStyle = '#c8c8c2';
    c.fillRect(98, 92, 7, 84);
    c.fillStyle = '#6d6c68';
    c.fillRect(103, 92, 2, 84);
    c.fillStyle = '#9a9a95';
    c.fillRect(97, 182, 9, 9);
    c.fillStyle = '#00000040';
    c.fillRect(0, h - 6, w, 6);
  },
  doorPale(c, w, h) {
    c.fillStyle = '#d9d4ca';
    c.fillRect(-4, -4, w + 8, h + 8);
    homeGrain(c, w, h, 1500, 5, '#ffffff30', '#00000012');
    for (let y = 30; y < h - 20; y += 22) {
      c.fillStyle = '#b8b2a6';
      c.fillRect(8, y, w - 16, 2);
      c.fillStyle = '#f2eee6';
      c.fillRect(8, y + 2, w - 16, 1);
    }
    c.fillStyle = '#4a5560';
    c.fillRect(46, 30, 28, 60);
    c.fillStyle = '#c7d1d8';
    c.fillRect(48, 32, 24, 56);
    c.fillStyle = '#8d8c86';
    c.fillRect(92, 120, 18, 6);
    c.fillRect(102, 116, 6, 16);
    c.fillStyle = '#00000030';
    c.fillRect(0, h - 6, w, 6);
  },
  doorSteel(c, w, h) {
    c.fillStyle = '#cfcac0';
    c.fillRect(-4, -4, w + 8, h + 8);
    homeGrain(c, w, h, 900, 9, '#ffffff30', '#00000014');
    c.strokeStyle = '#9d988e';
    c.lineWidth = 2;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#3a3836';
    c.fillRect(56, 70, 8, 8);
    c.fillStyle = '#8d8c86';
    c.fillRect(90, 126, 20, 6);
    c.fillStyle = '#6b6a66';
    c.fillRect(38, 150, 44, 10);
    c.fillStyle = '#f4f2ec';
    c.fillRect(42, 40, 36, 12);
    c.fillStyle = '#5a4f3f22';
    c.fillRect(0, h - 40, w, 40);
  },
  koshi(c, w, h) {
    c.fillStyle = '#3c2a1e';
    c.fillRect(-4, -4, w + 8, h + 8);
    for (const x0 of [4, w / 2 + 2]) {
      const lw = w / 2 - 6;
      const g = c.createLinearGradient(0, 10, 0, h);
      g.addColorStop(0, '#e9e3d2');
      g.addColorStop(1, '#cfc6b2');
      c.fillStyle = g;
      c.fillRect(x0 + 8, 10, lw - 16, h * 0.68);
      c.fillStyle = '#5b412c';
      for (let x = x0 + 10; x < x0 + lw - 8; x += 9) c.fillRect(x, 10, 3, h * 0.68);
      c.fillRect(x0 + 8, 10 + h * 0.34, lw - 16, 4);
      c.fillStyle = '#4a3324';
      c.fillRect(x0 + 8, 14 + h * 0.68, lw - 16, h * 0.3 - 18);
      c.fillStyle = '#5e432f';
      for (let y = 18 + h * 0.68; y < h - 8; y += 10) c.fillRect(x0 + 10, y, lw - 20, 2);
      c.fillStyle = '#2a1d14';
      c.fillRect(x0, 0, 8, h);
      c.fillRect(x0 + lw - 8, 0, 8, h);
    }
    c.fillStyle = '#b5a27a';
    c.fillRect(w / 2 - 14, 120, 4, 26);
  },
  autoDoor(c, w, h, k, lit) {
    // A lit lobby seen through two glass leaves.
    c.fillStyle = '#b9bcbd';
    c.fillRect(-4, -4, w + 8, h + 8);
    const g = c.createLinearGradient(0, 8, 0, h);
    g.addColorStop(0, '#e9e2d4');
    g.addColorStop(0.62, '#d8cfbf');
    g.addColorStop(0.63, '#8f877a');
    g.addColorStop(1, '#6d665c');
    c.fillStyle = g;
    c.fillRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#a7a196';
    c.fillRect(150, 70, 76, 80);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        c.fillStyle = '#c9c5bc';
        c.fillRect(152 + i * 18.5, 72 + j * 19, 17, 17);
        c.fillStyle = '#555';
        c.fillRect(156 + i * 18.5, 76 + j * 19, 9, 2);
      }
    c.fillStyle = '#fff8e8';
    c.fillRect(30, 12, w - 60, 6);
    c.fillStyle = '#3c5a3a';
    c.beginPath();
    c.ellipse(40, 120, 18, 34, 0, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#6b5a4a';
    c.fillRect(30, 150, 20, 26);
    c.fillStyle = '#ffffff22';
    c.beginPath();
    c.moveTo(20, 8);
    c.lineTo(90, 8);
    c.lineTo(30, h - 8);
    c.lineTo(8, h - 8);
    c.fill();
    c.fillStyle = '#b9bcbd';
    c.fillRect(w / 2 - 4, 0, 8, h);
    c.fillRect(0, 0, w, 8);
    c.fillRect(0, h - 10, w, 10);
    lit.push(['autoDoor', 8, 8, w / 2 - 12, h - 18, '#9a8060'], ['autoDoor', w / 2 + 4, 8, w / 2 - 12, h - 18, '#9a8060']);
  },
  officeDoor(c, w, h, k, lit) {
    c.fillStyle = '#2f3134';
    c.fillRect(-4, -4, w + 8, h + 8);
    const g = c.createLinearGradient(0, 8, w, h);
    g.addColorStop(0, '#3e4a52');
    g.addColorStop(0.5, '#56646c');
    g.addColorStop(1, '#2c353b');
    c.fillStyle = g;
    c.fillRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#d8d2c4';
    c.fillRect(30, 20, w - 60, 4);
    c.fillStyle = '#8f8a80';
    c.fillRect(70, 60, 108, 90);
    c.fillStyle = '#ffffff1c';
    c.beginPath();
    c.moveTo(40, 8);
    c.lineTo(120, 8);
    c.lineTo(50, h - 8);
    c.lineTo(8, h - 8);
    c.fill();
    c.fillStyle = '#2f3134';
    c.fillRect(w / 2 - 5, 0, 10, h);
    c.fillStyle = '#c9c9c4';
    c.fillRect(w / 2 - 40, 120, 30, 5);
    c.fillRect(w / 2 + 10, 120, 30, 5);
    lit.push(['officeDoor', 8, 8, w / 2 - 13, h - 16, '#6a6458'], ['officeDoor', w / 2 + 5, 8, w / 2 - 13, h - 16, '#6a6458']);
  },
  frosted(c, w, h) {
    c.fillStyle = '#a4a7a6';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#dfe3e2';
    c.fillRect(8, 8, w - 16, h - 16);
    homeGrain(c, w, h, 1200, 13, '#ffffff60', '#00000010');
    c.fillStyle = '#a4a7a6';
    c.fillRect(w / 2 - 3, 0, 6, h);
    c.fillStyle = '#8c8f8e';
    for (let x = 12; x < w - 6; x += 13) c.fillRect(x, 0, 4, h);
    c.fillRect(0, 22, w, 4);
    c.fillRect(0, h - 26, w, 4);
  },
  intercom(c, w, h, k, lit) {
    c.fillStyle = '#ecebe6';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#1f2326';
    c.beginPath();
    c.arc(w / 2, 14, 7, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#4a5560';
    c.beginPath();
    c.arc(w / 2, 14, 3, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#888';
    for (let i = 0; i < 3; i++) c.fillRect(w / 2 - 10, 26 + i * 4, 20, 2);
    c.fillStyle = '#c9c8c2';
    c.fillRect(w / 2 - 12, 40, 24, 10);
    c.fillStyle = '#6cb0e0';
    c.fillRect(w / 2 - 8, 43, 16, 3);
    lit.push(['intercom', w / 2 - 8, 43, 16, 3, '#4a90d0']);
  },
  lamp(c, w, h, k, lit) {
    c.fillStyle = '#3a3836';
    c.fillRect(-4, -4, w + 8, h + 8);
    const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#fffaf0');
    g.addColorStop(1, '#e8dcc4');
    c.fillStyle = g;
    c.fillRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#3a3836';
    c.fillRect(6, h / 2 - 1, w - 12, 2);
    lit.push(['lamp', 6, 6, w - 12, h - 12, '#ffcf8a']);
  },
  vent(c, w, h) {
    c.fillStyle = '#c4c2bc';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#8d8a84';
    for (let y = 10; y < h - 6; y += 7) c.fillRect(6, y, w - 12, 3);
  },
  meter(c, w, h) {
    c.fillStyle = '#d6d4cc';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#9aa3a6';
    c.beginPath();
    c.arc(w / 2, h / 2 - 4, 18, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#e7eef0';
    c.beginPath();
    c.arc(w / 2, h / 2 - 4, 15, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#2a2c2d';
    c.fillRect(w / 2 - 10, h / 2 - 8, 20, 6);
    c.fillStyle = '#7a7c78';
    c.fillRect(8, h - 10, w - 16, 4);
  },
  block(c, w, h) {
    // Concrete blocks 0.4 × 0.2 m: four across, six high.
    c.fillStyle = '#8f8c85';
    c.fillRect(-4, -4, w + 8, h + 8);
    const r = random(77);
    for (let j = -1; j < 7; j++)
      for (let i = -1; i < 5; i++) {
        const x = i * 62 + (j % 2 ? 31 : 0),
          y = j * 30.67;
        c.fillStyle = 'hsl(40 ' + (3 + r() * 4) + '% ' + (66 + r() * 8) + '%)';
        c.fillRect(x + 1.5, y + 1.5, 59, 27.6);
      }
    homeGrain(c, w, h, 2500, 78, '#ffffff22', '#0000001a');
    const s = c.createLinearGradient(0, h - 50, 0, h);
    s.addColorStop(0, '#3a302000');
    s.addColorStop(1, '#3a302048');
    c.fillStyle = s;
    c.fillRect(-4, h - 50, w + 8, 54);
  },
  boards(c, w, h) {
    // Weathered horizontal boards with battens (shitami-ita).
    c.fillStyle = '#4e3a2a';
    c.fillRect(-4, -4, w + 8, h + 8);
    const r = random(91);
    for (let y = -4; y < h + 4; y += 15.33) {
      c.fillStyle = 'hsl(26 ' + (20 + r() * 10) + '% ' + (34 + r() * 9) + '%)';
      c.fillRect(-4, y, w + 8, 13);
      c.fillStyle = '#00000044';
      c.fillRect(-4, y + 13, w + 8, 2.3);
    }
    homeGrain(c, w, h, 3000, 92, '#ffffff14', '#0000001c');
    c.fillStyle = '#3a2a1e';
    for (let x = 20; x < w; x += 62) c.fillRect(x, -4, 6, h + 8);
  },
  mailbank(c, w, h) {
    c.fillStyle = '#9aa0a4';
    c.fillRect(-4, -4, w + 8, h + 8);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = 4 + i * 61,
          y = 4 + j * 45;
        c.fillStyle = '#c3c8cb';
        c.fillRect(x, y, 58, 42);
        c.fillStyle = '#2b2e30';
        c.fillRect(x + 8, y + 7, 42, 4);
        c.fillStyle = '#f1efe8';
        c.fillRect(x + 8, y + 24, 18, 8);
        c.fillStyle = '#6b6f72';
        c.beginPath();
        c.arc(x + 44, y + 28, 5, 0, 2 * PI);
        c.fill();
      }
  },
  letterbox(c, w, h) {
    c.fillStyle = '#3a3836';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#4a4744';
    c.fillRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#121212';
    c.fillRect(14, 14, w - 28, 8);
    c.fillStyle = '#ece8de';
    c.fillRect(w / 2 - 22, 40, 44, 14);
    c.fillStyle = '#8d8c86';
    c.fillRect(w - 26, 62, 10, 10);
  },
  panel(c, w, h, k, lit) {
    c.fillStyle = '#b7bbbd';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#1b2228';
    c.fillRect(20, 16, w - 40, 34);
    c.fillStyle = '#2a3c4c';
    c.fillRect(24, 20, w - 48, 26);
    lit.push(['panel', 24, 20, w - 48, 26, '#3070a0']);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 4; j++) {
        c.fillStyle = '#e8e9e6';
        c.fillRect(30 + i * 22, 66 + j * 20, 16, 14);
        c.fillStyle = '#555';
        c.fillRect(35 + i * 22, 71 + j * 20, 6, 4);
      }
    c.fillStyle = '#222';
    c.beginPath();
    c.arc(w / 2, 160, 6, 0, 2 * PI);
    c.fill();
  },
  heater(c, w, h) {
    c.fillStyle = '#f1efe8';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#c9c6bd';
    for (let y = 10; y < 40; y += 6) c.fillRect(14, y, w - 28, 3);
    c.fillStyle = '#8d8a84';
    c.fillRect(w / 2 - 18, 52, 36, 10);
    c.fillStyle = '#d0cdc4';
    c.fillRect(0, h - 8, w, 8);
  },
  plant(c, w, h, k) {
    const greens = [
      ['#2f5a2a', '#3f7a33', '#5b9a42', '#24461f'],
      ['#2d4f36', '#41704a', '#6a9a5a', '#1f3a26'],
      ['#2f5a2a', '#4a7f3a', '#c0392b', '#e05a4a', '#f2c94c'],
      ['#2a4a2a', '#3a5f34', '#516e3c', '#1f331f'],
    ][k];
    if (k === 1) {
      c.fillStyle = '#4a3a2a';
      c.fillRect(w / 2 - 2, 40, 4, h - 40);
      homeLeaves(c, w / 2, 40, 40, 34, 160, 300 + k, greens);
    } else if (k === 3) {
      c.fillStyle = '#4a3a2a';
      c.fillRect(w / 2 - 3, 50, 6, h - 50);
      for (const [x, y] of [
        [w / 2 - 26, 50],
        [w / 2 + 22, 38],
        [w / 2, 24],
      ])
        homeLeaves(c, x, y, 26, 12, 60, 330 + x, greens);
    } else homeLeaves(c, w / 2, h * 0.55, w * 0.42, h * 0.42, 260, 310 + k, greens);
  },
  hedge(c, w, h) {
    const r = random(55);
    c.fillStyle = '#2a4a24';
    c.beginPath();
    c.moveTo(-4, h + 4);
    for (let x = -4; x <= w + 4; x += 12) c.lineTo(x, 10 + r() * 14);
    c.lineTo(w + 4, h + 4);
    c.fill();
    homeLeaves(c, w / 2, h * 0.55, w * 0.52, h * 0.45, 900, 56, ['#2f5a2a', '#3f7a33', '#5b9a42', '#24461f', '#4d8a3a']);
  },
  bike(c, w, h) {
    // A city bike (mamachari) from the side, with a front basket.
    c.strokeStyle = '#1c1c1e';
    c.lineWidth = 5;
    for (const x of [44, 204]) {
      c.beginPath();
      c.arc(x, 82, 33, 0, 2 * PI);
      c.stroke();
    }
    c.strokeStyle = '#9a9a9a';
    c.lineWidth = 1;
    for (const x of [44, 204])
      for (let i = 0; i < 12; i++) {
        c.beginPath();
        c.moveTo(x, 82);
        c.lineTo(x + 31 * Math.cos((i * PI) / 6), 82 + 31 * Math.sin((i * PI) / 6));
        c.stroke();
      }
    c.strokeStyle = '#e8e8e8';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(44, 82);
    c.lineTo(96, 84);
    c.quadraticCurveTo(130, 84, 168, 34);
    c.lineTo(204, 82);
    c.moveTo(96, 84);
    c.lineTo(80, 38);
    c.lineTo(44, 82);
    c.stroke();
    c.strokeStyle = '#c8c8c8';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(168, 34);
    c.lineTo(160, 16);
    c.lineTo(140, 12);
    c.moveTo(44, 48);
    c.lineTo(80, 48);
    c.stroke();
    c.fillStyle = '#1c1c1e';
    c.fillRect(66, 30, 30, 7);
    c.strokeStyle = '#a0a0a0';
    c.lineWidth = 2;
    c.strokeRect(176, 18, 52, 30);
    for (let x = 180; x < 228; x += 6) {
      c.beginPath();
      c.moveTo(x, 18);
      c.lineTo(x, 48);
      c.stroke();
    }
    c.fillStyle = '#e8e8e8';
    c.fillRect(20, 46, 46, 6);
    c.fillRect(182, 46, 46, 6);
  },
  louvre(c, w, h) {
    c.fillStyle = '#3c3a36';
    c.fillRect(-4, -4, w + 8, h + 8);
    for (let y = 2; y < h; y += 12) {
      c.fillStyle = '#5a554e';
      c.fillRect(-4, y, w + 8, 8);
      c.fillStyle = '#7a746b';
      c.fillRect(-4, y, w + 8, 2);
    }
  },
  punched(c, w, h) {
    // Perforated steel sheet for balcony fronts (towers-relief.js): round
    // holes on a staggered grid, the shade of the balcony behind in each.
    c.fillStyle = '#b4b5b1';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#3a3b3c';
    for (let j = 0, y = -1; y < h + 4; j++, y += 6.5)
      for (let x = j % 2 ? -0.5 : -4; x < w + 4; x += 7) {
        c.beginPath();
        c.arc(x, y, 2.1, 0, 2 * PI);
        c.fill();
      }
    homeGrain(c, w, h, 600, 71, '#ffffff18', '#00000012');
  },
  ribbed(c, w, h) {
    // Painted steel sheet with standing ribs for balcony fronts, in a light
    // neutral grey for each building's paint to tint, with rain streaks run
    // down from the rail.
    c.fillStyle = '#d9d9d5';
    c.fillRect(-4, -4, w + 8, h + 8);
    for (let x = -4; x < w + 4; x += 20.67) {
      c.fillStyle = '#f2f2ef';
      c.fillRect(x, -4, 3, h + 8);
      c.fillStyle = '#b4b4b0';
      c.fillRect(x + 3, -4, 5, h + 8);
    }
    const r = random(83);
    for (let i = 0; i < 26; i++) {
      const x = r() * w,
        len = 20 + r() * h * 0.8,
        g = c.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, '#5a524830');
      g.addColorStop(1, '#5a524800');
      c.fillStyle = g;
      c.fillRect(x, -4, 2 + r() * 4, len);
    }
    homeGrain(c, w, h, 500, 84, '#ffffff14', '#00000010');
  },
  tin(c, w, h) {
    for (let x = -4; x < w + 4; x += 8) {
      c.fillStyle = (x / 8) % 2 ? '#6e7f86' : '#8a9ba2';
      c.fillRect(x, -4, 8, h + 8);
    }
    homeGrain(c, w, h, 800, 66, '#a0522d30', '#00000018');
  },
  plaque(c, w, h) {
    c.fillStyle = '#b9b5a8';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.fillStyle = '#d8d4c8';
    c.fillRect(4, 4, w - 8, h - 8);
    c.fillStyle = '#4a4844';
    c.fillRect(16, 18, w - 32, 6);
    c.fillRect(16, 32, (w - 32) * 0.6, 4);
  },
  tiles(c, w, h) {
    // Stone cladding tiles, 0.3 × 0.6 m.
    c.fillStyle = '#8f8a80';
    c.fillRect(-4, -4, w + 8, h + 8);
    const r = random(101);
    for (let j = -1; j < 5; j++)
      for (let i = -1; i < 5; i++) {
        const x = i * 124 + (j % 2 ? 62 : 0),
          y = j * 62;
        c.fillStyle = 'hsl(38 ' + (8 + r() * 8) + '% ' + (70 + r() * 9) + '%)';
        c.fillRect(x + 1.5, y + 1.5, 121, 59);
      }
    homeGrain(c, w, h, 5000, 102, '#ffffff26', '#00000016');
  },
  styro(c, w, h) {
    c.fillStyle = '#f4f4f0';
    c.fillRect(-4, h * 0.45, w + 8, h * 0.55 + 4);
    homeLeaves(c, w / 2, h * 0.35, w * 0.45, h * 0.32, 120, 404, ['#3f7a33', '#5b9a42', '#2f5a2a']);
  },
};
