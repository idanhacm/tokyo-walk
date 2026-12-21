// One distinctive, walkable tea stall on Nakamise.
// Bay: west side (s = -1), index i = 9 of the Nakamise loop in landmarks(),
// local z = -61 in the gate frame (origin -24.3, -52, rotated 0.076 rad),
// about 9 m north of the Nakamise map stop. Local axes as in stall(): +z faces
// the lane, x runs across the 5 m frontage, the back wall is at z = -3.87.
// All shapes, signage and packaging are original and generic: no brands.
// Assets: procedural geometry and canvas signs only, no new image files.
// The kettle on the tasting counter is inspectable (tests/tea-kettle/).
function teaStall() {
  if (typeof photoWall==='function') photoWall();
  const k = 5; // the tea category in stall() signage
  const timber = 0x5b2f1c,
    lacquer = 0x2b1a14,
    indigo = 0x26384f,
    tin = 0x9aa3a6,
    clay = 0x8e5a3a,
    paper = 0xe9dcc0;
  sign('teaNoren', '御茶處', '#26384f', '#efe6cf', true);
  sign('teaTag', '煎茶', '#efe6cf', '#3b4a2c');
  luminaire(-1.6, -1.2, 0.62, 2.7);
  luminaire(1.2, -2.4, 0.5, 2.8);

  // Shell: back wall, side walls, roof and fascia as in the other bays.
  box(0, 0, -3.87, 5, 3.8, 0.18, timber);
  obstacle(0, -3.87, 5, 0.22);
  for (const s of [-1, 1]) {
    box(s * 2.46, 0, -2, 0.09, 3.4, 4, 0xb68b65, 'weathered_brown_planks');
    obstacle(s * 2.46, -2, 0.13, 4);
    box(s * 2.35, 0, 0.15, 0.17, 3.55, 0.2, red);
    obstacle(s * 2.35, 0.15, 0.17, 0.2); // outer post, solid timber (tests/tea-doorway)
  }
  box(0, 3.14, -1.58, 5, 0.24, 5.85, timber);
  nakamiseRoof();
  box(0, 3.39, -1.55, 5, 0.22, 6.08, jade);
  wall(0, 3.68, 1.27, 4.54, 1.06, white, 'sign' + 'お茶');
  box(0, 3.58, 1.12, 4.78, 1.27, 0.27, wood);

  // Recessed threshold: the floor steps up one low timber sill set 0.45 m
  // back from the fascia, with a dark entry mat inside it.
  box(0, 0, -0.3, 4.75, 0.05, 0.12, lacquer);
  floor(0, 0.051, -2.1, 4.7, 3.55, 0xa58a68, 'weathered_brown_planks', 2);
  floor(0, 0.053, -0.75, 1.3, 0.7, 0x3a3029);
  // Recess lintel and posts that frame the opening.
  box(0, 2.42, -0.26, 4.7, 0.16, 0.22, lacquer);
  for (const s of [-1, 1]) {
    box(s * 1.1, 0, -0.26, 0.14, 2.42, 0.14, lacquer);
    obstacle(s * 1.1, -0.26, 0.14, 0.14); // the curtain between them stays passable
  }

  // Fabric curtain (noren) with real thickness: three hanging panels with a
  // split in the middle, a rolled hem and a pole. Walk through the split.
  pole(0, 2.32, -0.18, 0.025, 0.04, dark, 6);
  box(0, 2.31, -0.18, 2.3, 0.05, 0.05, wood);
  for (const [x, w] of [
    [-0.74, 0.64],
    [0.74, 0.64],
  ]) {
    box(x, 1.55, -0.18, w, 0.76, 0.022, indigo);
    at(x, -0.168, 0, () => wall(0, 1.6, 0, w * 0.9, 0.66, white, 'signteaNoren'));
    box(x, 1.535, -0.18, w + 0.01, 0.035, 0.04, 0x1b2638); // rolled hem
  }

  // Left: a long tasting counter with a lacquer tray, cups and a kettle.
  box(-1.62, 0, -1.6, 1.38, 0.9, 2.2, timber);
  box(-1.62, 0.9, -1.6, 1.46, 0.06, 2.3, 0xc99b67);
  obstacle(-1.62, -1.6, 1.42, 2.26);
  box(-1.5, 0.96, -1.2, 0.62, 0.025, 0.38, lacquer);
  for (let n = 0; n < 4; n++) pole(-1.72 + (n % 2) * 0.22, 0.985, -1.3 + Math.floor(n / 2) * 0.18, 0.04, 0.06, cream, 10, 0.034);
  teaTray('home', -1.14, -.79, .96, -PI/2);
  tastingSet(-1.6, -2.15); // see iron-kettle.js
  wall(-1.62, 0.18, -0.48, 1.28, 0.58, white, 'signteaTag');

  // Right: two shelf units with different objects.
  // (1) Tall tea tins in rows on a stepped shelf.
  const rnd = random(7741);
  box(2.36, 0, -1.25, 0.06, 2.1, 1.5, timber); // back board
  for (const z of [-2.0, -0.5]) box(1.9, 0, z, 0.9, 2.1, 0.05, timber); // end boards
  obstacle(1.95, -1.25, 0.94, 1.54);
  for (let row = 0; row < 3; row++) {
    const y = 0.75 + row * 0.5;
    box(1.75, y - 0.03, -1.25, 0.6, 0.03, 1.46, wood);
    for (let n = 0; n < 5; n++) {
      const z = -1.85 + n * 0.29,
        h = 0.2 + rnd() * 0.06;
      pole(1.68, y, z, 0.075, h, [tin, 0x3c5a3a, 0x7b2d26][(n + row) % 3], 12);
      pole(1.68, y + h, z, 0.079, 0.03, 0xc8ad6a, 12); // lid
      box(1.6, y + h * 0.29, z, 0.012, h * 0.56, 0.09, paper);
      at(1.593,z,PI/2,()=>wall(0,y+h*.31,0,.074,h*.51,white,'signvお茶'));
      pole(1.68,y+.009,z,.076,.012,0xa48954,12);
    }
  }
  // (2) Low display: a large glazed storage jar, a scale pan and boxed sets.
  box(1.6, 0, -3.1, 1.6, 0.55, 0.62, timber);
  obstacle(1.6, -3.1, 1.64, 0.66);
  pole(1.05, 0.55, -3.1, 0.2, 0.42, clay, 14, 0.13);
  pole(1.05, 0.97, -3.1, 0.14, 0.05, 0x5c3a25, 14);
  pole(1.6, 0.55, -3.05, 0.015, 0.28, gold, 6);
  pole(1.6, 0.83, -3.05, 0.12, 0.015, gold, 14);
  for (let n = 0; n < 3; n++) {
    box(2.05, 0.55 + n * 0.09, -3.1, 0.44, 0.085, 0.3, [0x51633d, paper, 0x7b2d26][n]);
    box(2.05, 0.55 + n * 0.09 + 0.03, -2.948, 0.44, 0.025, 0.004, gold);
  }

  // Back wall: open shelving of tea bags and a hanging scroll-like panel.
  for (let j = 0; j < 3; j++) {
    box(-0.2, 0.75 + j * 0.62, -3.6, 2.8, 0.05, 0.42, wood);
    for (let n = 0; n < 7; n++)
      box(-1.4 + n * 0.4, 0.8 + j * 0.62, -3.62, 0.24, 0.28 + ((n + j) % 3) * 0.04, 0.12, [paper, 0x6f7f45, 0xbfa36a][(n + j) % 3]);
  }
  obstacle(-0.2, -3.6, 2.8, 0.46);
  at(0.95, -3.775, 0, () => wall(0, 2.55, 0, 0.5, 0.6, white, 'signvお茶'));

  // The kettle can be inspected only from inside the stall: standing on the
  // open side of the tasting counter (local +x), within 2.2 m and facing it.
  const [kx, kz] = world(-1.6, -2.15),
    [fx, fz] = world(-0.6, -2.15);
  inspectable({
    x: kx,
    z: kz,
    nx: fx - kx,
    nz: fz - kz,
    range: 2.2,
    label: 'kettle',
    title: '鉄瓶 · Iron kettle',
    text:
      'A cast-iron kettle keeps water just below the boil for the tasting tray. In this fictional stall ' +
      'the water rests a moment in the cups before the green tea is poured, because cooler water keeps ' +
      'it from turning bitter. Each cup gets a short pour in turn so all four taste the same.',
  });

  // Paper lantern and ceiling lights, as on the other bays.
  paperLight(-1.88, 2.69, 0.84, k, 0.255);
  for (const x of [-0.8, 0.8]) {
    pole(x, 2.866, -1.6, 0.101, 0.18, dark, 8);
    pole(x, 2.843, -1.6, 0.084, 0.031, cream, 8, 0.084, 'glow');
  }
}
