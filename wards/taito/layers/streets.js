// Detailed fixtures are streamed in a shorter radius than the city skyline.
function wardTree(x, z, h) {
  // Only the two pairs in the Kaminarimon landmark frame.
  if ((Math.abs(x) === 10.36 && z === 7.85) || (Math.abs(x) === 10.1 && z === -5.4))
    return gateTree(x, z, h);
  // Trees planted in paving stand in a pit under a grate.
  const [u, v] = world(x, z);
  if (typeof edgeTreePit === 'function' && (pavedPath(u, v) || (u > 150 && u < 420 && v < 10 && v > -320))) edgeTreePit(x, z);
  if (typeof growTree === 'function') return growTree(x, z, h);

  const rnd = random(Math.abs(x * 321 + z * 123) | 0),
    angle = PI * rnd();
  const tint = [0xf5f3bf, 0xcde7ae, 0xf8eece, 0xdce6c8][Math.floor(4 * rnd())];
  pole(x, -0.085, z, h * 0.023, h * 0.53, 0x998475, 8, h * 0.008, 'bark_willow_02');
  for (let i = 0; i < 3; i++)
    at(x, z, angle + (i * PI) / 3, () => {
      wall(0.016 * h, -0.045, 0, h * (0.92 + 0.14 * rnd()), h, tint, 'leaves');
    });
}
function buildingDetail(w, h, first, floors, f, seed, shop) {
  const left = -w * 0.5 + 0.19,
    edge = seed % 2 ? 0x918b82 : 0xbab9b1;
  if (w > 5) {
    // On a shop wall the downpipe starts above the beam, clear of the door.
    const foot = shop ? first + 0.11 : -0.04;
    pole(left, foot, 0.09, 0.063, h - 0.15 - foot, edge, 6);
    for (let y = foot + 1.04; y < h - 0.18; y += 3.2) box(left, y, 0.065, 0.167, 0.048, 0.18, dark);
  }
  // Shop walls get a built front per bay from shopFrontBay (shop-fronts.js).
  if (!shop) {
    box(0, 0.03, 0.064, w, 0.24, 0.13, 0x777876);
    if (w > 4.5 && seed % 3 === 1) {
      box(left + 0.58, 0.22, 0.23, 1, 0.63, 0.42, 0xd3cfc6);
      wall(left + 0.56, 0.25, 0.447, 0.9, 0.55, white, 'compressor');
    }
  }
  const balcony = [1, 3, 5].includes(f) && w > 5;
  for (let i = 1; i < floors; i++) {
    const y = first + ((i - 1) * (h - first)) / (floors - 1);
    box(0, y - 0.075, 0.065, w, 0.15, balcony ? 0.77 : 0.24, edge);
    if (balcony) {
      box(0, y + 0.88, 0.47, w, 0.055, 0.055, dark);
      wall(0, y, 0.47, w, 0.88, 0xbbbdba, 'rails', Math.round(w / 0.65), 1);
      for (let side of [-1, 1]) box(side * (w * 0.5 - 0.05), y, 0.21, 0.065, 0.925, 0.53, edge);
    }
  }
  if (typeof wallClutter === 'function') wallClutter(w, h, first, floors, f, seed, shop);
  if (shop) shopBayDetail(w, first, seed);
  else if (typeof houseFront === 'function') houseFront(w, h, first, floors, f, seed);
}
function streetDetail(len, w, k, y) {
  if (len < 6) return;
  const x = Math.min(len * 0.18, 7);
  floor(-x, y + 0.003, 0.19 * w, 0.74, 0.74, white, 'cover', 0.74);
  // Kerbs, gutter bands and lane gutters (streets-edge.js); grates and kerb
  // joints follow in the detail layer.
  if (typeof edgeStreet === 'function') edgeStreet(len, w, k, y);
  for (let s of [-1, 1]) {
    const curb = s * (w / 2 + 0.14);
    if (k >= 2 && len > 14) {
      if (typeof edgeStreet !== 'function') box(0, -0.031, curb, len - 10, 0.108, 0.23, 0xbeb8ac);
      floor(0, -0.018, curb + s * 0.75, len - 10, 0.304, white, 'tactile', 0.304);
      if (k > 2 && len > 24 && typeof roadsPaint !== 'function')
        floor(-len / 2 + 8.46, y + 0.009, s * w * 0.244, 0.32, w * 0.46, 0xd7d6cc, 'lane');
    }
    if (typeof edgeStreet !== 'function')
      for (let j = 4 - len / 2; j < len / 2 - 1; j += 16)
        floor(j, y + 0.004, s * (w * 0.5 - 0.22), 0.76, 0.36, white, 'drain', 0.76);
  }
}
function streetSurfaces() {
  surface('cloth', textures.dirty_concrete, 0.89);
  material(
    'rails',
    paint(256, 256, (c) => {
      c.fillStyle = '#363431';
      for (let x = 0; x < 256; x += 32) {
        c.fillRect(x, 0, 6, 256);
        c.fillStyle = '#858688';
        c.fillRect(x, 0, 2, 256);
        c.fillStyle = '#363431';
      }
      c.fillRect(0, 232, 256, 8);
    }),
    { alphaTest: 0.51 },
  );
  material(
    'drain',
    paint(128, 128, (c) => {
      c.fillStyle = '#575452';
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#211f20';
      for (let j = 4; j < 126; j += 8) c.fillRect(j, 2, 4, 55);
    }),
  );
  material(
    'tactile',
    paint(128, 128, (c) => {
      c.fillStyle = '#c49338';
      c.fillRect(0, 0, 128, 128);
      for (let j = 8; j < 128; j += 28) {
        for (const [a, col] of [
          [5, '#967635'],
          [2, '#f4c452'],
          [0, '#ffe597'],
        ]) {
          c.fillStyle = col;
          c.fillRect(7, j + a, 114, a === 0 ? 3 : 14);
        }
      }
    }),
  );
  for (const k of ['cover', 'compressor', 'wheel']) {
    const wheel = k === 'wheel',
      fan = k === 'compressor';
    material(
      k,
      paint(256, 256, (c) => {
        c.translate(128, 128);
        if (fan) {
          c.fillStyle = '#d6d0c6';
          c.fillRect(-128, -128, 256, 256);
          c.scale(0.59, 0.96);
          c.translate(-58, 0);
        }
        const disk = (r, col) => {
          c.fillStyle = col;
          c.beginPath();
          c.arc(0, 0, r, 0, 2 * PI);
          c.fill();
        };
        disk(127, '#131214');
        disk(120, '#3b3a3b');
        disk(116, '#242424');
        if (wheel) {
          disk(90, '#151516');
          disk(78, '#949596');
          disk(69, '#242529');
        }
        const n = wheel ? 12 : fan ? 33 : 42;
        for (let j = 0; j < n; j++) {
          c.rotate((2 * PI) / n);
          c.fillStyle = wheel || fan ? '#c2c3c4' : '#71716f';
          if (wheel) c.fillRect(-7, 12, 14, 64);
          else if (fan) c.fillRect(0, 15, 3, 101);
          else for (let v = 38; v < 111; v += 16) c.fillRect(-3, v, 6, 10);
        }
        for (let r of fan ? [39, 62, 83, 105] : [31, 85, 110]) {
          c.strokeStyle = wheel ? '#616165' : '#82817c';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(0, 0, r, 0, 2 * PI);
          c.stroke();
        }
        disk(24, fan || wheel ? '#c3c0bd' : '#4d4c4a');
      }),
      { alphaTest: 0.5 },
    );
  }
  surface('automotive', null, 0.23, { metalness: 0.39 });
}
// Successive rings follow the bumper, bonnet, glazing and roof.
function vehicle(paint, cab, k) {
  const wagon = k % 3 === 0;
  const sections = [
    [-2.02, 2.01, 0.72, 0.16],
    [-2.09, 2.1, 0.84, 0.34],
    [-2.05, 2.06, 0.86, 0.61],
    [-1.92, 1.92, 0.84, 0.78],
    [wagon ? -1.87 : -1.57, 1.27, 0.81, 0.89],
    [wagon ? -1.66 : -0.95, 0.6, 0.692, wagon ? 1.54 : 1.395],
    [wagon ? -1.49 : -0.83, 0.45, 0.62, wagon ? 1.61 : 1.46],
  ];
  for (const s of [-1, 1])
    at(0, 0, s < 0 ? PI : 0, () => {
      const ring = (j, f, t = 1) => {
        const [a, b, r, y] = sections[j];
        return pos(s * (a + (b - a) * f), y, r * t);
      };
      for (let i = 0; i < 6; i++) {
        const key = i === 4 ? 'window' : 'automotive',
          col = i === 4 ? 0x354354 : paint;
        quad(ring(i, 0), ring(i, 1), ring(i + 1, 1), ring(i + 1, 0), col, key);
        const edge = s === 1 ? 1 : 0;
        quad(ring(i, edge), ring(i, edge, -1), ring(i + 1, edge, -1), ring(i + 1, edge), col, key);
      }
      for (const f of [0, 0.5, 0.976])
        quad(
          ring(4, f, 1.01),
          ring(4, f + 0.024, 1.01),
          ring(5, f + 0.024, 1.01),
          ring(5, f, 1.01),
          f === 0.5 ? dark : paint,
          'automotive',
        );
      for (const n of [-1, 1]) {
        wall(n * 1.34, 0.008, 0.875, 0.69, 0.69, white, 'wheel');
        for (let i = 0; i < 14; i++) {
          const rim = (j, d) =>
            pos(n * 1.34 + 0.337 * Math.cos((j * PI) / 7), 0.353 + 0.337 * Math.sin((j * PI) / 7), d);
          quad(rim(i, 0.68), rim(i, 0.872), rim(i + 1, 0.872), rim(i + 1, 0.68), 0x18171a);
        }
        box(n * 0.92, 0.656, 0.856, 0.018, 0.168, 0.012, dark);
        box(2.067, 0.648, n * 0.59, 0.052, 0.031, 0.397, 0x999999);
        box(2.105, 0.556, n * 0.778, 0.027, 0.075, 0.049, 0xee8e34);
        box(n * 0.63, 0.77, 0.86, 0.19, 0.035, 0.041, 0xd3d3d4);
        box(
          2.06,
          0.535,
          n * 0.575,
          0.071,
          0.135,
          0.39,
          s === 1 ? cream : 0xaa1711,
          s === 1 ? 'glow' : 'automotive',
        );
      }
      for (let line = 0; line < 3; line++) box(2.084, 0.559 + 0.045 * line, 0, 0.035, 0.027, 0.724, dark);
      box(2.1, 0.33, 0, 0.037, 0.18, 0.97, dark);
      for (let line = 0; line < 3; line++) box(2.122, 0.36 + 0.024 * line, 0, 0.016, 0.008, 0.88, 0x6e6e6e);
      box(2.104, 0.243, 0, 0.038, 0.021, 1.51, 0xbcbcbb);
      box(2.126, 0.32, 0, 0.032, 0.164, 0.33, cream);
      box(s * 1.03, 0.95, 0.92, 0.204, 0.115, 0.23, paint, 'automotive');
    });
  const [a, b, r, y] = sections[6];
  floor((a + b) * 0.5, y, 0, b - a, 2 * r, paint, 'automotive');
  if (cab) box(0, y, 0, 0.5, 0.13, 0.31, cream, 'glow');
}
