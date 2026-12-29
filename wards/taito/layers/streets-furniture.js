// Street furniture planned once for the whole ward: stop markings and curve
// mirrors at lane junctions, guardrails, crossing signs and bus stops on main
// roads, and bicycles, planters, banners and boards along the kerbs.
// Each item has a frame whose local +z faces the road and a layer: tall
// items stand in the city layer, small ones in the detail layer. Solid items
// register their footprint with the city layer either way.
function furnitureItem(u, v, angle, type, near, solid, extra = {}) {
  kerbAdd(kerb.items || (kerb.items = new Map()), u, v, { u, v, angle, type, near, solid, ...extra });
}
// Local segment coordinates (x along, z across) to world.
function furnitureAt(seg, x, z) {
  const [mx, mz, dx, dz] = seg;
  return [mx + dx * x - dz * z, mz + dz * x + dx * z];
}
// Distance from the centreline to the first wall on one side, if near.
function furnitureWall(seg, x, s, from, reach) {
  for (let z = from; z < reach; z += 0.25) if (kerbBuilt(...furnitureAt(seg, x, s * z))) return z;
  return null;
}
// It yields after each road, so the loader can pause between roads.
function* furniturePlan() {
  for (const [row, [k, ...p]] of data.roads.entries()) {
    const rnd = random(row * 4889 + 3);
    // Stop markings, signs and mirrors where a lane meets another road.
    if (k <= 1)
      for (const end of [false, true]) {
        const joins = kerbJoin(p, row, end);
        if (!joins.length) continue;
        const i = end ? p.length - 4 : 0,
          [a, b, c, d] = p.slice(i, i + 4),
          l = Math.hypot(c - a, d - b);
        if (l < 14) continue;
        let dx = (c - a) / l,
          dz = (d - b) / l;
        const [vx, vz] = end ? [c, d] : [a, b];
        if (end) (dx = -dx), (dz = -dz);
        const cross = Math.max(...joins.map(([, r]) => widths[r] / 2 + (r >= 2 ? 1.68 : 0)));
        const reach = cross + 0.6,
          sx = vx + dx * reach,
          sz = vz + dz * reach,
          angle = Math.atan2(dz, dx),
          w = widths[k];
        if (kerbBanned(sx, sz) || kerbWet(sx, sz)) continue;
        const major = joins.some(([, r]) => r > k);
        if (rnd() < (major ? 0.8 : 0.45)) {
          furnitureItem(sx, sz, angle, 'stopMark', true, null, { k, w });
          // The sign stands on the driver's left, at the lane edge.
          const [pu, pv] = [sx + dx * 0.7 - dz * (w / 2 - 0.22), sz + dz * 0.7 + dx * (w / 2 - 0.22)];
          if (rnd() < 0.7 && kerbOpen(pu, pv, 0.2, row)) {
            kerbTake(pu, pv, 0.25);
            furnitureItem(pu, pv, angle, 'stopSign', true, [0.12, 0.12]);
          }
        }
        // A curve mirror across a T junction, facing back up the lane.
        const degree = (kerb.vertices.get(kerbKey(vx, vz)) || []).length;
        if (degree === 3 && rnd() < 0.55)
          for (const extra of [0.45, 0.2, 0.8]) {
            const mu = vx - dx * (Math.max(...joins.map(([, r]) => widths[r] / 2)) + extra),
              mv = vz - dz * (Math.max(...joins.map(([, r]) => widths[r] / 2)) + extra);
            if (!kerbOpen(mu, mv, 0.25, -1, 0.05)) continue;
            kerbTake(mu, mv, 0.3);
            furnitureItem(mu, mv, Math.atan2(-dx, dz), 'mirror', true, [0.12, 0.12], { two: rnd() < 0.6 });
            break;
          }
      }
    edges(p, (a, b, c, d) => {
      const len = Math.hypot(c - a, d - b);
      if (len < 8 || pavedPath(a, b) || pedestrianStreet(a, b)) return;
      const dx = (c - a) / len,
        dz = (d - b) / len,
        seg = [(a + c) / 2, (b + d) / 2, dx, dz],
        w = widths[k],
        angle = Math.atan2(dz, dx),
        seed = Math.abs(Math.floor(a * 51 + b * 321));
      const [cu, cv] = furnitureAt(seg, 0, 0);
      if (kerbBanned(cu, cv)) return;
      // Crossings set back past the corners at junctions (roads-junctions.js).
      const crossings = k < 2 ? [] : typeof roadsCrossSpans === 'function' ? roadsCrossSpans(a, b, c, d, k) : k >= 3 && len > 24 ? [[-len / 2 + 4.35, -len / 2 + 7.65]] : [];
      if (k >= 3) furnitureMain(seg, len, w, k, row, seed, angle, crossings);
      else if (k === 2) furnitureCrossingSigns(seg, w, row, angle, crossings);
      furnitureKerb(seg, len, w, k, row, rnd, angle);
    });
    yield;
  }
}
function furnitureMain(seg, len, w, k, row, seed, angle, crossings) {
  // White guardrails along the kerb, broken at lamps, signals, crossings,
  // side streets and every so often for people on foot.
  for (const s of [-1, 1]) {
    const z = s * (w / 2 + 0.2),
      open = (x) => crossings.some(([p, q]) => x > p - 1.4 && x < q + 1.4);
    let run = [];
    const flush = () => {
      if (run.length > 2) {
        const [x0, x1] = [run[0], run[run.length - 1]],
          [u, v] = furnitureAt(seg, (x0 + x1) / 2, z);
        furnitureItem(u, v, angle, 'guardrail', true, [x1 - x0, 0.1], { length: x1 - x0 });
        for (let x = x0; x <= x1; x += 2) kerbTake(...furnitureAt(seg, x, z), 0.12);
      }
      run = [];
    };
    for (let x = -len / 2 + 9, n = 0; x < len / 2 - 5; x += 2, n++) {
      const [u, v] = furnitureAt(seg, x, z);
      if (n % 8 === 7 || open(x) || !kerbOpen(u, v, 0.15, row, 0.25)) flush();
      else run.push(x);
    }
    flush();
  }
  furnitureCrossingSigns(seg, w, row, angle, crossings);
  // A bus stop with a shelter on some long blocks.
  if (len > 38 && seed % 7 === 3) {
    const s = seed % 2 ? 1 : -1,
      x = len * 0.06;
    const spots = [-1.9, 0, 1.9].flatMap((i) => [furnitureAt(seg, x + i, s * (w / 2 + 1.2)), furnitureAt(seg, x + i, s * (w / 2 + 0.4))]);
    spots.push(furnitureAt(seg, x - 2.6 * -s, s * (w / 2 + 0.45)));
    if (spots.every(([u, v]) => kerbOpen(u, v, 0.3, row))) {
      for (const [u, v] of spots) kerbTake(u, v, 0.4);
      const [u, v] = furnitureAt(seg, x, s * (w / 2 + 0.95));
      furnitureItem(u, v, angle + (s > 0 ? PI : 0), 'busStop', false, null, { s });
    }
  }
}
// Crossing signs at the junction end of each crossing, either side.
function furnitureCrossingSigns(seg, w, row, angle, crossings) {
  for (const [p, q] of crossings)
    for (const s of [-1, 1]) {
      const x = p < 0 ? p - 0.75 : q + 0.75,
        [u, v] = furnitureAt(seg, x, s * (w / 2 + 0.42));
      if (kerbOpen(u, v, 0.2, row)) {
        kerbTake(u, v, 0.25);
        furnitureItem(u, v, angle + (s > 0 ? 0 : PI), 'crossingSign', true, [0.12, 0.12]);
      }
    }
}
// Kerb props against the wall line: types, footprint along and across.
const furnitureKinds = {
  bikes: [2.6, 1.3],
  planters: [1.7, 0.5],
  nobori: [0.7, 0.3],
  board: [0.6, 0.5],
  cones: [1.8, 0.4],
  scooter: [1.8, 0.7],
  net: [1.4, 0.9],
  vending: [2.3, 0.72],
};
// Whether a prop at (x, z) would stand to the open door of a shop as badly as
// this or worse (storeDoorBlock in shop-kinds.js).
function furnitureBlocks(seg, x, z, W, D, least) {
  if (typeof storeForecast !== 'function') return false;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => furnitureAt(seg, x + (a * W) / 2, z + (b * D) / 2)),
    lots = new Set();
  // The lots on file in every 16 m cell (block in src/engine.js) that a door
  // within reach of the prop can be in.
  const cell = (i, side) => Math.floor((side * Math.max(...corners.map((p) => side * p[i])) + side * STORE_REACH) / 16);
  for (let i = cell(0, -1); i <= cell(0, 1); i++)
    for (let j = cell(1, -1); j <= cell(1, 1); j++)
      for (const path of solids.get(i * 10000 + j) || []) if (kerb.info.has(path)) lots.add(path);
  const blocked = (door) => storeDoorBlock(door, corners) >= least;
  for (const path of lots) if (storeDoorsMaybe(path).some(blocked) && storeForecast(kerb.info.get(path)).some(blocked)) return true;
  return false;
}
function furnitureKerb(seg, len, w, k, row, rnd, angle) {
  if (k === 0) return;
  const [cu, cv] = furnitureAt(seg, 0, 0),
    shops = shoppingArea(cu, cv);
  for (const s of [-1, 1])
    for (let x = -len / 2 + 4 + rnd() * 5; x < len / 2 - 4; x += (shops ? 5 : 9) + rnd() * (shops ? 6 : 12)) {
      const pick = rnd(),
        type = shops
          ? ['bikes', 'bikes', 'nobori', 'nobori', 'board', 'planters', 'scooter', 'vending', 'cones'][Math.floor(pick * 9)]
          : ['planters', 'planters', 'bikes', 'cones', 'scooter', 'net', 'vending', 'board', 'planters'][Math.floor(pick * 9)];
      if (type === 'vending' && rnd() < 0.5) continue;
      const [W, D] = furnitureKinds[type],
        start = k >= 2 ? w / 2 + 0.1 : 0.6,
        e = furnitureWall(seg, x, s, start, w / 2 + (k >= 2 ? 1.68 : 0) + 4.5);
      if (e === null) continue;
      let zc = e - 0.75 - D / 2;
      // On a narrow sidewalk, small props line the kerb instead of the wall.
      if (k >= 2 && zc - D / 2 < w / 2 + 1.0) zc = D <= 0.5 && e - (w / 2 + 0.15 + D) >= 1.0 ? w / 2 + 0.15 + D / 2 : -1;
      if (zc < 0 || (k < 2 && zc - D / 2 < w / 2 - 1.55)) continue;
      const open = (x) =>
        [
          [x - W / 2, zc - D / 2],
          [x + W / 2, zc - D / 2],
          [x - W / 2, zc + D / 2],
          [x + W / 2, zc + D / 2],
          [x, zc],
        ].every(([a, b]) => kerbOpen(...furnitureAt(seg, a, s * b), 0.08, row));
      if (!open(x)) continue;
      const solid = type === 'cones' ? null : [W, D];
      // A solid prop that would shut a shop's open door slides along the same
      // wall, up to 3 m, to the nearest place clear of the way straight in, or
      // is left out. Its draw is still made, so later props keep theirs.
      let px = x;
      if (solid && furnitureBlocks(seg, x, s * zc, W, D, 2)) {
        px = null;
        for (let i = 1; i <= 24 && px === null; i++) {
          const to = x + (i % 2 ? 0.25 : -0.25) * Math.ceil(i / 2),
            wall = furnitureWall(seg, to, s, start, e + 0.5);
          if (Math.abs(to) < len / 2 - 4 && wall !== null && wall > e - 0.5 && open(to) && !furnitureBlocks(seg, to, s * zc, W, D, 1)) px = to;
        }
        if (px === null) {
          rnd();
          continue;
        }
      }
      for (let i = -W / 2; i <= W / 2 + 0.01; i += 0.5) kerbTake(...furnitureAt(seg, px + i, s * zc), Math.max(0.3, D / 2));
      // lifePlan() (streets-life.js) stands bins at either end of a machine
      // pair. An end where they would be in a shop's way is taken here.
      if (type === 'vending')
        for (const e of [-1.52, 1.52])
          if (furnitureBlocks(seg, px + e, s * (zc + 0.14), 0.82, 0.44, px === x ? 2 : 1)) kerbTake(...furnitureAt(seg, px + e, s * (zc + 0.14)), 0.05);
      const [u, v] = furnitureAt(seg, px, s * zc);
      furnitureItem(u, v, angle + (s > 0 ? PI : 0), type, type !== 'vending', solid, {
        seed: Math.floor(rnd() * 1e6),
        n: Math.max(2, Math.round(W / 0.62)),
        row,
      });
    }
}
function furnitureSector(id, detail) {
  for (const item of kerb.items?.get(id) || [])
    cityPart(item.type, () => at(item.u, item.v, item.angle, () => {
      if (!detail && registering && item.solid) obstacle(0, 0, ...item.solid);
      if (item.near === detail) furnitureDraw(item);
      // A machine pair's painted front comes with the detail layer.
      else if (detail && item.type === 'vending' && typeof lifeVendingPair === 'function') lifeVendingPair(item, true);
    }), item.part ||= {name:item.type, id:'kerb:' + item.type + ':' + item.u + ',' + item.v});
}
function furnitureDraw(item) {
  const r = random(item.seed || Math.abs(Math.floor(item.u * 37 + item.v * 101)) + 1),
    steel = 0x8f9396;
  switch (item.type) {
    case 'stopMark': {
      const y = -0.017 + item.k * 0.003 + 0.014,
        h = Math.min(0.55, item.w * 0.24);
      const e = item.w / 2 - 0.15;
      kerbQuad(pos(-0.21, y, e), pos(0.21, y, e), pos(0.21, y, -e), pos(-0.21, y, -e), 'solid');
      const x0 = 1.1,
        x1 = 1.1 + 4.4;
      kerbQuad(pos(x1, y, h), pos(x1, y, -h), pos(x0, y, -h), pos(x0, y, h), 'stopText');
      return;
    }
    case 'stopSign':
      pole(0, 0, 0, 0.032, 2.62, 0x9a9da0, 6);
      at(0, 0, -PI / 2, () => {
        kerbPanel(0, 1.96, 0.045, 0.8, 0.8, 'stop');
        kerbPanel(0, 1.96, 0.035, 0.8, 0.8, 'stop', 0x3c3e40);
      });
      return;
    case 'crossingSign':
      pole(0, 0, 0, 0.035, 2.95, 0x9a9da0, 6);
      for (const t of [0, PI])
        at(0, 0, t - PI / 2, () => kerbPanel(0, 2.25, 0.05, 0.62, 0.62, 'crossing'));
      return;
    case 'mirror': {
      pole(0, 0, 0, 0.042, 2.95, 0xe56f1f, 6);
      box(0, 2.72, 0.02, item.two ? 0.95 : 0.2, 0.05, 0.05, 0xe56f1f);
      for (const m of item.two ? [-1, 1] : [0])
        at(m * 0.45, 0.06, m * 0.42, () => {
          kerbPanel(0, 2.15, 0.04, 0.72, 0.72, 'mirror');
          kerbPanel(0, 2.15, 0.01, 0.72, 0.72, 'mirrorBack');
        });
      kerbSleeve(0, 1.15, 0, 0.048, 0.55, 'ad' + (item.u > 0 ? 1 : 2), 0, 6);
      return;
    }
    case 'guardrail': {
      const L = item.length,
        white = 0xf1f1ed;
      box(0, 0.76, 0, L, 0.05, 0.05, white);
      box(0, 0.4, 0, L, 0.04, 0.04, white);
      for (let x = -L / 2; x <= L / 2 + 0.01; x += 2) box(x, 0, 0, 0.055, 0.81, 0.055, white);
      return;
    }
    case 'busStop': {
      const roof = 0xd6d9dc;
      box(0, 2.42, -0.15, 3.7, 0.09, 1.35, roof, 'iron');
      box(0, 2.38, 0.5, 3.7, 0.12, 0.06, 0x2b7a4b);
      for (const x of [-1.7, 1.7]) box(x, 0, -0.62, 0.08, 2.42, 0.08, steel, 'iron');
      box(0, 0.35, -0.62, 3.3, 1.75, 0.03, 0x8fa4b4);
      box(0, 0.44, -0.35, 2.2, 0.05, 0.36, 0x8a6a4a);
      for (const x of [-0.9, 0.9]) box(x, 0, -0.35, 0.05, 0.44, 0.3, steel, 'iron');
      at(-2.6, 0.5, 0, () => {
        if (registering) obstacle(0, 0, 0.3, 0.3);
        box(0, 0, 0, 0.42, 0.12, 0.42, 0x8a8c8e);
        pole(0, 0, 0, 0.04, 2.5, 0xd8d8d6, 6);
        kerbPanel(0, 2.02, 0.05, 0.56, 0.56, 'busStop');
        kerbPanel(0, 2.02, -0.05, 0.56, 0.56, 'busStop');
        box(0, 0.95, 0.06, 0.44, 0.6, 0.05, 0xd8d8d6);
        kerbPanel(0, 0.98, 0.09, 0.38, 0.54, 'timetable');
      });
      for (const x of [-1.7, 1.7]) if (registering) obstacle(x, -0.62, 0.15, 0.15);
      if (registering) obstacle(0, -0.4, 2.2, 0.4);
      return;
    }
    case 'bikes': {
      for (let i = 0; i < item.n; i++) furnitureBike((i - (item.n - 1) / 2) * 0.62, r);
      // Every third row stands in a steel rack: a front-wheel rail on posts.
      if (item.seed % 3 === 0) {
        const L = item.n * 0.62;
        box(0, 0.3, 0.36, L, 0.035, 0.035, steel);
        box(0, 0.02, 0.36, L, 0.03, 0.05, steel);
        for (const x of [-L / 2, L / 2]) box(x, 0, 0.36, 0.05, 0.34, 0.05, steel);
      }
      return;
    }
    case 'planters':
      if (typeof lifePots === 'function') return lifePots(-0.84, 0.84, 0.5, r);
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.58,
          big = r() * 0.12,
          pot = [0xa65f3c, 0x6f7479, 0x3f4a55, 0xc9c3b6][Math.floor(r() * 4)];
        pole(x, 0, 0, 0.17 + big, 0.36 + big, pot, 7, 0.2 + big);
        pole(x, 0.3 + big, 0, 0.17 + big, 0.04, 0x4a3a2c, 7, 0.17 + big);
        const green = [0xffffff, 0xe4f0d8, 0xf4ffe0][Math.floor(r() * 3)];
        for (const t of [0, PI / 2]) at(x, 0, t + r(), () => kerbPanel(0, 0.26 + big, 0, 0.6 + big, 0.55 + r() * 0.35, 'foliage', green));
      }
      return;
    case 'nobori': {
      const kind = 'nobori' + (item.seed % 4);
      for (const x of [-0.2, 0.2].slice(0, 1 + (item.seed % 2))) {
        box(x - 0.24, 0, 0, 0.24, 0.12, 0.24, 0x4c4e52);
        pole(x - 0.24, 0, 0, 0.016, 2.3, 0xd5d5d2, 5);
        const turn = r() * 0.5 - 0.25;
        if (typeof windSheet !== 'function') {
          box(x, 2.22, 0, 0.5, 0.018, 0.018, 0xd5d5d2);
          at(x, 0, turn, () => kerbPanel(0, 0.55, 0, 0.46, 1.66, kind));
          continue;
        }
        // The banner hangs from its top bar and is tied along the pole; its
        // free edge and foot flutter in waves that run out from the pole.
        at(x - 0.24, 0, turn, () => {
          box(0.25, 2.22, 0, 0.5, 0.018, 0.018, 0xd5d5d2);
          const [u0, v0, u1, v1] = kerbUV(kind),
            sway = windPhase(0, 0, 1);
          windSheet('streetKit', [0.02, 2.21, 0], [0.46, 0, 0], [0, -1.66, 0], 3, 8, [u0, v1, u1, v0], white,
            (s, t) => [s ** 0.9 * t ** 0.6, sway, windKind.banner, 0.45]);
          windSpot(...pos(0.25, 1.4, 0), 1, 40);
        });
      }
      return;
    }
    case 'board':
      if (typeof lifeBoard === 'function') return lifeBoard([0, 1, 0, 1, 2][Math.floor(item.seed / 7) % 5], r);
      for (const s of [-1, 1])
        quad(pos(-0.27, 0, s * 0.2), pos(0.27, 0, s * 0.2), pos(0.27, 0.92, s * 0.02), pos(-0.27, 0.92, s * 0.02), white, 'streetKit', ...furnitureCell('board'));
      return;
    case 'cones': {
      const xs = [];
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.75 + (r() - 0.5) * 0.2;
        xs.push(x);
        box(x, 0, 0, 0.36, 0.04, 0.36, 0x2b2b2d);
        pole(x, 0.04, 0, 0.14, 0.3, 0xe2462a, 6, 0.09);
        pole(x, 0.34, 0, 0.09, 0.2, 0xf2f0ea, 6, 0.06);
        pole(x, 0.54, 0, 0.06, 0.18, 0xe2462a, 6, 0.012);
      }
      // Striped cone bars hooked over the tops.
      if (item.seed % 2 === 0)
        for (let i = 0; i < 2; i++) {
          const a = xs[i],
            b = xs[i + 1];
          for (const z of [-0.022, 0.022]) kerbQuad(pos(a, 0.6, z), pos(b, 0.6, z), pos(b, 0.65, z), pos(a, 0.65, z), 'guard');
          quad(pos(a, 0.65, -0.022), pos(b, 0.65, -0.022), pos(b, 0.65, 0.022), pos(a, 0.65, 0.022), 0xf2c22e);
        }
      return;
    }
    case 'scooter': {
      if (typeof vehicleScooterItem === 'function' && vehicleScooterItem(item)) return;
      const paint = [0xe9e6de, 0x2d3440, 0xb33a2e, 0x7d9bb0][item.seed % 4];
      for (const x of [-0.6, 0.6]) kerbPanel(x, 0.02, 0, 0.5, 0.5, 'wheel');
      box(0, 0.22, 0, 1.15, 0.2, 0.3, paint);
      box(-0.35, 0.42, 0, 0.62, 0.32, 0.34, paint);
      box(-0.32, 0.74, 0, 0.62, 0.09, 0.3, 0x1e1e21);
      box(0.55, 0.3, 0, 0.18, 0.75, 0.32, paint);
      box(0.62, 1.04, 0, 0.08, 0.05, 0.62, 0x2a2a2d);
      box(0.66, 0.9, 0, 0.06, 0.16, 0.2, 0xfff6e4);
      return;
    }
    case 'net': {
      if (typeof lifeGarbage === 'function') return lifeGarbage(1.4, 0.9, r);
      for (let i = 0; i < 6; i++)
        box((i % 3) * 0.42 - 0.42, Math.floor(i / 3) * 0.32, (r() - 0.5) * 0.2, 0.4, 0.34, 0.5, [0xe8e6df, 0xcfd8de, 0xdcd3c0][i % 3]);
      for (const s of [-1, 1]) kerbPanel(0, 0, s * 0.33, 1.4, 0.72, 'net', 0xffffff);
      kerbQuad(pos(-0.7, 0.72, 0.33), pos(0.7, 0.72, 0.33), pos(0.7, 0.72, -0.33), pos(-0.7, 0.72, -0.33), 'net');
      return;
    }
    case 'vending':
      if (typeof lifeVendingPair === 'function') return lifeVendingPair(item, false);
      furnitureVending(-0.56, item.seed % 3);
      furnitureVending(0.56, (item.seed >> 2) % 3);
      return;
    default:
      if (typeof lifeDraw === 'function') lifeDraw(item, r);
  }
}
function furnitureCell(name) {
  const [u0, v0, u1, v1] = kerbUV(name);
  return [u1 - u0, v1 - v0, u0, v0];
}
// A city bicycle with a front basket, leaning in a row at an angle.
function furnitureBike(x, r) {
  const paint = [0xd9d6cf, 0x2a2c30, 0x9fb4c6, 0xb5332b, 0xe9dcc0, 0x5f7a5a][Math.floor(r() * 6)];
  at(x, 0, -0.95 + r() * 0.12, () => {
    if (typeof bicycleAt === 'function' && bicycleAt(0, 0, PI / 2)) return;
    for (const z of [-0.52, 0.52]) at(0, z, -PI / 2, () => kerbPanel(0, 0.02, 0, 0.66, 0.66, 'wheel'));
    box(0, 0.33, -0.18, 0.03, 0.03, 0.72, paint);
    box(0, 0.62, 0.02, 0.03, 0.03, 0.62, paint);
    box(0, 0.33, -0.12, 0.03, 0.55, 0.03, paint);
    box(0, 0.86, -0.12, 0.09, 0.05, 0.22, 0x1d1d1f);
    box(0, 0.33, 0.48, 0.03, 0.62, 0.03, paint);
    box(0, 0.94, 0.48, 0.5, 0.03, 0.03, 0x2a2a2d);
    box(0, 0.68, 0.7, 0.34, 0.24, 0.28, 0x6f7276);
  });
}
// A drinks machine like vending(), in tints that stay on the shared plain
// and glow materials, so a pair on a quiet lane adds no draw calls.
function furnitureVending(x, k) {
  at(x, 0.05, 0, () => {
    box(0, 0, 0, 1.04, 1.89, 0.64, [0xab2c26, 0xf4f2e9, 0x215281][k]);
    box(0, 0.87, 0.326, 0.95, 0.92, 0.026, 0xd2e2eb, 'glow');
    for (let j = 0; j < 3; j++) {
      box(0, 0.88 + j * 0.302, 0.36, 0.97, 0.055, 0.09, 0x344254);
      for (let i = 0; i < 8; i += 2)
        box(-0.35 + i * 0.117, 0.943 + j * 0.302, 0.37, 0.2, 0.183, 0.067, [0xc4352a, 0x354885, 0xfff1d6, 0x709441, 0xe0b050][(k + j + i * 3) % 5]);
    }
    box(0, 0.15, 0.33, 0.81, 0.19, 0.04, 0x2c2b33);
    box(0.32, 0.53, 0.34, 0.27, 0.26, 0.03, 0x2c2b33);
  });
}
