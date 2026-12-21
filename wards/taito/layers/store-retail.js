// The furniture and goods of the retail walk-in shops (storeRoom in
// shop-kinds.js): tea shops, convenience stores, bookshops, florists and
// bakeries. store-rooms.js draws the empty room; this layer fills it.
//
// retailPlan lays a room out as boxes in the bay frame (x along the front with
// the bay centred on 0, +z out to the street): fixtures stand against the
// walls and the window, islands in the middle, with a main aisle straight in
// from the door, aisles along the wall fixtures and in front of the counter.
// Solid boxes become obstacles in the city layer (storeBlocks); retailRoom
// draws the same plan in the detail layer. Each fixture carries a frame
// f = [x, z, yaw] in which it is drawn: local x runs along it from 0 to len,
// local z from its back (0) out to its face (dep), y up.
//
// Every surface comes from one painted sheet, 'retailAtlas'; fridge doors,
// lit cases and screens use the same sheet as 'retailLit', which glows. Rows
// of goods are strips of the sheet, 2 m of shelf each, one quad per shelf.

// Cells of the 1024 × 2048 sheet in units of 64 px: [column, row, w, h].
// Rows of goods (the first twelve rows of cells) are strips of 2 m of shelf,
// or 1 m for the half-width ones, by 0.25 m.
const retailCells = {
  snacks: [0, 0, 16, 2],
  bottles: [0, 2, 16, 2],
  noodles: [0, 4, 16, 2],
  sundries: [0, 6, 16, 2],
  chilled: [0, 8, 16, 2],
  mags: [0, 10, 16, 2],
  spines: [0, 12, 16, 2],
  oldSpines: [0, 14, 16, 2],
  tins: [0, 16, 16, 2],
  teaBoxes: [0, 18, 8, 2],
  bagged: [8, 18, 8, 2],
  breads: [0, 20, 16, 2],
  cakes: [0, 22, 8, 2],
  hot: [8, 22, 8, 2],
  flowers: [0, 24, 16, 3],
  cooler: [0, 27, 4, 5],
  staff: [4, 27, 2, 4],
  leaves: [6, 27, 2, 3],
  tops: [8, 27, 2, 2],
  loaves: [10, 27, 2, 2],
  bento: [12, 27, 2, 2],
  jar: [14, 27, 2, 2],
  plain: [8, 29, 1, 1],
  wood: [9, 29, 1, 1],
  felt: [10, 29, 1, 1],
  paper: [11, 29, 1, 1],
  register: [12, 29, 1, 1],
  coffee: [13, 29, 1, 2],
  board: [14, 29, 2, 2],
  pop: [6, 30, 2, 2],
  labels: [8, 30, 4, 2],
  mat: [12, 30, 1, 1],
  rails: [14, 31, 2, 1],
  stack: [4, 31, 2, 1],
};
// Metres of shelf one strip stands for, where not 2.
const retailStrips = { teaBoxes: 1, bagged: 1, cakes: 1, hot: 1 };
// Shelf labels (labels cell) and hanging cards (pop cell), in sheet order.
const retailLabelWords = ['文庫', '新書', '漫画', '文芸', '古書', '美術', '歴史', '全集'];
const retailPopWords = ['おすすめ', '焼きたて', '新茶', '季節の花'];
// Fixture colours per kind, picked per room: body, shelf boards, shelf edge,
// counter, counter top, accent.
const retailLooks = {
  mart: [
    [0xf2f2ee, 0xe9e9e4, 0xfafaf6, 0xdedcd6, 0xf4f3ef, 0x8a6f52],
    [0xe9ebec, 0xdfe2e4, 0xf7f7f5, 0x6f747a, 0xe8e8e4, 0x5f7f86],
    [0xf4f1ea, 0xe8e2d6, 0xfbf8f2, 0xa8865e, 0xf2eee6, 0x9a4a3a],
  ],
  books: [
    [0x8a6440, 0x9a7048, 0x7a5636, 0x6e4c30, 0x8a6440, 0x3f5a46],
    [0x5e4430, 0x6e5038, 0x553c28, 0x4e3a2a, 0x6a4c34, 0x6a2a24],
    [0xc9a77c, 0xd2b38a, 0xb8956a, 0xa67e56, 0xc9a77c, 0x2f4a62],
    [0x8d9296, 0xa3a8ac, 0x787d82, 0x5c6066, 0xd8d6d0, 0x2a5a8a],
  ],
  tea: [
    [0x6b4a30, 0x7a5638, 0x5a3c26, 0x8a6440, 0xc9a77c, 0x2f5a3a],
    [0x4a3424, 0x5a4030, 0x3e2c1e, 0x6e4c30, 0xd8b88a, 0x7a2a22],
    [0xb89670, 0xc4a47c, 0xa8865e, 0x8a6a48, 0xe0c8a0, 0x3a5a3a],
  ],
  florist: [
    [0xf2f2ee, 0xe4e4e0, 0x9aa0a6, 0xb08a62, 0xd8c0a0, 0x4f7a3a],
    [0x3a3a3c, 0x4a4a4c, 0x7a7e82, 0x6e5038, 0xb89a76, 0x8a5a7a],
    [0xd8c8b0, 0xc8b496, 0x9aa0a6, 0x8a6a48, 0xe8dcc8, 0x5a7a5a],
  ],
  bakery: [
    [0xd8b48a, 0xe4c49c, 0xb8946a, 0xc49a6c, 0xf2e6d2, 0x7a3a2a],
    [0xe8d0b0, 0xf0dcc0, 0xc8a47a, 0x9a7048, 0xf4ecdc, 0x3a5a4a],
    [0xc8a070, 0xd8b488, 0xa88050, 0xe8e0d4, 0x7a5a40, 0x9a6a2a],
  ],
};

// [u0, v0, u1, v1] of cell name, or of part i of it split into n columns and
// m rows (read left to right, top to bottom), inset so mipmaps do not bleed.
function retailUV(name, i = 0, n = 1, m = 1) {
  const [x, y, w, h] = retailCells[name],
    cw = (w * 64) / n,
    ch = (h * 64) / m,
    px = x * 64 + (i % n) * cw,
    py = y * 64 + (Math.floor(i / n) % m) * ch,
    g = 2;
  return [(px + g) / 1024, 1 - (py + ch - g) / 2048, (px + cw - g) / 1024, 1 - (py + g) / 2048];
}
// A quad showing the part s0..s1 across and t0..t1 up of a cell (or of the
// cell part uv), corners a, b, c, d from bottom left anticlockwise.
function retailQuad(a, b, c, d, uv, tint = white, key = 'retailAtlas', s0 = 0, s1 = 1, t0 = 0, t1 = 1) {
  const [u0, v0, u1, v1] = typeof uv === 'string' ? retailUV(uv) : uv,
    du = u1 - u0,
    dv = v1 - v0;
  quad(a, b, c, d, tint, key, du * (s1 - s0), dv * (t1 - t0), u0 + du * s0, v0 + dv * t0);
}
// Upright, facing +z at z.
function retailFace(x0, x1, y0, y1, z, uv, tint, key, s0, s1, t0, t1) {
  retailQuad(pos(x0, y0, z), pos(x1, y0, z), pos(x1, y1, z), pos(x0, y1, z), uv, tint, key, s0, s1, t0, t1);
}
// Level, facing up at y; the bottom of the picture is at the front (z1).
function retailTop(x0, x1, z0, z1, y, uv, tint, key, s0, s1, t0, t1) {
  retailQuad(pos(x0, y, z1), pos(x1, y, z1), pos(x1, y, z0), pos(x0, y, z0), uv, tint, key, s0, s1, t0, t1);
}
// A box without a bottom; skip lists the faces to leave out: f(ront, +z),
// b(ack), l(eft, -x), r(ight), t(op).
function retailBox(x0, x1, y0, y1, z0, z1, tint, uv = 'plain', skip = '', key) {
  const p = (x, y, z) => pos(x, y, z);
  if (!skip.includes('f')) retailQuad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), uv, tint, key);
  if (!skip.includes('b')) retailQuad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), uv, tint, key);
  if (!skip.includes('l')) retailQuad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), uv, tint, key);
  if (!skip.includes('r')) retailQuad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), uv, tint, key);
  if (!skip.includes('t')) retailQuad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), uv, tint, key);
}
// A solid of revolution about (x, z): profile is [radius, height] pairs from
// the bottom up, wrapped once by a cell; the top is closed unless lid is null.
function retailTurned(x, z, y, profile, sides, uv, tint, key, lid = tint) {
  const ring = (j, [rad, h]) => pos(x + Math.sin((j * 2 * PI) / sides) * rad, y + h, z + Math.cos((j * 2 * PI) / sides) * rad),
    top = profile[profile.length - 1];
  for (let k = 1; k < profile.length; k++)
    for (let j = 0; j < sides; j++)
      retailQuad(ring(j, profile[k - 1]), ring(j + 1, profile[k - 1]), ring(j + 1, profile[k]), ring(j, profile[k]), uv, tint, key,
        j / sides, (j + 1) / sides, (k - 1) / (profile.length - 1), k / (profile.length - 1));
  if (top[0] > 0.004 && lid !== null)
    for (let j = 0; j < sides; j++)
      retailQuad(ring(j, top), ring(j + 1, top), pos(x, y + top[1], z), pos(x, y + top[1], z), 'plain', lid, key);
}
// A row of goods from x0 to x1 standing on y, h tall, faces at z, cut from a
// strip of the sheet (2 m of shelf) from fraction s on. With deep > 0 a level
// top at 70 % of h reaches back deep metres, so the row reads as solid.
function retailGoods(x0, x1, y, h, z, strip, s, key = 'retailAtlas', deep = 0) {
  const m = retailStrips[strip] || 2;
  let x = x0;
  s = s % 1;
  while (x < x1 - 0.02) {
    const span = Math.min(x1 - x, (1 - s) * m),
      s1 = s + span / m;
    retailFace(x, x + span, y, y + h, z, strip, white, key, s, s1, 0, 1);
    if (deep > 0) retailTop(x, x + span, z - deep, z, y + h * 0.7, strip, 0xd6d6d6, key, s, s1, 0.05, 0.4);
    x += span;
    s = s1 > 0.995 ? 0 : s1;
  }
}

// The layout. Each item is a box { x, z, w, d } in the bay frame; fixtures
// add t (what to draw), f, len, dep, h and their own settings.
function retailPlan(room) {
  const r = random(room.bay * 7919 + 4421),
    { w, d, kind } = room,
    L = -w / 2,
    R = w / 2,
    B = -d,
    door = room.door[1],
    hi = Math.min(2.2, room.h - 0.3),
    plan = [];
  const add = (it, x0, x1, z0, z1, solid = true) =>
    plan.push({ ...it, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, solid });
  // A fixture against a wall: side back (a, b along x), right (a back to b
  // front along z), left (a front to b back), front (the window line, a to b
  // along x, facing in).
  const wallUnit = (t, side, a, b, dep, h, extra = {}) => {
    const it = { t, dep, h, ...extra };
    if (side === 'back') add({ ...it, f: [a, B, 0], len: b - a }, a, b, B, B + dep);
    else if (side === 'right') add({ ...it, f: [R, a, PI / 2], len: b - a }, R - dep, R, a, b);
    else if (side === 'left') add({ ...it, f: [L, a, -PI / 2], len: a - b }, L, L + dep, b, a);
    else add({ ...it, f: [b, -0.15, PI], len: b - a }, a, b, -0.15 - dep, -0.15);
  };
  // An island running front to back, x0 to x1 across and z0 to z1 along.
  const island = (t, x0, x1, z0, z1, h, extra = {}) =>
    add({ t, h, len: z1 - z0, dep: (x1 - x0) / 2, f: [(x0 + x1) / 2, z0, 0], ...extra }, x0, x1, z0, z1);
  // A free-standing piece drawn about its centre.
  const piece = (t, x0, x1, z0, z1, h, extra = {}, solid = h > 0.4) =>
    add({ t, h, ...extra }, x0, x1, z0, z1, solid);
  // Islands fill x0..x1 by z0..z1 in rows front to back, depth `deep` each,
  // with aisles of at least 0.95 m between them; long runs split in two.
  const islands = (x0, x1, z0, z1, deep, maxLen, make) => {
    const width = x1 - x0,
      n = Math.floor((width + 0.95) / (deep + 0.95));
    if (n < 1 || z1 - z0 < 0.8) return;
    const gap = n > 1 ? (width - n * deep) / (n - 1) : 0,
      runs = z1 - z0 > maxLen ? 2 : 1,
      len = runs > 1 ? (z1 - z0 - 1.0) / 2 : z1 - z0;
    for (let i = 0; i < n; i++) {
      const a = n > 1 ? x0 + i * (deep + gap) : (x0 + x1 - deep) / 2;
      for (let j = 0; j < runs; j++) make(a, a + deep, z1 - (j + 1) * len - j * 1.0, z1 - j * (len + 1.0), i, j);
    }
  };
  const staffDoor = (x0) => piece('staff', x0, x0 + 0.86, B, B + 0.06, 2.02, { look: Math.floor(r() * 3) }, false);
  // A card hung from the ceiling, clear of the wall fixtures.
  const card = (pop, z) => {
    const x = L + 0.6 + r() * Math.max(0, w - 1.8);
    piece('pop', x - 0.22, x + 0.22, z - 0.02, z + 0.02, 0, { pop }, false);
  };
  // A mat inside the door, flat on the floor.
  piece('mat', room.door[0] + 0.1, door - 0.05, -1.05, -0.25, 0.01, {}, false);

  if (kind === 'mart') {
    const wide = w >= 4.6,
      staff = wide ? 0.8 : 0.55,
      cx1 = R - staff,
      cx0 = cx1 - 0.62,
      lc = clamp(Math.min(d * 0.32, d - 1.9), 1.0, 2.6),
      cz0 = -0.3 - lc,
      back = 0.64,
      sides = 0.3;
    // Register counter along the right, customers on its left.
    add({ t: 'register', f: [cx1, cz0, PI / 2], len: lc, dep: 0.62, h: 1.02, wide }, cx0, cx1, cz0, -0.3);
    if (wide) wallUnit('shelf', 'right', cz0, -0.25, 0.34, Math.min(1.9, hi), { goods: ['sundries', 'snacks', 'noodles', 'sundries', 'snacks'], levels: 5, behind: true });
    // Drinks behind glass doors across the back, the staff door at its left.
    staffDoor(L + 0.12);
    // A chilled open case down the right wall behind the counter, into the
    // back corner; the fridges stop beside it.
    const chillFront = cz0 - (wide ? 0.85 : 0.1),
      chill = chillFront - B > 1.6;
    if (chill) wallUnit('chill', 'right', B, chillFront, 0.74, Math.min(2.0, room.h - 0.4));
    wallUnit('coolers', 'back', L + 1.06, chill ? R - 0.74 : R, back, Math.min(2.15, room.h - 0.3));
    // Shelves of sundries on the left wall, behind the entry.
    if (-1.5 - (B + 1.0) > 0.8)
      wallUnit('shelf', 'left', -1.5, B + 1.0, sides, Math.min(1.7, hi), { goods: ['sundries', 'noodles', 'snacks', 'sundries', 'bottles'], levels: 5 });
    // Magazines along the window between the entry and the queue.
    const rackEnd = cx0 - 0.95;
    if (rackEnd - (door + 0.3) > 0.9) wallUnit('mags', 'front', door + 0.3, rackEnd, 0.42, 1.15);
    // Gondolas between the main aisle and the queue or the chilled case.
    const x0 = Math.max(L + sides + 1.0, door + 0.25),
      x1 = Math.min(cx0 - 0.95, R - 0.74 - 0.95),
      z1 = rackEnd - (door + 0.3) > 0.9 ? -0.57 - 0.95 : -1.5;
    islands(x0, x1, B + back + 0.95, z1, 0.9, 4.2, (a, b, z0, z2, i, j) =>
      island('gondola', a, b, z0, z2, 1.35 + Math.floor(r() * 3) * 0.1, { goods: retailShuffle(['snacks', 'noodles', 'bottles', 'sundries', 'snacks'], r), cap: j === 0 }));
    // Cards hung over the aisles.
    for (let k = 0; k < 2; k++) card(0, -1.8 - r() * (d - 2.6));
    return retailCheck(plan, room);
  }

  // The other trades keep their counter at the back. A deep room puts the
  // shopkeeper behind it, between the counter and a back wall fixture; a
  // shallow one has a desk in the back right corner.
  const deep = d >= 4.6,
    sides = kind === 'books' ? 0.3 : 0.28,
    right = { tea: 0.36, books: 0.32, florist: 0.7, bakery: 0.46 }[kind],
    rightUnit = { tea: 'teaShelf', books: 'bookcase', florist: 'cabinet', bakery: 'breadShelf' }[kind],
    leftUnit = { tea: 'teaShelf', books: 'bookcase', florist: 'plantShelf', bakery: 'bakeShelf' }[kind],
    backUnit = { tea: 'jars', books: 'bookcase', florist: 'paperRack', bakery: 'bakeRack' }[kind],
    backDep = { tea: 0.5, books: 0.3, florist: 0.36, bakery: 0.42 }[kind],
    counterDep = { tea: 0.6, books: 0.58, florist: 0.7, bakery: 0.62 }[kind];
  let backLine, counterX0;
  if (deep) {
    const cz0 = B + backDep + 0.78,
      cz1 = cz0 + counterDep,
      lc = clamp(w * 0.45, 1.3, 2.4);
    counterX0 = Math.max(L + sides + 1.0, R - right - lc);
    add({ t: 'counter', f: [counterX0, cz0, 0], len: R - right - counterX0, dep: counterDep, h: 0.92 }, counterX0, R - right, cz0, cz1);
    // The back wall: the staff door behind the counter, fixtures beside it.
    const sd = counterX0 + 0.08;
    staffDoor(sd);
    if (sd - (L + sides + 0.05) > 0.7) wallUnit(backUnit, 'back', L + sides + 0.05, sd - 0.06, backDep, hi, { goods: 'back' });
    if (R - right - (sd + 0.92) > 0.6) wallUnit(backUnit, 'back', sd + 0.92, R - right, backDep, hi, { goods: 'back', behind: true });
    backLine = cz1 + 0.95;
  } else {
    const lc = clamp(w * 0.38, 1.0, 1.6);
    counterX0 = R - right - lc;
    if (counterX0 < L + sides + 1.0) counterX0 = L + sides + 1.0;
    add({ t: 'counter', f: [counterX0, B, 0], len: R - right - counterX0, dep: 0.55, h: 0.9, desk: true }, counterX0, R - right, B, B + 0.55);
    // The staff door at the left of the back wall when there is room, and
    // the back fixture between it and the desk.
    const staff = counterX0 - (L + 0.12) > 1.05,
      from = staff ? L + 1.06 : L + sides + 0.05;
    if (staff) staffDoor(L + 0.12);
    if (counterX0 - 0.05 - from > 0.7) wallUnit(backUnit, 'back', from, counterX0 - 0.05, Math.min(backDep, 0.45), hi, { goods: 'back' });
    backLine = B + 0.55 + 0.95;
  }
  // The right wall from the window to the back.
  wallUnit(rightUnit, 'right', B, -0.25, right, kind === 'bakery' ? Math.min(1.75, hi) : hi, { goods: 'right' });
  // The left wall behind the entry, to the back aisle.
  const leftEnd = deep ? backLine - 0.95 : B + 1.0,
    leftStart = kind === 'bakery' ? -2.05 : -1.5;
  if (leftStart - leftEnd > 0.8) wallUnit(leftUnit, 'left', leftStart, leftEnd, sides, kind === 'books' ? hi : Math.min(1.8, hi), { goods: 'left' });
  // The window between the entry and the right wall.
  const frontEnd = R - right,
    frontDep = { tea: 0.5, books: 0.45, florist: 0.62, bakery: 0.5 }[kind],
    frontUnit = { tea: r() < 0.5 ? 'bench' : 'giftShelf', books: 'window', florist: 'tiers', bakery: 'window' }[kind];
  let front = -0.15;
  if (frontEnd - (door + 0.3) > 0.8) {
    wallUnit(frontUnit, 'front', door + 0.3, frontEnd, frontDep, kind === 'florist' ? 0.95 : 0.75);
    front = -0.15 - frontDep;
  }
  // Tray and tongs by the door of a bakery.
  if (kind === 'bakery' && -1.5 - leftEnd > 0.6) piece('trays', L, L + 0.3, -1.98, -1.5, 0.95);
  // Islands between the aisles.
  const x0 = Math.max(L + sides + 1.0, door + 0.25),
    x1 = R - right - 1.0,
    z0 = backLine,
    z1 = Math.min(front - 0.95, -1.45);
  const make = {
    books: (a, b, za, zb) =>
      r() < 0.55
        ? island('bookIsland', a + 0.15, b - 0.15, za, zb, Math.min(1.45, hi), {})
        : piece('bookTable', a, b, zb - Math.min(1.5, zb - za), zb, 0.8, { stock: Math.floor(r() * 4) }),
    tea: (a, b, za, zb) => piece('teaTable', a, a + 0.8, zb - Math.min(1.3, zb - za), zb, 0.74),
    florist: (a, b, za, zb) => island('tierIsland', a, a + 0.9, zb - Math.min(1.6, zb - za), zb, 1.0),
    bakery: (a, b, za, zb) => piece('breadTable', a, a + 0.8, zb - Math.min(1.5, zb - za), zb, 0.86),
  }[kind];
  islands(x0, x1, z0, z1, kind === 'florist' ? 0.9 : 0.8, 3.4, make);
  // Big potted plants in a florist's corners and the odd card.
  if (kind === 'florist') {
    if (x1 - x0 >= 0.5 && x1 - x0 < 0.9 && z1 - z0 > 0.6) piece('plant', x0, x0 + 0.5, z1 - 0.5, z1, 1.3, { leaf: 0 });
    card(3, -1.6);
  } else if (kind !== 'books') card(kind === 'bakery' ? 1 : 2, -1.6 - r() * Math.max(0, d - 2.4));
  // A step stool in the corner past the end of the left bookcase.
  if (kind === 'books' && deep && w >= 4 && r() < 0.6) piece('stool', L + 0.04, L + 0.36, leftEnd - 0.42, leftEnd - 0.1, 0.32, {}, true);
  return retailCheck(plan, room);
}
function retailShuffle(list, r) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
// Drops anything that strayed into the entry or out of the room.
function retailCheck(plan, room) {
  const L = -room.w / 2,
    R = room.w / 2;
  return plan.filter((it) => {
    if (it.t === 'mat' || it.t === 'pop' || it.t === 'staff') return true;
    const x0 = it.x - it.w / 2,
      x1 = it.x + it.w / 2,
      z0 = it.z - it.d / 2,
      z1 = it.z + it.d / 2;
    if (it.w < 0.2 || it.d < 0.2 || x0 < L - 0.01 || x1 > R + 0.01 || z0 < -room.d - 0.01 || z1 > -0.14) return false;
    return !(x0 < room.door[1] + 0.2 && z1 > -1.4);
  });
}

// Drawing.
function retailRoom(room, plan) {
  if(room.kind==='florist') flowerShop(room);
  const r = random(room.bay * 613 + 29),
    looks = retailLooks[room.kind],
    look = looks[Math.floor(r() * looks.length)];
  for (const it of plan) {
    if (it.f) at(it.f[0], it.f[1], it.f[2], () => retailFixture(it, room, look, r));
    else at(it.x, it.z, 0, () => retailPiece(it, room, look, r));
  }
}
// Fixtures in their frame: x from 0 to len, z from 0 (back) to dep (face).
function retailFixture(it, room, look, r) {
  const { len, dep, h } = it,
    [body, board, edge, counter, top, accent] = look,
    kind = room.kind;
  switch (it.t) {
    case 'shelf':
      return retailShelves(len, dep, h, it.levels, it.goods, body, board, edge, r);
    case 'gondola': {
      // Two backs to back along the run, an end cap at the front.
      const cap = it.cap ? 0.3 : 0,
        run = len - cap;
      at(0, run, -PI / 2, () => retailShelves(run, dep, h, 5, it.goods, body, board, edge, r, true));
      at(0, 0, PI / 2, () => retailShelves(run, dep, h, 5, [...it.goods].reverse(), body, board, edge, r, true));
      retailBox(-0.02, 0.02, 0, h + 0.04, 0, run, body);
      if (cap) at(-dep, run, 0, () => retailShelves(2 * dep, cap, h - 0.25, 4, ['snacks', 'bottles', 'snacks', 'noodles'], body, board, edge, r, false, accent));
      return;
    }
    case 'coolers':
      return retailCoolers(len, dep, h, body, r);
    case 'chill':
      return retailChill(len, dep, h, body, edge);
    case 'register':
      return retailRegister(len, dep, h, it.wide, counter, top, accent, r);
    case 'mags':
      return retailMagRack(len, dep, h, body, r);
    case 'bookcase':
      return retailBookcase(len, dep, h, body, board, kind, it.goods, r);
    case 'bookIsland':
      at(0, len, -PI / 2, () => retailBookcase(len, dep, h, body, board, kind, 'island', r));
      at(0, 0, PI / 2, () => retailBookcase(len, dep, h, body, board, kind, 'island', r));
      return;
    case 'teaShelf':
      return retailTeaShelf(len, dep, h, body, board, r);
    case 'jars':
      return retailJars(len, dep, h, body, board, accent, r);
    case 'bench':
      return retailBench(len, dep, body, r);
    case 'giftShelf':
      return retailGiftShelf(len, dep, body, board, r);
    case 'cabinet':
      return retailCabinet(len, dep, h, body, edge, r, room);
    case 'plantShelf':
      return retailPlantShelf(len, dep, h, body, board, r);
    case 'paperRack':
      return retailPaperRack(len, dep, h, body, r);
    case 'tiers':
      return retailTiers(len, dep, h, body, edge, r, room);
    case 'tierIsland':
      at(0, len, -PI / 2, () => retailTiers(len, dep, h, body, edge, r, room));
      at(0, 0, PI / 2, () => retailTiers(len, dep, h, body, edge, r, room));
      return;
    case 'breadShelf':
    case 'bakeShelf':
      return retailBreadShelf(len, dep, h, body, board, it.t === 'bakeShelf', r);
    case 'bakeRack':
      return retailBakeRack(len, dep, h, body, r);
    case 'window':
      return kind === 'books' ? retailBookWindow(len, dep, h, body, board, r) : retailBreadWindow(len, dep, h, body, board, r);
    case 'counter':
      return retailCounter(len, dep, h, kind, it.desk, counter, top, accent, r);
  }
}
// Free pieces about their centre (x across, z out to the street).
function retailPiece(it, room, look, r) {
  const [body, board, edge, counter, top, accent] = look,
    hw = it.w / 2,
    hd = it.d / 2;
  switch (it.t) {
    case 'mat':
      return retailTop(-hw, hw, -hd, hd, 0.017, 'mat', 0x8a8a88);
    case 'staff':
      // A closed door to the back of house, flat on the back wall.
      retailBox(-hw - 0.05, hw + 0.05, 0, it.h + 0.05, -hd, -hd + 0.03, 0x8a8680, 'plain', 'b');
      retailFace(-hw, hw, 0.012, it.h, -hd + 0.035, retailUV('staff'), [0xd8d4cc, 0xc4cbd0, 0xb89a78][it.look]);
      return;
    case 'pop': {
      const y = room.h - 0.55,
        uv = retailUV('pop', it.pop, 2, 2);
      for (const s of [-1, 1]) retailFace(-0.01 * s - 0.004, 0.004 - 0.01 * s, y + 0.3, room.h, 0, 'plain', 0xdddddd);
      at(0, 0, 0.3, () => {
        retailFace(-0.22, 0.22, y - 0.12, y + 0.32, 0.003, uv, white);
        retailFace(0.22, -0.22, y - 0.12, y + 0.32, -0.003, uv, white);
      });
      return;
    }
    case 'trays': {
      // A small stand by the door with trays and tongs.
      retailBox(-hw, hw, 0, 0.82, -hd, hd, body, 'wood');
      for (let k = 0; k < 6; k++) retailBox(-hw + 0.03, hw - 0.03, 0.82 + k * 0.018, 0.835 + k * 0.018, -hd + 0.04, hd - 0.04, 0xc8a070, 'plain', 'b');
      for (let k = 0; k < 3; k++) retailBox(-0.06 + k * 0.05, -0.05 + k * 0.05, 0.95, 0.96, -0.12, 0.12, 0xc8ccd0, 'plain', 'b');
      return;
    }
    case 'stool':
      retailBox(-hw, hw, 0, it.h, -hd, hd, 0x6a7a8a, 'plain');
      retailBox(-hw + 0.02, hw - 0.02, 0.16, 0.18, -hd - 0.01, hd + 0.01, 0x5a6a7a, 'plain', 'b');
      return;
    case 'plant':
      return retailPlant(0, 0, 0.2, it.h, r);
    case 'bookTable':
      return retailBookTable(hw, hd, it.h, body, top, it.stock, r);
    case 'teaTable':
      return retailTeaTable(hw, hd, it.h, body, board, r);
    case 'breadTable':
      return retailBreadTable(hw, hd, it.h, body, board, r);
  }
}

// Wall shelving: a back, end panels, a plinth and levels of goods from a
// list of strips. open leaves the back panel out (gondola halves share one).
function retailShelves(len, dep, h, levels, goods, body, board, edge, r, open = false, accent) {
  if (!open) retailFace(0, len, 0, h, 0.004, 'plain', body);
  retailBox(0, 0.025, 0, h, 0, dep, body, 'plain', 'b');
  retailBox(len - 0.025, len, 0, h, 0, dep, body, 'plain', 'b');
  retailBox(0.025, len - 0.025, 0, 0.1, 0, dep, accent || 0x8c8c88, 'plain', 'b');
  retailTop(0, len, 0, dep, h, 'plain', body);
  const step = (h - 0.12) / levels;
  for (let k = 0; k < levels; k++) {
    const y = 0.1 + k * step;
    if (k) {
      retailTop(0.025, len - 0.025, 0, dep, y, 'plain', board);
      retailFace(0.025, len - 0.025, y - 0.035, y + 0.006, dep + 0.004, 'rails', edge, 'retailAtlas', r() * 0.5, r() * 0.5 + 0.5 * Math.min(1, len / 2));
    }
    const strip = goods[k % goods.length],
      hh = Math.min(0.25, step - 0.035);
    retailGoods(0.035, len - 0.035, y, hh, dep - 0.03, strip, r(), 'retailAtlas', y + hh < 1.45 ? dep - 0.06 : 0);
  }
}
// Glass-door fridges: a lit interior behind each door, mullions and handles.
function retailCoolers(len, dep, h, body, r) {
  const n = Math.max(1, Math.round(len / 0.64)),
    dw = len / n,
    top = h - 0.3,
    first = Math.floor(r() * 2);
  retailBox(0, len, top, h, 0, dep, body, 'plain', 'b');
  retailFace(0.04, len - 0.04, top + 0.07, h - 0.07, dep + 0.003, 'plain', 0xf0f4f6, 'retailLit');
  retailBox(0, len, 0, 0.12, 0, dep, 0x55585c, 'plain', 'bt');
  retailBox(0, 0.04, 0.12, top, 0, dep, body, 'plain', 'b');
  retailBox(len - 0.04, len, 0.12, top, 0, dep, body, 'plain', 'b');
  for (let i = 0; i < n; i++) {
    const x = i * dw;
    retailFace(x + 0.02, x + dw - 0.02, 0.12, top, dep - 0.12, retailUV('cooler', (first + (i % 3 === 2 ? 1 : 0)) % 2, 2), white, 'retailLit');
    if (i) retailBox(x - 0.022, x + 0.022, 0.12, top, dep - 0.1, dep, 0x9aa0a6, 'plain', 'b');
    retailBox(x + dw - 0.085, x + dw - 0.06, 0.7, 1.5, dep, dep + 0.035, 0xc8ccd0, 'plain', 'bt');
  }
  retailBox(0.04, len - 0.04, 0.1, 0.14, dep - 0.1, dep, 0x9aa0a6, 'plain', 'b');
  retailBox(0.04, len - 0.04, top - 0.04, top, dep - 0.1, dep, 0x9aa0a6, 'plain', 'b');
}
// An open chilled case: a lit well of boxed meals, three shelves of rice
// balls and sandwiches, a lit back and canopy.
function retailChill(len, dep, h, body, edge) {
  const base = 0.72,
    canopy = h - 0.22;
  retailBox(0, len, 0, base, 0, dep, body, 'plain', 'b');
  retailBox(0, len, base, base + 0.1, dep - 0.03, dep, 0xdfe6ea, 'plain', 'b');
  for (let x = 0.04; x < len - 0.1; x += 0.6)
    retailTop(x, Math.min(len - 0.04, x + 0.6), 0.12, dep - 0.05, base + 0.004, 'bento', white, 'retailLit', 0, Math.min(1, (len - 0.04 - x) / 0.6));
  retailFace(0, len, base, canopy, 0.01, 'plain', 0xe2ecf0, 'retailLit');
  retailBox(0, len, canopy, h, 0, dep, body, 'plain', 'b');
  retailTop(0.02, len - 0.02, 0.05, dep - 0.02, canopy - 0.002, 'plain', 0xf4f8ff, 'retailLit');
  retailBox(0, 0.04, base, canopy, 0, dep, body, 'plain', 'b');
  retailBox(len - 0.04, len, base, canopy, 0, dep, body, 'plain', 'b');
  for (let k = 0; k < 3; k++) {
    const y = base + 0.3 + k * 0.3,
      sd = 0.5 - k * 0.07;
    retailTop(0.04, len - 0.04, 0.01, sd, y, 'plain', 0xe8eef0, 'retailLit');
    retailFace(0.04, len - 0.04, y - 0.03, y + 0.004, sd, 'rails', edge);
    retailGoods(0.05, len - 0.05, y, 0.25, sd - 0.03, 'chilled', k * 0.31, 'retailLit', sd - 0.06);
  }
}
// The register counter of a convenience store, the customer side at z = dep:
// registers, a hot snack case and a coffee machine.
function retailRegister(len, dep, h, wide, counter, top, accent, r) {
  retailBox(0, len, 0, h - 0.04, 0.03, dep - 0.03, counter, 'plain');
  retailBox(-0.02, len + 0.02, h - 0.04, h, 0, dep + 0.03, top, 'plain');
  retailFace(0.02, len - 0.02, 0.1, 0.16, dep - 0.028, 'plain', accent);
  const tills = len > 2.1 ? 2 : 1;
  for (let k = 0; k < tills; k++) {
    const x = 0.75 + k * 0.85;
    retailBox(x - 0.18, x + 0.18, h, h + 0.12, dep - 0.42, dep - 0.12, 0x3a3c40, 'plain');
    at(x, dep - 0.36, 0, () => {
      retailBox(-0.15, 0.15, h + 0.12, h + 0.34, -0.04, 0.02, 0x2a2c30, 'plain');
      retailFace(-0.13, 0.13, h + 0.14, h + 0.32, -0.042, retailUV('register'), white, 'retailLit');
    });
    retailBox(x - 0.07, x + 0.07, h + 0.05, h + 0.17, dep - 0.08, dep - 0.04, 0x2a2c30, 'plain');
    retailFace(x - 0.06, x + 0.06, h + 0.06, h + 0.16, dep - 0.038, retailUV('register'), white, 'retailLit');
  }
  // The hot snack case at the end by the window.
  const x0 = len - 0.72;
  retailBox(x0, len - 0.06, h, h + 0.5, dep - 0.5, dep - 0.04, 0x8a8e92, 'plain', 'f');
  retailFace(x0 + 0.02, len - 0.08, h + 0.02, h + 0.48, dep - 0.045, retailUV('hot'), white, 'retailLit');
  // A coffee machine at the far end.
  if (wide || r() < 0.5) {
    retailBox(0.08, 0.5, h, h + 0.62, dep - 0.5, dep - 0.08, 0x2c2a28, 'plain');
    retailFace(0.1, 0.48, h + 0.02, h + 0.6, dep - 0.078, retailUV('coffee'), white, 'retailLit');
  }
}
// A low magazine rack along the window, the customer side at z = dep.
function retailMagRack(len, dep, h, body, r) {
  retailBox(0, len, 0, 0.5, 0, dep - 0.12, body, 'plain');
  retailQuad(pos(0, 0.12, dep), pos(len, 0.12, dep), pos(len, 0.5, dep - 0.12), pos(0, 0.5, dep - 0.12), 'plain', 0xd8d8d4);
  retailGoods(0.02, len - 0.02, 0.14, 0.3, dep - 0.02, 'mags', r(), 'retailAtlas');
  retailBox(0, len, 0.5, h, 0, 0.14, body, 'plain');
  retailGoods(0.02, len - 0.02, 0.56, 0.3, 0.2, 'mags', r(), 'retailAtlas');
  retailBox(0, len, 0.5, 0.56, 0.14, 0.26, body, 'plain', 'b');
  retailBox(0, 0.03, 0, h, 0, dep, body, 'plain');
  retailBox(len - 0.03, len, 0, h, 0, dep, body, 'plain');
}
// Bookcases in sections about 0.9 m wide, with labels along the top.
function retailBookcase(len, dep, h, body, board, kind, where, r) {
  const n = Math.max(1, Math.round(len / 0.9)),
    sw = len / n,
    levels = Math.max(4, Math.floor((h - 0.1) / 0.31)),
    step = (h - 0.14) / levels,
    old = r() < 0.5;
  retailFace(0, len, 0, h, 0.004, 'plain', board);
  retailBox(0, len, 0, 0.09, 0, dep, body, 'wood', 'b');
  retailBox(0, len, h - 0.04, h, 0, dep + 0.02, body, 'wood', 'b');
  for (let i = 0; i <= n; i++) retailBox(i * sw - (i ? 0.02 : 0), i * sw + (i < n ? 0.02 : 0), 0.09, h - 0.04, 0, dep, body, 'wood', 'b');
  for (let k = 0; k < levels; k++) {
    const y = 0.09 + k * step;
    if (k) retailBox(0.02, len - 0.02, y - 0.022, y, 0.01, dep, board, 'wood', 'b');
    for (let i = 0; i < n; i++) {
      const x0 = i * sw + 0.022,
        x1 = (i + 1) * sw - 0.022,
        strip = (old ? r() < 0.75 : r() < 0.2) ? 'oldSpines' : 'spines',
        gap = r() < 0.3 ? r() * 0.25 : 0;
      retailGoods(x0 + gap * 0.3, x1 - gap * 0.7, y, Math.min(0.25, step - 0.03), dep - 0.025 - r() * 0.02, strip, r(), 'retailAtlas', y < 1.4 ? dep - 0.06 : 0);
    }
  }
  if (where !== 'island' || r() < 0.5)
    for (let i = 0; i < n; i++)
      retailFace(i * sw + sw / 2 - 0.09, i * sw + sw / 2 + 0.09, h - 0.03, h + 0.07, dep + 0.024, retailUV('labels', Math.floor(r() * 8), 4, 2), white);
}
// A low table of books: stacks face up and a few standing.
function retailBookTable(...args) {
  return cityPart('Table', () => drawRetailBookTable(...args));
}
function drawRetailBookTable(hw, hd, h, body, top, stock, r) {
  retailBox(-hw, hw, h - 0.05, h, -hd, hd, body, 'wood');
  retailBox(-hw + 0.06, hw - 0.06, 0, h - 0.05, -hd + 0.06, hd - 0.06, body, 'wood');
  const nx = Math.max(1, Math.floor((2 * hw - 0.1) / 0.24)),
    nz = Math.max(1, Math.floor((2 * hd - 0.1) / 0.3));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x = -hw + 0.05 + (i + 0.5) * ((2 * hw - 0.1) / nx),
        z = -hd + 0.05 + (j + 0.5) * ((2 * hd - 0.1) / nz),
        sh = 0.04 + r() * 0.16;
      at(x, z, (r() - 0.5) * 0.25, () => retailStack(0, 0, h, sh, Math.floor(r() * 4), r));
    }
}
// A pile of books face up: edges of pages and covers round the sides.
function retailStack(x, z, y, sh, cover, r) {
  const s = r() * 0.6,
    t = Math.min(1, sh / 0.25);
  at(x, z, 0, () => {
    retailFace(-0.08, 0.08, y, y + sh, 0.11, 'stack', white, 'retailAtlas', s, s + 0.2, 0, t);
    retailFace(0.08, -0.08, y, y + sh, -0.11, 'stack', 0xe0e0e0, 'retailAtlas', s + 0.2, s + 0.4, 0, t);
    retailQuad(pos(-0.08, y, -0.11), pos(-0.08, y, 0.11), pos(-0.08, y + sh, 0.11), pos(-0.08, y + sh, -0.11), 'stack', 0xd0d0d0, 'retailAtlas', s, s + 0.28, 0, t);
    retailQuad(pos(0.08, y, 0.11), pos(0.08, y, -0.11), pos(0.08, y + sh, -0.11), pos(0.08, y + sh, 0.11), 'stack', 0xe8e8e8, 'retailAtlas', s + 0.1, s + 0.38, 0, t);
    retailTop(-0.08, 0.08, -0.11, 0.11, y + sh, retailUV('tops', cover, 2, 2), white);
  });
}
// Tea: wooden shelves of tins and boxes.
function retailTeaShelf(len, dep, h, body, board, r) {
  retailShelves(len, dep, h, Math.max(4, Math.round(h / 0.4)), retailShuffle(['tins', 'teaBoxes', 'tins', 'teaBoxes', 'tins'], r), body, board, board, r, false, body);
}
// Big tea jars on a low platform with a price board above.
function retailJars(len, dep, h, body, board, accent, r) {
  retailBox(0, len, 0, 0.36, 0, dep, body, 'wood', 'b');
  const n = Math.max(1, Math.floor(len / 0.62));
  for (let i = 0; i < n; i++) {
    const s = 0.85 + r() * 0.2;
    retailTurned((i + 0.5) * (len / n), dep * 0.5, 0.36,
      [[0.13 * s, 0], [0.2 * s, 0.1 * s], [0.23 * s, 0.28 * s], [0.18 * s, 0.46 * s], [0.1 * s, 0.52 * s], [0.1 * s, 0.56 * s], [0.13 * s, 0.6 * s], [0.03, 0.66 * s]],
      7, 'jar', [0xffffff, 0xd8e0ff, 0xffe8d0][i % 3], 'retailAtlas', 0x5a4030);
  }
  if (len > 0.9) retailFace(len / 2 - 0.26, len / 2 + 0.26, 1.06, 1.58, 0.02, 'board', white);
  retailBox(0, len, h - 0.6, h - 0.57, 0, 0.26, body, 'wood', 'b');
  retailGoods(0.05, len - 0.05, h - 0.57, 0.25, 0.22, 'tins', r(), 'retailAtlas', 0);
}
// A tasting bench with a red felt cover along the window.
function retailBench(...args) {
  return cityPart('Bench', () => drawRetailBench(...args));
}
function drawRetailBench(len, dep, body, r) {
  const y = 0.44;
  retailBox(0.04, len - 0.04, y - 0.06, y, 0.04, dep - 0.02, body, 'wood');
  for (const x of [0.08, len - 0.14]) retailBox(x, x + 0.06, 0, y - 0.06, 0.08, dep - 0.08, body, 'wood');
  retailBox(0, len, y, y + 0.012, 0, dep, 0xb8241c, 'felt');
  // A tray of cups and a pot.
  const x = len * (0.3 + r() * 0.4);
  retailBox(x - 0.16, x + 0.16, y + 0.012, y + 0.03, dep / 2 - 0.12, dep / 2 + 0.12, 0x4a3020, 'wood');
  retailTurned(x - 0.07, dep / 2, y + 0.03, [[0.05, 0], [0.065, 0.05], [0.04, 0.1], [0.01, 0.11]], 6, 'plain', 0x6a6050);
  for (const dx of [0.05, 0.11]) retailTurned(x + dx, dep / 2 - 0.04, y + 0.03, [[0.022, 0], [0.032, 0.05], [0.025, 0.05]], 5, 'plain', 0xe8e0d0);
}
// Low stepped shelves of boxed tea along the window.
function retailGiftShelf(len, dep, body, board, r) {
  retailBox(0, len, 0, 0.3, 0, dep, body, 'wood', 'b');
  retailBox(0, len, 0.3, 0.6, 0, dep * 0.5, body, 'wood', 'b');
  retailGoods(0.05, len - 0.05, 0.3, 0.25, dep - 0.04, 'teaBoxes', r(), 'retailAtlas', dep * 0.4);
  retailGoods(0.05, len - 0.05, 0.6, 0.25, dep * 0.5 - 0.04, 'tins', r(), 'retailAtlas', dep * 0.35);
}
// A low table of gift boxes and tins in the middle of a tea shop.
function retailTeaTable(...args) {
  return cityPart('Table', () => drawRetailTeaTable(...args));
}
function drawRetailTeaTable(hw, hd, h, body, board, r) {
  retailBox(-hw, hw, h - 0.06, h, -hd, hd, body, 'wood');
  retailBox(-hw + 0.08, hw - 0.08, 0, h - 0.06, -hd + 0.08, hd - 0.08, board, 'wood');
  at(0, 0, PI / 2, () => {
    retailGoods(-hd + 0.05, hd - 0.05, h, 0.25, 0.12, 'teaBoxes', r(), 'retailAtlas', 0.2);
    retailGoods(-hd + 0.05, hd - 0.05, h, 0.25, -0.12, 'tins', r(), 'retailAtlas', 0);
  });
  at(0, 0, -PI / 2, () => retailGoods(-hd + 0.05, hd - 0.05, h, 0.25, 0.12, 'tins', r(), 'retailAtlas', 0));
}
// A glass-door cold cabinet of cut flowers.
function retailCabinet(...args) {
  return cityPart('Cabinet', () => drawRetailCabinet(...args));
}
function drawRetailCabinet(len, dep, h, body, edge, r, room) {
  const top = h - 0.25,
    n = Math.max(1, Math.round(len / 0.8)),
    dw = len / n;
  retailBox(0, len, top, h, 0, dep, 0xe8e8e4, 'plain', 'b');
  retailBox(0, len, 0, 0.15, 0, dep, 0x6a6e72, 'plain', 'b');
  retailBox(0, 0.04, 0.15, top, 0, dep, 0xe8e8e4, 'plain', 'b');
  retailBox(len - 0.04, len, 0.15, top, 0, dep, 0xe8e8e4, 'plain', 'b');
  retailFace(0.04, len - 0.04, 0.15, top, 0.01, 'plain', 0xd8e6e0, 'retailLit');
  retailTop(0.04, len - 0.04, 0.01, dep - 0.04, 0.151, 'plain', 0xb8c4c0, 'retailLit');
  // Two rows of buckets with flowers inside.
  for (let row = 0; row < 2; row++)
    for (let x = 0.22 + row * 0.16; x < len - 0.15; x += 0.34) {
      const z = row ? dep * 0.62 : dep * 0.3,
        col = Math.floor(r() * 8),
        tall = row ? 0.65 : 0.95;
      retailTurned(x, z, 0.15, [[0.09, 0], [0.12, 0.24]], 4, 'plain', 0xa8b0b6, 'retailLit', null);
      flowerBucket(room,x,z,.25+tall*.76,col,dep);
      retailCross(x, z, 0.25, 0.38, tall, retailUV('flowers', col, 8), 'retailLit', r());
    }
  for (let i = 1; i < n; i++) retailBox(i * dw - 0.02, i * dw + 0.02, 0.15, top, dep - 0.06, dep, 0xd0d4d8, 'plain', 'b');
  for (let i = 0; i < n; i++) retailBox(i * dw + dw - 0.09, i * dw + dw - 0.065, 0.8, 1.4, dep, dep + 0.03, 0xc0c4c8, 'plain', 'bt');
  retailBox(0.04, len - 0.04, top - 0.04, top, dep - 0.06, dep, 0xd0d4d8, 'plain', 'b');
}
// Crossed pictures about a vertical axis: bunches of flowers, plants.
function retailCross(x, z, y, w, h, uv, key = 'retailAtlas', turn = 0) {
  for (let k = 0; k < 2; k++)
    at(x, z, turn + (k * PI) / 2, () => retailFace(-w / 2, w / 2, y, y + h, 0, uv, white, key));
}
// A potted plant: pot and crossed leaves.
function retailPlant(x, z, rad, h, r, y = 0) {
  retailTurned(x, z, y, [[rad * 0.7, 0], [rad, rad * 1.4]], 5, 'plain', [0xa65f3c, 0x8c9196, 0xe4e0d6, 0x3d4a3c][Math.floor(r() * 4)], 'retailAtlas', 0x4a3a2a);
  retailCross(x, z, y + rad * 1.1, h * 0.75, h - rad * 1.1, retailUV('leaves'), 'retailAtlas', r() * PI);
}
// Shelves of small potted plants.
function retailPlantShelf(len, dep, h, body, board, r) {
  retailFace(0, len, 0, h, 0.004, 'plain', body);
  for (const x of [0, len - 0.03]) retailBox(x, x + 0.03, 0, h, 0, dep, body, 'plain', 'b');
  for (let k = 0; k < 3; k++) {
    const y = 0.35 + k * 0.5;
    retailBox(0.03, len - 0.03, y - 0.03, y, 0, dep, board, 'wood', 'b');
    for (let x = 0.18; x < len - 0.12; x += 0.3 + r() * 0.1) retailPlant(x, dep / 2, 0.07 + r() * 0.03, 0.3 + r() * 0.15, r, y);
  }
}
// A florist's low cupboard on the back wall: rolls of wrapping paper and a
// shelf of ribbon at one end, bouquets in vases along the rest.
function retailPaperRack(len, dep, h, body, r) {
  retailBox(0, len, 0, 0.8, 0, dep, body, 'plain', 'b');
  const rolls = Math.min(6, Math.floor(len / 0.15)),
    shelf = Math.min(len, 1.0);
  for (let k = 0; k < rolls; k++)
    retailTurned(0.1 + k * 0.14, dep / 2, 0.8, [[0.04, 0], [0.04, 0.7 + r() * 0.2]], 5, 'paper', [0xd8b890, 0xf0e8f0, 0xe8f0f8, 0xf8e0d8, 0xffffff, 0xc8e0c0][k], 'retailAtlas');
  retailBox(0, shelf, 1.55, 1.58, 0, 0.2, body, 'wood', 'b');
  for (let x = 0.12; x < shelf - 0.1; x += 0.11)
    retailTurned(x, 0.1, 1.58, [[0.045, 0], [0.045, 0.05]], 5, 'plain', [0xd03040, 0xf0c0d0, 0xf8f0e0, 0x4060a0, 0xe0b040, 0x60a060][Math.floor(r() * 6)]);
  for (let x = 1.25; x < len - 0.2; x += 0.5) {
    retailTurned(x, dep / 2, 0.8, [[0.06, 0], [0.08, 0.2]], 4, 'plain', [0xe8e4dc, 0x6a8a9a, 0x3a3a3a][Math.floor(r() * 3)], 'retailAtlas', null);
    retailCross(x, dep / 2, 0.9, 0.34, 0.45, retailUV('flowers', Math.floor(r() * 8), 8), 'retailAtlas', r());
  }
}
// Stepped stands of buckets of cut flowers in colour groups, the front at z = dep.
function retailTiers(len, dep, h, body, edge, r, room) {
  const steps = dep < 0.5 ? 2 : 3,
    sd = dep / steps;
  for (let k = 0; k < steps; k++) {
    const y = k * (h - 0.55) / (steps - 1) * 0.9,
      z0 = dep - (k + 1) * sd;
    retailBox(0, len, 0, y + 0.03, z0, z0 + sd, k ? body : edge, 'plain', k ? 'b' : '');
    const n = Math.max(1, Math.floor((len - 0.1) / 0.36)),
      group = Math.floor(r() * 8);
    for (let i = 0; i < n; i++) {
      const x = 0.05 + (i + 0.5) * ((len - 0.1) / n),
        z = z0 + sd / 2;
      retailTurned(x, z, y + 0.03, [[0.1, 0], [0.13, 0.26]], 5, 'plain', 0xa8b0b6, 'retailAtlas', null);
      const tall=.55+r()*.2,col=(group+Math.floor(i/2))%8;
      flowerBucket(room,x,z,y+.12+tall*.76,col,dep);
      retailCross(x,z,y+.12,.38,tall,retailUV('flowers',col,8),'retailAtlas',r());
    }
  }
}
// Bakery: open wooden shelves over a cupboard, tilted trays of bread on
// each, or bagged loaves and biscuits where packaged.
function retailBreadShelf(len, dep, h, body, board, packaged, r) {
  retailFace(0, len, 0, h, 0.004, 'wood', board);
  for (const x of [0, len - 0.035]) retailBox(x, x + 0.035, 0, h, 0, dep, body, 'wood', 'b');
  retailBox(0.035, len - 0.035, 0, 0.32, 0, dep, body, 'wood', 'b');
  retailBox(0, len, h - 0.04, h, 0, dep + 0.02, body, 'wood', 'b');
  const levels = 4,
    step = (h - 0.36) / levels;
  for (let k = 0; k < levels; k++) {
    const y = 0.32 + k * step;
    if (k) retailBox(0.035, len - 0.035, y - 0.022, y, 0, dep, board, 'wood', 'b');
    if (packaged) retailGoods(0.05, len - 0.05, y, 0.25, dep - 0.04, 'bagged', r(), 'retailAtlas', dep - 0.1);
    else retailTrays(0.05, len - 0.05, y, 0.03, dep - 0.02, r);
  }
}
// Trays of bread from x0 to x1 on y, z0 to z1, tilted up at the back: the
// tray from above, two rows of loaves from the side and a price card.
function retailTrays(x0, x1, y, z0, z1, r) {
  const n = Math.max(1, Math.round((x1 - x0) / 0.42)),
    tw = (x1 - x0) / n,
    lift = Math.min(0.08, (z1 - z0) * 0.2),
    surf = (z) => y + 0.02 + (lift * (z1 - z)) / (z1 - z0);
  for (let i = 0; i < n; i++) {
    const a = x0 + i * tw + 0.015,
      b = x0 + (i + 1) * tw - 0.015,
      kind = Math.floor(r() * 4),
      s = r() * 0.8;
    retailQuad(pos(a, surf(z1), z1), pos(b, surf(z1), z1), pos(b, surf(z0), z0), pos(a, surf(z0), z0), retailUV('loaves', kind, 2, 2), white);
    retailFace(a, b, y, y + 0.035, z1 + 0.002, 'plain', 0x9a6a3c);
    for (const [z, k] of [[z1 - 0.04, 0], [z1 - 0.18, 0.1]])
      retailFace(a + 0.01, b - 0.01, surf(z) - 0.01, surf(z) + 0.11, z, 'breads', white, 'retailAtlas', s + k, s + k + (b - a) / 2, 0, 0.46);
    retailFace(a + (b - a) * 0.62, a + (b - a) * 0.62 + 0.08, y + 0.035, y + 0.09, z1 + 0.006, retailUV('rails', 3, 4), white);
  }
}
// A shelf rack of tins and baked goods on the back wall behind the counter.
function retailBakeRack(len, dep, h, body, r) {
  retailBreadShelf(len, dep, h, body, body, false, r);
}
// A low window table of bread or books along the glass.
function retailBreadWindow(len, dep, h, body, board, r) {
  retailBox(0, len, 0, h, 0.02, dep, body, 'wood');
  retailTrays(0.05, len - 0.05, h, 0.06, dep - 0.02, r);
}
function retailBookWindow(len, dep, h, body, board, r) {
  retailBox(0, len, 0, h - 0.15, 0.02, dep, body, 'wood');
  const n = Math.max(1, Math.floor((len - 0.1) / 0.32));
  for (let i = 0; i < n; i++) {
    const x = 0.05 + (i + 0.5) * ((len - 0.1) / n);
    // Standing books leaning on a stand face the room; the backs face the street.
    retailQuad(pos(x - 0.1, h - 0.15, dep * 0.55), pos(x + 0.1, h - 0.15, dep * 0.55), pos(x + 0.1, h + 0.12, dep * 0.4), pos(x - 0.1, h + 0.12, dep * 0.4),
      retailUV('tops', Math.floor(r() * 4), 2, 2), white);
    retailBox(x - 0.08, x + 0.08, h - 0.15, h - 0.15 + 0.03 + r() * 0.05, dep * 0.62, dep - 0.04, 0xf0e8d8, 'plain', 't');
  }
}
// A table of bread trays and baskets in the middle of a bakery.
function retailBreadTable(...args) {
  return cityPart('Table', () => drawRetailBreadTable(...args));
}
function drawRetailBreadTable(hw, hd, h, body, board, r) {
  retailBox(-hw, hw, h - 0.05, h, -hd, hd, body, 'wood');
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) retailBox(x * (hw - 0.04) - 0.03, x * (hw - 0.04) + 0.03, 0, h - 0.05, z * (hd - 0.04) - 0.03, z * (hd - 0.04) + 0.03, body, 'wood', 'b');
  retailBox(-hw + 0.04, hw - 0.04, 0.12, 0.15, -hd + 0.04, hd - 0.04, body, 'wood', 'b');
  at(0, 0, PI / 2, () => {
    retailTrays(-hd + 0.04, hd - 0.04, h, -hw + 0.04, -0.02, r);
  });
  at(0, 0, -PI / 2, () => {
    retailTrays(-hd + 0.04, hd - 0.04, h, -hw + 0.04, -0.02, r);
  });
}
// The counter of tea shops, bookshops, florists and bakeries, the customer
// side at z = dep: a register and what each trade keeps on it.
function retailCounter(len, dep, h, kind, desk, counter, top, accent, r) {
  const glass = kind === 'bakery' && len > 1.2 && !desk;
  if (glass) {
    // A lit glass case of cakes and pastries at the left of the counter:
    // a deck and a glass shelf, the glass itself left to the eye.
    const cw = Math.min(len - 0.6, 1.4),
      deck = 0.62,
      roof = h + 0.32;
    retailBox(0, cw, 0, deck, 0.02, dep, counter, 'wood');
    retailTop(0.03, cw - 0.03, 0.05, dep - 0.02, deck + 0.002, 'plain', 0xfff4e4, 'retailLit');
    retailFace(0.03, cw - 0.03, deck, roof, 0.05, 'plain', 0xf8ead6, 'retailLit');
    retailGoods(0.05, cw - 0.05, deck + 0.004, 0.25, dep - 0.12, 'cakes', r(), 'retailLit', 0);
    retailTop(0.03, cw - 0.03, 0.05, dep - 0.28, deck + 0.3, 'plain', 0xe8f4f4, 'retailLit');
    retailGoods(0.05, cw - 0.05, deck + 0.302, 0.25, dep - 0.32, 'cakes', r(), 'retailLit', 0);
    for (const [a, b] of [[0.02, 0.05], [dep - 0.03, dep]]) retailBox(0, cw, roof - 0.025, roof, a, b, 0xc8ccd0, 'plain');
    for (const x of [0, cw - 0.025]) retailBox(x, x + 0.025, deck, roof, 0.02, dep, 0xc8ccd0, 'plain', 'b');
    retailBox(0, cw, deck, deck + 0.035, dep - 0.025, dep, 0xc8ccd0, 'plain', 'b');
    retailBox(cw, len, 0, h - 0.04, 0.03, dep - 0.03, counter, 'wood');
    retailBox(cw - 0.02, len + 0.02, h - 0.04, h, 0, dep + 0.03, top, 'wood');
  } else {
    retailBox(0, len, 0, h - 0.04, 0.03, dep - 0.03, counter, kind === 'bakery' || kind === 'tea' || kind === 'books' ? 'wood' : 'plain');
    retailBox(-0.02, len + 0.02, h - 0.04, h, 0, dep + 0.03, top, 'wood');
  }
  // The register near the right end, its screen to the shopkeeper.
  const x = len - 0.35;
  retailBox(x - 0.16, x + 0.16, h, h + 0.1, dep * 0.3, dep * 0.3 + 0.3, 0x3a3c40, 'plain');
  at(x, dep * 0.3 + 0.06, PI, () => {
    retailBox(-0.13, 0.13, h + 0.1, h + 0.3, -0.03, 0.02, 0x2a2c30, 'plain');
    retailFace(-0.11, 0.11, h + 0.12, h + 0.28, 0.022, retailUV('register'), white, 'retailLit');
  });
  if (kind === 'tea') {
    // A scale, canisters and a tray of tea leaves.
    retailBox(0.2, 0.5, h, h + 0.08, dep - 0.35, dep - 0.08, 0xe8e8e4, 'plain');
    retailTurned(0.35, dep - 0.22, h + 0.08, [[0.12, 0], [0.13, 0.03], [0.001, 0.03]], 8, 'plain', 0xd8d8d0);
    for (let k = 0; k < Math.min(4, Math.floor((len - 1.1) / 0.18)); k++)
      retailTurned(0.7 + k * 0.17, dep * 0.4, h, [[0.06, 0], [0.06, 0.16], [0.045, 0.18], [0.001, 0.19]], 7, 'jar', [0xffffff, 0x9ab89a, 0xd0a080, 0xc8c8ff][k], 'retailAtlas', 0x3a3a3a);
  } else if (kind === 'books') {
    // Piles of books waiting to be priced.
    for (let k = 0; k < 3; k++) {
      const bx = 0.25 + k * 0.28,
        sh = 0.08 + r() * 0.22;
      retailStack(bx, dep * 0.3 + 0.12, h, sh, k, r);
    }
  } else if (kind === 'florist') {
    // Paper and a ribbon spool on the work top, a bunch being made.
    retailTop(0.15, 0.85, dep * 0.15, dep * 0.85, h + 0.003, 'paper', 0xf0e0d0);
    retailCross(0.5, dep * 0.5, h, 0.3, 0.42, retailUV('flowers', Math.floor(r() * 8), 8), 'retailAtlas', 1.2);
    retailTurned(1.0, dep * 0.4, h, [[0.06, 0], [0.06, 0.05]], 7, 'plain', 0xd03040);
  } else if (kind === 'bakery') {
    // Paper bags by the register.
    retailBox(0.1, 0.4, h, h + 0.06, dep * 0.3, dep * 0.7, 0xc8a070, 'paper');
  }
  // A card stood on the counter.
  if (kind !== 'books') retailFace(len - 0.85, len - 0.67, h, h + 0.18, dep - 0.06, retailUV('pop', kind === 'bakery' ? 1 : kind === 'tea' ? 2 : 3, 2, 2), white);
}

// The sheet.
function retailSheet() {
  const rnd = random(80513),
    pick = (list) => list[Math.floor(rnd() * list.length)];
  return paint(1024, 2048, (c) => {
    const cell = (name, draw) => {
      const [x, y, w, h] = retailCells[name];
      c.save();
      c.beginPath();
      c.rect(x * 64, y * 64, w * 64, h * 64);
      c.clip();
      c.translate(x * 64, y * 64);
      draw(w * 64, h * 64);
      c.restore();
    };
    const fill = (col, x, y, w, h) => {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    };
    const rounded = (col, x, y, w, h, rad) => {
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(x, y, w, h, rad);
      c.fill();
    };
    const ellipse = (col, x, y, rx, ry, a = 0) => {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), a, 0, 2 * PI);
      c.fill();
    };
    // Round shading across x..x+w over what is already drawn there.
    const shade = (x, y, w, h, k = 1) => {
      const g = c.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, `rgba(0,0,0,${0.3 * k})`);
      g.addColorStop(0.25, `rgba(255,255,255,${0.26 * k})`);
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, `rgba(0,0,0,${0.34 * k})`);
      c.save();
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
      c.restore();
    };
    const text = (s, x, y, size, col, weight = 800) => {
      c.font = weight + ' ' + size + 'px ' + font;
      c.fillStyle = col;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(s, x, y);
    };
    const column = (s, x, y, size, col, weight) => [...s].forEach((ch, i) => text(ch, x, y + i * size * 1.02, size, col, weight));
    // Small print: short bars standing for text.
    const print = (x, y, w, lines, col, size = 2) => {
      for (let k = 0; k < lines; k++) fill(col, x, y + k * (size + 2), w * (0.4 + rnd() * 0.6), size);
    };
    // A round bread, lit from the top left.
    const bun = (x, y, rx, ry, col, a = 0) => {
      const g = c.createRadialGradient(x - rx * 0.3, y - ry * 0.35, 1, x, y, Math.max(rx, ry));
      g.addColorStop(0, '#fff0c8');
      g.addColorStop(0.35, col);
      g.addColorStop(1, '#3a1e0a');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(x, y, rx, ry, a, 0, 2 * PI);
      c.fill();
    };
    const vivid = ['#d8282e', '#f2c230', '#2a64b8', '#2f9a48', '#f07a1a', '#8a3ab0', '#e8508a', '#1e9ab0', '#f4f0e6', '#20242a', '#a8d040', '#c89a3a'];
    // Facings: a product drawn n times side by side from x, bottom at h.
    const facings = (x, n, gap, draw) => {
      for (let k = 0; k < n; k++) x = draw(x) + gap;
      return x;
    };
    // Shelves of snacks: crisp bags with crimped ends and boxes of sweets.
    cell('snacks', (w, h) => {
      let x = 3;
      while (x < w - 60) {
        const bag = rnd() < 0.65,
          pw = bag ? 56 + rnd() * 26 : 38 + rnd() * 26,
          ph = bag ? 92 + rnd() * 30 : 62 + rnd() * 40,
          col = pick(vivid),
          band = pick(vivid),
          food = pick(['#e8b860', '#c87a3a', '#f0d890', '#8a5a2a', '#e86a4a', '#a8c860']);
        x = facings(x, 1 + Math.floor(rnd() * 3), 3, (x0) => {
          const y = h - ph;
          if (bag) {
            rounded(col, x0, y + 5, pw, ph - 7, 9);
            for (let k = 0; k < pw; k += 4) fill(col, x0 + k, y, 3, 7);
            fill('#00000030', x0, y + 7, pw, 2);
            fill(band, x0, y + ph * 0.2, pw, ph * 0.16);
            ellipse(food, x0 + pw / 2, y + ph * 0.62, pw * 0.3, ph * 0.16);
            ellipse('#ffffff55', x0 + pw * 0.42, y + ph * 0.58, pw * 0.1, ph * 0.05);
            print(x0 + 6, y + ph * 0.24, pw - 12, 2, '#ffffffaa');
          } else {
            fill(col, x0, y, pw, ph);
            fill(band, x0, y + ph * 0.12, pw, ph * 0.22);
            ellipse(food, x0 + pw / 2, y + ph * 0.62, pw * 0.32, ph * 0.18);
            fill('#00000028', x0 + pw - 4, y, 4, ph);
            print(x0 + 4, y + ph * 0.16, pw - 8, 2, '#ffffffbb');
          }
          shade(x0, y, pw, ph, 0.6);
          return x0 + pw;
        });
        x += 4 + rnd() * 6;
      }
    });
    // Drinks in plastic bottles and cans.
    const bottle = (x0, h, bw, bh, liquid, label, cap) => {
      const y = h - bh;
      rounded(liquid, x0, y + bh * 0.22, bw, bh * 0.78, 5);
      c.fillStyle = liquid;
      c.beginPath();
      c.moveTo(x0 + 2, y + bh * 0.26);
      c.quadraticCurveTo(x0 + bw * 0.2, y + bh * 0.1, x0 + bw * 0.32, y + 9);
      c.lineTo(x0 + bw * 0.68, y + 9);
      c.quadraticCurveTo(x0 + bw * 0.8, y + bh * 0.1, x0 + bw - 2, y + bh * 0.26);
      c.fill();
      fill(cap, x0 + bw * 0.3, y, bw * 0.4, 10);
      fill(label, x0, y + bh * 0.42, bw, bh * 0.3);
      fill('#ffffffaa', x0 + bw * 0.2, y + bh * 0.5, bw * 0.6, 3);
      fill('#ffffff66', x0 + bw * 0.25, y + bh * 0.47, bw * 0.15, bh * 0.2);
      shade(x0, y, bw, bh, 0.8);
      return x0 + bw;
    };
    const can = (x0, h, cw, ch, col, band) => {
      const y = h - ch;
      fill('#b8bcc0', x0 + 2, y, cw - 4, 5);
      fill(col, x0, y + 4, cw, ch - 6);
      fill(band, x0, y + ch * 0.35, cw, ch * 0.22);
      fill('#c8ccd0', x0 + 1, h - 3, cw - 2, 3);
      shade(x0, y, cw, ch, 0.9);
      return x0 + cw;
    };
    const liquids = ['#d8e8f2', '#b89040', '#9ab84a', '#6a4a2a', '#f0a030', '#e8eef0', '#c8402a', '#f0e0a0', '#4a2a1a'];
    const drinksRow = (w, h, scale, from = 3) => {
      let x = from;
      while (x < w - 40 * scale) {
        if (rnd() < 0.72) {
          const bw = (28 + rnd() * 8) * scale,
            bh = (96 + rnd() * 18) * scale,
            liquid = pick(liquids),
            label = pick(vivid),
            cap = pick(['#f4f4f0', '#2a64b8', '#d8282e', '#2f9a48', '#f2c230']);
          x = facings(x, 2 + Math.floor(rnd() * 3), 2 * scale, (x0) => bottle(x0, h, bw, bh, liquid, label, cap));
        } else {
          const col = pick(vivid),
            band = pick(vivid),
            tall = rnd() < 0.5;
          x = facings(x, 3 + Math.floor(rnd() * 3), 2 * scale, (x0) => can(x0, h, 32 * scale, (tall ? 76 : 60) * scale, col, band));
        }
        x += 5 * scale;
      }
    };
    cell('bottles', (w, h) => drinksRow(w, h, 1));
    // Cup noodles stacked two high, and bags of noodles.
    cell('noodles', (w, h) => {
      let x = 3;
      while (x < w - 60) {
        const col = pick(vivid),
          lid = pick(['#f4f0e6', '#e8e0c8', '#d8282e', '#f2c230']);
        if (rnd() < 0.7)
          x = facings(x, 2 + Math.floor(rnd() * 2), 3, (x0) => {
            for (let k = 0; k < 2; k++) {
              const y = h - 60 * (k + 1);
              c.fillStyle = col;
              c.beginPath();
              c.moveTo(x0 + 4, y + 59);
              c.lineTo(x0 + 48, y + 59);
              c.lineTo(x0 + 52, y + 6);
              c.lineTo(x0, y + 6);
              c.fill();
              fill(lid, x0 - 1, y + 1, 54, 7);
              fill('#ffffffcc', x0 + 8, y + 20, 36, 16);
              ellipse(pick(['#e8b860', '#c8402a', '#f0d890']), x0 + 26, y + 46, 12, 6);
            }
            shade(x0, 0, 52, h, 0.7);
            return x0 + 52;
          });
        else
          x = facings(x, 2, 3, (x0) => {
            rounded(col, x0, h - 70, 96, 70, 6);
            fill('#ffffffbb', x0 + 10, h - 58, 76, 16);
            ellipse('#e8c070', x0 + 48, h - 24, 30, 12);
            shade(x0, h - 70, 96, 70, 0.4);
            return x0 + 96;
          });
        x += 5;
      }
    });
    // Household goods: detergent, tissues, shampoo, toothpaste.
    cell('sundries', (w, h) => {
      let x = 3;
      while (x < w - 120) {
        const kind = Math.floor(rnd() * 4),
          col = pick(['#f4f4f0', '#7ac0e8', '#f0a0c0', '#a8d8a0', '#f2d040', '#2a64b8', '#e8e0f0']),
          band = pick(vivid);
        x = facings(x, 2 + Math.floor(rnd() * 2), 3, (x0) => {
          if (kind === 0) {
            rounded(col, x0, h - 104, 46, 104, 10);
            fill(band, x0 + 6, h - 68, 34, 40);
            fill('#ffffff', x0 + 14, h - 112, 18, 10);
            shade(x0, h - 112, 46, 112, 0.8);
            return x0 + 46;
          }
          if (kind === 1) {
            for (let k = 0; k < 2; k++) {
              fill(col, x0, h - 46 * (k + 1), 110, 44);
              ellipse('#ffffff', x0 + 55, h - 46 * (k + 1) + 10, 22, 5);
              fill(band, x0, h - 46 * (k + 1) + 30, 110, 6);
            }
            return x0 + 110;
          }
          if (kind === 2) {
            rounded(col, x0, h - 88, 36, 88, 8);
            fill('#f4f4f0', x0 + 12, h - 104, 12, 18);
            fill('#f4f4f0', x0 + 18, h - 104, 18, 5);
            fill(band, x0 + 4, h - 60, 28, 26);
            shade(x0, h - 104, 36, 104, 0.8);
            return x0 + 36;
          }
          fill(col, x0, h - 40, 30, 40);
          fill(band, x0, h - 30, 30, 10);
          return x0 + 30;
        });
        x += 6;
      }
    });
    // Rice balls, sandwiches, boxed meals and puddings, front on.
    cell('chilled', (w, h) => {
      let x = 3;
      while (x < w - 80) {
        const kind = Math.floor(rnd() * 4),
          tag = pick(['#d8282e', '#2f9a48', '#f2c230', '#2a64b8', '#f07a1a']);
        x = facings(x, 3 + Math.floor(rnd() * 3), 4, (x0) => {
          if (kind === 0) {
            c.fillStyle = '#f6f4ee';
            c.beginPath();
            c.moveTo(x0, h - 2);
            c.lineTo(x0 + 26, h - 50);
            c.lineTo(x0 + 52, h - 2);
            c.fill();
            fill('#1e3020', x0 + 14, h - 22, 24, 20);
            fill(tag, x0 + 16, h - 34, 20, 8);
            return x0 + 52;
          }
          if (kind === 1) {
            c.fillStyle = '#e8d0a0';
            c.beginPath();
            c.moveTo(x0, h - 2);
            c.lineTo(x0, h - 60);
            c.lineTo(x0 + 50, h - 2);
            c.fill();
            fill('#f6e8c8', x0 + 4, h - 46, 6, 40);
            fill(pick(['#f2c230', '#e86a4a', '#88c060', '#f0e0d0']), x0 + 10, h - 40, 8, 36);
            fill(tag, x0 + 2, h - 10, 30, 6);
            return x0 + 50;
          }
          if (kind === 2) {
            fill('#20242a', x0, h - 34, 92, 32);
            fill('#f0f0e8', x0 + 4, h - 30, 40, 24);
            ellipse('#c87a3a', x0 + 62, h - 20, 16, 9);
            ellipse('#a8c860', x0 + 80, h - 14, 7, 5);
            ellipse('#e8503a', x0 + 52, h - 12, 5, 4);
            fill('#ffffff66', x0, h - 36, 92, 4);
            fill(tag, x0 + 6, h - 8, 26, 5);
            return x0 + 92;
          }
          rounded('#f0d070', x0, h - 40, 40, 38, 8);
          fill('#8a4a1a', x0 + 4, h - 40, 32, 8);
          fill('#ffffffaa', x0, h - 44, 40, 5);
          return x0 + 40;
        });
        x += 6;
      }
    });
    // Magazines with pictures and bars for titles, nothing readable.
    cell('mags', (w, h) => {
      for (let x = 2; x < w; x += 100) {
        const base = pick(['#f4f1ea', '#e8475a', '#2e5c9a', '#f2c94c', '#1e1e24', '#9ad1c8', '#f0a0b0']);
        fill(base, x, 6, 96, h - 6);
        const g = c.createRadialGradient(x + 48, 70, 4, x + 48, 70, 46);
        g.addColorStop(0, pick(['#ffd8b0', '#f6a6a0', '#a8d0f0', '#c8e6a0', '#f0e0c0']));
        g.addColorStop(1, pick(['#8a5a4a', '#4a6a8a', '#6a8a4a', '#9a4a6a', '#3a3a5a']));
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(x + 50, 78, 34, 44, 0, 0, 2 * PI);
        c.fill();
        fill(pick(['#d62828', '#ffffff', '#1e1e24', '#f2c94c']), x + 6, 10, 84, 20);
        for (let k = 0; k < 4; k++) fill('#ffffffcc', x + 8, 40 + k * 9, 20 + rnd() * 22, 4);
        ellipse('#e03030', x + 80, 108, 9, 9);
        fill('#00000030', x + 94, 6, 2, h);
      }
    });
    // Book spines: paperbacks in runs of one size, then old hardbacks.
    const spines = (w, h, palettes, old) => {
      let x = 0;
      while (x < w) {
        const size = pick(old ? [96, 104, 112, 120, 88] : [78, 78, 88, 96, 104, 112]),
          n = 4 + Math.floor(rnd() * 14),
          set = !old && rnd() < 0.25 ? pick(palettes[0]) : null;
        for (let k = 0; k < n && x < w; k++) {
          const bw = old ? 10 + rnd() * 14 : 6 + rnd() * 9,
            bh = size - rnd() * (old ? 14 : 4),
            col = set || pick(palettes[k % palettes.length]),
            y = h - bh;
          fill(col, x, y, bw, bh);
          fill('#00000040', x + bw - 1, y, 1, bh);
          fill('#ffffff30', x + 1, y, 1, bh);
          if (old) {
            fill('#d8b86a99', x + 1, y + 8, bw - 2, 2);
            fill('#d8b86a99', x + 1, y + bh - 12, bw - 2, 2);
            for (let j = 0; j < 4; j++) fill('#d8c08a88', x + bw / 2 - 1.5, y + 20 + j * 8, 3, 5);
          } else {
            fill(rnd() < 0.5 ? '#ffffff66' : '#00000033', x + 1, y + 10 + rnd() * 6, bw - 2, 6);
            for (let j = 0; j < 5; j++) fill('#20202088', x + bw / 2 - 1.5, y + 22 + j * 7, 3, 4);
            fill('#00000044', x + 1, y + bh - 14, bw - 2, 8);
          }
          x += bw;
        }
        x += rnd() < 0.3 ? 2 + rnd() * 10 : 0;
      }
    };
    cell('spines', (w, h) =>
      spines(w, h, [['#f4efe4', '#e8d9b8', '#2b4a7a', '#c83a2e', '#f2c94c', '#3f7f5f', '#ffffff', '#7a3f8f', '#e07a2e', '#1e1e24', '#8ac0e0', '#e8a0b0']], false));
    cell('oldSpines', (w, h) =>
      spines(w, h, [['#5a2a22', '#2a3a2a', '#3a2a1e', '#7a5a3a', '#1e2a3a', '#8a7a5a', '#4a1e1e', '#a89a7a', '#2e2a26', '#6a5a3a', '#c8b890']], true));
    // Tea tins, canisters and stand-up pouches.
    cell('tins', (w, h) => {
      let x = 3;
      const names = ['煎茶', '玉露', '抹茶', '番茶', '茶', 'ほうじ茶', '玄米茶'];
      while (x < w - 60) {
        const col = pick(['#2f5a3a', '#1e1e1e', '#9a2a22', '#b89a4a', '#24365a', '#e8dcc0', '#4a7a4a', '#c8a050']),
          name = pick(names),
          th = 64 + Math.floor(rnd() * 3) * 12,
          pouch = rnd() < 0.25;
        x = facings(x, 2 + Math.floor(rnd() * 2), 4, (x0) => {
          if (pouch) {
            rounded(col, x0, h - 92, 54, 92, 4);
            fill('#f4ecd8', x0 + 14, h - 74, 26, 50);
            column(name.slice(0, 2), x0 + 27, h - 64, 14, '#1e1a18', 900);
            fill('#00000030', x0, h - 92, 54, 6);
            return x0 + 54;
          }
          fill(col, x0, h - th, 46, th);
          fill('#c8c8c0', x0, h - th - 2, 46, 8);
          fill(col === '#e8dcc0' ? '#2f5a3a' : '#f4ecd8', x0 + 9, h - th + 14, 28, th - 24);
          column(name.slice(0, 2), x0 + 23, h - th + 24, 15, col === '#e8dcc0' ? '#f4ecd8' : '#1e1a18', 900);
          shade(x0, h - th - 2, 46, th + 2, 0.9);
          return x0 + 46;
        });
        x += 8;
      }
    });
    cell('teaBoxes', (w, h) => {
      let x = 3;
      const names = ['煎茶', '玉露', 'ほうじ茶', '銘茶', '粉茶'];
      while (x < w - 120) {
        const col = pick(['#4a7a4a', '#c8a050', '#8a3a3a', '#3a4a7a', '#e0d0a8', '#2a4a3a', '#6a2a4a']),
          bw = 60 + rnd() * 50,
          bh = 60 + rnd() * 50,
          name = pick(names),
          stack = rnd() < 0.3 ? 2 : 1;
        x = facings(x, 1 + Math.floor(rnd() * 2), 4, (x0) => {
          for (let k = 0; k < stack; k++) {
            const hh = stack > 1 ? bh * 0.55 : bh,
              y = h - hh * (k + 1);
            fill(col, x0, y, bw, hh - 1);
            for (let j = 0; j < 10; j++) ellipse('#ffffff30', x0 + rnd() * bw, y + rnd() * hh, 2.5, 2.5);
            fill('#fbf6ea', x0 + bw / 2 - 9, y + 6, 18, hh - 14);
            column(name.slice(0, Math.max(1, Math.floor((hh - 14) / 15))), x0 + bw / 2, y + 14, 13, '#1e1a18', 900);
            fill('#00000030', x0 + bw - 3, y, 3, hh);
          }
          return x0 + bw;
        });
        x += 8;
      }
    });
    // Breads seen from the side as they sit on a tray, bottom half of the strip.
    cell('breads', (w, h) => {
      let x = 4;
      const crust = ['#c88a48', '#a86a30', '#d8a060', '#8a5228', '#e0b070'];
      while (x < w - 80) {
        const kind = Math.floor(rnd() * 6),
          col = pick(crust);
        x = facings(x, 2 + Math.floor(rnd() * 3), 3, (x0) => {
          const base = h - 2;
          if (kind === 0) {
            ellipse(col, x0 + 26, base - 14, 26, 15);
            ellipse('#ffffff30', x0 + 20, base - 22, 10, 4);
            return x0 + 52;
          }
          if (kind === 1) {
            ellipse('#e8c878', x0 + 28, base - 16, 28, 17);
            for (let k = 0; k < 4; k++) fill('#c8a05888', x0 + 8 + k * 12, base - 30, 2, 26);
            return x0 + 56;
          }
          if (kind === 2) {
            ellipse('#6a3a1a', x0 + 25, base - 14, 25, 14);
            for (let k = 0; k < 8; k++) ellipse('#f0e8d0', x0 + 14 + rnd() * 22, base - 22 + rnd() * 6, 1.5, 1);
            return x0 + 50;
          }
          if (kind === 3) {
            ellipse(col, x0 + 60, base - 11, 60, 11);
            for (let k = 0; k < 4; k++) ellipse('#f0d8a0', x0 + 18 + k * 28, base - 16, 9, 3, -0.3);
            return x0 + 120;
          }
          if (kind === 4) {
            c.fillStyle = '#d8a060';
            c.beginPath();
            c.moveTo(x0, base);
            c.quadraticCurveTo(x0 + 28, base - 40, x0 + 56, base);
            c.fill();
            for (let k = 0; k < 4; k++) fill('#a8703888', x0 + 12 + k * 10, base - 26 + Math.abs(k - 1.5) * 6, 2, 22);
            return x0 + 56;
          }
          rounded('#e8c890', x0, base - 46, 70, 46, 12);
          fill('#c88a48', x0, base - 46, 70, 10);
          return x0 + 70;
        });
        // A price card on a pin.
        fill('#fbfaf6', x + 2, h - 58, 30, 20);
        fill('#c0322a', x + 6, h - 52, 22, 4);
        fill('#20202088', x + 6, h - 45, 16, 3);
        fill('#9a9a9a', x + 16, h - 38, 2, 36);
        x += 40;
      }
    });
    // Bagged rolls and sliced loaves, jars of jam, boxes of biscuits (1 m).
    cell('bagged', (w, h) => {
      let x = 3;
      while (x < w - 70) {
        const kind = Math.floor(rnd() * 4),
          tie = pick(['#d8282e', '#f2c230', '#2f9a48', '#2a64b8']);
        x = facings(x, 1 + Math.floor(rnd() * 2), 4, (x0) => {
          if (kind === 0) {
            rounded('#f4f0e6cc', x0, h - 96, 74, 92, 8);
            for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) bun(x0 + 20 + k * 34, h - 24 - j * 32, 15, 14, '#c88a48');
            fill(tie, x0 + 30, h - 104, 14, 10);
            fill('#ffffff88', x0 + 6, h - 90, 6, 70);
            return x0 + 74;
          }
          if (kind === 1) {
            rounded('#f4f0e6cc', x0, h - 84, 110, 80, 10);
            rounded('#e8c890', x0 + 6, h - 74, 98, 66, 12);
            fill('#c88a48', x0 + 6, h - 74, 98, 12);
            fill('#ffffffcc', x0 + 30, h - 52, 50, 18);
            fill(tie, x0 + 104, h - 60, 10, 12);
            return x0 + 112;
          }
          if (kind === 2) {
            const col = pick(['#b8102a', '#e86a1a', '#6a1a4a', '#d8a020']);
            for (let k = 0; k < 2; k++) {
              rounded(col, x0 + k * 40, h - 56, 36, 54, 6);
              fill('#d8d4cc', x0 + 2 + k * 40, h - 64, 32, 10);
              fill('#fbf6ea', x0 + 6 + k * 40, h - 42, 24, 18);
              shade(x0 + k * 40, h - 64, 36, 64, 0.8);
            }
            return x0 + 78;
          }
          const col = pick(['#f4ecd8', '#c83a2e', '#2b4a7a', '#3f7f5f']);
          fill(col, x0, h - 70, 84, 68);
          bun(x0 + 42, h - 34, 22, 14, '#d8a060');
          fill(pick(['#ffffff', '#f2c230']), x0 + 8, h - 64, 68, 10);
          return x0 + 84;
        });
        x += 8;
      }
    });
    // The side of a pile of books: page edges between thin covers.
    cell('stack', (w, h) => {
      for (let y = h; y > 0; ) {
        const t = 4 + rnd() * 7,
          col = pick(['#2b4a7a', '#c83a2e', '#f2c94c', '#3f7f5f', '#1e1e24', '#e8a0b0', '#7a5a3a', '#f4efe4']);
        fill(col, 0, y - t, w, t);
        fill('#f4ecd8', 0, y - t + 1, w, t - 2);
        fill('#00000018', 0, y - t + 1, w, 1);
        fill(col, rnd() * w * 0.5, y - t, w * 0.6, 1);
        y -= t + 0.5;
      }
    });
    // Cakes and pastries on doilies, for the lit case.
    cell('cakes', (w, h) => {
      fill('#fff8ee', 0, h - 6, w, 6);
      let x = 6;
      while (x < w - 50) {
        const kind = Math.floor(rnd() * 4);
        x = facings(x, 2 + Math.floor(rnd() * 2), 6, (x0) => {
          const base = h - 6;
          ellipse('#ffffff', x0 + 24, base - 2, 26, 4);
          if (kind === 0) {
            fill('#fbf4ea', x0 + 4, base - 44, 40, 42);
            fill('#f0d8a0', x0 + 4, base - 30, 40, 6);
            fill('#f0d8a0', x0 + 4, base - 16, 40, 6);
            ellipse('#d8202a', x0 + 24, base - 50, 8, 7);
          } else if (kind === 1) {
            fill('#5a2e1a', x0 + 4, base - 40, 40, 38);
            fill('#3a1a0a', x0 + 4, base - 42, 40, 6);
            fill('#c89a6a', x0 + 4, base - 22, 40, 4);
          } else if (kind === 2) {
            ellipse('#e8b860', x0 + 24, base - 12, 22, 10);
            for (let k = 0; k < 6; k++) ellipse(pick(['#d8202a', '#f2c230', '#8a3ab0', '#f07a1a']), x0 + 10 + k * 5.5, base - 22, 4, 4);
          } else {
            rounded('#f0d070', x0 + 8, base - 34, 32, 32, 6);
            fill('#7a3a10', x0 + 8, base - 34, 32, 8);
          }
          fill('#fbfaf6', x0 + 10, base - 4, 20, 8);
          return x0 + 48;
        });
        x += 10;
      }
    });
    // A hot snack case: fried chicken, croquettes, buns, skewers.
    cell('hot', (w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffd890');
      g.addColorStop(1, '#e89a48');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (const y of [58, 124]) {
        fill('#c8ccd0', 0, y, w, 4);
        for (let x = 8; x < w - 30; x += 26 + rnd() * 10) {
          const kind = Math.floor(rnd() * 4);
          if (kind === 0) ellipse('#b8682a', x + 12, y - 12, 13, 10);
          else if (kind === 1) ellipse('#d89a48', x + 12, y - 10, 13, 9);
          else if (kind === 2) ellipse('#f8f4ec', x + 12, y - 14, 13, 13);
          else {
            fill('#d8c8a0', x + 11, y - 40, 2, 38);
            for (let k = 0; k < 3; k++) ellipse('#a8582a', x + 12, y - 34 + k * 10, 6, 5);
          }
          fill('#fbfaf6', x + 2, y - 4, 16, 5);
        }
      }
      fill('#ffffff40', 0, 0, w, 6);
    });
    // Cut flowers, eight bunches: stems below, heads above, clear around.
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
      blooms.forEach((cols, b) => {
        c.save();
        c.beginPath();
        c.rect(b * 128, 0, 128, h);
        c.clip();
        const x0 = b * 128 + 64;
        c.strokeStyle = '#3f6b2a';
        c.lineWidth = 3;
        for (let k = 0; k < 12; k++) {
          c.beginPath();
          c.moveTo(x0 + (rnd() - 0.5) * 16, h);
          c.lineTo(x0 + (rnd() - 0.5) * 80, 50 + rnd() * 60);
          c.stroke();
        }
        for (let k = 0; k < 10; k++) ellipse('#4f8a3a', x0 + (rnd() - 0.5) * 70, 80 + rnd() * 70, 5, 15, rnd() * 2 - 1);
        const big = b === 6 ? 15 : 10;
        for (let k = 0; k < (b === 6 ? 7 : 16); k++) {
          const x = x0 + (rnd() - 0.5) * 84,
            y = 20 + rnd() * 70,
            rad = big + rnd() * 5;
          const tint=pick(cols);
          ellipse('#28181b60',x,y+2,rad*.88,rad*.75);
          for(let j=0;j<10;j++) {
            const a=j*Math.PI/5+k;
            ellipse(tint,x+Math.cos(a)*rad*.57,y+Math.sin(a)*rad*.49,rad*.52,rad*.27,a);
            ellipse('#ffffff38',x+Math.cos(a)*rad*.69,y+Math.sin(a)*rad*.59,rad*.27,rad*.12,a);
          }
          ellipse(tint,x,y,rad*.47,rad*.43);
          ellipse(b === 6 ? '#5a3a1a' : '#00000030', x, y, rad * (b === 6 ? 0.45 : 0.25), rad * (b === 6 ? 0.45 : 0.25));
        }
        if (b === 4) for (let k = 0; k < 60; k++) ellipse('#ffffff', x0 + (rnd() - 0.5) * 90, 14 + rnd() * 90, 2.4, 2.4);
        c.restore();
      });
    });
    // Two fridge doors from inside: lit shelves of drinks.
    cell('cooler', (w, h) => {
      for (let v = 0; v < 2; v++) {
        c.save();
        c.beginPath();
        c.rect(v * 128, 0, 128, h);
        c.clip();
        c.translate(v * 128, 0);
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#f4f8fa');
        g.addColorStop(1, '#c8d4da');
        c.fillStyle = g;
        c.fillRect(0, 0, 128, h);
        for (let k = 0; k < 6; k++) {
          const y = 18 + (k + 1) * 50;
          c.save();
          c.beginPath();
          c.rect(0, y - 50, 128, 50);
          c.clip();
          drinksRow(128, y, 0.42 + (v ? 0.04 : 0), 1);
          c.restore();
          fill('#f8f8f6', 0, y, 128, 3);
          fill('#e8e0c8', 0, y + 3, 128, 2);
        }
        fill('#ffffff', 0, 0, 128, 14);
        c.restore();
      }
      // A sheen on the glass.
      c.save();
      c.globalAlpha = 0.12;
      c.fillStyle = '#ffffff';
      for (let v = 0; v < 2; v++) {
        c.beginPath();
        c.moveTo(v * 128 + 10, h);
        c.lineTo(v * 128 + 60, 0);
        c.lineTo(v * 128 + 84, 0);
        c.lineTo(v * 128 + 34, h);
        c.fill();
      }
      c.restore();
    });
    // A plain steel door with a wired window, kick plate and a notice.
    cell('staff', (w, h) => {
      fill('#f2f0ec', 0, 0, w, h);
      fill('#00000018', 4, 4, w - 8, h - 8);
      fill('#f2f0ec', 8, 8, w - 16, h - 16);
      fill('#4a5058', 40, 26, 48, 40);
      c.strokeStyle = '#9aa0a8';
      c.lineWidth = 1;
      for (let k = 0; k < 6; k++) {
        c.beginPath();
        c.moveTo(40 + k * 8, 26);
        c.lineTo(40, 26 + k * 8);
        c.stroke();
      }
      fill('#c8c4bc', 12, h - 40, w - 24, 30);
      fill('#a0a4a8', 96, 130, 20, 6);
      fill('#787c80', 98, 124, 6, 18);
      fill('#ffffff', 36, 84, 56, 22);
      c.strokeStyle = '#3a3a3a';
      c.strokeRect(37, 85, 54, 20);
      text('STAFF ONLY', 64, 95, 9, '#2a2a2a', 800);
    });
    // Foliage of a potted plant, broad leaves on stems.
    cell('leaves', (w, h) => {
      c.translate(64, 0);
      for (let k = 0; k < 18; k++) {
        const a = -1.3 + rnd() * 2.6,
          len = 50 + rnd() * 50,
          x = Math.sin(a) * len * 0.6,
          y = h - Math.cos(a) * len * 1.6 - 10;
        c.strokeStyle = '#3a5a2a';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(0, h);
        c.lineTo(x * 0.8, y + 12);
        c.stroke();
        ellipse(pick(['#2f6b2a', '#3f7f32', '#4f8f3a', '#26592a']), x, y, 12, 26, a);
        c.strokeStyle = '#a8d08a55';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x - Math.sin(a) * 22, y + Math.cos(a) * 22);
        c.lineTo(x + Math.sin(a) * 22, y - Math.cos(a) * 22);
        c.stroke();
      }
    });
    // Book covers from above, four.
    cell('tops', (w, h) => {
      for (let i = 0; i < 4; i++) {
        const x = (i % 2) * 64,
          y = Math.floor(i / 2) * 64,
          base = pick(['#f4efe4', '#2b4a7a', '#c83a2e', '#f2c94c', '#3f7f5f', '#1e1e24', '#e8a0b0', '#8ac0e0']);
        fill(base, x, y, 64, 64);
        fill(pick(['#ffffff', '#1e1e24', '#d62828', '#f2c94c']), x + 6, y + 6, 52, 12);
        ellipse(pick(['#ffd8b0', '#a8d0f0', '#c8e6a0', '#f6a6a0']), x + 32, y + 40, 16, 14);
        for (let k = 0; k < 2; k++) fill('#00000055', x + 10, y + 22 + k * 5, 30, 2);
        fill('#00000030', x + 62, y, 2, 64);
        fill('#00000030', x, y + 62, 64, 2);
      }
    });
    // Trays of bread from above, four kinds, on paper.
    cell('loaves', (w, h) => {
      for (let i = 0; i < 4; i++) {
        const x = (i % 2) * 64,
          y = Math.floor(i / 2) * 64;
        fill('#7a5232', x, y, 64, 64);
        fill('#efe2c6', x + 3, y + 3, 58, 58);
        for (let a = 0; a < 3; a++)
          for (let b = 0; b < 3; b++) {
            const cx = x + 12 + a * 20 + (rnd() - 0.5) * 3,
              cy = y + 12 + b * 20 + (rnd() - 0.5) * 3;
            if (i === 0) bun(cx, cy, 9, 9, '#c88a48');
            else if (i === 1) {
              bun(cx, cy, 9.5, 9.5, '#e8c070');
              c.strokeStyle = '#c8a05888';
              c.lineWidth = 1;
              for (const d of [-4, 0, 4]) {
                c.beginPath();
                c.moveTo(cx + d - 5, cy - 6);
                c.lineTo(cx + d + 5, cy + 6);
                c.stroke();
              }
            } else if (i === 2) {
              bun(cx, cy, 8.5, 8.5, '#7a4218');
              for (let k = 0; k < 4; k++) ellipse('#f4ecd0', cx - 3 + rnd() * 6, cy - 3 + rnd() * 6, 1, 0.7);
            } else bun(cx, cy, 9.5, 6, '#d8a060', 0.5);
          }
      }
    });
    // Rice balls, boxed meals, sandwiches and salads from above, 4 by 4.
    cell('bento', (w, h) => {
      fill('#e8eef0', 0, 0, w, h);
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) {
          const x = i * 32,
            y = j * 32,
            kind = (i + j * 3) % 4;
          if (kind === 0) {
            fill('#20242a', x + 2, y + 3, 28, 26);
            fill('#f6f4ee', x + 4, y + 5, 12, 22);
            ellipse('#c87a3a', x + 23, y + 11, 5, 4);
            ellipse('#a8c860', x + 23, y + 21, 4, 3);
          } else if (kind === 1) {
            for (let a = 0; a < 2; a++) {
              c.fillStyle = '#f6f4ee';
              c.beginPath();
              c.moveTo(x + 2 + a * 15, y + 28);
              c.lineTo(x + 9 + a * 15, y + 4);
              c.lineTo(x + 16 + a * 15, y + 28);
              c.fill();
              fill('#1e3020', x + 5 + a * 15, y + 18, 8, 10);
            }
          } else if (kind === 2) {
            fill('#e8d0a0', x + 2, y + 4, 28, 24);
            fill(pick(['#f2c230', '#88c060', '#e86a4a']), x + 4, y + 8, 24, 5);
            fill('#ffffff66', x + 2, y + 4, 28, 3);
          } else {
            ellipse('#ffffffcc', x + 16, y + 16, 13, 12);
            ellipse(pick(['#88c060', '#e8503a', '#f0d070']), x + 16, y + 16, 10, 9);
          }
        }
    });
    // A glazed tea jar, wrapped once around: two paper labels with 茶.
    cell('jar', (w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#5a3e2a');
      g.addColorStop(0.45, '#9a6e48');
      g.addColorStop(1, '#6a4a32');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let k = 0; k < 40; k++) fill('#3a241830', rnd() * w, rnd() * h * 0.7, 1.5, 6 + rnd() * 14);
      fill('#24365a', 0, 0, w, 14);
      fill('#c8b89a', 0, 14, w, 3);
      for (const x of [8, 72]) {
        fill('#f4ecd8', x, 34, 48, 62);
        c.strokeStyle = '#9a2a22';
        c.lineWidth = 2;
        c.strokeRect(x + 3, 37, 42, 56);
        text('茶', x + 24, 66, 30, '#1e1a18', 900);
      }
    });
    // Plain white, wood grain, felt, kraft paper.
    cell('plain', (w, h) => {
      fill('#ffffff', 0, 0, w, h);
      for (let k = 0; k < 60; k++) fill('#00000008', rnd() * w, rnd() * h, 2, 2);
    });
    cell('wood', (w, h) => {
      fill('#e8d4b8', 0, 0, w, h);
      for (let k = 0; k < 26; k++) fill(`rgba(120,80,40,${0.08 + rnd() * 0.14})`, 0, rnd() * h, w, 1 + rnd() * 2);
    });
    cell('felt', (w, h) => {
      fill('#ffffff', 0, 0, w, h);
      for (let k = 0; k < 300; k++) fill('#00000014', rnd() * w, rnd() * h, 1, 1);
    });
    cell('paper', (w, h) => {
      fill('#ffffff', 0, 0, w, h);
      for (let k = 0; k < 80; k++) fill('#8a6a4018', rnd() * w, rnd() * h, 6 + rnd() * 10, 1);
    });
    // A register screen.
    cell('register', (w, h) => {
      fill('#1a2a3a', 0, 0, w, h);
      fill('#3a8ad8', 4, 4, w - 8, 14);
      for (let k = 0; k < 4; k++) fill('#e8f0f8', 6, 24 + k * 8, 30 + rnd() * 20, 4);
      fill('#f2c230', 6, h - 14, 52, 9);
    });
    // A coffee machine front: buttons, a lit panel and the cup slot.
    cell('coffee', (w, h) => {
      fill('#2c2a28', 0, 0, w, h);
      fill('#e8e4dc', 6, 8, w - 12, 34);
      for (let k = 0; k < 4; k++) ellipse(['#c8a070', '#8a5a3a', '#f4f0e8', '#3a2a1a'][k], 14 + (k % 2) * 26, 18 + Math.floor(k / 2) * 14, 7, 5);
      fill('#101010', 12, 60, w - 24, 46);
      ellipse('#f0f0ea', 32, 100, 10, 4);
      fill('#f0f0ea', 23, 86, 18, 14);
      fill('#f2c230', 6, 48, w - 12, 5);
    });
    // A wooden price board of teas, per 100 g.
    cell('board', (w, h) => {
      fill('#6a4a30', 0, 0, w, h);
      fill('#f4ecd8', 5, 5, w - 10, h - 10);
      fill('#2f5a3a', 5, 5, w - 10, 24);
      text('お茶', w / 2, 18, 16, '#f4ecd8', 900);
      ['煎茶', '玉露', '番茶', '抹茶'].forEach((s, i) => {
        text(s, 34, 44 + i * 21, 15, '#1e1a18', 900);
        text(['800', '1500', '500', '1200'][i], 92, 44 + i * 21, 14, '#9a2a22', 800);
      });
    });
    // Hanging cards: recommended, freshly baked, new tea, seasonal flowers.
    cell('pop', (w, h) => {
      retailPopWords.forEach((s, i) => {
        const x = (i % 2) * 64,
          y = Math.floor(i / 2) * 64;
        fill(['#f2c230', '#fbf2e0', '#2f5a3a', '#f8e0e8'][i], x + 1, y + 1, 62, 62);
        fill(['#d8282e', '#c0322a', '#e8dcc0', '#c8406a'][i], x + 4, y + 4, 56, 4);
        text(s, x + 32, y + 34, s.length > 3 ? 13 : 16, ['#1e1a18', '#5a2a12', '#f4ecd8', '#5a1a2a'][i], 900);
      });
    });
    // Shelf labels for the bookshops.
    cell('labels', (w, h) => {
      retailLabelWords.forEach((s, i) => {
        const x = (i % 4) * 64,
          y = Math.floor(i / 4) * 64;
        fill('#fbf8f0', x + 2, y + 14, 60, 36);
        c.strokeStyle = '#3a3a3a';
        c.lineWidth = 2;
        c.strokeRect(x + 4, y + 16, 56, 32);
        text(s, x + 32, y + 33, 20, '#1e1a18', 900);
      });
    });
    cell('mat', (w, h) => {
      fill('#3a3a3a', 0, 0, w, h);
      for (let y = 4; y < h - 4; y += 4) fill('#555555', 4, y, w - 8, 2);
    });
    // Shelf edges: price strips with tags; the last quarter is one bread card.
    cell('rails', (w, h) => {
      fill('#ffffff', 0, 0, w * 0.75, h);
      for (let x = 4; x < w * 0.75 - 20; x += 22 + rnd() * 18) {
        fill('#fffef6', x, 14, 18, 36);
        fill(pick(['#d8282e', '#f2c230', '#20242a']), x + 2, 20, 14, 6);
        fill('#20242a88', x + 3, 32, 10, 4);
      }
      fill('#fbfaf6', w * 0.75, 0, w * 0.25, h);
      fill('#c0322a', w * 0.75 + 4, 8, w * 0.25 - 8, 10);
      text('¥220', w * 0.875, 42, 16, '#1e1a18', 800);
    });
  });
}
// Indoors under a ceiling, the furniture casts no sun shadow and stays out
// of the street reflections.
function retailMaterials() {
  const sheet = retailSheet();
  material('retailAtlas', sheet, { alphaTest: 0.5 });
  material('retailLit', sheet, { alphaTest: 0.5, emissive: 0xffffff, emissiveMap: sheet, emissiveIntensity: 0.5 });
  materials.retailAtlas.userData.noShadow = materials.retailLit.userData.noShadow = true;
}
// Fridges, cases and screens glow a little by day and brightly at night.
function retailLights(n) {
  materials.retailLit.emissiveIntensity = [0.55, 0.75, 1.0][n];
}
