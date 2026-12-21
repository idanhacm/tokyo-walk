// Original interpretation of a stone tōrō. Visual guide for the proportions,
// lotus collars and swept corners: Michael Gunther, Asakusa b048 (2000,
// Wikimedia Commons, CC BY-SA 4.0). Keep the game's existing rows and spacing.
function courtLantern(...args) {
  return cityPart('Lamp', () => drawCourtLantern(...args));
}
function drawCourtLantern() {
  const granite = 0xbeb8ac, edge = 0xc2bbb1, shade = 0x8a8881, recess = 0x777876;
  const point = (a, y, r) => pos(Math.sin(a) * r, y, Math.cos(a) * r);
  const [x, z] = world(0, 0);
  // Join successive courses, including the undersides of overhangs.
  function courses(n, rings) {
    // Wrap the grain continuously around each shaft. Offset the cuts so
    // adjacent lanterns don't have matching stains at eye level.
    const width = (n === 6 ? 2 : 1) / n;
    for (let i = 0; i < n; i++) {
      const a = (2 * PI * i) / n, b = (2 * PI * (i + 1)) / n;
      let v = z * 0.29;
      for (let j = 1; j < rings.length; j++) {
        const [y, r] = rings[j - 1], [Y, R, tint] = rings[j];
        const height = Math.hypot(Y - y, R - r) / 1.85;
        quad(point(a, y, r), point(b, y, r), point(b, Y, R), point(a, Y, R),
          finishSurface(tint)[1], 'stone', width, height, x * 0.21 + i * width, v);
        v += height;
      }
    }
  }
  // The hexagonal plinth also supplies contact shade on the paving.
  const foot = [];
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3;
    foot.push(...world(0.86 * Math.sin(a), 0.86 * Math.cos(a)));
  }
  block(foot);
  courses(6, [
    [0, 0.86], [0.19, 0.86, shade], [0.215, 0.83, edge], [0.215, 0.66, granite],
    [0.25, 0.64, recess], [0.55, 0.64, granite], [0.58, 0.67, shade], [0.62, 0.67, edge], [0.62, 0.5, granite],
  ]);
  courses(16, [
    [0.62, 0.51], [0.77, 0.47, shade], [0.84, 0.38, granite], [0.88, 0.38, edge],
    [0.91, 0.275, shade], [1.59, 0.263, granite], [1.62, 0.31, recess], [1.65, 0.33, edge],
    [1.75, 0.33, granite], [1.78, 0.3, edge], [1.8, 0.26, shade], [2.49, 0.25, granite],
    [2.52, 0.3, recess], [2.58, 0.32, granite], [2.65, 0.45, shade], [2.81, 0.51, shade],
  ]);
  // Opposed rows of pointed petals. Tuck their tips into the shaft.
  for (let i = 0; i < 12; i++)
    at(0, 0, i * PI / 6, () => {
      for (const [y, sign] of [[0.62, 1], [2.81, -1]]) {
        const petal = (x, h, r) => pos(x, y + sign * h, r);
        const root = petal(0, 0, 0.528), lip = petal(0, 0.055, 0.557),
          mid = petal(0, 0.14, 0.525), tip = petal(0, 0.248, 0.302);
        for (const s of [-1, 1]) {
          const base = petal(s * 0.085, 0, 0.49), side = petal(s * 0.124, 0.055, 0.463),
            shoulder = petal(s * 0.102, 0.14, 0.423);
          quad(root, base, side, lip, shade);
          quad(lip, side, shoulder, mid, granite);
          quad(mid, shoulder, tip, tip, edge);
        }
      }
    });
  courses(6, [
    [2.81, 0.49], [2.81, 0.63, recess], [2.86, 0.63, edge], [2.88, 0.6, recess],
    [3.01, 0.6, granite], [3.035, 0.63, shade], [3.08, 0.63, edge], [3.13, 0.43, granite],
  ]);
  // Six pierced faces. Set the light back inside the stone reveal.
  luminaire(0, 0, 0.78, 3.49);
  for (let i = 0; i < 6; i++)
    at(0, 0, (i + 0.5) * PI / 3, () => {
      const face = 0.43 * Math.cos(PI / 6);
      const ring = (a, r, z) => pos(r * Math.cos(a), 3.49 + r * Math.sin(a), z);
      const rim = (a) => pos(0.215 * clamp(Math.SQRT2 * Math.cos(a), -1, 1),
        3.49 + 0.36 * clamp(Math.SQRT2 * Math.sin(a), -1, 1), face);
      for (let j = 0; j < 16; j++) {
        const a = j * PI / 8, b = (j + 1) * PI / 8;
        quad(rim(a), rim(b), ring(b, 0.18, face), ring(a, 0.18, face), granite);
        quad(ring(a, 0.18, face), ring(b, 0.18, face),
          ring(b, 0.154, face - 0.026), ring(a, 0.154, face - 0.026), edge);
        quad(ring(a, 0.154, face - 0.026), ring(b, 0.154, face - 0.026),
          ring(b, 0.154, 0.29), ring(a, 0.154, 0.29), shade);
      }
      wall(0, 3.33, 0.29, 0.32, 0.32, 0xc8baa1, 'courtPaper');
      for (const s of [-1, 1]) box(s * 0.052, 3.34, 0.31, 0.017, 0.3, 0.02, dark);
    });
  // Lift the corners of each roof facet more than the centre of its drip edge.
  const roof = [
    [0.43, 3.85, 0], [0.78, 3.91, 0.13, recess], [0.83, 3.96, 0.15, shade],
    [0.83, 4, 0.15, edge], [0.8, 4.02, 0.15, shade], [0.81, 4.06, 0.15, granite],
    [0.61, 4.11, 0.052, granite], [0.41, 4.25, 0.015, granite], [0.17, 4.35, 0, granite],
  ];
  for (let i = 0; i < 6; i++)
    at(0, 0, (i + 0.5) * PI / 3, () => {
      const eave = (t, [r, y, lift]) => pos(t * r / 2, y + lift * t * t, r * Math.cos(PI / 6));
      for (let j = 1; j < roof.length; j++) {
        const a = roof[j - 1], b = roof[j];
        for (let t = -1; t < 1; t += 0.5)
          quad(eave(t, a), eave(t + 0.5, a), eave(t + 0.5, b), eave(t, b), b[3]);
      }
    });
  courses(12, [
    [4.33, 0.177], [4.4, 0.19, shade], [4.43, 0.235, recess], [4.5, 0.235, granite],
    [4.52, 0.16, edge], [4.59, 0.207, shade], [4.7, 0.21, granite], [4.79, 0.17, granite],
    [4.87, 0.07, granite], [5, 0, edge],
  ]);
}
