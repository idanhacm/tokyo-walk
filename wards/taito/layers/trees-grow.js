// Trees grow from a seeded skeleton: a flared trunk, scaffold limbs and the
// branches off them, with a clump of leaves at each branch end. A clump is a
// few spray cards cut from the foliage sheet and turned every way about its
// twig, so a crown reads as many small masses of leaves with sky between
// them. Normals blend the crown's outward direction with the clump's, so each
// mass shades as a small volume inside the larger one, and vertex colours
// darken the crown deep inside and underneath. Near sectors get full trees,
// distant ones the trunk and one card per limb, tinted to the same leaves;
// both use the same two material keys, so a sector still costs two draws for
// all its trees.
// Crown: centre height, horizontal and vertical radius, as fractions of the
// height. aim: elevation of the limb ends in the crown (radians); reach: how
// far out they end; clump: clump radius as a share of the height; leaf: the
// size of a clump's leafy sprays to it (bare twigs keep the clump's own);
// fill: the dense clumps within the crown, per clump on its outer layer.
const treeKinds = {
  zelkova: {
    cell: 0, scale: 1.08, fork: 0.26, limbs: 7, aim: [0.35, 0.95], reach: [0.45, 0.62], crown: [0.66, 0.47, 0.31],
    clump: 0.095, clumps: 46, cards: 3, leaf: 1.25, fill: 0.55, bark: 0xb8ab9a, tint: 0xf2f4e4,
  },
  ginkgo: {
    cell: 1, scale: 1.25, fork: 0.14, limbs: 13, aim: [0.45, 0.85], reach: [0.7, 1], crown: [0.56, 0.21, 0.42],
    clump: 0.07, clumps: 44, cards: 3, leaf: 1.28, fill: 0.4, leader: true, bark: 0xaea293, tint: 0xf2f4e2,
  },
  cherry: {
    cell: 2, scale: 0.95, fork: 0.2, limbs: 6, aim: [-0.1, 0.45], reach: [0.55, 0.72], crown: [0.6, 0.64, 0.28],
    clump: 0.1, clumps: 48, cards: 3, leaf: 1.3, fill: 0.45, droop: true, bark: 0x6b5e5a, tint: 0xecefe8,
  },
  camphor: {
    cell: 3, scale: 1.35, fork: 0.27, limbs: 6, aim: [0.1, 0.9], reach: [0.4, 0.6], crown: [0.6, 0.5, 0.38],
    clump: 0.085, clumps: 58, cards: 3, leaf: 1.3, fill: 0.68, dense: true, bark: 0x9d917f, tint: 0xf0f2e0,
  },
  pine: { cell: 4, scale: 0.8, bark: 0x8c6c5a, tint: 0xeef2ee },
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
const treeMath = {
  norm(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
// Tools shared by every tree of a batch: tubes of bark and leaf cards. sway
// holds the wind marks (wind.js) of what is pushed next: the tree's height,
// stiffness and phase, the limb's phase, and how freely it moves (free, or
// from free at the start of a tube to free1 at its end).
function treeKit(R, barkColor, tintColor) {
  const { norm, cross } = treeMath,
    leaves = buf('foliage'),
    bark = buf('bark_willow_02'),
    barkTint = color(barkColor),
    tint = color(tintColor),
    sway = { H: 10, stiff: 1, tree: 0, limb: 0, free: 0, free1: 0 },
    mark = (g, y, free) => {
      const t = Math.min(1, Math.max(0, y / sway.H));
      if (typeof windSet === 'function') windSet(g, g.p.length / 3 - 1, t * t * Math.min(1, sway.H / 16) * sway.stiff, sway.tree, sway.limb, free * sway.stiff);
    };
  if (!leaves.n) leaves.n = [];
  // A tube along [x, y, z, radius] points with rings square to the path. The
  // first ring of a trunk swells into buttresses (flare).
  function tube(path, sides, flare = 0) {
    const ref = Math.abs(path[path.length - 1][1] - path[0][1]) > 0.9 * Math.hypot(...[0, 1, 2].map((k) => path[path.length - 1][k] - path[0][k])) ? [1, 0, 0] : [0, 1, 0];
    // The bark sheet goes once round each ring and as far along as the ring
    // is round, so thin limbs carry finer bark instead of long streaks.
    let along = 0;
    const turn = R() * 2 * PI;
    for (let j = 0; j < path.length; j++) {
      const a = path[Math.max(0, j - 1)],
        b = path[Math.min(path.length - 1, j + 1)],
        t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
        n1 = norm(cross(t, ref)),
        n2 = cross(t, n1),
        [px, py, pz, r] = path[j],
        base = bark.p.length / 3,
        swell = flare && j < 2 ? flare * (j ? 0.35 : 1) : 0;
      if (j) along += Math.hypot(px - path[j - 1][0], py - path[j - 1][1], pz - path[j - 1][2]) / (PI * (r + path[j - 1][3]) * (1 + swell * 0.3));
      for (let i = 0; i <= sides; i++) {
        const q = (i / sides) * 2 * PI,
          c = Math.cos(q),
          s = Math.sin(q),
          rr = r * (1 + swell * Math.max(0, Math.cos(5 * q + turn)) ** 2);
        bark.p.push(px + rr * (c * n1[0] + s * n2[0]), py + rr * (c * n1[1] + s * n2[1]), pz + rr * (c * n1[2] + s * n2[2]));
        mark(bark, py, sway.free + (sway.free1 - sway.free) * (j / Math.max(1, path.length - 1)));
        // Bark darkens towards the ground and in the buttress folds.
        const dim = (0.84 + 0.16 * Math.min(1, py / 1.5)) * (1 - 0.2 * swell * (1 - Math.max(0, Math.cos(5 * q + turn)) ** 2));
        bark.c.push(barkTint.r * dim, barkTint.g * dim, barkTint.b * dim);
        bark.u.push(i / sides, along);
        if (j && i < sides) {
          const k = base - sides - 1 + i;
          bark.i.push(k, k + 1, base + i + 1, k, base + i + 1, base + i);
        }
      }
    }
  }
  // A leaf card folded along its twig, from base along dir. shade(q) gives
  // the normal and brightness at each corner. Cards are mirrored at random.
  // A pine's tufts fold less: seen edge on, each half of a card thins out
  // by its own angle (foliageShader), and a sharp fold would show as a
  // straight edge through the tufts.
  function card(base, dir, across, size, width, cell, shade, fold = 0.42) {
    const
      m = cross(dir, across),
      // Cells 8 to 15 lie on the twig sheet, one sheet to the right.
      cx = (cell % 4) + (cell >= 8 ? 4 : 0),
      cy = (cell >> 2) & 1,
      flip = R() < 0.5,
      u0 = cx / 4 + (flip ? 0.247 : 0.003),
      u1 = cx / 4 + (flip ? 0.003 : 0.247),
      vb = (cy + 1) / 2 - 0.003,
      vt = cy / 2 + 0.003,
      hw = width / 2,
      edge = (s) => [
        base[0] + (s * across[0] * Math.cos(fold) + m[0] * Math.sin(fold)) * hw,
        base[1] + (s * across[1] * Math.cos(fold) + m[1] * Math.sin(fold)) * hw,
        base[2] + (s * across[2] * Math.cos(fold) + m[2] * Math.sin(fold)) * hw,
      ],
      n0 = leaves.p.length / 3;
    for (const [p, u] of [
      [edge(-1), u0],
      [base, (u0 + u1) / 2],
      [edge(1), u1],
    ])
      for (const [k, v] of [
        [0, vb],
        [size, vt],
      ]) {
        const q = [p[0] + dir[0] * k, p[1] + dir[1] * k, p[2] + dir[2] * k],
          [n, lit, hue] = shade(q);
        leaves.p.push(...q);
        mark(leaves, q[1], sway.free);
        leaves.n.push(...n);
        leaves.u.push(u, v);
        leaves.c.push(tint.r * lit * hue[0], tint.g * lit * hue[1], tint.b * lit * hue[2]);
      }
    for (const [a, b] of [
      [0, 2],
      [2, 4],
    ])
      leaves.i.push(n0 + a, n0 + b, n0 + b + 1, n0 + a, n0 + b + 1, n0 + a + 1);
  }
  // An inner mass of the crown: a lumpy ellipsoid round L, rx across and ry
  // up, flatter beneath where the leaves hang, opaque and drawn in the clipped
  // azalea cell's dense leaves (material crown). Each segment round it spans
  // one cell, which tiles left to right, and the bands up it run the cell's
  // opaque rows each way in turn, so the leaves keep their size and no seam
  // shows. shade(q) gives the normal and colour at a corner, free(q) how
  // freely it sways (as a clump's cards there do).
  function lobe(L, rx, ry, seg, seed, shade, free, [u0, u1, v0, v1] = [0.253, 0.497, 0.64, 0.997]) {
    const g = buf('crown'),
      els = seg > 5 ? [-1.15, -0.4, 0.25, 0.9, PI / 2] : [-1, 0.1, 0.95, PI / 2],
      p1 = seed * 6.28,
      p2 = seed * 17.3,
      p3 = seed * 29.1,
      turn = seed * 7,
      at = (a, e) => {
        const k = 1 + Math.cos(e) * (0.11 * Math.sin(3 * a + p1) * Math.cos(2 * e + p2) + 0.07 * Math.sin(5 * a + p3)),
          ce = Math.cos(e) * k;
        return [L[0] + Math.cos(a) * ce * rx, L[1] + Math.sin(e) * ry * (e < 0 ? 0.8 : 1) * k, L[2] + Math.sin(a) * ce * rx];
      },
      // A corner's place, normal, colour and sway, worked out once however
      // many quads share it.
      corner = (a, e) => {
        const q = at(a, e),
          [n, c] = shade(q);
        return [q, n, c, free(q)];
      },
      grid = els.map((e) => Array.from({ length: seg }, (_, i) => corner((i / seg) * 2 * PI + turn, e))),
      put = ([q, n, c, f], u, v) => {
        g.p.push(q[0], q[1], q[2]);
        g.n.push(n[0], n[1], n[2]);
        g.c.push(c[0], c[1], c[2]);
        g.u.push(u, v);
        mark(g, q[1], f);
      };
    if (!g.n) g.n = [];
    for (let b = 0; b < els.length - 1; b++)
      for (let i = 0; i < seg; i++) {
        const n0 = g.p.length / 3;
        for (const [di, db] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ])
          put(grid[b + db][(i + di) % seg], di ? u1 : u0, (b + db) % 2 ? v1 : v0);
        g.i.push(n0, n0 + 2, n0 + 1, n0, n0 + 3, n0 + 2);
      }
    // The underside, a shallow fan to its lowest point, drawn from a disc of
    // the cell so its leaves are not drawn out.
    const n0 = g.p.length / 3;
    const cu = (u0 + u1) / 2,
      cv = (v0 + v1) / 2;
    put(corner(0, -PI / 2), cu, cv);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 2 * PI;
      put(grid[0][i], cu + 0.47 * (u1 - u0) * Math.cos(a), cv + 0.47 * (v1 - v0) * Math.sin(a));
    }
    for (let i = 0; i < seg; i++) g.i.push(n0, n0 + 1 + i, n0 + 1 + ((i + 1) % seg));
  }
  return { tube, card, lobe, leaves, bark, sway, tint };
}
// The crown's shading at a point: an ellipsoid around C with radii A (across)
// and B (up), a clump around P of radius s. Deep and low points are darker.
function crownShade(C, A, B, P, s, tone, hue) {
  const { norm } = treeMath;
  return (q) => {
    const d = [(q[0] - C[0]) / A, (q[1] - C[1]) / B, (q[2] - C[2]) / A],
      depth = Math.hypot(d[0], d[1], d[2]),
      g = norm([d[0] / A, d[1] / B, d[2] / A]),
      e = [q[0] - P[0], q[1] - P[1], q[2] - P[2]],
      el = Math.hypot(e[0], e[1], e[2]) || 1,
      n = norm([g[0] * 0.68 + (e[0] / el) * 0.32, g[1] * 0.68 + (e[1] / el) * 0.32 + 0.12, g[2] * 0.68 + (e[2] / el) * 0.32]),
      inner = 0.6 + 0.4 * Math.min(1, Math.max(0, (depth - 0.2) / 0.8)) ** 1.2,
      low = 0.86 + 0.14 * Math.min(1, Math.max(0, (d[1] + 1) / 2)),
      under = 0.78 + 0.22 * Math.min(1, Math.max(0, (0.8 * e[1]) / s + 0.55));
    return [n, inner * low * under * tone, hue];
  };
}
// Inner masses in full crowns (growTree), held back: seen from beneath, or
// close by in a shaded street, a mass reads as a dark lid with no sky through
// it, where the filled card crowns read as leaves from every side.
const crownMasses = false;
// detail 1 builds the full tree, 0 the distant one. Planted trees come from
// landmarks through tree(); park trees from the sector loader. shape, for a
// tree in a tight spot, may name its kind, narrow its crown (narrow), keep
// its leaves above a height (clear), move the crown's centre by a local
// offset (shift) and leave out the tufts at its foot (bare).
function growTree(...args) {
  return cityPart('Tree', () => drawGrowTree(...args));
}
function drawGrowTree(x, z, h, detail = 1, planted = true, shape = null) {
  foliageMaterial();
  const { norm, cross, mix } = treeMath,
    [X, Z] = world(x, z),
    R = random(Math.abs(Math.floor(X * 321 + Z * 123)) + 7),
    name = shape?.kind || treeSpecies(X, Z, R(), planted),
    kind = treeKinds[name],
    // Its own calendar (trees-season.js): share is the part of its spray
    // cards in leaf or flower; the rest carry bare twigs.
    season = typeof treeSeason === 'function' ? treeSeason(name, X, Z, planted) : null,
    share = season ? Math.min(1, season.cover / seasonSpecies[name].dens) : 1,
    // The last few leaves of a tree all but bare would read as specks on
    // its twigs: they have fallen and lie beneath it (fallenLeaves).
    leafShare = share < 0.45 ? 0 : share,
    // A cherry in flower: blossom on bare twigs, with no green core.
    blooming = season?.bloom > 0.3,
    S = season?.rand,
    H = Math.max(kind === treeKinds.pine ? 4.2 : 5, h * kind.scale * (0.88 + 0.24 * R())),
    // Keep the trunk inside the obstacle tree() registered for this height.
    girth = Math.min(H * 0.032, 0.03 * h + 0.09),
    phase = R() * 2 * PI,
    // Each tree is a little yellower or bluer, lighter or darker.
    warm = (R() - 0.5) * 0.12,
    // A tree whose colour runs ahead of its kind's is browner, one behind greener.
    ahead = season?.ahead || 0,
    treeHue = [(1 + warm) * (1 + 0.12 * ahead), 1 - 0.08 * Math.max(0, ahead), (1 - 1.6 * warm) * (1 - 0.3 * Math.abs(ahead))],
    treeTone = 0.9 + 0.2 * R(),
    // What only the near tree has (the twigs, each card's turn and flip)
    // draws on a sequence of its own, so both levels share one skeleton.
    D = random(Math.abs(Math.floor(X * 211 + Z * 307)) + 13),
    kit = treeKit(D, kind.bark, kind.tint),
    { tube, card, sway } = kit,
    // Wind phases come from a sequence of their own, so trees keep their shapes.
    gust = random(Math.abs(Math.floor(X * 97 + Z * 131)) + 11);
  Object.assign(sway, { H, stiff: kind === treeKinds.pine ? 0.55 : 1, tree: gust(), free: 0, free1: 0, gust });
  sway.limb = sway.tree;
  if (kind === treeKinds.pine) {
    if (typeof windSpot === 'function') windSpot(X, H * 0.65, Z, H * 0.45);
    return pineTree(X, Z, H, girth, R, detail, phase, kit, treeHue, treeTone, D);
  }
  const [cyF, axF, ayF] = kind.crown,
    A = H * axF * (0.85 + 0.3 * R()) * (shape?.narrow || 1),
    B = H * ayF * (0.9 + 0.2 * R()),
    // Lift the crown so no leaf hangs into a walker's eye line.
    lift = Math.max(0, (shape?.clear || 2.75) - (H * cyF - B * 0.92)),
    [SX, SZ] = shape?.shift ? world(x + shape.shift[0], z + shape.shift[1]) : [X, Z],
    C = [SX + (R() - 0.5) * 0.06 * H, H * cyF + lift, SZ + (R() - 0.5) * 0.06 * H],
    fork = [X + (C[0] - X) * 0.6, H * kind.fork + lift * 0.6, Z + (C[2] - Z) * 0.6],
    top = kind.leader ? [C[0], C[1] + B * 0.92, C[2]] : [fork[0], fork[1] + girth * 2.5, fork[2]],
    // Where a ray from p along unit v leaves the crown ellipsoid scaled by k.
    // How freely a point of the crown moves: least by the trunk, most out at the rim.
    freedom = (p) => Math.min(1, Math.max(0.3, 0.3 + 0.7 * Math.hypot(p[0] - X, p[2] - Z) / A + 0.15 * Math.max(0, (p[1] - C[1]) / B))),
    exit = (p, v, k = 1) => {
      const o = [(p[0] - C[0]) / A, (p[1] - C[1]) / B, (p[2] - C[2]) / A],
        w = [v[0] / A, v[1] / B, v[2] / A],
        a = w[0] * w[0] + w[1] * w[1] + w[2] * w[2],
        b = 2 * (o[0] * w[0] + o[1] * w[1] + o[2] * w[2]),
        c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - k * k;
      return Math.max(0.2, (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a));
    };
  if (typeof windSpot === 'function') windSpot(X, C[1], Z, Math.max(A, B) + 0.5);
  // The trunk, flared at the foot and bending a little on its way up.
  const sides = detail ? 10 : 4,
    bow = [(R() - 0.5) * 0.1 * H, 0, (R() - 0.5) * 0.1 * H];
  tube(
    detail
      ? [
          [X, -0.08, Z, girth * 1.32],
          [X, 0.3, Z, girth * 1.04],
          [X + bow[0] * 0.5, fork[1] * 0.5, Z + bow[2] * 0.5, girth * 0.93],
          [...fork, girth * 0.8],
          kind.leader ? [...mix(fork, top, 0.5), girth * 0.5] : [...mix(fork, top, 0.5), girth * 0.45],
          [...top, girth * (kind.leader ? 0.12 : 0.2)],
        ]
      : [
          [X, -0.08, Z, girth * 1.2],
          [...fork, girth * 0.8],
          [...top, girth * 0.3],
        ],
    sides,
    detail ? 0.28 : 0,
  );
  // Scaffold limbs end inside the crown, each pushing out a broad lump of it.
  // The skeleton (the limbs, and the place, size and tone of every clump)
  // draws on R alike at both levels of detail, so a park's trees keep their
  // shape when its near trees take over from its distant ones; what only the
  // near tree has (twigs, the turn of each card) draws on D, the kit's own.
  const limbs = [];
  for (let i = 0; i < kind.limbs; i++) {
    const t = i / Math.max(1, kind.limbs - 1),
      az = phase + i * 2.4 + (R() - 0.5) * 0.5,
      out = [Math.cos(az), 0, Math.sin(az)];
    let start, end;
    if (kind.leader) {
      // Short limbs up a central leader, longest low down, angled upwards.
      start = mix(fork, top, 0.08 + 0.84 * t);
      const el = kind.aim[0] + (kind.aim[1] - kind.aim[0]) * R(),
        v = norm([out[0] * Math.cos(el), Math.sin(el), out[2] * Math.cos(el)]);
      end = mix(start, [start[0] + v[0], start[1] + v[1], start[2] + v[2]], exit(start, v, 0.9) * (0.7 + 0.2 * R()));
    } else {
      start = [fork[0] + out[0] * girth * 0.5, fork[1] + R() * 0.35, fork[2] + out[2] * girth * 0.5];
      const el = kind.aim[0] + (kind.aim[1] - kind.aim[0]) * R(),
        k = kind.reach[0] + (kind.reach[1] - kind.reach[0]) * R();
      end = [C[0] + out[0] * Math.cos(el) * A * k, C[1] + Math.sin(el) * B * k, C[2] + out[2] * Math.cos(el) * A * k];
    }
    const span = Math.hypot(end[0] - start[0], end[2] - start[2]),
      mid = mix(start, end, 0.45);
    // Limbs bow upwards; cherry limbs arch out and dip at their ends.
    mid[1] += span * (kind.droop ? 0.2 : 0.1);
    if (kind.droop) end[1] -= span * 0.06;
    const r0 = girth * (kind.leader ? 0.36 - 0.2 * t : Math.min(0.7, 1.9 / Math.sqrt(kind.limbs))),
      limb = [[...start, r0], [...mid, r0 * 0.62], [...end, r0 * 0.3]],
      // The near limb grows out of the trunk, its first ring buried in the
      // bark below the fork, so no cut end shows from beneath.
      root = kind.leader ? null : [fork[0] + (start[0] - fork[0]) * 0.2, fork[1] - girth * 1.8, fork[2] + (start[2] - fork[2]) * 0.2, r0 * 0.85],
      limbPhase = gust(),
      limbFree = freedom(end) * 0.85;
    sway.limb = limbPhase;
    sway.free = 0.03;
    sway.free1 = limbFree;
    if (detail) tube(root ? [root, ...limb] : limb, kind.leader ? 5 : 6);
    // A distant tree that has lost leaves shows its limbs through the twigs.
    else if (share < 0.7) tube([limb[0], limb[2]], 3);
    // The axis of this limb's share of the crown, in the crown's unit sphere.
    limbs.push({ start, mid, end, r0, phase: limbPhase, free: limbFree, w: norm([(end[0] - C[0]) / A, (end[1] - C[1]) / B, (end[2] - C[2]) / A]), group: [] });
  }
  const axes = limbs.map((L) => [L.w, L.phase]);
  // Clumps of leaves spread over the crown's outer layer on a jittered spiral,
  // turned for each tree, so no side of it is left bare. The layer swells
  // where a limb ends, so the crown is a few broad lumps under a ragged
  // outline, and a few clumps lie deeper in. Under the crown's middle the
  // layer opens round the trunk, where a crown is limbs and the shaded
  // undersides of the leaves above. Each clump hangs on the limb nearest its
  // direction, which sways it and sends a twig out to it.
  const want = Math.round(kind.clumps * 2 * Math.min(1.5, Math.max(0.45, (H / 8) ** 1.2))),
    low = -0.8,
    spacing = Math.sqrt((2 * PI * (1 - low)) / want),
    spin = R() * 2 * PI,
    clumps = [];
  for (let k = 0; k < want; k++) {
    const y = Math.max(low, Math.min(1, 1 - ((1 - low) * (k + 0.5)) / want + (R() - 0.5) * spacing * 0.7)),
      ring = Math.sqrt(1 - y * y),
      a = spin + k * 2.39996 + ((R() - 0.5) * spacing * 0.7) / Math.max(0.25, ring),
      u = [Math.cos(a) * ring, y, Math.sin(a) * ring];
    let L = limbs[0],
      near = -2;
    for (const l of limbs) {
      const d = u[0] * l.w[0] + u[1] * l.w[1] + u[2] * l.w[2];
      if (d > near) {
        near = d;
        L = l;
      }
    }
    const f = (0.86 + 0.14 * Math.max(0, near) ** 3) * (1 - 0.36 * R() ** 2),
      size = H * kind.clump * 0.74 * (0.7 + 0.6 * R()) * (1.12 - 0.25 * f),
      P = [C[0] + u[0] * A * f, Math.max(2.4 + size * 0.6, C[1] + u[1] * B * f * (y < 0 ? 0.9 : 1)), C[2] + u[2] * A * f];
    L.group.push([P, size]);
    clumps.push([P, size, 0.92 + 0.16 * R(), L.phase, freedom(P), mix(L.mid, L.end, 0.5), L, R() < 0.36]);
  }
  const groups = limbs.map((L) => L.group),
    // A point of a limb, 0 at its start, 0.45 at its middle and 1 at its end,
    // and the point of it nearest p.
    limbPoint = (L, g) => (g < 0.45 ? mix(L.start, L.mid, g / 0.45) : mix(L.mid, L.end, (g - 0.45) / 0.55)),
    limbNearest = (L, p) => {
      let best = 0,
        d2 = Infinity;
      for (const [a, b, g0, g1] of [
        [L.start, L.mid, 0, 0.45],
        [L.mid, L.end, 0.45, 1],
      ]) {
        const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          t = Math.min(1, Math.max(0, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1] + (p[2] - a[2]) * v[2]) / Math.max(1e-6, v[0] * v[0] + v[1] * v[1] + v[2] * v[2]))),
          q = mix(a, b, t),
          e = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
        if (e < d2) {
          d2 = e;
          best = g0 + (g1 - g0) * t;
        }
      }
      return best;
    };
  // A twig towards some of the clumps, and to nearly all of them once the
  // leaves are off and the branches show. It leaves its limb a little below
  // the limb's point nearest the clump, so it runs out at a slant, as
  // branches do, not square to the limb like the ribs of an umbrella.
  if (detail)
    for (const clump of clumps) {
      const [P, size, , , , , L, twigged] = clump;
      if (!twigged && !(share < 1 && S() < 1.15 - share)) continue;
      const g = Math.max(0.2, limbNearest(L, P) - 0.08 - 0.2 * (twigged ? D() : S())),
        from = limbPoint(L, g),
        // Bare, the branches thin out to the twigs; in leaf only the
        // thicker ones show between the clumps.
        rb = L.r0 * (share < 1 ? 0.23 : 0.3) * (1.2 - 0.5 * g),
        // The twig bows up a little on its way out, as shoots seek the light.
        bend = mix(from, P, 0.35 + 0.2 * D()),
        tip = mix(from, P, share < 1 ? 0.97 : 0.82),
        reach = Math.hypot(P[0] - from[0], P[1] - from[1], P[2] - from[2]);
      clump[5] = from;
      // Each bows its own way, so no two twigs off a limb run in step.
      bend[0] += (D() - 0.5) * 0.3 * reach;
      bend[1] += 0.06 * Math.hypot(P[0] - from[0], P[2] - from[2]) + (D() - 0.5) * 0.16 * reach;
      bend[2] += (D() - 0.5) * 0.3 * reach;
      sway.limb = L.phase;
      sway.free = 0.03 + (L.free - 0.03) * g;
      sway.free1 = freedom(P) * 0.9;
      // A bare branch runs straight, and off it one or two thinner shoots
      // fork towards the light: steeply up in a zelkova's vase, out and
      // level in a cherry, and one stiff one in a ginkgo.
      tube(share < 1 ? [[...from, rb], [...tip, rb * 0.2]] : [[...from, rb], [...bend, rb * 0.6], [...tip, rb * 0.3]], 3);
      if (share < 1) {
        const f0 = sway.free,
          f1 = sway.free1;
        for (let f = 0, n = kind.leader || S() < 0.5 ? 1 : 2; f < n; f++) {
          const t = 0.25 + 0.4 * S(),
            at = mix(from, tip, 0.45 + 0.55 * t),
            a = S() * 2 * PI,
            rise = kind.droop ? 0.25 : kind.leader ? 0.55 : 1,
            end2 = [at[0] + (tip[0] - bend[0]) * 0.5 + Math.cos(a) * size * 0.9, at[1] + size * (0.4 + rise * (0.5 + 0.6 * S())), at[2] + (tip[2] - bend[2]) * 0.5 + Math.sin(a) * size * 0.9];
          sway.free = f0 + (f1 - f0) * (0.45 + 0.55 * t);
          sway.free1 = Math.min(1, freedom(end2) * 0.95);
          tube([[...at, rb * 0.42], [...end2, rb * 0.12]], 3);
        }
      }
    }
  // The crown's inner masses (lobe() in treeKit), in leaf only: one round each
  // limb's end and one in the middle, or for a tree with a leader a few up
  // it, smaller in the lighter crowns. They hide the far side of the crown,
  // so the leaf cards are left to make its ragged outline and the sunlit
  // clumps over them, with darker leaves showing in the hollows between.
  // Held back (crownMasses): seen from beneath, or close by in shade, a mass
  // reads as a dark lid with no sky through it.
  // Their own sequence, so the rest of the tree keeps its shape.
  const core = crownMasses && share >= 1 && !blooming ? (kind.dense ? 0.36 : 0.3) : 0,
    lobes = [];
  if (core) {
    const L = random(Math.abs(Math.floor(X * 59 + Z * 83)) + 17);
    if (kind.leader)
      for (const t of [0.3, 0.55, 0.8]) lobes.push([mix(fork, top, t), A * (0.75 - 0.35 * t) * (0.9 + 0.2 * L()), B * 0.24, L(), sway.tree]);
    else {
      lobes.push([[C[0], C[1] + B * 0.06, C[2]], A * (core + 0.08), B * (core + 0.1), L(), sway.tree]);
      for (const [w, limbPhase] of axes)
        lobes.push([[C[0] + w[0] * A * 0.45, C[1] + w[1] * B * 0.45, C[2] + w[2] * A * 0.45], A * core * (0.85 + 0.3 * L()), B * core * 0.85 * (0.85 + 0.3 * L()), L(), limbPhase]);
    }
  }
  // The inner masses' leaves take the species' colour, as painted today, in
  // the shade of the crown: darker deep inside, low down, beneath each mass
  // and in the hollows where two meet.
  const coreMean = leafMeans[kind.cell],
    coreBase = leafMeans[leafCells.azalea],
    coreHue = coreMean && coreBase ? [0, 1, 2].map((k) => (0.62 * treeHue[k] * coreMean[k]) / Math.max(1e-4, coreBase[k])) : treeHue,
    lobeShade = (lb, tone) => (q) => {
      const [Lc, rx, ry] = lb,
        d = [(q[0] - C[0]) / A, (q[1] - C[1]) / B, (q[2] - C[2]) / A],
        depth = Math.hypot(d[0], d[1], d[2]),
        gC = norm([d[0] / A, d[1] / B, d[2] / A]),
        gL = norm([(q[0] - Lc[0]) / (rx * rx), (q[1] - Lc[1]) / (ry * ry), (q[2] - Lc[2]) / (rx * rx)]),
        n = norm([gC[0] * 0.45 + gL[0] * 0.55, gC[1] * 0.45 + gL[1] * 0.55 + 0.1, gC[2] * 0.45 + gL[2] * 0.55]);
      let ao = 1;
      for (const [M, mx, my] of lobes)
        if (M !== Lc) {
          const e = Math.hypot((q[0] - M[0]) / mx, (q[1] - M[1]) / my, (q[2] - M[2]) / mx);
          if (e < 1.35) ao *= 0.6 + 0.4 * Math.min(1, Math.max(0, (e - 0.9) / 0.45));
        }
      const k =
        tone *
        ao *
        (0.6 + 0.4 * Math.min(1, Math.max(0, (depth - 0.3) / 0.7))) *
        (0.82 + 0.18 * Math.min(1, Math.max(0, (d[1] + 1) / 2))) *
        (0.68 + 0.32 * Math.min(1, Math.max(0, gL[1] + 0.6)));
      return [n, [kit.tint.r * k * coreHue[0], kit.tint.g * k * coreHue[1], kit.tint.b * k * coreHue[2]]];
    },
    growLobes = (seg) => {
      for (const lb of lobes) {
        sway.limb = lb[4];
        kit.lobe(lb[0], lb[1], lb[2], seg, lb[3], lobeShade(lb, treeTone * (0.9 + 0.2 * lb[3])), (q) => freedom(q) * 0.85);
      }
    },
    // How deep a point lies in the inner masses: under 1 inside one.
    inCore = (P) => lobes.reduce((m, [L, rx, ry]) => Math.min(m, Math.hypot((P[0] - L[0]) / rx, (P[1] - L[1]) / ry, (P[2] - L[2]) / rx)), 9);
  // A bare limb's twigs as one broom from its middle out past its end: at a
  // distance the fine twigs of a whole limb read as a haze round it.
  const broom = (group, k = 1) => {
    const P = [0, 0, 0];
    for (const [q] of group) for (let k = 0; k < 3; k++) P[k] += q[k] / group.length;
    let extent = 0;
    for (const [q, s] of group) extent = Math.max(extent, Math.hypot(q[0] - P[0], q[1] - P[1], q[2] - P[2]) + s);
    const o = norm([P[0] - C[0], 0, P[2] - C[2]]),
      across = [-o[2], 0, o[0]],
      from = mix(kind.leader ? mix(fork, top, 0.3) : fork, P, kind.leader ? 0.45 : 0.35),
      len = Math.hypot(P[0] - from[0], P[1] - from[1], P[2] - from[2]) + extent * 0.75,
      dir = norm([P[0] - from[0], P[1] - from[1] + len * (kind.droop ? 0.1 : 0.45), P[2] - from[2]]),
      twig = color(kind.bark),
      hue = [twig.r / kit.tint.r, twig.g / kit.tint.g, twig.b / kit.tint.b];
    card(from, dir, across, len * k, Math.min(extent * 2.1, len * 1.25) * k, twigCells.broom, () => [norm([o[0], 0.6, o[2]]), 0.85, hue]);
  };
  // Near by, the twig sprays and branches make the crown, and a smaller broom
  // on each limb thickens its haze from afar.
  if (detail && share < 1)
    for (const group of groups) if (group.length && S() > share) broom(group, 0.8);
  if (!detail) {
    // The inner masses, coarser; one card per limb across its clumps, and,
    // without inner masses, a crossed pair through the middle, tinted from
    // the shared clump to this species' leaves.
    growLobes(5);
    const mean = leafMeans[kind.cell],
      base = leafMeans[leafCells.crown],
      hue = mean && base ? [0, 1, 2].map((k) => (treeHue[k] * mean[k]) / Math.max(1e-4, base[k])) : treeHue,
      shadeAt = (P, s) => crownShade(C, A, B, P, s, treeTone, hue);
    for (const [i, group] of groups.entries()) {
      if (!group.length) continue;
      sway.limb = limbs[i].phase;
      sway.free = 0.6;
      const P = [0, 0, 0];
      for (const [q] of group) for (let k = 0; k < 3; k++) P[k] += q[k] / group.length;
      let extent = 0;
      for (const [q, s] of group) extent = Math.max(extent, Math.hypot(q[0] - P[0], q[1] - P[1], q[2] - P[2]) + s);
      const o = norm([P[0] - C[0], 0, P[2] - C[2]]),
        across = [-o[2], 0, o[0]],
        size = Math.min(extent * 2, Math.max(A, B) * 1.6) * (lobes.length ? 0.82 : 1);
      if (share >= 1 && !blooming) card([P[0], P[1] - size * 0.5, P[2]], [0, 1, 0], across, size, size, leafCells.crown, shadeAt(P, size * 0.5));
      else {
        // Thinning or in flower: the limb's twigs, and over some of them the
        // species' sprays as painted today, as sparse as the near tree's, in
        // their own colours.
        broom(group);
        if (S() < leafShare) card([P[0], P[1] - size * 0.45, P[2]], norm([o[0] * 0.3, 1, o[2] * 0.3]), across, size * 0.9, size * 0.9, kind.cell, crownShade(C, A, B, P, size * 0.5, treeTone, treeHue));
      }
    }
    sway.limb = sway.tree;
    sway.free = 0.25;
    for (let i = 0; i < 2 && share >= 1 && !lobes.length; i++) {
      const a = phase + (i * PI) / 2,
        across = [Math.cos(a), 0, Math.sin(a)];
      // A cherry in flower fills out with its own blossom sprays.
      if (blooming) card([C[0], C[1] - B * 0.8, C[2]], [0, 1, 0], across, B * 1.6, A * 1.6, kind.cell, crownShade(C, A, B, C, Math.max(A, B), treeTone, treeHue));
      else card([C[0], C[1] - B * 0.95, C[2]], [0, 1, 0], across, B * 1.9, A * 1.8, leafCells.crown, shadeAt(C, Math.max(A, B)));
    }
    return;
  }
  // Within the outer layer, cards of the shared dense clump fill the crown,
  // turned every way and darker the deeper they lie: through the gaps of the
  // outer leaves the eye meets shaded leaves, not sky, except near the rim,
  // and from beneath they make the crown's ceiling of leaves. They stay
  // inside the outer layer, and are painted lighter than its clumps, as the
  // leaves within take the sky's light through the leaves above them, so a
  // crown in a shaded street stays green, not a black lid.
  // A thinning crown has no dense core left, and one in autumn colour tints
  // the shared clump to its species' leaves as painted today.
  // A cherry in flower fills its core with blossom sprays instead.
  growLobes(6);
  // A street tree stands in the shade of the buildings, where a full core
  // would read as a dark mass against the walls: it keeps a lighter one. A
  // cherry in full bloom is a cloud of blossom, its sprays open and airy, so
  // it takes twice the core.
  const inner = Math.round(want * kind.fill * (planted ? 0.4 : 1) * (blooming ? 2 : 1)),
    fill = lobes.length ? 0 : share < 1 && !blooming ? (share > 0.75 ? Math.round(inner * share * share) : 0) : inner,
    turned = share < 1 || season?.turn > 0.02 || season?.fresh > 0.02,
    mean = turned && leafMeans[kind.cell],
    base = turned && leafMeans[leafCells.crown],
    fillHue = mean && base ? [0, 1, 2].map((k) => (treeHue[k] * mean[k]) / Math.max(1e-4, base[k])) : treeHue;
  for (let i = 0; i < fill; i++) {
    const u = norm([D() - 0.5, (D() - 0.4) * 0.9, D() - 0.5]),
      k = 0.3 + 0.42 * D(),
      size = H * kind.clump * kind.leaf * (0.95 + 0.4 * D()),
      P = [C[0] + u[0] * A * k, Math.max(2.6 + size * 0.7, C[1] + u[1] * B * k), C[2] + u[2] * A * k],
      shade = crownShade(C, A, B, P, size, treeTone * (blooming ? 1 : 1.2), blooming ? treeHue : fillHue),
      dir = norm([D() - 0.5, D() - 0.35, D() - 0.5]),
      across = norm(cross(dir, norm([D() - 0.5, D() - 0.5, D() - 0.5])));
    sway.limb = gust();
    sway.free = 0.22 + 0.3 * k;
    if (Math.hypot(...across) < 0.5) continue;
    card([P[0] - dir[0] * size * 0.6, P[1] - dir[1] * size * 0.6, P[2] - dir[2] * size * 0.6], dir, across, size * 1.2, size * 1.4, blooming ? kind.cell : leafCells.crown, shade);
  }
  // Bare twigs take the bark's colour, lit from outside the crown like the
  // leaves, a little lighter than the trunk as thin twigs are.
  // Seen against the sky a twig shows mostly its shaded sides, so the sprays
  // are darker and greyer than the bark of the trunk in the sun.
  const twigTint = color(kind.bark),
    twigGrey = (twigTint.r + twigTint.g + twigTint.b) / 3,
    twigShade = (q) => {
      const d = norm([(q[0] - C[0]) / A, (q[1] - C[1]) / B + 0.15, (q[2] - C[2]) / A]);
      return [d, 0.62, [0, 1, 2].map((k) => (0.75 * [twigTint.r, twigTint.g, twigTint.b][k] + 0.25 * twigGrey) / [kit.tint.r, kit.tint.g, kit.tint.b][k])];
    };
  // Each clump: spray cards about the clump's outward direction, their twigs
  // entering from the crown side. Most lie along the crown's surface and
  // face out, as leaves turn to the light, so the crown reads full from any
  // side; the rest stand out from it and make its ragged rim.
  for (const [P, size, tone, limbPhase, free, root] of clumps) {
    // A clump deep in the inner masses never shows; one at their surface
    // needs fewer cards, as the mass fills in behind it.
    const sunk = lobes.length ? inCore(P) : 9;
    if (sunk < 0.5) continue;
    const cards = lobes.length ? (sunk > 0.8 && D() < 0.35 ? 3 : 2) : kind.cards;
    sway.limb = limbPhase;
    sway.free = free;
    const out = norm([(P[0] - C[0]) / (A * A), (P[1] - C[1]) / (B * B) + 0.4 / (B * B), (P[2] - C[2]) / (A * A)]),
      hue = [treeHue[0] * (1 + (D() - 0.5) * 0.08), treeHue[1], treeHue[2] * (1 + (D() - 0.5) * 0.1)],
      shade = crownShade(C, A, B, P, size, treeTone * tone, hue);
    for (let j = 0; j < cards; j++) {
      const v = norm([D() - 0.5, D() - 0.5, D() - 0.5]),
        leafy = share >= 1 || S() < leafShare;
      if (!leafy) {
        // Bare: two crossed sprays of twigs carry the clump's branch on
        // outwards, rising as each species grows (zelkova steeply, cherry
        // nearly level), so the branches fan out into their twigs instead of
        // a tangle of sprays turned every way; one of the two faces the eye
        // from any side.
        if (j > 1) continue;
        const o = norm([P[0] - root[0], P[1] - root[1], P[2] - root[2]]),
          dir = norm([o[0], o[1] + (kind.droop ? 0.12 : kind.leader ? 0.45 : 0.7), o[2]]),
          flat = cross(dir, [0, 1, 0]),
          a0 = norm(Math.hypot(...flat) > 0.1 ? flat : [1, 0, 0]),
          a1 = cross(dir, a0),
          turn = (j ? PI / 2 : 0) + (D() - 0.5) * 0.8,
          across = norm(a0.map((a, k) => a * Math.cos(turn) + a1[k] * Math.sin(turn))),
          len = size * (1.9 + 0.4 * D());
        card([P[0] - dir[0] * len * 0.22, P[1] - dir[1] * len * 0.22, P[2] - dir[2] * len * 0.22], dir, across, len, len * (0.8 + 0.2 * D()), twigCells[name], twigShade);
        continue;
      }
      const len = size * kind.leaf * (1.7 + 0.5 * D());
      let dir,
        across,
        l = len;
      if (D() < (j < cards - 1 ? 0.8 : 0.3)) {
        // Along the surface: the spray runs out a little from its twig and
        // faces out of the crown, tilted a little either way.
        const t = norm(cross(out, v));
        dir = norm([t[0] + out[0] * 0.4, t[1] + out[1] * 0.4 + 0.12, t[2] + out[2] * 0.4]);
        const side = norm(cross(out, dir)),
          lift = cross(dir, side),
          roll = (D() - 0.5) * 0.9;
        across = norm(side.map((s, k) => s * Math.cos(roll) + lift[k] * Math.sin(roll)));
      } else {
        // Standing out of the crown, turned about the outward direction, a
        // little shorter, so the rim is ragged rather than spiky.
        dir = norm([out[0] * 0.75 + v[0], out[1] * 0.75 + v[1] + 0.2, out[2] * 0.75 + v[2]]);
        l = len * 0.85;
        const face = norm(cross(dir, out)),
          roll = (D() - 0.5) * 1.4,
          up = cross(face, dir);
        across = norm(face.map((f, k) => f * Math.cos(roll) + up[k] * Math.sin(roll)));
      }
      card([P[0] - dir[0] * l * 0.42, P[1] - dir[1] * l * 0.42, P[2] - dir[2] * l * 0.42], dir, across, l, l * (0.85 + 0.25 * D()), kind.cell, shade);
    }
  }
  if (!shape?.bare) groundTufts(X, Z, girth, R);
  if (season && typeof fallenLeaves === 'function') fallenLeaves(X, Z, name, season, A, girth, planted);
}
// Clipped black pine: an S-bent trunk with branches ending in cloud pads, each
// pad a ring of needle cards round a flattened dome, dark beneath.
function pineTree(X, Z, H, girth, R, detail, phase, { tube, card, lobe, sway, tint }, treeHue, treeTone, D) {
  const { norm, cross } = treeMath,
    lean = [Math.cos(phase), 0, Math.sin(phase)],
    bend = (y) => {
      const t = y / H;
      return [X + lean[0] * H * (0.28 * Math.sin(t * PI * 0.9) - 0.1 * t), y, Z + lean[2] * H * (0.28 * Math.sin(t * PI * 0.9) - 0.1 * t)];
    },
    trunk = [0, 0.12, 0.35, 0.62, 0.9].map((t, k) => [...bend(t * H), girth * [1.3, 1.08, 0.95, 0.68, 0.32][k]]);
  trunk[0][1] = -0.08;
  trunk[0][0] = X;
  trunk[0][2] = Z;
  tube(detail ? trunk : [trunk[0], trunk[2], trunk[4]], detail ? 7 : 4, detail ? 0.22 : 0);
  const count = 6 + Math.floor(R() * 3),
    low = Math.max(2.6, H * 0.42);
  for (let k = 0; k <= count; k++) {
    const t = k / count,
      y = low + (H * 0.93 - low) * t,
      from = bend(Math.min(y, H * 0.9)),
      az = phase + PI * 0.7 + k * 2.3 + (R() - 0.5) * 0.6,
      reach = k === count ? 0 : H * (0.36 - 0.2 * t) * (0.8 + 0.4 * R()),
      end = [from[0] + Math.cos(az) * reach, y + (R() - 0.3) * 0.25, from[2] + Math.sin(az) * reach],
      size = H * 0.26 * (1.25 - 0.45 * t) * (0.85 + 0.3 * R()),
      C = [end[0], end[1] + size * 0.12, end[2]],
      A = size * 0.85,
      B = size * 0.36,
      shade = (tone) => crownShade(C, A, B, C, size, treeTone * tone, treeHue);
    // Each branch and its pad sway as one, more the further out it reaches.
    sway.limb = sway.gust();
    sway.free = 0.05;
    sway.free1 = 0.45 + reach / H;
    if (reach)
      tube(
        [
          [...from, girth * 0.32],
          [(from[0] + end[0]) / 2, (from[1] + end[1]) / 2 - 0.12, (from[2] + end[2]) / 2, girth * 0.2],
          [...end, girth * 0.1],
        ],
        detail ? 4 : 3,
      );
    // Each pad is a lumpy dome of needles (the dense middle of the pine cell,
    // opaque, in the crowns' material), lit on top and dark beneath, under a
    // ring of needle cards leaning out over it that make its ragged rim.
    // Up close a pad is a main tuft with one or two smaller ones beside it,
    // so its outline is a cloud, not a disc.
    // The pads are laid out alike at both levels of detail (R), so a pine
    // keeps its shape when its near level takes over; the cards' turns draw
    // on D.
    sway.free = sway.free1;
    const pads = [[C, A, B, size, detail ? 5 : 2, R()]];
    for (let j = 0, n = 1 + (R() < 0.6); j < n; j++) {
      const b = az + (j ? -1 : 1) * (0.8 + 0.8 * R()),
        k = 0.5 + 0.2 * R(),
        c = [C[0] + Math.cos(b) * A * (0.55 + 0.25 * R()), C[1] + (R() - 0.4) * B * 0.9, C[2] + Math.sin(b) * A * (0.55 + 0.25 * R())],
        seed = R();
      if (detail) pads.push([c, A * k, B * k * 1.1, size * k, 3, seed]);
    }
    for (const [c, a0, b0, s0, cards, seed] of pads) {
      const padShade = (q) => {
        const e = [(q[0] - c[0]) / a0, (q[1] - c[1]) / b0, (q[2] - c[2]) / a0],
          n = norm([e[0] * 0.6, e[1] * 1.4 + 0.25, e[2] * 0.6]),
          k = treeTone * (0.5 + 0.5 * Math.min(1, Math.max(0, e[1] * 0.6 + 0.55)));
        return [n, [tint.r * k * treeHue[0] * 0.9, tint.g * k * treeHue[1] * 0.9, tint.b * k * treeHue[2] * 0.9]];
      };
      if (!detail) {
        // From afar a pad is a lumpy dome under two crossed cards of tufts.
        lobe([c[0], c[1] - b0 * 0.35, c[2]], a0 * 0.55, b0 * 0.62, 5, seed, padShade, () => sway.free1, [0.05, 0.2, 0.69, 0.81]);
        for (let i = 0; i < cards; i++) {
          const a = az + (i * 2 * PI) / cards + D() * 0.5,
            out = [Math.cos(a), 0, Math.sin(a)],
            lean = 0.3 + 0.3 * D(),
            dir = norm([out[0] * lean, 1, out[2] * lean]);
          card([c[0] - out[0] * a0 * 0.25, c[1] - b0 * 1.1, c[2] - out[2] * a0 * 0.25], dir, [-out[2], 0, out[0]], s0 * 1.15, a0 * 2 * (0.9 + 0.2 * D()), leafCells.pine, shade(1));
        }
        continue;
      }
      // Near by, a pad is built of tufts: branchlets fan out level beneath
      // it from where its branch ends, and cards of tufted shoots stand up
      // and out all
      // over its dome and round its rim, with a few reaching out level
      // beneath, so its outline is ragged with sky between the tufts and
      // from below it shows the branchlets and the dark undersides of the
      // tufts rather than a lid.
      const main = cards > 3,
        spin = D() * 2 * PI,
        foot = [c[0], c[1] - b0 * 0.55, c[2]];
      for (let j = 0, n = main ? 4 : 3; j < n; j++) {
        const a = spin + (j * 2 * PI) / n + (D() - 0.5) * 0.8,
          r = a0 * (0.6 + 0.25 * D());
        tube(
          [
            [...foot, girth * 0.08],
            [foot[0] + Math.cos(a) * r * 0.5, foot[1] + b0 * 0.12, foot[2] + Math.sin(a) * r * 0.5, girth * 0.05],
            [foot[0] + Math.cos(a) * r, foot[1] + b0 * 0.3, foot[2] + Math.sin(a) * r, girth * 0.025],
          ],
          3,
        );
      }
      const over = main ? 18 : 10,
        under = main ? 6 : 3;
      for (let i = 0; i < over + under; i++) {
        const low = i >= over,
          t = low ? (i - over + 0.5) / under : (i + 0.5) / over,
          y = low ? -0.35 - 0.3 * D() : 0.95 - 1.15 * t + (D() - 0.5) * 0.12,
          ring = Math.sqrt(Math.max(0.05, 1 - y * y)),
          a = spin + i * 2.39996 + (D() - 0.5) * 0.5,
          u = [Math.cos(a) * ring, y, Math.sin(a) * ring],
          P = [c[0] + u[0] * a0 * 0.78, c[1] + u[1] * b0 * 0.55, c[2] + u[2] * a0 * 0.78],
          up = norm([u[0] / a0, u[1] / b0, u[2] / a0]),
          // Tufts stand up out of the pad, leaning out towards its rim;
          // beneath it they reach out level.
          dir = low
            ? norm([u[0], 0.05 + 0.25 * D(), u[2]])
            : norm([up[0] * 0.45 + (D() - 0.5) * 0.3, 1, up[2] * 0.45 + (D() - 0.5) * 0.3]),
          tangent = norm([-Math.sin(a), 0, Math.cos(a)]),
          lift = cross(dir, tangent),
          roll = (D() - 0.5) * 1.1,
          across = norm(tangent.map((v, k) => v * Math.cos(roll) + lift[k] * Math.sin(roll))),
          len = s0 * (main ? 0.56 : 0.6) * (0.85 + 0.3 * D());
        card(
          [P[0] - dir[0] * len * 0.4, P[1] - dir[1] * len * 0.4, P[2] - dir[2] * len * 0.4],
          dir,
          across,
          len,
          len * (0.95 + 0.2 * D()),
          leafCells.pine,
          crownShade(c, a0, b0, P, len * 0.5, treeTone * (low ? 0.62 : 0.86 + 0.22 * Math.max(0, y)), treeHue),
          0.1,
        );
      }
    }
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
        // The blades' tips sway; where they spring from stays put.
        if (typeof windSet === 'function') windSet(leaves, n0 + j, 0, 0, (((x * 0.37 + z * 0.23) % 1) + 1) % 1, j < 2 ? 0 : 0.5);
      }
      leaves.u.push(0.503, 0.997, 0.747, 0.997, 0.747, 0.503, 0.503, 0.503);
      leaves.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
    }
  }
}
// Park trees load with their sector as distant trees, and swap to full trees
// once the sector is close. Their meshes join the sector group, so the
// loader disposes of them with it.
// A generator: updateCity runs it through, and while you walk it grows the
// trees a tree at a time between frames (cityWork in src/city.js).
function* sectorTrees(s, distance) {
  if (s.treeHost !== s.group) {
    s.treeHost = s.group;
    s.treeFar = s.treeNear = null;
  }
  if (!s.trees.length) return;
  s.shrubs ||= s.trees.map(([x, z]) => treeShrub(x, z)).filter(Boolean);
  const adopt = function* (detail) {
    const g = yield* combineSteps(
        (function* () {
          for (const [x, z, h] of s.trees) {
            growTree(x, z, h, detail, false);
            yield;
          }
          if (detail) s.shrubs.forEach(azaleaDome);
        })(),
      ),
      meshes = [...g.children];
    scene.remove(g);
    for (const m of meshes) s.group.add(m);
    return meshes;
  };
  const near = distance < (s.treeNear ? 172 : 136);
  if (!s.treeFar) s.treeFar = yield* adopt(0);
  if (near && !s.treeNear) s.treeNear = yield* adopt(1);
  if (!near && s.treeNear) {
    for (const m of s.treeNear) {
      s.group.remove(m);
      m.geometry.dispose();
    }
    s.treeNear = null;
  }
  // The distant trees are set aside while the near ones stand, so farSync
  // (src/sky.js) leaves them hidden instead of showing every batch in reach.
  for (const m of s.treeFar) {
    m.userData.setAside = !!s.treeNear;
    m.visible = !s.treeNear;
  }
}
