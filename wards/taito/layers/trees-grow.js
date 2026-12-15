// Trees grow from a seeded trunk and limbs into leaf cards cut from the
// foliage sheet. Normals point out of the crown so each canopy shades as one
// volume, and vertex colours darken its interior. Near sectors get full trees
// and distant ones a trunk with a few large crown cards; both use the same two
// material keys, so a sector still costs two draws for all its trees.
// Shapes are fractions of the height: crown centre, horizontal and vertical radius.
const treeKinds = {
  zelkova: { cell: 0, scale: 1.08, fork: 0.3, limbs: 7, rise: 0.95, crown: [0.64, 0.44, 0.32], card: 0.3, cards: 60, bark: 0xa39686, tint: 0xf6f8ea },
  ginkgo: { cell: 1, scale: 1.25, fork: 0.2, limbs: 10, rise: 0.35, crown: [0.57, 0.22, 0.42], card: 0.2, cards: 56, leader: true, bark: 0x9d9182, tint: 0xf8fae6 },
  cherry: { cell: 2, scale: 0.95, fork: 0.22, limbs: 5, rise: 0.45, crown: [0.6, 0.6, 0.28], card: 0.3, cards: 62, bark: 0x6c5753, tint: 0xeef2ea },
  camphor: { cell: 3, scale: 1.35, fork: 0.27, limbs: 6, rise: 0.75, crown: [0.6, 0.5, 0.37], card: 0.26, cards: 72, bark: 0x8a7f70, tint: 0xf2f6e2 },
  pine: { cell: 4, scale: 0.8, card: 0.2, bark: 0x75685e, tint: 0xf0f4f0 },
};
// Planting mix per park ellipse in scene.js, then the avenues by location.
const parkMixes = [
  [['cherry', 0.28], ['zelkova', 0.48], ['camphor', 0.74], ['ginkgo', 0.84], ['pine', 1]],
  [['cherry', 0.35], ['zelkova', 0.6], ['camphor', 0.85], ['pine', 1]],
  [['cherry', 0.35], ['zelkova', 0.65], ['camphor', 0.9], ['ginkgo', 1]],
  [['cherry', 0.35], ['zelkova', 0.6], ['camphor', 0.85], ['pine', 1]],
  [['ginkgo', 0.3], ['pine', 0.65], ['camphor', 0.85], ['zelkova', 1]],
  [['cherry', 0.55], ['zelkova', 1]],
];
function treeSpecies(X, Z, roll, planted) {
  if (planted) {
    // Cherry avenues in Yanaka cemetery, along the Sumida and up Ueno's main path;
    // ginkgo rows frame the fountain square.
    if (Math.abs(X + 2302) < 9 && Z < -1480 && Z > -1580) return 'cherry';
    if (X > 150 && X < 420 && Z < 10 && Z > -320) return 'cherry';
    const u = 0.4988 * (X + 2039) - 0.8666 * (Z + 578),
      v = 0.8666 * (X + 2039) + 0.4988 * (Z + 578);
    if (Math.abs(v - 10) < 45 && u > -12 && u < 175) return u < 85 ? 'cherry' : 'ginkgo';
    return ['zelkova', 'cherry', 'camphor'][Math.floor(roll * 3)];
  }
  const park = parks.findIndex(([x, z, a, b]) => ((X - x) / a) ** 2 + ((Z - z) / b) ** 2 < 1);
  for (const [kind, upTo] of parkMixes[park] || []) if (roll < upTo) return kind;
  return 'zelkova';
}
// detail 1 builds the full tree, 0 the distant one. Planted trees come from
// landmarks through tree(); park trees from the sector loader.
function growTree(x, z, h, detail = 1, planted = true) {
  foliageMaterial();
  const [X, Z] = world(x, z),
    R = random(Math.abs(Math.floor(X * 321 + Z * 123)) + 7),
    kind = treeKinds[treeSpecies(X, Z, R(), planted)],
    leaves = buf('foliage'),
    bark = buf('bark_willow_02'),
    H = Math.max(kind === treeKinds.pine ? 4.2 : 5, h * kind.scale * (0.88 + 0.24 * R())),
    // Keep the trunk inside the obstacle tree() registered for this height.
    girth = Math.min(H * 0.032, 0.03 * h + 0.09),
    phase = R() * 2 * PI;
  if (!leaves.n) leaves.n = [];
  const norm = (a) => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const barkTint = color(kind.bark);
  // A tube along [x, y, z, radius] points with rings square to the path.
  function tube(path, sides) {
    const ref = Math.abs(path[path.length - 1][1] - path[0][1]) > 0.9 * Math.hypot(...[0, 1, 2].map((k) => path[path.length - 1][k] - path[0][k])) ? [1, 0, 0] : [0, 1, 0];
    let along = 0;
    for (let j = 0; j < path.length; j++) {
      const a = path[Math.max(0, j - 1)],
        b = path[Math.min(path.length - 1, j + 1)],
        t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
        n1 = norm(cross(t, ref)),
        n2 = cross(t, n1),
        [px, py, pz, r] = path[j],
        base = bark.p.length / 3;
      if (j) along += Math.hypot(px - path[j - 1][0], py - path[j - 1][1], pz - path[j - 1][2]);
      for (let i = 0; i <= sides; i++) {
        const c = Math.cos((i / sides) * 2 * PI),
          s = Math.sin((i / sides) * 2 * PI);
        bark.p.push(px + r * (c * n1[0] + s * n2[0]), py + r * (c * n1[1] + s * n2[1]), pz + r * (c * n1[2] + s * n2[2]));
        bark.c.push(barkTint.r, barkTint.g, barkTint.b);
        bark.u.push(i / sides, along * 0.42);
        if (j && i < sides) {
          const q = base - sides - 1 + i;
          bark.i.push(q, q + 1, base + i + 1, q, base + i + 1, base + i);
        }
      }
    }
  }
  // A leaf card folded along its twig. The crown is an ellipsoid around C
  // with radii A (across) and B (up); normals follow its surface.
  const tint = color(kind.tint);
  function card(base, dir, across, size, width, cell, C, A, B, shade = 1) {
    const fold = 0.42,
      m = cross(dir, across),
      cx = cell % 4,
      cy = cell >> 2,
      u0 = cx / 4 + 0.003,
      u1 = (cx + 1) / 4 - 0.003,
      vb = (cy + 1) / 2 - 0.003,
      vt = cy / 2 + 0.003,
      hw = width / 2,
      edge = (s) => [
        base[0] + (s * across[0] * Math.cos(fold) + m[0] * Math.sin(fold)) * hw,
        base[1] + (s * across[1] * Math.cos(fold) + m[1] * Math.sin(fold)) * hw,
        base[2] + (s * across[2] * Math.cos(fold) + m[2] * Math.sin(fold)) * hw,
      ],
      jitter = shade * (0.86 + 0.22 * R()),
      n0 = leaves.p.length / 3;
    const rows = [
      [edge(-1), u0],
      [base, (u0 + u1) / 2],
      [edge(1), u1],
    ];
    for (const [p, u] of rows)
      for (const [k, v] of [
        [0, vb],
        [size, vt],
      ]) {
        const q = [p[0] + dir[0] * k, p[1] + dir[1] * k, p[2] + dir[2] * k],
          d = [(q[0] - C[0]) / A, (q[1] - C[1]) / B, (q[2] - C[2]) / A],
          depth = Math.min(1.15, Math.hypot(d[0], d[1], d[2])),
          n = norm([d[0] / A, d[1] / B + 0.3 / Math.max(A, B), d[2] / A]),
          ao = Math.min(1.08, 0.3 + 0.55 * depth + 0.22 * Math.min(1, Math.max(0, (d[1] + 1) / 2)));
        leaves.p.push(...q);
        leaves.n.push(...n);
        leaves.u.push(u, v);
        leaves.c.push(tint.r * ao * jitter, tint.g * ao * jitter, tint.b * ao * jitter);
      }
    for (const [a, b] of [
      [0, 2],
      [2, 4],
    ])
      leaves.i.push(n0 + a, n0 + b, n0 + b + 1, n0 + a, n0 + b + 1, n0 + a + 1);
  }
  // Turn the twig axis about itself so most cards face up and out.
  const across = (dir, roll) => {
    const side = norm(cross(dir, Math.abs(dir[1]) > 0.97 ? [1, 0, 0] : [0, 1, 0])),
      up = cross(side, dir);
    return norm(side.map((v, k) => v * Math.cos(roll) + up[k] * Math.sin(roll)));
  };
  // A spray lying on the crown surface at P, facing out, its twig pointing
  // up the surface and turned by a random amount about the outward normal.
  function shell(P, C, A, B, size, cell, twist, shade) {
    const n = norm([(P[0] - C[0]) / (A * A), (P[1] - C[1]) / (B * B), (P[2] - C[2]) / (A * A)]),
      flat = Math.abs(n[1]) > 0.94,
      outward = norm([P[0] - C[0], 0, P[2] - C[2]]),
      upward = flat ? outward : norm([-n[0] * n[1], 1 - n[1] * n[1], -n[2] * n[1]]),
      side = cross(n, upward),
      dir = norm(upward.map((v, k) => v * Math.cos(twist) + side[k] * Math.sin(twist))),
      base = [P[0] - dir[0] * size * 0.5, P[1] - dir[1] * size * 0.5, P[2] - dir[2] * size * 0.5];
    card(base, dir, cross(n, dir), size, size * (0.9 + 0.25 * R()), cell, C, A, B, shade);
  }
  if (kind === treeKinds.pine) return pineTree(X, Z, H, girth, R, detail, { tube, card, norm, across, phase, shell });

  const [cyF, axF, ayF] = kind.crown,
    A = H * axF * (0.85 + 0.3 * R()),
    B = H * ayF,
    // Lift the crown so no leaf hangs into a walker's eye line.
    lift = Math.max(0, 2.75 - (H * cyF - B * 0.92)),
    C = [X + (R() - 0.5) * 0.06 * H, H * cyF + lift, Z + (R() - 0.5) * 0.06 * H],
    fork = [C[0], H * kind.fork + lift * 0.6, C[2]];
  if (!detail) {
    // A tapered trunk into the crown and three crossed crown cards.
    tube([[X, -0.08, Z, girth * 1.2], [C[0], C[1], C[2], girth * 0.35]], 4);
    for (let i = 0; i < 3; i++) {
      const a = phase + (i * PI) / 3,
        across0 = [Math.cos(a), 0, Math.sin(a)];
      card([C[0] - across0[0] * 0, C[1] - B * 1.05, C[2]], [0, 1, 0], across0, B * 2.1, A * 2.15, leafCells.crown, C, A, B, 0.92);
    }
    for (let i = 0; i < 3; i++) {
      const a = phase + 1 + (i * 2 * PI) / 3,
        out = [Math.cos(a), 0, Math.sin(a)];
      card([C[0] + out[0] * A * 0.45, C[1] - B * 0.7, C[2] + out[2] * A * 0.45], norm([out[0] * 0.3, 1, out[2] * 0.3]), [-out[2], 0, out[0]], B * 1.5, A * 1.3, leafCells.crown, C, A, B);
    }
    return;
  }
  const top = kind.leader ? [C[0], H * 0.97 + lift, C[2]] : fork;
  tube(
    [
      [X, -0.08, Z, girth * 1.4],
      [X, 0.45, Z, girth],
      [(X + fork[0]) / 2, fork[1] * 0.55, (Z + fork[2]) / 2, girth * 0.9],
      [...fork, girth * 0.78],
      // Close the trunk just above the fork, where the limbs hide its tip.
      kind.leader ? [...top, girth * 0.2] : [fork[0], fork[1] + girth * 2.5, fork[2], girth * 0.15],
    ],
    7,
  );
  const tips = [];
  for (let i = 0; i < kind.limbs; i++) {
    const t = i / Math.max(1, kind.limbs - 1),
      az = phase + i * 2.4 + (R() - 0.5) * 0.5,
      el = kind.rise * (0.35 + 0.6 * R()) - (kind.leader ? 0.25 : 0),
      reach = kind.leader ? 0.95 - 0.55 * t : 0.72 + 0.2 * R(),
      start = kind.leader ? mix(fork, top, 0.12 + 0.8 * t) : [fork[0], fork[1] + R() * 0.4, fork[2]],
      end = [
        C[0] + Math.cos(az) * Math.cos(el) * A * reach,
        kind.leader ? start[1] + 0.35 + A * 0.4 * reach : C[1] + Math.sin(el) * B * 0.85,
        C[2] + Math.sin(az) * Math.cos(el) * A * reach,
      ],
      mid = mix(start, end, 0.5);
    mid[1] += 0.12 * Math.hypot(end[0] - start[0], end[2] - start[2]);
    const r0 = girth * (kind.leader ? 0.32 - 0.2 * t : 0.6);
    tube([[...start, r0], [...mid, r0 * 0.6], [...end, r0 * 0.28]], 5);
    tips.push([end, az, el, r0 * 0.28]);
  }
  // A dark core of crossed crown cards keeps the sky from showing through.
  for (let i = 0; i < 3; i++) {
    const a = phase + (i * PI) / 3,
      w = [Math.cos(a), 0, Math.sin(a)];
    card([C[0], C[1] - B * 0.6, C[2]], [0, 1, 0], w, B * 1.2, A * 1.15, leafCells.crown, C, A, B, 1.15);
  }
  // Each limb spreads into twigs, and sprays cover the crown around its tip.
  const perLimb = Math.ceil(kind.cards / kind.limbs);
  for (const [end, az, el, r] of tips) {
    for (let j = 0; j < perLimb; j++) {
      const a = az + (R() - 0.5) * ((2.4 * PI) / kind.limbs),
        e = Math.max(-1.1, Math.min(1.45, el * 0.6 + (R() - 0.4) * 1.9)),
        f = 0.7 + 0.3 * Math.sqrt(R()),
        P = [C[0] + Math.cos(a) * Math.cos(e) * A * f, C[1] + Math.sin(e) * B * f, C[2] + Math.sin(a) * Math.cos(e) * A * f],
        size = H * kind.card * (0.85 + 0.35 * R());
      if (j % 3 === 0) tube([[...end, r], [...mix(end, P, 0.8), r * 0.4]], 3);
      shell(P, C, A, B, size, kind.cell, (R() - 0.5) * 1.6, 1);
    }
  }
  groundTufts(X, Z, girth, R);
}
// Clipped black pine: an S-bent trunk with branches ending in cloud pads.
function pineTree(X, Z, H, girth, R, detail, { tube, card, norm, across, phase, shell }) {
  const lean = [Math.cos(phase), 0, Math.sin(phase)],
    bend = (y) => {
      const t = y / H;
      return [X + lean[0] * H * (0.28 * Math.sin(t * PI * 0.9) - 0.1 * t), y, Z + lean[2] * H * (0.28 * Math.sin(t * PI * 0.9) - 0.1 * t)];
    },
    trunk = [0, 0.35, 0.62, 0.9].map((t, k) => [...bend(t * H), girth * [1.3, 1, 0.7, 0.35][k]]);
  trunk[0][1] = -0.08;
  trunk[0][0] = X;
  trunk[0][2] = Z;
  tube(trunk, detail ? 7 : 4);
  const count = 6 + Math.floor(R() * 3),
    low = Math.max(2.6, H * 0.42);
  for (let k = 0; k <= count; k++) {
    const t = k / count,
      y = low + (H * 0.93 - low) * t,
      from = bend(Math.min(y, H * 0.9)),
      az = phase + PI * 0.7 + k * 2.3 + (R() - 0.5) * 0.6,
      reach = k === count ? 0 : H * (0.36 - 0.2 * t) * (0.8 + 0.4 * R()),
      end = [from[0] + Math.cos(az) * reach, y + (R() - 0.3) * 0.25, from[2] + Math.sin(az) * reach],
      size = H * 0.3 * (1.25 - 0.45 * t) * (0.85 + 0.3 * R()),
      C = [end[0], end[1] + size * 0.12, end[2]],
      A = size * 0.8,
      B = size * 0.42;
    if (reach)
      tube(
        [
          [...from, girth * 0.32],
          [(from[0] + end[0]) / 2, (from[1] + end[1]) / 2 - 0.12, (from[2] + end[2]) / 2, girth * 0.2],
          [...end, girth * 0.1],
        ],
        detail ? 4 : 3,
      );
    // A cloud pad: needle sprays over a flattened dome, a dark one beneath.
    const cards = detail ? 6 : 3;
    for (let i = 0; i < cards; i++) {
      const a = az + (i * 2 * PI) / cards + R() * 0.6,
        e = i === cards - 1 ? 1.4 : 0.25 + R() * 0.6,
        P = [C[0] + Math.cos(a) * Math.cos(e) * A * 0.8, C[1] + Math.sin(e) * B * 0.8, C[2] + Math.sin(a) * Math.cos(e) * A * 0.8];
      shell(P, C, A, B, size * 0.85, leafCells.pine, (R() - 0.5) * 1.2, 1);
    }
    if (detail) card([C[0] - size * 0.55, C[1] - B * 0.5, C[2]], [1, 0, 0], [0, 0, 1], size * 1.1, size * 1.1, leafCells.pine, C, A, B, 0.6);
  }
  if (detail) groundTufts(X, Z, girth, R);
}
// Ophiopogon around the trunk, as Tokyo plants its tree pits.
function groundTufts(X, Z, girth, R) {
  const leaves = buf('foliage'),
    tuftTint = color(0xd8e0d0),
    n = 3 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const a = R() * 2 * PI,
      d = girth + 0.35 + R() * 0.8,
      x = X + Math.cos(a) * d,
      z = Z + Math.sin(a) * d,
      w = 0.36 + R() * 0.24,
      h = w * 0.85;
    for (let k = 0; k < 2; k++) {
      const b = a + (k * PI) / 2,
        c = Math.cos(b) * w * 0.5,
        s = Math.sin(b) * w * 0.5,
        n0 = leaves.p.length / 3;
      leaves.p.push(x - c, -0.02, z - s, x + c, -0.02, z + s, x + c, h, z + s, x - c, h, z - s);
      for (let j = 0; j < 4; j++) {
        const lit = j < 2 ? 0.55 : 0.95;
        leaves.n.push(0, 1, 0);
        leaves.c.push(tuftTint.r * lit, tuftTint.g * lit, tuftTint.b * lit);
      }
      leaves.u.push(0.503, 0.997, 0.747, 0.997, 0.747, 0.503, 0.503, 0.503);
      leaves.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
    }
  }
}
// Park trees load with their sector as distant trees, and swap to full trees
// once the sector is close. Their meshes join the sector group, so the
// loader disposes of them with it.
function sectorTrees(s, distance) {
  if (s.treeHost !== s.group) {
    s.treeHost = s.group;
    s.treeFar = s.treeNear = null;
  }
  if (!s.trees.length) return;
  s.shrubs ||= s.trees.map(([x, z]) => treeShrub(x, z)).filter(Boolean);
  const adopt = (detail) => {
    const g = combine(() => {
        s.trees.forEach(([x, z, h]) => growTree(x, z, h, detail, false));
        if (detail) s.shrubs.forEach(azaleaDome);
      }),
      meshes = [...g.children];
    scene.remove(g);
    for (const m of meshes) s.group.add(m);
    return meshes;
  };
  const near = distance < (s.treeNear ? 172 : 136);
  if (!s.treeFar) s.treeFar = adopt(0);
  if (near && !s.treeNear) s.treeNear = adopt(1);
  if (!near && s.treeNear) {
    for (const m of s.treeNear) {
      s.group.remove(m);
      m.geometry.dispose();
    }
    s.treeNear = null;
  }
  for (const m of s.treeFar) m.visible = !s.treeNear;
}
