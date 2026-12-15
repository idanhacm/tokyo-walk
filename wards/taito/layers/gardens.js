// Public realm along the pond, museum forecourt and river walk.
function gardenMaterials() {
  const randomValue = random(14);
  material(
    'mist',
    paint(256, 512, (c, w, h) => {
      for (let j = 0; j < 9200; j++) {
        const t = randomValue(),
          x = w * (0.5 + (randomValue() + randomValue() - 1) * (0.1 + 0.43 * t));
        c.fillStyle = j % 3 ? '#e2f9ff8f' : '#ffffffbd';
        c.fillRect(x, t * h, randomValue() * 3 + 1, randomValue() * 10 + 1);
      }
    }),
    { transparent: true, depthWrite: false, opacity: 0.72 },
  );
  surface(
    'masonry',
    paint(1024, 1024, (c) => {
      c.drawImage(textures.dirty_concrete.image, 0, 0, 1024, 1024);
      for (let j = 0; j < 16; j++)
        for (let i = -1; i < 8; i++) {
          const x = i * 128 + (j % 2) * 64;
          c.fillStyle = randomValue() < 0.5 ? '#b29e7b21' : '#fff0cf2b';
          c.fillRect(x, 64 * j, 128, 64);
          c.lineWidth = 2;
          c.strokeStyle = '#4a332640';
          c.strokeRect(x, 64 * j, 128, 64);
        }
    }),
    0.78,
  );
}
function jet(x, z, h) {
  for (let j = 0; j < 3; j++)
    at(x, z, (j * PI) / 3, () => wall(0, 0.035, 0, 0.7 + h * 0.21, h, white, 'mist'));
  for (let j = 0; j < 6; j++)
    at(x, z, (j * PI) / 3, () =>
      pole(0.077, 0.02, 0, 0.039, h * (0.55 + 0.24 * Math.sin(1 + j * 4)), 0xcedfe2, 5, 0.007, 'mist'),
    );
}
function museumWing(x, y, z, w, h) {
  wall(x, y, z, w, h, 0x596774, 'window');
  for (const s of [-1, 1]) {
    box(x + s * w * 0.51, y - 0.06, z, w * 0.082, h + 0.17, 0.32, 0xbeb8ac);
    box(x + s * w * 0.26, y, z + 0.04, 0.036, h, 0.065, dark);
  }
  box(x, y, z + 0.04, 0.078, h, 0.075, dark);
  for (let j = 0; j < 10; j++) {
    box(x, y + (h * j) / 10, z + 0.055, w, 0.058, 0.089, dark);
    if (j % 4 === 0) box(x, y + (h * j) / 10, z + 0.075, w + 0.29, 0.305, 0.411, 0xbeb8ac);
  }
}
function museumEntrance() {
  wall(0, 0.01, 20.04, 118, 15.99, 0xffefda, 'masonry', 15, 2);
  wall(0, 0.01, 26.056, 25, 17.99, 0xffefda, 'masonry', 3, 2);
  for (let i = -16; i <= 16; i++) museumWing(i * 3.36, 1.94, 20.27, 1.87, 11);
  for (let j = -2; j <= 2; j++) {
    museumWing(j * 4, 1.23, 26.48, 2.69, 9.93);
    box(j * 4, 1.26, 26.52, 2.8, 3.06, 0.19, 0x272322);
    wall(j * 4, 1.33, 26.635, 2.59, 2.92, white, 'door');
    luminaire(j * 4, 27, 0.76, 3.8);
  }
  for (const [z, w, h] of [
    [20.35, 119, 16],
    [26.55, 26, 18],
  ]) {
    for (let i = -1; i < 2; i++) box(0, h - 1.35 + i * 0.25, z, w, 0.185, 0.54 + i * 0.13, 0xbeb8ac);
    for (let i = -w / 2 + 0.6; i < w / 2; i += 1.25) box(i, h - 0.89, z + 0.38, 0.49, 0.4, 1.16, wood);
    box(0, 0.06, z, w, 0.85, 0.75, 0x8a8881);
  }
  for (let j = 0; j < 8; j++) box(0, 0, 27.2 + j * 0.39, 24, 0.16 * (8 - j), 0.415, 0xc9c1b4);
  obstacle(0, 28.55, 24, 3.28);
  for (let s of [-1, 1]) {
    for (let j = 0; j < 4; j++) box(s * 11.72, 0, 27.35 + j * 0.78, 0.55, 1.97 - j * 0.34, 0.83, 0xbeb8ac);
    lamp(s * 12.66, 30.12, true);
  }
}
function clippedHedge(x, z, w, d, h) {
  if (typeof hedgeMass === 'function') return hedgeMass(x, z, w, d, h);
  box(x, 0, z, w, 0.32, d, 0x898782);
  for (const a of [0, PI / 2])
    at(x, z, a, () => {
      const length = a ? d : w,
        depth = a ? w : d;
      for (let j = -1; j <= 1; j++)
        wall(0, 0.12, j * depth * 0.38, length, h, 0xbada91, 'shrub', Math.ceil(length / 1.15), 1);
    });
  floor(x, h * 0.8, z, w * 0.94, d * 0.94, 0x98ae74, 'grass_ground', 1.8);
  obstacle(x, z, w, d);
}
function waterfront() {
  const r = random(711);
  for (let i = 0; i < 48; i++)
    at(187 + i * 3.5, -22 - i * 5, 0.61, () => {
      floor(-0.59, 0.012, 0, 7.36, 6.13, 0xc7c1b9, 'paving', 4.9);
      box(3.24, -0.03, 0, 0.35, 0.186, 6.13, 0x8a8881);
      box(3.32, 0.92, 0, 0.103, 0.041, 6.12, 0x676a6a);
      for (let n = -5; n < 6; n++) box(3.3, 0.16, n * 0.542, 0.036, 0.988, 0.038, dark);
      if (i % 3 !== 0) clippedHedge(-3.28, 0.04, 1.04, 5.38, 0.72 + r() * 0.21);
    });
  for (let i = 0; i < 70; i++) {
    const a = (PI * 2 * i) / 70;
    const x = -2310 + 45 * Math.cos(a),
      z = -170 + 28 * Math.sin(a);
    if (!clear(x, z, 1) || nearRoad(x, z)) continue;
    if (i % 6 === 0) tree(x, z, 6 + r() * 4);
    else at(x, z, -a, () => clippedHedge(0, 0, 1.31, 2.46, 0.75 + r() * 0.5));
  }
}
function plazaGardens() {
  at(-1951, -692, 0.51, () => {
    for (let s of [-1, 1]) {
      for (let j = -3; j <= 3; j++) {
        clippedHedge(s * 15.7, j * 7, 1.42, 5, 0.75);
        if (j % 2 === 0) tree(s * 17.25, j * 7, 7.6);
      }
    }
  });
}
