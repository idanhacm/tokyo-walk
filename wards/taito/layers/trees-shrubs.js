// Clipped azalea hedges: a rounded mass of small leaves on a stone kerb, with
// a ragged leafy rim. Each length of about a metre maps one azalea cell, which
// tiles across its seams. Local plan coordinates, as in clippedHedge().
function hedgeMass(x, z, w, d, h) {
  foliageMaterial();
  box(x, 0, z, w, 0.32, d, 0x898782);
  obstacle(x, z, w, d);
  const along = w >= d,
    L = (along ? w : d) / 2 - 0.03,
    D = (along ? d : w) / 2 - 0.03,
    y0 = 0.3,
    k = Math.min(0.2, D * 0.45, (h - y0) * 0.4),
    leaves = buf('foliage'),
    [c, s] = [frame[2], frame[3]],
    // Local point (a along the hedge, b across it) to world, and a direction.
    put = (a, y, b) => (along ? pos(x + a, y, z + b) : pos(x + b, y, z + a)),
    aim = (na, ny, nb) => {
      const [lx, lz] = along ? [na, nb] : [nb, na];
      return [c * lx - s * lz, ny, s * lx + c * lz];
    },
    tint = color(0xf4f8ee),
    // Profile across the hedge with its normals: wall, shoulder, top, shoulder, wall.
    profile = [
      [-D, y0, -1, 0.15, 0.62],
      [-D, h - k, -0.86, 0.5, 0.9],
      [-D + k, h, -0.3, 0.95, 1],
      [D - k, h, 0.3, 0.95, 1],
      [D, h - k, 0.86, 0.5, 0.9],
      [D, y0, 1, 0.15, 0.62],
    ],
    segments = Math.max(1, Math.round((2 * L) / 1.1)),
    // The clipped top stirs a little in the wind; the kerb holds the foot.
    // The phase runs on along the hedge, so its pieces move as one.
    vertex = (p, n, u, v, lit) => {
      leaves.p.push(...p);
      leaves.n.push(...n);
      leaves.u.push(u, v);
      leaves.c.push(tint.r * lit, tint.g * lit, tint.b * lit);
      if (typeof windSet === 'function')
        windSet(leaves, leaves.p.length / 3 - 1, 0, 0, ((((p[0] + p[2]) * 0.21) % 1) + 1) % 1, 0.13 * Math.max(0, Math.min(1, (p[1] - y0) / (h - y0 + 0.07))));
    };
  if (!leaves.n) leaves.n = [];
  // Opaque rows of the azalea cell run from v 0.64 to 1; the rim from 0.5.
  for (let i = 0; i < segments; i++) {
    const a0 = -L + (2 * L * i) / segments,
      a1 = -L + (2 * L * (i + 1)) / segments;
    for (let j = 0; j < profile.length - 1; j++) {
      const n0 = leaves.p.length / 3,
        [b0, h0, na0, ny0, l0] = profile[j],
        [b1, h1, na1, ny1, l1] = profile[j + 1],
        v0 = 0.64 + (0.36 * j) / 5,
        v1 = 0.64 + (0.36 * (j + 1)) / 5;
      vertex(put(a0, h0, b0), aim(0, ny0, na0), 0.253, v0, l0);
      vertex(put(a1, h0, b0), aim(0, ny0, na0), 0.497, v0, l0);
      vertex(put(a1, h1, b1), aim(0, ny1, na1), 0.497, v1, l1);
      vertex(put(a0, h1, b1), aim(0, ny1, na1), 0.253, v1, l1);
      leaves.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
    }
    // Ragged sprigs standing proud along both shoulders.
    for (const b of [-D + k * 0.5, D - k * 0.5]) {
      const n0 = leaves.p.length / 3,
        up = aim(0, 1, Math.sign(b) * 0.4);
      vertex(put(a0, h - 0.06, b), up, 0.253, 0.56, 0.95);
      vertex(put(a1, h - 0.06, b), up, 0.497, 0.56, 0.95);
      vertex(put(a1, h + 0.07, b), up, 0.497, 0.503, 1);
      vertex(put(a0, h + 0.07, b), up, 0.253, 0.503, 1);
      leaves.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
    }
  }
  // End caps follow the same profile, as a fan from the middle of the top.
  for (const a of [-L, L]) {
    const n0 = leaves.p.length / 3,
      out = aim(Math.sign(a), 0.3, 0);
    vertex(put(a, (y0 + h) / 2, 0), out, 0.375, 0.82, 0.85);
    for (const [b, y, , , lit] of profile) vertex(put(a, y, b), out, 0.375 + (b / D) * 0.12, 0.64 + ((h - y) / (h - y0)) * 0.36, lit);
    for (let j = 0; j < profile.length - 1; j++) leaves.i.push(n0, n0 + 1 + j, n0 + 2 + j);
  }
}
// A knee-high satsuki azalea dome beside some park trees, kept a metre clear
// of roads, buildings, water, other trunks and every stop. Park trunks are
// checked from the plan, not from loaded obstacles, so the planting never
// depends on which sectors loaded first.
function treeShrub(X, Z) {
  const R = random(Math.abs(Math.floor(X * 71 - Z * 913)) + 3);
  if (R() > 0.32) return null;
  const a = R() * 2 * PI,
    d = 1.7 + R() * 0.8,
    r = 0.65 + R() * 0.5,
    x = X + Math.cos(a) * d,
    z = Z + Math.sin(a) * d;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const [u, v] of sectors.get(hash(x + i * size, z + j * size, size))?.trees || [])
        if ((u !== X || v !== Z) && Math.hypot(u - x, v - z) < r + 1.5) return null;
  if (!clear(x, z, r + 1.1) || stops.some((s) => Math.hypot(s[2] - x, s[3] - z) < 12)) return null;
  for (let i = 0; i < 4; i++)
    if (nearRoad(x + Math.cos(i * 1.57) * (r + 0.8), z + Math.sin(i * 1.57) * (r + 0.8))) return null;
  // One in four is a deciduous shrub (an enkianthus or a spiraea) among the
  // evergreen satsuki: red in autumn and bare in winter.
  return [x, z, r, 0.5 + R() * 0.35, a, R() < 0.25];
}
function azaleaDome([x, z, r, h, phase, deciduous]) {
  if (typeof windSpot === 'function') windSpot(x, h / 2, z, r, 30);
  // It keeps the zelkova's calendar: bare when the zelkovas are.
  const season = deciduous && typeof seasonSpecies === 'object' ? seasonSpecies.zelkova : null;
  if (season && season.cover < 0.5 && typeof twigCells === 'object') return twigDome(x, z, r, h, phase);
  const turn = season ? Math.min(1, season.turn) : 0,
    autumn = turn ? [1 + 0.9 * turn, 1 - 0.45 * turn, 1 - 0.5 * turn] : null;
  const leaves = buf('foliage'),
    tint = autumn ? { r: 0.93 * autumn[0], g: 0.96 * autumn[1], b: 0.91 * autumn[2] } : color(0xeef4e8),
    sides = 7,
    rings = [
      [1, -0.05],
      [0.96, 0.42],
      [0.66, 0.84],
      [0, 1],
    ],
    bump = (i, j) => 1 + 0.09 * Math.sin(i * 2.1 + j * 1.3 + phase * 5);
  if (!leaves.n) leaves.n = [];
  for (let i = 0; i < sides; i++)
    for (let j = 0; j < rings.length - 1; j++) {
      const n0 = leaves.p.length / 3;
      for (const [di, dj, u] of [
        [0, 0, 0.253],
        [1, 0, 0.497],
        [1, 1, 0.497],
        [0, 1, 0.253],
      ]) {
        const a = phase + ((i + di) / sides) * 2 * PI,
          [f, g] = rings[j + dj],
          k = j + dj === rings.length - 1 ? 1 : bump((i + di) % sides, j + dj),
          lit = 0.55 + 0.45 * Math.max(0, g);
        leaves.p.push(x + Math.cos(a) * r * f * k, h * g, z + Math.sin(a) * r * f * k);
        const n = [Math.cos(a) * f / r, Math.max(0, g) / h + 0.4, Math.sin(a) * f / r],
          l = Math.hypot(...n);
        leaves.n.push(n[0] / l, n[1] / l, n[2] / l);
        leaves.u.push(u, 1 - 0.34 * ((j + dj) / (rings.length - 1)));
        leaves.c.push(tint.r * lit, tint.g * lit, tint.b * lit);
        if (typeof windSet === 'function') windSet(leaves, leaves.p.length / 3 - 1, 0, 0, phase / (2 * PI), 0.12 * Math.max(0, g));
      }
      leaves.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
    }
}
// A bare shrub: a dome of upright twigs, five cards of the zelkova's twig
// spray leaning out from its foot, so the ground shows through it.
function twigDome(x, z, r, h, phase) {
  const leaves = buf('foliage'),
    bark = color(0x9a8a7c);
  if (!leaves.n) leaves.n = [];
  for (let i = 0; i < 5; i++) {
    const a = phase + (i / 5) * 2 * PI,
      lean = 0.35 + 0.2 * Math.sin(i * 2.7 + phase),
      dir = [Math.cos(a) * lean, 1, Math.sin(a) * lean],
      l = Math.hypot(...dir),
      d = dir.map((v) => v / l),
      across = [-Math.sin(a + 1.2), 0, Math.cos(a + 1.2)],
      len = h * 1.35,
      w = r * 1.5,
      cx = (twigCells.zelkova % 4) + 4,
      u0 = cx / 4 + 0.003,
      u1 = (cx + 1) / 4 - 0.003,
      n0 = leaves.p.length / 3;
    for (const [s, u] of [
      [-1, u0],
      [1, u1],
    ])
      for (const [k, v] of [
        [0, 0.497],
        [len, 0.003],
      ]) {
        leaves.p.push(x + (s * across[0] * w) / 2 + d[0] * k, d[1] * k - 0.02, z + (s * across[2] * w) / 2 + d[2] * k);
        leaves.n.push(Math.cos(a) * 0.5, 0.85, Math.sin(a) * 0.5);
        leaves.u.push(u, v);
        leaves.c.push(bark.r, bark.g, bark.b);
        if (typeof windSet === 'function') windSet(leaves, leaves.p.length / 3 - 1, 0, 0, phase / (2 * PI), k ? 0.12 : 0);
      }
    leaves.i.push(n0, n0 + 2, n0 + 3, n0, n0 + 3, n0 + 1);
  }
}
