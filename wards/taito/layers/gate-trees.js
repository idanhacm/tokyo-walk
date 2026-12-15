// Grow the four zelkovas in the existing gate batch. All lengths are metres.
function gateTree(x, z, h) {
  const rnd = random(Math.abs(x * 321 + z * 123) | 0),
    phase = rnd() * 2 * PI,
    bark = buf('bark_willow_02'),
    leaves = buf('leaves');

  // Join rings along a tapered limb. Share the ring vertices to smooth bends.
  function limb(path, sides) {
    const tint = color(0xc5b8a9);
    for (let j = 0; j < path.length; j++) {
      const [u, y, v, r] = path[j];
      for (let i = 0; i <= sides; i++) {
        const a = (i * 2 * PI) / sides,
          n = bark.p.length / 3;
        bark.p.push(...pos(u + r * Math.sin(a), y, v + r * Math.cos(a)));
        bark.c.push(tint.r, tint.g, tint.b);
        bark.u.push(i / sides, y * 0.74);
        if (i && j) bark.i.push(n - sides - 2, n - sides - 1, n, n - sides - 2, n, n - 1);
      }
    }
  }

  // Cup each spray around its own twig. The lower quarter of the zelkova
  // sheet is bare trunk, so start at the fork and shade the inner leaves.
  function spray(u, y, v, angle, w, tilt) {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      tint = color(rnd() < 0.5 ? 0xd2efcf : 0xf0f8dd);
    for (let j = 0; j <= 3; j++) {
      const t = j / 3,
        shade = 0.72 + 0.28 * t;
      for (let i = 0; i <= 4; i++) {
        const a = i / 4 - 0.5,
          d = w * (t * tilt - a * a * 0.84 + t * (t - 0.5) * 0.22),
          lift = w * (t * (0.74 - tilt * 0.55) - a * a * 0.44 + 0.13 * Math.sin(PI * t)),
          n = leaves.p.length / 3;
        leaves.p.push(...pos(u + c * d - s * w * a, y + lift, v + s * d + c * w * a));
        leaves.c.push(tint.r * shade, tint.g * shade, tint.b * shade);
        leaves.u.push(i / 4, 0.24 + 0.76 * t);
        if (i && j) leaves.i.push(n - 6, n - 5, n, n - 6, n, n - 1);
      }
    }
  }

  // Lean away from the shop eaves before the first fork.
  const center = Math.sign(x) * 9.72,
    radius = h * 0.023;
  limb([
    [x, -0.08, z, radius * 1.45],
    [x, 0.36, z, radius],
    [(x + center) / 2, 1.96, z + 0.08, radius * 0.88],
    [center, 3.1, z, 0.15],
    [center, 4.5, z, 0.105],
    [center, h * 0.72, z, 0.038],
  ], 10);

  // Spiral the forks up the trunk, shortening each successive tier.
  for (let i = 0; i < 10; i++) {
    const t = i / 9,
      angle = phase + i * 2.4 + 0.32 * rnd(),
      c = Math.cos(angle),
      s = Math.sin(angle),
      base = 3.1 + (h * 0.7 - 3.1) * t,
      reach = h * (0.23 + 0.09 * rnd()) * (1 - 0.8 * t * t),
      // Raise the shop-facing limbs above the wooden signs before spreading out.
      overShop = c * x > 0,
      height = (overShop ? 5.75 : 4.8) * (1 - t) + (h - 1.86) * t + 0.33 * rnd(),
      bend = overShop ? 0.12 : 0.47,
      yFork = Math.max(overShop ? 5.05 : 0, base + (height - base) * 0.49),
      u = center + c * reach * bend,
      v = z + s * reach * 0.42,
      fork = [u, yFork, v, 0.064 - 0.027 * t];
    limb([[center, base, z, 0.112 - 0.056 * t], fork], 7);
    for (let side of [-1, 0, 1]) {
      const a = angle + side * (0.64 + 0.55 * rnd()),
        length = reach * (side ? 0.49 : 0.68),
        X = u + Math.cos(a) * length,
        Z = v + Math.sin(a) * length,
        Y = Math.max(Math.abs(X) > 9.45 ? 5.42 : 0, height + (side ? -0.14 : 0.22) + rnd() * 0.43),
        twig = [(u + X) / 2 + rnd() * 0.22 - 0.11, (yFork + Y) / 2 + 0.09, (v + Z) / 2, 0.033];
      limb([fork, twig, [X, Y, Z, 0.014]], 5);
      spray(X, Y, Z, a + rnd() - 0.5, h * (0.24 + 0.1 * rnd() - 0.03 * t), 0.15 + 0.74 * rnd());
      if (!side) spray(twig[0], twig[1], twig[2], a + 1.8, h * 0.25, 0.82);
    }
  }
}
