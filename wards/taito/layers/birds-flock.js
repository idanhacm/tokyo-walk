// Birds, part two: where they are and what they do. Feral pigeons walk the
// temple grounds, the gate approach and Ueno's plazas in flocks, bobbing
// their heads, pecking and turning; when the walker comes within a few
// metres they burst up, the fright spreading through the flock, and settle
// again some metres away, and now and then one flies across on its own.
// Tree sparrows hop and flit by the hedges. Jungle crows perch on the
// power lines and pole tops of the streets (streets-poles.js plans them),
// turn their heads, call, and fly off to another perch with slow heavy
// beats. Winter ducks (pintails, tufted ducks and shovelers) paddle,
// dabble and preen on Shinobazu Pond and along the Sumida, black-headed
// gulls float and wheel low over the water, and cormorants stand on posts
// drying their wings. Each place's birds come from its seed, so arriving
// there twice gives the same first view. At night the land birds roost
// out of sight and the water birds sleep on the water. Bodies and poses
// are drawn by birds-body.js; this file moves them on life time.
const BIRD_NEAR = 16,
  BIRD_RANGE = 140,
  BIRD_SHADE = 36;
const birds = {
  ready: false,
  failed: false,
  mode: -1,
  sites: [],
  perches: new Map(),
  cells: new Map(),
  water: null,
  flock: [],
  at: [NaN, NaN],
  // The camera the lists were last written for, and whether birds moved since.
  listAt: [NaN, NaN, NaN, NaN, NaN, NaN, NaN],
  stale: true,
  frustum: null,
  matrix: null,
  sphere: null,
  seen: false,
  time: 0,
};
// Places with birds: [kind, x, z, radius, count, species mix, seed].
// Ground flocks: pigeons (and sparrows by hedges). Water: ducks and gulls.
const birdSitesPlan = [
  ['ground', 6, -411, 13, 34, 'pigeon', 11],
  ['ground', -4, -356, 9, 14, 'pigeon', 12],
  ['ground', -21.5, -44, 4.5, 9, 'pigeon', 13],
  ['ground', -1970, -662, 11, 26, 'pigeon', 14],
  ['ground', -2035, -598, 8, 12, 'pigeon', 15],
  ['ground', -1880, -820, 8, 10, 'pigeon', 16],
  ['ground', -2284, -184, 5, 10, 'pigeon', 17],
  ['ground', -1966, -656, 4, 3, 'crow', 18],
  ['ground', -1996, -640, 5, 9, 'sparrow', 21],
  ['ground', 212, -52, 5, 8, 'sparrow', 22],
  ['ground', -2205, -236, 5, 7, 'sparrow', 23],
  ['water', -2229, -208, 9, 16, 'ducks', 30],
  ['water', -2250, -203, 20, 26, 'ducks', 31],
  ['water', -2405, -150, 24, 18, 'ducks', 32],
  ['water', -2370, -318, 30, 16, 'ducks', 33],
  ['water', -2300, 10, 40, 18, 'ducks', 34],
  ['water', 268, -66, 22, 10, 'gulls', 35],
  ['water', 302, -150, 20, 9, 'river', 36],
  ['air', -2290, -235, 26, 4, 'gull', 41],
  ['air', 285, -90, 32, 6, 'gull', 42],
  ['air', 235, 120, 30, 4, 'gull', 43],
];
// Wooden posts standing in the pond for the cormorants: [x, z, height].
const birdPosts = [
  [-2258, -236, 0.9],
  [-2263.5, -228.5, 1.1],
  [-2268, -241, 0.8],
  [-2352, -280, 1.0],
  [-2345, -292, 0.85],
];
// Species of each kind of place: [species, weight, size, size spread].
const birdMixes = {
  pigeon: [['pigeon', 1, 1, 0.07]],
  sparrow: [['sparrow', 1, 0.47, 0.06]],
  crow: [['crow', 1, 1.75, 0.05]],
  ducks: [
    ['pintail', 4, 1.55, 0.06],
    ['tufted', 4, 1.32, 0.05],
    ['shoveler', 3, 1.45, 0.05],
    ['gull', 2, 1.3, 0.05],
  ],
  gulls: [
    ['gull', 6, 1.3, 0.05],
    ['tufted', 2, 1.32, 0.05],
  ],
  river: [
    ['tufted', 5, 1.32, 0.05],
    ['gull', 3, 1.3, 0.05],
  ],
  gull: [['gull', 1, 1.3, 0.05]],
};
const birdKinds = Object.keys(BIRD_SPECIES);
// How far each species' body sits below the water line, per unit size.
const birdDraft = { pintail: 0.067, tufted: 0.072, shoveler: 0.068, gull: 0.058, cormorant: 0.07 };
function birdFloor(x, z) {
  return typeof crowdFloor === 'function' ? crowdFloor(x, z) : 0;
}
function birdWet(x, z) {
  const water = (birds.water ||= data.water.map(([outer, ...holes]) => {
    const xs = outer.filter((_, i) => !(i % 2)),
      zs = outer.filter((_, i) => i % 2);
    return { outer, holes, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
  }));
  for (const { outer, holes, box } of water)
    if (x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3] && inside(x, z, outer) && !holes.some((h) => inside(x, z, h))) return true;
  return false;
}
// Open water at least m metres from any bank (m a multiple of half a metre).
function birdOpenWater(x, z, m = 2.5) {
  return birdCell(Math.round(m * 2), x, z);
}
function birdGround(x, z) {
  return birdCell(0, x, z);
}
// Ground and open-water answers for 25 cm cells, kept until the city next
// changes: a walking bird asks about the same few cells frame after frame.
function birdCell(k, x, z) {
  const qx = Math.round(x * 4),
    qz = Math.round(z * 4),
    key = (qx * 40000 + qz) * 8 + k;
  let v = birds.cells.get(key);
  if (v === undefined) {
    if (birds.cells.size > 50000) birds.cells.clear();
    const cx = qx / 4,
      cz = qz / 4,
      m = k / 2;
    v = k
      ? birdWet(cx, cz) && birdWet(cx + m, cz) && birdWet(cx - m, cz) && birdWet(cx, cz + m) && birdWet(cx, cz - m)
      : typeof clear === 'function'
        ? clear(cx, cz, 0.3)
        : true;
    birds.cells.set(key, v);
  }
  return v;
}
function birdReady() {
  if (birds.ready) return true;
  if (birds.failed || typeof T === 'undefined' || !renderer) return false;
  try {
    birdMeshes();
  } catch (e) {
    birds.failed = true;
    console.warn('birds: no bodies', e);
    return false;
  }
  birds.sites = birdSitesPlan.map(([kind, x, z, r, n, mix, seed]) => ({ kind, x, z, r, n, mix, seed, on: false, members: [], next: 0, rnd: random(seed * 31 + 9) }));
  birds.frustum = new T.Frustum();
  birds.matrix = new T.Matrix4();
  birds.sphere = new T.Sphere(new T.Vector3(), 1);
  // Before each render of the main view: a light change, or a walk, brings
  // the birds and their lists up to date (with life asleep nothing else would).
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, view, target) {
    before.call(this, r, s, view, target);
    if (view !== camera || !birds.ready) return;
    const m = birdMeshes();
    if (typeof shadowAim === 'function') m.shadow.material.userData.sun.value.set(...shadowAim()).normalize();
    m.shadow.material.userData.strength.value = mode === 2 ? 0 : mode === 1 ? 0.75 : 1;
    if (birds.mode !== mode) birdsStream(true);
    else {
      // Lists hold only the birds in view, so a new view, or birds that
      // moved, write them again.
      const p = view.position,
        q = view.quaternion,
        L = birds.listAt;
      if (birds.stale || p.x !== L[0] || p.y !== L[1] || p.z !== L[2] || q.x !== L[3] || q.y !== L[4] || q.z !== L[5] || q.w !== L[6]) birdLists();
    }
  };
  birds.ready = true;
  return true;
}
function birdPick(rnd, mix) {
  const list = birdMixes[mix];
  let pick = rnd() * list.reduce((s, m) => s + m[1], 0);
  for (const m of list) if ((pick -= m[1]) <= 0) return m;
  return list[0];
}
// A new bird of a species at a spot, from a seed.
function birdMake(sp, x, y, z, rnd, size = 1, spread = 0.05) {
  const s = BIRD_SPECIES[sp];
  let vr = Math.floor(rnd() * 16);
  if (sp === 'pigeon') vr = rnd() < 0.55 ? Math.floor(rnd() * 6) : 6 + Math.floor(rnd() * 10);
  const b = {
    sp,
    s,
    vr,
    scale: size * (1 + (rnd() - 0.5) * 2 * spread),
    x,
    y,
    z,
    h: rnd() * 2 * PI,
    state: 0,
    t: rnd() * 3,
    step: rnd() * 4,
    walking: 0,
    speed: 0,
    peck: 0,
    peckPh: 0,
    headYaw: 0,
    headTo: 0,
    headT: rnd() * 2,
    pitch: 0,
    roll: 0,
    fold: 1,
    flapPh: rnd() * 6,
    flapAmp: 0,
    dihedral: 0,
    tuck: 0,
    tail: 0,
    hop: 0,
    hopPh: 0,
    tx: x,
    tz: z,
    fl: null,
    delay: -1,
    rnd,
    site: null,
    seed0: rnd() * 6,
  };
  return b;
}
function birdSpawnSite(site) {
  const rnd = random(site.seed * 7919 + 3),
    night = mode === 2;
  site.members = [];
  site.next = 6 + rnd() * 30;
  if (night && (site.kind === 'ground' || site.kind === 'air')) return;
  // Ground flocks keep together around a centre that wanders the site.
  site.cx = site.x;
  site.cz = site.z;
  if (site.kind === 'ground')
    for (let k = 0; k < 12; k++) {
      const a = rnd() * 2 * PI,
        d = Math.sqrt(rnd()) * site.r * 0.6;
      if (birdGround(site.x + Math.cos(a) * d, site.z + Math.sin(a) * d)) {
        site.cx = site.x + Math.cos(a) * d;
        site.cz = site.z + Math.sin(a) * d;
        break;
      }
    }
  const clump = site.kind === 'ground' ? Math.min(site.r, 1.2 + Math.sqrt(site.n) * 0.38) : site.r;
  for (let i = 0, tries = 0; i < site.n && tries < site.n * 12; tries++) {
    const a = rnd() * 2 * PI,
      d = Math.sqrt(rnd()) * clump,
      x = site.cx + Math.cos(a) * d,
      z = site.cz + Math.sin(a) * d,
      [sp, , size, spread] = birdPick(rnd, site.mix);
    if (site.kind === 'water') {
      if (!birdOpenWater(x, z, 2)) continue;
    } else if (site.kind === 'ground') {
      if (!birdGround(x, z)) continue;
    }
    const b = birdMake(sp, x, 0, z, rnd, size, spread);
    b.site = site;
    if (site.kind === 'ground') {
      b.y = birdFloor(x, z);
      b.state = rnd() < 0.5 ? 1 : rnd() < 0.6 ? 2 : 0;
      b.tx = x;
      b.tz = z;
    } else if (site.kind === 'water') {
      b.y = 0.003 - b.scale * (birdDraft[sp] || 0.05);
      b.state = night ? 7 : rnd() < 0.55 ? 5 : rnd() < 0.5 ? 0 : rnd() < 0.5 ? 6 : 8;
      // Even with moving life disabled the feet belong under the water.
      b.tuck = 1;
      b.water = true;
    } else {
      // Gulls wheeling over the water: a loop of their own.
      b.loop = { cx: site.x + (rnd() - 0.5) * site.r, cz: site.z + (rnd() - 0.5) * site.r, R: 9 + rnd() * site.r * 0.6, H: 2.5 + rnd() * 5, w: (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.25), a: rnd() * 2 * PI };
      b.state = 9;
      b.fold = 0;
      b.tuck = 1;
    }
    site.members.push(b);
    i++;
  }
  if (site.kind === 'water' && site.seed === 31 && !night) {
    // Cormorants on the posts.
    birdPosts.forEach(([x, z, h], i) => {
      if (i % 2 && i !== 3) return;
      const b = birdMake('cormorant', x, h, z, rnd, 1.0, 0.04);
      b.site = site;
      b.state = 10;
      b.perchY = h;
      b.h = rnd() * 2 * PI;
      site.members.push(b);
    });
  }
}
// Crows: on wire spans near the walker whose wires are drawn, and on pole
// tops. One crow on some spans, from each span's seed.
function birdPerches() {
  if (typeof kerb !== 'object' || !kerb.spans) return [];
  const { x, z } = player,
    list = [];
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const id = hash(x + i * size, z + j * size, size),
        sector = sectors.get(id);
      const wired = sector && sector.detailGroup;
      for (const [A, B] of kerb.spans.get(id) || []) {
        const mx = (A.x + B.x) / 2,
          mz = (A.z + B.z) / 2;
        if (Math.hypot(mx - x, mz - z) > 115) continue;
        const r = random(A.seed * 31 + B.seed * 17 + 5);
        if (r() > 0.3) continue;
        if (wired) {
          const L = Math.hypot(B.x - A.x, B.z - A.z),
            flip = Math.cos(A.yaw - B.yaw) < 0 ? -1 : 1,
            sway = 0.9 + (A.seed % 7) * 0.05,
            hv = A.hv && B.hv,
            slot = hv ? [-0.85, 0.35, 0.85][Math.floor(r() * 3)] : r() < 0.5 ? -0.45 : 0.45,
            ya = hv ? A.h - 0.86 : A.h - 2.43,
            yb = hv ? B.h - 0.86 : B.h - 2.43,
            sag = (hv ? 0.0105 : 0.0135) * L * sway,
            P = utilitySlot(A, slot, ya),
            Q = utilitySlot(B, slot * flip, yb),
            f = 0.2 + r() * 0.6;
          list.push({
            key: 'w' + A.seed + ',' + B.seed,
            x: P[0] + (Q[0] - P[0]) * f,
            y: P[1] + (Q[1] - P[1]) * f - sag * 4 * f * (1 - f) + (hv ? 0.014 : 0.016),
            z: P[2] + (Q[2] - P[2]) * f,
            // Perched across the wire, facing either way.
            h: Math.atan2(Q[2] - P[2], Q[0] - P[0]) + (r() < 0.5 ? PI / 2 : -PI / 2),
            seed: A.seed + B.seed,
          });
        } else if (r() < 0.4) {
          list.push({ key: 'p' + A.seed, x: A.x, y: A.h, z: A.z, h: r() * 2 * PI, seed: A.seed });
        }
      }
      // Roof corners of low buildings, facing out over the street.
      for (const bd of sector ? sector.buildings : []) {
        if (bd.height < 6 || bd.height > 16 || bd.p.length < 8) continue;
        const r = random(bd.seed * 7 + 3);
        if (r() > 0.05) continue;
        const n = bd.p.length / 2,
          i = Math.floor(r() * n),
          ax = bd.p[i * 2],
          az = bd.p[i * 2 + 1];
        if (Math.hypot(ax - x, az - z) > 100) continue;
        // Out from the corner: away from the outline's middle.
        let mx = 0,
          mz = 0;
        for (let k = 0; k < n; k++) (mx += bd.p[k * 2] / n), (mz += bd.p[k * 2 + 1] / n);
        const ox = ax - mx,
          oz = az - mz,
          ol = Math.hypot(ox, oz) || 1;
        list.push({ key: 'r' + bd.seed, x: ax - (ox / ol) * 0.25, y: bd.height + 0.02, z: az - (oz / ol) * 0.25, h: Math.atan2(oz, ox) + (r() - 0.5) * 1.2, seed: bd.seed });
      }
    }
  return list;
}
// Called after the city updates (one hook in src/city.js) and when the
// light changes: birds for the places in reach.
function birdsStream(force) {
  if (!birdReady()) return;
  const { x, z } = player,
    reset = force || birds.mode !== mode;
  birds.mode = mode;
  // New sectors may have put obstacles down.
  birds.cells.clear();
  for (const site of birds.sites) {
    const d = Math.hypot(site.x - x, site.z - z) - site.r;
    if (reset) site.on = false;
    if (!site.on && d < 170) {
      site.on = true;
      birdSpawnSite(site);
    } else if (site.on && d > 210) {
      site.on = false;
      site.members = [];
    }
  }
  // Crows keep their perch while it stays in reach.
  const was = birds.perches,
    now = new Map();
  if (mode !== 2)
    for (const p of birdPerches()) {
      const old = reset ? null : was.get(p.key);
      if (old) now.set(p.key, old);
      else {
        const rnd = random(p.seed * 13 + 7),
          b = birdMake('crow', p.x, p.y, p.z, rnd, 1.75, 0.05);
        b.state = 10;
        b.perchY = p.y;
        b.h = p.h;
        b.perch = p;
        b.t = rnd() * 40;
        now.set(p.key, b);
      }
    }
  // A crow on its way keeps flying to where it was going.
  for (const [k, b] of was) if (!now.has(k) && b.state === 3 && !reset) now.set(k, b);
  birds.perches = now;
  birds.at = [x, z];
  birdLists();
  // The boats and the boathouse stand whether or not life runs.
  if (typeof boatsReady === 'function' && boatsReady()) boatsPlace(lifeTime.value);
  dirty = true;
}
// Takes off now (after delay seconds) toward a spot, landing at height ly.
function birdFly(b, lx, ly, lz, delay = 0, high = 1) {
  const dx = lx - b.x,
    dz = lz - b.z,
    d = Math.hypot(dx, dz) || 1,
    r = b.rnd,
    crow = b.sp === 'crow',
    H = Math.max(b.y, ly) + (crow ? 1.5 + d * 0.06 : 0.8 + d * 0.12) * high + r() * 1.2;
  const away = [b.x + (dx / d) * Math.min(2.5, d * 0.25), b.z + (dz / d) * Math.min(2.5, d * 0.25)];
  b.fl = {
    p: [b.x, b.y, b.z, away[0] + (r() - 0.5) * 1.5, b.y + (H - b.y) * 0.95, away[1] + (r() - 0.5) * 1.5, lx - (dx / d) * Math.min(3, d * 0.3), ly + (H - ly) * 0.7, lz - (dz / d) * Math.min(3, d * 0.3), lx, ly, lz],
    t: -delay,
    dur: 0,
    ph: r() * 6,
  };
  let len = 0,
    prev = birdCurve(b.fl.p, 0);
  for (let i = 1; i <= 8; i++) {
    const q = birdCurve(b.fl.p, i / 8);
    len += Math.hypot(q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]);
    prev = q;
  }
  const v = crow ? 6.5 : b.sp === 'sparrow' ? 5 : b.sp === 'gull' ? 7 : 6;
  b.fl.dur = Math.max(0.9, len / v + 0.5);
  b.state = 3;
}
const birdCurveOut = [0, 0, 0];
function birdCurve(p, u, out = [0, 0, 0]) {
  const a = (1 - u) ** 3,
    b = 3 * u * (1 - u) ** 2,
    c = 3 * u * u * (1 - u),
    d = u ** 3;
  for (let k = 0; k < 3; k++) out[k] = a * p[k] + b * p[3 + k] + c * p[6 + k] + d * p[9 + k];
  return out;
}
// After a fright the flock gathers again some metres from the walker.
function birdRegroup(site, far) {
  if (Math.hypot(site.cx - player.x, site.cz - player.z) > far + 2) return;
  const r = site.rnd,
    away = Math.atan2(site.cz - player.z, site.cx - player.x);
  for (let i = 0; i < 12; i++) {
    const a = away + (r() - 0.5) * 2,
      d = far + 1 + r() * 7,
      x = player.x + Math.cos(a) * d,
      z = player.z + Math.sin(a) * d;
    if (Math.hypot(x - site.x, z - site.z) > site.r + 8 || !birdGround(x, z)) continue;
    site.cx = x;
    site.cz = z;
    return;
  }
}
// A landing spot near the flock, at least far metres from the walker.
function birdLanding(b, far) {
  const site = b.site,
    r = b.rnd,
    spread = 0.8 + Math.sqrt(site.members.length) * 0.3;
  for (let i = 0; i < 10; i++) {
    const a = r() * 2 * PI,
      d = Math.sqrt(r()) * spread,
      x = site.cx + Math.cos(a) * d,
      z = site.cz + Math.sin(a) * d;
    if (Math.hypot(x - player.x, z - player.z) < far) continue;
    if (!birdGround(x, z)) continue;
    return [x, birdFloor(x, z), z];
  }
  return [site.cx, birdFloor(site.cx, site.cz), site.cz];
}
const birdTurn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Smoothly toward v at rate k per second.
const birdEase = (x, v, k, dt) => x + (v - x) * Math.min(1, k * dt);
// One bird's step. Returns true if it moved.
function birdStep(b, dt) {
  const r = b.rnd,
    sp = b.sp;
  b.t -= dt;
  // Head: quick turns between still looks.
  b.headT -= dt;
  if (b.headT < 0) {
    b.headT = 0.5 + r() * (b.state === 10 ? 2.5 : 1.8);
    b.headTo = (r() - 0.5) * (b.state === 10 ? 2.2 : 1.4);
  }
  if (b.state === 3) return birdFlight(b, dt);
  if (b.state === 9) return birdLoop(b, dt);
  if (b.water) return birdSwim(b, dt);
  if (b.state === 10) return birdPerched(b, dt);
  // On the ground. A walker close by: fly up, and frighten the neighbours.
  const near = Math.hypot(b.x - player.x, b.z - player.z),
    scare = sp === 'sparrow' ? 3.2 : sp === 'crow' ? 3.6 : 2.6;
  if (b.delay >= 0) {
    b.delay -= dt;
    if (b.delay < 0) {
      const [lx, ly, lz] = birdLanding(b, 7);
      birdFly(b, lx, ly, lz, 0, 1 + r() * 0.6);
      return true;
    }
  } else if (near < scare) {
    b.delay = r() * 0.12;
    birdRegroup(b.site, 7);
    for (const o of b.site.members)
      if (o !== b && o.delay < 0 && o.state !== 3 && Math.hypot(o.x - b.x, o.z - b.z) < 2.2) o.delay = 0.08 + r() * 0.3;
  }
  // People walking through make them walk aside.
  let pushX = 0,
    pushZ = 0;
  if (near < 4.5 && near > 0.01) {
    pushX = (b.x - player.x) / near;
    pushZ = (b.z - player.z) / near;
  }
  b.fold = birdEase(b.fold, 1, 6, dt);
  b.tuck = birdEase(b.tuck, 0, 8, dt);
  b.dihedral = 0;
  b.flapAmp = birdEase(b.flapAmp, 0, 8, dt);
  b.tail = birdEase(b.tail, 0, 4, dt);
  b.roll = birdEase(b.roll, 0, 6, dt);
  if (b.t < 0) {
    // Next: walk somewhere near, peck, or stand and look.
    const roll = r();
    if (roll < 0.5) {
      b.state = 1;
      const a = r() * 2 * PI,
        d = 0.4 + r() * 1.6,
        site = b.site,
        spread = 1 + Math.sqrt(site.members.length) * 0.35;
      let tx = b.x + Math.cos(a) * d,
        tz = b.z + Math.sin(a) * d;
      // Back toward the flock when straying from it.
      if (Math.hypot(tx - site.cx, tz - site.cz) > spread) (tx = site.cx + (b.x - site.cx) * 0.4 + Math.cos(a) * 0.5), (tz = site.cz + (b.z - site.cz) * 0.4 + Math.sin(a) * 0.5);
      if (birdGround(tx, tz)) (b.tx = tx), (b.tz = tz);
      b.t = 1.5 + r() * 4;
    } else if (roll < 0.85) {
      b.state = 2;
      b.t = 1 + r() * 3;
    } else {
      b.state = 0;
      b.t = 0.8 + r() * 2.5;
    }
  }
  // The odd one flies across the plaza.
  if (b.site.lone === b) {
    b.site.lone = null;
    const site = b.site,
      a = Math.atan2(site.cz - b.z, site.cx - b.x) + (r() - 0.5),
      d = 5 + r() * 8,
      x = b.x + Math.cos(a) * d,
      z = b.z + Math.sin(a) * d;
    if (birdGround(x, z) && Math.hypot(x - site.x, z - site.z) < site.r + 6) {
      birdFly(b, x, birdFloor(x, z), z, 0, 0.7);
      return true;
    }
  }
  // Sparrows hop; some crows hop too, and any crow hurrying aside.
  const crow = sp === 'crow',
    hopper = sp === 'sparrow' || (crow && (pushX || pushZ || b.seed0 > 4));
  let want = 0;
  if (b.state === 1 || pushX || pushZ) {
    let dx = b.tx - b.x,
      dz = b.tz - b.z,
      d = Math.hypot(dx, dz);
    if (pushX || pushZ) {
      dx = pushX * 2 + (d > 0.01 ? dx / d : 0);
      dz = pushZ * 2 + (d > 0.01 ? dz / d : 0);
      d = Math.hypot(dx, dz) || 1;
      b.tx = b.x + (dx / d) * 0.8;
      b.tz = b.z + (dz / d) * 0.8;
      b.state = 1;
      b.t = Math.max(b.t, 0.6);
    }
    if (d > 0.08) {
      const head = Math.atan2(dz, dx),
        turn = birdTurn(head - b.h);
      b.h += clamp(turn, -4 * dt, 4 * dt);
      want = Math.abs(turn) < 1.2 ? (pushX || pushZ ? (hopper ? 0.9 : 0.7) : hopper ? 0.5 : sp === 'crow' ? 0.45 : 0.3) : 0.05;
    } else if (b.state === 1) {
      b.state = 0;
      b.t = 0.5 + r() * 1.5;
    }
  }
  b.speed = birdEase(b.speed, want, 6, dt);
  const v = b.speed * dt;
  if (v > 0) {
    const nx = b.x + Math.cos(b.h) * v,
      nz = b.z + Math.sin(b.h) * v;
    if (birdGround(nx, nz)) (b.x = nx), (b.z = nz);
    else (b.state = 0), (b.speed = 0);
  }
  if (hopper) {
    // Hops with both feet together.
    b.walking = birdEase(b.walking, 0, 8, dt);
    if (b.speed > 0.05 || b.hop > 0.001) {
      b.hopPh += dt * (crow ? 2.6 : 4.5);
      const f = b.hopPh % 1;
      b.hop = b.speed > 0.05 ? Math.sin(f * PI) * (crow ? 0.075 : 0.035) * Math.min(1, b.speed * 3) : Math.max(0, b.hop - dt * 0.3);
    }
  } else {
    b.hop = Math.max(0, b.hop - dt * 0.3);
    b.walking = birdEase(b.walking, b.speed > 0.04 ? 1 : 0, 8, dt);
    // Cycles per metre: two steps of 7 cm stride each, at the bird's size.
    b.step += (v / (0.14 * b.scale * (sp === 'crow' ? 1.35 : 1))) * (b.walking > 0.05 ? 1 : 0);
  }
  // Pecking: quick dips with the body tipped forward.
  if (b.state === 2) {
    b.peckPh += dt * (sp === 'sparrow' ? 4 : 2.6);
    const f = b.peckPh % 1;
    b.peck = birdEase(b.peck, f < 0.45 ? 1 : 0.15, 14, dt);
  } else b.peck = birdEase(b.peck, 0, 8, dt);
  b.pitch = -0.42 * b.peck - 0.05 * b.walking;
  b.headYaw = birdEase(b.headYaw, b.state === 2 ? 0 : b.headTo * (b.speed > 0.1 ? 0.3 : 1), 12, dt);
  b.y = birdFloor(b.x, b.z);
  return true;
}
// Flight along the curve: flapping up, gliding down with the wings raised,
// flaring to land with the feet forward.
function birdFlight(b, dt) {
  const fl = b.fl,
    crow = b.sp === 'crow',
    small = b.sp === 'sparrow';
  fl.t += dt;
  if (fl.t < 0) {
    // About to go: crouch and open the wings.
    b.fold = birdEase(b.fold, 0.55, 10, dt);
    b.pitch = birdEase(b.pitch, 0.25, 10, dt);
    b.walking = 0;
    b.peck = birdEase(b.peck, 0, 10, dt);
    return true;
  }
  const tau = Math.min(1, fl.t / fl.dur),
    u = tau * tau * (3 - 2 * tau) * 0.6 + tau * 0.4,
    P = birdCurve(fl.p, u, birdCurveOut),
    px = b.x,
    py = b.y,
    pz = b.z;
  b.x = P[0];
  b.y = P[1];
  b.z = P[2];
  const vx = (b.x - px) / Math.max(dt, 1e-4),
    vy = (b.y - py) / Math.max(dt, 1e-4),
    vz = (b.z - pz) / Math.max(dt, 1e-4),
    hv = Math.hypot(vx, vz);
  if (hv > 0.3) {
    const head = Math.atan2(vz, vx),
      turn = birdTurn(head - b.h);
    b.h += clamp(turn, -6 * dt, 6 * dt);
    b.roll = birdEase(b.roll, clamp((turn / Math.max(dt, 1e-3)) * hv * 0.02, -0.8, 0.8), 6, dt);
  }
  const climb = Math.atan2(vy, Math.max(hv, 0.5));
  const takeoff = tau < 0.22,
    land = tau > 0.84,
    glide = !takeoff && !land && vy < -0.4 && !small;
  // Wingbeats: pigeons 8-10 a second, crows 4, sparrows in bursts.
  const rate = crow ? (takeoff ? 5.5 : 4) : small ? 14 : takeoff ? 9.5 : 7.5;
  b.fold = birdEase(b.fold, 0, 14, dt);
  b.flapAmp = birdEase(b.flapAmp, glide ? 0 : land ? 0.95 : takeoff ? 1.15 : crow ? 0.8 : 0.9, glide ? 3 : 8, dt);
  if (small && !takeoff && !land) b.flapAmp = (fl.t * 3) % 1 < 0.6 ? 1 : 0.05;
  b.dihedral = birdEase(b.dihedral, glide ? 0.32 : 0.1, 4, dt);
  b.flapPh += dt * rate * 2 * PI * (b.flapAmp > 0.2 ? 1 : 0.15);
  b.tuck = birdEase(b.tuck, land ? -1 : 1, land ? 6 : 10, dt);
  b.pitch = birdEase(b.pitch, land ? 0.75 : takeoff ? 0.45 : -0.32 + climb * 0.5, 6, dt);
  b.tail = birdEase(b.tail, land ? -0.35 : glide ? -0.1 : 0.05, 5, dt);
  b.peck = birdEase(b.peck, 0.25, 4, dt);
  b.headYaw = birdEase(b.headYaw, 0, 6, dt);
  b.walking = 0;
  b.hop = 0;
  if (tau >= 1) {
    // Down: fold up and stand.
    b.state = b.perchY !== undefined && b.landPerch ? 10 : 0;
    if (b.landPerch) {
      b.perch = b.landPerch;
      b.perchY = b.landPerch.y;
      b.h = b.landPerch.h;
      b.landPerch = null;
    }
    b.fl = null;
    b.t = 0.6 + b.rnd() * 1.5;
    b.tx = b.x;
    b.tz = b.z;
    b.speed = 0;
    b.flapAmp = 0.6;
    b.roll = 0;
  }
  return true;
}
// Gulls over the water: wide loops, mostly gliding, now and then a few beats.
function birdLoop(b, dt) {
  const L = b.loop;
  L.a += (L.w * dt * 8) / L.R;
  const x = L.cx + Math.cos(L.a) * L.R,
    z = L.cz + Math.sin(L.a) * L.R * 0.7,
    y = L.H + Math.sin(L.a * 2 + b.seed0) * 0.8;
  b.h = Math.atan2(z - b.z, x - b.x);
  b.x = x;
  b.z = z;
  b.y = y;
  b.roll = birdEase(b.roll, -L.w * 0.55, 3, dt);
  const beat = Math.sin(L.a * 3 + 1.3) > 0.55;
  b.flapAmp = birdEase(b.flapAmp, beat ? 0.7 : 0, 4, dt);
  b.flapPh += dt * 2 * PI * (beat ? 3.2 : 0.3);
  b.dihedral = 0.12;
  b.fold = 0;
  b.tuck = 1;
  b.pitch = -0.28;
  b.peck = 0.15;
  return true;
}
// On the water: paddle about, dabble tail-up, preen, rest.
function birdSwim(b, dt) {
  const r = b.rnd,
    site = b.site;
  const near = Math.hypot(b.x - player.x, b.z - player.z);
  if (b.t < 0) {
    const roll = r();
    if (mode === 2) (b.state = 7), (b.t = 10 + r() * 30);
    else if (roll < 0.5) {
      b.state = 5;
      let tries = 0;
      do {
        const a = r() * 2 * PI,
          d = 2 + r() * 6;
        b.tx = b.x + Math.cos(a) * d;
        b.tz = b.z + Math.sin(a) * d;
        if (Math.hypot(b.tx - site.x, b.tz - site.z) > site.r) (b.tx = b.x + (site.x - b.x) * 0.4), (b.tz = b.z + (site.z - b.z) * 0.4);
      } while (!birdOpenWater(b.tx, b.tz, 1.5) && ++tries < 6);
      if (tries >= 6) (b.tx = b.x), (b.tz = b.z);
      b.t = 6 + r() * 10;
    } else if (roll < 0.72 && b.sp !== 'gull') (b.state = 6), (b.t = 2 + r() * 3);
    else if (roll < 0.86) (b.state = 8), (b.t = 3 + r() * 5);
    else (b.state = 0), (b.t = 2 + r() * 5);
  }
  let want = 0;
  if (near < 6 && mode !== 2) {
    // Paddle away from the walker on the bank.
    b.tx = b.x + ((b.x - player.x) / near) * 3;
    b.tz = b.z + ((b.z - player.z) / near) * 3;
    if (b.state !== 5) (b.state = 5), (b.t = 4);
  }
  if (b.state === 5) {
    const dx = b.tx - b.x,
      dz = b.tz - b.z,
      d = Math.hypot(dx, dz);
    if (d > 0.2) {
      const turn = birdTurn(Math.atan2(dz, dx) - b.h);
      b.h += clamp(turn, -1.2 * dt, 1.2 * dt);
      want = Math.abs(turn) < 1 ? 0.28 * (near < 6 ? 2 : 1) : 0.06;
    } else (b.state = 0), (b.t = 1 + r() * 3);
  }
  b.speed = birdEase(b.speed, want, 1.5, dt);
  const v = b.speed * dt;
  if (v > 0) {
    const nx = b.x + Math.cos(b.h) * v,
      nz = b.z + Math.sin(b.h) * v;
    if (birdOpenWater(nx, nz, 1)) (b.x = nx), (b.z = nz);
    else (b.state = 0), (b.speed = 0), (b.t = 1);
  }
  // Dabbling: tipped up, tail to the sky, for a few seconds.
  const dab = b.state === 6 ? 1 : 0;
  b.dabble = birdEase(b.dabble || 0, dab, dab ? 5 : 3, dt);
  b.pitch = -1.45 * b.dabble + 0.04 * Math.sin(b.t * 3);
  b.peck = b.dabble * 0.4;
  // Preening: the head turned back over the shoulder, working.
  const preen = b.state === 8;
  b.headYaw = birdEase(b.headYaw, preen ? 2.4 * (b.seed0 > 3 ? 1 : -1) + Math.sin(b.t * 7) * 0.2 : b.state === 7 ? 2.9 : b.headTo * 0.6, 5, dt);
  if (preen) b.peck = 0.35 + 0.15 * Math.sin(b.t * 9);
  if (b.state === 7) b.peck = 0.5;
  b.fold = 1;
  b.tuck = 1;
  b.tail = birdEase(b.tail, b.sp === 'pintail' ? 0.25 : 0.12, 3, dt);
  b.y = 0.003 - b.scale * (birdDraft[b.sp] || 0.05) + 0.004 * Math.sin(b.t * 2.1 + b.seed0);
  return true;
}
// On a perch: look about, call now and then, fly to another perch.
function birdPerched(b, dt) {
  const r = b.rnd;
  b.headYaw = birdEase(b.headYaw, b.headTo, 14, dt);
  b.fold = birdEase(b.fold, 1, 6, dt);
  b.tuck = birdEase(b.tuck, 0, 8, dt);
  b.flapAmp = birdEase(b.flapAmp, 0, 8, dt);
  b.roll = birdEase(b.roll, 0, 6, dt);
  b.walking = 0;
  b.y = b.perchY;
  if (b.sp === 'cormorant') {
    // Drying its wings, held half open, for a minute at a time.
    if (b.t < 0) (b.spread = !b.spread), (b.t = b.spread ? 20 + r() * 40 : 15 + r() * 40);
    b.fold = birdEase(b.fold, b.spread ? 0.12 : 1, 2, dt);
    b.dihedral = b.spread ? -0.15 : 0;
    b.pitch = 0.35;
    b.tail = -0.4;
    return true;
  }
  // A call: the body dips, the tail flicks.
  b.call = (b.call || 0) - dt;
  if (b.call < -6 - r() * 20) b.call = 0.7;
  const calling = b.call > 0 ? Math.sin((b.call / 0.7) * PI) : 0;
  b.pitch = -0.1 - 0.35 * calling;
  b.tail = 0.3 * calling;
  b.peck = -0.15 * calling;
  // Off to another perch, or away from a walker close below.
  const near = Math.hypot(b.x - player.x, b.z - player.z);
  if (b.t < 0 || (near < 5 && b.y < 4.5)) {
    b.t = 30 + r() * 90;
    const list = birdPerches().filter((p) => !birds.perches.has(p.key) && Math.hypot(p.x - b.x, p.z - b.z) > 12 && Math.hypot(p.x - b.x, p.z - b.z) < 70);
    if (list.length) {
      const p = list[Math.floor(r() * list.length)];
      // The bird's slot moves with it.
      for (const [k, o] of birds.perches) if (o === b) birds.perches.delete(k);
      birds.perches.set(p.key, b);
      b.landPerch = p;
      b.perchY = p.y;
      birdFly(b, p.x, p.y, p.z, 0, 1);
      return true;
    }
  }
  return true;
}
// The walker's frustum, for in-view tests.
function birdFrustum() {
  camera.updateMatrixWorld();
  birds.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  birds.frustum.setFromProjectionMatrix(birds.matrix);
}
function birdInView(x, y, z, r) {
  birds.sphere.center.set(x, y, z);
  birds.sphere.radius = r;
  return birds.frustum.intersectsSphere(birds.sphere);
}
// Writes every bird in reach into the near or far list, and shadows.
function birdLists() {
  if (!birds.ready) return;
  birdFrustum();
  const m = birdMeshes(),
    cx = camera.position.x,
    cz = camera.position.z,
    near = m.near.userData,
    far = m.far.userData,
    shade = m.shadow.userData,
    N = near.buffer.array,
    F = far.buffer.array,
    S = shade.buffer.array;
  let nn = 0,
    nf = 0,
    ns = 0;
  fieldBook.visible.length=0;
  const write = (b) => {
    const d = Math.hypot(b.x - cx, b.z - cz);
    if (d > BIRD_RANGE * (b.sp === 'sparrow' ? 0.5 : 1)) return;
    if (!b.water && d < BIRD_SHADE && ns < shade.cap && mode !== 2) {
      if(birdShadow(b,d,S,ns*8)) {
        ns++;
        // A second, shorter ellipse stays under the feet as the sun
        // moves. Reuse the same instance batch and fade on takeoff.
        if(ns<shade.cap && d<18 && b.state<3 && b.hop<.03) {
          const j=ns++*8;
          S.copyWithin(j,j-8,j);
          S[j+3]=0;
          S[j+4]*=.7;
          S[j+5]*=.74;
          S[j+7]=.64*Math.min(1,(18-d)/4);
        }
      }
    }
    if (!birdInView(b.x, b.y + 0.15 * b.scale, b.z, 0.6 * b.scale + 0.3)) return;
    if(b.water && d<BIRD_SHADE && ns<shade.cap) {
      // Water sits at 3 mm. A soft contact below the floating body
      // overlaps the start of the wake without another render pass.
      const j=ns++*8;
      S[j]=b.x; S[j+1]=.003; S[j+2]=b.z; S[j+3]=0;
      S[j+4]=.44*b.scale; S[j+5]=.27*b.scale; S[j+6]=b.h;
      S[j+7]=(mode===2 ? .38 : .77)*Math.min(1,(BIRD_SHADE-d)/6);
    }
    let A, o;
    if (d < BIRD_NEAR || (fieldBook.raised && d < 55)) {
      if (nn >= near.cap) return;
      A = N;
      o = nn++ * BIRD_STRIDE;
    } else {
      if (nf >= far.cap) return;
      A = F;
      o = nf++ * BIRD_STRIDE;
    }
    if(d<55) fieldBook.visible.push(b);
    A[o] = b.x;
    A[o + 1] = b.y;
    A[o + 2] = b.z;
    A[o + 3] = b.h;
    A[o + 4] = b.pitch;
    A[o + 5] = b.roll;
    A[o + 6] = b.scale;
    A[o + 7] = b.s * 16 + b.vr;
    A[o + 8] = b.fold;
    A[o + 9] = b.flapPh;
    A[o + 10] = b.flapAmp;
    A[o + 11] = b.dihedral;
    A[o + 12] = b.peck;
    A[o + 13] = b.headYaw;
    A[o + 14] = b.step;
    A[o + 15] = b.walking;
    A[o + 16] = b.tuck;
    A[o + 17] = b.tail;
    A[o + 18] = b.hop;
    A[o + 19] = b.seed0 || 0;
  };
  for (const site of birds.sites) if (site.on) for (const b of site.members) write(b);
  for (const b of birds.perches.values()) write(b);
  for (const [mesh, n] of [
    [m.near, nn],
    [m.far, nf],
    [m.shadow, ns],
  ]) {
    if (!n && !mesh.userData.count) continue;
    mesh.userData.count = n;
    mesh.geometry.instanceCount = n;
    mesh.visible = n > 0;
    mesh.userData.buffer.needsUpdate = true;
    mesh.userData.buffer.addUpdateRange(0, n * mesh.userData.stride);
  }
  const p = camera.position,
    q = camera.quaternion;
  birds.listAt = [p.x, p.y, p.z, q.x, q.y, q.z, q.w];
  birds.stale = false;
}
// A bird's shadow on the ground below it, if that is in view: written at s.
function birdShadow(b, d, S, s) {
  const g = b.state === 3 || b.state === 9 || b.state === 10 ? birdFloor(b.x, b.z) : b.y,
    len = (b.sp === 'gull' ? 0.36 : 0.33) * b.scale,
    wide = b.fold < 0.5 ? 2.1 : 0.55,
    lift = Math.max(0, b.y - g) + 0.1 * b.scale;
  // The sun throws a high bird's shadow off to the side.
  if (!birdInView(b.x, g, b.z, len * wide + lift * 2 + 0.3)) return false;
  S[s] = b.x;
  S[s + 1] = g;
  S[s + 2] = b.z;
  S[s + 3] = lift;
  S[s + 4] = len * (b.fold < 0.5 ? 0.8 : 1);
  S[s + 5] = len * wide;
  S[s + 6] = b.h;
  S[s + 7] = d > BIRD_SHADE - 8 ? (BIRD_SHADE - d) / 8 : 1;
  return true;
}
lifeMovers.push({
  birds: true,
  move(dt) {
    if (!birds.ready) return false;
    if (birds.mode !== mode) {
      birdsStream(true);
      return true;
    }
    birdFrustum();
    let seen = false;
    for (const site of birds.sites) {
      if (!site.on || !site.members.length) continue;
      // The odd one across, every half minute or so.
      if (site.kind === 'ground') {
        const a = birds.time * 0.05 + site.seed,
          nx = site.cx + Math.cos(a) * 0.04 * dt,
          nz = site.cz + Math.sin(a * 1.3) * 0.04 * dt;
        if (Math.hypot(nx - site.x, nz - site.z) < site.r && birdGround(nx, nz)) (site.cx = nx), (site.cz = nz);
      }
      if (site.kind === 'ground' && (site.next -= dt) < 0) {
        site.next = 15 + site.rnd() * 40;
        site.lone = site.members[Math.floor(site.members.length * site.rnd())];
      }
      for (const b of site.members) birdStep(b, dt);
      if (!seen && birdInView(site.x, 2, site.z, site.r + 14)) seen = true;
    }
    for (const b of birds.perches.values()) {
      birdStep(b, dt);
      if (!seen && birdInView(b.x, b.y, b.z, 1.5)) seen = true;
    }
    birds.time += dt;
    // Written before the next drawn frame, for its view.
    birds.stale = true;
    return seen;
  },
});

// Field notes use only birds actually submitted to the main view. A second
// press takes a picture, so the walker can pan to a different bird first.
const fieldBook = {
  key:'tokyo-walk:taito:birds:1', shots:null, raised:false, pending:null,
  visible:[], point:new T.Vector3(),
  names:['Rock pigeon','Jungle crow','Tree sparrow','Northern pintail',
    'Tufted duck','Northern shoveler','Black-headed gull','Great cormorant']
};
function birdPhotos() {
  const book=fieldBook;
  if(!book.shots) {
    book.shots=book.names.map(()=>null);
    try {
      const saved=JSON.parse(localStorage.getItem(book.key));
      if(Array.isArray(saved)) book.shots=book.shots.map((_,i)=>{
        const src=saved[i];
        return typeof src==='string' && src.length<90000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(src) ? src : null;
      });
    } catch {}
  }
  return book.shots;
}
function birdAlbum() {
  const box=$('birdAlbum'), photos=birdPhotos();
  box.replaceChildren();
  fieldBook.names.forEach((name,i)=>{
    const tile=document.createElement('div');
    if(photos[i]) {
      const img=document.createElement('img');
      img.src=photos[i];
      img.alt=name;
      tile.append(img);
    }
    tile.append(name);
    if(!photos[i]) tile.append(document.createElement('br'),i<3?'Ueno Park':'Shinobazu Pond');
    box.append(tile);
  });
  $('birdCount').textContent=photos.filter(Boolean).length+' / '+photos.length;
  $('birdNotes').hidden=false;
  const visit=$('birdVisit'),o=fieldBook.spot;
  visit.hidden=!o || !photos.some(Boolean);
  visit.onclick=()=>{
    travel(['Bird prints','Nakamise',o.x-o.s*1.32,o.z+o.c*1.32,Math.atan2(o.s,o.c),.13]);
    hint('Isao’s stall · Hang a bird above the tea tray');
  };
}
function birdLens(up) {
  const book=fieldBook;
  if(up===book.raised) return;
  book.raised=up;
  book.pending=null;
  camera.zoom=up?5:1;
  camera.updateProjectionMatrix();
  birds.stale=true;
  dirty=true;
}
// Sample the building outlines, not the walking test: a pond, fence or
// bench may block feet but must not hide a bird on the far bank.
function birdSight(b) {
  const dx=b.x-player.x,dz=b.z-player.z,n=Math.ceil(Math.hypot(dx,dz)*2);
  for(let i=1;i<n;i++) {
    const x=player.x+dx*i/n,z=player.z+dz*i/n;
    for(const path of solids.get(hash(x,z)) || [])
      if(fixedSolids.has(path) && solidAt(x,z,path)) return false;
  }
  return true;
}
function birdTarget() {
  const book=fieldBook, p=book.point;
  let best=Infinity, bird=null;
  for(const b of book.visible) {
    p.set(b.x,b.y+.14*b.scale,b.z).project(camera);
    if(p.z>1 || p.z<0 || Math.abs(p.x)>.88) continue;
    // Favour a large, nearby subject on first opening the lens.
    // Once raised, the reticle alone decides which bird to photograph.
    const aim=Math.hypot(p.x*camera.aspect,p.y);
    if(aim>(book.raised ? .32 : .72)) continue;
    const d=aim+(book.raised ? 0 : .008*Math.hypot(b.x-player.x,b.z-player.z)/b.scale);
    if(d>=best || !birdSight(b)) continue;
    best=d;
    bird=b;
  }
  if(!bird) return book.raised ? {kind:'bird',action:'Lower lens'} : null;
  const name=book.names[bird.s];
  return {kind:'bird',bird,action:!book.raised?'Watch birds':
    (birdPhotos()[bird.s]?'Retake · ':'Snap · ')+name};
}
function useBird({bird}) {
  if(!bird) return birdLens(false);
  if(fieldBook.raised) {
    fieldBook.pending=bird;
    dirty=true;
    return;
  }
  const dx=bird.x-player.x,dz=bird.z-player.z;
  player.yaw=Math.atan2(dx,-dz);
  player.pitch=Math.atan2(bird.y+.14*bird.scale-camera.position.y,Math.hypot(dx,dz));
  birdLens(true);
  streetSound('cloth',0,.65);
  hint('5× · Aim to photograph · Walk to lower');
}
// Read the live canvas once, before WebGL discards the frame. Never save
// a replacement bird if the chosen subject flew out of the frame.
function birdFrame() {
  const book=fieldBook,b=book.pending;
  if(!b) return;
  book.pending=null;
  if(!book.visible.includes(b)) return hint('Out of view · Try again');
  const p=book.point.set(b.x,b.y+.14*b.scale,b.z).project(camera);
  if(p.z>1 || p.z<0 || Math.abs(p.x)>.88 || Math.hypot(p.x*camera.aspect,p.y)>.46 || !birdSight(b))
    return hint('Centre the bird and try again');
  const view=renderer.domElement, tile=document.createElement('canvas');
  // A roughly metre-wide field around the subject, limited by the
  // nearest edge of the buffer even in portrait orientation.
  const span=view.height*camera.projectionMatrix.elements[5]*.52*b.scale /
    Math.max(1,Math.hypot(b.x-player.x,b.y-camera.position.y,b.z-player.z));
  const side=Math.min(Math.max(span,view.height*.21),view.width*(1-Math.abs(p.x)),
    view.height*(1-Math.abs(p.y)),Math.min(view.width,view.height)*.8);
  tile.width=tile.height=224;
  const photos=birdPhotos();
  try {
    tile.getContext('2d').drawImage(view,(1+p.x)*view.width/2-side/2,
      (1-p.y)*view.height/2-side/2,side,side,0,0,224,224);
    photos[b.s]=tile.toDataURL('image/jpeg',.87);
  } catch { return hint('Could not save this view'); }
  streetSound('shutter');
  if(book.pick===b.s || !book.frame) birdPicture();
  const n=photos.filter(Boolean).length;
  try { localStorage.setItem(book.key,JSON.stringify(photos)); }
  catch { return hint('Photo kept for this session only'); }
  hint((n===8?'All eight birds':book.names[b.s]+' · '+n+'/8')+' · Help → Bird album');
}

// A framed print hangs above the tea tray, clear of the sliding door.
// Keep it separate from Isao's three-light fan and its commission.
function birdExhibit() {
  const book=fieldBook, photos=birdPhotos();
  book.spot=streetObject(-1.62,.26);
  book.pick=-1;
  try {
    const i=Number(localStorage.getItem(book.key+':print')??-1);
    if(Number.isInteger(i) && photos[i]) book.pick=i;
  } catch {}
  birdPicture();
}
function birdPicture() {
  const book=fieldBook,o=book.spot;
  if(!o) return;
  if(!book.frame) {
    const paper=document.createElement('canvas');
    paper.width=paper.height=320;
    const map=new T.CanvasTexture(paper);
    map.colorSpace=T.SRGBColorSpace;
    const mesh=book.frame=new T.Mesh(new T.BoxGeometry(.56,.56,.036),
      new T.MeshStandardMaterial({map,roughness:.68,emissiveMap:map,emissive:0x575046}));
    placeAt(o,mesh,0,1.84,0);
    scene.add(mesh);
  }
  const map=book.frame.material.map,c=map.image.getContext('2d');
  c.fillStyle='#462619'; c.fillRect(0,0,320,320);
  c.fillStyle='#c39b54'; c.fillRect(10,10,300,300);
  c.fillStyle='#f5ecd8'; c.fillRect(13,13,294,294);
  c.fillStyle='#252539'; c.textAlign='center';
  c.font='bold 17px serif';
  c.fillText(book.names[book.pick] || 'Birds of Taitō',160,290);
  map.needsUpdate=true;
  const src=birdPhotos()[book.pick];
  if(!src) {
    c.font='100px serif';
    c.fillText('鳥',160,175);
    return;
  }
  const image=new Image();
  image.onload=()=>{
    if(src!==birdPhotos()[book.pick]) return;
    c.drawImage(image,42,32,236,236);
    map.needsUpdate=dirty=true;
    glazing.view=null;
  };
  image.src=src;
}
function exhibitTarget() {
  const {spot:o,frame,pick,names}=fieldBook;
  if(!frame || player.pitch<-.04 || Math.abs(player.x-o.x)>3 || Math.abs(player.z-o.z)>3) return null;
  const [u,v]=relativeTo(o,player.x,player.z),a=player.yaw-Math.atan2(o.s,o.c);
  if(v<.3 || v>2.3 || Math.cos(a)<.5) return null;
  const d=v/Math.cos(a);
  if(Math.abs(u+d*Math.sin(a))>.35 || Math.abs(1.664+d*Math.tan(player.pitch)-1.84)>.32 ||
    !streetReach(Math.sin(player.yaw),-Math.cos(player.yaw),d-.26)) return null;
  const photos=birdPhotos();
  for(let step=1;step<=names.length;step++) {
    const i=(pick+step)%names.length;
    if(i!==pick && photos[i]) return {kind:'exhibit',i,action:'Hang · '+names[i]};
  }
  return null;
}
function hangBird(i) {
  const book=fieldBook;
  book.pick=i;
  birdPicture();
  streetSound('seal',0,.7,.83);
  dirty=true;
  try { localStorage.setItem(book.key+':print',String(i)); }
  catch { return hint('Print hung for this session only'); }
  hint(book.names[i]+' · On display at Isao’s');
}
