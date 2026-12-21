// Goods on the pavement in front of each open shop bay: what a real Tokyo
// shopping street puts out by the door. Tea shops set out a low bench of tins
// and boxed tea; ramen shops a lit menu box and beer crates; convenience
// stores recycling bins, umbrellas and bicycles; cafés a bistro table and a
// chalkboard; izakaya sake barrels, crate benches and a salt cone; bookshops
// bargain carts; florists tiers of buckets; bakeries a board and a bench.
//
// One seeded plan per bay (goodsPlan) feeds both hooks from shop-kinds.js:
// goodsBlocks registers the solid items in the city layer, shopGoodsBay draws
// them in the detail layer. Printed and painted surfaces share one canvas
// atlas, so the layer adds two material keys: goodsAtlas, and goodsLit for the
// menu boxes and paper lanterns that glow in the evening.
const goodsCells = {
  spines: [0, 0, 256, 128],
  mags: [256, 0, 384, 128],
  crate: [640, 0, 128, 128],
  wheel: [768, 0, 128, 128],
  mat: [896, 0, 128, 128],
  flowers: [0, 128, 512, 128],
  leaves: [512, 128, 512, 128],
  chalk: [0, 256, 192, 256],
  bread: [192, 256, 192, 256],
  menu: [384, 256, 256, 256],
  taru: [640, 256, 256, 128],
  andon: [896, 256, 128, 256],
  tins: [640, 384, 256, 64],
  teabox: [640, 448, 256, 64],
  bins: [0, 512, 256, 64],
  price: [256, 512, 256, 64],
};
const goodsPotTints = [0xa65f3c, 0x8c9196, 0x3d4a3c, 0x3f5a78, 0xe4e0d6, 0x6d4a35, 0xb9a48a];
const goodsCrateTints = [0xf0c02c, 0xc8352a, 0x2f5fa8, 0x3f8a4a, 0xa3a8ad];

function goodsUV(name, i = 0, n = 1) {
  const [x, y, w, h] = goodsCells[name],
    g = 2,
    a = x + (w * i) / n,
    b = x + (w * (i + 1)) / n;
  return [(a + g) / 1024, 1 - (y + h - g) / 576, (b - g) / 1024, 1 - (y + g) / 576];
}
function goodsQuad(a, b, c, d, name, i = 0, n = 1, tint = white, key = 'goodsAtlas') {
  const [u0, v0, u1, v1] = goodsUV(name, i, n);
  quad(a, b, c, d, tint, key, u1 - u0, v1 - v0, u0, v0);
}
// An upright picture facing +z in the current frame.
function goodsPanel(x, y, z, w, h, name, i, n, tint, key) {
  goodsQuad(
    pos(x - w / 2, y, z),
    pos(x + w / 2, y, z),
    pos(x + w / 2, y + h, z),
    pos(x - w / 2, y + h, z),
    name,
    i,
    n,
    tint,
    key,
  );
}
// Pictures crossed about a vertical axis: plants and flower bunches.
function goodsCross(x, y, z, w, h, name, i, n, turn, tint, count = 2) {
  for (let k = 0; k < count; k++)
    at(x, z, turn + (k * PI) / count, () => goodsPanel(0, y, 0, w, h, name, i, n, tint));
}
// A drum wrapped once by an atlas cell (sake barrels), with a plain lid.
function goodsDrum(...args) {
  return cityPart('Drum', () => drawGoodsDrum(...args));
}
function drawGoodsDrum(x, y, z, r, h, name, sides, lid) {
  const [u0, v0, u1, v1] = goodsUV(name),
    f = (u1 - u0) / sides,
    ring = (j, H) => pos(x + Math.sin((j * 2 * PI) / sides) * r, H, z + Math.cos((j * 2 * PI) / sides) * r);
  for (let j = 0; j < sides; j++) {
    quad(
      ring(j, y),
      ring(j + 1, y),
      ring(j + 1, y + h),
      ring(j, y + h),
      white,
      'goodsAtlas',
      f,
      v1 - v0,
      u0 + f * j,
      v0,
    );
    quad(ring(j, y + h), ring(j + 1, y + h), pos(x, y + h, z), pos(x, y + h, z), lid);
  }
}
// A plastic crate with open lattice sides; flip puts its floor on top.
function goodsCrate(...args) {
  return cityPart('Crate', () => drawGoodsCrate(...args));
}
function drawGoodsCrate(x, y, z, w, h, d, tint, flip = false) {
  at(x, z, 0, () => {
    for (const [ax, az, t, len] of [
      [0, d / 2, 0, w],
      [w / 2, 0, -PI / 2, d],
      [0, -d / 2, PI, w],
      [-w / 2, 0, PI / 2, d],
    ])
      at(ax, az, t, () => goodsPanel(0, y, 0, len, h, 'crate', 0, 1, tint));
    floor(0, y + (flip ? h - 0.015 : 0.015), 0, w - 0.01, d - 0.01, tint);
  });
}

// The plan: items packed along the wall from the door outwards, each
// { t: type, x, z, w, d, h, rot, s } in the bay frame (w along the wall).
function goodsWants(kind, r) {
  const list = [],
    add = (t, w, d, h, extra = {}) => list.push({ t, w, d, h, ...extra });
  const pots = (p) => r() < p && add('pots', 0.36 + Math.floor(r() * 3) * 0.3, 0.36, 0.7);
  const bike = (p) => r() < p && add('bike', 1.76, 0.56, 1.06);
  const board = (cell, i) =>
    r() < 0.45
      ? add('board', 0.46, 0.62, 0.9, { cell, i, rot: PI / 2 })
      : add('board', 0.62, 0.46, 0.9, { cell, i, rot: 0 });
  switch (kind) {
    case 'tea':
      if (r() < 0.55) add('bonsai', 0.38, 0.38, 0.95);
      add('teaBench', 1.0 + Math.floor(r() * 3) * 0.3, 0.54, 0.58);
      if (r() < 0.5) add('sample', 0.52, 0.4, 0.95);
      pots(0.4);
      break;
    case 'ramen':
      if (r() < 0.7) add('salt', 0.2, 0.2, 0.15, { z: 0.2 });
      add('menuBox', 0.48, 0.36, 1.45);
      if (r() < 0.8) add('crates', r() < 0.5 ? 0.47 : 0.96, 0.37, 0.9);
      if (r() < 0.45) add('bucket', 0.34, 0.34, 0.4);
      pots(0.5);
      bike(0.2);
      break;
    case 'mart':
      if (r() < 0.75) add('umbrellas', 0.34, 0.34, 0.95, { n: 6 });
      add('recycle', 1.3, 0.42, 0.9);
      if (r() < 0.45) add('bin', 0.44, 0.44, 0.7);
      bike(0.55);
      bike(0.25);
      break;
    case 'cafe':
      board('chalk', 0);
      if (r() < 0.75) add('bistro', 1.5, 0.74, 0.9, { z: 0.5 });
      if (r() < 0.7) add('tree', 0.5, 0.5, 1.8, { leaf: 2 });
      pots(0.4);
      break;
    case 'izakaya':
      if (r() < 0.75) add('salt', 0.2, 0.2, 0.15, { z: 0.2 });
      if (r() < 0.55) add('andon', 0.36, 0.36, 1.05);
      else board('menu', 1);
      if (r() < 0.6) add('taru', 1.0, 0.5, 1.0);
      if (r() < 0.6) add('crateBench', 1.36, 0.37, 0.66);
      if (r() < 0.5) add('crates', 0.47, 0.37, 0.9, { bottles: true });
      pots(0.3);
      break;
    case 'books':
      add('cart', 0.9 + Math.floor(r() * 2) * 0.3, 0.54, 0.95);
      if (r() < 0.6) add('cart', 0.9 + Math.floor(r() * 2) * 0.3, 0.54, 0.95);
      if (r() < 0.6) add('magRack', 0.8, 0.42, 1.4);
      break;
    case 'florist':
      add('tier', 1.0 + Math.floor(r() * 3) * 0.25, 0.86, 1.25);
      if (r() < 0.6) add('tree', 0.5, 0.5, 1.6, { leaf: r() < 0.5 ? 0 : 2 });
      pots(0.9);
      if (r() < 0.6) add('can', 0.42, 0.2, 0.3, { z: 0.16 });
      if (r() < 0.5) add('tier', 1.0, 0.86, 1.25);
      pots(0.5);
      break;
    case 'bakery':
      board('bread', 0);
      if (r() < 0.6) add('bench', 1.1, 0.36, 0.46);
      pots(0.7);
      if (r() < 0.3) add('tree', 0.5, 0.5, 1.6, { leaf: 0 });
      break;
    default:
      pots(0.7);
      bike(0.45);
      if (r() < 0.5) add('folded', 0.56, 0.4, 0.34);
      if (r() < 0.3) add('bin', 0.44, 0.44, 0.7);
  }
  // Seeded extras, not at every shop.
  if (kind !== 'mart' && r() < 0.2) add('umbrellas', 0.32, 0.32, 0.95, { n: 3 });
  pots(0.3);
  if (kind !== 'shutter') bike(0.12);
  return list;
}
// True where an item may stand: off the kerb plan's props (poles, lamps,
// bicycle rows, boards), outside every building, away from map stops, and
// leaving a walkable lane in front. Only plan data is read, never the
// obstacles registered so far, so the answer is the same in both layers.
function goodsFree(it) {
  if (typeof kerbTaken !== 'function' || !kerb.ready) return true;
  const far = it.z + it.d / 2;
  for (let i = 0; i <= 2; i++)
    for (let j = 0; j <= 2; j++) {
      const [u, v] = world(it.x + ((i - 1) * it.w) / 2.2, it.z + ((j - 1) * it.d) / 2.2);
      if (kerbTaken(u, v, 0.1) || kerbBuilt(u, v, 0.04)) return false;
    }
  for (const out of [0.5, 1.2, 2.1]) if (kerbBuilt(...world(it.x, far + out), 0.1)) return false;
  const [u, v] = world(it.x, it.z);
  return !stops.some(([, , x, z]) => Math.hypot(u - x, v - z) < 3);
}
function goodsPlan(bw, picture, bay, vend) {
  const kind = shopKind(picture),
    r = random(bay * 131 + 977),
    items = [],
    [door0, door1] = shopDoor(bw),
    end = vend ? bw / 2 - 1.27 : bw / 2 - 0.12;
  // A mat lies in the door path; it is flat, so walkers pass over it.
  if (kind !== 'shutter' && r() < 0.55)
    items.push({
      t: 'mat',
      x: (door0 + door1) / 2,
      z: 0.3,
      w: door1 - door0 - 0.2,
      d: 0.5,
      h: 0,
      rot: 0,
      s: bay,
    });
  let x = door1 + 0.1;
  if (kind !== 'shutter' && x+.49 < end) {
    const display = {t:'sample', rot:0, x:x+.25, z:.36, w:.38, d:.305, h:1.046, s:bay};
    if (goodsFree(display)) { items.push(display); x+=.49; }
  }
  for (const it of goodsWants(kind, r)) {
    const gap = 0.05 + r() * 0.2,
      s = Math.floor(r() * 1e6);
    if (x + gap + it.w > end) continue;
    x += gap;
    items.push({ ...it, x: x + it.w / 2, z: it.z ?? it.d / 2 + 0.1 + r() * 0.08, rot: it.rot || 0, s });
    x += it.w;
  }
  return items.filter(goodsFree);
}
function goodsBlocks(bw, first, picture, bay, vend) {
  for (const it of goodsPlan(bw, picture, bay, vend)) {
    if (it.h > 0.4) obstacle(it.x, it.z, it.w, it.d);
    if (it.t==='sample') sampleAt(it.x,it.z,it.s);
  }
}
function shopGoodsBay(bw, first, picture, bay, vend) {
  for (const it of goodsPlan(bw, picture, bay, vend))
    at(it.x, it.z, it.rot, () => goodsDraw(it, random(it.s + 1)));
}

// Drawing, each item centred on 0 in its own frame, +z towards the street.
function goodsDraw(...args) {
  return cityPart(args[0].t || 'Goods', () => drawGoodsDraw(...args));
}
function drawGoodsDraw(it, r) {
  if (it.t==='sample') return sampleStand(0,0);
  const { w, d } = it;
  switch (it.t) {
    case 'mat':
      return goodsQuad(
        pos(-w / 2, 0.012, d / 2),
        pos(w / 2, 0.012, d / 2),
        pos(w / 2, 0.012, -d / 2),
        pos(-w / 2, 0.012, -d / 2),
        'mat',
      );
    case 'pots':
      return goodsPots(w, r);
    case 'tree':
      return goodsTree(it.leaf, r);
    case 'bike':
      return goodsBike(r);
    case 'umbrellas':
      return goodsUmbrellas(it.n, r);
    case 'bin':
      pole(0, 0, 0, 0.18, 0.62, [0x5d6f80, 0x8c9196, 0x3d4a3c][it.s % 3], 8, 0.2);
      return pole(0, 0.62, 0, 0.215, 0.06, 0x4a4c50, 8, 0.19);
    case 'recycle':
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.43;
        box(x, 0, 0, 0.39, 0.8, 0.39, [0xd9dbd6, 0x9aa1a7][it.s % 2]);
        box(x, 0.8, 0, 0.41, 0.06, 0.41, [0x2f62a8, 0x3a8a4a, 0xd8862a][i]);
        box(x, 0.86, 0.02, 0.15, 0.006, 0.15, 0x1c1c1e);
        goodsPanel(x, 0.42, 0.197, 0.3, 0.3, 'bins', i, 4);
      }
      return;
    case 'crates':
      return goodsCrates(w, r, it.bottles);
    case 'crateBench': {
      const tint = goodsCrateTints[Math.floor(r() * 5)];
      for (const s of [-1, 1]) {
        goodsCrate(s * 0.44, 0, 0, 0.45, 0.3, 0.35, tint, true);
        goodsCrate(s * 0.44, 0.3, 0, 0.45, 0.3, 0.35, tint, true);
      }
      return box(0, 0.6, 0, 1.36, 0.04, 0.34, wood);
    }
    case 'bucket':
      pole(0, 0, 0, 0.13, 0.29, [0xa7adb1, 0x2f6fb0, 0x3a3a3c][it.s % 3], 7, 0.155);
      strut([-0.15, 0.29, 0], [0, 0.4, 0], 0.012, 0x8f9396);
      return strut([0, 0.4, 0], [0.15, 0.29, 0], 0.012, 0x8f9396);
    case 'salt':
      box(0, 0, 0, 0.18, 0.05, 0.18, 0x1f1b1b);
      pole(0, 0.05, 0, 0.07, 0.02, 0xf4f2ec, 8, 0.085);
      return pole(0, 0.07, 0, 0.042, 0.09, 0xfbfaf6, 6, 0.003);
    case 'menuBox':
      box(0, 0, 0, 0.42, 0.05, 0.32, 0x2a2a2d);
      box(0, 0.05, 0, 0.05, 0.55, 0.05, 0x3a3a3d);
      box(0, 0.6, 0, 0.47, 0.84, 0.13, 0x232224);
      for (const t of [0, PI])
        at(0, 0, t, () => goodsPanel(0, 0.64, 0.067, 0.41, 0.76, 'menu', 0, 2, white, 'goodsLit'));
      return box(0, 1.44, 0, 0.5, 0.03, 0.16, 0x232224);
    case 'board':
      return goodsBoard(it.cell, it.i);
    case 'bistro':
      return goodsBistro(r);
    case 'andon':
      for (const [x, z] of [
        [-0.14, -0.14],
        [0.14, -0.14],
        [-0.14, 0.14],
        [0.14, 0.14],
      ])
        box(x, 0, z, 0.04, 0.2, 0.04, 0x3b2a1e);
      for (let k = 0; k < 4; k++)
        at(0, 0, (k * PI) / 2, () =>
          goodsPanel(0, 0.2, 0.15, 0.3, 0.78, 'andon', k % 2, 2, white, 'goodsLit'),
        );
      return box(0, 0.98, 0, 0.36, 0.05, 0.36, 0x2a1f18);
    case 'taru':
      box(0, 0, 0, 0.98, 0.1, 0.48, 0x4a3a2c);
      for (const x of [-0.245, 0.245]) goodsDrum(x, 0.1, 0, 0.225, 0.44, 'taru', 8, 0xc9a978);
      if (r() < 0.6) goodsDrum(0, 0.54, 0, 0.225, 0.44, 'taru', 8, 0xc9a978);
      return;
    case 'cart':
      return goodsCart(w, r);
    case 'magRack':
      return goodsMagRack(r);
    case 'tier':
      return goodsTier(w, r);
    case 'can': {
      const tint = [0x3f8a4a, 0x9aa3a8, 0xd8642a][it.s % 3];
      box(-0.06, 0, 0, 0.24, 0.2, 0.13, tint);
      strut([0.04, 0.06, 0], [0.2, 0.25, 0], 0.025, tint);
      return strut([-0.16, 0.2, 0], [0.02, 0.29, 0], 0.02, tint);
    }
    case 'teaBench':
      return goodsTeaBench(w, r);
    case 'sample':
      return goodsSample(r);
    case 'bonsai':
      box(0, 0, 0, 0.34, 0.5, 0.34, wood);
      box(0, 0.5, 0, 0.32, 0.07, 0.22, [0x3c4f6b, 0x6b4a3a, 0x2f3a34][it.s % 3]);
      strut([0, 0.55, 0], [0.04, 0.72, 0.01], 0.035, 0x5a4536);
      return goodsCross(0.02, 0.56, 0, 0.56, 0.42, 'leaves', 3, 4, r() * PI, white, 3);
    case 'bench':
      for (const s of [-1, 1]) box(s * 0.44, 0, 0, 0.05, 0.42, 0.3, wood);
      return box(0, 0.42, 0, 1.1, 0.04, 0.34, wood);
    case 'folded':
      for (let k = 0; k < 3; k++)
        box((r() - 0.5) * 0.04, k * 0.055, -0.03, 0.5, 0.05, 0.34, goodsCrateTints[(it.s + k) % 5]);
      return box(0, 0.165, 0.02, 0.3, 0.14, 0.26, 0x2f5fa8);
  }
}
function goodsPots(w, r) {
  const n = Math.max(1, Math.round(w / 0.3));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n,
      z = (r() - 0.5) * 0.1,
      big = r(),
      rad = 0.08 + big * 0.07,
      h = 0.15 + big * 0.17;
    pole(x, 0, z, rad * 0.78, h, goodsPotTints[Math.floor(r() * goodsPotTints.length)], 7, rad);
    const leaf = r() < 0.6 ? 0 : 1,
      tint = [0xffffff, 0xe6f2d8, 0xf6ffe6, 0xdfe9c9][Math.floor(r() * 4)];
    goodsCross(
      x,
      h - 0.05,
      z,
      rad * 2.4 + 0.16,
      0.24 + r() * 0.3 + big * 0.2,
      'leaves',
      leaf,
      4,
      r() * PI,
      tint,
    );
  }
}
// A small tree in a tub: 0 rubber plant, 2 olive.
function goodsTree(leaf, r) {
  const tub = goodsPotTints[Math.floor(r() * goodsPotTints.length)],
    ph = 0.34 + r() * 0.08;
  if (r() < 0.5) box(0, 0, 0, 0.4, ph, 0.4, tub);
  else pole(0, 0, 0, 0.16, ph, tub, 8, 0.2);
  const top = ph + 0.5 + r() * 0.3;
  strut([0, ph - 0.05, 0], [0.03, top, 0.02], 0.04, 0x6b5440);
  goodsCross(0, ph + 0.18, 0, 0.82 + r() * 0.2, top - ph + 0.55, 'leaves', leaf, 4, r() * PI, white, 3);
}
// A city bicycle with a basket, parked along the wall.
function goodsBike(r) {
  const paint = [0xd9d6cf, 0x2a2c30, 0x9fb4c6, 0xb5332b, 0xe9dcc0, 0x5f7a5a][Math.floor(r() * 6)],
    steel = 0x8f9396;
  if (r() < 0.5) at(0, 0, PI, () => goodsBikeFrame(paint, steel));
  else goodsBikeFrame(paint, steel);
}
function goodsBikeFrame(paint, steel) {
  if (typeof bicycleAt === 'function' && bicycleAt(0, 0, 0)) return;
  for (const x of [-0.53, 0.53]) goodsPanel(x, 0, 0, 0.66, 0.66, 'wheel');
  const back = [-0.53, 0.33, 0],
    crank = [-0.07, 0.3, 0],
    seat = [-0.21, 0.82, 0],
    head = [0.36, 0.86, 0];
  strut(back, crank, 0.03, paint);
  strut(back, seat, 0.025, paint);
  strut(crank, seat, 0.035, paint);
  strut(crank, [0.33, 0.7, 0], 0.04, paint);
  strut([0.33, 0.7, 0], head, 0.035, paint);
  strut(head, [0.53, 0.33, 0], 0.028, steel);
  strut(head, [0.31, 1.02, 0], 0.025, steel);
  strut([0.31, 1.02, -0.27], [0.31, 1.02, 0.27], 0.025, 0x2a2a2d);
  strut(crank, [-0.07, 0.3, 0.12], 0.06, 0x2a2a2d);
  box(-0.22, 0.83, 0, 0.25, 0.06, 0.11, 0x1d1d1f);
  box(-0.6, 0.66, 0, 0.36, 0.025, 0.17, steel);
  strut([-0.53, 0.33, 0.04], [-0.62, 0, 0.18], 0.02, steel);
  goodsCrate(0.62, 0.74, 0, 0.3, 0.24, 0.34, 0xc4c8cc);
}
function goodsUmbrellas(n, r) {
  pole(0, 0, 0, 0.12, 0.46, [0x9aa1a7, 0x3a3a3c, 0x8a5a3c][Math.floor(r() * 3)], 8, 0.135);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * PI + r(),
      ox = Math.sin(a) * 0.06,
      oz = Math.cos(a) * 0.06,
      top = [ox * 2.4, 0.62 + r() * 0.08, oz * 2.4],
      tint = [0xe8eef0, 0xe8eef0, 0x24304a, 0x1d1d1f, 0xb5332b, 0x6f8a6a, 0xd9c7a5][Math.floor(r() * 7)];
    strut([ox, 0.08, oz], top, 0.06, tint);
    strut(top, [top[0], top[1] + 0.2, top[2]], 0.016, 0x3a3a3c);
    box(top[0] + 0.025, top[1] + 0.19, top[2], 0.07, 0.022, 0.022, [0x5a3a26, 0x1d1d1f, 0xd8d2c4][i % 3]);
  }
}
function goodsCrates(w, r, bottles) {
  const stacks = Math.round(w / 0.48);
  for (let k = 0; k < stacks; k++) {
    const x = (k - (stacks - 1) / 2) * 0.48,
      tint = goodsCrateTints[Math.floor(r() * 5)],
      n = bottles ? 1 : 2 + Math.floor(r() * 2);
    for (let j = 0; j < n; j++) goodsCrate(x + (r() - 0.5) * 0.03, j * 0.3, 0, 0.45, 0.3, 0.35, tint);
    if (bottles || r() < 0.4)
      for (let i = 0; i < 6; i++) {
        const bx = x + ((i % 3) - 1) * 0.13,
          bz = (Math.floor(i / 3) - 0.5) * 0.15,
          y = n * 0.3 - 0.28,
          glass = [0x3b2414, 0x2c4a2a, 0x5a3a1a][Math.floor(r() * 3)];
        strut([bx, y, bz], [bx, y + 0.27, bz], 0.07, glass);
        strut([bx, y + 0.27, bz], [bx, y + 0.36, bz], 0.026, glass);
      }
  }
}
// An A-frame board hinged at the top, a picture on both faces.
function goodsBoard(...args) {
  return cityPart('Sign', () => drawGoodsBoard(...args));
}
function drawGoodsBoard(cell, i) {
  const w = 0.56,
    h = 0.86,
    foot = 0.2,
    n = cell === 'menu' ? 2 : 1;
  goodsQuad(pos(-w / 2, 0, foot), pos(w / 2, 0, foot), pos(w / 2, h, 0.02), pos(-w / 2, h, 0.02), cell, i, n);
  goodsQuad(
    pos(w / 2, 0, -foot),
    pos(-w / 2, 0, -foot),
    pos(-w / 2, h, -0.02),
    pos(w / 2, h, -0.02),
    cell,
    i,
    n,
  );
  box(0, h - 0.01, 0, w + 0.03, 0.04, 0.07, 0x4a3426);
}
function goodsBistro(r) {
  const metal = r() < 0.6 ? 0x2b2b2e : 0xe9e6de,
    top = [0xd8d2c4, 0x6b4a33, 0x2b2b2e][Math.floor(r() * 3)];
  pole(0, 0, 0, 0.2, 0.03, metal, 8, 0.16);
  pole(0, 0.03, 0, 0.025, 0.68, metal, 5);
  pole(0, 0.71, 0, 0.3, 0.035, top, 10);
  pole(0.08, 0.745, 0.06, 0.07, 0.01, 0xfbfaf6, 6, 0.08);
  pole(0.08, 0.755, 0.06, 0.03, 0.06, 0xfbfaf6, 6, 0.036);
  for (const s of [-1, 1]) at(s * 0.52, 0, s > 0 ? PI / 2 : -PI / 2, () => goodsChair(metal, r));
}
function goodsChair(...args) {
  return cityPart('Chair', () => drawGoodsChair(...args));
}
function drawGoodsChair(t, r) {
  at(0, (r() - 0.5) * 0.06, 0, () => {
    box(0, 0.44, 0, 0.38, 0.03, 0.38, t);
    for (const [x, z] of [
      [-0.16, -0.16],
      [0.16, -0.16],
      [-0.16, 0.16],
      [0.16, 0.16],
    ])
      strut([x, 0, z], [x, 0.44, z], 0.024, t);
    for (const x of [-0.16, 0.16]) strut([x, 0.44, -0.17], [x, 0.86, -0.2], 0.024, t);
    box(0, 0.68, -0.19, 0.36, 0.16, 0.02, t);
  });
}
// A bargain book cart on casters: books spine-up in a sloping tray on top
// and spine-out on the shelf below, with a price card on a stick.
function goodsCart(w, r) {
  const body = [0x6b4a33, 0x4a3426, 0x8a6a48][Math.floor(r() * 3)],
    d = 0.5,
    e = w / 2 - 0.03;
  for (const [x, z] of [
    [-e + 0.04, -0.19],
    [e - 0.04, -0.19],
    [-e + 0.04, 0.19],
    [e - 0.04, 0.19],
  ])
    box(x, 0, z, 0.06, 0.1, 0.06, 0x222222);
  box(0, 0.1, 0, w, 0.06, d, body);
  box(0, 0.16, -0.22, w, 0.5, 0.06, body);
  for (const s of [-1, 1]) box(s * e, 0.16, 0, 0.06, 0.62, d, body);
  goodsPanel(0, 0.17, 0.2, w - 0.12, 0.27, 'spines', r() < 0.5 ? 0 : 1, 2);
  box(0, 0.45, 0.02, w - 0.06, 0.03, d - 0.06, body);
  for (const [z0, z1, y0, y1, j] of [
    [0.24, 0.02, 0.62, 0.7, 0],
    [0.01, -0.2, 0.71, 0.79, 1],
  ]) {
    goodsQuad(
      pos(-e, y0, z0),
      pos(e, y0, z0),
      pos(e, y1, z1),
      pos(-e, y1, z1),
      'spines',
      (j + Math.floor(r() * 2)) % 2,
      2,
    );
    quad(pos(-e, 0.48, z0), pos(e, 0.48, z0), pos(e, y0, z0), pos(-e, y0, z0), 0xe6dcc4);
  }
  box(0, 0.48, d / 2 - 0.02, w, 0.12, 0.03, body);
  strut([e - 0.1, 0.6, 0.2], [e - 0.1, 0.98, 0.2], 0.012, 0x777777);
  goodsPanel(e - 0.1, 0.86, 0.207, 0.13, 0.13, 'price', 0, 4);
}
function goodsMagRack(r) {
  const w = 0.78,
    steel = 0x9a9ea2;
  for (const s of [-1, 1]) {
    strut([(s * w) / 2, 0, -0.15], [(s * w) / 2, 1.38, -0.15], 0.025, steel);
    strut([(s * w) / 2, 0, 0.18], [(s * w) / 2, 1.38, -0.15], 0.022, steel);
  }
  for (let j = 0; j < 3; j++) {
    const y = 0.1 + j * 0.42,
      z = 0.12 - j * 0.1,
      l = (r() < 0.5 ? -1 : 1) * (w / 2 - 0.02);
    goodsQuad(pos(-l, y, z), pos(l, y, z), pos(l, y + 0.28, z - 0.07), pos(-l, y + 0.28, z - 0.07), 'mags');
    box(0, y - 0.02, z + 0.02, w, 0.025, 0.07, steel);
  }
}
// A florist's stepped stand of buckets, the back step highest.
function goodsTier(w, r) {
  const stand = [0x3f5a3a, 0x6e5a48, 0x8c9196][Math.floor(r() * 3)],
    n = Math.max(2, Math.round(w / 0.3));
  for (let j = 0; j < 3; j++) {
    const y = 0.16 + j * 0.24,
      z = 0.3 - j * 0.25;
    box(0, 0, z, w, y, 0.25, stand);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      pole(x, y, z, 0.095, 0.21, [0x2a2a2c, 0x9aa0a6, 0x3d4a3c][(i + j) % 3], 5, 0.115);
      goodsCross(x, y + 0.08, z, 0.3, 0.46 + r() * 0.18, 'flowers', Math.floor(r() * 8), 8, r() * PI);
    }
  }
}
// A low bench under a red cloth, with rows of tea tins and boxed tea.
function goodsTeaBench(w, r) {
  box(0, 0, 0, w, 0.36, 0.52, wood);
  box(0, 0.36, -0.12, w - 0.08, 0.14, 0.26, wood);
  const felt = 0xb8322a;
  quad(
    pos(-w / 2 - 0.01, 0.365, 0.27),
    pos(w / 2 + 0.01, 0.365, 0.27),
    pos(w / 2 + 0.01, 0.365, 0.01),
    pos(-w / 2 - 0.01, 0.365, 0.01),
    felt,
  );
  wall(0, 0.2, 0.27, w + 0.02, 0.165, felt);
  const k = Math.max(1, Math.floor((w - 0.1) / 0.5)),
    pw = (w - 0.12) / k;
  for (let i = 0; i < k; i++) {
    const x = -w / 2 + 0.06 + (i + 0.5) * pw;
    goodsPanel(x, 0.365, 0.12 + (r() - 0.5) * 0.04, pw, pw / 4, 'tins');
    goodsPanel(x, 0.5, -0.08, pw, pw / 4, 'teabox');
  }
  strut([w / 2 - 0.08, 0.36, 0.2], [w / 2 - 0.08, 0.7, 0.2], 0.01, 0x777777);
  goodsPanel(w / 2 - 0.08, 0.6, 0.206, 0.12, 0.12, 'price', 1, 4);
}
// A tasting table with a tray, a teapot and cups.
function goodsSample(r) {
  box(0, 0.7, 0, 0.5, 0.03, 0.36, wood);
  for (const [x, z] of [
    [-0.22, -0.15],
    [0.22, -0.15],
    [-0.22, 0.15],
    [0.22, 0.15],
  ])
    strut([x, 0, z], [x, 0.7, z], 0.03, 0x3b2a1e);
  box(0, 0.73, 0, 0.34, 0.015, 0.22, 0x2a1f18);
  pole(-0.08, 0.745, -0.02, 0.06, 0.08, [0x3c4f6b, 0x4a3a2c, 0xd6d0c4][Math.floor(r() * 3)], 6, 0.045);
  strut([-0.03, 0.78, -0.02], [0.02, 0.83, -0.02], 0.015, 0x4a3a2c);
  for (let i = 0; i < 3; i++) pole(0.04 + i * 0.05, 0.745, 0.06, 0.02, 0.04, 0xf4efe2, 5, 0.025);
  strut([0.2, 0.73, 0.15], [0.2, 0.98, 0.15], 0.01, 0x777777);
  goodsPanel(0.2, 0.86, 0.156, 0.13, 0.13, 'price', 2, 4);
}

function goodsMaterials() {
  const atlas = goodsAtlas();
  material('goodsAtlas', atlas, { alphaTest: 0.5 });
  material('goodsLit', atlas, {
    alphaTest: 0.5,
    emissive: 0xffe0b5,
    emissiveMap: atlas,
    emissiveIntensity: 0,
  });
}
function goodsLights(n) {
  materials.goodsLit.emissiveIntensity = [0, 0.42, 1.1][n];
}
function goodsAtlas() {
  const rnd = random(60311),
    pick = (list) => list[Math.floor(rnd() * list.length)],
    jp = font;
  return paint(1024, 576, (c) => {
    const cell = (name, draw) => {
      const [x, y, w, h] = goodsCells[name];
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.translate(x, y);
      draw(w, h);
      c.restore();
    };
    // Clip to one of n equal columns of the current cell while drawing it.
    const sub = (i, n, w, h, draw) => {
      c.save();
      c.beginPath();
      c.rect((i * w) / n, 0, w / n, h);
      c.clip();
      draw();
      c.restore();
    };
    const text = (s, x, y, size, color, weight = 700, face = jp) => {
      c.font = weight + ' ' + size + 'px ' + face;
      c.fillStyle = color;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(s, x, y);
    };
    const column = (s, x, y, size, color, weight = 700) =>
      [...s].forEach((ch, i) => text(ch, x, y + i * size * 1.05, size, color, weight));
    const speckle = (w, h, n, colors) => {
      for (let i = 0; i < n; i++) {
        c.fillStyle = pick(colors);
        c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
      }
    };
    const ellipse = (x, y, rx, ry, angle, color) => {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, rx, ry, angle, 0, 2 * PI);
      c.fill();
    };
    // Book spines: new paperbacks on the left half, old hardbacks on the right.
    cell('spines', (w, h) => {
      for (const [x0, palette] of [
        [
          0,
          [
            '#f4efe4',
            '#e8d9b8',
            '#2b4a7a',
            '#c83a2e',
            '#f2c94c',
            '#3f7f5f',
            '#ffffff',
            '#7a3f8f',
            '#e07a2e',
            '#1e1e24',
          ],
        ],
        [
          128,
          ['#5a2a22', '#2a3a2a', '#3a2a1e', '#7a5a3a', '#1e2a3a', '#8a7a5a', '#4a1e1e', '#a89a7a', '#2e2a26'],
        ],
      ])
        for (let x = x0; x < x0 + 128; ) {
          const bw = Math.min(x0 + 128 - x, 5 + Math.floor(rnd() * 9)),
            col = pick(palette);
          c.fillStyle = col;
          c.fillRect(x, 0, bw, h);
          c.fillStyle = '#00000033';
          c.fillRect(x + bw - 1, 0, 1, h);
          c.fillStyle = rnd() < 0.5 ? '#ffffff55' : '#00000040';
          c.fillRect(x + 1, 14 + rnd() * 10, bw - 2, 4);
          c.fillRect(x + 1, h - 22 - rnd() * 10, bw - 2, 3);
          for (let k = 0; k < 4; k++) {
            c.fillStyle = x0 ? '#d8c08a99' : '#20202080';
            c.fillRect(x + bw / 2 - 1.5, 38 + k * 9 + rnd() * 3, 3, 5);
          }
          x += bw;
        }
    });
    // Magazine covers with no readable titles.
    cell('mags', (w, h) => {
      for (let i = 0; i < 4; i++) {
        const x = i * 96;
        c.fillStyle = pick(['#f4f1ea', '#e8475a', '#2e5c9a', '#f2c94c', '#1e1e24', '#9ad1c8']);
        c.fillRect(x + 2, 0, 92, h);
        const g = c.createRadialGradient(x + 48, 78, 6, x + 48, 78, 44);
        g.addColorStop(0, pick(['#ffd8b0', '#f6a6a0', '#a8d0f0', '#c8e6a0']));
        g.addColorStop(1, pick(['#8a5a4a', '#4a6a8a', '#6a8a4a', '#9a4a6a']));
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(x + 48, 84, 34, 40, 0, 0, 2 * PI);
        c.fill();
        c.fillStyle = pick(['#d62828', '#ffffff', '#1e1e24', '#f2c94c']);
        c.fillRect(x + 8, 6, 80, 20);
        for (let k = 0; k < 6; k++) {
          c.fillStyle = '#00000055';
          c.fillRect(x + 12 + k * 12, 11, 9, 10);
        }
        for (let k = 0; k < 3; k++) {
          c.fillStyle = '#ffffffcc';
          c.fillRect(x + 8, 34 + k * 8, 26 + rnd() * 20, 4);
        }
        c.fillStyle = '#e03030';
        c.beginPath();
        c.arc(x + 78, 112, 9, 0, 2 * PI);
        c.fill();
        c.fillStyle = '#00000022';
        c.fillRect(x + 92, 0, 4, h);
      }
    });
    // A plastic crate side: a white lattice with open holes, tinted per crate.
    cell('crate', (w, h) => {
      c.fillStyle = '#efefec';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 3; j++) {
          c.clearRect(8 + i * 23.4, 32 + j * 31, 17, 25);
          c.fillStyle = '#00000024';
          c.fillRect(8 + i * 23.4, 32 + j * 31 + 25, 17, 3);
        }
      c.clearRect(44, 9, 40, 12);
      c.fillStyle = '#0000001c';
      c.fillRect(0, 0, w, 4);
      c.fillRect(0, h - 5, w, 5);
    });
    cell('wheel', (w, h) => {
      c.translate(64, 64);
      c.strokeStyle = '#1a1a1c';
      c.lineWidth = 9;
      c.beginPath();
      c.arc(0, 0, 58, 0, 2 * PI);
      c.stroke();
      c.strokeStyle = '#b8bcc0';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, 52, 0, 2 * PI);
      c.stroke();
      c.strokeStyle = '#c8ccd0';
      c.lineWidth = 1.6;
      for (let k = 0; k < 18; k++) {
        const a = (k * PI) / 9;
        c.beginPath();
        c.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
        c.lineTo(Math.cos(a + 0.3) * 52, Math.sin(a + 0.3) * 52);
        c.stroke();
      }
      ellipse(0, 0, 8, 8, 0, '#9aa0a6');
    });
    cell('mat', (w, h) => {
      c.fillStyle = '#3a2c22';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#6b5236';
      c.fillRect(8, 8, w - 16, h - 16);
      speckle(w, h, 2600, ['#8a6a46aa', '#4a3626aa', '#a0805a88']);
      c.fillStyle = '#3a2c2288';
      for (let y = 14; y < h - 10; y += 8) c.fillRect(10, y, w - 20, 1);
    });
    // Eight cut-flower bunches: stems below, heads above, clear around.
    const blooms = [
      ['#c8102e', '#e0283c', '#a50d22'],
      ['#f07aa0', '#f9a8c4', '#e0508a'],
      ['#ffd43a', '#ffc21a', '#fff07a'],
      ['#ff7a1a', '#ff9a3c', '#f26419'],
      ['#ffffff', '#f4f1e8', '#ece6f4'],
      ['#7b4bb0', '#9a6fd0', '#5e3a8c'],
      ['#ffcc1a', '#ffd84a', '#f2b600'],
      ['#c8102e', '#ffd43a', '#ffffff', '#9a6fd0', '#f07aa0'],
    ];
    cell('flowers', (w, h) => {
      blooms.forEach((colors, b) =>
        sub(b, 8, w, h, () => {
          const x0 = b * 64 + 32;
          c.strokeStyle = '#3f6b2a';
          c.lineWidth = 2;
          for (let k = 0; k < 9; k++) {
            c.beginPath();
            c.moveTo(x0 + (rnd() - 0.5) * 8, 128);
            c.lineTo(x0 + (rnd() - 0.5) * 44, 30 + rnd() * 40);
            c.stroke();
          }
          for (let k = 0; k < 7; k++)
            ellipse(x0 + (rnd() - 0.5) * 36, 70 + rnd() * 40, 3, 9, rnd() * 2 - 1, '#4f8a3a');
          const big = b === 6 ? 9 : 6;
          for (let k = 0; k < (b === 6 ? 6 : 14); k++) {
            const x = x0 + (rnd() - 0.5) * 46,
              y = 14 + rnd() * 46,
              r = big + rnd() * 3;
            ellipse(x, y, r, r * 0.9, 0, pick(colors));
            ellipse(x - r * 0.25, y - r * 0.25, r * 0.45, r * 0.4, 0, '#ffffff40');
            ellipse(
              x,
              y,
              r * (b === 6 ? 0.45 : 0.25),
              r * (b === 6 ? 0.45 : 0.25),
              0,
              b === 6 ? '#5a3a1a' : '#00000033',
            );
          }
          if (b === 4)
            for (let k = 0; k < 40; k++)
              ellipse(x0 + (rnd() - 0.5) * 50, 10 + rnd() * 60, 1.6, 1.6, 0, '#ffffff');
        }),
      );
    });
    // Foliage: 0 broad leaves, 1 small-leaf shrub, 2 olive, 3 bonsai pine.
    cell('leaves', (w, h) => {
      sub(0, 4, w, h, () => {
        c.translate(64, 0);
        for (let k = 0; k < 13; k++) {
          const a = -1.2 + rnd() * 2.4,
            len = 34 + rnd() * 26,
            x = Math.sin(a) * len,
            y = 124 - Math.cos(a) * len * 1.6;
          c.strokeStyle = '#3a5a2a';
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(0, 128);
          c.lineTo(x * 0.8, y + 10);
          c.stroke();
          ellipse(x, y, 11, 22, a, pick(['#2f6b2a', '#3f7f32', '#4f8f3a', '#26592a']));
          c.strokeStyle = '#a8d08a66';
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(x - Math.sin(a) * 18, y + Math.cos(a) * 18);
          c.lineTo(x + Math.sin(a) * 18, y - Math.cos(a) * 18);
          c.stroke();
        }
      });
      sub(1, 4, w, h, () => {
        c.translate(192, 0);
        c.fillStyle = '#4a3a2a';
        c.fillRect(-3, 96, 6, 32);
        for (let k = 0; k < 420; k++) {
          const a = rnd() * 2 * PI,
            d = Math.sqrt(rnd());
          ellipse(
            Math.cos(a) * d * 56,
            64 + Math.sin(a) * d * 44,
            4,
            3,
            rnd() * 3,
            pick(['#3f7f32', '#5a9a3a', '#2f6b2a', '#78b04a']),
          );
        }
      });
      sub(2, 4, w, h, () => {
        c.translate(320, 0);
        c.strokeStyle = '#5a4a3a';
        for (let k = 0; k < 7; k++) {
          c.lineWidth = 2.5;
          c.beginPath();
          c.moveTo(0, 128);
          c.quadraticCurveTo((rnd() - 0.5) * 30, 80, (rnd() - 0.5) * 100, 14 + rnd() * 50);
          c.stroke();
        }
        for (let k = 0; k < 520; k++) {
          const a = rnd() * 2 * PI,
            d = Math.sqrt(rnd());
          ellipse(
            Math.cos(a) * d * 58,
            46 + Math.sin(a) * d * 40,
            1.7,
            6,
            rnd() * 3,
            pick(['#8fa58a', '#a8b89c', '#6f8a6a', '#7f9a72']),
          );
        }
      });
      sub(3, 4, w, h, () => {
        c.translate(448, 0);
        c.strokeStyle = '#5a4030';
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(0, 128);
        c.bezierCurveTo(-20, 96, 26, 76, -4, 40);
        c.stroke();
        for (const [x, y, rx, ry] of [
          [-30, 50, 34, 13],
          [24, 74, 30, 12],
          [-6, 22, 30, 12],
          [-34, 92, 22, 9],
        ]) {
          ellipse(x, y, rx, ry, 0, '#2c4a2a');
          for (let k = 0; k < 90; k++)
            ellipse(
              x + (rnd() - 0.5) * rx * 1.8,
              y + (rnd() - 0.8) * ry,
              0.8,
              3,
              rnd() - 0.5,
              pick(['#4a7040', '#5a8048', '#3a5a34']),
            );
        }
      });
    });
    // A café chalkboard menu in a wooden frame.
    cell('chalk', (w, h) => {
      c.fillStyle = '#6b4a30';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1f2a26';
      c.fillRect(10, 10, w - 20, h - 20);
      speckle(w, h, 900, ['#ffffff12', '#ffffff1c']);
      text('Coffee', 96, 36, 30, '#f2efe6', 700, 'Georgia, serif');
      c.strokeStyle = '#f2efe6';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(70, 72);
      c.lineTo(74, 104);
      c.lineTo(112, 104);
      c.lineTo(116, 72);
      c.closePath();
      c.stroke();
      c.beginPath();
      c.arc(120, 86, 8, -1.2, 1.2);
      c.stroke();
      for (const x of [84, 96, 108]) {
        c.beginPath();
        c.moveTo(x, 66);
        c.quadraticCurveTo(x - 6, 58, x, 50);
        c.stroke();
      }
      text('本日のおすすめ', 96, 128, 17, '#f6c35a');
      [
        ['ブレンド', '450'],
        ['カフェラテ', '500'],
        ['ケーキセット', '800'],
      ].forEach(([a, b], i) => {
        text(a, 74, 160 + i * 26, 15, '#f2efe6', 500);
        text(b, 156, 160 + i * 26, 15, '#9ad1f0', 500);
      });
      text('OPEN', 96, 236, 13, '#f08a8a', 700, 'sans-serif');
    });
    // A bakery board with chalk loaves.
    cell('bread', (w, h) => {
      c.fillStyle = '#5a3c26';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#22201c';
      c.fillRect(10, 10, w - 20, h - 20);
      speckle(w, h, 900, ['#ffffff12', '#ffffff1c']);
      text('焼きたて', 96, 36, 24, '#f6c35a');
      ellipse(96, 96, 54, 26, 0, '#c98a4a');
      ellipse(96, 90, 48, 18, 0, '#e0a862');
      c.strokeStyle = '#8a5a2a';
      c.lineWidth = 3;
      for (const x of [70, 92, 114]) {
        c.beginPath();
        c.moveTo(x - 8, 100);
        c.lineTo(x + 8, 82);
        c.stroke();
      }
      c.fillStyle = '#e8b070';
      c.beginPath();
      c.arc(96, 166, 30, PI, 2 * PI);
      c.arc(96, 166, 14, 2 * PI, PI, true);
      c.fill();
      c.strokeStyle = '#9a6a3a';
      for (const a of [-0.9, -0.5, -0.1, 0.3, 0.7]) {
        c.beginPath();
        c.moveTo(96 + Math.sin(a) * 14, 166 - Math.cos(a) * 14);
        c.lineTo(96 + Math.sin(a) * 30, 166 - Math.cos(a) * 30);
        c.stroke();
      }
      text('パン', 96, 198, 22, '#f2efe6');
      text('7:00 – 19:00', 96, 228, 14, '#9ad1f0', 500, 'sans-serif');
    });
    // Menus: 0 a noodle shop's paper menu, 1 an izakaya's wooden board.
    cell('menu', () => {
      c.fillStyle = '#fbf6ea';
      c.fillRect(0, 0, 128, 256);
      c.fillStyle = '#b8231c';
      c.fillRect(0, 0, 128, 40);
      text('お品書き', 64, 21, 20, '#fff6e4', 900);
      ['醤油', '味噌', '塩', '餃子'].forEach((s, i) => {
        column(s, 106 - i * 28, 62, 19, '#1e1a18', 900);
        text(['800', '850', '780', '400'][i], 106 - i * 28, 236, 12, '#b8231c', 700, 'sans-serif');
      });
      c.fillStyle = '#3b2a1e';
      c.fillRect(128, 0, 128, 256);
      c.strokeStyle = '#d8c09a';
      c.lineWidth = 3;
      c.strokeRect(134, 6, 116, 244);
      ['生ビール', '焼き鳥', 'おでん', '日本酒'].forEach((s, i) =>
        column(s, 232 - i * 28, 26, 19, '#fff4e0', 900),
      );
      ellipse(150, 230, 10, 10, 0, '#c0322a');
    });
    // Straw wrapping of a sake barrel with a generic emblem, twice around.
    cell('taru', (w, h) => {
      c.fillStyle = '#d9c08a';
      c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 3) {
        c.fillStyle = rnd() < 0.5 ? '#bfa06a66' : '#efdcae66';
        c.fillRect(x, 0, 2, h);
      }
      c.fillStyle = '#3a2a1a';
      for (const y of [6, h - 14]) c.fillRect(0, y, w, 8);
      for (const x0 of [64, 192]) {
        c.fillStyle = '#fbf3e0';
        c.fillRect(x0 - 34, 24, 68, 80);
        ellipse(x0, 64, 28, 28, 0, '#c0322a');
        text('酒', x0, 66, 40, '#1e1a18', 900);
      }
    });
    cell('andon', () => {
      for (const [x0, label] of [
        [0, '酒肴'],
        [64, 'おでん'],
      ]) {
        c.fillStyle = '#f7ecd2';
        c.fillRect(x0, 0, 64, 256);
        c.fillStyle = '#5a3a22';
        for (const x of [x0, x0 + 58]) c.fillRect(x, 0, 6, 256);
        for (const y of [0, 250]) c.fillRect(x0, y, 64, 6);
        column(label, x0 + 32, label.length === 2 ? 70 : 50, label.length === 2 ? 46 : 42, '#1e1a18', 900);
      }
    });
    // A row of tea tins and a row of boxed tea, clear above and between.
    cell('tins', () => {
      for (let i = 0; i < 6; i++) {
        const x = 6 + i * 42,
          col = ['#2f5a3a', '#1e1e1e', '#9a2a22', '#b89a4a', '#24365a', '#e8dcc0'][(i * 5 + 2) % 6];
        c.fillStyle = col;
        c.fillRect(x, 12, 34, 52);
        c.fillStyle = '#c8c8c0';
        c.fillRect(x, 10, 34, 7);
        c.fillStyle = col === '#e8dcc0' ? '#2f5a3a' : '#f4ecd8';
        c.fillRect(x + 6, 24, 22, 30);
        text(['茶', '煎', '玉', '抹'][i % 4], x + 17, 39, 18, col === '#e8dcc0' ? '#f4ecd8' : '#1e1a18', 900);
        c.fillStyle = '#ffffff30';
        c.fillRect(x + 3, 17, 3, 47);
      }
    });
    cell('teabox', () => {
      for (let i = 0; i < 5; i++) {
        const x = 4 + i * 51,
          col = ['#4a7a4a', '#c8a050', '#8a3a3a', '#3a4a7a', '#e0d0a8'][i];
        c.fillStyle = col;
        c.fillRect(x, 10, 46, 54);
        for (let k = 0; k < 14; k++) ellipse(x + rnd() * 46, 10 + rnd() * 54, 2.5, 2.5, 0, '#ffffff38');
        c.fillStyle = '#fbf6ea';
        c.fillRect(x + 14, 16, 18, 40);
        column('茶', x + 23, 30, 16, '#1e1a18', 900);
      }
    });
    // Recycling labels: cans, bottles, plastic bottles, other rubbish.
    cell('bins', () => {
      ['かん', 'びん', 'ペット', 'ごみ'].forEach((s, i) => {
        c.fillStyle = '#fbfbf6';
        c.fillRect(i * 64 + 2, 2, 60, 60);
        c.fillStyle = ['#2f62a8', '#3a8a4a', '#d8862a', '#6a6a6a'][i];
        c.fillRect(i * 64 + 2, 2, 60, 16);
        text(s, i * 64 + 32, 40, s.length > 2 ? 16 : 22, '#1e1a18', 900);
      });
    });
    // Price and notice cards: 100 yen a book, new tea, tasting, open.
    cell('price', () => {
      ['100円', '新茶', '試飲', '営業中'].forEach((s, i) => {
        c.fillStyle = '#fffdf6';
        c.fillRect(i * 64 + 2, 2, 60, 60);
        c.strokeStyle = '#c0322a';
        c.lineWidth = 3;
        c.strokeRect(i * 64 + 5, 5, 54, 54);
        text(s, i * 64 + 32, 33, s.length > 2 ? 15 : 22, i === 0 ? '#c0322a' : '#1e1a18', 900);
      });
    });
  });
}
