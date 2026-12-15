// Hōzōmon, looking back from the courtyard. The temple lists 4.5 × 1.5 m
// for the sandals. Original fibre pattern and a generic dedication.
function strawSheet() {
  return paint(512, 512, c => {
    const r = random(341);
    for (let i = 0; i < 8; i++) {
      const y = i * 64, g = c.createLinearGradient(0, y, 0, y + 64);
      g.addColorStop(0, '#71472c');
      g.addColorStop(0.19, '#c29762');
      g.addColorStop(0.58, '#ffe3b0');
      g.addColorStop(0.91, '#d9af78');
      g.addColorStop(1, '#885636');
      c.fillStyle = g;
      c.fillRect(0, y, 512, 64);
    }
    for (let i = 0; i < 1800; i++) {
      const x = r() * 560 - 170, y = r() * 512;
      c.strokeStyle = r() < 0.48 ? '#fff3c455' : '#4b260c55';
      c.lineWidth = 0.5 + r() * 2;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 80, y + r() * 12 - 6, x + 180, y + r() * 6 - 3);
      c.stroke();
    }
    c.fillStyle = '#ffe5ba';
    c.fillRect(390, 0, 122, 512);
    c.textAlign = 'center';
    c.fillStyle = '#36231c';
    for (const [i, ch] of [...'奉納大わらじ'].entries()) {
      c.font = 'bold ' + (i < 2 ? 48 : 78) + 'px serif';
      c.fillText(ch, 451, i < 2 ? 76 + i * 58 : 236 + (i - 2) * 78);
    }
  });
}

function warajiBay(span, side) {
  // Recess the boards and ties within the plinth. Bake contact shade into the back boards. Keep it independent of
  // the directional shadow map, which faces away from this wall.
  const boards = buf('lacquer'), tone = color(0xffd2bb);
  for (let i = 0; i <= 40; i++) {
    const y = 0.35 + i * 0.2;
    for (let j = 0; j <= 32; j++) {
      const x = span * (j / 32 - 0.5), a = Math.abs(x);
      const gap = Math.hypot(x, Math.max(0, Math.abs(y - 4.06) - 1.52));
      const shadow = 0.14 + 0.86 * clamp((gap - 0.65) / 0.46, 0, 1);
      const shade = shadow * (1 - 0.45 * Math.exp(-14 * Math.abs(a - 1.58)));
      const n = boards.p.length / 3;
      boards.p.push(...pos(x, y, 1.45));
      boards.c.push(tone.r * shade, tone.g * shade, tone.b * shade);
      boards.u.push(x / 2.3, y / 2.3);
      if (i && j) boards.i.push(n - 34, n - 33, n, n - 34, n, n - 1);
    }
  }
  box(0, 6.45, 1.49, span, 1.78, 0.12, cream);
  for (const x of [-2.38, -1.58, 1.58, 2.38])
    box(x, 0.36, 1.56, 0.18, 7.92, 0.21, red);
  for (const y of [0.37, 1.24, 4.52, 5.63, 6.53, 7.58, 8.13])
    box(0, y, 1.6, span, 0.28, 0.25, scarlet);
  for (const s of [-1, 1]) {
    box(s * 2.42, 0.4, 1.8, 0.25, 7.72, 0.25, scarlet);
    for (const y of [1.24, 5.63, 7.58]) {
      box(s * 2.42, y, 1.94, 0.39, 0.27, 0.05, dark);
      for (const x of [2.31, 2.53]) box(s * x, y + 0.1, 1.98, 0.06, 0.06, 0.04, gold);
    }
  }

  // Shared, smoothly shaded grid for the woven sole and bent cords.
  const g = buf('straw'), r = random(540 + side);
  function vertex(i, j, cols, p, u, v, shade) {
    const n = g.p.length / 3;
    g.p.push(...p);
    g.u.push(u, v);
    g.c.push(shade, shade, shade);
    if (i && j) g.i.push(n - cols - 2, n - cols - 1, n, n - cols - 2, n, n - 1);
  }
  // Roll each bundle around the edge, alternating which half crosses
  // the centre seam. Pinch the waist between rounded heel and toe.
  const profile = [-1, -0.97, -0.87, -0.68, -0.49, -0.09, 0, 0.09, 0.49, 0.68, 0.87, 0.97, 1];
  const edges = [];
  for (let i = 0; i <= 144; i++) {
    const t = i / 144, y = 2.04 + t * 4.14, fold = Math.sin(PI * (i % 3) / 3);
    const w = (0.742 - 0.068 * Math.sin(PI * t) ** 4) * Math.sqrt(1 - (2 * t - 1) ** 8);
    const ends = [];
    for (const [j, a] of profile.entries()) {
      const edge = Math.abs(a), bend = edge ** 14;
      const x = a * w + 0.014 * Math.sin(y * 4 + side);
      const tuck = Math.cos(PI * (i / 3 + a * 2)) * 0.014;
      const z = 1.89 + 0.018 * fold - 0.15 * bend - 0.17 * (t * 2 - 1) ** 32;
      const recess = edge === 0.68 ? 0.48 : edge === 0 ? 0.67 + fold * 0.3 : 1;
      const shade = recess * (0.76 + 0.42 * fold + r() * 0.13) * (1 - 0.62 * bend);
      const h = w ? y + tuck + r() * 0.009 : y, p = pos(x, h, z);
      vertex(i, j, profile.length - 1, p, 0.375 + a * 0.36, i / 24, shade);
      if (edge === 1) ends.push([p, pos(x * 0.74, h, 1.42)]);
    }
    edges.push(ends);
  }
  // Finish the continuous grid before adding the separate edge quads.
  for (let i = 1; i < edges.length; i++)
    for (const k of [0, 1])
      quad(...edges[i - 1][k], edges[i][k][1], edges[i][k][0], 0x947460, 'straw', 0.32, 1 / 24, 0, (i - 1) / 24);

  // Transport a ring along the cord. Three diagonal bands per turn
  // give the twist without modelling each fine strand at a distance.
  function cord(points, radius, twist = 3) {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    const path = curve.getPoints(5 * (points.length - 1));
    let across = new T.Vector3(0, 0, 1), length = 0;
    for (const [i, p] of path.entries()) {
      const tangent = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
      const up = tangent.clone().cross(across).normalize();
      across = up.clone().cross(tangent);
      if (i) length += p.distanceTo(path[i - 1]);
      for (let j = 0; j <= 10; j++) {
        const a = j * PI / 5;
        const q = p.clone().addScaledVector(across, radius * Math.cos(a)).addScaledVector(up, radius * Math.sin(a));
        vertex(i, j, 10, pos(q.x, q.y, q.z), 0.02 + j * 0.07,
          (length / (radius * 1.22) + twist * j / 10) / 8, 0.84 + (q.z - p.z) / radius * 0.32);
      }
    }
  }
  for (const s of [-1, 1]) {
    const rope = (path, radius, twist) => cord(path.map(([x, y, z]) => [s * x, y, z]), radius, twist);
    rope([[0, 2.19, 1.72], [0.05, 2.02, 1.96], [0.36, 2.24, 1.99], [0.52, 2.62, 1.99], [0.64, 3.02, 1.98],
      [0.67, 4.13, 1.96], [0.69, 5.25, 1.97], [0.56, 5.97, 1.94], [0.22, 6.33, 1.96],
      [-0.32, 6.42, 1.97 + s * 0.06], [-0.22, 6.21, 1.78], [0, 6.05, 1.56]], 0.069);
    rope([[0.48, 3.49, 1.96], [0.455, 4.42, 1.97], [0.47, 5.71, 1.98],
      [0.35, 6.23, 2.03], [0.06, 6.32, 1.88], [0, 6.59, 1.63]], 0.054);
    for (const y of [4.01, 5.21])
      rope([[0.55, y, 1.79], [0.57, y, 2.046], [0.77, y, 2.057], [0.83, y, 1.9], [0.64, y, 1.72]], 0.084, 0);
    // Frayed ends, bound just above the cut.
    for (let i = 0; i < 9; i++) {
      const a = i * 2 * PI / 9, x = s * 0.48 + 0.041 * Math.cos(a), z = 1.96 + 0.041 * Math.sin(a);
      const y = 3.45 + r() * 0.035;
      pole(x, y, z, 0.022, 3.65 - y, i % 2 ? 0xc39562 : 0xe3bb82, 5, 0.013, 'plaster');
      pole(x, y - 0.009, z, 0, 0.01, 0x956432, 5, 0.022, 'plaster');
    }
    pole(s * 0.48, 3.62, 1.96, 0.064, 0.065, 0xad7443, 10, 0.064, 'plaster');
  }
  box(0, 3.18, 1.933, 0.36, 1.76, 0.076, wood);
  quad(pos(-0.178, 3.19, 1.975), pos(0.178, 3.19, 1.975), pos(0.178, 4.93, 1.975),
    pos(-0.178, 4.93, 1.975), white, 'straw', 0.19, 0.96, 0.785, 0.02);
}
