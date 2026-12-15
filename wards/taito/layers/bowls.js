// Two bands of original gilt blossoms and a small square of felt with
// contact shade under the foot. The bowls share one glossy finish.
function bowlFinish() {
  return paint(512, 256, (c) => {
    const rnd = random(921);
    for (let row = 0; row < 2; row++) {
      c.fillStyle = row ? '#251819' : '#ab2416';
      c.fillRect(0, row * 96, 512, 96);
      c.fillStyle = '#efbc63';
      c.fillRect(0, row * 96 + 10, 512, 3);
      for (let i = 0; i < 9; i++) {
        c.save();
        c.translate(32 + i * 56, row * 96 + 48 + rnd() * 20);
        c.rotate(rnd() * PI);
        const r = 5 + rnd() * 7;
        for (let j = 0; j < 5; j++) {
          c.rotate((2 * PI) / 5);
          c.fillStyle = j % 2 ? '#f8d58a' : '#d79a49';
          c.beginPath();
          c.ellipse(0, r, r * 0.57, r * 0.81, 0, 0, 2 * PI);
          c.fill();
        }
        c.restore();
      }
    }
    const mat = c.createRadialGradient(32, 224, 9, 32, 224, 29);
    mat.addColorStop(0, '#33231c');
    mat.addColorStop(0.45, '#997b5a');
    mat.addColorStop(1, '#e3c698');
    c.fillStyle = mat;
    c.fillRect(0, 192, 64, 64);
  });
}

function bowlDisplay(k) {
  const rnd = random(k * 631), g = buf('urushi');
  function stack(x, y, z, r, count, black) {
    const w = r * 1.25;
    quad(pos(x - w, y, z + w), pos(x + w, y, z + w), pos(x + w, y, z - w),
      pos(x - w, y, z - w), white, 'urushi', 60 / 512, 60 / 256, 2 / 512, 2 / 256);
    // Turn the profile from foot to lip, then down into the well. Only
    // expose the upper band of each nested bowl. Mirror UVs along two meridians
    // to keep the vertex normals continuous all around the circumference.
    const segments = 16, phase = rnd(), start = g.p.length / 3;
    function ring(radius, height, v, shade = 1) {
      const base = g.p.length / 3;
      for (let j = 0; j < segments; j++) {
        const t = j / segments, a = (t + phase) * 2 * PI;
        g.p.push(...pos(x + r * radius * Math.sin(a), y + r * height, z + r * radius * Math.cos(a)));
        g.u.push(Math.abs(2 * t - 1), 1 - (96 * black + v) / 256);
        g.c.push(shade, shade, shade);
        if (base !== start) {
          const curr = base + j, next = base + (j + 1) % segments;
          g.i.push(curr - segments, next - segments, next, curr - segments, next, curr);
        }
      }
    }
    ring(0.5, 0, 89, 0.3);
    ring(0.46, 0.24, 89, 0.55);
    ring(0.68, 0.34, 89, 0.7);
    ring(0.88, 0.55, 74);
    for (let i = 0; i < count; i++) {
      const h = i * 0.36;
      ring(0.965, h + 0.86, i ? 26 : 37, i ? 0.49 : 1);
      ring(1, h + 1.18, 5);
      ring(0.93, h + 1.18, 5);
    }
    const h = (count - 1) * 0.36;
    // Cross from the black band to the adjacent plain red margin.
    const inner = black ? -5 : 5;
    ring(0.91, h + 1.12, inner);
    ring(0.85, h + 0.73, inner, 0.78);
    ring(0.65, h + 0.5, inner, 0.55);
    const center = g.p.length / 3;
    g.p.push(...pos(x, y + r * (h + 0.39), z));
    g.c.push(0.37, 0.37, 0.37);
    g.u.push(0.5, 1 - (96 * black + inner) / 256);
    for (let j = 0; j < segments; j++)
      g.i.push(center - segments + j, center - segments + (j + 1) % segments, center);
  }

  for (const side of [-1, 1]) {
    const x = side * 1.62;
    for (const s of [-1, 1]) {
      box(x + s * 0.322, 0.09, -0.031, 0.63, 0.72, 0.028, wood);
      box(x + s * 0.062, 0.5, -0.007, 0.027, 0.12, 0.027, gold);
    }
    for (let row = 0; row < 2; row++) {
      const z = -0.25 - row * 0.425, h = row ? 0.25 : 0.04, n = row ? 3 : 5;
      box(x, 0.94, z, 1.36, h, 0.405, wood);
      for (let i = 0; i < n; i++)
        stack(x + ((i + 0.5) / n - 0.5) * 1.32, 0.942 + h, z, (row ? 0.115 : 0.077) + rnd() * 0.009,
          1 + Math.floor(rnd() * 3), (i + row + k / 6) % 2);
    }
    at(side * 2.38, -2.06, (side * PI) / 2, () => cabinet(2.12, 0.14, side));
  }

  // Register the timber with the shelf breaks in the existing wares tile.
  function cabinet(width, depth, side) {
    const w = width / 2, breaks = [0, 0.29, 0.53, 0.75, 1];
    const order = side > 0 ? [0, 1, 2, 3] : [2, 0, 3, 1];
    for (let i = 0; i < 4; i++) {
      const j = order[i], y = 0.46 + 0.6 * i;
      quad(pos(-w, y, 0), pos(w, y, 0), pos(w, y + 0.6, 0), pos(-w, y + 0.6, 0),
        0xd8b899, 'wares0', 1, breaks[j + 1] - breaks[j], 0, breaks[j]);
    }
    for (let i = 0; i <= 4; i++)
      box(0, 0.43 + i * 0.6, depth / 2, width, 0.06, depth, wood);
    for (const s of [-1, 1]) box(s * (width / 2 - 0.02), 0.46, depth / 2, 0.04, 2.4, depth, wood);
  }
  for (const s of [-1, 1]) at(s * 1.2, -3.76, 0, () => cabinet(2.4, 0.59, -s));
}
