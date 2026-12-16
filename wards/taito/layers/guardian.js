// Fine hexagonal wire behind the posts. One repeat contains two cells.
// Filter the coverage with distance instead of drawing subpixel rods.
function gateWire() {
  const net = paint(64, 96, (c) => {
    c.strokeStyle = '#42362c';
    c.lineWidth = 2.4;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    for (const x of [0, 64]) {
      c.moveTo(x, -1);
      c.lineTo(x, 16);
      c.lineTo(32, 32);
      c.lineTo(32, 64);
      c.lineTo(x, 80);
      c.lineTo(x, 97);
    }
    c.stroke();
  });
  material('gateWire', net, { transparent: true, depthWrite: false, side: T.FrontSide });
  materials.gateWire.userData.noShadow = true;
}

// Low relief keyed to the two original square panels. Centres and radii
// are fractions of the painting measured from its top left, lift in local units.
// Keep the drums and wind bag behind the faces, fists and forward knees.
function guardianBay(span, h, side) {
  const bottom = 1.7, top = h - 2.51;
  const height = top - bottom, width = Math.min(height * 1.06, span - 0.85);
  const thunder = side < 0;
  const forms = thunder ? [
    [0.51, 0.38, 0.34, 0.34, 0.41], [0.51, 0.23, 0.145, 0.18, 0.55],
    [0.19, 0.19, 0.13, 0.15, 0.39], [0.66, 0.48, 0.16, 0.17, 0.56],
    [0.30, 0.64, 0.19, 0.23, 0.53], [0.67, 0.69, 0.20, 0.22, 0.36],
  ] : [
    [0.55, 0.23, 0.38, 0.23, 0.32], [0.5, 0.41, 0.31, 0.29, 0.42],
    [0.49, 0.24, 0.15, 0.18, 0.56], [0.26, 0.35, 0.14, 0.16, 0.48],
    [0.64, 0.38, 0.15, 0.16, 0.56], [0.38, 0.65, 0.21, 0.22, 0.55],
    [0.69, 0.68, 0.19, 0.22, 0.36],
  ];
  forms.push([0.5, 0.61, 0.40, 0.21, 0.42], [0.50, 0.91, 0.41, 0.14, 0.38]);
  const g = buf(thunder ? 'guardian0' : 'guardian1'), n = 40;
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const u = i / n, v = j / n;
      let depth = 0;
      for (const [x, y, rx, ry, lift] of forms) {
        const r = ((u - x) / rx) ** 2 + ((1 - v - y) / ry) ** 2;
        if (r < 1) depth = Math.max(depth, lift * (1 - r) ** 2);
      }
      const k = g.p.length / 3;
      // A shallow convex ground carries the robe between the higher forms.
      const ground = Math.sin(PI * u) * Math.sin(PI * v);
      const z = 1.12 + 0.27 * ground + 0.55 * depth;
      g.p.push(...pos((u - 0.5) * width, bottom + v * height, z));
      g.u.push(u, v);
      const shade = 0.54 + 0.35 * ground + 0.64 * depth;
      g.c.push(shade, shade, shade);
      if (i && j) g.i.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
    }

  // Timber returns, recessed sill and a blackened metal frame for the net.
  const opening = span - 0.72, jamb = (span - width) / 2 + 0.02;
  for (const end of [-1, 1]) {
    box(end * (span - jamb) / 2, bottom, 1.46, jamb, height, 1.06, wood);
    box(end * (width / 2 + 0.03), bottom, 2, 0.105, height, 0.055, red);
    box(end * opening / 2, bottom, 2.04, 0.082, height, 0.09, dark);
    for (let j = 0; j <= 4; j++)
      box(end * opening / 2, bottom + 0.06 + j * (height - 0.15) / 4, 2.09, 0.026, 0.026, 0.018, gold);
  }
  for (const y of [bottom - 0.07, top]) {
    box(0, y, 1.49, span, 0.07, 1.08, wood);
    box(0, y, 2.04, opening + 0.082, 0.07, 0.09, dark);
  }
  wall(0, bottom, 2.04, opening, height, white, 'gateWire', opening / 0.078, height / 0.13);
}
