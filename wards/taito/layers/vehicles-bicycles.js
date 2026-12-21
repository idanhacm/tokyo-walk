// Parked city bicycles (mamachari): the step-through bicycle that stands in
// rows outside every station, shop and block of flats, modelled once in
// code (no assets) and drawn by instancing with the parked fleet's sheet and
// material (vehicles-fleet.js). A U-shaped frame swept low between the
// wheels, a front basket of wire, a full chain case, mudguards, a rear
// carrier, a dynamo lamp, a horseshoe lock over the back wheel, a comfort
// saddle on springs, swept-back bars with brake levers and cables, spoked
// wheels on steel rims, and the double stand that holds a mamachari upright;
// some carry a child seat on the carrier. Each bicycle has its own frame
// colour and grime. The near version (within BICYCLE_NEAR m) carries every
// spoke and wire; the far one, about a tenth of the triangles, keeps the
// shape and alone casts the shadow. Placements come from the layers that
// plan where bicycles stand (lots, kerb rows, shop fronts, homes) through
// bicycleAt(), so they are the same whatever loads first. No names, brands
// or readable stickers.
// Model frame: x along the length (front +x), y up, z across (right +z),
// origin on the ground midway between the wheels.
const BICYCLE_NEAR = 16,
  BICYCLE_FAR = 95;
const bicycles = { models: null, placed: new Map(), at: null, pending: false, near: null, far: null };
// Measures shared with the rider's bicycle: wheel radius, half wheelbase,
// bottom bracket, crank length, saddle top and grips (x, y, half width).
const bicycleSize = { R: 0.33, base: 0.55, bb: [-0.09, 0.275], crank: 0.17, saddle: [-0.31, 0.9], grip: [0.15, 1.0, 0.262] };

// A quad that faces where its corner normals point.
function bicycleQuad(g, P, N, cell, col = vehicleWhite) {
  const [u0, v0, u1, v1] = vehicleUV(cell),
    U = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ],
    f = vehicleCross(vehicleSub(P[2], P[0]), vehicleSub(P[3], P[1])),
    o = [0, 1, 2].map((k) => N[0][k] + N[1][k] + N[2][k] + N[3][k]);
  if (f[0] * o[0] + f[1] * o[1] + f[2] * o[2] < 0) vehicleQuadN(g, [P[0], P[3], P[2], P[1]], [N[0], N[3], N[2], N[1]], [U[0], U[3], U[2], U[1]], col);
  else vehicleQuadN(g, P, N, U, col);
}
// A round tube along a path of points, smooth at the bends (each ring turned
// on from the last), radius per point or one for all.
function bicyclePath(g, pts, r, n, cell, col = vehicleWhite) {
  const m = pts.length,
    rr = typeof r === 'number' ? pts.map(() => r) : r,
    tan = pts.map((p, i) => vehicleNorm(vehicleSub(pts[Math.min(i + 1, m - 1)], pts[Math.max(i - 1, 0)])));
  let N = vehicleNorm(vehicleCross(tan[0], Math.abs(tan[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const rings = [];
  for (let i = 0; i < m; i++) {
    const t = tan[i],
      d = N[0] * t[0] + N[1] * t[1] + N[2] * t[2];
    N = vehicleNorm([N[0] - d * t[0], N[1] - d * t[1], N[2] - d * t[2]]);
    const B = vehicleCross(t, N),
      ring = [];
    for (let j = 0; j <= n; j++) {
      const a = (j * 2 * PI) / n,
        c = Math.cos(a),
        s = Math.sin(a),
        e = [N[0] * c + B[0] * s, N[1] * c + B[1] * s, N[2] * c + B[2] * s];
      ring.push([[pts[i][0] + e[0] * rr[i], pts[i][1] + e[1] * rr[i], pts[i][2] + e[2] * rr[i]], e]);
    }
    rings.push(ring);
  }
  for (let i = 0; i < m - 1; i++)
    for (let j = 0; j < n; j++) {
      const a = rings[i][j],
        b = rings[i][j + 1],
        c = rings[i + 1][j + 1],
        d = rings[i + 1][j];
      bicycleQuad(g, [a[0], b[0], c[0], d[0]], [a[1], b[1], c[1], d[1]], cell, col);
    }
}
// Points along a quadratic curve from a through the control point b to c.
function bicycleCurve(a, b, c, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      s = 1 - t;
    out.push([0, 1, 2].map((k) => s * s * a[k] + 2 * s * t * b[k] + t * t * c[k]));
  }
  return out;
}
// A ring round an axle along z at (x, y): a torus of tube radius r, squashed
// across by sz (a tyre is wider than it is deep).
function bicycleTorus(g, x, y, z, R0, r, nu, nv, cell, col = vehicleWhite, sz = 1) {
  const P = (i, j) => {
    const a = (i * 2 * PI) / nu,
      b = (j * 2 * PI) / nv,
      rad = R0 + r * Math.cos(b);
    return [
      [x + rad * Math.cos(a), y + rad * Math.sin(a), z + r * sz * Math.sin(b)],
      vehicleNorm([Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b) / sz]),
    ];
  };
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const c = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      bicycleQuad(g, c.map((q) => q[0]), c.map((q) => q[1]), cell, col);
    }
}
// A flat strip seen from both sides, from p to q, w wide across `side`.
function bicycleRibbon(g, p, q, w, side, cell, col = vehicleWhite) {
  const d = vehicleNorm(vehicleSub(q, p)),
    a = vehicleNorm(vehicleCross(d, side)),
    h = w / 2,
    P = [
      [p[0] - a[0] * h, p[1] - a[1] * h, p[2] - a[2] * h],
      [q[0] - a[0] * h, q[1] - a[1] * h, q[2] - a[2] * h],
      [q[0] + a[0] * h, q[1] + a[1] * h, q[2] + a[2] * h],
      [p[0] + a[0] * h, p[1] + a[1] * h, p[2] + a[2] * h],
    ],
    n = vehicleNorm(side),
    m = [-n[0], -n[1], -n[2]];
  bicycleQuad(g, P, [n, n, n, n], cell, col);
  bicycleQuad(g, P, [m, m, m, m], cell, col);
}
// A disc facing along unit axis d at c.
function bicycleDisc(g, c, d, r, n, cell, col = vehicleWhite) {
  const e1 = vehicleNorm(vehicleCross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
    e2 = vehicleCross(d, e1),
    at = (j) => {
      const a = (j * 2 * PI) / n;
      return [0, 1, 2].map((k) => c[k] + (e1[k] * Math.cos(a) + e2[k] * Math.sin(a)) * r);
    };
  for (let j = 0; j < n; j++) vehicleTri(g, c, at(j), at(j + 1), cell, col, d);
}
// A wheel at x: the tyre on a steel rim with its brake track, 36 spokes laced
// from the two hub flanges, and the hub (a dynamo in front, a drum behind).
// fine false: the tyre alone, coarse.
function bicycleWheel(g, x, y, fine, front) {
  const R = bicycleSize.R,
    tyre = vehicleTint(0x3a3a3c);
  if (!fine) {
    bicycleTorus(g, x, y, 0, R - 0.02, 0.02, 12, 3, 'trim', tyre, 0.95);
    return;
  }
  bicycleTorus(g, x, y, 0, R - 0.019, 0.019, 30, 6, 'trim', tyre, 0.95);
  // The rim: a channel of bright steel inside the tyre, its sides the brake track.
  const n = 30,
    rim = [
      [0.3, -0.011],
      [0.3, 0.011],
      [0.284, 0.009],
      [0.284, -0.009],
    ];
  for (let i = 0; i < n; i++) {
    const a0 = (i * 2 * PI) / n,
      a1 = ((i + 1) * 2 * PI) / n;
    for (let k = 0; k < 4; k++) {
      const [ra, za] = rim[k],
        [rb, zb] = rim[(k + 1) % 4],
        nrm = k === 0 ? null : k === 1 || k === 3 ? [0, 0, k === 1 ? 1 : -1] : 'in';
      if (!nrm) continue;
      const P = [
          [x + ra * Math.cos(a0), y + ra * Math.sin(a0), za],
          [x + ra * Math.cos(a1), y + ra * Math.sin(a1), za],
          [x + rb * Math.cos(a1), y + rb * Math.sin(a1), zb],
          [x + rb * Math.cos(a0), y + rb * Math.sin(a0), zb],
        ],
        N = nrm === 'in' ? [[-Math.cos(a0), -Math.sin(a0), 0], [-Math.cos(a1), -Math.sin(a1), 0], [-Math.cos(a1), -Math.sin(a1), 0], [-Math.cos(a0), -Math.sin(a0), 0]] : [nrm, nrm, nrm, nrm];
      bicycleQuad(g, P, N, 'chrome', vehicleTint(0xc9cdd1));
    }
  }
  // Spokes: from each flange, every other one leaving forward or back.
  for (let i = 0; i < 36; i++) {
    const side = i % 2 ? 1 : -1,
      a = (i * 2 * PI) / 36,
      b = a + (i % 4 < 2 ? 0.55 : -0.55),
      p = [x + 0.024 * Math.cos(a), y + 0.024 * Math.sin(a), side * 0.026],
      q = [x + 0.286 * Math.cos(b), y + 0.286 * Math.sin(b), side * 0.003];
    bicycleRibbon(g, p, q, 0.0026, [0, 0, 1], 'chrome', vehicleTint(0xb4b9be));
  }
  // The hub: a shell between the flanges, the dynamo or the drum brake.
  vehicleTube(g, [x, y, -0.05], [x, y, 0.05], 0.012, 6, 'chrome', vehicleWhite, true);
  if (front) vehicleTube(g, [x, y, -0.03], [x, y, 0.03], 0.034, 10, 'chrome', vehicleTint(0x9da2a7), true);
  else {
    vehicleTube(g, [x, y, -0.03], [x, y, 0.03], 0.022, 8, 'chrome', vehicleWhite, true);
    vehicleTube(g, [x, y, -0.062], [x, y, -0.034], 0.05, 10, 'trim', vehicleTint(0x2c2d30), true);
  }
  for (const s of [-1, 1]) vehicleTube(g, [x, y, s * 0.026], [x, y, s * 0.03], 0.024, 8, 'chrome', vehicleWhite, false);
}
// A mudguard round a wheel at (x, y) from angle a0 to a1 (radians from the
// front, counterclockwise seen from the right): a shallow channel of steel.
function bicycleGuard(g, x, y, a0, a1, fine, cell, col, r = bicycleSize.R + 0.022, w = 0.032) {
  const n = fine ? 14 : 5,
    kw = w / 0.032,
    across = (fine
      ? [
          [-0.032, 0],
          [-0.02, 0.008],
          [0, 0.011],
          [0.02, 0.008],
          [0.032, 0],
        ]
      : [
          [-0.032, 0],
          [0, 0.01],
          [0.032, 0],
        ]
    ).map(([z, h]) => [z * kw, h * kw]);
  const pt = (a, [z, h]) => [x + (r + h) * Math.cos(a), y + (r + h) * Math.sin(a), z];
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n,
      b = a0 + ((a1 - a0) * (i + 1)) / n;
    for (let k = 0; k < across.length - 1; k++) {
      const P = [pt(a, across[k]), pt(b, across[k]), pt(b, across[k + 1]), pt(a, across[k + 1])],
        nz = ((across[k][0] + across[k + 1][0]) * 6) / kw,
        out = (ang) => vehicleNorm([Math.cos(ang), Math.sin(ang), nz]),
        inn = (ang) => vehicleNorm([-Math.cos(ang), -Math.sin(ang), -nz]);
      bicycleQuad(g, P, [out(a), out(b), out(b), out(a)], cell, col);
      bicycleQuad(g, P, [inn(a), inn(b), inn(b), inn(a)], cell, col);
    }
  }
}
// A wire basket over the front wheel, x0..x1 along, y0..y1 high, z half
// width (narrower at the foot). Coarse: a box of the mesh cell.
function bicycleBasket(g, [x0, x1, y0, y1, hw], fine, cell, col) {
  const inset = 0.025,
    corner = (y, k) => {
      const e = k * inset;
      return [
        [x0 + e, y, -hw + e],
        [x1 - e, y, -hw + e],
        [x1 - e, y, hw - e],
        [x0 + e, y, hw - e],
      ];
    };
  const bottom = corner(y0, 1),
    top = corner(y1, 0);
  if (!fine) {
    for (let k = 0; k < 4; k++) {
      const P = [bottom[k], bottom[(k + 1) % 4], top[(k + 1) % 4], top[k]],
        mid = [(x0 + x1) / 2, (y0 + y1) / 2, 0],
        f = vehicleSub([(P[0][0] + P[2][0]) / 2, 0, (P[0][2] + P[2][2]) / 2], [mid[0], 0, mid[2]]),
        o = vehicleNorm(f),
        i = [-o[0], -o[1], -o[2]];
      bicycleQuad(g, P, [o, o, o, o], 'mesh', col);
      bicycleQuad(g, P, [i, i, i, i], 'mesh', col);
    }
    bicycleQuad(g, bottom, [[0, -1, 0], [0, -1, 0], [0, -1, 0], [0, -1, 0]], 'mesh', col);
    bicycleQuad(g, bottom, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]], 'mesh', col);
    return;
  }
  // Rims round the top, the middle and the foot.
  for (const [ring, r] of [
    [top, 0.0045],
    [corner((y0 + y1) / 2, 0.5), 0.0025],
    [bottom, 0.003],
  ])
    bicyclePath(g, [...ring, ring[0], ring[1]].slice(0, 5), r, 4, cell, col);
  // Uprights every 3 cm round the sides, and wires across the floor.
  for (let k = 0; k < 4; k++) {
    const a0 = top[k],
      a1 = top[(k + 1) % 4],
      b0 = bottom[k],
      b1 = bottom[(k + 1) % 4],
      L = Math.hypot(a1[0] - a0[0], a1[2] - a0[2]),
      m = Math.max(2, Math.round(L / 0.03)),
      out = vehicleNorm([(a0[0] + a1[0]) / 2 - (x0 + x1) / 2, 0, (a0[2] + a1[2]) / 2]);
    for (let i = 1; i < m; i++) {
      const t = i / m,
        p = [b0[0] + (b1[0] - b0[0]) * t, b0[1], b0[2] + (b1[2] - b0[2]) * t],
        q = [a0[0] + (a1[0] - a0[0]) * t, a0[1], a0[2] + (a1[2] - a0[2]) * t];
      bicycleRibbon(g, p, q, 0.003, out, cell, col);
    }
  }
  for (let i = 1; i < 6; i++) {
    const z = -hw + inset + ((2 * (hw - inset)) * i) / 6;
    bicycleRibbon(g, [x0 + inset, y0 + 0.002, z], [x1 - inset, y0 + 0.002, z], 0.003, [0, 1, 0], cell, col);
  }
}
// Rotates the points (and normals) of g from vertex `from` on about the axis
// through o along unit d by angle a.
function bicycleTurn(g, from, o, d, a) {
  const c = Math.cos(a),
    s = Math.sin(a),
    rot = (v) => {
      const k = d[0] * v[0] + d[1] * v[1] + d[2] * v[2],
        x = vehicleCross(d, v);
      return [0, 1, 2].map((j) => v[j] * c + x[j] * s + d[j] * k * (1 - c));
    };
  for (let i = from * 3; i < g.p.length; i += 3) {
    const p = rot([g.p[i] - o[0], g.p[i + 1] - o[1], g.p[i + 2] - o[2]]),
      n = rot([g.n[i], g.n[i + 1], g.n[i + 2]]);
    g.p[i] = p[0] + o[0];
    g.p[i + 1] = p[1] + o[1];
    g.p[i + 2] = p[2] + o[2];
    g.n[i] = n[0];
    g.n[i + 1] = n[1];
    g.n[i + 2] = n[2];
  }
}
// The bicycle. variant 0: a black wire basket, the chain case in the frame
// colour, bars turned a little to the left; 1: a bright basket, a silver
// chain case and a child seat on the carrier, bars turned right. steer:
// whether the bars may turn.
function bicycleModel(fine, variant, steer = true, parts = null, S = bicycleSize) {
  const g = vehicleGeo(),
    R = S.R,
    xf = S.base,
    xr = -S.base,
    [bx, by] = S.bb,
    n = fine ? 8 : 4,
    steel = vehicleTint(0xc4c8cc),
    black = vehicleTint(0x28292c),
    basket = variant ? steel : vehicleTint(0x1e1f21),
    // The steering axis, leaning back 20 degrees, 45 mm behind the axle.
    P0 = [xf - 0.045, R, 0],
    d = vehicleNorm([-0.34, 0.94, 0]),
    on = (t, z = 0) => [P0[0] + d[0] * t, P0[1] + d[1] * t, z];
  // The frame: a U swept low from the head tube to the bottom bracket, the
  // seat tube, and the stays to the back axle.
  const headLow = on(0.4),
    headTop = on(0.57),
    seatTop = [-0.255, 0.76, 0];
  bicyclePath(g, [headLow, headTop], 0.023, n, 'paint');
  bicyclePath(g, bicycleCurve(on(0.445), [0.06, 0.29, 0], [bx, by, 0], fine ? 9 : 3), fine ? [0.024, 0.024, 0.024, 0.023, 0.023, 0.022, 0.022, 0.021, 0.021, 0.021] : 0.022, n, 'paint');
  bicyclePath(g, [[bx, by, 0], seatTop], 0.018, n, 'paint');
  for (const s of [-1, 1]) {
    bicyclePath(g, [[bx - 0.02, by, s * 0.03], [xr, R, s * 0.064]], 0.0105, fine ? 6 : 3, 'paint');
    bicyclePath(g, [[-0.245, 0.73, s * 0.022], [-0.38, 0.55, s * 0.05], [xr, R, s * 0.064]], 0.0095, fine ? 6 : 3, 'paint');
  }
  if (fine) vehicleTube(g, [bx, by, -0.04], [bx, by, 0.04], 0.026, 10, 'paint', vehicleWhite, true);
  // Seat post, springs and the saddle.
  const [sx, sy] = S.saddle;
  bicyclePath(g, [seatTop, [sx + 0.035, sy - 0.07, 0]], 0.0128, n, 'chrome', steel);
  if (fine)
    for (const s of [-1, 1]) {
      vehicleTube(g, [sx - 0.08, sy - 0.07, s * 0.05], [sx - 0.075, sy - 0.024, s * 0.05], 0.013, 6, 'chrome', steel);
      bicyclePath(g, [[sx + 0.035, sy - 0.07, 0], [sx - 0.08, sy - 0.07, s * 0.05]], 0.004, 4, 'chrome', steel);
    }
  vehicleBlob(
    g,
    [
      [sx + 0.13, sy - 0.022, 0, 0.004, 0.004],
      [sx + 0.12, sy - 0.02, 0, 0.016, 0.03],
      [sx + 0.07, sy - 0.022, 0, 0.022, 0.05],
      [sx - 0.01, sy - 0.025, 0, 0.026, 0.09],
      [sx - 0.08, sy - 0.026, 0, 0.027, 0.118],
      [sx - 0.115, sy - 0.03, 0, 0.022, 0.108],
      [sx - 0.128, sy - 0.035, 0, 0.004, 0.004],
    ],
    vehicleY,
    vehicleZ,
    fine ? 10 : 5,
    'seat',
  );
  // Chain case on the right, from the chainring to the back sprocket.
  const caseCell = variant ? 'chrome' : 'paint',
    caseTint = variant ? vehicleTint(0xb9bdc1) : vehicleWhite,
    cy = (x) => by + ((R - by) * (bx - x)) / (bx - xr);
  vehicleBlob(
    g,
    [
      [bx + 0.125, cy(bx + 0.125), 0.075, 0.004, 0.003],
      [bx + 0.112, cy(bx + 0.11), 0.075, 0.06, 0.016],
      [bx + 0.07, cy(bx + 0.07), 0.075, 0.1, 0.02],
      [bx - 0.01, cy(bx - 0.01), 0.075, 0.112, 0.022],
      [bx - 0.12, cy(bx - 0.12), 0.073, 0.093, 0.02],
      [-0.4, cy(-0.4), 0.07, 0.064, 0.018],
      [-0.52, cy(-0.52), 0.068, 0.05, 0.016],
      [-0.585, cy(-0.585), 0.068, 0.034, 0.012],
      [-0.597, cy(-0.597), 0.068, 0.004, 0.003],
    ],
    vehicleY,
    vehicleZ,
    fine ? 10 : 4,
    caseCell,
    caseTint,
  );
  // Cranks and pedals, the right crank forward (ridden: the left one down).
  let from = g.p.length / 3;
  for (const s of [-1, 1]) {
    const a = S.ridden ? (s * PI) / 2 : s > 0 ? -0.5 : PI - 0.5,
      e = [bx + S.crank * Math.cos(a), by + S.crank * Math.sin(a)],
      z = s > 0 ? 0.105 : -0.075;
    bicyclePath(g, [[bx, by, z], [e[0], e[1], z]], 0.009, fine ? 5 : 3, 'chrome', steel);
    vehicleBox(g, e[0] - 0.035, e[1] - 0.012, s > 0 ? z + 0.01 : z - 0.1, e[0] + 0.035, e[1] + 0.012, s > 0 ? z + 0.1 : z - 0.01, 'trim', black, true);
  }
  if (parts) parts.push([from, g.p.length / 3, 3]);
  // Back wheel, its mudguard and reflector, the stand and the lock.
  from = g.p.length / 3;
  bicycleWheel(g, xr, R, fine, false);
  if (parts) parts.push([from, g.p.length / 3, 2]);
  bicycleGuard(g, xr, R, 0.35, 2.82, fine, variant ? 'chrome' : 'paint', variant ? steel : vehicleWhite);
  vehicleFace(g, xr - 0.345, -1, -0.022, 0.022, 0.4, 0.44, 'tailPlain');
  // The stand, down on the ground or (ridden) folded up behind the wheel.
  const foot = S.ridden ? [xr - 0.3, R + 0.06] : [xr - 0.09, 0.012];
  for (const s of [-1, 1]) bicyclePath(g, [[xr, R, s * 0.072], S.ridden ? [xr - 0.2, R + 0.04, s * 0.13] : [xr - 0.08, 0.04, s * 0.13], [foot[0], foot[1], s * 0.13]], 0.008, fine ? 5 : 3, 'chrome', steel);
  bicyclePath(g, [[foot[0], foot[1], -0.13], [foot[0] - 0.01, foot[1], 0], [foot[0], foot[1], 0.13]], 0.008, fine ? 5 : 3, 'chrome', steel);
  vehicleBox(g, -0.41, 0.6, -0.045, -0.34, 0.645, 0.045, 'trim', vehicleTint(0x34363a), true);
  // The carrier over the back wheel, on struts to the axle.
  const cy0 = 0.75;
  for (const s of [-1, 1]) {
    bicyclePath(g, [[-0.35, cy0, s * 0.072], [-0.87, cy0, s * 0.072], [-0.89, cy0 - 0.03, s * 0.06]], 0.0055, fine ? 5 : 3, 'chrome', steel);
    bicyclePath(g, [[-0.82, cy0, s * 0.072], [xr, R, s * 0.07]], 0.005, fine ? 5 : 3, 'chrome', steel);
    if (fine) bicyclePath(g, [[-0.64, cy0, s * 0.072], [xr + 0.01, R + 0.02, s * 0.07]], 0.0045, 4, 'chrome', steel);
    bicyclePath(g, [[-0.36, cy0, s * 0.072], [-0.29, 0.68, s * 0.03]], 0.0045, fine ? 4 : 3, 'chrome', steel);
  }
  if (fine) {
    for (const x of [-0.37, -0.5, -0.64, -0.79]) bicyclePath(g, [[x, cy0 + 0.002, -0.072], [x, cy0 + 0.002, 0.072]], 0.0045, 4, 'chrome', steel);
    // The spring clamp along the middle.
    bicyclePath(g, [[-0.86, cy0 + 0.01, 0], [-0.55, cy0 + 0.013, 0], [-0.4, cy0 + 0.01, 0]], 0.005, 4, 'chrome', steel);
  } else vehicleBox(g, -0.87, cy0 - 0.005, -0.075, -0.35, cy0 + 0.005, 0.075, 'chrome', steel);
  if (variant) {
    // A child seat on the carrier: a moulded shell with a high back, arms
    // and footrests, in grey plastic.
    const shell = vehicleTint(0x58616d);
    vehicleBox(g, -0.76, cy0 + 0.01, -0.15, -0.4, cy0 + 0.07, 0.15, 'cloth', shell, true);
    vehicleBlob(g, [[-0.82, cy0 + 0.06, 0, 0.004, 0.004], [-0.81, cy0 + 0.09, 0, 0.03, 0.15], [-0.8, cy0 + 0.3, 0, 0.035, 0.16], [-0.79, cy0 + 0.46, 0, 0.03, 0.14], [-0.785, cy0 + 0.5, 0, 0.004, 0.004]], vehicleY, vehicleZ, fine ? 8 : 4, 'cloth', shell);
    for (const s of [-1, 1]) {
      vehicleBox(g, -0.8, cy0 + 0.06, s > 0 ? 0.13 : -0.16, -0.44, cy0 + 0.22, s > 0 ? 0.16 : -0.13, 'cloth', shell, true);
      if (fine) vehicleBox(g, -0.44, 0.42, s > 0 ? 0.11 : -0.17, -0.38, 0.6, s > 0 ? 0.17 : -0.11, 'cloth', shell, true);
    }
    if (fine) vehicleBox(g, -0.74, cy0 + 0.07, -0.12, -0.42, cy0 + 0.1, 0.12, 'seat', vehicleWhite, false);
  }
  // Brake cable to the drum along the down tube and the left chainstay.
  if (fine) bicyclePath(g, [[0.29, 0.995, -0.16], [on(0.5)[0] + 0.03, on(0.5)[1], -0.03], [0.24, 0.42, -0.03], [0.02, 0.29, -0.035], [-0.3, 0.3, -0.055], [xr + 0.05, R + 0.015, -0.062]], 0.0028, 4, 'trim', black);
  // The front end, built straight and turned about the steering axis: fork,
  // wheel, mudguard, caliper, lamp, basket on its stays, stem and bars.
  const first = g.p.length / 3;
  for (const s of [-1, 1]) bicyclePath(g, bicycleCurve([headLow[0], headLow[1] + 0.005, s * 0.024], [0.47, 0.44, s * 0.05], [xf, R, s * 0.05], fine ? 5 : 2), 0.012, fine ? 6 : 3, 'chrome', steel);
  if (fine) vehicleBox(g, headLow[0] - 0.03, headLow[1] - 0.02, -0.05, headLow[0] + 0.03, headLow[1] + 0.01, 0.05, 'chrome', steel, true);
  from = g.p.length / 3;
  bicycleWheel(g, xf, R, fine, true);
  if (parts) parts.push([from, g.p.length / 3, 1]);
  bicycleGuard(g, xf, R, 0.25, 2.5, fine, variant ? 'chrome' : 'paint', variant ? steel : vehicleWhite);
  if (fine) {
    vehicleBox(g, headLow[0] + 0.02, headLow[1] - 0.03, -0.035, headLow[0] + 0.06, headLow[1] + 0.005, 0.035, 'chrome', steel, true);
    bicyclePath(g, [[0.29, 0.995, 0.16], [0.38, 0.9, 0.06], [headLow[0] + 0.07, headLow[1] + 0.06, 0.02], [headLow[0] + 0.05, headLow[1], 0]], 0.0028, 4, 'trim', black);
  }
  // Basket on a bracket from the stem and two stays to the axle, the lamp
  // under its front.
  const bk = [0.41, 0.69, 0.745, 0.975, 0.18];
  bicycleBasket(g, bk, fine, variant ? 'chrome' : 'trim', basket);
  for (const s of [-1, 1]) bicyclePath(g, [[0.67, 0.75, s * 0.1], [xf, R, s * 0.058]], 0.0045, fine ? 4 : 3, variant ? 'chrome' : 'trim', basket);
  bicyclePath(g, [[on(0.62)[0], on(0.62)[1], 0], [0.42, 0.9, 0]], 0.008, 4, 'chrome', steel);
  vehicleBlob(g, [[0.635, 0.728, 0, 0.004, 0.004], [0.64, 0.728, 0, 0.024, 0.026], [0.695, 0.73, 0, 0.028, 0.03], [0.71, 0.73, 0, 0.029, 0.031]], vehicleY, vehicleZ, fine ? 10 : 4, 'trim', black);
  bicycleDisc(g, [0.7105, 0.73, 0], [1, 0, 0], 0.026, fine ? 10 : 4, 'headPlain');
  // Stem and bars, grips, levers and the bell.
  const [gx, gy, gz] = S.grip;
  bicyclePath(g, [headTop, on(0.66), [0.33, 0.985, 0]], 0.0135, fine ? 6 : 3, 'chrome', steel);
  for (const s of [-1, 1]) {
    const bar = [[0.33, 0.986, 0], [0.33, 0.989, s * 0.09], [0.305, 0.995, s * 0.17], [0.26, 1.0, s * 0.222], [gx, gy, s * gz]];
    bicyclePath(g, fine ? bar : [bar[0], bar[2], bar[4]], 0.011, fine ? 6 : 3, 'chrome', steel);
    bicyclePath(g, [[0.255, 1.0, s * 0.226], [gx - 0.012, gy, s * (gz + 0.005)]], 0.017, fine ? 7 : 3, 'trim', black);
    if (fine) bicyclePath(g, [[0.29, 0.997, s * 0.19], [0.27, 0.98, s * 0.235], [0.17, 0.972, s * 0.262]], 0.005, 4, 'chrome', steel);
  }
  if (fine) vehicleBlob(g, [[0.3, 1.0, -0.13, 0.004, 0.004], [0.3, 1.008, -0.13, 0.026, 0.026], [0.3, 1.033, -0.13, 0.022, 0.022], [0.3, 1.038, -0.13, 0.004, 0.004]], vehicleX, vehicleZ, 8, 'chrome', steel);
  if (steer) bicycleTurn(g, first, P0, d, variant ? -0.22 : 0.3);
  // Paint takes its grime by height: the sheet's paint cell grows dirty
  // towards its foot (vehicles-fleet.js), so map it as the car bodies do.
  const [u0, v0, u1, v1] = vehicleUV('paint');
  for (let i = 0; i < g.u.length / 2; i++) {
    const u = g.u[i * 2],
      v = g.u[i * 2 + 1];
    if (u < 0.5 && v < 0.5) {
      g.u[i * 2] = u0 + ((u1 - u0) * (g.p[i * 3] + 1)) / 2;
      g.u[i * 2 + 1] = v0 + ((v1 - v0) * Math.min(g.p[i * 3 + 1], 1.98)) / 2;
    }
  }
  return g;
}
// The same bicycle for the crowd's riders, in the format of peopleBikeBody
// (people-body.js): front +z, x to the rider's left, wheels and crank where
// peopleBikeGeometry has them, parts 0 frame, 1 front wheel, 2 back wheel,
// 3 crank, and colour zones 0 paint, 1 bright metal, 2 black, 3 basket,
// 4 saddle, 5 lamp. people-crowd.js may draw it for peopleBikeBody(lod).
function bicycleRidden(lod) {
  const parts = [],
    S = { ...bicycleSize, bb: [0.02, 0.28], saddle: [-0.25, 0.9], grip: [0.17, 1.0, 0.272], ridden: true },
    g = bicycleModel(!lod, 0, false, parts, S),
    zones = [['paint', 0], ['chrome', 1], ['trim', 2], ['tailPlain', 2], ['mesh', 3], ['cloth', 3], ['seat', 4], ['headPlain', 5]].map(([c, z]) => [vehicleUV(c), z]),
    n = g.p.length / 3,
    zone = new Uint8Array(n).fill(2),
    part = new Uint8Array(n);
  // Zones by the cell each triangle samples (its middle is inside it).
  for (let t = 0; t < g.i.length; t += 3) {
    let u = 0,
      v = 0;
    for (let k = 0; k < 3; k++) (u += g.u[g.i[t + k] * 2] / 3), (v += g.u[g.i[t + k] * 2 + 1] / 3);
    const hit = zones.find(([[u0, v0, u1, v1]]) => (u - u0) * (u - u1) <= 0 && (v - v0) * (v - v1) <= 0);
    if (hit) for (let k = 0; k < 3; k++) zone[g.i[t + k]] = hit[1];
  }
  for (const [a, b, k] of parts) part.fill(k, a, b);
  // Turned to the crowd's frame, part and zone carried in the colour so
  // that welding keeps them apart.
  for (let i = 0; i < n; i++) {
    const x = g.p[i * 3],
      nx = g.n[i * 3];
    g.p[i * 3] = -g.p[i * 3 + 2];
    g.p[i * 3 + 2] = x;
    g.n[i * 3] = -g.n[i * 3 + 2];
    g.n[i * 3 + 2] = nx;
    g.c[i * 3] = part[i];
    g.c[i * 3 + 1] = zone[i];
    g.c[i * 3 + 2] = 0;
  }
  const geo = vehicleGeometry(g),
    c = geo.getAttribute('color'),
    K = new Float32Array(c.count * 2);
  for (let i = 0; i < c.count; i++) (K[i * 2] = c.getX(i)), (K[i * 2 + 1] = c.getY(i));
  geo.deleteAttribute('uv');
  geo.deleteAttribute('color');
  geo.setAttribute('pBike', new T.BufferAttribute(K, 2));
  return geo;
}
// Frame colours of city bicycles: white, silver and black above all, then
// navy, cream, pale blue, green, maroon, pink, gunmetal. [hex, metal, weight]
const bicyclePalette = [
  [0xf0efe9, 0.05, 18], [0xb9bcbf, 0.7, 13], [0x18191b, 0.25, 13], [0x27324c, 0.35, 6], [0xd9cfb6, 0.1, 6], [0x9fb7c9, 0.2, 5],
  [0x3f5f4a, 0.3, 4], [0x6e2427, 0.35, 4], [0xd9aab0, 0.1, 3], [0x74787d, 0.6, 5], [0xc7b25a, 0.15, 2], [0x9c4a2c, 0.3, 2],
];
function bicycleReady() {
  if (bicycles.models) return true;
  if (typeof vehicleReady !== 'function' || !vehicleReady()) return false;
  const map = vehicleFleet.near.map,
    surface = vehicleFleet.near.roughnessMap,
    // Without the cabin: these share the parked fleet's far program.
    nearMat = vehicleMaterial(map, surface, false, { near: false }),
    farMat = vehicleMaterial(map, surface, true, { near: false });
  nearMat.userData.lod.value.set(0, BICYCLE_NEAR ** 2);
  farMat.userData.lod.value.set(BICYCLE_NEAR ** 2, BICYCLE_FAR ** 2);
  bicycles.models = [0, 1].map((variant) => {
    const near = vehicleInstanced(vehicleGeometry(bicycleModel(true, variant)), nearMat, 160, false),
      far = vehicleInstanced(vehicleGeometry(bicycleModel(false, variant)), farMat, 640, false);
    far.castShadow = true;
    // Refill every 10 m walked, after the frame is drawn.
    far.onBeforeRender = (r, s, cam) => {
      if (cam !== camera || !bicycles.at || bicycles.pending || Math.hypot(player.x - bicycles.at[0], player.z - bicycles.at[1]) < 10) return;
      bicycles.pending = true;
      setTimeout(() => {
        bicycles.pending = false;
        bicycleStream();
      }, 0);
    };
    return { near, far };
  });
  return true;
}
// Records a parked bicycle at (x, z) of the current frame, its length along
// that frame's x turned by yaw (front +x). Its colour, grime and kind come
// from where it stands. True when recorded: the caller draws nothing more.
function bicycleAt(x, z, yaw) {
  if (!bicycleReady()) return false;
  at(x, z, yaw, () => {
    const [u, v] = world(0, 0),
      id = Math.round(u * 20) + ',' + Math.round(v * 20);
    if (bicycles.placed.has(id)) return;
    const c = frame[2],
      s = frame[3],
      rnd = random((Math.abs(Math.round(u * 131.7) * 7 + Math.round(v * 71.3) * 13) % 2147483647) + 11);
    let pick = rnd() * bicyclePalette.reduce((a, p) => a + p[2], 0),
      paint = bicyclePalette[0];
    for (const p of bicyclePalette) if ((pick -= p[2]) <= 0) {
      paint = p;
      break;
    }
    const variant = rnd() < 0.2 ? 1 : 0,
      lean = (rnd() - 0.5) * 0.03,
      cl = Math.cos(lean),
      sl = Math.sin(lean);
    // Upright on its stand, a little out of true.
    const m = new T.Matrix4().set(c, -s * sl, -s * cl, u, 0, cl, -sl, -0.004, s, c * sl, c * cl, v, 0, 0, 0, 1);
    bicycles.placed.set(id, { u, v, variant, matrix: m.elements.slice(), tint: vehicleTint(paint[0]), finish: [paint[1], 0.15 + rnd() * 0.55] });
  });
  return true;
}
// Fills the near and far instances from the bicycles around the player.
function bicycleStream() {
  if (!bicycles.models || !bicycles.placed.size) return;
  const { x, z } = player,
    lists = bicycles.models.map(() => [[], []]);
  const reachable=bicycles.reachable??=[];
  reachable.length=0;
  for (const b of bicycles.placed.values()) {
    if (b.taken || b.borrowed) continue;
    const d = Math.hypot(b.u - x, b.v - z);
    if (d > BICYCLE_FAR + 14) continue;
    if (d < BICYCLE_NEAR + 10) lists[b.variant][0].push([d, b]);
    lists[b.variant][1].push([d, b]);
  }
  bicycles.models.forEach((m, i) => {
    for (const [mesh, list] of [
      [m.near, lists[i][0]],
      [m.far, lists[i][1]],
    ]) {
      list.sort((a, b) => a[0] - b[0]);
      const n = Math.min(list.length, mesh.instanceMatrix.count),
        M = mesh.instanceMatrix.array,
        tint = mesh.geometry.attributes.vehicleTint,
        fin = mesh.geometry.attributes.vehicleFinish;
      for (let j = 0; j < n; j++) {
        const b = list[j][1];
        if(mesh===m.near) reachable.push(b);
        M.set(b.matrix, j * 16);
        tint.array.set(b.tint, j * 3);
        fin.array.set(b.finish, j * 2);
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = tint.needsUpdate = fin.needsUpdate = true;
      if (n) mesh.computeBoundingSphere();
      if (mesh === m.far && typeof vehicleShadowReach === 'function') vehicleShadowReach(mesh, list);
    }
  });
  bicycles.at = [x, z];
  dirty = true;
}
