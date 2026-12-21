// Nakamise folding fans. Sample only the painted paper in the existing
// 506 px wares1 tile. Centres are pivots in top-left image coordinates,
// followed by the usable outer radius (inset from adjacent designs).
const fanPrints = [
  [99, 129, 102], [254, 129, 101], [408, 129, 101],
  [73, 250, 81], [199, 250, 81], [321, 250, 79], [441, 250, 78],
  [73, 350, 77], [187, 350, 78], [316, 350, 80], [437, 350, 78],
  [68, 471, 94], [190, 471, 91], [319, 471, 92], [439, 471, 92],
];

function displayFan(x, y, z, r, turn, print, triptych = false) {
  at(x, z, turn, () => {
    const design = print % fanPrints.length,
      [cx, cy, radius] = fanPrints[design];
    const folds = 24, pivot = y + 0.035;
    // Lean the leaf back on its foot. Peaks and valleys separate towards
    // the rim, with a bamboo rib tucked into every second crease.
    const leaf = buf(triptych ? 'triptych' : 'wares1');
    for (let i = 0; i <= folds; i++) {
      const a = (i / folds - 0.5) * 2.32,
        s = Math.sin(a), c = Math.cos(a),
        depth = (i % 2 ? -0.026 : 0.026) - 0.22 * c,
        point = (t, offset = 0) =>
          pos(r * t * s + offset * c, pivot + r * t * c - offset * s, r * t * depth);
      // The bottom row has closer neighbours, especially the fireworks.
      const angle = a * (design >= 11 ? 0.58 : 0.72),
        shade = i % 2 ? 0.46 : 1,
        n = leaf.p.length / 3;
      for (const t of [0.43, 1]) {
        leaf.p.push(...point(t));
        leaf.c.push(shade, shade, shade);
        if (triptych) leaf.u.push(i/folds,(t-.43)/.57);
        else leaf.u.push((cx + radius * t * Math.sin(angle)) / 506, 1 - (cy - radius * t * Math.cos(angle)) / 506);
      }
      if (i) leaf.i.push(n - 2, n, n + 1, n - 2, n + 1, n - 1);
      if (i % 2 === 0) {
        const edge = i === 0 || i === folds,
          w = edge ? 0.005 : 0.0025;
        quad(point(0, -0.001), point(0, 0.001), point(0.43, w), point(0.43, -w), edge ? wood : 0xe8b472);
      }
    }
    box(0, y, 0, r * 0.65, 0.024, 0.104, wood);
    box(0, y + 0.024, 0, 0.041, 0.029, 0.032, wood);
    wall(0, pivot - 0.005, 0.017, 0.012, 0.012, gold);
  });
}

function fanCounter(side, k) {
  const center = side * 1.62, seed = k + (side > 0 ? 5 : 0);
  // Cabinet with two timber doors and brass pulls.
  for (const s of [-1, 1]) {
    box(center + s * 0.322, 0.09, -0.031, 0.63, 0.72, 0.028, wood);
    box(center + s * 0.054, 0.48, -0.007, 0.022, 0.137, 0.027, gold);
  }
  for (let row = 0; row < 2; row++) {
    const z = -0.25 - row * 0.425, height = row ? 0.26 : 0.046;
    box(center, 0.94, z, 1.36, height, 0.414, wood);
    for (let i = 0; i < 3 - row; i++) {
      const offset = (i - 1 + row * 0.5) * (row ? 0.64 : 0.44);
      displayFan(center + offset, 0.94 + height, z, row ? 0.296 : 0.216, offset * 0.35, seed + 3 * row + i);
    }
  }
}

function fanDisplay(k) {
  for (const side of [-1, 1]) fanCounter(side, k);
  // Keep the flat side prints in their own frames, clear of the shelf ends.
  for (const side of [-1, 1])
    at(side * 2.38, -2.04, (side * PI) / 2, () => {
      box(0, 0.57, 0, 2.28, 2.28, 0.07, wood);
      wall(0, 0.63, 0.039, 2.16, 2.16, white, 'wares1');
    });

  for (let row = 0; row < 4; row++) {
    const y = 0.49 + row * 0.62;
    box(0, y, -3.49, 4.8, 0.06, 0.59, wood);
    for (let i = 0; i < 5; i++)
      displayFan((i - 2) * 0.92, y + 0.06, -3.39, 0.46, 0, k + row * 5 + i);
  }
}
