// The life of Sensō-ji's court in front of the main hall: the bronze incense
// burner (jōkōro) on the approach's axis with its smoke, the fortune-slip
// (omikuji) stations either side of the hall's steps with their drawers and
// canisters, the racks where the slips are tied, and the candle stand.
// Original interpretation; siting and sizes are approximate, in metres. The
// offertory box stands on the hall's porch (offertoryBox() in
// hall-entrance.js).
//
// templeGrounds() runs inside the court's batches (landmarks.js), whose
// finishes the pieces share, so their wood, lacquer, stone and iron add no
// draw. The cast metal (bronze, steel and the ash in the bowl) is one batch
// that carries its own normals, in the temple's program (templeOwn() in
// temple-finish.js); the paper labels, slips and candles are one in the
// plain finish, the slips' loose ends moving in the wind (wind.js). The
// smoke and the candle flames are one mesh of quads facing the camera,
// moved and lit on the GPU on life time (groundsSmoke()).
const groundsBurnerAt = [3.1, -412],
  groundsCandlesAt = [-4.4, -418.2],
  // The main hall's frame (mainHall() in landmarks.js): its porch's front
  // edge is at local z 20.5, its steps run out to 23.4.
  groundsHall = [8, -453, 0.08],
  groundsBronze = 0x43392d,
  groundsCast = 0x3d3329,
  groundsRubbed = 0x7a5c3c,
  groundsSteel = 0xb8b8b8,
  groundsAsh = 0x6a6a6a,
  groundsWax = 0xf1ede3,
  groundsPaper = 0xf2eee4;

// Builds the grounds into the batch in hand (the court's), once.
function templeGrounds() {
  if (materials.round_bronze) return;
  templeOwn('bronze', 'bronze', materials.templeIron?.map || null, 0.3, { roughness: 0.5, metalness: 0.6 });
  materials.round_bronze = materials.bronze;
  at(groundsBurnerAt[0], groundsBurnerAt[1], 0.076, groundsBurner);
  const [hx, hz, hyaw] = groundsHall;
  at(hx, hz, hyaw, () => {
    for (const s of [-1, 1]) {
      at(s * 18.3, 20.55, 0, () => groundsStation(s));
      at(s * 21.45, 21.75, 0, () => groundsRack(s));
    }
  });
  const flames = [];
  at(groundsCandlesAt[0], groundsCandlesAt[1], 0.076, () => groundsCandles(flames));
  groundsSmoke([groundsBurnerAt[0], 0, groundsBurnerAt[1]], flames);
}

// The batch of cast metal: its corners carry normals ('round_' keys, as
// templePole() in temple-finish.js), so curved bronze shades smoothly and
// the flat pieces keep their facets. Each piece below adds to it.
function groundsBatch() {
  const g = buf('round_bronze');
  g.n ||= [];
  return g;
}
// A face of the batch, flat: its normal from its winding.
function groundsQuad(a, b, c, d, tint, u = 1, v = 1, ox = 0, oy = 0) {
  const g = groundsBatch(),
    col = color(tint),
    n = g.p.length / 3,
    e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  let nx = e1[1] * e2[2] - e1[2] * e2[1],
    ny = e1[2] * e2[0] - e1[0] * e2[2],
    nz = e1[0] * e2[1] - e1[1] * e2[0];
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l;
  ny /= l;
  nz /= l;
  for (const p of [a, b, c, d]) {
    g.p.push(p[0], p[1], p[2]);
    g.n.push(nx, ny, nz);
    g.c.push(col.r, col.g, col.b);
  }
  g.u.push(ox, oy, ox + u, oy, ox + u, oy + v, ox, oy + v);
  g.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
}
// A box of the batch, in the current frame: base centre (x, y, z).
function groundsBox(x, y, z, w, h, d, tint) {
  const a = x - w / 2,
    b = x + w / 2,
    l = z - d / 2,
    r = z + d / 2,
    t = y + h,
    s = 1 / 1.4;
  const p = pos(a, y, r), q = pos(b, y, r), S = pos(b, y, l), u = pos(a, y, l),
    P = pos(a, t, r), Q = pos(b, t, r), R = pos(b, t, l), U = pos(a, t, l);
  groundsQuad(p, q, Q, P, tint, w * s, h * s);
  groundsQuad(q, S, R, Q, tint, d * s, h * s);
  groundsQuad(S, u, U, R, tint, w * s, h * s);
  groundsQuad(u, p, P, U, tint, d * s, h * s);
  groundsQuad(P, Q, R, U, tint, w * s, d * s);
  groundsQuad(u, S, q, p, tint, w * s, d * s);
}
// A surface of revolution in the batch, smooth: rings of [radius, height,
// tint] from one end of the profile to the other, n sides, about the frame's
// vertical through (cx, cz), or about its z axis through (cx, cy) with the
// height along z. A ring given twice makes a crease.
function groundsLathe(rings, n, { cx = 0, cy = 0, cz = 0, axis = 'y', from = 0, to = 2 * PI } = {}) {
  const g = groundsBatch(),
    [ox, oz] = world(0, 0),
    turn = (dx, dz) => {
      const [u, v] = world(dx, dz);
      return [u - ox, v - oz];
    },
    place = axis === 'y' ? (r, h, s, c) => [cx + s * r, h, cz + c * r] : (r, h, s, c) => [cx + s * r, cy + c * r, h],
    aim = axis === 'y' ? (nr, nh, s, c) => [s * nr, nh, c * nr] : (nr, nh, s, c) => [s * nr, c * nr, nh],
    m = rings.length,
    first = g.p.length / 3,
    widest = Math.max(...rings.map((r) => r[0])),
    wraps = Math.max(1, Math.round(((to - from) * widest) / 1.4));
  let along = 0;
  for (let j = 0; j < m; j++) {
    const a = rings[Math.max(0, j - 1)],
      b = rings[Math.min(m - 1, j + 1)],
      dr = b[0] - a[0],
      dh = b[1] - a[1],
      l = Math.hypot(dr, dh) || 1,
      [r, h, tint] = rings[j],
      col = color(tint);
    if (j) along += Math.hypot(r - rings[j - 1][0], h - rings[j - 1][1]);
    for (let i = 0; i <= n; i++) {
      const t = from + ((to - from) * i) / n,
        s = Math.sin(t),
        c = Math.cos(t),
        [x, y, z] = place(r, h, s, c),
        [dx, dy, dz] = aim(dh / l, -dr / l, s, c),
        [wx, wz] = turn(dx, dz);
      g.p.push(...pos(x, y, z));
      g.n.push(wx, dy, wz);
      g.c.push(col.r, col.g, col.b);
      g.u.push(along / 1.4, (i / n) * wraps);
    }
  }
  // Wound so that each face turns its front the way its normals point.
  for (let j = 0; j < m - 1; j++)
    for (let i = 0; i < n; i++) {
      const k = first + j * (n + 1) + i;
      groundsFace(g, k, k + 1, k + n + 2, k + n + 1);
    }
}
// Two triangles a b c, a c d, turned to face the normal at a.
function groundsFace(g, a, b, c, d) {
  const P = g.p,
    N = g.n,
    e = (i, j, k) => P[j * 3 + k] - P[i * 3 + k],
    cx = e(a, b, 1) * e(a, c, 2) - e(a, b, 2) * e(a, c, 1),
    cy = e(a, b, 2) * e(a, c, 0) - e(a, b, 0) * e(a, c, 2),
    cz = e(a, b, 0) * e(a, c, 1) - e(a, b, 1) * e(a, c, 0),
    nx = N[a * 3] + N[c * 3],
    ny = N[a * 3 + 1] + N[c * 3 + 1],
    nz = N[a * 3 + 2] + N[c * 3 + 2];
  if (cx * nx + cy * ny + cz * nz >= 0) g.i.push(a, b, c, a, c, d);
  else g.i.push(a, c, b, a, d, c);
}
// A tube through points [x, y, z] of the frame with radii r, n sides,
// smooth; its rings lie across the path.
function groundsTube(path, radii, n, tint) {
  const g = groundsBatch(),
    [ox, oz] = world(0, 0),
    first = g.p.length / 3,
    col = color(tint);
  for (let j = 0; j < path.length; j++) {
    const a = path[Math.max(0, j - 1)],
      b = path[Math.min(path.length - 1, j + 1)];
    let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const lt = Math.hypot(...t);
    t = t.map((v) => v / lt);
    // Across the path: the frame's x, less its share along the path.
    let u = [1 - t[0] * t[0], -t[0] * t[1], -t[0] * t[2]];
    const lu = Math.hypot(...u);
    u = u.map((v) => v / lu);
    const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    for (let i = 0; i <= n; i++) {
      const q = (i / n) * 2 * PI,
        c = Math.cos(q),
        s = Math.sin(q),
        d = [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s],
        p = path[j],
        [wx, wz] = world(d[0], d[2]);
      g.p.push(...pos(p[0] + d[0] * radii[j], p[1] + d[1] * radii[j], p[2] + d[2] * radii[j]));
      g.n.push(wx - ox, d[1], wz - oz);
      g.c.push(col.r, col.g, col.b);
      g.u.push(j * 0.1, i / n);
    }
  }
  for (let j = 0; j < path.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const k = first + j * (n + 1) + i;
      groundsFace(g, k, k + 1, k + n + 2, k + n + 1);
    }
}
// A ring (torus) in the frame's x-y plane round (x, y, z): radius R, its
// metal r thick.
function groundsRing(x, y, z, R, r, tint, n = 16, m = 6) {
  const g = groundsBatch(),
    [ox, oz] = world(0, 0),
    first = g.p.length / 3,
    col = color(tint);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * PI;
    for (let j = 0; j <= m; j++) {
      const b = (j / m) * 2 * PI,
        d = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)],
        [wx, wz] = world(d[0], d[2]);
      g.p.push(...pos(x + R * Math.cos(a) + r * d[0], y + R * Math.sin(a) + r * d[1], z + r * d[2]));
      g.n.push(wx - ox, d[1], wz - oz);
      g.c.push(col.r, col.g, col.b);
      g.u.push(i / n, j / m);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const k = first + i * (m + 1) + j;
      groundsFace(g, k, k + 1, k + m + 2, k + m + 1);
    }
}

// The incense burner, in its own frame on the axis: an octagonal granite
// plinth, four cabriole legs with paws, the cast bowl with its banded
// belly, flared lip and two lion masks holding rings, the ash with bundles
// of incense burning in it, four posts carrying a hipped roof of cast tiles
// and a jewel finial. The rim stands 1.62 m up; a person stands 1.5 m from
// the centre clear of the plinth.
function groundsBurner() {
  const r = random(7307);
  // The plinth: two courses with chamfered edges, in the court's granite.
  const oct = (rad, y) => Array.from({ length: 9 }, (_, i) => {
    const a = PI / 8 + (i * PI) / 4;
    return pos(rad * Math.sin(a), y, rad * Math.cos(a));
  });
  const courses = [
    [1.16, 0, 0x8a8881], [1.16, 0.15, 0xbeb8ac], [1.11, 0.19, 0xc2bbb1], [0.98, 0.19, 0xbeb8ac],
    [0.98, 0.29, 0xbeb8ac], [0.94, 0.32, 0xc2bbb1], [0, 0.33, 0xbeb8ac],
  ];
  for (let j = 1; j < courses.length; j++) {
    const [ra, ya] = courses[j - 1], [rb, yb, tint] = courses[j], A = oct(ra, ya), B = oct(rb, yb);
    const [, shade, scale] = finishSurface(tint);
    for (let i = 0; i < 8; i++)
      quad(A[i], A[i + 1], B[i + 1], B[i], shade, 'stone', 0.9 / scale, Math.hypot(rb - ra, yb - ya) / scale, i * 0.37, j * 0.21);
  }
  const foot = [];
  for (let i = 0; i < 8; i++) {
    const a = PI / 8 + (i * PI) / 4;
    foot.push(...world(1.16 * Math.sin(a), 1.16 * Math.cos(a)));
  }
  block(foot);

  // Four legs, bowed out at the knee and in at the ankle, on paws.
  for (let k = 0; k < 4; k++)
    at(0, 0, PI / 4 + (k * PI) / 2, () => {
      const path = [[0, 0.74, 0.52], [0, 0.66, 0.66], [0, 0.56, 0.75], [0, 0.46, 0.74], [0, 0.39, 0.7], [0, 0.35, 0.73]];
      groundsTube(path, [0.075, 0.08, 0.072, 0.056, 0.05, 0.055], 10, groundsBronze);
      groundsLathe([[0, 0.33, groundsCast], [0.07, 0.335, groundsCast], [0.085, 0.36, groundsBronze], [0.07, 0.4, groundsBronze], [0, 0.41, groundsBronze]], 10, { cz: 0.79 });
      for (const s of [-1, 1]) groundsLathe([[0, 0.33, groundsCast], [0.03, 0.34, groundsCast], [0.032, 0.37, groundsBronze], [0, 0.38, groundsBronze]], 6, { cx: s * 0.06, cz: 0.85 });
    });

  // The bowl, from its underside round the belly to the lip and down the
  // inside to the ash. The rim and the shoulder are worn bright by hands.
  const B = groundsBronze, C = groundsCast, W = groundsRubbed, A = groundsAsh;
  groundsLathe([
    [0, 0.56, C], [0.3, 0.565, C], [0.5, 0.6, C], [0.66, 0.66, B], [0.79, 0.76, B], [0.885, 0.9, B],
    [0.94, 1.03, B], [0.955, 1.04, B], [0.97, 1.05, W], [0.97, 1.075, W], [0.955, 1.085, B],
    [0.965, 1.2, B], [0.96, 1.3, B], [0.968, 1.31, W], [0.968, 1.335, W], [0.95, 1.345, B],
    [0.92, 1.41, B], [0.9, 1.45, C], [0.905, 1.48, B], [0.95, 1.51, B], [0.99, 1.54, W], [1.0, 1.575, W],
    [1.0, 1.575, W], [0.99, 1.605, W], [0.965, 1.622, W], [0.905, 1.624, W], [0.905, 1.624, W],
    [0.885, 1.6, B], [0.865, 1.53, C], [0.86, 1.48, C], [0.86, 1.48, A], [0.62, 1.5, A], [0.3, 1.515, A], [0, 1.52, A],
  ], 40);

  // Two lion masks on the belly, each holding a ring in its mouth, and the
  // temple's crest cast on the front and back.
  for (const side of [-1, 1])
    at(0, 0, (side * PI) / 2, () => {
      groundsLathe([
        [0, 0.925, C], [0.135, 0.925, C], [0.145, 0.955, B], [0.13, 0.99, B], [0.105, 1.005, W],
        [0.085, 1.03, B], [0.055, 1.05, W], [0.02, 1.058, W], [0, 1.06, W],
      ], 18, { cy: 1.24, axis: 'z' });
      // The mane in locks round the face.
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6;
        groundsLathe([[0, 0.96, C], [0.028, 0.965, B], [0.024, 0.99, B], [0, 1.0, B]], 6, { cx: Math.sin(a) * 0.13, cy: 1.24 + Math.cos(a) * 0.13, axis: 'z' });
      }
      groundsRing(0, 1.17, 1.06, 0.078, 0.013, W, 18, 6);
    });
  for (const a of [0, PI])
    at(0, 0, a, () => {
      groundsLathe([[0, 0.94, C], [0.115, 0.94, C], [0.12, 0.962, B], [0.1, 0.972, B], [0.06, 0.976, W], [0, 0.978, B]], 16, { cy: 1.17, axis: 'z' });
      for (let i = 0; i < 3; i++) {
        const q = (i * 2 * PI) / 3;
        groundsLathe([[0, 0.97, B], [0.022, 0.975, B], [0, 0.985, B]], 6, { cx: Math.sin(q) * 0.05, cy: 1.17 + Math.cos(q) * 0.05, axis: 'z' });
      }
    });

  // Bundles of incense stand in the ash at all angles, burning at the top;
  // a few spent stubs lie between them.
  for (let i = 0; i < 34; i++) {
    const a = r() * 2 * PI,
      d = 0.12 + Math.sqrt(r()) * 0.6,
      x = Math.sin(a) * d,
      z = Math.cos(a) * d,
      len = 0.1 + r() * 0.16,
      lean = 0.12 + r() * 0.35,
      dir = r() * 2 * PI,
      top = [x + Math.sin(dir) * lean * len, 1.505 + len, z + Math.cos(dir) * lean * len];
    groundsTube([[x, 1.48, z], top], [0.016, 0.014], 5, 0x3a3a24);
    // The burning end: grey ash over a faint ember (the ash finish).
    groundsBox(top[0], top[1] - 0.014, top[2], 0.032, 0.024, 0.032, groundsAsh);
  }
  for (let i = 0; i < 9; i++) {
    const a = r() * 2 * PI, d = r() * 0.7;
    groundsBox(Math.sin(a) * d, 1.505, Math.cos(a) * d, 0.012, 0.012, 0.05 + r() * 0.06, 0x2e2a20);
  }

  // Four posts on the rim carry a square frame under the roof.
  for (let k = 0; k < 4; k++) {
    const a = PI / 4 + (k * PI) / 2,
      cx = Math.sin(a) * 0.935,
      cz = Math.cos(a) * 0.935;
    groundsLathe([
      [0.07, 1.623, C], [0.072, 1.65, B], [0.055, 1.67, B], [0.047, 1.7, B], [0.045, 2.4, B],
      [0.058, 2.43, B], [0.062, 2.47, B], [0.05, 2.5, C],
    ], 12, { cx, cz });
  }
  const half = 0.661;
  for (const s of [-1, 1]) {
    groundsBox(0, 2.48, s * half, 1.46, 0.12, 0.1, groundsCast);
    groundsBox(s * half, 2.48, 0, 0.1, 0.12, 1.46, groundsCast);
  }
  groundsRoof();
  // The jewel finial on a lotus collar.
  groundsBox(0, 3.3, 0, 0.34, 0.05, 0.34, groundsCast);
  groundsLathe([
    [0.17, 3.33, B], [0.19, 3.36, B], [0.15, 3.42, B], [0.09, 3.45, C], [0.1, 3.48, B], [0.16, 3.52, B],
    [0.175, 3.56, B], [0.13, 3.585, C], [0.135, 3.6, B], [0.165, 3.67, B], [0.168, 3.74, B], [0.14, 3.82, B],
    [0.09, 3.9, B], [0.04, 3.97, B], [0, 4.03, B],
  ], 20);
}
// The burner's hipped roof: four slopes of cast roll tiles that sweep up a
// little at the corners, raised hips, a fascia and a soffit back to the
// frame on the posts.
function groundsRoof() {
  const eave = 1.3,
    top = 0.16,
    rise = (u, t) => 2.66 + 0.1 * t + 0.58 * t * t + 0.14 * u ** 6 * (1 - t) ** 2,
    point = (u, t, lift = 0) => {
      const r = eave - (eave - top) * t;
      return pos(u * r, rise(u, t) + lift, r);
    },
    roof = 0x4b4335;
  for (let side = 0; side < 4; side++)
    at(0, 0, (side * PI) / 2, () => {
      for (let i = 0; i < 12; i++) {
        const a = i / 6 - 1,
          b = a + 1 / 6;
        for (let j = 0; j < 9; j++) {
          const t = j / 9,
            n = (j + 1) / 9;
          groundsQuad(point(a, t), point(b, t), point(b, n), point(a, n), roof, 0.2, 0.15, i * 0.2, j * 0.15);
        }
        groundsQuad(point(a, 0, -0.075), point(b, 0, -0.075), point(b, 0), point(a, 0), groundsCast, 0.2, 0.05);
        const soffit = (u) => pos(u * 0.711, 2.6, 0.711);
        groundsQuad(soffit(a), soffit(b), point(b, 0, -0.075), point(a, 0, -0.075), groundsCast, 0.2, 0.4);
      }
      // Roll tiles down each slope, and the raised hip at its left corner.
      for (let k = -4; k <= 4; k++) {
        const u = k / 4.6;
        for (let j = 0; j < 8; j++) {
          const t = j / 9,
            n = (j + 1) / 9,
            du = (q) => 0.02 / (eave - (eave - top) * q);
          groundsQuad(point(u - du(t), t), point(u, t, 0.022), point(u, n, 0.022), point(u - du(n), n), roof, 0.05, 0.15);
          groundsQuad(point(u, t, 0.022), point(u + du(t), t), point(u + du(n), n), point(u, n, 0.022), roof, 0.05, 0.15);
        }
      }
      // The hip at this slope's left corner: a raised ridge over the seam
      // with the next slope, whose edge runs at (-r, r - 0.045) here.
      for (let j = 0; j < 9; j++) {
        const t = j / 9,
          n = (j + 1) / 9,
          ra = eave - (eave - top) * t,
          rb = eave - (eave - top) * n,
          mine = (q, r) => pos(-r + 0.045, rise(-1 + 0.045 / r, q), r),
          apex = (q, r) => pos(-r, rise(-1, q) + 0.05, r),
          next = (q, r) => pos(-r, rise(1 - 0.045 / r, q), r - 0.045);
        groundsQuad(mine(t, ra), apex(t, ra), apex(n, rb), mine(n, rb), groundsCast, 0.05, 0.15);
        groundsQuad(apex(t, ra), next(t, ra), next(n, rb), apex(n, rb), groundsCast, 0.05, 0.15);
      }
    });
}

// A fortune-slip station against the hall's base beside the steps (s: -1
// west, 1 east), facing the court: a case of 100 numbered drawers above a
// counter with hexagonal canisters to shake a numbered stick from, an
// offering box and a light under the cornice.
function groundsStation(s) {
  const r = random(s > 0 ? 6121 : 6143);
  obstacle(0, 0.47, 2.24, 0.98);
  // The counter and the case, framed in lacquered posts.
  box(0, 0, 0.45, 2.04, 0.9, 0.9, wood);
  box(0, 0.9, 0.47, 2.12, 0.05, 0.96, 0x663321);
  box(0, 0.95, 0.3, 2.04, 1.22, 0.6, wood);
  for (const x of [-1.02, 1.02])
    for (const z of [0.04, 0.6]) box(x, 0, z, 0.085, 2.22, 0.085, red);
  box(0, 2.17, 0.32, 2.26, 0.1, 0.74, red);
  box(0, 2.27, 0.32, 2.16, 0.07, 0.68, dark);
  box(0, 0.12, 0.905, 2.0, 0.6, 0.012, 0x663321);
  for (const x of [-0.5, 0.5]) box(x, 0.15, 0.91, 0.84, 0.54, 0.02, wood);
  // 100 drawers in ten rows: each front a little proud of the case, with a
  // paper label, its number blurred to two dark marks, and a small pull.
  const cols = 10, rows = 10, w = 0.168, h = 0.1, x0 = -0.84, y0 = 1.03, z = 0.602;
  for (let i = 0; i <= cols; i++) box(x0 + i * w, y0 - 0.006, z, 0.012, rows * h + 0.012, 0.026, 0x663321);
  for (let j = 0; j <= rows; j++) box(0, y0 + j * h - 0.006, z, cols * w + 0.012, 0.012, 0.026, 0x663321);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = x0 + (i + 0.5) * w,
        y = y0 + j * h,
        open = r() < 0.03 ? 0.02 + r() * 0.04 : 0;
      wall(x, y + 0.006, z + 0.004 + open, w - 0.012, h - 0.012, r() < 0.5 ? wood : 0x663321);
      wall(x, y + 0.035, z + 0.007 + open, 0.036, 0.05, groundsPaper);
      wall(x, y + 0.062, z + 0.008 + open, 0.011 + r() * 0.006, 0.017, 0x2b2622);
      wall(x, y + 0.042, z + 0.008 + open, 0.013 + r() * 0.006, 0.015, 0x2b2622);
      groundsBox(x, y + 0.017, z + 0.006 + open, 0.03, 0.01, 0.014, groundsRubbed);
    }
  // Canisters on the counter, one laid on its side, and the offering box.
  for (const [x, lying] of [[-0.62, false], [-0.3, false], [0.05, true], [0.36, false]]) {
    if (lying)
      at(x, 0.72, PI / 2, () => {
        for (let k = 0; k < 6; k++) {
          const a = (k * PI) / 3, b = ((k + 1) * PI) / 3, R = 0.052;
          const e = (q, zz) => pos(Math.sin(q) * R, 1.0 + Math.cos(q) * R, zz);
          groundsQuad(e(a, -0.15), e(b, -0.15), e(b, 0.15), e(a, 0.15), groundsSteel, 0.1, 0.3);
        }
      });
    else
      for (let k = 0; k < 6; k++) {
        const a = (k * PI) / 3, b = ((k + 1) * PI) / 3, R = 0.052;
        const e = (q, y) => pos(x + Math.sin(q) * R, y, 0.72 + Math.cos(q) * R);
        groundsQuad(e(a, 0.95), e(b, 0.95), e(b, 1.27), e(a, 1.27), groundsSteel, 0.1, 0.3);
        groundsQuad(e(a, 1.27), e(b, 1.27), pos(x, 1.275, 0.72), pos(x, 1.275, 0.72), groundsSteel, 0.1, 0.1);
      }
  }
  box(0.72, 0.95, 0.74, 0.3, 0.2, 0.22, 0x663321);
  box(0.72, 1.15, 0.74, 0.2, 0.012, 0.03, 0x2b2622);
  // A light under the cornice for the evening.
  box(0, 2.12, 0.62, 1.6, 0.03, 0.04, cream, 'glow');
  luminaire(0, 0.95, 0.5, 2.1);
  // A few slips left on the counter.
  for (let k = 0; k < 4; k++) {
    const x = -0.9 + r() * 0.5, zz = 0.8 + r() * 0.1;
    at(x, zz, r() * PI, () => floor(0, 0.951 + k * 0.001, 0, 0.05, 0.16, groundsPaper));
  }
}

// A rack where the slips are tied: two posts, four rails thick with knotted
// paper, their loose ends stirring in the breeze.
function groundsRack(s) {
  const r = random(s > 0 ? 6311 : 6337);
  obstacle(0, 0, 2.06, 0.34);
  for (const x of [-0.96, 0.96]) {
    box(x, 0, 0, 0.06, 1.78, 0.06, dark);
    box(x, 0, 0, 0.12, 0.04, 0.5, dark);
  }
  box(0, 1.78, 0, 2.08, 0.05, 0.12, dark);
  const g = buf('plain');
  for (const y of [0.92, 1.16, 1.4, 1.64]) {
    box(0, y, 0, 1.92, 0.016, 0.016, dark);
    for (let x = -0.9; x < 0.9; x += 0.034 + r() * 0.018) {
      const tint = r() < 0.12 ? 0xe9e2d4 : r() < 0.2 ? 0xf6f1e6 : groundsPaper,
        side = r() < 0.5 ? -1 : 1,
        lean = (r() - 0.5) * 0.5,
        hang = 0.035 + r() * 0.035,
        stub = 0.018 + r() * 0.02;
      at(x, side * 0.004, (r() - 0.5) * 0.6, () => {
        // The knot round the rail.
        wall(0, y - 0.016, 0.011, 0.02, 0.034, tint);
        wall(0, y - 0.016, -0.011, 0.02, 0.034, tint);
        // The upper end, standing stiffly up from the knot.
        quad(pos(-0.007, y + 0.012, 0.004), pos(0.007, y + 0.012, 0.004),
          pos(0.007 + lean * stub, y + 0.012 + stub, 0.006), pos(-0.007 + lean * stub, y + 0.012 + stub, 0.006), tint);
        // The lower end hangs free and moves (marked as windLinen() does).
        const n = g.p.length / 3, col = color(tint), phase = r();
        for (const [a, b, free] of [[-1, 0, 0.12], [1, 0, 0.11], [1, 1, 0], [-1, 1, 0]]) {
          g.p.push(...pos(a * 0.008 - lean * hang * (1 - b), y - 0.018 - hang * (1 - b), 0.006));
          g.c.push(col.r, col.g, col.b);
          g.u.push(-10000 + free, (phase + (a > 0 ? 0.05 : 0)) % 1);
        }
        g.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
      });
    }
  }
  const [wx, wz] = world(0, 0);
  if (typeof windSpot === 'function') windSpot(wx, 1.3, wz, 1.4);
}

// The candle stand: a covered metal tray of spikes on a cabinet, with
// candles of several lengths burning and their wax run down the spikes.
// flames gathers the world position of each flame.
function groundsCandles(flames) {
  const r = random(5531);
  obstacle(0, 0, 1.3, 0.8);
  box(0, 0, 0, 1.28, 0.14, 0.78, 0xbeb8ac);
  box(0, 0.14, 0, 1.14, 0.7, 0.62, wood);
  box(0, 0.2, 0.312, 0.9, 0.56, 0.012, 0x663321);
  groundsBox(0, 0.84, 0, 1.2, 0.035, 0.7, groundsSteel);
  for (const s of [-1, 1]) {
    groundsBox(0, 0.875, s * 0.34, 1.2, 0.04, 0.02, groundsSteel);
    groundsBox(s * 0.59, 0.875, 0, 0.02, 0.04, 0.7, groundsSteel);
  }
  // Wax pooled on the tray, and the spikes in two rows.
  floor(0, 0.877, 0, 1.12, 0.62, 0xe7e0d0);
  // The hood: posts, a back screen and a small copper roof against the wind.
  for (const x of [-0.58, 0.58]) {
    for (const z of [-0.33, 0.33]) groundsBox(x, 0.875, z, 0.035, 0.95, 0.035, groundsCast);
    groundsBox(x, 1.5, 0, 0.02, 0.02, 0.66, groundsCast);
  }
  // A low windbreak round the back and sides of the tray.
  groundsBox(0, 0.875, -0.335, 1.16, 0.24, 0.012, groundsCast);
  for (const x of [-0.58, 0.58]) groundsBox(x, 0.875, 0, 0.012, 0.16, 0.66, groundsCast);
  for (const s of [-1, 1])
    groundsQuad(pos(-0.68, 1.825, 0), pos(0.68, 1.825, 0), pos(0.68, 1.7, s * 0.46), pos(-0.68, 1.7, s * 0.46), groundsBronze, 0.9, 0.35);
  groundsBox(0, 1.82, 0, 1.4, 0.03, 0.05, groundsCast);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 9; i++) {
      const x = -0.48 + i * 0.12,
        z = j ? 0.12 : -0.12,
        lit = r() < 0.55;
      groundsBox(x, 0.877, z, 0.006, 0.05, 0.006, groundsSteel);
      if (!lit) {
        if (r() < 0.4) pole(x, 0.877, z, 0.016, 0.01 + r() * 0.012, groundsWax, 8);
        continue;
      }
      const h = 0.05 + r() * 0.13;
      pole(x, 0.877, z, 0.0125, h, groundsWax, 10);
      pole(x + 0.006, 0.877, z, 0.02, 0.006, groundsWax, 8);
      box(x, 0.877 + h, z, 0.002, 0.012, 0.002, 0x2b2622);
      flames.push(pos(x, 0.877 + h + 0.01, z));
    }
  // The flames draw their own glow (groundsSmoke), so the stand only warms
  // the light field round it: no lamp glow sprite or point light, which
  // read as a white ball over the candles (a field-only fixture, as
  // lifeFixture marks them in streets-life.js).
  const [u, v] = world(0, 0.05);
  fixtures.set(Math.round(u * 5) + ',' + Math.round(v * 5), [u, v, 0.3, 1.15, 1]);
}

// The smoke of the burner and the candle flames: one mesh of quads whose
// corners the vertex shader places and lights each frame from life time.
// The smoke is two populations from the same ash: billows that fill the
// space under the roof and spill round its eaves, and the column above the
// roof, which rises, slows, widens, thins, curls and leans with the wind and
// its gusts (wind.js). Each quad faces the camera with a puff of the
// temple's noise sheet in it, shaded as a soft ball by the sun and the sky,
// glowing forward when the sun is behind it, warmed by the embers and the
// court's lamps after dark, and hazed with distance; where a puff meets the
// roof or the bowl it fades out rather than cut a hard line. Life asleep
// (or "Moving people and traffic" off) holds it all still as it stands.
function groundsSmoke(source, flames) {
  const billows = 40,
    plume = 46,
    count = billows + plume + flames.length,
    position = new Float32Array(count * 12),
    corner = new Float32Array(count * 8),
    seed = new Float32Array(count * 16),
    spot = new Float32Array(count * 16),
    index = new Uint16Array(count * 6),
    rnd = random(4127);
  for (let k = 0; k < count; k++) {
    const kind = k < billows ? 0 : k < billows + plume ? 1 : 2,
      n = kind === 0 ? billows : plume,
      i = kind === 0 ? k : k - billows,
      p = kind === 2 ? flames[k - billows - plume] : source,
      s = [kind < 2 ? (i + rnd() * 0.8) / n : rnd(), rnd(), rnd(), rnd()];
    for (let c = 0; c < 4; c++) {
      const v = k * 4 + c;
      position.set(p, v * 3);
      corner.set([[-1, -1], [1, -1], [1, 1], [-1, 1]][c], v * 2);
      seed.set(s, v * 4);
      spot.set([p[0], p[1], p[2], kind], v * 4);
    }
    index.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(position, 3));
  g.setAttribute('corner', new T.BufferAttribute(corner, 2));
  g.setAttribute('seed', new T.BufferAttribute(seed, 4));
  g.setAttribute('spot', new T.BufferAttribute(spot, 4));
  g.setIndex(new T.BufferAttribute(index, 1));
  // Round the column, its lean and the candles.
  g.boundingSphere = new T.Sphere(new T.Vector3(source[0] - 2.5, 5, source[2] - 2.5), 13);
  const uniforms = {
    smokeTime: lifeTime,
    windTime: lifeTime,
    smokeAt: { value: new T.Vector3(...source) },
    templeNoise: { value: templeState.noise },
    sunLight: { value: new T.Color() },
    skyLight: { value: new T.Color() },
    groundLight: { value: new T.Color() },
    lampPower: localLighting.amount,
    streetCenter: localLighting.center,
    streetField: localLighting.field,
    hazeToward: { value: skyHaze.toward },
    hazeSun: { value: skyHaze.sun },
    hazeDome: { value: skyHaze.dome },
    fogColor: { value: scene.fog.color },
    fogDensity: { value: 0 },
  };
  const m = new T.ShaderMaterial({
    name: 'IncenseSmoke',
    uniforms,
    vertexShader: groundsSmokeVertex(),
    fragmentShader: groundsSmokeFragment,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    fog: false,
  });
  const mesh = new T.Mesh(g, m);
  mesh.name = 'incense smoke';
  mesh.onBeforeRender = () => {
    uniforms.sunLight.value.copy(sun.color).multiplyScalar(sun.intensity);
    uniforms.skyLight.value.copy(ambient.color).multiplyScalar(ambient.intensity);
    uniforms.groundLight.value.copy(ambient.groundColor).multiplyScalar(ambient.intensity);
    uniforms.fogDensity.value = scene.fog.density;
  };
  scene.add(mesh);
  groundsState.smoke = mesh;
  lifeMovers.push({ move: groundsSeen });
}
const groundsState = { smoke: null, frustum: new T.Frustum(), matrix: new T.Matrix4() };
// Whether the smoke or the flames are in view and near enough to show
// their motion.
function groundsSeen() {
  const m = groundsState.smoke;
  if (!m || !m.visible) return false;
  const sphere = m.geometry.boundingSphere;
  if (sphere.distanceToPoint(camera.position) > 240) return false;
  groundsState.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  groundsState.frustum.setFromProjectionMatrix(groundsState.matrix);
  return groundsState.frustum.intersectsSphere(sphere);
}
// Built when the smoke is (wind.js comes later in the build).
function groundsSmokeVertex() {
  return `
uniform float smokeTime;
uniform vec3 smokeAt, sunLight, skyLight, groundLight;
uniform float lampPower;
uniform vec2 streetCenter;
uniform sampler2D streetField;
uniform vec4 hazeToward, hazeSun, hazeDome;
uniform vec3 fogColor;
uniform float fogDensity;
attribute vec2 corner;
attribute vec4 seed, spot;
varying vec2 vUv;
varying vec4 vNz, vLit, vHaze;
varying vec3 vSky, vGround, vSunIn, vUpIn, vRel;
${windGlsl}
${skyHazeColor}
void main() {
  float t = smokeTime, kind = spot.w;
  vec3 eye = cameraPosition, P;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 c = corner;
  float alpha = 0., size = 0., spin = 0.;
  vec3 albedo = vec3(.8, .82, .86);
  // The breeze rises with life's first seconds, as wind.js has it.
  float calm = min(1., t * .4);
  if (kind < 1.5) {
    float plume = kind;
    float life = mix(4.2 + 1.8 * seed.w, 12. + 5. * seed.w, plume);
    float age = fract(t / life + seed.x), ts = age * life, te = t - ts;
    float gust = .5 * (windGust(smokeAt.xz, te) + windGust(smokeAt.xz, t));
    float a = seed.y * 6.2832 + .4 * sin(te * .6 + seed.z * 6.);
    float y, r;
    if (plume < .5) {
      // Up from the ash, out under the roof's soffit and round its eaves.
      y = 1.5 + 2.35 * (1. - exp(-ts / 2.1));
      r = mix(.12 + .42 * seed.z, 1.34 + .3 * seed.z, smoothstep(1.95, 2.6, y)) + .12 * max(y - 2.7, 0.);
      size = .24 + .26 * smoothstep(1.5, 2.6, y) + .2 * max(y - 2.6, 0.);
      alpha = .36 * smoothstep(0., .12, age) * (1. - smoothstep(.55, 1., age));
      // Out past the eaves a billow thins as it mixes, so the spill round
      // the roof reads as a veil rather than as separate puffs.
      alpha *= 1. - .4 * smoothstep(2.65, 3.5, y);
    } else {
      // The column: born over the roof's upper slopes, drawn in over the
      // finial, then rising, slowing and widening as it mixes.
      y = 3.05 + .35 * seed.z + 6.2 * (1. - exp(-ts / 7.));
      r = mix(.55 + .5 * seed.z, (.12 + .45 * seed.z) * (.7 + .14 * max(y - 3.6, 0.)), smoothstep(3.2, 4.7, y));
      size = .36 + .17 * max(y - 3.2, 0.);
      alpha = .34 * exp(-max(y - 3.4, 0.) * .3) * smoothstep(0., .1, age) * (1. - smoothstep(.45, 1., age));
    }
    // Round the roof's square plan once out from under it.
    vec2 dir = vec2(cos(a), sin(a));
    dir /= mix(1., max(abs(dir.x), abs(dir.y)), smoothstep(1.95, 2.6, y) * (1. - plume));
    P = smokeAt + vec3(dir.x * r, y, dir.y * r);
    // The column meanders on the eddies of the moment it left the ash, and
    // leans downwind, more in a gust and higher up, out of the court's lee.
    float curl = smoothstep(2.9, 7., y) * (y - 2.6) * .16;
    P.xz += curl * vec2(sin(te * 1.1 + y * .8) + .5 * sin(te * 2.3 - y * 1.3 + 1.7),
      sin(te * .9 - y * .6 + 2.4) + .5 * sin(te * 2.7 + y * 1.1));
    P.xz += windDir * calm * (ts * (.03 + .08 * gust) + max(y - 2.7, 0.) * (.3 + .6 * gust));
    spin = seed.y * 6.2832 + ts * (seed.w - .5) * .5;
    // Fade where the camera stands in a puff.
    alpha *= smoothstep(.3, 1.4, distance(eye, P) - size);
    vNz = vec4(seed.xy * 7.3 + vec2(0., -ts * .035), .16 + .07 * seed.z, plume);
  } else {
    // A candle flame: it stretches and dips, and its tip sways.
    float f = 1. + .13 * sin(t * 11. + seed.x * 40.) + .08 * sin(t * 23. + seed.y * 30.) + .05 * sin(t * 37. + seed.z * 20.);
    P = spot.xyz;
    vec3 toEye = eye - P;
    // The camera's right, level (the other way round the quad faces away and is culled).
    right = normalize(vec3(toEye.z, 0., -toEye.x));
    up = vec3(0., 1., 0.);
    float lift = c.y * .5 + .5;
    P += right * c.x * .0095 * (1. + .2 * lift) + up * (lift * .046 * f - .006);
    P.xz += lift * lift * (vec2(sin(t * 6. + seed.z * 30.), cos(t * 4.7 + seed.w * 30.)) * .003 + windDir * .004 * calm);
    c = vec2(0.);
    alpha = 1.;
    vNz = vec4(0., 0., 0., 2.);
  }
  float cs = cos(spin), sn = sin(spin);
  vec2 q = mat2(cs, sn, -sn, cs) * c;
  vec3 W = P + (right * q.x + up * q.y) * size;
  vUv = corner;
  vRel = W - smokeAt;
  vec3 toward = normalize(eye - W);
  // The sun and world up in the puff's own frame (turned with it).
  vec3 L = hazeSun.xyz;
  vec2 l2 = mat2(cs, -sn, sn, cs) * vec2(dot(L, right), dot(L, up));
  vSunIn = vec3(l2, dot(L, toward));
  vec2 u2 = mat2(cs, -sn, sn, cs) * vec2(right.y, up.y);
  vUpIn = vec3(u2, toward.y);
  // Sunlight scattered on toward the eye, strongly forward; the sky and the
  // ground's light; the lamps of the court and the embers below.
  float mu = dot(-toward, L);
  float forward = .55 + 2.6 * pow(max(mu, 0.), 6.);
  vLit = vec4(albedo * sunLight * forward / 3.14159, alpha);
  vSky = albedo * skyLight * 1.25 / 3.14159;
  vGround = albedo * groundLight * 1.25 / 3.14159;
  vec2 fuv = (P.xz - streetCenter) / 96. + .5;
  float nearField = 1. - smoothstep(24., 35., distance(P.xz, eye.xz));
  float lamp = 0.;
  if (lampPower > 0. && nearField > 0.) lamp = lampPower * .88 * nearField * textureLod(streetField, clamp(fuv, 0., 1.), 0.).g * exp(-abs(P.y - 2.5) * .38);
  vec3 local = albedo * vec3(1., .49, .18) * lamp;
  local += vec3(1., .36, .1) * (.03 + .45 * lampPower) * (1. - smoothstep(1.6, 2.8, P.y)) * (1. - smoothstep(.9, 1.7, length(P.xz - smokeAt.xz)));
  vSky += local;
  vGround += local;
  if (kind > 1.5) vLit.rgb = vec3(2.2 + 2.4 * lampPower);
  // Aerial perspective, as hazeMix() (src/sky.js) has it, at the corner.
  vec3 rel = W - eye;
  float dist = length(rel), scale = max(hazeToward.w, 1.), k = rel.y / scale;
  float shape = abs(k) > 1e-3 ? (1. - exp(-k)) / k : 1. - .5 * k;
  float fade = 1. - exp(-fogDensity * dist * shape * exp(-max(eye.y, 0.) / scale));
  vHaze = vec4(hazeSky(rel / max(dist, 1e-4), fogColor), fade);
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.);
  // Nothing to draw from far away.
  if (distance(eye, smokeAt) > 320.) gl_Position = vec4(0., 0., 2., 1.);
}`;
}
const groundsSmokeFragment = `
uniform sampler2D templeNoise;
varying vec2 vUv;
varying vec4 vNz, vLit, vHaze;
varying vec3 vSky, vGround, vSunIn, vUpIn, vRel;
void main() {
  vec2 q = vUv;
  float r2 = dot(q, q);
  vec4 col;
  if (vNz.w < 1.5) {
    float shape = max(0., 1. - r2);
    vec4 nz = texture(templeNoise, vNz.xy + q * vNz.z);
    float billow = nz.g * .6 + nz.a * .4;
    float dens = shape * smoothstep(.24, .9, billow + .42 * shape - .1);
    // Soft where the puff meets the roof or the bowl.
    // The roof is square in plan: its half width at the height of the point.
    float rr = max(abs(vRel.x), abs(vRel.z));
    float roof = mix(1.34, .18, clamp((vRel.y - 2.62) / .72, 0., 1.));
    dens *= smoothstep(0., .2, max(rr - roof, max(2.56 - vRel.y, vRel.y - 3.42)));
    dens *= smoothstep(0., .12, max(length(vRel.xz) - 1.02, vRel.y - 1.63));
    // A soft ball, lit through: the far side of a puff from the sun darker.
    vec3 n = vec3(q, sqrt(shape));
    float sunny = clamp(dot(n, vSunIn) * .5 + .5, 0., 1.) * (.75 + .25 * billow);
    float upward = dot(n, vUpIn) * .5 + .5;
    col = vec4(vLit.rgb * sunny + mix(vGround, vSky, upward), dens * vLit.a);
  } else {
    // A flame: blue at the wick, a yellow-white core, orange at the tip.
    float s = q.y * .5 + .5;
    float w = s < .3 ? sqrt(s / .3) : 1. - pow((s - .3) / .7, 1.5);
    float x = abs(q.x) / max(w, .02);
    float core = 1. - smoothstep(.15, .85, x);
    float body = (1. - smoothstep(.55, 1., x)) * smoothstep(0., .1, s);
    vec3 e = mix(vec3(1., .42, .12), vec3(1., .88, .66), core * (1. - smoothstep(.55, .95, s)));
    e = mix(e, vec3(.3, .4, 1.), (1. - smoothstep(.0, .2, s)) * .7);
    col = vec4(e * vLit.rgb, body * .92);
  }
  col.rgb = mix(col.rgb, vHaze.rgb, vHaze.a);
  gl_FragColor = col;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}`;
