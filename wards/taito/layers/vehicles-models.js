// Parked and moving vehicles of the kinds seen in Taitō, modelled once each
// and drawn by instancing (vehicles-fleet.js, traffic-cars.js). A body is a
// loft of cross sections along its length: a sill tucked under, a door that
// bulges and breaks at a shoulder crease, a greenhouse leaning in to a
// crowned roof with the glass flush in its openings, wheel arches cut in with
// a rolled lip, and a bonnet and boot that round over into a front and back
// leaning back. Lamp clusters, grilles, plates in their recesses, shut lines
// and handle recesses are cast onto that skin. The near version carries
// every detail; the far version, about a tenth of the triangles, keeps the
// shape, the lamps and the plates and alone casts the shadow. No badges,
// emblems or liveries; plates are blank.
// Model frame: x along the length (front +x), y up from the road, z across,
// origin at the middle of the footprint.

// Cells of the vehicle sheet (vehicleSheet), in pixels of a 1024 square.
const vehicleCells = {
  paint: [0, 0, 512, 512],
  glass: [512, 0, 128, 128],
  trim: [640, 0, 64, 64],
  chrome: [704, 0, 64, 64],
  under: [768, 0, 64, 64],
  amber: [832, 0, 64, 64],
  headPlain: [896, 0, 64, 64],
  tailPlain: [960, 0, 64, 64],
  head: [640, 64, 128, 64],
  tail: [768, 64, 128, 64],
  grille: [896, 64, 128, 64],
  plate: [512, 128, 128, 64],
  tread: [640, 128, 256, 64],
  seat: [896, 128, 128, 64],
  engine: [512, 192, 128, 64],
  mesh: [640, 192, 128, 64],
  bed: [768, 192, 256, 64],
  alloy: [512, 256, 256, 256],
  steel: [768, 256, 256, 256],
  van: [0, 512, 256, 256],
  spoke: [256, 512, 256, 256],
  box: [512, 512, 256, 256],
  // The lower grille's honeycomb, and a lamp lit only when braking (the
  // high stop lamp).
  honey: [768, 512, 128, 64],
  stop: [896, 512, 64, 64],
  // The taxi's roof lamp: a cream lens, lit from inside.
  roofLamp: [960, 512, 64, 64],
  // Riders' clothes and moulded plastic, coloured by the vertex colour.
  cloth: [768, 576, 64, 64],
  // A bus's destination display: amber LED dots on black, lit by traffic.
  dest: [768, 640, 256, 64],
  // Number plates: a pressed panel in its frame with bolts, the characters
  // blurred past reading (a small top line over a kana and four large
  // digits): white with green for private cars, yellow with black for kei
  // cars, green with white for commercial vehicles, black with yellow for
  // kei commercial ones. The lamp over the rear plate: a clear lens.
  plateW: [0, 768, 128, 64],
  plateY: [128, 768, 128, 64],
  plateG: [256, 768, 128, 64],
  plateB: [384, 768, 128, 64],
  plateLamp: [832, 576, 64, 64],
  // LED strips: a head lamp's running light and a tail lamp's light guide;
  // a taxi's vacancy sign (red LED characters on black, behind the screen).
  ledHead: [512, 768, 64, 64],
  ledTail: [576, 768, 64, 64],
  vacant: [640, 768, 128, 64],
  // A bus's windows: the glass cell sampled two texels off its centre, still
  // glass to the shading, so that traffic can light the saloon at night.
  litGlass: [516, 0, 124, 128],
};
// Plain cells are sampled at their centre only, so no mip level ever reaches
// into a neighbouring cell.
const vehiclePlain = new Set(['glass', 'trim', 'chrome', 'under', 'amber', 'headPlain', 'tailPlain', 'seat', 'stop', 'roofLamp', 'cloth', 'plateLamp', 'ledHead', 'ledTail', 'litGlass']);
function vehicleUV(name) {
  const [x, y, w, h] = vehicleCells[name];
  if (vehiclePlain.has(name)) return [(x + w / 2) / 1024, (y + h / 2) / 1024, (x + w / 2) / 1024, (y + h / 2) / 1024];
  return [(x + 4) / 1024, (y + 4) / 1024, (x + w - 4) / 1024, (y + h - 4) / 1024];
}
function vehicleTint(hex) {
  const c = new T.Color(hex);
  return [c.r, c.g, c.b];
}
const vehicleWhite = [1, 1, 1],
  vehicleFrit = [0.035, 0.035, 0.035];
// A geometry under construction: positions, normals, uvs, colours, indices.
function vehicleGeo() {
  return { p: [], n: [], u: [], c: [], i: [] };
}
function vehicleSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function vehicleCross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function vehicleNorm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
// A quad with explicit normals and uvs (each a list of four).
function vehicleQuadN(g, pts, ns, uvs, col) {
  const base = g.p.length / 3;
  for (let k = 0; k < 4; k++) {
    const c = Array.isArray(col[0]) ? col[k] : col;
    g.p.push(pts[k][0], pts[k][1], pts[k][2]);
    g.n.push(ns[k][0], ns[k][1], ns[k][2]);
    g.u.push(uvs[k][0], uvs[k][1]);
    g.c.push(c[0], c[1], c[2]);
  }
  g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
// A flat quad facing away from `out` reversed if needed; the cell is spread
// over it unless uvs (fractions of the cell) are given.
function vehicleQuad(g, a, b, c, d, cell, col = vehicleWhite, out = null, uvs = null) {
  let n = vehicleNorm(vehicleCross(vehicleSub(c, a), vehicleSub(d, b)));
  let pts = [a, b, c, d],
    f = uvs || [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
  if (out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) {
    pts = [a, d, c, b];
    f = [f[0], f[3], f[2], f[1]];
    n = [-n[0], -n[1], -n[2]];
  }
  const [u0, v0, u1, v1] = vehicleUV(cell);
  vehicleQuadN(
    g,
    pts,
    [n, n, n, n],
    f.map(([s, t]) => [u0 + (u1 - u0) * s, v0 + (v1 - v0) * t]),
    col,
  );
}
function vehicleTri(g, a, b, c, cell, col = vehicleWhite, out = null) {
  vehicleQuad(g, a, b, c, c, cell, col, out);
}
// A box between two corners, without its bottom unless asked.
function vehicleBox(g, x0, y0, z0, x1, y1, z1, cell, col = vehicleWhite, bottom = false) {
  const P = (x, y, z) => [x, y, z];
  vehicleQuad(g, P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), cell, col, [0, 0, 1]);
  vehicleQuad(g, P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), cell, col, [0, 0, -1]);
  vehicleQuad(g, P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), cell, col, [1, 0, 0]);
  vehicleQuad(g, P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), cell, col, [-1, 0, 0]);
  vehicleQuad(g, P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), cell, col, [0, 1, 0]);
  if (bottom) vehicleQuad(g, P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), cell, col, [0, -1, 0]);
}
// A six-sided solid from eight corners: bottom four then top four, each
// ordered front-left, front-right, back-right, back-left (x front, z right).
function vehicleHex(g, c, cell, col = vehicleWhite, bottom = false) {
  const mid = [0, 1, 2].map((k) => c.reduce((s, p) => s + p[k], 0) / 8);
  const face = (a, b, d, e) => {
    const m = [0, 1, 2].map((k) => (c[a][k] + c[b][k] + c[d][k] + c[e][k]) / 4);
    vehicleQuad(g, c[a], c[b], c[d], c[e], cell, col, vehicleSub(m, mid));
  };
  face(4, 5, 6, 7);
  face(0, 1, 5, 4);
  face(1, 2, 6, 5);
  face(2, 3, 7, 6);
  face(3, 0, 4, 7);
  if (bottom) face(3, 2, 1, 0);
}
// A tube between two points with n sides, smooth shaded, optional caps.
function vehicleTube(g, p0, p1, r, n, cell, col = vehicleWhite, caps = false, r1 = r) {
  const axis = vehicleNorm(vehicleSub(p1, p0));
  const ref = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = vehicleNorm(vehicleCross(axis, ref)),
    e2 = vehicleCross(axis, e1);
  const [u0, v0, u1, v1] = vehicleUV(cell);
  const at = (p, rr, j) => {
    const a = (j * 2 * PI) / n,
      d = [e1[0] * Math.cos(a) + e2[0] * Math.sin(a), e1[1] * Math.cos(a) + e2[1] * Math.sin(a), e1[2] * Math.cos(a) + e2[2] * Math.sin(a)];
    return [[p[0] + d[0] * rr, p[1] + d[1] * rr, p[2] + d[2] * rr], d];
  };
  for (let j = 0; j < n; j++) {
    const [a, na] = at(p0, r, j),
      [b, nb] = at(p0, r, j + 1),
      [c, nc] = at(p1, r1, j + 1),
      [d, nd] = at(p1, r1, j);
    const s0 = u0 + ((u1 - u0) * j) / n,
      s1 = u0 + ((u1 - u0) * (j + 1)) / n;
    vehicleQuadN(g, [a, b, c, d], [na, nb, nc, nd], [[s0, v0], [s1, v0], [s1, v1], [s0, v1]], col);
  }
  // Built clockwise around the axis: flip if the first face looks inward.
  const k = g.i.length - 6 * n;
  const p = g.p,
    i0 = g.i[k],
    i1 = g.i[k + 1],
    i2 = g.i[k + 2];
  const A = [p[i0 * 3], p[i0 * 3 + 1], p[i0 * 3 + 2]],
    B = [p[i1 * 3], p[i1 * 3 + 1], p[i1 * 3 + 2]],
    C = [p[i2 * 3], p[i2 * 3 + 1], p[i2 * 3 + 2]],
    fn = vehicleCross(vehicleSub(B, A), vehicleSub(C, A)),
    nn = [g.n[i0 * 3], g.n[i0 * 3 + 1], g.n[i0 * 3 + 2]];
  if (fn[0] * nn[0] + fn[1] * nn[1] + fn[2] * nn[2] < 0)
    for (let q = k; q < g.i.length; q += 3) [g.i[q + 1], g.i[q + 2]] = [g.i[q + 2], g.i[q + 1]];
  if (caps)
    for (const [p, rr, s] of [
      [p0, r, -1],
      [p1, r1, 1],
    ])
      for (let j = 0; j < n; j++) vehicleTri(g, p, at(p, rr, j)[0], at(p, rr, j + 1)[0], cell, col, axis.map((v) => v * s));
}
// A flat lens or panel on a plane facing +x or -x (dir), spanning z0..z1 and y0..y1.
function vehicleFace(g, x, dir, z0, z1, y0, y1, cell, col = vehicleWhite) {
  vehicleQuad(g, [x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], cell, col, [dir, 0, 0], dir > 0 ? [[1, 0], [0, 0], [0, 1], [1, 1]] : null);
}
// Wheels: a tyre with rounded shoulders and a dished face showing the rim.
function vehicleWheel(g, x, z, R, tw, side, rim, fine, both = false) {
  // Moving vehicles turn their wheels about the hub (traffic-cars.js).
  (g.wheels || (g.wheels = [])).push([g.p.length / 3, x, R, z]);
  const n = fine ? 20 : 8,
    ring = (r, dz, j) => {
      const a = (j * 2 * PI) / n;
      return [x + r * Math.cos(a), R + r * Math.sin(a), z + dz];
    };
  const prof = fine
    ? [
        [R - 0.05, -tw / 2, -0.95, 0.3],
        [R - 0.012, -tw / 2 + 0.01, -0.6, 0.8],
        [R, -tw / 2 + 0.035, 0, 1],
        [R, tw / 2 - 0.035, 0, 1],
        [R - 0.012, tw / 2 - 0.01, 0.6, 0.8],
        [R - 0.05, tw / 2, 0.95, 0.3],
      ]
    : [
        [R, -tw / 2, 0, 1],
        [R, tw / 2, 0, 1],
      ];
  const [u0, v0, u1, v1] = vehicleUV('tread');
  for (let b = 0; b < prof.length - 1; b++) {
    const [ra, za, nza, nra] = prof[b],
      [rb, zb, nzb, nrb] = prof[b + 1];
    for (let j = 0; j < n; j++) {
      const nrm = (j2, nz, nr) => {
        const a = (j2 * 2 * PI) / n;
        return vehicleNorm([Math.cos(a) * nr, Math.sin(a) * nr, nz]);
      };
      const s0 = u0 + ((u1 - u0) * j) / n,
        s1 = u0 + ((u1 - u0) * (j + 1)) / n,
        t0 = v0 + ((v1 - v0) * b) / (prof.length - 1),
        t1 = v0 + ((v1 - v0) * (b + 1)) / (prof.length - 1);
      // Counterclockwise seen from outside the tyre.
      vehicleQuadN(
        g,
        [ring(ra, za, j + 1), ring(ra, za, j), ring(rb, zb, j), ring(rb, zb, j + 1)],
        [nrm(j + 1, nza, nra), nrm(j, nza, nra), nrm(j, nzb, nrb), nrm(j + 1, nzb, nrb)],
        [[s1, t0], [s0, t0], [s0, t1], [s1, t1]],
        vehicleWhite,
      );
    }
  }
  // The inner sidewall, seen past the body from low behind or in front.
  if (!both && fine) {
    const zin = -side * (tw / 2 - 0.004);
    for (let j = 0; j < n; j++) vehicleTri(g, [x, R, z + zin], ring(R - 0.05, zin, j), ring(R - 0.05, zin, j + 1), 'under', vehicleWhite, [0, 0, -side]);
  }
  // The face: tyre sidewall ring and rim, dished towards the hub. Near: the
  // sidewall bulges out to the bead, the rim's lip stands out of it and its
  // barrel falls 3 cm into the dish; an alloy's spokes stand out of the
  // dish as blades, a wheel cover domes out, a steel wheel has its centre
  // cap; the nuts stand round the hub.
  const [w0, x0, w1, x1] = vehicleUV(rim),
    cu = (w0 + w1) / 2,
    cv = (x0 + x1) / 2,
    ru = (w1 - w0) / 2,
    rv = (x1 - x0) / 2,
    Rr = R * 0.62,
    big = R > 0.33,
    dish =
      rim === 'steel'
        ? [[Rr - 0.012, -0.014, 0.55], [Rr * 0.8, -0.004, 0.47], [R * 0.2, 0.01, 0.2], [0.02, 0.014, 0]]
        : rim === 'van'
          ? [[Rr - 0.012, -0.03, 0.55], [Rr * 0.8, -0.034, 0.47], [R * 0.3, -0.026, 0.3], [R * 0.22, -0.016, 0.21], [0.02, -0.004, 0]]
          : [[Rr - 0.012, -0.03, 0.55], [Rr * 0.82, -0.034, 0.5], [R * 0.2, -0.022, 0.17], [0.02, -0.012, 0]];
  for (const s of both ? [-1, 1] : [side]) {
    const face = s * (tw / 2 - (fine ? 0.004 : 0)),
      rings = fine
        ? [
            [R - 0.05, face, 0.985],
            [R - 0.05 - 0.35 * (R - 0.064 - Rr), face + s * 0.006, 0.86],
            [Rr + 0.014, face + s * 0.002, 0.66],
            [Rr + 0.006, face + s * 0.005, 0.61],
            [Rr - 0.004, face + s * 0.003, 0.58],
            ...dish.map(([r, dz, f]) => [r, face + s * dz, f]),
          ]
        : [
            [R, face, 1],
            [0.01, face - s * 0.02, 0],
          ];
    for (let b = 0; b < rings.length - 1; b++)
      for (let j = 0; j < n; j++) {
        const pt = (r, dz, f, j2) => {
          const a = (j2 * 2 * PI) / n;
          return [ring(r, dz, j2), [cu + Math.cos(a) * ru * f, cv + Math.sin(a) * rv * f]];
        };
        const [A, ua] = pt(rings[b][0], rings[b][1], rings[b][2], j),
          [B, ub] = pt(rings[b][0], rings[b][1], rings[b][2], j + 1),
          [C, uc] = pt(rings[b + 1][0], rings[b + 1][1], rings[b + 1][2], j + 1),
          [D, ud] = pt(rings[b + 1][0], rings[b + 1][1], rings[b + 1][2], j);
        let pts = [A, B, C, D],
          uvs = [ua, ub, uc, ud];
        if (s < 0) (pts = [A, D, C, B]), (uvs = [ua, ud, uc, ub]);
        // Normals from the ring's slope (flat in the coarse version): across
        // the slope of the profile, facing out of the wheel.
        const nz = [0, 0, s];
        let ns = [nz, nz, nz, nz];
        if (fine) {
          const dr = rings[b + 1][0] - rings[b][0],
            dzw = rings[b + 1][1] - rings[b][1],
            sg = -dr * s < 0 ? -1 : 1,
            N = (j2) => {
              const a = (j2 * 2 * PI) / n;
              return vehicleNorm([Math.cos(a) * dzw * sg, Math.sin(a) * dzw * sg, -dr * sg]);
            };
          ns = s < 0 ? [N(j), N(j + 1), N(j + 1), N(j)] : [N(j), N(j + 1), N(j + 1), N(j)];
          if (s < 0) ns = [ns[0], ns[3], ns[2], ns[1]];
        }
        vehicleQuadN(g, pts, ns, uvs, vehicleWhite);
      }
    if (!fine) continue;
    const pt = (r, a, dz) => [x + r * Math.cos(a), R + r * Math.sin(a), face + s * dz],
      tuv = (r, a) => {
        const f = r < Rr * 0.82 ? 0.17 + ((0.5 - 0.17) * (r - R * 0.2)) / (Rr * 0.82 - R * 0.2) : 0.5;
        return [cu + Math.cos(a) * ru * f, cv + Math.sin(a) * rv * f];
      },
      out = [0, 0, s];
    if (rim === 'alloy')
      // Five spokes standing out of the dish, where the sheet paints them.
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * PI) / 5 + PI / 2,
          r0 = R * 0.2,
          r1 = Rr - 0.014,
          w = (r) => (r < r1 * 0.5 ? 0.019 : 0.019 + ((r - r1 * 0.5) / (r1 * 0.5)) * 0.008),
          side2 = (r, k) => a + (k * w(r)) / r,
          top = -0.008,
          foot = (r) => (r < Rr * 0.82 ? -0.022 - ((r - r0) / (Rr * 0.82 - r0)) * 0.012 : -0.034);
        for (let q = 0; q < 2; q++) {
          const ra = r0 + ((r1 - r0) * q) / 2,
            rb = r0 + ((r1 - r0) * (q + 1)) / 2,
            P = [pt(ra, side2(ra, -1), top), pt(rb, side2(rb, -1), top - 0.004 * (q + 1)), pt(rb, side2(rb, 1), top - 0.004 * (q + 1)), pt(ra, side2(ra, 1), top)],
            U = [tuv(ra, side2(ra, -1)), tuv(rb, side2(rb, -1)), tuv(rb, side2(rb, 1)), tuv(ra, side2(ra, 1))];
          vehicleQuadOut(g, P, [out, out, out, out], U, vehicleWhite, out);
          for (const k of [-1, 1]) {
            const ang = side2(ra, k),
              angb = side2(rb, k),
              Q = [pt(ra, ang, top), pt(rb, angb, top - 0.004 * (q + 1)), pt(rb, angb, foot(rb)), pt(ra, ang, foot(ra))],
              nk = vehicleNorm([-Math.sin(a) * k, Math.cos(a) * k, s * 0.3]);
            vehicleQuadOut(g, Q, [nk, nk, nk, nk], [U[0], U[1], U[1], U[0]], [0.75, 0.75, 0.75], nk);
          }
        }
      }
    // The nuts round the hub: five on a car's alloy, six on a steel wheel
    // and eight on a truck's.
    const nuts = big ? 8 : rim === 'alloy' ? 5 : rim === 'van' ? 6 : 0,
      rn = big ? R * 0.33 : rim === 'alloy' ? R * 0.16 : R * 0.3,
      nz0 = rim === 'alloy' ? -0.02 : rim === 'van' ? -0.024 : 0;
    for (let i = 0; i < nuts; i++) {
      const a = (i * 2 * PI) / nuts + (rim === 'alloy' ? PI / 2 + PI / 5 : 0);
      vehicleTube(g, pt(rn, a, nz0 - 0.004), pt(rn, a, nz0 + (big ? 0.02 : 0.013)), big ? 0.016 : 0.011, 6, 'chrome', vehicleTint(rim === 'van' ? 0x8f9499 : 0xa7acb1), true);
    }
  }
  g.wheels[g.wheels.length - 1].push(g.p.length / 3);
}

// The body: a loft of cross sections from the front bumper to the rear one.
// Each half section rises from the sill, tucked under, up a door that bulges
// and breaks at a shoulder crease to the belt line, then over the glass and
// a roof that curves down into the pillars, or over the crowned bonnet or
// boot. The top line runs on down the front and the back, so both lean back
// and round over into the bumper; the plan rounds off the corners; the wheel
// arches are cut into the sill with a rolled lip, wells and liners behind.
// The skin of the right half is kept (body.tris) for vehicleCast().
function vehicleLoft(g, s, fine) {
  const L = s.L,
    ox = s.ox || 0,
    W2 = s.W / 2,
    xF = ox + L / 2,
    xB = ox - L / 2,
    cf = s.cornerF,
    cb = s.cornerB,
    lerp = (a, b, t) => a + (b - a) * t;
  const halfW = (x) => {
    if (x > xF - cf) return W2 - cf + Math.sqrt(Math.max(0, cf * cf - (x - xF + cf) ** 2));
    if (x < xB + cb) return W2 - cb + Math.sqrt(Math.max(0, cb * cb - (xB + cb - x) ** 2));
    return W2;
  };
  const line = (pts, x) => {
    if (x >= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++)
      if (x >= pts[i][0]) {
        const [a, b] = pts[i - 1],
          [c, d] = pts[i];
        return d + ((b - d) * (x - c)) / (a - c || 1);
      }
    return pts[pts.length - 1][1];
  };
  const axles = s.axles.filter((a) => a > xB + 0.1 && a < xF - 0.1),
    Ra = s.R + (s.gap ?? 0.05),
    flare = 0.03;
  const sill = (x) => {
    let y = s.clear;
    for (const a of axles) {
      const d = Math.abs(x - a);
      if (d < Ra) y = Math.max(y, s.R + 0.01 + Math.sqrt(Ra * Ra - d * d));
      else if (d < Ra + flare) y = Math.max(y, s.R + 0.01 - ((s.R + 0.01 - s.clear) * (d - Ra)) / flare);
    }
    return y;
  };
  const green = (x) => x < s.xc && x > s.xt;
  // Wheel arches flare out a little over the tyres; the lip rolls along the cut.
  const flareOut = (x) => {
    let f = 0;
    for (const a of axles) f = Math.max(f, Math.exp(-(((x - a) / (Ra * 1.25)) ** 2)));
    return f * (s.flare ?? 0.024);
  };
  const lipAt = (x) => {
    let f = 0;
    for (const a of axles) {
      const d = Math.abs(x - a);
      f = Math.max(f, d < Ra ? 1 : d < Ra + flare ? 1 - (d - Ra) / flare : 0);
    }
    return f * (s.lip ?? 0.019);
  };
  const tuck = s.tuck ?? 0.07,
    tumble = s.tumble ?? 0.052,
    crease = s.crease ?? 0.8,
    crownH = s.crown ?? 0.05;
  // Rows of the fine half section, bottom to top, as [z, y]: 0-1 the sill's
  // underside, 2-3 the sill and the arch lip, 4-6 the door to the shoulder
  // crease, 7-8 up to the belt, 9 the belt seal, 10-12 the glass, 13 the
  // frame above it, 14-16 the roof to the centre line.
  const prof = (x) => {
    const w = halfW(x),
      t = line(s.top, x),
      sl = sill(x),
      fo = flareOut(x),
      lp = lipAt(x);
    const b = green(x) ? Math.min(line(s.belt, x), t) : t - crownH;
    const h = Math.max(0.02, b - sl),
      gh = clamp((t - b - 0.03) / 0.2, 0, 1);
    let wr = s.roofW * W2;
    if (x > s.xf) wr = lerp(wr, w - 0.1, clamp((x - s.xf) / (s.xc - s.xf), 0, 1));
    else if (x < s.xr) wr = lerp(wr, w - 0.1, clamp((s.xr - x) / (s.xr - s.xt), 0, 1));
    const wb = w - tumble - 0.014;
    wr = Math.min(wr, wb - 0.03);
    const side = [
      [w - tuck - 0.035, sl],
      [w - tuck * 0.5 + lp * 0.4, sl + Math.min(0.014, h * 0.06)],
      [w - 0.03 + lp, sl + Math.min(0.045, h * 0.16)],
      [w - 0.011 + lp * 0.35 + fo * 0.7, sl + Math.min(0.1, h * 0.3)],
      [w + fo, sl + h * 0.47],
      [w - 0.006 + fo * 0.5, sl + h * 0.66],
      [w - 0.015 + fo * 0.2, sl + h * crease],
      [w - tumble, b - Math.min(0.016, h * 0.1)],
      [wb, b],
    ];
    const g0 = [wb - 0.012, b + 0.03],
      g1 = [wr + 0.03, t - 0.075];
    const glass = [
      [wb - 0.004, b + 0.012],
      g0,
      [lerp(g0[0], g1[0], 0.5) + 0.01, lerp(g0[1], g1[1], 0.5)],
      g1,
      [wr + 0.012, t - 0.03],
      [wr - 0.035, t - 0.01],
      [wr * 0.55, t - 0.002],
      [0, t],
    ];
    // Over the bonnet and boot: a crowned panel from shoulder to shoulder.
    const flat = [0.985, 0.95, 0.86, 0.72, 0.56, 0.38, 0.2, 0].map((f) => [wb * f, t - (t - b) * f ** 1.8]);
    return [...side, ...glass.map((p, i) => [lerp(flat[i][0], p[0], gh), lerp(flat[i][1], p[1], gh)])];
  };
  // Stations along the length.
  const xs = [];
  const corner = (x0, r, dir, steps) => {
    for (let i = 0; i <= steps; i++) xs.push(x0 + dir * r * (1 - Math.sin((i / steps) * PI * 0.5)));
  };
  corner(xF - cf, cf, 1, fine ? 8 : 1);
  corner(xB + cb, cb, -1, fine ? 7 : 1);
  // The ends round over: the last few centimetres of each end draw in
  // towards the middle of its face, so no edge of the face is sharp.
  const filF = fine ? (s.filletF ?? 0.07) : 0,
    filB = fine ? (s.filletB ?? 0.06) : 0;
  if (fine) {
    for (const f of [0.7, 0.42, 0.2, 0.06]) xs.push(xF - filF * f, xB + filB * f);
    xs.push(xF - filF, xB + filB);
  }
  for (const a of axles) {
    xs.push(a - Ra + 0.001, a + Ra - 0.001);
    if (fine) xs.push(a - Ra - flare, a + Ra + flare);
    const steps = fine ? 6 : 2;
    for (let i = 1; i < steps; i++) xs.push(a + Ra * Math.cos((i / steps) * PI));
  }
  // The screen stops short of the roof under a header of paint (s.header,
  // m along the slope), with a band of black frit printed round its top and
  // its foot (s.frit) where it sits on the cowl; the rear glass has a frit
  // band under the roof.
  const slope = (a, b) => Math.hypot(1, (line(s.top, a) - line(s.top, b)) / (a - b || 1)),
    sF = slope(s.xc, s.xf),
    sB = slope(s.xr, s.xt),
    frit = s.frit ?? 0.045,
    xHead = s.xf + (s.header ?? 0) / sF,
    xFrit = xHead + frit / sF,
    xCowl = s.xc - (frit * 0.8) / sF,
    xRear = s.xr - (frit * 0.9) / sB;
  for (const x of [s.xc, s.xf, s.xr, s.xt, ...(s.header ? [xHead] : []), ...s.top.map((p) => p[0]), ...(fine ? [xFrit, xCowl, ...(s.rearGlass ? [xRear] : []), ...(s.glass || []).flat(), ...(s.pillars || []).flat()] : [])])
    if (x > xB && x < xF) xs.push(x);
  xs.sort((a, b) => b - a);
  const step = fine ? 0.24 : 1.2;
  for (let i = 0; i < xs.length - 1; i++)
    if (xs[i] - xs[i + 1] > step) xs.splice(i + 1, 0, xs[i] - Math.min(step, (xs[i] - xs[i + 1]) / 2));
  const st = [];
  for (const x of xs) if (x <= xF && x >= xB && (!st.length || st[st.length - 1] - x > (fine || (s.header && x === xHead) ? 0.0005 : 0.16))) st.push(x);
  if (st[st.length - 1] > xB + 1e-4) st.push(xB);
  const rows = fine ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16] : [0, 4, 6, 8, 12, 14, 16];
  const roles = fine
    ? ['rocker', 'rocker', 'sill', 'side', 'side', 'side', 'upper', 'shoulder', 'belt', 'seal', 'glass', 'glass', 'frame', 'top', 'top', 'top']
    : ['side', 'side', 'upper', 'glass', 'frame', 'top'];
  // A station's ring as built: the section, its ends drawn in. [x, y, z] per row.
  const ringAt = (x) => {
    const p = prof(x),
      inF = filF && x > xF - filF ? (x - (xF - filF)) / filF : 0,
      inB = filB && x < xB + filB ? (xB + filB - x) / filB : 0,
      pull = inF ? filF * (1 - Math.cos(Math.asin(Math.min(1, inF)))) : inB ? filB * (1 - Math.cos(Math.asin(Math.min(1, inB)))) : 0;
    if (!pull) return rows.map((r) => [x, p[r][1], p[r][0]]);
    const ys = rows.map((r) => p[r][1]),
      yc = (Math.min(...ys) + Math.max(...ys)) / 2;
    return rows.map((r) => {
      const [z, y] = p[r],
        dy = (y - yc) * 1.6,
        l = Math.hypot(z, dy) || 1;
      return [x, y - (dy / l) * pull, Math.max(0, z - (z / l) * pull)];
    });
  };
  const grid = st.map(ringAt);
  const zone = (x) => (x > s.xc ? 'front' : x > s.xf ? 'shield' : x > s.xr ? 'roof' : x > s.xt ? 'back' : 'rear');
  const within = (list, x) => (list || []).some(([a, b]) => x < Math.max(a, b) && x > Math.min(a, b));
  const cellOf = (role, xm) => {
    const z = zone(xm);
    if (role === 'rocker' || role === 'sill') return s.rocker || 'paint';
    if (role === 'side' || role === 'upper' || role === 'shoulder' || role === 'belt' || !green(xm)) return 'paint';
    if (role === 'seal') return 'trim';
    if (role === 'glass') return within(s.pillars, xm) ? s.pillar || 'trim' : within(s.glass, xm) ? 'glass' : 'paint';
    if (role === 'frame') return z === 'shield' || z === 'back' ? 'paint' : s.frame || 'paint';
    if (z === 'shield') return xm < xHead ? 'paint' : xm < xFrit || xm > xCowl ? 'frit' : 'glass';
    if (z === 'back' && s.rearGlass) return xm > xRear ? 'frit' : 'glass';
    return 'paint';
  };
  // Normals are smoothed within a group: creases at the sill, the shoulder,
  // round the glass and where bonnet meets screen and screen meets roof.
  const group = (role, xm) => {
    if (role === 'rocker' || role === 'sill') return 'sill';
    if (role === 'side') return 'side';
    if (role === 'upper') return 'upper';
    if (!green(xm)) return 'top' + zone(xm);
    if (role === 'shoulder' || role === 'belt' || role === 'seal') return 'belt';
    return role === 'top' ? 'top' + zone(xm) : role;
  };
  const I = grid.length,
    K = rows.length;
  const fn = [],
    key = [],
    cells = [];
  for (let i = 0; i < I - 1; i++) {
    fn.push([]);
    key.push([]);
    cells.push([]);
    const xm = (st[i] + st[i + 1]) / 2;
    for (let k = 0; k < K - 1; k++) {
      const A = grid[i][k],
        B = grid[i + 1][k],
        C = grid[i + 1][k + 1],
        D = grid[i][k + 1];
      // Unnormalised, so thin slivers at the arch edges weigh little.
      fn[i].push(vehicleCross(vehicleSub(D, B), vehicleSub(C, A)));
      key[i].push(group(roles[k], xm));
      cells[i].push(cellOf(roles[k], xm));
    }
  }
  const vn = (i, k, qi, qk) => {
    const want = key[qi][qk];
    let n = [0, 0, 0];
    for (const [a, b] of [
      [i - 1, k - 1],
      [i - 1, k],
      [i, k - 1],
      [i, k],
    ])
      if (a >= 0 && b >= 0 && a < I - 1 && b < K - 1 && key[a][b] === want) n = [n[0] + fn[a][b][0], n[1] + fn[a][b][1], n[2] + fn[a][b][2]];
    return vehicleNorm(n);
  };
  const paintUV = (p) => {
    const [u0, v0, u1, v1] = vehicleUV('paint');
    return [u0 + ((u1 - u0) * (p[0] - xB)) / L, v0 + ((v1 - v0) * Math.min(p[1], 1.98)) / 2];
  };
  // Dust, 0 to .5: a plume behind each wheel fading up the door, more on
  // work vehicles.
  const dustK = s.van ? 0.5 : 0.32;
  const dust = (p) => {
    let f = 0;
    for (const a of axles) {
      const d = a - Ra * 0.75 - p[0];
      f = Math.max(f, d > 0 ? Math.exp(-(((d - 0.12) / 0.42) ** 2)) : Math.exp(-((d / 0.2) ** 2)) * 0.5);
    }
    const up = clamp((p[1] - s.clear) / 0.75, 0, 1);
    return dustK * Math.min(1, f * (1 - up) ** 1.5 + 0.25 * (1 - clamp(up * 3, 0, 1)));
  };
  const tris = [];
  for (let i = 0; i < I - 1; i++)
    for (let k = 0; k < K - 1; k++) {
      const A = grid[i][k],
        B = grid[i + 1][k],
        C = grid[i + 1][k + 1],
        D = grid[i][k + 1];
      const nA = vn(i, k, i, k),
        nB = vn(i + 1, k, i, k),
        nC = vn(i + 1, k + 1, i, k),
        nD = vn(i, k + 1, i, k);
      let cell = cells[i][k],
        uv;
      // Frit: glass printed black, glossy under its face.
      const fritted = cell === 'frit';
      if (fritted) cell = 'glass';
      if (cell === 'paint') uv = [A, B, C, D].map(paintUV);
      else {
        const [u0, v0, u1, v1] = vehicleUV(cell === 'glass' && s.litGlass && !fritted ? 'litGlass' : cell);
        uv = [
          [u0, v0],
          [u1, v0],
          [u1, v1],
          [u0, v1],
        ];
      }
      let col = fritted ? vehicleFrit : cell === 'glass' && s.privacy && st[i] < s.privacy ? s.privacyTint : vehicleWhite;
      // Road dust on the paint, thrown up behind the wheels and along the
      // sills (the shader reads it from the blue of the vertex colour).
      if (cell === 'paint') {
        const [dA, dB, dC, dD] = [A, B, C, D].map(dust);
        if (dA + dB + dC + dD > 0.01) col = { A: dA, B: dB, C: dC, D: dD };
      }
      const cA = col.A === undefined ? col : [1, 1, 1 - col.A],
        cB = col.A === undefined ? col : [1, 1, 1 - col.B],
        cC = col.A === undefined ? col : [1, 1, 1 - col.C],
        cD = col.A === undefined ? col : [1, 1, 1 - col.D];
      // Right half (z > 0): A, D, C, B is counterclockwise from outside.
      vehicleQuadN(g, [A, D, C, B], [nA, nD, nC, nB], [uv[0], uv[3], uv[2], uv[1]], [cA, cD, cC, cB]);
      tris.push(...A, ...D, ...C, ...nA, ...nD, ...nC, ...A, ...C, ...B, ...nA, ...nC, ...nB);
      const m = (p) => [p[0], p[1], -p[2]];
      vehicleQuadN(g, [m(A), m(B), m(C), m(D)], [m(nA), m(nB), m(nC), m(nD)], uv, [cA, cB, cC, cD]);
    }
  // Underbody: a flat floor, and wells over the tyres with liners behind them.
  const zi = W2 - 0.065 - s.tw,
    down = [0, -1, 0];
  for (let i = 0; i < I - 1; i++) {
    const a = grid[i][0],
      b = grid[i + 1][0];
    if (a[1] < s.clear + 0.002 && b[1] < s.clear + 0.002) {
      vehicleQuad(g, a, b, [b[0], b[1], -b[2]], [a[0], a[1], -a[2]], 'under', vehicleWhite, down);
      continue;
    }
    const za = Math.min(zi, a[2]),
      zb = Math.min(zi, b[2]),
      y = s.clear;
    vehicleQuad(g, [a[0], y, za], [b[0], y, zb], [b[0], y, -zb], [a[0], y, -za], 'under', vehicleWhite, down);
    if (a[2] - za < 0.005 && b[2] - zb < 0.005) continue;
    for (const m of [1, -1]) {
      vehicleQuad(g, [a[0], a[1], m * a[2]], [b[0], b[1], m * b[2]], [b[0], b[1], m * zb], [a[0], a[1], m * za], 'under', vehicleWhite, down);
      if (fine) vehicleQuad(g, [a[0], y, m * za], [b[0], y, m * zb], [b[0], b[1], m * zb], [a[0], a[1], m * za], 'under', vehicleWhite, [0, 0, m]);
    }
  }
  // Front and rear faces close the loft: a panel bowed out a little at the
  // middle, in strips across between each row and its mirror image, with
  // normals smoothed over it.
  const bow = s.bow ?? 0.02,
    J = fine ? 2 : 1;
  for (const [i, dir] of [
    [0, 1],
    [I - 1, -1],
  ]) {
    const ring = grid[i],
      x = ring[0][0],
      y0 = ring[0][1],
      hy = Math.max(0.05, Math.max(...ring.map((p) => p[1])) - y0);
    const P = ring.map(([, y, z]) => {
      const row = [],
        f = Math.sin(PI * clamp((y - y0) / hy, 0, 1));
      for (let j = -J; j <= J; j++) row.push([x + dir * bow * (1 - (j / J) ** 2) * f, y, (z * j) / J]);
      return row;
    });
    const N = P.map((row) => row.map(() => [0, 0, 0])),
      quads = [];
    for (let k = 0; k < K - 1; k++)
      for (let j = 0; j < 2 * J; j++) {
        let q = [
          [k, j],
          [k, j + 1],
          [k + 1, j + 1],
          [k + 1, j],
        ];
        let f = vehicleCross(vehicleSub(P[k + 1][j + 1], P[k][j]), vehicleSub(P[k + 1][j], P[k][j + 1]));
        if (f[0] * dir < 0) (q = [q[0], q[3], q[2], q[1]]), (f = [-f[0], -f[1], -f[2]]);
        for (const [a, b] of q) for (let m = 0; m < 3; m++) N[a][b][m] += f[m];
        quads.push([q, j >= J]);
      }
    for (const row of N) for (let j = 0; j < row.length; j++) row[j] = Math.hypot(...row[j]) > 1e-9 ? vehicleNorm(row[j]) : [dir, 0, 0];
    // The back gathers the road's dust, thickest low down (near only).
    const endDust = (p) => (dir < 0 && fine ? [1, 1, 1 - dustK * 0.8 * (1 - clamp((p[1] - s.clear) / 1.1, 0, 1)) ** 1.6] : vehicleWhite);
    for (const [q, right] of quads) {
      const Q = q.map(([a, b]) => P[a][b]),
        M = q.map(([a, b]) => N[a][b]);
      vehicleQuadN(g, Q, M, Q.map(paintUV), dir < 0 && fine ? Q.map(endDust) : vehicleWhite);
      if (right) tris.push(...Q[0], ...Q[1], ...Q[2], ...M[0], ...M[1], ...M[2], ...Q[0], ...Q[2], ...Q[3], ...M[0], ...M[2], ...M[3]);
    }
    // Where a wheel arch runs out at the end, the bumper drops between the wheels.
    const sl = ring[0][1];
    if (sl > s.clear + 0.002) {
      const zv = Math.min(zi, ring[0][2]),
        nx = [dir, 0, 0];
      let q = [
        [x, s.clear, -zv],
        [x, s.clear, zv],
        [x, sl, zv],
        [x, sl, -zv],
      ];
      if (vehicleCross(vehicleSub(q[1], q[0]), vehicleSub(q[2], q[0]))[0] * dir < 0) q = [q[0], q[3], q[2], q[1]];
      vehicleQuadN(g, q, [nx, nx, nx, nx], q.map(paintUV), vehicleWhite);
      const r = [
        [x, s.clear, 0],
        [x, s.clear, zv],
        [x, sl, zv],
        [x, sl, 0],
      ];
      tris.push(...r[0], ...r[1], ...r[2], ...nx, ...nx, ...nx, ...r[0], ...r[2], ...r[3], ...nx, ...nx, ...nx);
    }
  }
  // The skin in bins 2 cm high, so a level ray tests only what it can meet.
  const T9 = Float32Array.from(tris),
    bins = new Map();
  for (let i = 0; i < T9.length; i += 18) {
    const b0 = Math.floor((Math.min(T9[i + 1], T9[i + 4], T9[i + 7]) - 1e-4) / 0.02),
      b1 = Math.floor((Math.max(T9[i + 1], T9[i + 4], T9[i + 7]) + 1e-4) / 0.02);
    for (let b = b0; b <= b1; b++) {
      if (!bins.has(b)) bins.set(b, []);
      bins.get(b).push(i);
    }
  }
  return { s, prof, halfW, line, sill, xF, xB, W2, cf, cb, st, zi, filF, filB, belt: s.belt, tris: T9, bins, fine };
}
// Where a ray from o along unit d first meets the skin: [point, normal], or
// null. The skin holds the right half; a ray on the left is cast mirrored.
function vehicleCast(body, o, d) {
  const flip = o[2] < 0,
    ox = o[0],
    oy = o[1],
    oz = flip ? -o[2] : o[2],
    dx = d[0],
    dy = d[1],
    dz = flip ? -d[2] : d[2],
    T9 = body.tris,
    list = Math.abs(dy) < 1e-6 ? body.bins.get(Math.floor(oy / 0.02)) || [] : null,
    count = list ? list.length : T9.length / 18;
  let best = Infinity,
    bi = -1,
    bu = 0,
    bv = 0;
  for (let q = 0; q < count; q++) {
    const i = list ? list[q] : q * 18,
      ax = T9[i],
      ay = T9[i + 1],
      az = T9[i + 2],
      e1x = T9[i + 3] - ax,
      e1y = T9[i + 4] - ay,
      e1z = T9[i + 5] - az,
      e2x = T9[i + 6] - ax,
      e2y = T9[i + 7] - ay,
      e2z = T9[i + 8] - az;
    const px = dy * e2z - dz * e2y,
      py = dz * e2x - dx * e2z,
      pz = dx * e2y - dy * e2x,
      det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det,
      tx = ox - ax,
      ty = oy - ay,
      tz = oz - az,
      u = (tx * px + ty * py + tz * pz) * inv;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const qx = ty * e1z - tz * e1y,
      qy = tz * e1x - tx * e1z,
      qz = tx * e1y - ty * e1x,
      v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t > 1e-6 && t < best) (best = t), (bi = i), (bu = u), (bv = v);
  }
  if (bi < 0) return null;
  const w = 1 - bu - bv,
    n = vehicleNorm([0, 1, 2].map((k) => w * T9[bi + 9 + k] + bu * T9[bi + 12 + k] + bv * T9[bi + 15 + k])),
    p = [ox + dx * best, oy + dy * best, oz + dz * best];
  if (flip) (p[2] = -p[2]), (n[2] = -n[2]);
  return [p, n];
}
// A patch cast onto the skin: (nu + 1) x (nv + 1) points, at(u, v) giving
// the ray [origin, direction] of each; lifted off the skin by lift, the cell
// spread over it (u across, v up), on both sides when mirror. Returns the
// cast points.
function vehicleDecal(g, body, nu, nv, at, cell, col = vehicleWhite, lift = 0.004, mirror = true) {
  const hits = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const r = at(i / nu, j / nv);
      hits.push(r ? vehicleCast(body, r[0], r[1]) : null);
    }
  const [u0, v0, u1, v1] = vehicleUV(cell);
  for (const m of mirror ? [1, -1] : [1])
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const c = [hits[j * (nu + 1) + i], hits[j * (nu + 1) + i + 1], hits[(j + 1) * (nu + 1) + i + 1], hits[(j + 1) * (nu + 1) + i]];
        if (c.some((h) => !h)) continue;
        const P = c.map(([p, n]) => [p[0] + n[0] * lift, p[1] + n[1] * lift, (p[2] + n[2] * lift) * m]),
          N = c.map(([, n]) => [n[0], n[1], n[2] * m]),
          U = [
            [i, j],
            [i + 1, j],
            [i + 1, j + 1],
            [i, j + 1],
          ].map(([a, b]) => [u0 + ((u1 - u0) * a) / nu, v1 - ((v1 - v0) * b) / nv]);
        const f = vehicleCross(vehicleSub(P[2], P[0]), vehicleSub(P[3], P[1])),
          o = [0, 1, 2].map((k) => N[0][k] + N[1][k] + N[2][k] + N[3][k]);
        if (f[0] * o[0] + f[1] * o[1] + f[2] * o[2] < 0) vehicleQuadN(g, [P[0], P[3], P[2], P[1]], [N[0], N[3], N[2], N[1]], [U[0], U[3], U[2], U[1]], col);
        else vehicleQuadN(g, P, N, U, col);
      }
  return hits;
}
// Rays round a front (dir 1) or back (-1) corner, from inside it at height
// y, th degrees from straight ahead (or back) towards the side.
function vehicleRound(body, dir, y, th) {
  const c = dir > 0 ? body.cf : body.cb,
    a = (th * PI) / 180;
  return [
    [(dir > 0 ? body.xF : body.xB) - dir * c, y, body.W2 - c],
    [dir * Math.cos(a), 0, Math.sin(a)],
  ];
}
// Rays along the length onto the front or back at (y, z).
function vehicleAlong(body, dir, y, z) {
  return [
    [dir > 0 ? body.xF + 1 : body.xB - 1, y, Math.abs(z) < 1e-4 ? (z < 0 ? -1e-4 : 1e-4) : z],
    [-dir, 0, 0],
  ];
}
// Rays across onto the right side at (x, y).
function vehicleAcross(x, y) {
  return [
    [x, y, 3],
    [0, 0, -1],
  ];
}
const vehicleDark = [0.05, 0.052, 0.056];
// A lamp cluster at each corner: from th0 to th1 degrees round the corner,
// bottom and top heights at its inner and outer ends ([yb0, yt0, yb1, yt1]),
// the bottom edge sagging by sag. A dark rim frames the lens.
function vehicleLamp(g, body, dir, spec, cell, rim = true, led = false) {
  const [yb0, yt0, yb1, yt1] = spec.y,
    [t0, t1] = spec.t,
    sag = spec.sag || 0,
    fine = body.fine,
    lerp = (a, b, t) => a + (b - a) * t;
  const at = (grow) => (u, v) => {
    const yb = lerp(yb0, yb1, u) - sag * Math.sin(PI * u) - grow,
      yt = lerp(yt0, yt1, u) + grow;
    return vehicleRound(body, dir, lerp(yb, yt, v), lerp(t0 - grow * 140, t1 + grow * 140, u));
  };
  if (rim && fine) vehicleDecal(g, body, 8, 1, at(0.012), 'trim', vehicleDark, 0.004);
  if (!fine) return vehicleDecal(g, body, 2, 1, at(0), cell, vehicleWhite, 0.014);
  // Near: the lens stands out of the bezel as a part with its own edge, and
  // a head lamp shows its projector lenses in their reflectors.
  const lift = rim ? (spec.lift ?? 0.012) : 0.013,
    hits = vehicleDecal(g, body, 8, 2, at(0), cell, vehicleWhite, lift);
  if (rim) vehicleWalls(g, hits, 8, 2, lift, 'trim', vehicleDark);
  // LED strips over the lens: a running light along the foot of a head
  // lamp, a light guide along the top of a tail lamp.
  if (led && (cell === 'head' || cell === 'tail')) {
    const [a0, a1, b0, b1] = cell === 'head' ? [0.06, 0.8, 0.1, 0.19] : [0.18, 0.96, 0.8, 0.88];
    const strip = vehicleDecal(g, body, 8, 1, (u, v) => at(0)(a0 + (a1 - a0) * u, b0 + (b1 - b0) * v), cell === 'head' ? 'ledHead' : 'ledTail', vehicleWhite, lift + 0.003);
    vehicleWalls(g, strip, 8, 1, lift + 0.003, 'trim', vehicleDark);
  }
  if (cell === 'head' && spec.proj !== false) {
    const h = ((yt0 + yt1) / 2 - (yb0 + yb1) / 2) * 0.34;
    for (const [u, v, k, bowl] of spec.proj || [[0.2, 0.45, 1], [0.47, 0.45, 0.88]]) vehicleProjector(g, body, at(0), u, v, h * k * (bowl ? 0.62 : 0.5), lift, true, bowl);
  }
}
// A patch on the front or back between heights y0 and y1, half width zt at
// the top and zb at the bottom, cast along the length.
function vehicleFront(g, body, dir, y0, y1, zt, zb, cell, col = vehicleWhite, lift = 0.004, nu = 6, nv = 2) {
  const lerp = (a, b, t) => a + (b - a) * t;
  return vehicleDecal(
    g,
    body,
    nu,
    nv,
    (u, v) => {
      const h = lerp(zb, zt, v);
      return vehicleAlong(body, dir, lerp(y0, y1, v), lerp(-h, h, u));
    },
    cell,
    col,
    lift,
    false,
  );
}
// A plate on a bracket at height y on the front or back, in a recess, with
// a lamp over the rear one.
function vehiclePlate(g, body, dir, y, cell, recess = true, out = 0) {
  const hit = vehicleCast(body, ...vehicleAlong(body, dir, y, 0));
  if (!hit) return;
  if (recess && body.fine) vehicleFront(g, body, dir, y - 0.1, y + 0.095, 0.2, 0.2, 'trim', [0.16, 0.165, 0.17], 0.002, 4, 1);
  const [p, n] = hit,
    nx = Math.abs(n[0]) < 0.3 ? dir * 0.3 : n[0],
    l = Math.hypot(nx, n[1]),
    ax = nx / l,
    ay = n[1] / l,
    // Up the plate's face, and out from it.
    ux = -ay * Math.sign(ax),
    uy = Math.abs(ax),
    o = [p[0] + ax * (0.012 + out), p[1] + ay * (0.012 + out)],
    w = 0.165,
    h = 0.0825;
  const P = (a, b, out = 0) => [o[0] + ux * b + ax * out, o[1] + uy * b + ay * out, a];
  vehicleQuad(g, P(-w, -h), P(w, -h), P(w, h), P(-w, h), cell, vehicleWhite, [ax, ay, 0], dir > 0 ? [[1, 1], [0, 1], [0, 0], [1, 0]] : [[0, 1], [1, 1], [1, 0], [0, 0]]);
  if (dir < 0 && body.fine) {
    // The lamp over the rear plate: a dark housing standing out of the
    // recess above it, its clear lens on the underside.
    const lo = h + 0.01,
      hi = h + 0.036;
    vehicleHex(g, [P(-0.065, lo, -0.004), P(0.065, lo, -0.004), P(0.065, lo, 0.03), P(-0.065, lo, 0.03), P(-0.065, hi, -0.004), P(0.065, hi, -0.004), P(0.065, hi, 0.024), P(-0.065, hi, 0.024)], 'trim');
    vehicleQuad(g, P(-0.05, lo - 0.0015, 0.004), P(0.05, lo - 0.0015, 0.004), P(0.05, lo - 0.0015, 0.024), P(-0.05, lo - 0.0015, 0.024), 'plateLamp', vehicleWhite, [-ux, -uy, 0]);
  }
}
// A thin dark line along a path on the side, cast across (both sides):
// pts [[x, y], ...], each leg split into short steps.
function vehicleSideLine(g, body, pts, wide = 0.007, col = vehicleDark) {
  const path = [];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = pts[i - 1],
      [c, d] = pts[i],
      n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 0.05));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) path.push([a + ((c - a) * k) / n, b + ((d - b) * k) / n]);
  }
  vehicleDecal(
    g,
    body,
    path.length - 1,
    1,
    (u, v) => {
      const i = Math.round(u * (path.length - 1)),
        [x, y] = path[i],
        [x0, y0] = path[Math.max(0, i - 1)],
        [x1, y1] = path[Math.min(path.length - 1, i + 1)],
        l = Math.hypot(x1 - x0, y1 - y0) || 1;
      return vehicleAcross(x - ((y1 - y0) / l) * wide * (v - 0.5), y + ((x1 - x0) / l) * wide * (v - 0.5));
    },
    'trim',
    col,
    0.0025,
  );
}
// A line round the front or back at height y: across the face from the
// middle, round the corner, and back along the side to x1.
function vehicleWrapLine(g, body, dir, y, x1, wide = 0.007) {
  const s = body.s,
    c = dir > 0 ? body.cf : body.cb,
    zc = body.W2 - c,
    n = 10;
  vehicleDecal(g, body, n, 1, (u, v) => vehicleAlong(body, dir, y + wide * (v - 0.5), (u * zc) / 1.001), 'trim', vehicleDark, 0.0025, true);
  vehicleDecal(g, body, n, 1, (u, v) => vehicleRound(body, dir, y + wide * (v - 0.5), u * 90), 'trim', vehicleDark, 0.0025, true);
  const x0 = (dir > 0 ? body.xF : body.xB) - dir * c;
  if (dir * (x0 - x1) > 0.05) vehicleSideLine(g, body, [[x0, y], [x1, y]], wide);
  return s;
}
// A quad turned to face out (flipped if its winding faces the other way).
function vehicleQuadOut(g, P, N, U, col, out) {
  const f = vehicleCross(vehicleSub(P[2], P[0]), vehicleSub(P[3], P[1]));
  if (f[0] * out[0] + f[1] * out[1] + f[2] * out[2] < 0) vehicleQuadN(g, [P[0], P[3], P[2], P[1]], [N[0], N[3], N[2], N[1]], [U[0], U[3], U[2], U[1]], Array.isArray(col[0]) ? [col[0], col[3], col[2], col[1]] : col);
  else vehicleQuadN(g, P, N, U, col);
}
// The walls round the edge of a patch cast with vehicleDecal (its hits, nu x
// nv): from the skin up to the patch lifted by lift, so a lens or a panel
// stands out as a part with a thickness of its own. Both sides when mirror.
function vehicleWalls(g, hits, nu, nv, lift, cell, col = vehicleDark, mirror = true) {
  const H = (i, j) => hits[j * (nu + 1) + i],
    loop = [];
  for (let i = 0; i < nu; i++) loop.push([i, 0]);
  for (let j = 0; j < nv; j++) loop.push([nu, j]);
  for (let i = nu; i > 0; i--) loop.push([i, nv]);
  for (let j = nv; j > 0; j--) loop.push([0, j]);
  const all = hits.filter(Boolean);
  if (all.length < 3) return;
  const mid = [0, 1, 2].map((k) => all.reduce((s, h) => s + h[0][k], 0) / all.length);
  const [u0, v0] = vehicleUV(cell);
  for (const m of mirror ? [1, -1] : [1])
    for (let q = 0; q < loop.length; q++) {
      const a = H(...loop[q]),
        b = H(...loop[(q + 1) % loop.length]);
      if (!a || !b) continue;
      const at = ([p, n], l) => [p[0] + n[0] * l, p[1] + n[1] * l, (p[2] + n[2] * l) * m];
      const P = [at(a, 0.0005), at(b, 0.0005), at(b, lift), at(a, lift)],
        e = vehicleSub(P[1], P[0]),
        nn = [a[1][0] + b[1][0], a[1][1] + b[1][1], (a[1][2] + b[1][2]) * m];
      let w = vehicleNorm(vehicleCross(e, nn));
      const c = [(P[0][0] + P[1][0]) / 2 - mid[0], (P[0][1] + P[1][1]) / 2 - mid[1], (P[0][2] + P[1][2]) / 2 - mid[2] * m];
      if (w[0] * c[0] + w[1] * c[1] + w[2] * c[2] < 0) w = [-w[0], -w[1], -w[2]];
      vehicleQuadOut(g, P, [w, w, w, w], [[u0, v0], [u0, v0], [u0, v0], [u0, v0]], col, w);
    }
}
// A flat ring (r0 inside, r1 outside) or disc (r0 0) about c, facing n.
function vehicleRing(g, c, n, r0, r1, seg, cell, col = vehicleWhite) {
  const ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
    e1 = vehicleNorm(vehicleCross(n, ref)),
    e2 = vehicleCross(n, e1),
    [u0, v0, u1, v1] = vehicleUV(cell),
    at = (r, j) => {
      const a = (j * 2 * PI) / seg;
      return [c[0] + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * r, c[1] + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * r, c[2] + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * r];
    },
    uv = (r, j) => {
      const a = (j * 2 * PI) / seg,
        f = r / Math.max(r1, 1e-6) / 2;
      return [(u0 + u1) / 2 + Math.cos(a) * (u1 - u0) * f, (v0 + v1) / 2 + Math.sin(a) * (v1 - v0) * f];
    };
  for (let j = 0; j < seg; j++)
    vehicleQuadOut(g, [at(r0, j), at(r1, j), at(r1, j + 1), at(r0, j + 1)], [n, n, n, n], [uv(r0, j), uv(r1, j), uv(r1, j + 1), uv(r0, j + 1)], col, n);
}
// A projector lens at the lamp's (u, v): a chrome reflector ring round a
// glass dome of radius r, standing out of the lens along its normal.
// Mirrored onto the left when mirror.
function vehicleProjector(g, body, at, u, v, r, lift, mirror = true, bowl = false) {
  const ray = at(u, v),
    hit = ray && vehicleCast(body, ray[0], ray[1]);
  if (!hit) return;
  for (const m of mirror ? [1, -1] : [1]) {
    const [p, n0] = hit,
      n = [n0[0], n0[1], n0[2] * m],
      c = [p[0], p[1], p[2] * m],
      o = (l) => [c[0] + n[0] * l, c[1] + n[1] * l, c[2] + n[2] * l],
      ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0],
      a = vehicleNorm(vehicleCross(n, ref)),
      b = vehicleCross(n, a);
    if (bowl) {
      // A reflector lamp: a bright bowl round the bulb's shield cap.
      vehicleRing(g, o(lift + 0.001), n, r * 0.3, r, 14, 'headPlain', [2.3, 2.4, 2.5]);
      vehicleBlob(g, [[...o(lift + 0.001), r * 0.3, r * 0.3], [...o(lift + 0.006), r * 0.28, r * 0.28], [...o(lift + 0.012), r * 0.18, r * 0.18], [...o(lift + 0.014), 0.004, 0.004]], a, b, 10, 'headPlain', [2.9, 2.9, 2.9]);
      continue;
    }
    // A projector: a dark bezel cone in to a glass dome.
    vehicleBlob(g, [[...o(lift + 0.001), r * 1.55, r * 1.55], [...o(lift + 0.003), r * 1.3, r * 1.3], [...o(lift + 0.006), r * 1.04, r * 1.04], [...o(lift + 0.007), 0.004, 0.004]], a, b, 14, 'chrome', vehicleTint(0x4c535a));
    vehicleBlob(g, [[...o(lift + 0.004), r, r], [...o(lift + 0.004 + r * 0.25), r * 0.92, r * 0.92], [...o(lift + 0.004 + r * 0.4), r * 0.66, r * 0.66], [...o(lift + 0.004 + r * 0.47), r * 0.3, r * 0.3], [...o(lift + 0.004 + r * 0.49), 0.004, 0.004]], a, b, 14, 'headPlain');
  }
}
// A bumper that stands out as a part of its own: a moulding swept round the
// front (dir 1) or back (-1) from the middle, round the corner and along the
// side to x1, between heights y0 and y1, proud of the skin by o.proud, its
// top edge rounded and its foot tucked under, a dark shadow gap where it
// meets the body. o.cell / o.col: unpainted resin (trim lightened) or paint.
// Returns how far out its face stands (for the plate).
function vehicleBumper(g, body, dir, y0, y1, x1, o = {}) {
  const ym = (y0 + y1) / 2,
    proud = o.proud ?? 0.035,
    c = dir > 0 ? body.cf : body.cb,
    xc = (dir > 0 ? body.xF : body.xB) - dir * c,
    zc = body.W2 - c,
    rays = [];
  for (let i = 0; i <= 4; i++) rays.push(vehicleAlong(body, dir, ym, (zc * i) / 4.001));
  for (let i = 1; i <= 6; i++) rays.push(vehicleRound(body, dir, ym, i * 15));
  const run = dir * (xc - x1);
  for (let i = 1; run > 0.02 && i <= Math.ceil(run / 0.12); i++) rays.push(vehicleAcross(xc - (dir * run * i) / Math.ceil(run / 0.12), ym));
  const path = [];
  for (const r of rays) {
    const h = vehicleCast(body, r[0], r[1]);
    if (!h) continue;
    const l = Math.hypot(h[1][0], h[1][2]) || 1;
    path.push([h[0], [h[1][0] / l, 0, h[1][2] / l]]);
  }
  if (path.length < 2) return proud;
  // Section rows, top back to foot back: [out, y, shade].
  const H = y1 - y0,
    sec = [
      [-0.004, y1 - 0.002, 0.25],
      [proud * 0.55, y1, 1],
      [proud - 0.006, y1 - 0.002, 1],
      [proud, y1 - Math.min(0.014, H * 0.12), 1],
      [proud + 0.004, y0 + H * 0.55, 1],
      [proud, y0 + Math.min(0.03, H * 0.2), 1],
      [proud - 0.018, y0 + 0.002, 0.8],
      [0.004, y0 - 0.004, 0.4],
    ],
    tone = o.col || vehicleWhite;
  const grid = path.map(([p, n]) => sec.map(([out, y]) => [p[0] + n[0] * out, y, p[2] + n[2] * out]));
  // Normals: across the section from its own slope, along the path from the plan.
  const norms = path.map(([, n], i) =>
    sec.map(([, y], k) => {
      const a = sec[Math.max(0, k - 1)],
        b = sec[Math.min(sec.length - 1, k + 1)],
        dy = b[1] - a[1],
        dout = b[0] - a[0],
        l = Math.hypot(dy, dout) || 1;
      // Perpendicular to the section's tangent, pointing out.
      const so = -dy / l,
        sy = dout / l;
      return vehicleNorm([n[0] * so, sy, n[2] * so]);
    }),
  );
  const cell = o.cell || 'trim',
    paintUV = (p) => {
      const [u0, v0, u1, v1] = vehicleUV('paint');
      return [u0 + ((u1 - u0) * (p[0] - (body.xB))) / Math.max(1, body.xF - body.xB), v0 + ((v1 - v0) * Math.min(p[1], 1.98)) / 2];
    },
    [cu0, cv0] = vehicleUV(cell);
  for (const m of [1, -1])
    for (let i = 0; i < path.length - 1; i++)
      for (let k = 0; k < sec.length - 1; k++) {
        const M = (q) => [q[0], q[1], q[2] * m],
          P = [M(grid[i][k]), M(grid[i + 1][k]), M(grid[i + 1][k + 1]), M(grid[i][k + 1])],
          N = [M(norms[i][k]), M(norms[i + 1][k]), M(norms[i + 1][k + 1]), M(norms[i][k + 1])],
          U = cell === 'paint' ? P.map(paintUV) : [[cu0, cv0], [cu0, cv0], [cu0, cv0], [cu0, cv0]],
          sh = [sec[k][2], sec[k][2], sec[k + 1][2], sec[k + 1][2]],
          C = sh.map((s) => [tone[0] * s, tone[1] * s, tone[2] * s]),
          out = [N[0][0] + N[2][0], N[0][1] + N[2][1], N[0][2] + N[2][2]];
        vehicleQuadOut(g, P, N, U, C, out);
      }
  // The end on the side, closed by a cap.
  const e = grid[grid.length - 1],
    en = path[path.length - 1][1],
    back = [-dir * Math.abs(en[2]) * 0 - dir, 0, 0];
  for (const m of [1, -1]) {
    const P = e.map((q) => [q[0], q[1], q[2] * m]);
    for (let k = 1; k < sec.length - 2; k++) vehicleQuadOut(g, [P[0], P[k], P[k + 1], P[k + 1]], [back, back, back, back], [[cu0, cv0], [cu0, cv0], [cu0, cv0], [cu0, cv0]], [tone[0] * 0.7, tone[1] * 0.7, tone[2] * 0.7], back);
  }
  return proud;
}
// Grille slats: n bars across the grille between heights y0 and y1 (half
// width z), each a blade standing out of the dark opening by depth, its top
// catching the sky.
function vehicleSlats(g, body, dir, y0, y1, z, n, depth, cell, col) {
  const [u0, v0] = vehicleUV(cell);
  for (let s = 0; s < n; s++) {
    const y = y0 + ((y1 - y0) * (s + 0.5)) / n,
      t = Math.min(0.012, ((y1 - y0) / n) * 0.42),
      pts = [];
    for (let i = 0; i <= 6; i++) {
      const h = vehicleCast(body, ...vehicleAlong(body, dir, y, -z + (2 * z * i) / 6));
      if (h) pts.push(h);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, na] = pts[i],
        [b, nb] = pts[i + 1],
        o = (p, nn, l, dy) => [p[0] + nn[0] * l, p[1] + dy, p[2] + nn[2] * l],
        up = [0, 1, 0],
        fwd = [dir, 0, 0],
        dn = [0, -1, 0];
      // Top, front and underside of the blade.
      vehicleQuadOut(g, [o(a, na, 0, t), o(b, nb, 0, t), o(b, nb, depth, t), o(a, na, depth, t)], [up, up, up, up], [[u0, v0], [u0, v0], [u0, v0], [u0, v0]], col, up);
      vehicleQuadOut(g, [o(a, na, depth, t), o(b, nb, depth, t), o(b, nb, depth, -t), o(a, na, depth, -t)], [fwd, fwd, fwd, fwd], [[u0, v0], [u0, v0], [u0, v0], [u0, v0]], col, fwd);
      vehicleQuadOut(g, [o(a, na, 0, -t), o(b, nb, 0, -t), o(b, nb, depth, -t), o(a, na, depth, -t)], [dn, dn, dn, dn], [[u0, v0], [u0, v0], [u0, v0], [u0, v0]], [col[0] * 0.5, col[1] * 0.5, col[2] * 0.5], dn);
    }
  }
}
// Door mirror: a housing on a short stalk from the foot of the side glass,
// its glass facing back.
function vehicleDoorMirror(g, body, x, y, cell = 'paint') {
  const hit = vehicleCast(body, ...vehicleAcross(x, y));
  if (!hit) return;
  const z0 = hit[0][2] - 0.01;
  for (const k of [-1, 1]) {
    const S = (dx, dy, dz, a, b) => [x + dx, y + dy, k * (z0 + dz), a, b];
    vehicleBlob(g, [S(-0.02, 0, -0.01, 0.002, 0.002), S(-0.02, 0, 0, 0.045, 0.02), S(-0.03, 0.01, 0.05, 0.03, 0.018), S(-0.04, 0.035, 0.075, 0.06, 0.055), S(-0.045, 0.045, 0.13, 0.068, 0.062), S(-0.05, 0.045, 0.19, 0.058, 0.055), S(-0.055, 0.04, 0.215, 0.025, 0.03), S(-0.056, 0.04, 0.218, 0.002, 0.002)], vehicleX, vehicleY, body.fine ? 7 : 4, cell);
    const xm = x - 0.105,
      Z = (v) => k * (z0 + v);
    vehicleQuad(g, [xm, y + 0.0, Z(0.085)], [xm, y + 0.0, Z(0.2)], [xm, y + 0.088, Z(0.195)], [xm, y + 0.09, Z(0.09)], 'chrome', vehicleTint(0x8e98a1), [-1, 0, 0]);
  }
}
// A door handle: a dark recess with a bar over it.
function vehicleHandle(g, body, x, y, cell = 'paint') {
  vehicleDecal(g, body, 2, 1, (u, v) => vehicleAcross(x - 0.085 + 0.17 * u, y - 0.028 + 0.05 * v), 'trim', [0.09, 0.09, 0.095], 0.0015);
  const hit = vehicleCast(body, ...vehicleAcross(x, y));
  if (!hit) return;
  const z = hit[0][2];
  for (const k of [-1, 1]) vehicleBox(g, x - 0.075, y - 0.004, k > 0 ? z - 0.004 : -z - 0.014, x + 0.075, y + 0.02, k > 0 ? z + 0.014 : -z + 0.004, cell);
}
// Front and rear dressing of a car from its spec: lamps, grilles, plates in
// their recesses, bumpers with their shut lines, reflectors, the high stop
// lamp and the rear wiper. Records the lamp centres for the night glows.
function vehicleEnds(g, body, s) {
  const fine = body.fine,
    F = s.front || {},
    B = s.rear || {};
  const lamps = {};
  for (const [E, dir] of [
    [F, 1],
    [B, -1],
  ]) {
    let plateOut = 0;
    if (E.bar) {
      // A resin bumper standing proud of the body, the lamps' and plate's ground.
      const [y0, y1, hw] = E.bar,
        x = dir > 0 ? body.xF : body.xB,
        d = 0.035;
      if (!fine) vehicleBox(g, dir > 0 ? x - 0.06 : x - d, y0, -hw, dir > 0 ? x + d : x + 0.06, y1, hw, E.barCell || 'trim', vehicleWhite, true);
      else {
        // Near: a moulding wrapped round the corners to the wheel arch, in
        // unpainted grey resin, with a shadow gap above it.
        const arch = dir > 0 ? s.axles[0] + s.R + (s.gap ?? 0.05) + 0.03 : s.axles[s.axles.length - 1] - s.R - (s.gap ?? 0.05) - 0.03,
          xc = (dir > 0 ? body.xF - body.cf : body.xB + body.cb),
          x1 = dir > 0 ? Math.max(arch, xc - 0.25) : Math.min(arch, xc + 0.25);
        const out = vehicleBumper(g, body, dir, y0, y1, x1, { cell: E.barCell || 'trim', col: E.barCol || [1.55, 1.55, 1.6], proud: d });
        if (E.plate && E.plate[0] > y0 && E.plate[0] < y1) plateOut = out;
        // Under it the apron is dark: the underbody seen past its foot.
        if (y0 > s.clear + 0.02) vehicleFront(g, body, dir, s.clear + 0.005, y0 + 0.01, hw - 0.02, hw - 0.04, 'under', vehicleWhite, 0.003, 4, 1);
        if (E.barIntake) {
          const [iy0, iy1, iz] = E.barIntake;
          vehicleFace(g, x + dir * (d + 0.0055), dir, -iz - 0.012, iz + 0.012, iy0 - 0.012, iy1 + 0.012, 'trim', [0.6, 0.6, 0.62]);
          vehicleFace(g, x + dir * (d + 0.0062), dir, -iz, iz, iy0, iy1, 'honey');
        }
      }
    }
    if (fine && E.bumper && !E.bar) {
      vehicleWrapLine(g, body, dir, E.bumper, dir > 0 ? s.axles[0] + s.R + 0.12 : s.axles[s.axles.length - 1] - s.R - 0.12);
      // A car's bumper cover ends in a lip of unpainted resin along its foot.
      const arch = dir > 0 ? s.axles[0] + s.R + (s.gap ?? 0.05) + 0.03 : s.axles[s.axles.length - 1] - s.R - (s.gap ?? 0.05) - 0.03;
      vehicleBumper(g, body, dir, s.clear + 0.025, s.clear + 0.085, arch, { proud: 0.01, col: [1.3, 1.3, 1.35] });
    }
    if (fine && E.grille) {
      // The grille: a surround standing out of the face, the dark opening
      // inside it and slats across it with depth, so the eye sees past them.
      const [y0, y1] = E.grille.y,
        [zt, zb] = E.grille.z,
        chrome = E.grille.frame === 'chrome';
      if (E.grille.frame) {
        const hits = vehicleFront(g, body, dir, y0 - 0.018, y1 + 0.014, zt + 0.02, zb + 0.02, E.grille.frame, chrome ? vehicleTint(0x9aa0a6) : vehicleDark, 0.009);
        vehicleWalls(g, hits, 6, 2, 0.009, E.grille.frame, chrome ? vehicleTint(0x7d8288) : vehicleDark, false);
      }
      vehicleFront(g, body, dir, y0, y1, zt, zb, E.grille.cell || 'under', vehicleWhite, 0.0095);
      const n = E.grille.slats ?? Math.max(2, Math.round((y1 - y0) / 0.034));
      vehicleSlats(g, body, dir, y0, y1, Math.min(zt, zb) - 0.004, n, 0.024, chrome ? 'chrome' : 'trim', chrome ? vehicleTint(0x8d9399) : [1.25, 1.25, 1.3]);
    }
    if (fine && E.intake) {
      const [y0, y1] = E.intake.y,
        [zt, zb] = E.intake.z;
      vehicleFront(g, body, dir, y0 - 0.012, y1 + 0.012, zt + 0.014, zb + 0.014, 'trim', vehicleDark, 0.003);
      vehicleFront(g, body, dir, y0, y1, zt, zb, 'honey', vehicleWhite, 0.0045);
    }
    if (fine && E.fog) {
      const [y0, y1] = E.fog.y;
      vehicleLamp(g, body, dir, { y: [y0, y1, y0, y1], t: E.fog.t }, dir > 0 ? 'headPlain' : 'tailPlain');
    }
    if (E.lamp) {
      vehicleLamp(g, body, dir, E.lamp, dir > 0 ? 'head' : 'tail', true, E.lamp.led ?? !s.van);
      const [yb0, yt0, yb1, yt1] = E.lamp.y,
        hit = vehicleCast(body, ...vehicleRound(body, dir, (yb0 + yt0 + yb1 + yt1) / 4, (E.lamp.t[0] + E.lamp.t[1]) / 2));
      if (hit) lamps[dir > 0 ? 'head' : 'tail'] = [hit[0][0] + dir * 0.02, hit[0][1], hit[0][2]];
    }
    // Indicators: an amber lens of their own.
    if (E.amber) vehicleLamp(g, body, dir, E.amber, 'amber', false);
    if (E.plate) vehiclePlate(g, body, dir, E.plate[0], E.plate[1], !E.bar, plateOut);
    if (fine && E.reflector)
      for (const k of [-1, 1]) {
        const [y0, y1] = E.reflector.y,
          [z0, z1] = E.reflector.z;
        vehicleDecal(g, body, 2, 1, (u, v) => vehicleAlong(body, dir, y0 + (y1 - y0) * v, k * (z0 + (z1 - z0) * u)), 'tailPlain', vehicleWhite, 0.004, false);
      }
    // Glass in a slab back: the windows of the rear doors, split by the
    // doors' shut line.
    if (E.window) {
      const [y0, y1, zt, zb] = E.window;
      vehicleFront(g, body, dir, y0, y1, zt, zb, 'glass', s.privacyTint || vehicleWhite, 0.004, fine ? 4 : 1, 1);
      if (fine) vehicleFront(g, body, dir, y0 - 0.02, y1 + 0.02, 0.012, 0.012, 'trim', vehicleWhite, 0.005, 1, 1);
    }
    if (E.stop) {
      const [y0, y1, hw] = E.stop;
      vehicleFront(g, body, dir, y0, y1, hw, hw, 'stop', vehicleWhite, 0.006, fine ? 4 : 1, 1);
    }
    if (fine && E.lower) vehicleFront(g, body, dir, E.lower[0], E.lower[1], E.lower[2], E.lower[2] - 0.04, 'trim', vehicleDark, 0.003, 6, 1);
    if (fine && E.wiper) {
      const hit = vehicleCast(body, ...vehicleAlong(body, dir, E.wiper[0], 0));
      if (hit) {
        const [p] = hit,
          x = p[0] + dir * 0.012;
        vehicleBox(g, x - 0.012, p[1] - 0.01, -0.03, x + 0.012, p[1] + 0.03, 0.03, 'trim');
        vehicleQuad(g, [x, p[1] + 0.012, -0.03], [x, p[1] + 0.012, -E.wiper[1]], [x, p[1] + 0.03, -E.wiper[1]], [x, p[1] + 0.03, -0.03], 'trim', vehicleWhite, [dir, 0, 0]);
      }
    }
  }
  return lamps;
}
// Wipers lying at the foot of the screen, each from its pivot (z1) towards
// -z (vehicleWiperPivots); moving vehicles sweep them in the rain.
function vehicleWipers(g, body, s) {
  const x = s.xc - 0.07,
    y = body.line(s.top, x) + 0.014;
  for (const [z0, z1] of [
    [-0.62, -0.05],
    [0.02, 0.56],
  ]) {
    const first = g.p.length / 3;
    vehicleBox(g, x - 0.012, y, z0, x + 0.012, y + 0.014, z1, 'trim');
    (g.wipers || (g.wipers = [])).push([first, x, y + 0.007, z1, g.p.length / 3]);
  }
}
// Side dressing: door shut lines, handles, a repeater on the front wing,
// the fuel flap, the sliding door's rail and the mirrors.
function vehicleSides(g, body, s) {
  const belt = (x) => body.line(s.belt, x);
  for (const x of s.seams || []) {
    const y0 = body.sill(x) + 0.02,
      y1 = Math.min(body.line(s.top, x) - 0.06, belt(x) + (s.doorTop ?? 0.03));
    vehicleSideLine(g, body, [[x, y0], [x, y1]]);
  }
  for (const x of s.handles || []) vehicleHandle(g, body, x, belt(x) - 0.11, s.handleCell || 'paint');
  // The repeater just behind the front arch.
  const xr = s.axles[0] - s.R - (s.gap ?? 0.05) - 0.14,
    yr = 2 * s.R + 0.1;
  if (!s.noRepeater) vehicleDecal(g, body, 1, 1, (u, v) => vehicleAcross(xr + 0.07 * u, yr + 0.028 * v), 'amber', vehicleWhite, 0.003);
  if (s.fuel) {
    const [x, y] = s.fuel;
    vehicleSideLine(g, body, [[x - 0.08, y - 0.07], [x + 0.08, y - 0.07], [x + 0.08, y + 0.07], [x - 0.08, y + 0.07], [x - 0.08, y - 0.07]], 0.004, [0.3, 0.31, 0.32]);
  }
  if (s.rail) {
    // The sliding door's rail: a channel standing out of the rear quarter.
    const [x0, x1, y] = s.rail,
      n = Math.max(2, Math.ceil(Math.abs(x1 - x0) / 0.12)),
      pts = [];
    for (let i = 0; i <= n; i++) {
      const h = vehicleCast(body, ...vehicleAcross(x0 + ((x1 - x0) * i) / n, y));
      if (h) pts.push(h);
    }
    const [u0, v0] = vehicleUV('trim'),
      U = [[u0, v0], [u0, v0], [u0, v0], [u0, v0]],
      up = [0, 1, 0],
      dn = [0, -1, 0];
    for (const m of [1, -1])
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, na] = pts[i],
          [b, nb] = pts[i + 1],
          o = (p, nn, l, dy) => [p[0] + nn[0] * l, p[1] + dy, (p[2] + nn[2] * l) * m],
          out = [na[0], 0, na[2] * m],
          dark = [0.1, 0.105, 0.11];
        vehicleQuadOut(g, [o(a, na, 0, 0.012), o(b, nb, 0, 0.012), o(b, nb, 0.014, 0.012), o(a, na, 0.014, 0.012)], [up, up, up, up], U, [0.45, 0.46, 0.48], up);
        vehicleQuadOut(g, [o(a, na, 0.014, 0.012), o(b, nb, 0.014, 0.012), o(b, nb, 0.014, -0.012), o(a, na, 0.014, -0.012)], [out, out, out, out], U, dark, out);
        vehicleQuadOut(g, [o(a, na, 0, -0.012), o(b, nb, 0, -0.012), o(b, nb, 0.014, -0.012), o(a, na, 0.014, -0.012)], [dn, dn, dn, dn], U, dark, dn);
      }
  }
  if (s.mirror) vehicleDoorMirror(g, body, s.mirror[0], s.mirror[1], s.mirrorCell || 'paint');
}

// The whole car-type vehicle from a spec: body, wheels and details.
function vehicleCarModel(s, fine) {
  // A far version may keep its own outline (s.far), so that reshaping the
  // near one adds no triangles out there.
  if (!fine && s.far) s = { ...s, ...s.far };
  const g = vehicleGeo(),
    body = vehicleLoft(g, s, fine);
  for (const a of s.axles)
    for (const side of [-1, 1]) {
      const W = s.duals && a === s.axles[1] ? s.W2 || s.W : s.W;
      vehicleWheel(g, a, side * (W / 2 - 0.045 - s.tw / 2), s.R, s.tw, side, s.rim, fine);
      if (s.duals && a === s.axles[1]) vehicleWheel(g, a, side * (W / 2 - 0.05 - s.tw * 1.5), s.R, s.tw, side, s.rim, fine);
    }
  g.lamps = vehicleEnds(g, body, s);
  if (fine) {
    vehicleWipers(g, body, s);
    vehicleSides(g, body, s);
    vehicleUnder(g, body, s);
  }
  if (s.extra) s.extra(g, body, fine);
  return g;
}
// Under the body, near versions: rubber mud flaps behind the wheels of work
// vehicles, and the tail pipe under the rear bumper on the left, its end
// dark inside.
function vehicleUnder(g, body, s) {
  const Ra = s.R + (s.gap ?? 0.05);
  if (s.van || s.flaps)
    for (const a of s.axles) {
      const x = a - Ra - 0.015,
        z1 = body.halfW(x) - 0.03,
        z0 = z1 - s.tw - 0.03;
      if (x < body.xB + 0.05) continue;
      for (const k of [-1, 1]) vehicleBox(g, x - 0.008, s.clear * 0.45 + 0.04, k > 0 ? z0 : -z1, x, s.R * 1.25, k > 0 ? z1 : -z0, 'trim');
    }
  if (s.pipe === false) return;
  const x0 = body.xB + 0.5,
    x1 = body.xB + 0.03,
    y = s.clear - 0.035,
    z = -(body.W2 * 0.55);
  vehicleTube(g, [x0, y + 0.01, z], [x1, y, z], 0.026, 8, 'chrome', vehicleTint(0x6f7378));
  vehicleTube(g, [x1 + 0.02, y, z], [x1 + 0.004, y, z], 0.02, 8, 'under', vehicleWhite, true);
}

// Plates are blank: white for private cars, yellow for kei, green for
// commercial vans and taxis, black for kei commercial.
const vehiclePlates = { white: 'plateW', kei: 'plateY', green: 'plateG', black: 'plateB' };
// Lamps: y [bottom, top at the inner end, bottom, top at the outer end],
// t [inner, outer] degrees round the corner from straight ahead.
function vehicleSpecs() {
  const P = vehiclePlates;
  return {
    // A tall kei wagon: a short bonnet, a steep screen, near-flat sides and
    // a tailgate standing upright.
    keiBox: {
      L: 3.395, W: 1.475, H: 1.78, R: 0.28, tw: 0.155, axles: [1.13, -1.29], clear: 0.15, cornerF: 0.3, cornerB: 0.14,
      top: [[1.6975, 0.42], [1.692, 0.53], [1.675, 0.63], [1.64, 0.72], [1.58, 0.79], [1.45, 0.85], [1.25, 0.92], [0.55, 1.71], [0.25, 1.765], [-1.45, 1.78], [-1.6, 1.75], [-1.665, 1.66], [-1.685, 1.5], [-1.695, 1.06], [-1.6975, 0.9]],
      belt: [[1.25, 0.95], [-1.69, 1.02]], xc: 1.25, xf: 0.55, xr: -1.6, xt: -1.69, roofW: 0.86, crown: 0.04, tumble: 0.03, bow: 0.015,
      glass: [[1.25, -1.6]], pillars: [[0.02, 0.1], [-0.95, -0.87]], pillar: 'trim', frame: 'trim', rearGlass: true,
      rim: 'steel', mirror: [1.08, 1.01], seams: [0.86, 0.06, -0.91], handles: [0.14, -0.8], fuel: [-1.22, 0.82],
      front: { lamp: { y: [0.6, 0.66, 0.6, 0.76], t: [-16, 66], sag: 0.012 }, grille: { y: [0.6, 0.665], z: [0.22, 0.21], frame: 'trim' }, intake: { y: [0.22, 0.34], z: [0.36, 0.4] }, plate: [0.43, P.kei], bumper: 0.54 },
      rear: { lamp: { y: [0.8, 1.04, 0.8, 1.04], t: [4, 70] }, amber: { y: [0.8, 0.86, 0.8, 0.86], t: [6, 68] }, plate: [0.64, P.kei], bumper: 0.52, stop: [1.64, 1.67, 0.16], wiper: [1.3, 0.34], reflector: { y: [0.33, 0.37], z: [0.5, 0.62] }, lower: [0.2, 0.27, 0.62] },
      privacy: -0.5, privacyTint: [0.2, 0.21, 0.23], rail: [-0.9, -1.55, 1.0],
    },
    // A one-box kei van, cab over the front wheels.
    keiVan: {
      L: 3.395, W: 1.475, H: 1.88, R: 0.27, tw: 0.145, axles: [1.03, -1.32], clear: 0.16, cornerF: 0.2, cornerB: 0.1,
      top: [[1.6975, 0.5], [1.69, 0.66], [1.67, 0.8], [1.625, 0.9], [1.52, 0.98], [1.3, 1.07], [0.96, 1.82], [0.76, 1.87], [-1.6, 1.88], [-1.67, 1.84], [-1.69, 1.76], [-1.6975, 1.06], [-1.6975, 0.9]],
      belt: [[1.3, 1.07], [-1.69, 1.06]], xc: 1.3, xf: 0.96, xr: -1.67, xt: -1.6975, roofW: 0.88, crown: 0.03, tumble: 0.025, tuck: 0.05,
      glass: [[1.3, 0.42], [0.32, -0.62], [-0.72, -1.58]], pillar: 'trim', frame: 'trim', rearGlass: true,
      rim: 'van', mirror: [1.2, 1.12], seams: [1.26, 0.4, -0.66], handles: [0.5, -0.55], handleCell: 'trim', noRepeater: true,
      front: { lamp: { y: [0.62, 0.73, 0.62, 0.77], t: [-14, 58], proj: [[0.3, 0.5, 1.3, 1]] }, grille: { y: [0.64, 0.74], z: [0.28, 0.28], frame: 'trim' }, bar: [0.2, 0.46, 0.7], barIntake: [0.26, 0.36, 0.36], plate: [0.33, P.kei] },
      rear: { lamp: { y: [0.62, 0.98, 0.62, 0.98], t: [0, 50] }, amber: { y: [0.62, 0.7, 0.62, 0.7], t: [2, 48] }, bar: [0.18, 0.4, 0.71], plate: [0.6, P.kei], stop: [1.78, 1.81, 0.16], wiper: [1.3, 0.34] },
      privacy: 0.2, privacyTint: [0.22, 0.23, 0.25], rail: [-0.66, -1.5, 1.02], van: true, header: 0.07, mirrorCell: 'trim',
    },
    // A compact hatchback.
    hatch: {
      L: 3.94, W: 1.695, H: 1.5, R: 0.3, tw: 0.175, axles: [1.24, -1.24], clear: 0.15, cornerF: 0.38, cornerB: 0.28,
      top: [[1.97, 0.48], [1.966, 0.58], [1.95, 0.66], [1.91, 0.72], [1.84, 0.765], [1.7, 0.795], [1.4, 0.85], [0.95, 0.93], [0.15, 1.45], [-0.4, 1.5], [-1.5, 1.46], [-1.62, 1.4], [-1.83, 1.04], [-1.9, 1.0], [-1.95, 0.92], [-1.97, 0.78]],
      belt: [[0.95, 0.93], [-1.83, 1.04]], xc: 0.95, xf: 0.15, xr: -1.55, xt: -1.83, roofW: 0.76, crown: 0.05,
      glass: [[0.95, -1.42]], pillars: [[-0.18, -0.1], [-1.08, -1.0]], pillar: 'trim', frame: 'trim', rearGlass: true,
      rim: 'alloy', mirror: [0.8, 0.99], seams: [0.9, -0.14, -1.1], handles: [-0.02, -0.98], fuel: [-1.4, 0.86],
      front: { lamp: { y: [0.6, 0.67, 0.62, 0.76], t: [-26, 70], sag: 0.01 }, grille: { y: [0.585, 0.64], z: [0.3, 0.27], frame: 'chrome' }, intake: { y: [0.2, 0.37], z: [0.42, 0.48] }, plate: [0.45, P.white], fog: { y: [0.265, 0.315], t: [30, 50] }, bumper: 0.52 },
      rear: { lamp: { y: [0.84, 0.99, 0.86, 1.02], t: [-12, 52] }, amber: { y: [0.84, 0.88, 0.86, 0.9], t: [-10, 50] }, plate: [0.62, P.white], bumper: 0.55, stop: [1.42, 1.445, 0.14], wiper: [1.15, 0.36], reflector: { y: [0.31, 0.35], z: [0.55, 0.68] }, lower: [0.2, 0.27, 0.6] },
    },
    // A three-box saloon.
    sedan: {
      L: 4.6, W: 1.75, H: 1.45, R: 0.315, tw: 0.2, axles: [1.38, -1.32], clear: 0.16, cornerF: 0.38, cornerB: 0.32,
      top: [[2.3, 0.5], [2.296, 0.6], [2.28, 0.675], [2.24, 0.725], [2.17, 0.765], [2.05, 0.79], [1.7, 0.83], [1.25, 0.88], [0.8, 0.93], [0.02, 1.41], [-0.45, 1.45], [-1.05, 1.41], [-1.2, 1.34], [-1.62, 1.0], [-2.05, 0.98], [-2.2, 0.95], [-2.27, 0.89], [-2.3, 0.78]],
      belt: [[0.8, 0.93], [-1.62, 1.0]], xc: 0.8, xf: 0.02, xr: -1.08, xt: -1.62, roofW: 0.72, crown: 0.05,
      glass: [[0.8, -1.0]], pillars: [[-0.32, -0.24]], pillar: 'trim', frame: 'paint', rearGlass: true,
      rim: 'alloy', mirror: [0.64, 0.99], seams: [0.98, -0.28, -1.05], handles: [-0.16, -0.95], handleCell: 'chrome', fuel: [-1.6, 0.85],
      front: { lamp: { y: [0.6, 0.665, 0.62, 0.73], t: [-28, 68], sag: 0.012 }, grille: { y: [0.48, 0.65], z: [0.36, 0.3], frame: 'chrome' }, intake: { y: [0.2, 0.33], z: [0.44, 0.5] }, plate: [0.41, P.white], fog: { y: [0.255, 0.305], t: [30, 50] }, bumper: 0.47 },
      rear: { lamp: { y: [0.72, 0.9, 0.74, 0.9], t: [-32, 55] }, amber: { y: [0.72, 0.76, 0.74, 0.78], t: [-30, 52] }, plate: [0.62, P.white], bumper: 0.52, stop: [0.955, 0.972, 0.18], reflector: { y: [0.32, 0.36], z: [0.6, 0.74] }, lower: [0.2, 0.28, 0.66] },
    },
    // A tall taxi: an upright cabin with a short bonnet and big doors, fender
    // mirrors and a roof lamp.
    taxi: {
      L: 4.4, W: 1.695, H: 1.75, R: 0.3, tw: 0.185, axles: [1.36, -1.39], clear: 0.16, cornerF: 0.36, cornerB: 0.2,
      top: [[2.2, 0.48], [2.194, 0.59], [2.175, 0.69], [2.13, 0.78], [2.05, 0.85], [1.75, 0.93], [1.42, 1.0], [0.72, 1.68], [0.4, 1.73], [-1.85, 1.74], [-2.03, 1.7], [-2.12, 1.6], [-2.18, 1.12], [-2.2, 0.95]],
      belt: [[1.42, 1.0], [0.6, 1.02], [-2.17, 1.06]], xc: 1.42, xf: 0.72, xr: -2.05, xt: -2.17, roofW: 0.84, crown: 0.05,
      glass: [[1.42, -1.98]], pillars: [[0.38, 0.46], [-0.86, -0.78]], pillar: 'trim', frame: 'trim', rearGlass: true,
      rim: 'steel', seams: [1.06, 0.42, -0.82], handles: [0.3, -0.7], handleCell: 'chrome', fuel: [-1.75, 0.9],
      front: { lamp: { y: [0.66, 0.735, 0.68, 0.8], t: [-22, 60] }, grille: { y: [0.48, 0.7], z: [0.36, 0.32], frame: 'chrome' }, intake: { y: [0.2, 0.32], z: [0.46, 0.5] }, plate: [0.41, P.green], bumper: 0.5 },
      rear: { lamp: { y: [0.86, 1.3, 0.86, 1.3], t: [2, 52] }, amber: { y: [0.86, 0.94, 0.86, 0.94], t: [4, 50] }, plate: [0.64, P.green], bumper: 0.55, stop: [1.64, 1.67, 0.18], wiper: [1.3, 0.36], reflector: { y: [0.33, 0.37], z: [0.55, 0.68] }, lower: [0.2, 0.27, 0.62] },
      taxi: true, privacy: -0.8, privacyTint: [0.26, 0.27, 0.29],
    },
    // A people carrier with sliding rear doors and roof rails.
    minivan: {
      L: 4.69, W: 1.695, H: 1.85, R: 0.315, tw: 0.195, axles: [1.42, -1.44], clear: 0.16, cornerF: 0.4, cornerB: 0.22,
      top: [[2.345, 0.47], [2.338, 0.59], [2.315, 0.69], [2.26, 0.79], [2.14, 0.89], [1.9, 0.98], [1.62, 1.06], [0.78, 1.79], [0.3, 1.84], [-2.2, 1.83], [-2.29, 1.74], [-2.33, 1.5], [-2.34, 1.08], [-2.345, 0.92]],
      belt: [[1.62, 1.06], [-2.335, 1.1]], xc: 1.62, xf: 0.78, xr: -2.24, xt: -2.335, roofW: 0.86, crown: 0.05,
      glass: [[1.62, -2.1]], pillars: [[0.26, 0.34], [-0.98, -0.9]], pillar: 'trim', frame: 'trim', rearGlass: true,
      rim: 'alloy', mirror: [1.42, 1.12], seams: [1.12, 0.3, -0.94], handles: [0.38, -0.86], handleCell: 'chrome', fuel: [-1.95, 0.92],
      front: { lamp: { y: [0.66, 0.74, 0.7, 0.82], t: [-24, 64], sag: 0.01 }, grille: { y: [0.56, 0.74], z: [0.34, 0.3], frame: 'chrome' }, intake: { y: [0.2, 0.37], z: [0.46, 0.52] }, plate: [0.46, P.white], fog: { y: [0.275, 0.325], t: [30, 50] }, bumper: 0.54 },
      rear: { lamp: { y: [0.86, 1.22, 0.86, 1.22], t: [-4, 50] }, amber: { y: [0.86, 0.93, 0.86, 0.93], t: [-2, 48] }, plate: [0.64, P.white], bumper: 0.56, stop: [1.79, 1.82, 0.2], wiper: [1.3, 0.36], reflector: { y: [0.33, 0.37], z: [0.55, 0.68] }, lower: [0.2, 0.28, 0.64] },
      privacy: 0.3, privacyTint: [0.17, 0.18, 0.2], rail: [-0.95, -2.0, 1.03], roofRails: true,
    },
    // A one-box delivery van, panel sides, steel wheels.
    van: {
      L: 4.695, W: 1.695, H: 1.98, R: 0.32, tw: 0.195, axles: [1.62, -1.0], clear: 0.18, cornerF: 0.22, cornerB: 0.1,
      top: [[2.3475, 0.56], [2.34, 0.73], [2.31, 0.88], [2.24, 0.99], [1.92, 1.13], [1.42, 1.92], [1.1, 1.97], [-2.3, 1.98], [-2.335, 1.92], [-2.3475, 1.84], [-2.3475, 1.0]],
      belt: [[1.92, 1.13], [-2.34, 1.1]], xc: 1.92, xf: 1.42, xr: -2.33, xt: -2.346, roofW: 0.9, crown: 0.03, tumble: 0.025, tuck: 0.05,
      glass: [[1.92, 1.0]], pillar: 'trim', frame: 'trim', rearGlass: true,
      rim: 'van', mirror: [1.84, 1.18], seams: [1.9, 1.04, 0.92, -0.36], handles: [1.1, 0.8], handleCell: 'trim', noRepeater: true,
      front: { lamp: { y: [0.66, 0.8, 0.66, 0.82], t: [-10, 52], proj: [[0.3, 0.5, 1.3, 1]] }, grille: { y: [0.66, 0.8], z: [0.42, 0.42], frame: 'trim' }, bar: [0.22, 0.54, 0.8], barIntake: [0.28, 0.4, 0.42], plate: [0.4, P.green] },
      rear: { lamp: { y: [0.62, 0.98, 0.62, 0.98], t: [0, 44] }, amber: { y: [0.62, 0.7, 0.62, 0.7], t: [2, 42] }, bar: [0.2, 0.42, 0.8], plate: [0.66, P.green], stop: [1.9, 1.93, 0.18], wiper: [1.42, 0.42], window: [1.24, 1.8, 0.68, 0.7] },
      rail: [0.9, -0.4, 1.1], van: true, header: 0.09, mirrorCell: 'trim',
      far: {
        top: [[2.3475, 0.56], [2.342, 0.71], [2.325, 0.85], [2.28, 0.98], [2.18, 1.08], [1.64, 1.92], [1.3, 1.97], [-2.3, 1.98], [-2.335, 1.92], [-2.3475, 1.84], [-2.3475, 1.0]],
        belt: [[2.18, 1.1], [-2.34, 1.1]], xc: 2.18, xf: 1.64, glass: [[2.18, 1.0]],
      },
    },
  };
}
// The roof lamp of a taxi, its fender mirrors, and roof rails.
function vehicleExtras(s) {
  return (g, body, fine) => {
    if (s.taxi) {
      // The roof lamp: a cream lens across the roof on a dark base.
      const y = body.line(s.top, -0.43);
      vehicleBox(g, -0.5, y - 0.01, -0.15, -0.36, y + 0.025, 0.15, 'trim');
      vehicleBlob(g, [[-0.43, y + 0.1, -0.21, 0.002, 0.002], [-0.43, y + 0.1, -0.205, 0.045, 0.07], [-0.43, y + 0.1, -0.15, 0.05, 0.078], [-0.43, y + 0.1, 0.15, 0.05, 0.078], [-0.43, y + 0.1, 0.205, 0.045, 0.07], [-0.43, y + 0.1, 0.21, 0.002, 0.002]], vehicleX, vehicleY, fine ? 8 : 4, 'roofLamp');
      if (fine)
        for (const k of [-1, 1]) {
          const x = 1.82,
            z = k * (body.halfW(x) - 0.1),
            yb = body.line(s.top, x);
          vehicleTube(g, [x, yb, z], [x + 0.03, yb + 0.16, z + k * 0.03], 0.012, 5, 'trim');
          vehicleBlob(g, [[x + 0.02, yb + 0.17, z + k * 0.07, 0.002, 0.002], [x + 0.02, yb + 0.17, z + k * 0.065, 0.035, 0.045], [x + 0.025, yb + 0.17, z - k * 0.03, 0.04, 0.05], [x + 0.03, yb + 0.17, z - k * 0.07, 0.002, 0.002]], vehicleX, vehicleY, 6, 'trim');
        }
    }
    if (s.taxi && fine) {
      // Smoked rain visors over the door windows, standing off the frame.
      for (const [xa, xb] of [[1.34, 0.5], [0.34, -0.74]]) {
        const visor = vehicleDecal(g, body, 10, 1, (u, v) => {
          const x = xa + (xb - xa) * u;
          return vehicleAcross(x, body.line(s.top, x) - 0.105 + 0.05 * v);
        }, 'chrome', vehicleTint(0x2a2d31), 0.016);
        vehicleWalls(g, visor, 10, 1, 0.016, 'chrome', vehicleTint(0x1d1f22));
      }
    }
    if (s.roofRails && fine) {
      const y = s.H - 0.01;
      for (const k of [-1, 1]) {
        const z = k * 0.56;
        vehicleBox(g, -2.05, y + 0.045, z - 0.018, 0.55, y + 0.07, z + 0.018, fine ? 'chrome' : 'trim', vehicleTint(0x7d8288));
        if (fine) for (const x of [-2.0, -0.75, 0.5]) vehicleBox(g, x - 0.05, y, z - 0.02, x + 0.05, y + 0.05, z + 0.02, 'trim');
      }
    }
  };
}
// A kei truck: cab over the front wheels and a flat bed with drop sides.
function vehicleKeiTruck(fine) {
  const P = vehiclePlates;
  const s = {
    L: 1.32, ox: 1.0375, W: 1.475, H: 1.78, R: 0.27, tw: 0.145, axles: [1.3, -0.6], clear: 0.2, cornerF: 0.18, cornerB: 0.04,
    top: [[1.6975, 0.5], [1.692, 0.68], [1.675, 0.84], [1.64, 0.96], [1.6, 1.02], [1.25, 1.74], [0.95, 1.78], [0.46, 1.77], [0.41, 1.7], [0.3775, 1.16]],
    belt: [[1.6, 1.06], [0.38, 1.1]], xc: 1.6, xf: 1.25, xr: 0.43, xt: 0.38, roofW: 0.88, crown: 0.03, tumble: 0.025, tuck: 0.05, filletB: 0.02,
    glass: [[1.6, 0.62]], pillar: 'trim', frame: 'trim', rearGlass: true, rim: 'van', mirror: [1.48, 1.14], mirrorCell: 'trim', header: 0.06,
    seams: [0.6], handles: [0.7], handleCell: 'trim', noRepeater: true,
    front: { lamp: { y: [0.66, 0.82, 0.66, 0.84], t: [-12, 46], proj: [[0.3, 0.5, 1.3, 1]] }, grille: { y: [0.7, 0.84], z: [0.3, 0.3], frame: 'trim' }, bar: [0.24, 0.5, 0.71], barIntake: [0.3, 0.4, 0.3], plate: [0.37, P.black] },
    rear: {},
  };
  const g = vehicleGeo(),
    body = vehicleLoft(g, s, fine);
  for (const a of s.axles) for (const side of [-1, 1]) vehicleWheel(g, a, side * (s.W / 2 - 0.06 - s.tw / 2), s.R, s.tw, side, s.rim, fine);
  const bx0 = -1.6975,
    bx1 = 0.34,
    bz = 0.705,
    fy = 0.66;
  // Bed floor, drop sides and tailgate in the body colour, ribbed.
  vehicleBox(g, bx0, fy - 0.07, -bz, bx1, fy, bz, 'bed', vehicleWhite, true);
  for (const k of [-1, 1]) vehicleBox(g, bx0, fy, k > 0 ? bz - 0.035 : -bz, bx1, fy + 0.3, k > 0 ? bz : -bz + 0.035, 'bed');
  vehicleBox(g, bx0, fy, -bz, bx0 + 0.035, fy + 0.3, bz, 'bed');
  // Headboard and the guard frame behind the cab.
  vehicleBox(g, bx1 - 0.04, fy, -bz, bx1, fy + 0.36, bz, 'paint');
  for (const k of [-1, 1]) vehicleBox(g, bx1 - 0.05, fy, k * 0.67 - 0.025, bx1, 1.86, k * 0.67 + 0.025, 'trim');
  vehicleBox(g, bx1 - 0.05, 1.81, -0.69, bx1, 1.86, 0.69, 'trim');
  vehicleQuad(g, [bx1 - 0.025, fy + 0.36, -0.645], [bx1 - 0.025, fy + 0.36, 0.645], [bx1 - 0.025, 1.81, 0.645], [bx1 - 0.025, 1.81, -0.645], 'mesh', vehicleWhite, [-1, 0, 0]);
  // Chassis, rear lamps, plate and bumper under the bed.
  vehicleBox(g, -1.45, 0.36, -0.45, 0.4, 0.59, 0.45, 'under');
  g.lamps = vehicleEnds(g, body, s);
  g.lamps.tail = [-1.73, 0.47, 0.56];
  if (fine) {
    vehicleWipers(g, body, s);
    vehicleSides(g, body, s);
    for (let x = bx0 + 0.25; x < bx1; x += 0.5) for (const k of [-1, 1]) vehicleBox(g, x - 0.02, fy + 0.04, k * bz - 0.006, x + 0.02, fy + 0.26, k * bz + 0.006, 'chrome', vehicleTint(0x8a8f94));
    // Gate posts at the bed's back corners, latches on them, and rope hooks
    // under the drop sides.
    for (const k of [-1, 1]) {
      vehicleBox(g, bx0 - 0.004, fy - 0.07, k * bz - 0.04, bx0 + 0.05, fy + 0.31, k * bz + 0.004 * k, 'paint');
      vehicleBox(g, bx0 - 0.012, fy + 0.2, k * bz - 0.03, bx0 + 0.002, fy + 0.25, k * bz - 0.01, 'chrome', vehicleTint(0x9aa0a6));
      for (let x = bx0 + 0.45; x < bx1 - 0.2; x += 0.55) vehicleBox(g, x - 0.025, fy - 0.12, k * bz - 0.012, x + 0.025, fy - 0.07, k * bz + 0.012, 'trim', [1.4, 1.4, 1.45]);
    }
    for (const k of [-1, 1]) {
      // Rear lamp units: stop and tail, an amber indicator outboard.
      vehicleBox(g, bx0 - 0.02, 0.4, k * 0.56 - 0.09, bx0 + 0.06, 0.53, k * 0.56 + 0.09, 'trim');
      vehicleFace(g, bx0 - 0.024, -1, k * 0.47, k * 0.57, 0.42, 0.51, 'tail');
      vehicleFace(g, bx0 - 0.024, -1, k * 0.57, k * 0.645, 0.42, 0.51, 'amber');
      vehicleTube(g, [-0.6, 0.55, k * 0.6], [-0.6, 0.55, k * 0.75], 0.03, 5, 'under');
    }
    vehicleQuad(g, [bx0 - 0.01, 0.36, -0.165], [bx0 - 0.01, 0.36, 0.165], [bx0 - 0.01, 0.52, 0.165], [bx0 - 0.01, 0.52, -0.165], P.black, vehicleWhite, [-1, 0, 0], [[0, 1], [1, 1], [1, 0], [0, 0]]);
    vehicleBox(g, bx0 - 0.03, 0.3, -0.6, bx0 + 0.05, 0.38, 0.6, 'trim');
  } else {
    vehicleFace(g, bx0 - 0.01, -1, -0.62, 0.62, 0.4, 0.53, 'tailPlain');
    for (const k of [-1, 1]) vehicleFace(g, bx0 - 0.012, -1, k * 0.57, k * 0.645, 0.42, 0.51, 'amber');
  }
  return g;
}
// A two-tonne box truck: narrow cab-over cab, aluminium box, twin rear tyres.
function vehicleBoxTruck(fine) {
  const P = vehiclePlates;
  const s = {
    L: 1.62, ox: 2.19, W: 1.7, H: 2.26, R: 0.36, tw: 0.195, axles: [2.3, -1.15], clear: 0.42, cornerF: 0.16, cornerB: 0.04,
    top: [[3.0, 0.86], [2.996, 1.0], [2.986, 1.12], [2.97, 1.2], [2.82, 2.06], [2.66, 2.22], [1.5, 2.26], [1.44, 2.2], [1.38, 1.4]],
    belt: [[2.97, 1.24], [1.39, 1.26]], xc: 2.97, xf: 2.8, xr: 1.45, xt: 1.39, roofW: 0.9, crown: 0.03, tumble: 0.02, tuck: 0.04, filletB: 0.02,
    glass: [[2.97, 1.86]], pillar: 'trim', frame: 'trim', rearGlass: false, rim: 'van', header: 0.1,
    seams: [1.86], handles: [1.95], handleCell: 'trim', noRepeater: true,
    front: { lamp: { y: [0.66, 0.8, 0.66, 0.8], t: [-14, 40], proj: [[0.3, 0.5, 1.3, 1]] }, grille: { y: [0.9, 1.1], z: [0.6, 0.6], frame: 'trim' }, bar: [0.3, 0.6, 0.86], barIntake: [0.36, 0.5, 0.5], plate: [0.45, P.green] },
    rear: {},
  };
  const g = vehicleGeo(),
    body = vehicleLoft(g, s, fine);
  const bz = 0.95;
  vehicleWheel(g, 2.3, 0.85 - 0.05 - s.tw / 2, s.R, s.tw, 1, 'van', fine);
  vehicleWheel(g, 2.3, -(0.85 - 0.05 - s.tw / 2), s.R, s.tw, -1, 'van', fine);
  for (const k of [-1, 1]) {
    vehicleWheel(g, -1.15, k * (bz - 0.06 - s.tw / 2), s.R, s.tw, k, 'van', fine);
    vehicleWheel(g, -1.15, k * (bz - 0.08 - s.tw * 1.5), s.R, s.tw, k, 'van', fine);
  }
  // Box, its sub-frame and the chassis.
  const x0 = -3.0,
    x1 = 1.28,
    y0 = 0.98,
    y1 = 3.05;
  const [u0, v0, u1, v1] = vehicleUV('box');
  for (const k of [-1, 1])
    vehicleQuadN(
      g,
      k > 0 ? [[x1, y0, bz], [x1, y1, bz], [x0, y1, bz], [x0, y0, bz]] : [[x0, y0, -bz], [x0, y1, -bz], [x1, y1, -bz], [x1, y0, -bz]],
      [[0, 0, k], [0, 0, k], [0, 0, k], [0, 0, k]],
      k > 0 ? [[u0, v0], [u0, v1], [u1, v1], [u1, v0]] : [[u1, v0], [u1, v1], [u0, v1], [u0, v0]],
      vehicleWhite,
    );
  vehicleBox(g, x0, y1 - 0.001, -bz, x1, y1, bz, 'trim', vehicleTint(0xb8bcc0));
  vehicleFace(g, x1, 1, -bz, bz, y0, y1, 'box');
  vehicleFace(g, x0, -1, -bz, bz, y0, y1, 'box', vehicleTint(0xe8eaec));
  vehicleBox(g, x0, 0.84, -bz, x1, y0, bz, 'trim', vehicleWhite, true);
  vehicleBox(g, -2.6, 0.55, -0.42, 2.0, 0.84, 0.42, 'under');
  g.lamps = vehicleEnds(g, body, s);
  g.lamps.tail = [-3.09, 0.55, 0.72];
  if (fine) {
    for (const [x, z] of [
      [x0, -bz],
      [x0, bz],
      [x1, -bz],
      [x1, bz],
    ])
      vehicleBox(g, x - 0.035, y0, z - 0.035, x + 0.035, y1 + 0.01, z + 0.035, 'chrome', vehicleTint(0x9da2a7));
    for (const k of [-1, 1]) vehicleBox(g, x0, y1 - 0.06, k * bz - 0.02, x1, y1 + 0.01, k * bz + 0.02, 'chrome', vehicleTint(0x9da2a7));
    for (const z of [-0.5, 0.5]) vehicleTube(g, [x0 - 0.02, y0 + 0.12, z], [x0 - 0.02, y1 - 0.12, z], 0.016, 5, 'chrome');
    vehicleBox(g, x0 - 0.012, y0 + 0.05, -0.004, x0 + 0.002, y1 - 0.05, 0.004, 'trim');
    for (const k of [-1, 1]) {
      for (const y of [0.48, 0.66]) vehicleBox(g, -0.75, y, k * 0.92 - 0.015, 1.8, y + 0.05, k * 0.92 + 0.015, 'trim');
      // Rear combination lamps under the box: tail and stop, an amber
      // indicator outboard, a reflector below.
      vehicleBox(g, x0 - 0.08, 0.48, k * 0.6 - 0.02, x0 - 0.02, 0.62, k * 0.9 + 0.02, 'trim');
      vehicleFace(g, x0 - 0.081, -1, k * 0.6, k * 0.74, 0.5, 0.6, 'tail');
      vehicleFace(g, x0 - 0.081, -1, k * 0.75, k * 0.89, 0.5, 0.6, 'amber');
      vehicleFace(g, x0 - 0.081, -1, k * 0.62, k * 0.72, 0.45, 0.48, 'tailPlain');
      vehicleQuad(g, [-1.6, 0.12, k * 0.92], [-1.6, 0.62, k * 0.92], [-1.6, 0.62, k * 0.6], [-1.6, 0.12, k * 0.6], 'trim', vehicleWhite, [-1, 0, 0]);
    }
    vehicleBox(g, x0 - 0.07, 0.36, -0.92, x0 + 0.05, 0.46, 0.92, 'trim');
    // The tail lift folded under the back of the box: a ribbed aluminium
    // deck on two arms, its rams behind.
    vehicleBox(g, x0 + 0.06, 0.5, -0.86, x0 + 1.0, 0.58, 0.86, 'box', vehicleTint(0xc2c6ca), true);
    for (const k of [-1, 1]) {
      vehicleBox(g, x0 + 0.1, 0.46, k * 0.62 - 0.05, x0 + 1.05, 0.5, k * 0.62 + 0.05, 'trim', vehicleWhite, true);
      vehicleTube(g, [x0 + 1.0, 0.62, k * 0.45], [x0 + 0.2, 0.52, k * 0.45], 0.035, 8, 'chrome', vehicleTint(0x9aa0a6), true);
    }
    // Steps under the cab door, and the mirrors on stalks.
    for (const k of [-1, 1]) {
      vehicleBox(g, 1.47, 0.5, k > 0 ? 0.72 : -0.87, 1.88, 0.54, k > 0 ? 0.87 : -0.72, 'chrome', vehicleTint(0x7d8288), true);
      vehicleBox(g, 1.5, 0.42, k > 0 ? 0.8 : -0.84, 1.54, 0.54, k > 0 ? 0.84 : -0.8, 'trim');
      vehicleBox(g, 1.82, 0.42, k > 0 ? 0.8 : -0.84, 1.86, 0.54, k > 0 ? 0.84 : -0.8, 'trim');
      bicyclePath(g, [[2.86, 1.95, k * 0.8], [2.98, 2.05, k * 0.96], [2.95, 2.05, k * 1.08]], 0.014, 5, 'trim');
      vehicleBox(g, 2.9, 1.55, k * 1.08 - 0.06, 2.96, 2.08, k * 1.08 + 0.06, 'trim');
      vehicleQuad(g, [2.897, 1.58, k * 1.03], [2.897, 1.58, k * 1.13], [2.897, 2.05, k * 1.13], [2.897, 2.05, k * 1.03], 'chrome', vehicleTint(0x8e98a1), [-1, 0, 0]);
    }
    vehicleTube(g, [0.2, 0.6, 0.66], [0.95, 0.6, 0.66], 0.17, 10, 'chrome', vehicleTint(0xb0b5ba), true);
    // The cab's tilt line round the face under the screen, and the low
    // window in the kerb-side door for seeing the kerb.
    vehicleWrapLine(g, body, 1, 1.16, 2.6, 0.008);
    const kerbGlass = (u, v) => [[2.46 + 0.3 * u, 0.94 + 0.22 * v, -3], [0, 0, 1]],
      hits = vehicleDecal(g, body, 2, 1, kerbGlass, 'glass', vehicleWhite, 0.004, false);
    vehicleWalls(g, hits, 2, 1, 0.004, 'trim', vehicleDark, false);
    // The box: an aluminium rail along its foot, hinges and lock handles
    // on the rear doors.
    for (const k of [-1, 1]) vehicleBox(g, x0 + 0.02, y0 - 0.01, k > 0 ? bz - 0.004 : -bz - 0.016, x1 - 0.02, y0 + 0.07, k > 0 ? bz + 0.016 : -bz + 0.004, 'chrome', vehicleTint(0x9da2a7));
    for (const k of [-1, 1])
      for (const y of [y0 + 0.3, (y0 + y1) / 2, y1 - 0.3]) vehicleBox(g, x0 - 0.03, y - 0.06, k * (bz - 0.03) - 0.025, x0 + 0.002, y + 0.06, k * (bz - 0.03) + 0.025, 'trim', [1.4, 1.4, 1.45]);
    for (const z of [-0.5, 0.5]) vehicleBox(g, x0 - 0.05, (y0 + y1) / 2 - 0.2, z - 0.02, x0 - 0.015, (y0 + y1) / 2 + 0.02, z + 0.02, 'chrome', vehicleTint(0x8a8f94));
    vehicleQuad(g, [x0 - 0.074, 0.2, -0.165], [x0 - 0.074, 0.2, 0.165], [x0 - 0.074, 0.36, 0.165], [x0 - 0.074, 0.36, -0.165], P.green, vehicleWhite, [-1, 0, 0], [[0, 1], [1, 1], [1, 0], [0, 0]]);
    vehicleWipers(g, body, s);
    vehicleSides(g, body, s);
  } else {
    for (const k of [-1, 1]) {
      vehicleFace(g, x0 - 0.075, -1, k * 0.6, k * 0.74, 0.5, 0.6, 'tailPlain');
      vehicleFace(g, x0 - 0.075, -1, k * 0.75, k * 0.89, 0.5, 0.6, 'amber');
    }
  }
  return g;
}
// A smooth closed body through elliptical sections [x, y, z, ra, rb]; each
// ellipse lies in the plane of the unit axes a and b.
function vehicleBlob(g, sections, a, b, n, cell, col = vehicleWhite) {
  const P = sections.map(([x, y, z, ra, rb]) => {
    const ring = [];
    for (let j = 0; j < n; j++) {
      const t = (j * 2 * PI) / n,
        ca = Math.cos(t) * ra,
        sb = Math.sin(t) * rb;
      ring.push([x + a[0] * ca + b[0] * sb, y + a[1] * ca + b[1] * sb, z + a[2] * ca + b[2] * sb]);
    }
    return ring;
  });
  const I = P.length,
    N = P.map((ring, i) =>
      ring.map((p, j) => {
        const along = vehicleSub(P[Math.min(i + 1, I - 1)][j], P[Math.max(i - 1, 0)][j]),
          round = vehicleSub(ring[(j + 1) % n], ring[(j + n - 1) % n]);
        let nn = vehicleNorm(vehicleCross(along, round));
        const c = sections[i],
          out = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
        if (nn[0] * out[0] + nn[1] * out[1] + nn[2] * out[2] < 0) nn = [-nn[0], -nn[1], -nn[2]];
        return nn;
      }),
    );
  const [u0, v0, u1, v1] = vehicleUV(cell);
  for (let i = 0; i < I - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n,
        pts = [P[i][j], P[i][k], P[i + 1][k], P[i + 1][j]],
        ns = [N[i][j], N[i][k], N[i + 1][k], N[i + 1][j]],
        uvs = [
          [u0 + ((u1 - u0) * i) / (I - 1), v0 + ((v1 - v0) * j) / n],
          [u0 + ((u1 - u0) * i) / (I - 1), v0 + ((v1 - v0) * (j + 1)) / n],
          [u0 + ((u1 - u0) * (i + 1)) / (I - 1), v0 + ((v1 - v0) * (j + 1)) / n],
          [u0 + ((u1 - u0) * (i + 1)) / (I - 1), v0 + ((v1 - v0) * j) / n],
        ];
      const fn = vehicleCross(vehicleSub(pts[2], pts[0]), vehicleSub(pts[3], pts[1])),
        avg = [0, 1, 2].map((q) => ns[0][q] + ns[1][q] + ns[2][q] + ns[3][q]);
      if (fn[0] * avg[0] + fn[1] * avg[1] + fn[2] * avg[2] < 0) vehicleQuadN(g, [pts[0], pts[3], pts[2], pts[1]], [ns[0], ns[3], ns[2], ns[1]], [uvs[0], uvs[3], uvs[2], uvs[1]], col);
      else vehicleQuadN(g, pts, ns, uvs, col);
    }
  for (const [i, d] of [
    [0, -1],
    [I - 1, 1],
  ]) {
    const c = sections[i],
      next = sections[i - d] || c,
      out = vehicleNorm([(c[0] - next[0]) || d, c[1] - next[1], c[2] - next[2]]);
    if (c[3] < 0.004 && c[4] < 0.004) continue;
    for (let j = 0; j < n; j++) vehicleTri(g, [c[0], c[1], c[2]], P[i][j], P[i][(j + 1) % n], cell, col, out);
  }
}
const vehicleX = [1, 0, 0],
  vehicleY = [0, 1, 0],
  vehicleZ = [0, 0, 1];
// A two-wheeler's wheel at x: a round tyre on a rim (tw wide), with cast
// spokes or wire ones, the hub, and a brake disc (front) or a drum (back).
// Registered as a wheel, so a moving one turns it. Coarse: the round tyre
// and a dished face.
function vehicleMotoWheel(g, x, R, tw, fine, { wire = false, disc = false, rim = 0.68 } = {}) {
  if (!fine) {
    vehicleWheel(g, x, 0, R, tw, 1, 'spoke', false, true);
    return;
  }
  (g.wheels || (g.wheels = [])).push([g.p.length / 3, x, R, 0]);
  const r = tw / 2,
    tyre = vehicleTint(0x3c3c3e),
    steel = vehicleTint(0xc6cace);
  bicycleTorus(g, x, R, 0, R - r, r, 28, 7, 'trim', tyre, 1);
  // The rim: a bright channel inside the tyre.
  const rr = R * rim,
    rw = tw * 0.36,
    n = 24;
  for (let i = 0; i < n; i++) {
    const a0 = (i * 2 * PI) / n,
      a1 = ((i + 1) * 2 * PI) / n,
      P = (rad, z, a) => [x + rad * Math.cos(a), R + rad * Math.sin(a), z];
    for (const s of [-1, 1]) bicycleQuad(g, [P(rr, s * rw, a0), P(rr, s * rw, a1), P(R - 1.6 * r, s * rw * 1.2, a1), P(R - 1.6 * r, s * rw * 1.2, a0)], [[0, 0, s], [0, 0, s], [0, 0, s], [0, 0, s]], 'chrome', steel);
    bicycleQuad(g, [P(rr, -rw, a0), P(rr, -rw, a1), P(rr, rw, a1), P(rr, rw, a0)], [[-Math.cos(a0), -Math.sin(a0), 0], [-Math.cos(a1), -Math.sin(a1), 0], [-Math.cos(a1), -Math.sin(a1), 0], [-Math.cos(a0), -Math.sin(a0), 0]], 'chrome', steel);
  }
  if (wire)
    for (let i = 0; i < 32; i++) {
      const s = i % 2 ? 1 : -1,
        a = (i * 2 * PI) / 32,
        b = a + (i % 4 < 2 ? 0.45 : -0.45);
      bicycleRibbon(g, [x + 0.045 * Math.cos(a), R + 0.045 * Math.sin(a), s * 0.04], [x + rr * Math.cos(b), R + rr * Math.sin(b), s * 0.004], 0.004, [0, 0, 1], 'chrome', steel);
    }
  else
    for (let i = 0; i < 5; i++) {
      // Cast spokes: flat blades from the hub to the rim, dark between.
      const a = (i * 2 * PI) / 5 + 0.3,
        e = [Math.cos(a), Math.sin(a)],
        t = [-e[1], e[0]],
        w0 = 0.022,
        w1 = 0.014,
        P = (rad, w, z) => [x + e[0] * rad + t[0] * w, R + e[1] * rad + t[1] * w, z];
      for (const s of [-1, 1]) bicycleQuad(g, [P(0.05, -w0, s * rw * 0.8), P(rr, -w1, s * rw * 0.5), P(rr, w1, s * rw * 0.5), P(0.05, w0, s * rw * 0.8)], [[0, 0, s], [0, 0, s], [0, 0, s], [0, 0, s]], 'chrome', vehicleTint(0x9a9fa5));
    }
  vehicleTube(g, [x, R, -rw * 1.4], [x, R, rw * 1.4], 0.05, 10, 'chrome', vehicleTint(0x9a9fa5), true);
  if (disc)
    for (const s of [-1, 1])
      if (s < 0 || disc === 2) {
        const z = s * (rw * 1.5);
        for (let i = 0; i < 20; i++) {
          const a0 = (i * 2 * PI) / 20,
            a1 = ((i + 1) * 2 * PI) / 20,
            P = (rad, a) => [x + rad * Math.cos(a), R + rad * Math.sin(a), z];
          bicycleQuad(g, [P(0.075, a0), P(0.075, a1), P(R * 0.48, a1), P(R * 0.48, a0)], [[0, 0, s], [0, 0, s], [0, 0, s], [0, 0, s]], 'chrome', vehicleTint(0x8d9196));
        }
      }
  g.wheels[g.wheels.length - 1].push(g.p.length / 3);
}
// A step-through scooter of 50-125 cc on its centre stand: small wheels, a
// front apron and leg shield, a flat floorboard, the body swelling over the
// under-seat box and the engine, a long seat, a handlebar cover with the
// head lamp, mirrors on stalks, a rear grab rail and carrier, and on some
// (box) a top box.
function vehicleScooter(fine, box = false) {
  const g = vehicleGeo(),
    n = fine ? 12 : 5,
    dark = vehicleTint(0x2a2b2e),
    steel = vehicleTint(0xb8bcc0),
    xf = 0.6,
    xr = -0.58,
    R = 0.225;
  vehicleMotoWheel(g, xf, R, 0.09, fine, { disc: true });
  vehicleMotoWheel(g, xr, R, 0.1, fine);
  // The body behind the floor: up over the under-seat box to the tail.
  vehicleBlob(g, [[-0.03, 0.33, 0, 0.012, 0.05], [-0.07, 0.39, 0, 0.09, 0.12], [-0.17, 0.47, 0, 0.16, 0.16], [-0.33, 0.52, 0, 0.19, 0.175], [-0.53, 0.555, 0, 0.18, 0.17], [-0.7, 0.59, 0, 0.14, 0.15], [-0.82, 0.615, 0, 0.09, 0.115], [-0.885, 0.63, 0, 0.045, 0.07], [-0.9, 0.635, 0, 0.004, 0.004]], vehicleY, vehicleZ, n, 'paint');
  // The seat on it.
  vehicleBlob(g, [[-0.04, 0.705, 0, 0.004, 0.004], [-0.06, 0.715, 0, 0.03, 0.1], [-0.15, 0.735, 0, 0.04, 0.15], [-0.4, 0.75, 0, 0.045, 0.168], [-0.62, 0.755, 0, 0.045, 0.152], [-0.76, 0.76, 0, 0.035, 0.12], [-0.8, 0.76, 0, 0.004, 0.004]], vehicleY, vehicleZ, n, 'seat');
  // The floorboard over its skirts, a rubber mat on top.
  vehicleBlob(g, [[0.43, 0.215, 0, 0.004, 0.004], [0.42, 0.215, 0, 0.075, 0.15], [0.3, 0.22, 0, 0.08, 0.172], [0.05, 0.225, 0, 0.08, 0.172], [-0.06, 0.23, 0, 0.075, 0.16], [-0.08, 0.23, 0, 0.004, 0.004]], vehicleY, vehicleZ, n, fine ? 'trim' : 'paint', fine ? dark : vehicleWhite);
  if (fine) vehicleBox(g, -0.04, 0.295, -0.16, 0.38, 0.307, 0.16, 'trim', vehicleTint(0x3a3b3e));
  // Leg shield and front apron, rising and leaning back to the head stock.
  vehicleBlob(g, [[0.42, 0.18, 0, 0.004, 0.004], [0.42, 0.2, 0, 0.07, 0.15], [0.45, 0.33, 0, 0.1, 0.2], [0.48, 0.5, 0, 0.1, 0.235], [0.51, 0.66, 0, 0.09, 0.23], [0.535, 0.8, 0, 0.075, 0.19], [0.55, 0.89, 0, 0.06, 0.13], [0.555, 0.93, 0, 0.004, 0.004]], vehicleX, vehicleZ, n, 'paint');
  // Handlebar cover with the head lamp, and the speedometer on top.
  vehicleBlob(g, [[0.54, 1.0, -0.31, 0.004, 0.004], [0.54, 1.0, -0.29, 0.06, 0.04], [0.55, 1.0, -0.2, 0.08, 0.05], [0.565, 1.0, 0, 0.1, 0.066], [0.55, 1.0, 0.2, 0.08, 0.05], [0.54, 1.0, 0.29, 0.06, 0.04], [0.54, 1.0, 0.31, 0.004, 0.004]], vehicleX, vehicleY, n, 'paint');
  vehicleTube(g, [0.555, 0.88, 0], [0.56, 0.97, 0], 0.045, 8, 'paint');
  vehicleFace(g, 0.663, 1, -0.075, 0.075, 0.975, 1.03, 'head');
  for (const k of [-1, 1]) vehicleFace(g, 0.62, 1, k * 0.2, k * 0.26, 0.985, 1.015, 'amber');
  // Front mudguard and fork.
  bicycleGuard(g, xf, R, 0.35, 2.6, fine, 'paint', vehicleWhite, R + 0.03, 0.05);
  for (const k of [-1, 1]) vehicleTube(g, [xf, R, k * 0.065], [0.535, 0.72, k * 0.06], 0.02, fine ? 8 : 4, 'chrome', fine ? steel : dark);
  // The engine and drive case on the left, the silencer on the right.
  vehicleBlob(g, [[-0.07, 0.27, -0.085, 0.004, 0.004], [-0.1, 0.27, -0.085, 0.09, 0.055], [-0.3, 0.27, -0.1, 0.1, 0.055], [-0.5, 0.25, -0.1, 0.085, 0.048], [-0.6, 0.23, -0.1, 0.065, 0.04], [-0.645, 0.23, -0.1, 0.004, 0.004]], vehicleY, vehicleZ, fine ? 10 : 4, 'engine');
  vehicleTube(g, [-0.14, 0.2, 0.1], [-0.45, 0.27, 0.16], 0.025, fine ? 8 : 4, 'chrome', vehicleTint(0x55585c));
  vehicleBlob(g, [[-0.42, 0.27, 0.165, 0.004, 0.004], [-0.45, 0.275, 0.165, 0.05, 0.05], [-0.7, 0.32, 0.165, 0.055, 0.055], [-0.78, 0.335, 0.165, 0.045, 0.045], [-0.79, 0.336, 0.165, 0.004, 0.004]], vehicleY, vehicleZ, fine ? 10 : 4, 'chrome', vehicleTint(0x5c6066));
  // Tail lamp, plate on its bracket under it, the rear guard.
  vehicleFace(g, -0.902, -1, -0.055, 0.055, 0.6, 0.66, 'tail');
  vehicleQuad(g, [-0.93, 0.44, -0.085], [-0.93, 0.44, 0.085], [-0.95, 0.53, 0.085], [-0.95, 0.53, -0.085], 'plate', vehicleWhite, [-1, 0.2, 0], [[0, 1], [1, 1], [1, 0], [0, 0]]);
  bicycleGuard(g, xr, R, 1.9, 3.0, fine, 'trim', dark, R + 0.03, 0.055);
  if (fine) {
    // Grips, levers and mirrors on stalks.
    for (const k of [-1, 1]) {
      vehicleTube(g, [0.53, 1.0, k * 0.28], [0.515, 1.0, k * 0.39], 0.019, 8, 'trim', dark, true);
      bicyclePath(g, [[0.57, 1.01, k * 0.26], [0.585, 1.012, k * 0.3], [0.56, 1.01, k * 0.38]], 0.005, 4, 'chrome', steel);
      bicyclePath(g, [[0.53, 1.04, k * 0.2], [0.51, 1.15, k * 0.24], [0.49, 1.235, k * 0.27]], 0.007, 4, 'chrome', steel);
      vehicleBlob(g, [[0.475, 1.25, k * 0.27, 0.004, 0.004], [0.48, 1.25, k * 0.27, 0.04, 0.055], [0.5, 1.25, k * 0.27, 0.042, 0.058], [0.505, 1.25, k * 0.27, 0.004, 0.004]], vehicleY, vehicleZ, 8, 'trim', dark);
      vehicleQuad(g, [0.472, 1.22, k * 0.22], [0.472, 1.22, k * 0.32], [0.472, 1.28, k * 0.32], [0.472, 1.28, k * 0.22], 'chrome', vehicleTint(0x8e98a1), [-1, 0, 0]);
    }
    vehicleQuad(g, [0.5, 1.065, -0.07], [0.5, 1.065, 0.07], [0.54, 1.072, 0.07], [0.54, 1.072, -0.07], 'trim', vehicleTint(0x101112), [-0.2, 1, 0]);
    // Grab rail and carrier behind the seat, the centre stand.
    for (const k of [-1, 1]) bicyclePath(g, [[-0.5, 0.74, k * 0.17], [-0.7, 0.765, k * 0.15], [-0.86, 0.77, k * 0.11], [-0.92, 0.77, 0]], 0.012, 6, 'trim', dark);
    for (const x of [-0.78, -0.88]) bicyclePath(g, [[x, 0.772, -0.12], [x, 0.772, 0.12]], 0.007, 4, 'trim', dark);
    for (const k of [-1, 1]) bicyclePath(g, [[-0.22, 0.2, k * 0.09], [-0.27, 0.01, k * 0.12]], 0.012, 5, 'trim', dark);
    // Side panels' shut lines and the under-seat box's.
    for (const y of [0.42, 0.66]) bicyclePath(g, [[-0.2, y, 0.17], [-0.5, y + 0.04, 0.172], [-0.75, y + 0.05, 0.142]].map((p) => [p[0], p[1], p[2] * (y > 0.5 ? 0.92 : 1)]), 0.0025, 3, 'trim', vehicleTint(0x111111));
  }
  if (box) {
    // A top box on the carrier: rounded, in dark grey plastic, a red lens
    // at its back.
    vehicleBlob(g, [[-0.95, 0.94, 0, 0.004, 0.004], [-0.94, 0.94, 0, 0.13, 0.15], [-0.88, 0.95, 0, 0.16, 0.18], [-0.72, 0.95, 0, 0.16, 0.18], [-0.66, 0.94, 0, 0.13, 0.15], [-0.65, 0.94, 0, 0.004, 0.004]], vehicleY, vehicleZ, n, 'cloth', vehicleTint(0x45484d));
    vehicleFace(g, -0.951, -1, -0.07, 0.07, 0.86, 0.885, 'tailPlain');
  }
  return g;
}
// A roadster motorcycle of 125-250 cc leaning on its side stand (or upright,
// ridden): a tank over an air-cooled single with finned barrel and round
// covers, a cradle frame, telescopic forks with a disc brake, a round head
// lamp and dials, a dual seat and tail, twin shocks, a swinging arm and
// chain, the exhaust swept down and back to a silencer, wire wheels.
function vehicleMotorbike(fine, stand = true) {
  const g = vehicleGeo(),
    n = fine ? 12 : 5,
    dark = vehicleTint(0x27292c),
    steel = vehicleTint(0xc4c8cc),
    alu = vehicleTint(0x9da2a8),
    xf = 0.7,
    xr = -0.66,
    Rf = 0.3,
    Rr = 0.31;
  vehicleMotoWheel(g, xf, Rf, 0.11, fine, { wire: true, disc: true, rim: 0.72 });
  vehicleMotoWheel(g, xr, Rr, 0.14, fine, { wire: true, rim: 0.71 });
  // Fork axis from the axle up to the top yoke, raked 26 degrees.
  const fa = (t, z = 0) => [xf - 0.438 * t, Rf + 0.899 * t, z];
  // Tank, seat, side covers and the tail.
  vehicleBlob(g, [[-0.02, 0.84, 0, 0.004, 0.004], [0.0, 0.85, 0, 0.06, 0.1], [0.08, 0.875, 0, 0.1, 0.15], [0.22, 0.9, 0, 0.11, 0.165], [0.36, 0.915, 0, 0.1, 0.15], [0.46, 0.905, 0, 0.07, 0.11], [0.5, 0.895, 0, 0.004, 0.004]], vehicleY, vehicleZ, n, 'paint');
  vehicleBlob(g, [[0.03, 0.8, 0, 0.004, 0.004], [0.0, 0.8, 0, 0.03, 0.1], [-0.12, 0.81, 0, 0.045, 0.14], [-0.4, 0.82, 0, 0.05, 0.145], [-0.62, 0.83, 0, 0.045, 0.13], [-0.72, 0.835, 0, 0.03, 0.1], [-0.74, 0.835, 0, 0.004, 0.004]], vehicleY, vehicleZ, n, 'seat');
  vehicleBlob(g, [[-0.62, 0.8, 0, 0.004, 0.004], [-0.66, 0.8, 0, 0.05, 0.11], [-0.85, 0.82, 0, 0.045, 0.09], [-0.95, 0.83, 0, 0.03, 0.06], [-0.97, 0.83, 0, 0.004, 0.004]], vehicleY, vehicleZ, n, 'paint');
  vehicleBlob(g, [[-0.08, 0.66, 0, 0.004, 0.004], [-0.1, 0.66, 0, 0.08, 0.12], [-0.3, 0.7, 0, 0.08, 0.13], [-0.45, 0.73, 0, 0.05, 0.11], [-0.48, 0.735, 0, 0.004, 0.004]], vehicleY, vehicleZ, fine ? 10 : 4, 'paint');
  // The engine: crankcase, finned barrel leaning forward, the head.
  vehicleBlob(g, [[-0.14, 0.33, 0, 0.004, 0.004], [-0.12, 0.33, 0, 0.1, 0.12], [0.05, 0.32, 0, 0.13, 0.14], [0.22, 0.33, 0, 0.12, 0.13], [0.3, 0.35, 0, 0.08, 0.1], [0.32, 0.35, 0, 0.004, 0.004]], vehicleY, vehicleZ, n, 'engine');
  const cyl = (t) => [0.2 + 0.1 * t, 0.42 + 0.33 * t, 0];
  if (fine) {
    for (let i = 0; i < 8; i++) vehicleTube(g, cyl(i / 8), cyl(i / 8 + 0.035), 0.1 - i * 0.002, 10, 'engine', alu, true);
    vehicleTube(g, cyl(0), cyl(1), 0.072, 10, 'engine', vehicleWhite, false);
    for (const k of [-1, 1]) bicycleDisc(g, [0.05, 0.32, k * 0.142], [0, 0, k], k > 0 ? 0.105 : 0.09, 14, 'chrome', alu);
  } else vehicleTube(g, cyl(0), cyl(1), 0.095, 5, 'engine', alu, true);
  vehicleBlob(g, [[0.28, 0.73, 0, 0.004, 0.004], [0.28, 0.74, 0, 0.09, 0.1], [0.31, 0.8, 0, 0.09, 0.1], [0.32, 0.82, 0, 0.004, 0.004]], vehicleX, vehicleZ, fine ? 10 : 4, 'engine', alu);
  // Frame: the backbone under the tank, down tubes round the engine, rails
  // under the seat.
  bicyclePath(g, [fa(0.6), [0.25, 0.8, 0], [-0.15, 0.74, 0]], 0.03, fine ? 8 : 4, 'trim', dark);
  for (const k of [-1, 1]) {
    bicyclePath(g, fine ? [fa(0.58, k * 0.03), [0.4, 0.6, k * 0.06], [0.38, 0.3, k * 0.07], [0.28, 0.17, k * 0.07], [-0.1, 0.17, k * 0.08], [-0.16, 0.3, k * 0.08], [-0.17, 0.76, k * 0.07]] : [fa(0.58, k * 0.03), [0.38, 0.3, k * 0.07], [-0.1, 0.17, k * 0.08], [-0.17, 0.76, k * 0.07]], 0.016, fine ? 6 : 3, 'trim', dark);
    bicyclePath(g, [[-0.15, 0.76, k * 0.08], [-0.9, 0.79, k * 0.07]], 0.014, fine ? 6 : 3, 'trim', dark);
    // Swinging arm, shocks, foot pegs.
    bicyclePath(g, [[-0.15, 0.36, k * 0.1], [xr, Rr, k * 0.1]], 0.022, fine ? 6 : 3, 'trim', dark);
    vehicleTube(g, [xr + 0.08, Rr + 0.06, k * 0.115], [-0.47, 0.79, k * 0.115], fine ? 0.03 : 0.025, fine ? 8 : 4, 'chrome', fine ? steel : dark, true);
    if (fine) {
      vehicleTube(g, [xr + 0.04, Rr + 0.01, k * 0.115], [xr + 0.1, Rr + 0.12, k * 0.115], 0.02, 8, 'trim', dark, true);
      bicyclePath(g, [[-0.04, 0.3, k * 0.13], [-0.04, 0.3, k * 0.24]], 0.016, 6, 'trim', dark);
      bicyclePath(g, [[-0.36, 0.42, k * 0.12], [-0.37, 0.42, k * 0.22]], 0.012, 6, 'trim', dark);
    }
  }
  // The chain and its guard on the left.
  if (fine) {
    for (const y of [0.045, -0.045]) bicyclePath(g, [[-0.05, 0.31 + y, -0.11], [xr, Rr + y * 1.3, -0.11]], 0.006, 4, 'trim', vehicleTint(0x3d3e40));
    vehicleBlob(g, [[-0.1, 0.38, -0.115, 0.004, 0.004], [-0.12, 0.38, -0.115, 0.012, 0.02], [-0.45, 0.375, -0.115, 0.012, 0.025], [-0.58, 0.375, -0.115, 0.004, 0.004]], vehicleY, vehicleZ, 6, 'trim', dark);
  }
  // Forks, mudguard, lamp, dials, bars and mirrors.
  for (const k of [-1, 1]) {
    vehicleTube(g, fa(0.02, k * 0.09), fa(0.36, k * 0.09), 0.026, fine ? 10 : 4, 'chrome', alu, true);
    vehicleTube(g, fa(0.34, k * 0.09), fa(0.8, k * 0.09), 0.019, fine ? 10 : 4, 'chrome', steel, true);
  }
  vehicleBox(g, fa(0.8)[0] - 0.04, fa(0.8)[1] - 0.02, -0.13, fa(0.8)[0] + 0.05, fa(0.8)[1] + 0.01, 0.13, 'chrome', alu, true);
  bicycleGuard(g, xf, Rf, 0.5, 2.3, fine, 'paint', vehicleWhite, Rf + 0.035, 0.07);
  bicycleGuard(g, xr, Rr, 1.75, 2.75, fine, 'trim', dark, Rr + 0.04, 0.08);
  const lamp = [fa(0.62)[0] + 0.13, fa(0.62)[1], 0];
  vehicleBlob(g, [[lamp[0] - 0.11, lamp[1], 0, 0.004, 0.004], [lamp[0] - 0.1, lamp[1], 0, 0.07, 0.07], [lamp[0] - 0.02, lamp[1], 0, 0.09, 0.09], [lamp[0], lamp[1], 0, 0.092, 0.092]], vehicleY, vehicleZ, fine ? 14 : 5, 'chrome', steel);
  bicycleDisc(g, [lamp[0] + 0.001, lamp[1], 0], [1, 0, 0], 0.085, fine ? 14 : 5, 'headPlain');
  for (const k of [-1, 1]) {
    vehicleBlob(g, [[lamp[0] - 0.06, lamp[1] - 0.01, k * 0.16, 0.004, 0.004], [lamp[0] - 0.05, lamp[1] - 0.01, k * 0.16, 0.022, 0.022], [lamp[0] + 0.02, lamp[1] - 0.01, k * 0.16, 0.025, 0.025], [lamp[0] + 0.025, lamp[1] - 0.01, k * 0.16, 0.004, 0.004]], vehicleY, vehicleZ, fine ? 8 : 4, 'amber');
    if (fine) bicyclePath(g, [[lamp[0] - 0.08, lamp[1] - 0.01, k * 0.07], [lamp[0] - 0.06, lamp[1] - 0.01, k * 0.16]], 0.008, 4, 'trim', dark);
  }
  const top = fa(0.82);
  if (fine) for (const k of [-1, 1]) {
    vehicleBlob(g, [[top[0] - 0.02, top[1] + 0.03, k * 0.06, 0.004, 0.004], [top[0] - 0.02, top[1] + 0.04, k * 0.06, 0.045, 0.045], [top[0] - 0.02, top[1] + 0.085, k * 0.06, 0.045, 0.045], [top[0] - 0.02, top[1] + 0.09, k * 0.06, 0.004, 0.004]], vehicleX, vehicleZ, 10, 'trim', dark);
    vehicleQuad(g, [top[0] - 0.06, top[1] + 0.091, k * 0.06 - 0.035], [top[0] - 0.06, top[1] + 0.091, k * 0.06 + 0.035], [top[0] + 0.01, top[1] + 0.091, k * 0.06 + 0.035], [top[0] + 0.01, top[1] + 0.091, k * 0.06 - 0.035], 'headPlain', vehicleWhite, [0, 1, 0]);
  }
  for (const k of [-1, 1]) {
    bicyclePath(g, fine ? [[top[0] - 0.06, top[1] + 0.02, 0], [top[0] - 0.06, top[1] + 0.03, k * 0.12], [top[0] - 0.09, top[1] + 0.07, k * 0.26], [top[0] - 0.12, top[1] + 0.08, k * 0.33]] : [[top[0] - 0.06, top[1] + 0.02, 0], [top[0] - 0.12, top[1] + 0.08, k * 0.33]], 0.012, fine ? 6 : 3, 'chrome', steel);
    vehicleTube(g, [top[0] - 0.115, top[1] + 0.078, k * 0.29], [top[0] - 0.13, top[1] + 0.082, k * 0.4], 0.019, fine ? 8 : 4, 'trim', dark, true);
    if (fine) {
      bicyclePath(g, [[top[0] - 0.07, top[1] + 0.07, k * 0.24], [top[0] - 0.02, top[1] + 0.08, k * 0.3], [top[0] - 0.06, top[1] + 0.08, k * 0.38]], 0.005, 4, 'chrome', steel);
      bicyclePath(g, [[top[0] - 0.08, top[1] + 0.07, k * 0.22], [top[0] - 0.1, top[1] + 0.2, k * 0.26], [top[0] - 0.12, top[1] + 0.27, k * 0.28]], 0.007, 4, 'chrome', steel);
      vehicleBlob(g, [[top[0] - 0.14, top[1] + 0.285, k * 0.28, 0.004, 0.004], [top[0] - 0.135, top[1] + 0.285, k * 0.28, 0.04, 0.05], [top[0] - 0.115, top[1] + 0.285, k * 0.28, 0.042, 0.052], [top[0] - 0.11, top[1] + 0.285, k * 0.28, 0.004, 0.004]], vehicleY, vehicleZ, 8, 'trim', dark);
      vehicleQuad(g, [top[0] - 0.142, top[1] + 0.255, k * 0.235], [top[0] - 0.142, top[1] + 0.255, k * 0.325], [top[0] - 0.142, top[1] + 0.315, k * 0.325], [top[0] - 0.142, top[1] + 0.315, k * 0.235], 'chrome', vehicleTint(0x8e98a1), [-1, 0, 0]);
    }
  }
  // The exhaust: down from the head, under the engine, to the silencer.
  bicyclePath(g, fine ? [[0.34, 0.62, 0.05], [0.42, 0.5, 0.08], [0.4, 0.3, 0.11], [0.3, 0.17, 0.13], [0.05, 0.16, 0.15], [-0.2, 0.25, 0.17]] : [[0.34, 0.62, 0.05], [0.4, 0.3, 0.11], [0.05, 0.16, 0.15], [-0.2, 0.25, 0.17]], 0.024, fine ? 8 : 4, 'chrome', steel);
  vehicleBlob(g, [[-0.18, 0.24, 0.175, 0.004, 0.004], [-0.2, 0.245, 0.175, 0.04, 0.04], [-0.3, 0.27, 0.18, 0.055, 0.055], [-0.78, 0.4, 0.18, 0.05, 0.05], [-0.84, 0.415, 0.18, 0.035, 0.035], [-0.85, 0.415, 0.18, 0.004, 0.004]], vehicleY, vehicleZ, fine ? 12 : 5, 'chrome', steel);
  // Tail lamp, rear indicators and the plate on its bracket.
  vehicleFace(g, -0.972, -1, -0.045, 0.045, 0.8, 0.85, 'tail');
  for (const k of [-1, 1]) {
    vehicleBlob(g, [[-0.92, 0.72, k * 0.15, 0.004, 0.004], [-0.93, 0.72, k * 0.15, 0.02, 0.02], [-0.98, 0.72, k * 0.15, 0.022, 0.022], [-0.985, 0.72, k * 0.15, 0.004, 0.004]], vehicleY, vehicleZ, fine ? 8 : 4, 'amber');
    if (fine) bicyclePath(g, [[-0.9, 0.73, k * 0.05], [-0.93, 0.72, k * 0.14]], 0.007, 4, 'trim', dark);
  }
  vehicleQuad(g, [-0.98, 0.56, -0.1], [-0.98, 0.56, 0.1], [-1.0, 0.68, 0.1], [-1.0, 0.68, -0.1], 'plate', vehicleWhite, [-1, 0.2, 0], [[0, 1], [1, 1], [1, 0], [0, 0]]);
  if (!stand) return g;
  // Lean about the tyre contact line onto the side stand.
  if (fine) bicyclePath(g, [[-0.08, 0.2, -0.1], [-0.02, 0.1, -0.2], [0.02, 0.0, -0.27]], 0.012, 5, 'trim', dark);
  const a = -0.14,
    c = Math.cos(a),
    sn = Math.sin(a);
  for (let i = 0; i < g.p.length; i += 3) {
    const y = g.p[i + 1],
      z = g.p[i + 2];
    g.p[i + 1] = y * c - z * sn;
    g.p[i + 2] = y * sn + z * c;
    const ny = g.n[i + 1],
      nz = g.n[i + 2];
    g.n[i + 1] = ny * c - nz * sn;
    g.n[i + 2] = ny * sn + nz * c;
  }
  return g;
}
// A finished geometry: welded corners, plus each vertex's wheel hub (x, y,
// 1 on a wheel) so a moving vehicle can turn its wheels.
function vehicleGeometry(g) {
  // Weld corners that agree in every attribute, so each is shaded once:
  // corners hashed by position, then compared in full.
  const n0 = g.p.length / 3,
    Q = new Int32Array(n0 * 11),
    seen = new Map(),
    p = [],
    n = [],
    u = [],
    c = [],
    remap = [],
    kept = [];
  for (let i = 0; i < n0; i++) {
    const o = i * 11;
    for (let k = 0; k < 3; k++) {
      Q[o + k] = Math.round(g.p[i * 3 + k] * 1e4);
      Q[o + 3 + k] = Math.round(g.n[i * 3 + k] * 1e3);
      Q[o + 8 + k] = Math.round(g.c[i * 3 + k] * 1e3);
    }
    Q[o + 6] = Math.round(g.u[i * 2] * 1e5);
    Q[o + 7] = Math.round(g.u[i * 2 + 1] * 1e5);
    const h = (Math.imul(Q[o], 73856093) ^ Math.imul(Q[o + 1], 19349663) ^ Math.imul(Q[o + 2], 83492791) ^ Math.imul(Q[o + 6], 2654435761)) >>> 0;
    let list = seen.get(h),
      j = -1;
    if (list)
      for (const m of list) {
        const q = kept[m] * 11;
        let same = true;
        for (let k = 0; k < 11 && same; k++) same = Q[q + k] === Q[o + k];
        if (same) {
          j = m;
          break;
        }
      }
    else seen.set(h, (list = []));
    if (j < 0) {
      j = p.length / 3;
      list.push(j);
      kept.push(i);
      p.push(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2]);
      n.push(g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]);
      u.push(g.u[i * 2], g.u[i * 2 + 1]);
      c.push(g.c[i * 3], g.c[i * 3 + 1], g.c[i * 3 + 2]);
    }
    remap.push(j);
  }
  // Drop triangles left with no area (two corners welded together).
  const index = [];
  for (let i = 0; i < g.i.length; i += 3) {
    const [a, b, d] = [remap[g.i[i]], remap[g.i[i + 1]], remap[g.i[i + 2]]];
    if (a !== b && b !== d && a !== d) index.push(a, b, d);
  }
  // Wheel hubs (x, y, z, 1) of the corners on a wheel, for moving vehicles.
  const hubs = new Float32Array((p.length / 3) * 4);
  for (const [first, x, R, zc, last] of g.wheels || [])
    for (let i = first; i < last; i++) hubs.set([x, R, zc, 1], remap[i] * 4);
  // Wiper pivots (x, y, z, 2; vehicleKindOf adds the screen's slope).
  for (const [first, x, y, z, last] of g.wipers || [])
    for (let i = first; i < last; i++) hubs.set([x, y, z, 2], remap[i] * 4);
  const geo = new T.BufferGeometry();
  geo.userData.wheels = hubs;
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

function vehicleBuild() {
  const specs = vehicleSpecs(),
    list = [];
  const geometry = vehicleGeometry;
  for (const name of ['keiBox', 'keiVan', 'hatch', 'sedan', 'taxi', 'minivan', 'van']) {
    const s = specs[name];
    s.extra = vehicleExtras(s);
    const high = vehicleCarModel(s, true);
    list.push({ name, len: s.L, wid: s.W, high: geometry(high), low: geometry(vehicleCarModel(s, false)), spec: s, lamps: high.lamps });
  }
  const kt = vehicleKeiTruck(true),
    bt = vehicleBoxTruck(true);
  list.push({ name: 'keiTruck', len: 3.395, wid: 1.475, high: geometry(kt), low: geometry(vehicleKeiTruck(false)), spec: { van: true }, lamps: kt.lamps });
  list.push({ name: 'boxTruck', len: 6.0, wid: 1.9, high: geometry(bt), low: geometry(vehicleBoxTruck(false)), spec: { van: true }, lamps: bt.lamps });
  list.push({ name: 'scooter', len: 1.8, wid: 0.62, high: geometry(vehicleScooter(true)), low: geometry(vehicleScooter(false)), spec: { bike: true } });
  list.push({ name: 'scooterBox', len: 1.9, wid: 0.62, high: geometry(vehicleScooter(true, true)), low: geometry(vehicleScooter(false, true)), spec: { bike: true } });
  list.push({ name: 'motorbike', len: 2.05, wid: 0.78, high: geometry(vehicleMotorbike(true)), low: geometry(vehicleMotorbike(false)), spec: { bike: true } });
  return list;
}

// A rider in a padded jacket, gloves and a full-face helmet with a dark
// visor (no face shows), seated with hands on the grips and feet on the
// board or the pegs. Points in the model frame: hip, knee and foot (ankle)
// heights, shoulders and grips. Clothes are cloth, the helmet takes the
// vehicle's paint.
function vehicleRider(g, r, fine) {
  const n = fine ? 10 : 4,
    coat = vehicleTint(r.coat ?? 0x323844),
    legs = vehicleTint(r.legs ?? 0x2c2f37),
    glove = vehicleTint(0x1c1c1f),
    shoe = vehicleTint(0x202022);
  const [hx, hy] = r.hip,
    [sx, sy] = r.shoulder;
  const at = (t) => [hx + (sx - hx) * t, hy + (sy - hy) * t];
  // Torso: hips on the seat, a padded jacket up to the shoulders and collar.
  vehicleBlob(g, [[...at(-0.1), 0, 0.03, 0.05], [...at(-0.04), 0, 0.12, 0.165], [...at(0.12), 0, 0.13, 0.172], [...at(0.38), 0, 0.125, 0.168], [...at(0.62), 0, 0.14, 0.19], [...at(0.84), 0, 0.13, 0.2], [...at(0.96), 0, 0.1, 0.165], [...at(1.02), 0, 0.06, 0.085], [...at(1.08), 0, 0.055, 0.065], [...at(1.1), 0, 0.004, 0.004]], vehicleX, vehicleZ, n, 'cloth', coat);
  // Helmet, a little forward of the shoulders, and its visor.
  const ex = sx + 0.035,
    ey = sy + 0.1;
  vehicleBlob(g, [[ex + 0.01, ey - 0.005, 0, 0.004, 0.004], [ex + 0.015, ey + 0.01, 0, 0.115, 0.1], [ex + 0.012, ey + 0.07, 0, 0.142, 0.126], [ex, ey + 0.15, 0, 0.15, 0.132], [ex - 0.01, ey + 0.23, 0, 0.128, 0.115], [ex - 0.015, ey + 0.285, 0, 0.075, 0.07], [ex - 0.015, ey + 0.3, 0, 0.004, 0.004]], vehicleX, vehicleZ, n, 'paint', vehicleWhite);
  // The shield: smoked and glossy, curving round the front from the brow to
  // the chin bar, with a rim.
  const vis = fine ? 8 : 2,
    rows = [
      [ey + 0.06, 0.143, 0.127, 0.06],
      [ey + 0.115, 0.153, 0.135, 0.0],
      [ey + 0.185, 0.146, 0.13, -0.18],
    ];
  for (let i = 0; i < vis; i++)
    for (let j = 0; j < 2; j++) {
      const a0 = -1.15 + (2.3 * i) / vis,
        a1 = -1.15 + (2.3 * (i + 1)) / vis,
        [y0, rx0, rz0, t0] = rows[j],
        [y1, rx1, rz1, t1] = rows[j + 1],
        P = (a, y, rx, rz) => [ex + Math.cos(a) * (rx + 0.008), y, Math.sin(a) * (rz + 0.008)],
        N = (a, t) => vehicleNorm([Math.cos(a), -t, Math.sin(a)]);
      bicycleQuad(g, [P(a0, y0, rx0, rz0), P(a1, y0, rx0, rz0), P(a1, y1, rx1, rz1), P(a0, y1, rx1, rz1)], [N(a0, t0), N(a1, t0), N(a1, t1), N(a0, t1)], 'chrome', vehicleTint(0x4a525c));
    }
  for (const k of [-1, 1]) {
    // Arms out to the grips, gloved hands round them.
    const sh = [sx - 0.03, sy - 0.05, k * 0.19],
      grip = [r.grip[0], r.grip[1], k * r.grip[2]],
      wrist = [grip[0] - 0.07, grip[1] + 0.01, k * (r.grip[2] - 0.01)],
      elbow = [(sh[0] + wrist[0]) / 2 - 0.03, (sh[1] + wrist[1]) / 2 - 0.07, k * (r.grip[2] + 0.03)];
    bicyclePath(g, [sh, elbow, wrist], [0.06, 0.05, 0.043], n, 'cloth', coat);
    vehicleBlob(g, [[wrist[0] - 0.01, wrist[1], wrist[2], 0.004, 0.004], [wrist[0], wrist[1], wrist[2], 0.038, 0.034], [grip[0] - 0.01, grip[1], grip[2], 0.045, 0.04], [grip[0] + 0.035, grip[1] - 0.005, grip[2], 0.03, 0.03], [grip[0] + 0.045, grip[1] - 0.005, grip[2], 0.004, 0.004]], vehicleY, vehicleZ, fine ? 8 : 4, 'cloth', glove);
    // Legs: thigh along the seat, shin down to the board or peg, a shoe.
    const hip = [hx + 0.03, hy + 0.02, k * 0.1],
      knee = [r.knee[0], r.knee[1], k * r.knee[2]],
      foot = [r.foot[0], r.foot[1], k * r.foot[2]];
    bicyclePath(g, [hip, [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2 + 0.01, (hip[2] + knee[2]) / 2], knee], [0.088, 0.078, 0.064], n, 'cloth', legs);
    bicyclePath(g, [knee, foot], [0.062, 0.048], n, 'cloth', legs);
    vehicleBlob(g, [[foot[0] - 0.07, foot[1] - 0.04, foot[2], 0.004, 0.004], [foot[0] - 0.06, foot[1] - 0.035, foot[2], 0.04, 0.045], [foot[0] + 0.05, foot[1] - 0.05, foot[2], 0.035, 0.048], [foot[0] + 0.15, foot[1] - 0.055, foot[2], 0.025, 0.04], [foot[0] + 0.18, foot[1] - 0.06, foot[2], 0.004, 0.004]], vehicleX, vehicleZ, fine ? 8 : 4, 'trim', shoe);
  }
}
// A city bus: low floor, a tall glass screen, windows along both sides, the
// doors on the kerb (left, -z) side, an ivory body with a blue skirt band and
// a blank destination panel. No operator name or emblem.
function vehicleBus(fine) {
  const P = vehiclePlates,
    s = {
      L: 10.5, W: 2.49, H: 3.08, R: 0.47, tw: 0.26, axles: [3.05, -2.55], clear: 0.3, cornerF: 0.22, cornerB: 0.16,
      top: [[5.25, 0.62], [5.246, 0.8], [5.236, 0.98], [5.2, 1.1], [5.14, 1.35], [5.06, 2.86], [4.96, 3.02], [4.7, 3.07], [-4.9, 3.08], [-5.15, 3.02], [-5.23, 2.86], [-5.25, 1.2]],
      belt: [[5.2, 1.12], [4.0, 1.18], [3.9, 1.32], [-5.25, 1.32]], xc: 5.2, xf: 4.96, xr: -5.15, xt: -5.23, roofW: 1, crown: 0.03, tumble: 0.02, tuck: 0.04, gap: 0.07, filletF: 0.05, filletB: 0.05,
      glass: [[5.0, -5.1]], pillars: [[3.62, 3.52], [2.15, 2.05], [0.62, 0.52], [-1.55, -1.65], [-3.1, -3.2], [-4.45, -4.55]], pillar: 'trim', frame: 'paint', rearGlass: true,
      rim: 'van', litGlass: true,
      front: { lamp: { y: [0.5, 0.68, 0.5, 0.7], t: [-24, 34], proj: [[0.25, 0.5, 1.2, 1], [0.62, 0.5, 1.2, 1]] }, amber: { y: [0.72, 0.78, 0.72, 0.78], t: [0, 34] }, bar: [0.3, 0.5, 1.22], plate: [0.4, P.white] },
      rear: { lamp: { y: [0.72, 1.18, 0.72, 1.18], t: [6, 62] }, amber: { y: [0.72, 0.84, 0.72, 0.84], t: [8, 60] }, bar: [0.3, 0.52, 1.22], plate: [0.66, P.white], stop: [2.66, 2.7, 0.3] },
    };
  const g = vehicleGeo(),
    body = vehicleLoft(g, s, fine);
  for (const a of s.axles)
    for (const side of [-1, 1]) {
      vehicleWheel(g, a, side * (s.W / 2 - 0.05 - s.tw / 2), s.R, s.tw, side, s.rim, fine);
      if (a < 0) vehicleWheel(g, a, side * (s.W / 2 - 0.06 - s.tw * 1.5), s.R, s.tw, side, s.rim, fine);
    }
  g.lamps = vehicleEnds(g, body, s);
  if (fine) vehicleWipers(g, body, s);
  // The sides are upright: the glass stands at W/2 - 0.07 up to the roof.
  const low = s.W / 2 + 0.004,
    high = s.W / 2 - 0.06,
    band = vehicleTint(0x1f4f8f),
    side = (x0, x1, y0, y1, k, cell, col = vehicleWhite, w = y0 >= 1.3 ? high : low) =>
      k > 0
        ? vehicleQuad(g, [x0, y0, w], [x1, y0, w], [x1, y1, w], [x0, y1, w], cell, col, [0, 0, 1])
        : vehicleQuad(g, [x1, y0, -w], [x0, y0, -w], [x0, y1, -w], [x1, y1, -w], cell, col, [0, 0, -1]);
  const doors = [[4.02, 4.96], [-1.48, -0.3]],
    arches = s.axles.map((a) => [a - s.R - 0.12, a + s.R + 0.12]);
  for (const k of [-1, 1]) {
    // The painted band over the top of the windows, and the skirt band.
    side(-5.1, 4.98, 2.6, 2.98, k, 'paint');
    const cuts = [...arches, ...(k < 0 ? doors : [])].sort((a, b) => a[0] - b[0]);
    let x = -5.12;
    for (const [c0, c1] of [...cuts, [5.1, 5.1]]) {
      if (c0 - x > 0.1) side(x, c0, 0.42, 0.78, k, 'paint', band);
      x = Math.max(x, c1);
    }
  }
  // Doors: glass down to the step, a rubber seam up the middle.
  for (const [x0, x1] of doors) {
    side(x0, x1, 0.36, 1.32, -1, 'glass', vehicleTint(0x5d666e));
    for (const [y0, y1] of [[0.34, 1.32], [1.32, 2.6]]) {
      side((x0 + x1) / 2 - 0.02, (x0 + x1) / 2 + 0.02, y0, y1, -1, 'trim');
      side(x0 - 0.04, x0, y0, y1, -1, 'trim');
      side(x1, x1 + 0.04, y0, y1, -1, 'trim');
    }
  }
  // Rear window and the engine grille, the blank destination panel at the
  // top of the screen.
  vehicleFace(g, body.xB - 0.006, -1, -0.95, 0.95, 1.95, 2.72, 'glass', vehicleTint(0x50585f));
  vehicleFace(g, body.xB - 0.006, -1, -0.62, 0.62, 0.62, 0.98, 'grille');
  vehicleQuad(g, [5.082, 2.64, 0.92], [5.082, 2.64, -0.92], [5.008, 2.95, -0.9], [5.008, 2.95, 0.9], 'trim', vehicleWhite, [1, 0.24, 0]);
  vehicleQuad(g, [5.087, 2.67, 0.82], [5.087, 2.67, -0.82], [5.018, 2.93, -0.8], [5.018, 2.93, 0.8], 'dest', vehicleWhite, [1, 0.24, 0], [[0, 1], [1, 1], [1, 0], [0, 0]]);
  const hw = s.W / 2 - 0.054;
  vehicleQuad(g, [4.85, 2.2, -hw - 0.002], [4.2, 2.2, -hw - 0.002], [4.2, 2.44, -hw - 0.002], [4.85, 2.44, -hw - 0.002], 'dest', vehicleWhite, [0, 0, -1], [[0, 1], [1, 1], [1, 0], [0, 0]]);
  vehicleQuad(g, [body.xB - 0.008, 2.76, -0.42], [body.xB - 0.008, 2.76, 0.42], [body.xB - 0.008, 2.94, 0.42], [body.xB - 0.008, 2.94, -0.42], 'dest', vehicleWhite, [-1, 0, 0], [[0, 1], [1, 1], [1, 0], [0, 0]]);
  // Low steps inside the doors, and their lit edge.
  for (const [x0, x1] of doors) {
    vehicleBox(g, x0 + 0.02, 0.24, -s.W / 2 + 0.02, x1 - 0.02, 0.33, -s.W / 2 + 0.2, 'trim', vehicleTint(0x5a5d62), true);
    vehicleBox(g, x0 + 0.02, 0.33, -s.W / 2 + 0.02, x1 - 0.02, 0.345, -s.W / 2 + 0.05, 'amber');
  }
  // Air conditioning on the roof, and mirrors on stalks ahead of the screen.
  vehicleBox(g, -1.6, 3.06, -0.78, 1.4, 3.32, 0.78, 'paint', vehicleTint(0xd8d8d2));
  if (fine) {
    // The screen in two panes on a centre pillar, the destination box's
    // housing over it, louvres on the air conditioner, two roof hatches and
    // the fold-out ramp in the floor of the middle door, its hinge line.
    vehicleFront(g, body, 1, 1.16, 2.62, 0.025, 0.025, 'trim', vehicleDark, 0.004, 1, 6);
    vehicleHex(g, [[5.083, 2.6, -0.96], [5.083, 2.6, 0.96], [5.0, 2.6, 0.96], [5.0, 2.6, -0.96], [5.006, 2.97, -0.94], [5.006, 2.97, 0.94], [4.93, 2.97, 0.94], [4.93, 2.97, -0.94]], 'trim', [1.3, 1.3, 1.35], true);
    for (const k of [-1, 1]) vehicleFace(g, 0.6 + k * 0.5, 1, -0.7, 0.7, 3.1, 3.3, 'honey');
    for (const xh of [3.2, -3.4]) {
      vehicleBox(g, xh - 0.35, 3.07, -0.38, xh + 0.35, 3.13, 0.38, 'paint', vehicleTint(0xcfd0cc));
      vehicleBox(g, xh - 0.3, 3.13, -0.33, xh + 0.3, 3.16, 0.33, 'trim', [1.6, 1.6, 1.65]);
    }
    vehicleBox(g, -1.42, 0.325, -s.W / 2 + 0.03, -0.36, 0.336, -s.W / 2 + 0.85, 'chrome', vehicleTint(0x8a8f94));
    vehicleBox(g, -1.42, 0.336, -s.W / 2 + 0.83, -0.36, 0.338, -s.W / 2 + 0.85, 'trim');
    for (const k of [-1, 1]) {
      vehicleTube(g, [5.15, 2.75, k * 1.12], [5.5, 2.6, k * 1.3], 0.02, 5, 'trim');
      vehicleBox(g, 5.44, 2.05, k * 1.3 - 0.09, 5.52, 2.6, k * 1.3 + 0.09, 'trim');
    }
    vehicleSideLine(g, body, [[4.0, 0.36], [4.0, 1.18]]);
    // Joints between the body's side panels, under the windows.
    for (const k of [-1, 1])
      for (const xs of [4.4, 1.9, 0.9, -0.2, -1.5, -3.4, -4.5]) {
        if (k < 0 && doors.some(([a, b]) => xs > a - 0.06 && xs < b + 0.06)) continue;
        side(xs - 0.004, xs + 0.004, 0.36, 1.3, k, 'trim', vehicleDark, s.W / 2 + 0.007);
      }
    for (const x of [-4.2, 4.6]) vehicleDecal(g, body, 1, 1, (u, v) => vehicleAcross(x + 0.08 * u, 0.86 + 0.04 * v), 'amber', vehicleWhite, 0.003);
  }
  return g;
}
// Models that only move: the bus, and the two-wheelers upright with a rider.
// Built once, when traffic starts.
function vehicleMoving() {
  if (vehicleMoving.list) return vehicleMoving.list;
  const scoot = (fine, box) => {
      const g = vehicleScooter(fine, box);
      vehicleRider(g, { hip: [-0.4, 0.86], shoulder: [-0.25, 1.42], grip: [0.52, 1.0, 0.335], knee: [0.11, 0.87, 0.19], foot: [0.15, 0.37, 0.14] }, fine);
      return g;
    },
    bike = (fine) => {
      const g = vehicleMotorbike(fine, false);
      vehicleRider(g, { hip: [-0.27, 0.93], shoulder: [-0.1, 1.47], grip: [0.22, 1.117, 0.345], knee: [0.2, 0.8, 0.2], foot: [-0.02, 0.39, 0.22], coat: 0x2a2c30, legs: 0x343a48 }, fine);
      return g;
    };
  const bus = vehicleBus(true);
  vehicleMoving.list = [
    { name: 'bus', len: 10.5, wid: 2.49, high: vehicleGeometry(bus), low: vehicleGeometry(vehicleBus(false)), spec: { van: true, bus: true }, lamps: bus.lamps },
    { name: 'scooter', len: 1.8, wid: 0.66, high: vehicleGeometry(scoot(true)), low: vehicleGeometry(scoot(false)), spec: { bike: true }, lamps: { head: [0.68, 1.0, 0], tail: [-0.92, 0.63, 0], one: true } },
    { name: 'scooterBox', len: 1.9, wid: 0.66, high: vehicleGeometry(scoot(true, true)), low: vehicleGeometry(scoot(false, true)), spec: { bike: true }, lamps: { head: [0.68, 1.0, 0], tail: [-0.96, 0.87, 0], one: true } },
    { name: 'motorbike', len: 2.05, wid: 0.8, high: vehicleGeometry(bike(true)), low: vehicleGeometry(bike(false)), spec: { bike: true }, lamps: { head: [0.66, 0.857, 0], tail: [-0.99, 0.825, 0], one: true } },
  ];
  if (typeof vehicleKindOf === 'function') for (const m of vehicleMoving.list) vehicleKindOf(m.high, m.name);
  return vehicleMoving.list;
}
