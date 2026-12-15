// Join the five-metre bays along the ridge. The full gable is visible from
// the gates and across each break in the row, never between adjoining stalls.
function nakamiseRoof() {
  for (const s of [-1, 1]) {
    const eave = -1.7 + s * 2.9;
    quad(pos(-2.5, 3.62, eave), pos(2.5, 3.62, eave),
      pos(2.5, 4.32, -1.7), pos(-2.5, 4.32, -1.7), 0xb1d4cf, 'kawara', 2, 1);
    box(0, 3.57, eave, 5, 0.09, 0.095, jade);
  }
  box(0, 4.27, -1.7, 5, 0.13, 0.23, jade);
}

// Face out into the cross street. The existing plank wall is at z = 0.005.
// Include the projecting case and plinth in the wall's collision footprint.
function nakamiseEnd(side, kind, entrance) {
  obstacle(0, 0.025, 4, 0.26);
  const peak = -side * 0.3;
  for (const s of [-1, 1]) {
    const edge = peak + s * 2.9;
    quad(pos(peak, 3.41, 0.016), pos(edge, 3.41, 0.016),
      pos(edge, 3.62, 0.016), pos(peak, 4.32, 0.016), cream);
    quad(pos(peak, 4.17, 0.063), pos(edge, 3.47, 0.063),
      pos(edge, 3.64, 0.063), pos(peak, 4.34, 0.063), jade);
    quad(pos(peak, 4.34, 0.063), pos(edge, 3.64, 0.063),
      pos(edge, 3.64, -0.05), pos(peak, 4.34, -0.05), jade);
  }
  box(peak, 3.05, 0.03, 6.04, 0.39, 0.12, cream);
  for (const y of [3.02, 3.39]) box(peak, y, 0.08, 6.08, 0.065, 0.1, jade);

  // A shallow illuminated cabinet towards the lane. Align the projecting
  // shelf lips with the first three rows of the existing merchandise sheet.
  const x = -side * 0.73;
  const rows = [
    [0.25, 0.47, 0.7], [0.32, 0.51, 0.73], [0.27, 0.48, 0.72],
    [0.28, 0.5, 0.74], [0.34, 0.56, 0.77], [0.28, 0.47, 0.71],
  ][kind];
  const w = 2.04, top = 2.44, base = top - rows[2] * w;
  quad(pos(x - w / 2, base, 0.03), pos(x + w / 2, base, 0.03),
    pos(x + w / 2, top, 0.03), pos(x - w / 2, top, 0.03),
    0xd3c5b4, 'wares' + kind, 1, rows[2], 0, 1 - rows[2]);
  for (const r of rows) box(x, top - r * w - 0.025, 0.075, w, 0.05, 0.114, wood);
  for (const s of [-1, 1]) {
    box(x + s * 1.06, base - 0.065, 0.065, 0.09, top - base + 0.1, 0.15, wood);
    box(1.89 * s, 0.16, 0.04, 0.16, 2.88, 0.14, red);
  }
  for (const dx of [-1.04, 0, 1.04]) box(x + dx, 0.3, 0.047, 0.074, base - 0.38, 0.078, wood);
  for (const dx of [-0.13, 0.13]) box(x + dx, base - 0.32, 0.04, 0.034, 0.119, 0.042, gold);
  box(x, base - 0.095, 0.081, 2.29, 0.082, 0.15, jade);
  box(x, top, 0.077, 2.3, 0.11, 0.17, wood);
  box(x, top - 0.021, 0.085, 1.94, 0.021, 0.033, cream, 'glow');

  // Timber screen, brass sign brackets and a continuous stone kick plate.
  for (let i = 0; i < 17; i++) box(side * (0.47 + 0.08 * i), 0.25, 0.045, 0.044, 2.72, 0.076, wood);
  for (const y of [0.21, 2.91]) box(0, y, 0.063, 3.86, 0.09, 0.094, wood);
  box(0, 0, 0.038, 4, 0.21, 0.14, 0xbeb8ac);
  const label = side * 1.1;
  box(label, 0.71, 0.112, 0.57, 1.86, 0.06, wood);
  wall(label, 0.76, 0.146, 0.47, 1.76, white, 'signv' + stallCategories[kind]);
  for (const y of [0.81, 2.39]) box(label, y, 0.107, 0.76, 0.062, 0.038, gold);

  if (entrance) {
    // Twin street markers on the approach from Kaminarimon.
    box(peak, 4.04, 0.11, 3.64, 1.03, 0.25, wood);
    wall(peak, 4.09, 0.243, 3.52, 0.93, white, 'signnakamise');
    for (const y of [3.97, 5.04]) box(peak, y, 0.12, 3.92, 0.1, 0.32, red);
    for (const s of [-1, 1]) {
      const u = peak + s * 2.11;
      box(u, 3.38, 0.121, 0.17, 0.072, 0.22, jade);
      pole(u, 3.44, 0.163, 0.064, 0.66, gold);
      pole(u, 4.06, 0.163, 0.12, 0.09, dark);
      const radius = (i) => 0.24 * Math.sin(i * PI / 8);
      const y = (i) => 4.35 - 0.24 * Math.cos(i * PI / 8);
      for (let i = 0; i < 8; i++)
        pole(u, y(i), 0.163, radius(i), y(i + 1) - y(i), 0xffe1b3, 14, radius(i + 1), 'glow');
    }
  }
}
