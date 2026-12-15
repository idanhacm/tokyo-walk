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
    vertex = (p, n, u, v, lit) => {
      leaves.p.push(...p);
      leaves.n.push(...n);
      leaves.u.push(u, v);
      leaves.c.push(tint.r * lit, tint.g * lit, tint.b * lit);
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
