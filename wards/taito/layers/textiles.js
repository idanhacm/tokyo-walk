// The top row of the textile tile has eight separate prints. Keep the UVs
// inside each roll, away from the dark edges and the shelf above it.
function textileDisplay(k) {
  const rnd = random(821 * k), cloth = buf('cloth');
  let pattern = Math.floor(k / 6);
  function print() {
    const x = [36, 95, 156, 218, 286, 352, 413, 472][pattern++ % 8];
    return (u, v) => [(x + (u - 0.5) * 50) / 506, 1 - (18 + v * 138) / 506];
  }

  // Share vertices along each strip so soft creases catch the light smoothly.
  function strip(count, pair) {
    for (let i = 0; i <= count; i++) {
      const n = cloth.p.length / 3;
      for (const [point, uv, shade] of pair(i / count)) {
        cloth.p.push(...point);
        cloth.u.push(...uv);
        cloth.c.push(shade, shade, shade);
      }
      if (i) cloth.i.push(n - 2, n, n + 1, n - 2, n + 1, n - 1);
    }
  }

  function roll(x, y, z) {
    const uv = print(), r = 0.099 + rnd() * 0.011, top = y + 0.38 + rnd() * 0.12;
    const ring = (t, height, radius) =>
      pos(x + radius * Math.sin(2 * PI * t), height, z + radius * Math.cos(2 * PI * t));
    strip(16, (t) => {
      // Reverse at the sides to wrap one narrow print around the bolt.
      const u = Math.abs(((t + 0.25) % 1) * 2 - 1);
      return [[ring(t, y, r), uv(u, 1), 0.63], [ring(t, top, r), uv(u, 0), 1]];
    });
    // Cut end and recessed cardboard core.
    for (let i = 0; i < 16; i++) {
      const a = i / 16, b = (i + 1) / 16;
      quad(ring(a, top, r), ring(b, top, r), ring(b, top, 0.023), ring(a, top, 0.023), 0xd9bf9b);
      quad(ring(a, top, 0.023), ring(b, top, 0.023), ring(b, top - 0.04, 0.02), ring(a, top - 0.04, 0.02), 0x563826);
    }
  }

  function stack(x, y, z, width, height, count) {
    for (let i = 0; i < count; i++) {
      // Sample the wider folded prints below the rolls. Rotate the same
      // print onto the ends, with a shaded crease between the layers.
      const col = Math.floor(rnd() * 4), row = Math.floor(rnd() * 9),
        cx = [65, 192, 321, 446][col],
        cy = [207, 235, 262, 311, 337, 361, 412, 447, 479][row],
        uv = (u, v) => [(cx + (u - 0.5) * 104) / 506, 1 - (cy + (v - 0.5) * 17) / 506],
        h = height / 2, w = width * (0.455 + rnd() * 0.028);
      at(x, z - rnd() * 0.025, (rnd() - 0.5) * 0.06, () => {
        const edge = (s, t) => {
          const a = (t - 0.5) * PI;
          return pos(s * w, y + h * (1 + Math.sin(a)), h * Math.cos(a));
        };
        strip(4, (t) => {
          const shade = 0.42 + 0.58 * Math.sin(t * PI);
          return [[edge(-1, t), uv(0, 1 - t), shade], [edge(1, t), uv(1, 1 - t), shade]];
        });
        for (const s of [-1, 1]) {
          strip(2, (t) => [t / 2, 1 - t / 2].map((a) => [
            edge(s, a), uv(t * 0.16, 1 - a), 0.65,
          ]));
          strip(2, (t) => [0, 1].map((d) => [
            pos(s * w, y + height * t, -0.29 * d), uv(d, t), t === 0.5 ? 0.27 : 0.83,
          ]));
        }
        // Close the top, underside and back for views from the aisle.
        // Mirror the narrow motif across the exposed top to avoid stretching.
        const bands = i === count - 1 ? 4 : 1;
        strip(bands, (d) => [0, 1].map((t) => [
          pos((2 * t - 1) * w, y + height, -0.29 * d), uv(t, (d * bands) % 2), 0.89 - d * 0.28,
        ]));
        strip(1, (t) => [0, 1].map((v) => [
          pos((2 * t - 1) * w, y + height * v, -0.29), uv(t, v), 0.6,
        ]));
        if (i) strip(1, (d) => [0, 1].map((t) => [
          pos((2 * t - 1) * w, y + 0.001, -0.29 * d), uv(t, d), 0.28,
        ]));
      });
      y += height;
    }
  }

  function rail(z, top, count, spacing) {
    box(0, top, z, spacing * count + 0.08, 0.055, 0.055, wood);
    for (const s of [-1, 1])
      box((s * spacing * (count - 1)) / 2, top - 0.06, z - 0.06, 0.05, 0.1, 0.14, gold);
    for (let i = 0; i < count; i++) {
      const uv = print(), x = (i - (count - 1) / 2) * spacing, length = 1.12 + rnd() * 0.25;
      strip(16, (t) => {
        const wave = Math.cos(t * 5 * PI), dx = x + (t - 0.5) * spacing * 0.95;
        return [
          [pos(dx, top - length + wave * 0.012, z + 0.03 + wave * 0.04), uv(t, 1), 0.84 + wave * 0.16],
          [pos(dx, top + 0.01, z + wave * 0.018), uv(t, 0), 0.66 + wave * 0.13],
        ];
      });
    }
  }

  for (const side of [-1, 1]) {
    const x = side * 1.62;
    for (const s of [-1, 1]) {
      box(x + s * 0.323, 0.09, -0.031, 0.63, 0.72, 0.028, wood);
      box(x + s * 0.079, 0.57, -0.007, 0.082, 0.035, 0.027, gold);
    }
    box(x, 0.94, -0.7, 1.38, 0.17, 0.38, wood);
    pattern += Math.floor(rnd() * 5);
    for (let i = 0; i < 6; i++) roll(x + (i - 2.5) * 0.224, 1.11, -0.695);
    for (let i = -1; i <= 1; i++) stack(x + i * 0.443, 0.94, -0.105, 0.432, 0.069, 3 + Math.floor(rnd() * 3));
    at(side * 2.34, -2.06, (side * PI) / 2, () => rail(0, 2.68, 5, 0.42));
  }
  rail(-3.67, 2.86, 9, 0.49);
  for (const y of [0.37, 0.94]) {
    box(0, y, -3.47, 4.73, 0.058, 0.58, wood);
    for (let i = 0; i < 7; i++) stack((i - 3) * 0.65, y + 0.058, -3.31, 0.63, 0.107, 3 + Math.floor(rnd() * 2));
  }
}
