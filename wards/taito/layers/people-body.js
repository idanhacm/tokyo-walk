// People, part one: the figures. Pedestrians and cyclists are original,
// procedural figures made here in code, with no assets: one rigged body in a
// bind pose, lofted from rings, with the parts a person may wear or carry
// (skirt, dress or coat, hair styles, bags, phone, umbrella, cap) folded in
// and hidden per person. Each vertex names its bone, how much of the bone's
// parent it follows at a joint, a colour zone and a little baked occlusion;
// near figures also carry strand coordinates for the hair and how far the
// face's features move with each person's own proportions.
// The vertex shader (peopleVertex) poses every person on the GPU from its
// gait phase, speed and pose: heel strike, knee flex, hip sway and pelvis
// turn, counter-turning shoulders, arm swing, a steady head, standing idles,
// a phone held up, sitting and pedalling. people-crowd.js decides where they
// walk. The near figure has a sculpted head (skull, brow, eye sockets, nose,
// lips, chin, jaw, ears) with generic features that never copy anyone, hands
// with fingers, hair as layered strands with jagged ends, and clothes whose
// folds, seams, collars, buttons and pockets are shaded as relief in the
// fragment shader, with cloth, knit, denim, wool and synthetic fabric and
// skin that light bleeds into (wrap lighting, warmer where it falls off).
// The body is built for a person 1.70 m tall (x their left, y up, z ahead)
// and scaled per person.
const PEOPLE_BONES = {
  pelvis: 0, chest: 1, head: 2, upperL: 3, foreL: 4, upperR: 5, foreR: 6,
  thighL: 7, shinL: 8, footL: 9, thighR: 10, shinR: 11, footR: 12,
};
// Colour zones. Zones from 7 up are parts a person may lack; bit z of the
// person's flags shows zone z.
const PEOPLE_ZONES = {
  skin: 0, torso: 1, arm: 2, hand: 3, leg: 4, shoe: 5, hair: 6, bob: 7, long: 8, bun: 9,
  skirt: 10, sleeve: 11, obi: 12, shoulderBag: 13, backpack: 14, handBag: 15, phone: 16,
  umbrella: 17, cap: 18, tail: 19,
};
// Bits of a person's second flags (pExtra.x): the fabric of the top (0 a
// cotton T-shirt, 1 knit, 2 a synthetic jacket, 3 a shirt) and of the
// trousers (0 cotton twill, 1 denim, 2 suit wool, 3 sportswear), where the
// hair parts, a double eyelid, a shadow of stubble, leather shoes, bare legs.
const PEOPLE_F2 = { top: 0, bottom: 2, partRight: 4, partMiddle: 5, lid: 6, stubble: 7, leather: 8, bare: 9, puffer: 10 };
// Half the width, in metres, over which a figure's levels of detail cross
// fade (dithered) at each band's edge.
const PEOPLE_FADE = 1.5;
// The head's profile, low to high: [y, half width, front, back, centre z].
const peopleHead = [
  [1.455, 0.038, 0.03, 0.04, -0.005],
  [1.478, 0.048, 0.072, 0.042, 0],
  [1.5, 0.06, 0.083, 0.06, 0],
  [1.525, 0.067, 0.089, 0.078, 0],
  [1.555, 0.071, 0.093, 0.09, 0],
  [1.585, 0.074, 0.093, 0.097, 0],
  [1.615, 0.076, 0.091, 0.1, 0],
  [1.645, 0.074, 0.083, 0.099, 0],
  [1.67, 0.066, 0.071, 0.09, 0],
  [1.688, 0.05, 0.053, 0.068, 0],
  [1.698, 0.028, 0.03, 0.038, 0],
];
const peopleSmooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// The skull's section at height y, smoothly through the profile: [half
// width, front, back, centre z].
function peopleSkull(y) {
  const H = peopleHead;
  let i = 0;
  while (i < H.length - 2 && H[i + 1][0] < y) i++;
  const t = clamp((y - H[i][0]) / (H[i + 1][0] - H[i][0]), 0, 1),
    a = H[Math.max(0, i - 1)],
    b = H[i],
    c = H[i + 1],
    d = H[Math.min(H.length - 1, i + 2)];
  const out = [];
  for (let k = 1; k <= 4; k++) {
    const p0 = a[k],
      p1 = b[k],
      p2 = c[k],
      p3 = d[k];
    out.push(Math.max(0, 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)));
  }
  out[3] = b[4] + (c[4] - b[4]) * t;
  return out;
}
// A point on the head at height y and angle a (0 to the left, PI/2 ahead),
// pushed out by `out`, for the hair and the cap.
// The hairline's height round the head, from the front (s = 1) over the
// ears (0) to the nape (-1); the shader paints the scalp up to it.
const peopleHairline = (s) => (s > 0 ? 1.603 + 0.045 * s ** 1.3 : 1.603 - 0.078 * (-s) ** 1.6);
function peopleHeadAt(y, a, out) {
  const [w, f, b, cz] = peopleSkull(clamp(y, peopleHead[0][0], peopleHead[peopleHead.length - 1][0])),
    c = Math.cos(a),
    s = Math.sin(a);
  return [(w + out) * c, y, cz + ((s > 0 ? f : b) + out) * s];
}
// The face's relief in front of the skull at (x, y), in metres: brow ridge,
// eye sockets and lids, nose with its wings, cheekbones, lips and the line
// between them, the hollow under the lower lip, the chin. Returns the relief
// and how much of it a person's proportions scale (prominence) and soften
// (brow). Generic proportions: no one's likeness.
function peopleFace(x, y) {
  const g = (v, c, w) => Math.exp(-(((v - c) / w) ** 2)),
    ax = Math.abs(x);
  const brow = 0.0034 * g(y, 1.6135, 0.0065) * g(ax, 0.027, 0.028) + 0.0012 * g(y, 1.607, 0.008) * g(x, 0, 0.012),
    socket = -0.0068 * g(y, 1.594, 0.0085) * g(ax, 0.0315, 0.0145) - 0.0018 * g(y, 1.6025, 0.004) * g(ax, 0.031, 0.012) + 0.0026 * g(y, 1.5905, 0.0042) * g(ax, 0.0315, 0.0085),
    t = clamp((1.6015 - y) / 0.052, 0, 1),
    nose = (0.0022 + 0.0158 * t ** 1.55) * peopleSmooth(1.5355, 1.5505, y) * g(x, 0, 0.0072 + 0.0045 * t * t) + 0.0058 * g(y, 1.5435, 0.0052) * g(ax, 0.0132, 0.0062),
    cheek = 0.0046 * g(y, 1.5725, 0.012) * g(ax, 0.05, 0.016) + 0.0018 * g(y, 1.547, 0.014) * g(ax, 0.043, 0.014),
    lips = 0.0042 * g(y, 1.5245, 0.0042) * g(x, 0, 0.0205) - 0.0008 * g(x, 0, 0.003) * g(y, 1.531, 0.005) - 0.0022 * g(y, 1.5185, 0.0016) * g(x, 0, 0.022) + 0.0042 * g(y, 1.5115, 0.0045) * g(x, 0, 0.0185) - 0.0015 * g(y, 1.519, 0.004) * g(ax, 0.024, 0.004),
    chin = -0.0018 * g(y, 1.4995, 0.004) * g(x, 0, 0.02) + 0.0058 * g(y, 1.484, 0.0085) * g(x, 0, 0.019);
  return [brow + socket + nose + cheek + lips + chin, nose + chin * 0.8 + brow * 0.5 + cheek * 0.3, brow * 0.7];
}
// The figure at one level of detail: 0 near, 1 mid, 2 far.
function peopleBody(lod) {
  const P = [],
    K = [],
    HU = [],
    FM = [],
    I = [],
    B = PEOPLE_BONES,
    Z = PEOPLE_ZONES,
    n3 = (a, b, c) => [a, b, c][lod];
  // A vertex: position, [bone, parent share, zone, occlusion], strand
  // coordinates (hair) and the face's three morph weights.
  const vert = (x, y, z, bone, w, zone, ao, hu = 0, hv = 0, fa = 0, fb = 0, fc = 0) => {
    P.push(x, y, z);
    K.push(bone, w, zone, ao);
    HU.push(hu, hv);
    FM.push(fa, fb, fc);
    return P.length / 3 - 1;
  };
  // Rings round the vertical, low to high: [y, rx, front, back, cx, cz, d]
  // where d is the coarsest detail that keeps the ring. at(y, x, z, a) gives
  // [bone, parent share, zone, occlusion, ...strand and face values]. arc:
  // an open shell between angles; flip turns the faces inside out.
  function loft(rings, n, at, { sq = 2, bottom = false, top = null, arc = null, flip = false } = {}) {
    rings = rings.filter((r) => (r[6] ?? 2) >= lod);
    if (n < 3 || rings.length < 2) return;
    const first = P.length / 3,
      e = 2 / sq;
    for (const [y, rx, rf, rb, cx = 0, cz = 0] of rings)
      for (let j = 0; j < n; j++) {
        const a = arc ? arc[0] + ((arc[1] - arc[0]) * j) / (n - 1) : ((j + 0.5) / n) * 2 * PI,
          c = Math.cos(a),
          s = Math.sin(a),
          x = cx + Math.sign(c) * Math.abs(c) ** e * rx,
          z = cz + Math.sign(s) * Math.abs(s) ** e * (s > 0 ? rf : rb);
        vert(x, y, z, ...at(y, x, z, a));
      }
    const m = arc ? n - 1 : n;
    for (let i = 0; i + 1 < rings.length; i++)
      for (let j = 0; j < m; j++) {
        const a = first + i * n + j,
          b = first + i * n + ((j + 1) % n),
          c = a + n,
          d = b + n;
        if (flip) I.push(a, b, c, b, d, c);
        else I.push(a, c, b, b, c, d);
      }
    if (bottom && !arc) {
      const [y, , , , cx = 0, cz = 0] = rings[0],
        v = vert(cx, y - 0.004, cz, ...at(y, cx, cz, 0));
      for (let j = 0; j < n; j++) I.push(v, first + j, first + ((j + 1) % n));
    }
    if (top !== null && !arc) {
      const last = first + (rings.length - 1) * n,
        [, , , , cx = 0, cz = 0] = rings[rings.length - 1],
        v = vert(cx, top, cz, ...at(top, cx, cz, 0));
      for (let j = 0; j < n; j++) I.push(v, last + ((j + 1) % n), last + j);
    }
    return first;
  }
  // Rows of n + 1 points round (the last on the first, so strand textures
  // wrap without a seam), low to high: point(i, f) gives a vertex's values
  // for row i at fraction f round. Returns the first vertex.
  function band(rows, n, point, flip = false) {
    const first = P.length / 3;
    for (let i = 0; i < rows; i++) for (let j = 0; j <= n; j++) vert(...point(i, j / n));
    for (let i = 0; i + 1 < rows; i++)
      for (let j = 0; j < n; j++) {
        const a = first + i * (n + 1) + j,
          b = a + 1,
          c = a + n + 1,
          d = c + 1;
        if (flip) I.push(a, b, c, b, d, c);
        else I.push(a, c, b, b, c, d);
      }
    return first;
  }
  // Rings along z in the x-y plane, back to front: [z, half width, height,
  // d]; a sole flat on the ground.
  function shoe(cx, rings, n, at) {
    rings = rings.filter((r) => (r[3] ?? 2) >= lod);
    const first = P.length / 3;
    for (const [z, hw, h] of rings)
      for (let j = 0; j < n; j++) {
        const a = ((j + 0.5) / n) * 2 * PI,
          c = Math.cos(a),
          s = Math.sin(a),
          x = cx + Math.sign(c) * Math.abs(c) ** 0.7 * hw,
          y = Math.max(0, h * (0.5 + 0.5 * Math.sign(s) * Math.abs(s) ** 0.7));
        vert(x, y, z, ...at(x, y, z));
      }
    for (let i = 0; i + 1 < rings.length; i++)
      for (let j = 0; j < n; j++) {
        const a = first + i * n + j,
          b = first + i * n + ((j + 1) % n),
          c = a + n,
          d = b + n;
        I.push(a, b, c, b, d, c);
      }
    // Heel and toe caps.
    const [z0, , h0] = rings[0],
      [z1, , h1] = rings[rings.length - 1],
      back = vert(cx, h0 * 0.45, z0 - 0.004, ...at(cx, h0 * 0.45, z0)),
      front = vert(cx, h1 * 0.4, z1 + 0.006, ...at(cx, h1 * 0.4, z1)),
      last = first + (rings.length - 1) * n;
    for (let j = 0; j < n; j++) {
      I.push(back, first + ((j + 1) % n), first + j);
      I.push(front, last + j, last + ((j + 1) % n));
    }
  }
  // A box with its own vertices per face.
  function box(cx, cy, cz, sx, sy, sz, bone, w, zone, ao = 1) {
    const faces = [
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
      [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
      [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
    ];
    const h = [sx / 2, sy / 2, sz / 2];
    for (const [nn, u, v] of faces) {
      const first = P.length / 3;
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const o = [0, 1, 2].map((k) => (nn[k] + p * u[k] + q * v[k]) * h[k]);
        vert(cx + o[0], cy + o[1], cz + o[2], bone, w, zone, ao);
      }
      I.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  // A box with rounded edges and domed ends: superellipse rings along y.
  // Near and mid only; the far figure keeps plain boxes.
  function rbox(cx, cy, cz, sx, sy, sz, bone, w, zone, ao = 1) {
    if (lod === 2) return box(cx, cy, cz, sx, sy, sz, bone, w, zone, ao);
    const hx = sx / 2,
      hy = sy / 2,
      hz = sz / 2,
      k = lod ? [[-1, 0.7], [-0.9, 1], [0.9, 1], [1, 0.7]] : [[-1, 0.62], [-0.975, 0.88], [-0.9, 1], [0.9, 1], [0.975, 0.88], [1, 0.62]];
    loft(
      k.map(([t, s]) => [cy + t * hy, hx * s, hz * s, hz * s, cx, cz]),
      n3(16, 10, 4),
      (y) => [bone, w, zone, y < cy - hy * 0.8 ? ao * 0.85 : ao],
      { sq: 4.5, bottom: true, top: cy + hy + 0.002 },
    );
  }
  // A round rod from p to q, for straps and handles.
  function rod(p, q, r, bone, w, zone, n = 4) {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
      l = Math.hypot(...d) || 1,
      dn = d.map((v) => v / l),
      ref = Math.abs(dn[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      u = [dn[1] * ref[2] - dn[2] * ref[1], dn[2] * ref[0] - dn[0] * ref[2], dn[0] * ref[1] - dn[1] * ref[0]],
      ul = Math.hypot(...u) || 1,
      uu = u.map((v) => v / ul),
      vv = [dn[1] * uu[2] - dn[2] * uu[1], dn[2] * uu[0] - dn[0] * uu[2], dn[0] * uu[1] - dn[1] * uu[0]],
      first = P.length / 3;
    for (const c of [p, q])
      for (let j = 0; j < n; j++) {
        const a = (j / n) * 2 * PI,
          k0 = Math.cos(a) * r,
          k1 = Math.sin(a) * r;
        vert(c[0] + uu[0] * k0 + vv[0] * k1, c[1] + uu[1] * k0 + vv[1] * k1, c[2] + uu[2] * k0 + vv[2] * k1, bone, w, zone, 0.85);
      }
    for (let j = 0; j < n; j++) {
      const a = first + j,
        b = first + ((j + 1) % n);
      I.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const smooth = peopleSmooth;
  // The torso, waist down to the neck.
  loft(
    [
      [0.77, 0.08, 0.05, 0.06, 0, 0, 2],
      [0.8, 0.135, 0.075, 0.09, 0, 0, 1],
      [0.84, 0.16, 0.085, 0.11, 0, 0, 2],
      [0.89, 0.168, 0.088, 0.115, 0, 0, 1],
      [0.95, 0.16, 0.085, 0.1, 0, 0, 0],
      [1.01, 0.146, 0.085, 0.085, 0, 0, 2],
      [1.08, 0.15, 0.09, 0.085, 0, 0, 0],
      [1.15, 0.16, 0.1, 0.09, 0, 0, 1],
      [1.22, 0.17, 0.108, 0.092, 0, 0, 0],
      [1.29, 0.178, 0.105, 0.095, 0, 0, 2],
      [1.345, 0.184, 0.092, 0.09, 0, 0, 0],
      [1.385, 0.182, 0.076, 0.078, 0, -0.005, 1],
      [1.41, 0.154, 0.062, 0.065, 0, -0.009, 2],
      [1.426, 0.103, 0.054, 0.058, 0, -0.011, 1],
      [1.44, 0.058, 0.05, 0.055, 0, -0.012, 0],
      [1.48, 0.05, 0.047, 0.05, 0, -0.014, 1],
      [1.512, 0.046, 0.044, 0.046, 0, -0.012, 2],
    ],
    n3(20, 10, 6),
    (y, x, z) => {
      const crotch = y < 0.83 ? 0.6 + 0.4 * smooth(0.77, 0.86, y) : 1,
        chin = y > 1.44 && z > 0 ? 0.72 : 1;
      if (y >= 1.43) return [B.head, y > 1.5 ? 0.35 : y > 1.46 ? 0.6 : 0.88, Z.skin, chin];
      if (y < 0.95) return [B.pelvis, 0, Z.torso, crotch];
      if (y < 1.1) return [B.chest, smooth(1.1, 0.95, y), Z.torso, 1];
      return [B.chest, 0, Z.torso, Math.abs(x) > 0.12 && y > 1.16 && y < 1.37 ? 0.72 : 1];
    },
    { sq: 2.25, bottom: true },
  );
  for (const s of [1, -1]) {
    const upper = s > 0 ? B.upperL : B.upperR,
      fore = s > 0 ? B.foreL : B.foreR,
      thigh = s > 0 ? B.thighL : B.thighR,
      shin = s > 0 ? B.shinL : B.shinR,
      foot = s > 0 ? B.footL : B.footR,
      ax = s * 0.175;
    // Arm, wrist to shoulder, hanging straight down.
    loft(
      [
        [0.83, 0.022, 0.028, 0.026, ax, -0.01, 2],
        [0.88, 0.028, 0.031, 0.03, ax, -0.01, 0],
        [0.96, 0.034, 0.036, 0.034, ax, -0.01, 1],
        [1.04, 0.037, 0.038, 0.037, ax, -0.01, 0],
        [1.085, 0.036, 0.036, 0.04, ax, -0.01, 2],
        [1.15, 0.04, 0.042, 0.041, ax, -0.01, 0],
        [1.24, 0.044, 0.046, 0.043, ax, -0.01, 1],
        [1.33, 0.047, 0.048, 0.047, ax, -0.01, 0],
        [1.37, 0.044, 0.046, 0.045, ax - s * 0.006, -0.01, 2],
        [1.39, 0.036, 0.038, 0.036, ax - s * 0.014, -0.01, 1],
        [1.402, 0.022, 0.024, 0.022, ax - s * 0.026, -0.01, 2],
      ],
      n3(10, 6, 4),
      (y, x) => {
        const inner = s * (x - ax) < 0 && y > 1.2 ? 0.8 + 0.2 * smooth(1.28, 1.36, y) : 1;
        if (y > 1.365) return [upper, 0.85 * smooth(1.345, 1.41, y), Z.arm, inner];
        if (y > 1.1) return [upper, 0, Z.arm, inner];
        if (y > 1.03) return [fore, 0.7 * smooth(1.03, 1.1, y), Z.arm, 0.92];
        return [fore, 0, Z.arm, 1];
      },
    );
    if (lod === 0) {
      // The hand: a palm from the wrist to the knuckles, four fingers
      // hanging slightly curled toward the palm (which faces the thigh)
      // and a thumb in front.
      const hx = ax - s * 0.003,
        hz = 0.003;
      loft(
        [
          [0.748, 0.0128, 0.039, 0.037, hx - s * 0.002, hz],
          [0.77, 0.0148, 0.041, 0.038, hx - s * 0.001, hz],
          [0.8, 0.017, 0.038, 0.035, hx, hz],
          [0.822, 0.019, 0.031, 0.029, ax, hz - 0.004],
          [0.842, 0.021, 0.027, 0.025, ax, -0.007],
        ],
        8,
        (y) => [fore, 0, Z.hand, y < 0.76 ? 0.9 : 1],
        { bottom: true },
      );
      for (const [fz, len, r0, ky] of [[0.0265, 0.07, 0.0088, 0.751], [0.0088, 0.078, 0.0092, 0.748], [-0.009, 0.073, 0.0087, 0.749], [-0.0255, 0.058, 0.0077, 0.753]])
        loft(
          [1, 0.72, 0.42, 0.15, -0.03].map((t) => {
            const r = r0 * (1 - 0.24 * Math.max(t, 0));
            return [ky + 0.004 - len * t, r * 0.9, r, r, hx - s * 0.021 * Math.max(t, 0) ** 1.7, hz + fz + 0.003 * t];
          }),
          5,
          (y) => [fore, 0, Z.hand, y < ky - len * 0.55 ? 0.97 : 0.86],
          { bottom: true },
        );
      loft(
        [
          [0.737, 0.0074, 0.0074, 0.0074, hx - s * 0.019, hz + 0.044],
          [0.755, 0.0092, 0.0092, 0.0092, hx - s * 0.017, hz + 0.042],
          [0.776, 0.0106, 0.0106, 0.0106, hx - s * 0.014, hz + 0.037],
          [0.802, 0.0122, 0.0122, 0.0122, hx - s * 0.01, hz + 0.028],
        ],
        5,
        () => [fore, 0, Z.hand, 0.9],
        { bottom: true },
      );
    } else {
      // Hand, fingers together, and a thumb.
      loft(
        [
          [0.645, 0.008, 0.016, 0.016, ax - s * 0.004, 0.004, 2],
          [0.668, 0.014, 0.03, 0.028, ax - s * 0.004, 0.004, 1],
          [0.705, 0.016, 0.036, 0.032, ax - s * 0.004, 0.004, 1],
          [0.75, 0.019, 0.039, 0.035, ax - s * 0.004, 0.004, 1],
          [0.8, 0.02, 0.037, 0.033, ax - s * 0.004, 0.002, 2],
          [0.838, 0.02, 0.028, 0.026, ax, -0.006, 1],
        ],
        n3(6, 5, 4),
        () => [fore, 0, Z.hand, 1],
        { bottom: true },
      );
      if (lod === 1)
        loft(
          [
            [0.742, 0.008, 0.009, 0.009, ax - s * 0.013, 0.04],
            [0.81, 0.012, 0.013, 0.013, ax - s * 0.008, 0.022],
          ],
          4,
          () => [fore, 0, Z.hand, 0.9],
          { bottom: true },
        );
    }
    // Leg, ankle to hip.
    const lx = s * 0.085;
    loft(
      [
        [0.075, 0.032, 0.033, 0.034, lx, 0, 2],
        [0.11, 0.03, 0.031, 0.034, lx, 0, 0],
        [0.17, 0.034, 0.035, 0.04, lx, 0, 1],
        [0.25, 0.042, 0.04, 0.05, lx, 0, 0],
        [0.33, 0.05, 0.045, 0.064, lx, 0, 2],
        [0.4, 0.048, 0.046, 0.057, lx, 0, 0],
        [0.462, 0.05, 0.052, 0.05, lx, 0, 1],
        [0.505, 0.052, 0.054, 0.052, lx, 0, 0],
        [0.58, 0.058, 0.06, 0.058, lx, 0, 2],
        [0.68, 0.067, 0.068, 0.067, lx, 0, 0],
        [0.78, 0.076, 0.077, 0.076, lx, 0, 1],
        [0.86, 0.084, 0.085, 0.086, lx, 0, 0],
        [0.915, 0.08, 0.08, 0.085, lx, 0, 2],
      ],
      n3(12, 7, 5),
      (y, x) => {
        const inner = s * (x - lx) < -0.02 && y > 0.7 ? 0.7 : 1;
        if (y > 0.84) return [thigh, 0.8 * smooth(0.84, 0.91, y), Z.leg, inner];
        if (y > 0.5) return [thigh, 0, Z.leg, inner];
        if (y > 0.44) return [shin, 0.75 * smooth(0.44, 0.5, y), Z.leg, 1];
        return [shin, 0, Z.leg, 1];
      },
    );
    // Shoe, heel to toe, with the ankle above z = 0.
    shoe(
      s * 0.087,
      [
        [-0.068, 0.028, 0.05, 2],
        [-0.055, 0.04, 0.075, 1],
        [-0.03, 0.045, 0.092, 0],
        [0.01, 0.046, 0.092, 2],
        [0.06, 0.048, 0.072, 0],
        [0.11, 0.05, 0.056, 1],
        [0.155, 0.048, 0.044, 0],
        [0.188, 0.04, 0.036, 2],
        [0.208, 0.022, 0.024, 1],
      ],
      n3(10, 6, 4),
      (x, y) => [foot, y > 0.06 ? 0.55 * smooth(0.06, 0.092, y) : 0, Z.shoe, y < 0.012 ? 0.8 : 1],
    );
    // Wide yukata sleeves, hanging behind the forearm.
    loft(
      [
        [0.85, 0.05, 0.1, 0.19, ax, -0.01, 2],
        [0.9, 0.056, 0.11, 0.2, ax, -0.01, 1],
        [1.1, 0.06, 0.11, 0.2, ax, -0.01, 2],
        [1.3, 0.062, 0.09, 0.14, ax, -0.01, 1],
        [1.39, 0.058, 0.06, 0.07, ax, -0.01, 2],
      ],
      n3(8, 6, 4),
      (y) => (y > 1.12 ? [upper, 0, Z.sleeve, 1] : [fore, y > 1.0 ? 0.5 : 0, Z.sleeve, y < 0.9 ? 0.8 : 1]),
      { bottom: true },
    );
  }
  if (lod < 2) {
    // The sculpted head: rings up the skull, denser across the face, with
    // the face's relief pressed in front; each vertex keeps how far it moves
    // with a person's prominence, jaw width and softness.
    const n = lod ? 14 : 28,
      ys = lod
        ? [1.452, 1.47, 1.487, 1.503, 1.515, 1.525, 1.537, 1.549, 1.563, 1.579, 1.593, 1.607, 1.622, 1.645, 1.67, 1.69, 1.701]
        : [1.452, 1.459, 1.466, 1.473, 1.48, 1.487, 1.494, 1.5, 1.506, 1.511, 1.515, 1.519, 1.523, 1.528, 1.533, 1.538, 1.5435, 1.549, 1.555, 1.562, 1.569, 1.576, 1.583, 1.5895, 1.596, 1.6025, 1.609, 1.616, 1.624, 1.634, 1.646, 1.659, 1.672, 1.684, 1.694, 1.701],
      e = 2 / 2.05,
      k0 = lod ? 0.62 : 0.42,
      first = P.length / 3;
    for (const y of ys) {
      const [hw, rf, rb, cz] = peopleSkull(y);
      for (let j = 0; j < n; j++) {
        const t = ((j + 0.5) / n) * 2 - 1,
          a = PI / 2 + PI * (k0 * t + (1 - k0) * t ** 3),
          c = Math.cos(a),
          s = Math.sin(a),
          // The lower face narrows to the chin in front of the jaw's angle.
          taper = 1 - 0.22 * Math.exp(-(((y - 1.488) / 0.034) ** 2)) * Math.max(s, 0) ** 1.4,
          x = Math.sign(c) * Math.abs(c) ** e * hw * taper;
        let z = cz + Math.sign(s) * Math.abs(s) ** e * (s > 0 ? rf : rb);
        const front = smooth(0.05, 0.5, s),
          [dz, mA, mC] = peopleFace(x, y),
          jaw = Math.sign(x) * 0.0045 * Math.exp(-(((y - 1.5) / 0.024) ** 2)) * Math.abs(c) ** 0.7;
        z += front * dz;
        const ao = (y < 1.49 && z > -0.01 ? 0.75 : 1) * clamp(1 + front * Math.min(dz, 0) * 26, 0.72, 1);
        vert(x, y, z, B.head, 0, Z.skin, ao, 0, 0, front * mA * 0.35, jaw, front * mC);
      }
    }
    for (let i = 0; i + 1 < ys.length; i++)
      for (let j = 0; j < n; j++) {
        const a = first + i * n + j,
          b = first + i * n + ((j + 1) % n);
        I.push(a, a + n, b, b, a + n, b + n);
      }
    const last = first + (ys.length - 1) * n,
      pole = vert(0, 1.706, -0.004, B.head, 0, Z.skin, 1);
    for (let j = 0; j < n; j++) I.push(pole, last + ((j + 1) % n), last + j);
    // Ears: flattened shells, tilted back, their back edges standing off
    // the head, darker in the bowl and on the side toward the head.
    for (const s of [1, -1]) {
      const rows = lod ? 4 : 6,
        m = lod ? 6 : 8,
        tilt = 0.2,
        yaw = 0.38,
        U = [0, Math.cos(tilt), -Math.sin(tilt)],
        D0 = [0, Math.sin(tilt), Math.cos(tilt)],
        UxD = [U[1] * D0[2] - U[2] * D0[1], U[2] * D0[0] - U[0] * D0[2], U[0] * D0[1] - U[1] * D0[0]],
        th = -s * yaw,
        D = D0.map((v, k) => v * Math.cos(th) + UxD[k] * Math.sin(th)),
        O0 = [U[1] * D[2] - U[2] * D[1], U[2] * D[0] - U[0] * D[2], U[0] * D[1] - U[1] * D[0]],
        O = O0[0] * s > 0 ? O0 : O0.map((v) => -v),
        C = [s * 0.0738, 1.5755, -0.0118],
        e0 = P.length / 3;
      for (let i = 0; i < rows; i++) {
        const t = -1 + (2 * (i + 0.5)) / rows,
          r = Math.sqrt(1 - t * t);
        for (let j = 0; j < m; j++) {
          const f = ((j + 0.5) / m) * 2 * PI,
            dd = 0.0165 * (0.86 + 0.14 * t) * r * Math.cos(f),
            oo = 0.0062 * r * Math.sin(f) + 0.002 - 0.006 * Math.min(Math.cos(f), 0) * r,
            p = [0, 1, 2].map((k) => C[k] + U[k] * 0.031 * t + D[k] * dd + O[k] * oo);
          vert(p[0], p[1], p[2], B.head, 0, Z.skin, Math.sin(f) < 0 ? 0.72 : 1 - 0.22 * r * Math.max(Math.sin(f), 0) * (1 - Math.abs(Math.cos(f))));
        }
      }
      for (let i = 0; i + 1 < rows; i++)
        for (let j = 0; j < m; j++) {
          const a = e0 + i * m + j,
            b = e0 + i * m + ((j + 1) % m);
          if (s > 0) I.push(a, b, a + m, b, b + m, a + m);
          else I.push(a, a + m, b, b, a + m, b + m);
        }
      const lo = vert(...[0, 1, 2].map((k) => C[k] - U[k] * 0.031), B.head, 0, Z.skin, 0.9),
        hi = vert(...[0, 1, 2].map((k) => C[k] + U[k] * 0.031), B.head, 0, Z.skin, 1),
        top = e0 + (rows - 1) * m;
      for (let j = 0; j < m; j++) {
        const j1 = (j + 1) % m;
        if (s > 0) I.push(lo, e0 + j1, e0 + j), I.push(hi, top + j, top + j1);
        else I.push(lo, e0 + j, e0 + j1), I.push(hi, top + j1, top + j);
      }
    }
  } else {
    // The far head: a few rings.
    loft(
      peopleHead.map((r, i) => [r[0], r[1], r[2], r[3], 0, r[4], [1, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0][i]]),
      6,
      (y, x, z) => [B.head, 0, Z.skin, y < 1.49 && z > -0.01 ? 0.75 : 1],
      { top: 1.702 },
    );
  }
  // Hair. Strand coordinates: u round the head (whole repeats), v from the
  // roots (0) to the ends (1); the near shader cuts the ends into strands.
  // A cap over the crown down to the hairline, which sits on the forehead,
  // above the ears and low at the nape (a fringe is brought down over the
  // forehead in the shader); near figures add a loose outer layer.
  const hairline = (a) => peopleHairline(Math.sin(a));
  for (const layer of lod ? [0] : [0, 1]) {
    const n = n3(24, 12, 6),
      us = [[1, 0.955, 0.9, 0.82, 0.72, 0.61, 0.49, 0.37, 0.25, 0.14, 0.05], [1, 0.85, 0.6, 0.3], [1, 0.5]][lod],
      reps = n3(7, 4, 2),
      first = band(us.length, n, (i, f) => {
        const a = f * 2 * PI,
          u = us[i],
          y = 1.704 - u * (1.704 - hairline(a)),
          [x, , z] = peopleHeadAt(y, a, 0.004 + 0.015 * (1 - u) ** 0.7 + layer * (0.0035 + 0.004 * (1 - u))),
          fringe = smooth(0.5, 1, u) * smooth(0.3, 0.85, Math.sin(a));
        return [x, y, z, B.head, 0, Z.hair, u > 0.9 ? 0.85 : 1, f * reps, u, layer, fringe, 0];
      }),
      last = first + (us.length - 1) * (n + 1),
      pole = vert(0, 1.716 + layer * 0.007, -0.004, B.head, 0, Z.hair, 1, reps / 2, 0, layer, 0, 0);
    for (let j = 0; j < n; j++) I.push(pole, last + j + 1, last + j);
  }
  // Bob: hair hanging to the jaw at the sides and back, open at the face,
  // with an inner face.
  {
    const n = n3(17, 8, 5),
      ys = [[1.475, 1.488, 1.505, 1.53, 1.565, 1.6, 1.635], [1.475, 1.55, 1.635], [1.475, 1.635]][lod],
      arc = [PI / 2 + 0.95, PI / 2 + 2 * PI - 0.95],
      reps = n3(6, 3, 1);
    for (const inner of lod === 2 ? [0] : [0, 1])
      loft(
        ys.map((y) => {
          const [xs] = peopleHeadAt(Math.max(y, 1.585), 0, 0),
            [, , zf] = peopleHeadAt(Math.max(y, 1.585), PI / 2, 0),
            [, , zb] = peopleHeadAt(Math.max(y, 1.585), -PI / 2, 0),
            f = 0.017 + 0.014 * clamp((1.6 - y) / 0.125, 0, 1) - (lod ? 0 : 0.011 * smooth(1.492, 1.475, y)) - inner * 0.004;
          return [y, xs + f, zf + f, -zb + f, 0, 0];
        }),
        n,
        (y, x, z, a) => [B.head, 0, Z.bob, (y < 1.5 ? 0.8 : 1) * (inner ? 0.7 : 1), ((a - arc[0]) / (arc[1] - arc[0])) * reps, (1.635 - y) / 0.16],
        { arc, flip: !!inner },
      );
  }
  // Long hair down the back, with an inner face.
  {
    const n = n3(11, 6, 4),
      ys = [[1.22, 1.27, 1.33, 1.39, 1.45, 1.51, 1.55, 1.58], [1.22, 1.38, 1.53, 1.58], [1.22, 1.45, 1.58]][lod],
      arc = [(3 * PI) / 2 - 1.2, (3 * PI) / 2 + 1.2],
      reps = n3(4, 2, 1);
    for (const inner of lod === 2 ? [0] : [0, 1])
      loft(
        ys.map((y) => {
          const back = (y > 1.47 ? -peopleHeadAt(Math.max(y, 1.52), -PI / 2, 0)[2] + 0.02 : 0.118 + 0.02 * (1.47 - y) - 0.06 * clamp((1.3 - y) / 0.1, 0, 1)) - inner * 0.006;
          return [y, 0.09 + 0.04 * clamp((1.5 - y) / 0.2, 0, 1) - 0.035 * clamp((1.3 - y) / 0.08, 0, 1) - inner * 0.005, 0.06, back, 0, 0];
        }),
        n,
        (y, x, z, a) => [B.head, y >= 1.5 ? 0 : y > 1.4 ? 0.7 * (1.5 - y) * 10 : 0.95, Z.long, (y < 1.3 ? 0.85 : 1) * (inner ? 0.7 : 1), ((a - arc[0]) / (arc[1] - arc[0])) * reps, (1.58 - y) / 0.36],
        { arc, flip: !!inner },
      );
  }
  if (lod < 2) {
    // Bun at the back of the crown, and a ponytail with its tie.
    const nb = n3(10, 6, 0),
      rows = lod ? 4 : 6;
    band(rows + 1, nb, (i, f) => {
      const t = i / rows,
        y = 1.665 - 0.042 + 0.084 * t,
        r = Math.sqrt(Math.max(0.042 ** 2 - (y - 1.665) ** 2, 0)) + 0.004,
        a = f * 2 * PI;
      return [Math.cos(a) * r, y, -0.112 + Math.sin(a) * r, B.head, 0, Z.bun, 1, f * 2, 0.15 + 0.5 * t];
    });
    const nt = n3(8, 4, 0),
      tail = [
        [1.4, 0.008, -0.142],
        [1.44, 0.02, -0.142],
        [1.5, 0.028, -0.138],
        [1.56, 0.032, -0.128],
        [1.6, 0.028, -0.118],
        [1.625, 0.022, -0.11],
      ].filter((r, i) => lod === 0 || i % 2 === 0 || i === 5);
    band(tail.length, nt, (i, f) => {
      const [y, r, cz] = tail[i],
        a = f * 2 * PI;
      return [Math.cos(a) * r, y, cz + Math.sin(a) * r, B.head, y > 1.55 ? 0 : 0.6, Z.tail, 1, f * 2, (1.625 - y) / 0.225];
    });
    if (lod === 0) loft([[1.598, 0.03, 0.03, 0.03, 0, -0.12], [1.612, 0.027, 0.027, 0.027, 0, -0.116]], 8, () => [B.head, 0, Z.tail, 0.6, 0, 0.02]);
  }
  // Cap with a visor.
  {
    const n = n3(14, 8, 5),
      rings = [1.628, 1.66, 1.69, 1.712].map((y) => {
        const [x] = peopleHeadAt(Math.min(y, 1.69), 0, 0.022),
          [, , zf] = peopleHeadAt(Math.min(y, 1.69), PI / 2, 0.022),
          [, , zb] = peopleHeadAt(Math.min(y, 1.69), -PI / 2, 0.022),
          k = y > 1.69 ? 0.7 : 1;
        return [y, x * k, zf * k, -zb * k, 0, 0];
      });
    loft(lod === 2 ? [rings[0], rings[3]] : rings, n, () => [B.head, 0, Z.cap, 1], { top: 1.722 });
    if (lod < 2) {
      const m = 6,
        first = P.length / 3;
      for (const [out, dy] of [[0, 0], [0.07, -0.012]])
        for (let j = 0; j < m; j++) {
          const a = PI / 2 - 1.05 + (2.1 * j) / (m - 1),
            [x, y, z] = peopleHeadAt(1.628, a, 0.022 + out * Math.sin(a) ** 2);
          vert(x, y + dy, z, B.head, 0, Z.cap, 1);
          vert(x, y + dy - 0.006, z, B.head, 0, Z.cap, 0.7);
        }
      for (let j = 0; j + 1 < m; j++) {
        const a = first + j * 2,
          b = first + (j + 1) * 2,
          c = first + m * 2 + j * 2,
          d = first + m * 2 + (j + 1) * 2;
        I.push(a, b, c, b, d, c);
        I.push(a + 1, c + 1, b + 1, b + 1, c + 1, d + 1);
      }
    }
  }
  // Skirt, dress or coat skirt: hips to a knee-length hem in the body; the
  // shader moves the hem per person (the occlusion slot carries how far down
  // the skirt a ring is) and flares it. Each side follows its thigh more
  // toward the hem.
  {
    const us = [[1, 0.8, 0.6, 0.4, 0.18, 0], [1, 0.6, 0.18, 0], [1, 0.4, 0]][lod];
    loft(
      us.map((u) => {
        const y = 1.035 - u * (1.035 - 0.47),
          hip = smooth(0, 0.18, u);
        return [y, 0.156 + 0.024 * hip, 0.094 + 0.008 * hip, 0.092 + 0.036 * hip, 0, 0];
      }),
      n3(20, 10, 6),
      (y, x) => {
        const u = (1.035 - y) / (1.035 - 0.47);
        return [x > 0 ? B.thighL : B.thighR, 1 - 0.62 * smooth(0.12, 1, u), Z.skirt, u];
      },
      { sq: 2.3 },
    );
  }
  // Obi bow at the back of the waist.
  rbox(0, 1.075, -0.12, 0.22, 0.11, 0.06, B.chest, 0.5, Z.obi);
  // Bags, with rounded forms: a messenger bag with its flap on the hip from
  // a strap over the other shoulder, a backpack with a front pocket and a
  // grab loop, a tote in the left hand with its handles.
  rbox(0.205, 0.93, 0.03, 0.065, 0.19, 0.25, B.pelvis, 0, Z.shoulderBag);
  if (lod < 2) rbox(0.24, 0.968, 0.03, 0.014, 0.125, 0.262, B.pelvis, 0, Z.shoulderBag, 0.95);
  rbox(0, 1.17, -0.168, 0.28, 0.4, 0.13, B.chest, 0, Z.backpack);
  if (lod < 2) rbox(0, 1.065, -0.238, 0.21, 0.17, 0.036, B.chest, 0, Z.backpack, 0.9);
  if (lod === 0) {
    rod([-0.03, 1.37, -0.17], [0, 1.395, -0.17], 0.007, B.chest, 0, Z.backpack);
    rod([0, 1.395, -0.17], [0.03, 1.37, -0.17], 0.007, B.chest, 0, Z.backpack);
  }
  rbox(0.19, 0.53, 0.005, 0.07, 0.27, 0.32, B.foreL, 0, Z.handBag);
  if (lod === 0)
    for (const z of [-0.06, 0.06]) {
      rod([0.19, 0.664, z - 0.035], [0.19, 0.735, z * 0.25], 0.0055, B.foreL, 0, Z.handBag);
      rod([0.19, 0.735, z * 0.25], [0.19, 0.664, z + 0.035], 0.0055, B.foreL, 0, Z.handBag);
    }
  else if (lod === 1) for (const z of [-0.07, 0.07]) box(0.19, 0.7, z, 0.012, 0.06, 0.012, B.foreL, 0, Z.handBag, 0.8);
  if (lod < 2) box(-0.17, 0.735, 0.024, 0.068, 0.142, 0.009, B.foreR, 0, Z.phone);
  // Umbrella or parasol in the right hand: built along the forearm's own
  // forward axis, which points up once the elbow bends to hold it.
  {
    const hx = -0.175,
      hy = 0.72;
    box(hx, hy, 0.4, 0.014, 0.014, 0.86, B.foreR, 0, Z.umbrella, 0.5);
    const n = n3(8, 8, 6),
      apex = vert(hx, hy, 0.865, B.foreR, 0, Z.umbrella, 1),
      inner = vert(hx, hy, 0.85, B.foreR, 0, Z.umbrella, 0.55),
      first = P.length / 3;
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) / n) * 2 * PI;
      vert(hx + 0.47 * Math.cos(a), hy + 0.47 * Math.sin(a), 0.655, B.foreR, 0, Z.umbrella, 1);
      vert(hx + 0.468 * Math.cos(a), hy + 0.468 * Math.sin(a), 0.648, B.foreR, 0, Z.umbrella, 0.55);
    }
    for (let j = 0; j < n; j++) {
      const a = first + j * 2,
        b = first + ((j + 1) % n) * 2;
      I.push(apex, a, b);
      I.push(inner, b + 1, a + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('pSkin', new T.Float32BufferAttribute(K, 4));
  g.setAttribute('pHair', new T.Float32BufferAttribute(HU, 2));
  g.setAttribute('pFace', new T.Float32BufferAttribute(FM, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// The hair's strand sheet, made once: red is coverage (strands overlap fully
// toward the roots and end at their own lengths), green each strand's shade.
// u runs across the strands (repeating), v from the roots down to the ends.
function peopleStrandTexture() {
  if (peopleStrandTexture.tex) return peopleStrandTexture.tex;
  const W = 128,
    H = 128,
    px = new Uint8Array(W * H * 4),
    r = random(5113);
  for (let k = 0; k < 560; k++) {
    const x0 = r() * W,
      w = 0.55 + r() * 1.0,
      len = 0.5 + 0.5 * r() ** 0.7,
      shade = 0.45 + 0.55 * r(),
      wave = (r() - 0.5) * 2.4,
      ph = r() * 6.28;
    for (let y = 0; y < H * len; y++) {
      const v = y / H,
        cx = x0 + Math.sin(v * 5 + ph) * wave + v * wave * 1.5,
        taper = 1 - peopleSmooth(len - 0.12, len, v) * 0.6;
      for (let dx = -2; dx <= 2; dx++) {
        const p = Math.floor(cx) + dx,
          cover = clamp(w * taper - Math.abs(p + 0.5 - cx) + 0.5, 0, 1);
        if (cover <= 0) continue;
        const i = ((((p % W) + W) % W) + y * W) * 4;
        px[i] = Math.max(px[i], Math.round(cover * 255));
        if (cover > 0.5) px[i + 1] = Math.round(shade * 255);
      }
    }
  }
  for (let i = 0; i < W * H; i++) {
    if (!px[i * 4 + 1]) px[i * 4 + 1] = 150;
    px[i * 4 + 3] = 255;
  }
  const tex = new T.DataTexture(px, W, H, T.RGBAFormat);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  peopleStrandTexture.tex = tex;
  return tex;
}

// An everyday city bicycle with a step-through frame, a front basket, a
// rear carrier, mudguards and a chain guard, in metres from the ground
// between its wheels (front +z). Parts: 0 frame, 1 front wheel, 2 rear wheel,
// 3 crank and pedals. Colours: 0 frame paint, 1 bright metal, 2 black, 3
// basket wire, 4 saddle, 5 lamp.
const peopleBikeGeometry = { wheel: 0.33, base: 0.55, crank: [0, 0.28, 0.02], crankArm: 0.17 };
function peopleBikeBody(lod) {
  const P = [],
    K = [],
    I = [],
    G = peopleBikeGeometry;
  const vert = (p, part, zone) => {
    P.push(...p);
    K.push(part, zone);
    return P.length / 3 - 1;
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm = (a) => {
      const l = Math.hypot(...a) || 1;
      return a.map((v) => v / l);
    };
  // A round rod from p to q.
  function rod(p, q, r, part, zone, n = lod ? 4 : 6) {
    const d = norm(sub(q, p)),
      u = norm(Math.abs(d[1]) > 0.9 ? cross(d, [1, 0, 0]) : cross(d, [0, 1, 0])),
      v = cross(d, u),
      first = P.length / 3;
    for (const c of [p, q])
      for (let j = 0; j < n; j++) {
        const a = (j / n) * 2 * PI,
          k = [Math.cos(a) * r, Math.sin(a) * r];
        vert([0, 1, 2].map((i) => c[i] + u[i] * k[0] + v[i] * k[1]), part, zone);
      }
    for (let j = 0; j < n; j++) {
      const a = first + j,
        b = first + ((j + 1) % n),
        c = a + n,
        e = b + n;
      I.push(a, b, c, b, e, c);
    }
  }
  function boxAt(c, s, part, zone) {
    const faces = [
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
      [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
      [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
    ];
    for (const [nn, u, v] of faces) {
      const first = P.length / 3;
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
        vert([0, 1, 2].map((k) => c[k] + (nn[k] + p * u[k] + q * v[k]) * s[k] * 0.5), part, zone);
      I.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  // A ring in the y-z plane round an axle: tyre or rim, as a band of quads
  // with an inside and an outside face.
  function hoop(cz, r0, r1, half, part, zone, n) {
    const first = P.length / 3;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 2 * PI,
        c = Math.cos(a),
        s = Math.sin(a);
      for (const [r, x] of [[r1, -half], [r1, half], [r0, half], [r0, -half]]) vert([x, G.wheel + r * s, cz + r * c], part, zone);
    }
    for (let j = 0; j < n; j++) {
      const a = first + j * 4,
        b = first + ((j + 1) % n) * 4;
      // outer, right side, inner, left side
      I.push(a, b, a + 1, b, b + 1, a + 1);
      I.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
      I.push(a + 2, b + 2, a + 3, b + 2, b + 3, a + 3);
      I.push(a + 3, b + 3, a, b + 3, b, a);
    }
  }
  for (const [part, cz] of [[1, G.base], [2, -G.base]]) {
    hoop(cz, G.wheel - 0.035, G.wheel, 0.017, part, 2, lod ? 12 : 24);
    hoop(cz, G.wheel - 0.05, G.wheel - 0.035, 0.012, part, 1, lod ? 10 : 20);
    if (!lod)
      for (let j = 0; j < 12; j++) {
        const a = (j / 12) * 2 * PI + (part === 1 ? 0 : 0.13);
        rod([0, G.wheel, cz], [0, G.wheel + 0.29 * Math.sin(a), cz + 0.29 * Math.cos(a)], 0.0018, part, 1, 3);
      }
    rod([-0.05, G.wheel, cz], [0.05, G.wheel, cz], 0.022, part, 1);
    // Mudguard over the top half.
    const n = lod ? 4 : 8;
    for (let j = 0; j < n; j++) {
      const a0 = PI * (0.05 + (0.9 * j) / n),
        a1 = PI * (0.05 + (0.9 * (j + 1)) / n),
        r = G.wheel + 0.025,
        p = [0, G.wheel + r * Math.sin(a0), cz + r * Math.cos(a0)],
        q = [0, G.wheel + r * Math.sin(a1), cz + r * Math.cos(a1)];
      boxAt([0, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [0.055, 0.012 + Math.abs(p[1] - q[1]), 0.012 + Math.abs(p[2] - q[2])], 0, 1);
    }
  }
  const head = [0, 0.8, 0.4],
    headLow = [0, 0.62, 0.44],
    bb = G.crank,
    seatTop = [0, 0.8, -0.2],
    rear = [0, G.wheel, -G.base],
    front = [0, G.wheel, G.base];
  // Step-through frame: a low curved down tube, the seat tube, stays.
  rod(head, headLow, 0.02, 0, 0);
  rod(headLow, [0, 0.42, 0.26], 0.019, 0, 0);
  rod([0, 0.42, 0.26], [0, 0.3, 0.1], 0.019, 0, 0);
  rod([0, 0.3, 0.1], bb, 0.019, 0, 0);
  rod(bb, seatTop, 0.017, 0, 0);
  for (const s of [-1, 1]) {
    rod([s * 0.03, bb[1], bb[2]], [s * 0.045, rear[1], rear[2]], 0.009, 0, 0);
    rod([s * 0.025, 0.72, -0.17], [s * 0.045, rear[1] + 0.01, rear[2]], 0.008, 0, 0);
    rod([s * 0.03, headLow[1], headLow[2]], [s * 0.045, front[1], front[2]], 0.011, 0, 1);
    // Carrier struts.
    rod([s * 0.06, 0.74, -0.75], [s * 0.045, rear[1], rear[2]], 0.006, 0, 1);
  }
  // Stem, swept-back handlebar and grips.
  rod(head, [0, 1.0, 0.38], 0.014, 0, 1);
  rod([0.0, 1.0, 0.38], [0.2, 1.0, 0.33], 0.011, 0, 1);
  rod([0.0, 1.0, 0.38], [-0.2, 1.0, 0.33], 0.011, 0, 1);
  rod([0.2, 1.0, 0.33], [0.27, 1.0, 0.2], 0.016, 0, 2);
  rod([-0.2, 1.0, 0.33], [-0.27, 1.0, 0.2], 0.016, 0, 2);
  // Saddle, seat post, carrier, chain guard, basket and lamp.
  rod(seatTop, [0, 0.86, -0.225], 0.012, 0, 1);
  boxAt([0, 0.875, -0.23], [0.17, 0.05, 0.26], 0, 4);
  boxAt([0, 0.745, -0.52], [0.15, 0.012, 0.42], 0, 1);
  boxAt([-0.06, 0.3, -0.22], [0.012, 0.11, 0.6], 0, 0);
  boxAt([0, 0.86, 0.62], [0.36, 0.24, 0.26], 0, 3);
  boxAt([0, 0.73, 0.5], [0.06, 0.06, 0.06], 0, 5);
  // Crank arms and pedals, turned by the shader round the bottom bracket.
  for (const s of [-1, 1]) {
    const y = bb[1] - s * G.crankArm;
    rod([s * 0.06, bb[1], bb[2]], [s * 0.06, y, bb[2]], 0.009, 3, 1, 4);
    boxAt([s * 0.1, y, bb[2]], [0.09, 0.02, 0.06], 3, 2);
  }
  rod([-0.07, bb[1], bb[2]], [0.07, bb[1], bb[2]], 0.03, 3, 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('pBike', new T.Float32BufferAttribute(K, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// GLSL shared by the figures and their bicycles. peopleLod: the squared
// distances that bound the band drawn (with its fades), then the band's
// own edges in metres.
const peopleGlsl = `
uniform float peopleTime;
uniform vec4 peopleLod;
vec3 pLin(float c) {
  uint u = uint(c);
  vec3 s = vec3(float((u >> 16u) & 255u), float((u >> 8u) & 255u), float(u & 255u)) / 255.;
  return s * (s * (s * .305306 + .682171) + .012523);
}
mat3 pRx(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 pRy(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 pRz(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
// Out of this level's band or out of view: no vertex survives.
bool pCull(vec3 root, float rad) {
  vec2 away = root.xz - cameraPosition.xz;
  float d2 = dot(away, away);
  if (d2 < peopleLod.x || d2 >= peopleLod.y) return true;
  vec4 c = projectionMatrix * viewMatrix * vec4(root + vec3(0., .9, 0.), 1.);
  float kx = rad * length(vec2(projectionMatrix[0][0], 1.)), ky = rad * length(vec2(projectionMatrix[1][1], 1.));
  return c.w < -rad || c.x + c.w < -kx || c.w - c.x < -kx || c.y + c.w < -ky || c.w - c.y < -ky;
}
`;
// The screen-door pattern shared by the fades (a 4 x 4 ordered dither), and
// the cross-fade between a level's band and its neighbours'.
const peopleDitherGlsl = `
const float pBayer[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
float pDither() { ivec2 q = ivec2(gl_FragCoord.xy) & 3; return (pBayer[q.x + q.y * 4] + .5) / 16.; }
bool pFadeOut(float d, float dither) {
  float pIn = peopleLod.z > 0. ? smoothstep(peopleLod.z - ${PEOPLE_FADE.toFixed(2)}, peopleLod.z + ${PEOPLE_FADE.toFixed(2)}, d) : 1.;
  float pOut = smoothstep(peopleLod.w - ${PEOPLE_FADE.toFixed(2)}, peopleLod.w + ${PEOPLE_FADE.toFixed(2)}, d);
  return dither >= pIn || dither < pOut;
}
`;
// The figure's vertex shader, in place of three's beginnormal chunk: it
// culls, poses and skins the vertex and leaves world position and normal.
const peopleVertex = `
float pHs = pBody.x / 1.7;
if (pCull(pMove.xyz, 1.3 * pHs + (abs(pGait.z - 2.) < .5 ? .7 : abs(pGait.z - 3.) < .5 ? .5 : 0.))) { gl_Position = vec4(0., 0., -2., 1.); return; }
uint pFlags = uint(pStyle.x);
int pZone = int(pSkin.z + .5);
if (pZone >= 7 && ((pFlags >> uint(pZone)) & 1u) == 0u) { gl_Position = vec4(0., 0., -2., 1.); return; }
// The loose outer layer of hair stays under a cap.
if (pZone == 6 && pFace.x > .5 && ((pFlags >> 18u) & 1u) == 1u) { gl_Position = vec4(0., 0., -2., 1.); return; }
int pBone = int(pSkin.x + .5);
float pPhase = pGait.x, pSpeed = pGait.y, pKind = pGait.z;
float pT = peopleTime + pLook.w * 61.;
bool pCycle = abs(pKind - 2.) < .5, pPhone = abs(pKind - 1.) < .5, pSit = abs(pKind - 3.) < .5;
float pKimono = float((pFlags >> 12u) & 1u), pUmb = float((pFlags >> 17u) & 1u);
float pWalk = pCycle || pSit ? 0. : smoothstep(.05, .42, pSpeed);
float pRun = smoothstep(1.9, 2.7, pSpeed);
float pIdle = 1. - pWalk;
float pS = 1.7 * (.5 + .26 * pSpeed) * mix(1., .66, pKimono) * pWalk;
float pBeta = mix(mix(.64, .59, clamp((pSpeed - .9) * 1.2, 0., 1.)), .4, pRun);
float pFem = pBody.z, pBuild = pBody.y;
// Shape: narrower shoulders and waist, fuller hips and bust for a woman's
// figure, and the build widens the body; the arms move with the shoulders.
vec3 v = position;
float pShoulder = (1. - .065 * pFem) * (.97 + .03 * pBuild);
bool pArmBone = pBone >= 3 && pBone <= 6;
if (pBone <= 1 && pZone != 13 && pZone != 14) {
  float y = v.y;
  float sx = mix(1., mix(1. - .075 * pFem, 1. + .055 * pFem, smoothstep(1.06, .9, y)), smoothstep(1.24, 1.12, y) * smoothstep(.76, .84, y));
  sx = y > 1.2 ? mix(sx, pShoulder, smoothstep(1.2, 1.32, y)) : sx;
  v.x *= sx * mix(1., pBuild, smoothstep(1.5, 1.4, y));
  v.z *= mix(1., .55 + .45 * pBuild, smoothstep(1.48, 1.4, y));
  if (v.z > 0.) v.z += pFem * .03 * exp(-pow((y - 1.215) / .055, 2.)) * smoothstep(.0, .07, v.z) * (1. - smoothstep(.06, .15, abs(v.x)) * .6);
  if (v.z < 0.) v.z -= pFem * .014 * exp(-pow((y - .9) / .06, 2.));
}
// The face: each person's own prominence of brow, nose and chin, width of
// jaw, and a softer brow for a woman's face.
if (pBone == 2 && pZone == 0) {
  v.z += pExtra.y * pFace.x - pFem * pFace.z;
  v.x += pExtra.z * pFace.y;
  // A slimmer neck on a woman's figure.
  if (pSkin.y > 0.) v.xz = vec2(0., -.012) + (v.xz - vec2(0., -.012)) * (1. - .1 * pFem);
}
// A fringe: the front of the hairline comes down over the forehead.
if (pZone == 6 && ((pFlags >> 2u) & 1u) == 1u && pFace.y > 0.) {
  float drop = (.02 + .012 * fract(pLook.w * 7.)) * pFace.y;
  v.y -= drop;
  v.xz *= 1. + 4.2 * drop;
}
vec3 pAxis = vec3(0.);
if (pArmBone) {
  float side = pBone <= 4 ? 1. : -1.;
  pAxis = vec3(side * .175, 0., -.01);
  if (pZone == 2) v.xz = pAxis.xz + (v.xz - pAxis.xz) * (.86 + .14 * pBuild) * (v.y > pStyle.w ? 1.1 : 1.);
  v.x += side * .175 * (pShoulder - 1.);
}
if (pZone == 4) {
  float side = pBone <= 9 ? 1. : -1.;
  v.xz = vec2(side * .085, 0.) + (v.xz - vec2(side * .085, 0.)) * (.84 + .16 * pBuild + .04 * pFem) * (v.y > pStyle.z && ((pFlags >> 10u) & 1u) == 0u ? 1.13 : 1.);
}
if (pZone == 10) {
  float hem = abs(pStyle.y), u = pSkin.w;
  float flare = 1. + max(u - .18, 0.) / .82 * pLook.y * (pSit ? .3 : 1.);
  v.y = 1.035 - u * (1.035 - hem);
  v.xz *= flare * vec2(pBuild, .6 + .4 * pBuild);
}
if (pZone == 13 && (pFlags & (1u << 20u)) != 0u) v.x = -v.x;
if (pBone == 2) v = vec3(0., 1.5, 0.) + (v - vec3(0., 1.5, 0.)) * pBody.w;
// Feet: where each ankle is and how the foot is pitched.
vec4 fL, fR;
float pTilt, pLean, pHip;
vec3 oP;
mat3 Rp;
float pYaw = 0., pRoll = 0., pSway = 0., pHeadTurn = 0., pHeadDown = 0.;
float pc = cos(6.2831853 * pPhase), ps = sin(6.2831853 * pPhase);
if (pCycle) {
  // Pedals turn with the phase; the hips sit on the saddle.
  float a = 6.2831853 * pPhase;
  vec3 bb = vec3(0., .28, .02) / pHs;
  fL = vec4(bb + vec3(.1 / pHs, -.17 * cos(a) / pHs + .07, -.17 * sin(a) / pHs - .055), -.2 - .15 * sin(a));
  fR = vec4(bb + vec3(-.1 / pHs, .17 * cos(a) / pHs + .07, .17 * sin(a) / pHs - .055), -.2 + .15 * sin(a));
  pTilt = .22;
  pLean = .12;
  pHip = .935 / pHs;
  oP = vec3(0., pHip, -.215 / pHs);
  pYaw = .03 * sin(a);
  pRoll = .02 * sin(a);
} else if (pSit) {
  // Sitting: the root is at the feet, the seat (pExtra.w metres high) half
  // a metre behind them; the pelvis rolls back and the chest sits up.
  float sp = .5 + .5 * sin(pT * .31);
  fL = vec4(.105 + .01 * sp, .08, -.03 + .03 * sp, 0.);
  fR = vec4(-.105, .08, -.01, 0.);
  pHip = (pExtra.w + .085) / pHs;
  oP = vec3(0., pHip, -.47 / pHs);
  pTilt = -.12;
  pLean = .16 + pLook.z + .01 * sin(pT * 1.3);
  pHeadTurn = .5 * sin(pT * .19) * smoothstep(.1, .8, sin(pT * .07 + pLook.w * 9.));
} else {
  fL = pFoot(pPhase, pS, pBeta, 1., pWalk, pSpeed, pRun);
  fR = pFoot(fract(pPhase + .5), pS, pBeta, -1., pWalk, pSpeed, pRun);
  pSway = .022 * ps * pWalk * (1. - pRun) + pIdle * .02 * sin(pT * .42);
  pYaw = -.075 * pc * pWalk * (.7 + .3 * min(pSpeed, 1.6));
  pRoll = .05 * sin(6.2831853 * (pPhase + .06)) * pWalk * (1. - .5 * pRun) + pIdle * .035 * sin(pT * .42);
  pTilt = .05 + .04 * pWalk + .08 * pRun;
  pLean = .03 + .045 * pWalk * min(pSpeed, 1.6) + .1 * pRun + .01 * sin(pT * 1.55) + pLook.z;
  // The stance legs hold the hips up as far as they reach: the body rises
  // over a straight leg and dips between steps.
  float Lm = .796;
  float cL = fL.y + sqrt(max(Lm * Lm - pow(fL.x - .085 - pSway, 2.) - fL.z * fL.z, 1e-4));
  float cR = fR.y + sqrt(max(Lm * Lm - pow(fR.x + .085 - pSway, 2.) - fR.z * fR.z, 1e-4));
  pHip = pSmin(.872 - .035 * pRun - .004 * pIdle * (1. + sin(pT * .42)), pSmin(cL, cR, .03), .025);
  pHip += .045 * pRun * max(0., -cos(12.566371 * pPhase));
  oP = vec3(pSway, pHip, 0.);
  // Standing: now and then a look around.
  pHeadTurn = pIdle * .55 * sin(pT * .23) * smoothstep(.2, .7, sin(pT * .11 + 1.3));
}
Rp = pRy(pYaw) * pRz(pRoll) * pRx(pTilt);
if (pPhone || (pSit && abs(pGait.w - 1.) < .5)) pHeadDown = .45;
else if (pSit) pHeadDown = .1;
if (pIdle > .5 && !pSit && pGait.w > .5) pHeadDown += .18;
vec3 pivot = vec3(0., .88, 0.), pivotQ = pivot;
mat3 Rb = Rp, Rq = Rp;
vec3 ob = oP, oq = oP;
float pW = pSkin.y;
if (pSit && pZone == 10) pW = .75 * (1. - smoothstep(0., .45, pSkin.w));
if (pBone >= 1 && pBone <= 6) {
  mat3 Rc = Rp * pRy(-1.6 * pYaw) * pRz(-.8 * pRoll) * pRx(pLean);
  vec3 oC = Rp * vec3(0., .14, 0.) + oP;
  if (pBone == 1) { Rb = Rc; ob = oC; pivot = vec3(0., 1.02, 0.); }
  else if (pBone == 2) {
    float hPitch = -(pTilt + pLean) * .75 + pHeadDown;
    Rb = Rc * pRy(.85 * .6 * pYaw + pHeadTurn) * pRx(hPitch);
    ob = Rc * vec3(0., .48, 0.) + oC;
    pivot = vec3(0., 1.5, 0.);
    Rq = Rc; oq = oC; pivotQ = vec3(0., 1.02, 0.);
  } else {
    float side = pBone <= 4 ? 1. : -1.;
    float lag = 6.2831853 * (pPhase - .05);
    float amp = (.27 + .12 * pRun) * pWalk * (.55 + .45 * min(pSpeed, 1.6)) * mix(1., .45, pKimono) * (.75 + .5 * fract(pLook.w * 7.13));
    float swing = .04 - side * amp * cos(lag) + pIdle * .03 * sin(pT * .42 + side);
    float elbow = .2 + .38 * max(swing, 0.) + .06 * pIdle + 1.25 * pRun;
    float abd = .085 + .03 * pBuild, twist = 0.;
    // Clear of a skirt, a dress or a coat.
    if (((pFlags >> 10u) & 1u) == 1u) abd += .04 + .22 * pLook.y;
    // In a kimono the hands rest together in front.
    if (pKimono > .5) { swing = .2 + .3 * (swing - .04); elbow = 1.2; abd = .16; twist = .55; }
    if (pCycle) { swing = .95; elbow = .3; abd = .17; twist = 0.; }
    // Seated: forearms on the thighs, or a phone held up.
    if (pSit) { swing = .46; elbow = .95; abd = .1; twist = .12; if (side < 0. && abs(pGait.w - 1.) < .5) { swing = .5; elbow = 1.75; abd = .16; twist = 0.; } }
    if (side < 0. && pPhone) { swing = .42; elbow = 1.8; abd = .16; }
    if (side < 0. && pUmb > .5 && !pSit) { swing = .36; elbow = 1.42; abd = .12; }
    if (side > 0. && pIdle > .5 && !pSit && pGait.w > 1.5) { swing = .25; elbow = 1.6; abd = .2; }
    mat3 Ru = Rc * pRz(side * abd) * pRx(-swing) * pRy(-side * twist);
    vec3 sh = vec3(side * .175 * pShoulder, 1.375, -.01);
    vec3 oS = Rc * (sh - vec3(0., 1.02, 0.)) + oC;
    if (pBone == 3 || pBone == 5) { Rb = Ru; ob = oS; pivot = sh; Rq = Rc; oq = oC; pivotQ = vec3(0., 1.02, 0.); }
    else {
      Rb = Ru * pRx(-elbow);
      ob = Ru * vec3(0., -.3, 0.) + oS;
      pivot = sh - vec3(0., .3, 0.);
      Rq = Ru; oq = oS; pivotQ = sh;
    }
  }
} else if (pBone >= 7 && (pZone != 10 || pSit)) {
  float side = pBone <= 9 ? 1. : -1.;
  vec4 f = side > 0. ? fL : fR;
  vec3 hipR = vec3(side * .085, .88, 0.);
  vec3 h = Rp * (hipR - pivot) + oP;
  vec3 knee, ankle;
  mat3 Rt, Rs;
  pLeg(h, f.xyz, normalize(vec3(side * (pCycle ? .25 : pSit ? .12 : .1), 0., 1.)), Rt, Rs, knee, ankle);
  if (pBone == 7 || pBone == 10) { Rb = Rt; ob = h; pivot = hipR; }
  else if (pBone == 8 || pBone == 11) { Rb = Rs; ob = knee; pivot = hipR - vec3(0., .4, 0.); Rq = Rt; oq = h; pivotQ = hipR; }
  else {
    Rb = pRy(side * .1) * pRx(-f.w);
    ob = ankle;
    pivot = vec3(side * .085, .08, 0.);
    Rq = Rs; oq = knee; pivotQ = hipR - vec3(0., .4, 0.);
  }
}
vec3 pLocal = mix(Rb * (v - pivot) + ob, Rq * (v - pivotQ) + oq, pW);
vec3 pNl = normalize(mix(Rb * normal, Rq * normal, pW));
if (pZone == 10 && !pSit) {
  // A skirt hangs from the hips and drapes over both legs: each ring
  // reaches at least past the legs at its height, so a stride tents it.
  vec3 cY = Rp * vec3(0., v.y - .88, 0.) + oP;
  vec2 dir = pLocal.xz - cY.xz;
  float r0 = length(dir);
  dir /= max(r0, 1e-4);
  float req = 0.;
  for (int k = 0; k < 2; k++) {
    float side = k == 0 ? 1. : -1.;
    vec4 f = k == 0 ? fL : fR;
    vec3 h = Rp * vec3(side * .085, 0., 0.) + oP, knee, ankle, q;
    mat3 Rt, Rs;
    pLeg(h, f.xyz, normalize(vec3(side * .1, 0., 1.)), Rt, Rs, knee, ankle);
    float y = pLocal.y, rl;
    // The leg's reach at this height: its radius, wider where it slants.
    if (y > knee.y) { float t = clamp((h.y - y) / max(h.y - knee.y, 1e-3), 0., 1.); q = mix(h, knee, t); rl = mix(.088, .062, t) / max((h.y - knee.y) / .4, .5); }
    else { float t = clamp((knee.y - y) / max(knee.y - ankle.y, 1e-3), 0., 1.); q = mix(knee, ankle, t); rl = mix(.066, .042, t) / max((knee.y - ankle.y) / max(length(knee - ankle), 1e-3), .5); }
    req = max(req, dot(q.xz - cY.xz, dir) + rl + .024);
  }
  pLocal.xz = cY.xz + dir * (r0 + max(req - r0, 0.) * smoothstep(.9, .74, v.y));
}
float pCh = cos(pMove.w), pSh = sin(pMove.w);
vec3 pWorld = pMove.xyz + vec3(-pCh * pLocal.x + pSh * pLocal.z, pLocal.y, -pSh * pLocal.x - pCh * pLocal.z) * pHs;
vec3 objectNormal = vec3(-pCh * pNl.x + pSh * pNl.z, pNl.y, -pSh * pNl.x - pCh * pNl.z);
// Colours either side of a hem: A below, B above (vPInfo.x is how far
// above the hem the vertex is, in metres of the body).
vec3 cSkin = pLin(pColA.x), cHair = pLin(pColA.y), cTop = pLin(pColA.z), cBot = pLin(pColA.w);
vec3 cShoe = pLin(pColB.x), cBag = pLin(pColB.y), cAcc = pLin(pColB.z), cLeg = pLin(pColB.w);
vec3 A = cSkin, Bc = cSkin, C = cBag;
float split = 1., rough = .82;
if (pZone == 0) { Bc = cHair; split = -1.; rough = .56; }
else if (pZone == 1) { A = cBot; Bc = cTop; split = position.y - pLook.x; C = pKimono > .5 ? cAcc : cBag; }
else if (pZone == 2) { Bc = cTop; split = position.y - pStyle.w; }
else if (pZone == 3) rough = .6;
else if (pZone == 4) { A = cLeg; Bc = cBot; split = position.y - pStyle.z; }
else if (pZone == 5) { A = mix(cShoe, vec3(.8), step(.45, dot(cShoe, vec3(.33)))) * .9; Bc = cShoe; split = position.y - .016; rough = .55; }
else if (pZone == 6 || (pZone >= 7 && pZone <= 9) || pZone == 19) { A = Bc = cHair; C = cSkin; rough = .5; }
else if (pZone == 10) { A = Bc = pStyle.y < 0. ? cTop : cAcc; }
else if (pZone == 11) A = Bc = cTop;
else if (pZone == 12) A = Bc = cAcc;
else if (pZone >= 13 && pZone <= 15) { A = Bc = cBag; rough = .6; }
else if (pZone == 16) { A = Bc = vec3(.012); rough = .25; }
else if (pZone == 17) { A = vec3(.03); Bc = cAcc; split = position.z - .6; rough = .6; }
else if (pZone == 18) A = Bc = cAcc;
vPColA = A;
vPColB = Bc;
vPColC = C;
vPInfo = vec4(split, float(pZone), pSkin.w, length(pMove.xz - cameraPosition.xz));
vPRest = position;
vPSite = pWorld;
vPRough = rough;
vPFlags = float((pFlags >> 20u) * 4u + (pFlags & 3u));
vPHair = pHair;
vPX = vec4(pExtra.x, pLook.w, pFace.x, pStyle.z);
`;
// Helpers of the figure's vertex shader.
const peopleVertexFunctions = `
attribute vec4 pSkin;
attribute vec2 pHair;
attribute vec3 pFace;
attribute vec4 pMove;
attribute vec4 pGait;
attribute vec4 pBody;
attribute vec4 pStyle;
attribute vec4 pLook;
attribute vec4 pColA;
attribute vec4 pColB;
attribute vec4 pExtra;
varying vec3 vPColA;
varying vec3 vPColB;
varying vec3 vPColC;
varying vec4 vPInfo;
varying vec3 vPRest;
varying vec3 vPSite;
varying float vPRough;
varying float vPFlags;
varying vec2 vPHair;
varying vec4 vPX;
float pSmin(float a, float b, float k) {
  float h = clamp(.5 + .5 * (b - a) / k, 0., 1.);
  return mix(b, a, h) - k * h * (1. - h);
}
// The ankle (xyz) and the foot's pitch, toe up positive (w), for a leg at
// phase p of its cycle: heel strike at 0, the foot flat, the heel rising to
// toe-off at beta, then the swing. S is the stride (both steps).
vec4 pFoot(float p, float S, float beta, float side, float w, float speed, float run) {
  // The stance sits a little behind the hips: the heel lands about a
  // third of a step ahead and the foot rolls off its toes well behind.
  float zs = .5 * beta * S - .1 * w * (1. - run) + .03 * run * w;
  float x = side * (.09 - .01 * run);
  float pOff = -(.72 + .2 * run) * w, pOn = (.27 - .2 * run) * w;
  if (p < beta) {
    float q = p / beta;
    float gz = zs - S * p;
    float pitch = pOn * (1. - smoothstep(0., .2, q)) + pOff * pow(smoothstep(.48, 1., q), 1.5);
    if (pitch >= 0.) return vec4(x, .08 * cos(pitch) + .06 * sin(pitch), gz - .06 - .08 * sin(pitch) + .06 * cos(pitch), pitch);
    return vec4(x, .08 * cos(pitch) - .14 * sin(pitch), gz + .14 - .08 * sin(pitch) - .14 * cos(pitch), pitch);
  }
  float s = (p - beta) / (1. - beta);
  vec3 a0 = vec3(x, .08 * cos(pOff) - .14 * sin(pOff), zs - S * beta + .14 - .08 * sin(pOff) - .14 * cos(pOff));
  vec3 a1 = vec3(x, .08 * cos(pOn) + .06 * sin(pOn), zs - .06 - .08 * sin(pOn) + .06 * cos(pOn));
  float e = s * s * s * (s * (s * 6. - 15.) + 10.);
  vec3 a = mix(a0, a1, e);
  a.y += w * (.075 + .03 * min(speed, 1.6) + .14 * run) * sin(3.14159 * pow(s, .75));
  float pitch = mix(pOff, pOn, smoothstep(.05, .9, s)) + w * .25 * sin(3.14159 * s) * (1. - s);
  return vec4(a, pitch);
}
// Two-bone leg from hip h to ankle target a, the knee bending toward fwd.
// Gives each bone's rotation (columns: left, up, ahead) and the knee and
// the ankle it reached.
void pLeg(vec3 h, vec3 a, vec3 fwd, out mat3 Rt, out mat3 Rs, out vec3 knee, out vec3 ankle) {
  vec3 d = a - h;
  float L = clamp(length(d), .12, .7995);
  vec3 dn = normalize(d);
  vec3 fp = normalize(fwd - dn * dot(fwd, dn));
  float ca = clamp(L / .8, -1., 1.);
  float sa = sqrt(max(1. - ca * ca, 0.));
  vec3 u1 = dn * ca + fp * sa;
  knee = h + u1 * .4;
  ankle = h + dn * L;
  vec3 u2 = normalize(ankle - knee);
  vec3 nL = normalize(cross(-dn, fp));
  Rt = mat3(nL, -u1, cross(nL, -u1));
  Rs = mat3(nL, -u2, cross(nL, -u2));
}
`;
// Declarations of the figure's fragment shader: its varyings, the strand
// sheet, the weights the lighting reads (skin, hair and the strand's
// direction) and relief from a height (three's bump mapping, by screen
// derivatives).
const peopleFragmentHead = `
varying vec3 vPColA;
varying vec3 vPColB;
varying vec3 vPColC;
varying vec4 vPInfo;
varying vec3 vPRest;
varying vec3 vPSite;
varying float vPRough;
varying float vPFlags;
varying vec2 vPHair;
varying vec4 vPX;
uniform vec4 peopleLod;
uniform sampler2D peopleStrands;
const float pFloor = 0.;
float pSkinW = 0., pHairW = 0., pHairS = 1.;
vec3 pHairT = vec3(0., 1., 0.);
vec3 pPerturb(vec3 p, vec3 n, vec2 dH, float fd) {
  // Mikkelsen's surface gradient with unnormalised screen derivatives, so a
  // height in metres gives the same relief at any distance.
  vec3 sx = dFdx(p), sy = dFdy(p);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * fd;
  vec3 m = abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2);
  float l = dot(m, m);
  return l > 1e-26 ? m * inversesqrt(l) : n;
}
${peopleDitherGlsl}
`;
// The figure's fragment shader: colour, face, hair, fabric, straps, mask.
// pBump collects a height in metres for the relief of folds and seams.
const peopleFragmentColor = `
float pFw = fwidth(vPInfo.x) + 1e-4;
float pUp = smoothstep(-pFw, pFw, vPInfo.x);
vec3 pCol = mix(vPColA, vPColB, pUp);
int pZ = int(vPInfo.y + .5);
vec3 r = vPRest;
float pAo = vPInfo.z;
float pRough = vPRough;
uint pF2 = uint(vPX.x + .5);
float pBump = 0., pAlpha = 1.;
float pNear = 1. - smoothstep(4., 11., vPInfo.w);
vec2 pHst0 = dFdx(vPHair), pHst1 = dFdy(vPHair);
if (pZ == 10) pAo = 1. - .25 * smoothstep(.85, 1., vPInfo.z);
if (pZ == 0) {
  pSkinW = 1.;
  pRough = .56;
  if (r.y > 1.5) {
    // The scalp under the hair takes the hair's colour up from a soft
    // hairline, with a sideburn before each ear.
    vec2 hp = vec2(r.x / .074, r.z / (r.z > 0. ? .09 : .097));
    float hs = hp.y / max(length(hp), 1e-4);
    float hl = hs > 0. ? 1.603 + .045 * pow(hs, 1.3) : 1.603 - .078 * pow(-hs, 1.6);
    hl -= .034 * smoothstep(.05, .12, hs) * smoothstep(.34, .24, hs) * step(.05, abs(r.x));
    float hn = sin(r.x * 1300. + r.z * 700.) * sin(r.z * 1100. - r.y * 900.);
    float scalp = smoothstep(hl - .008, hl + .002, r.y + .0025 * hn);
    pCol = mix(pCol, vPColB * .78, scalp * .9);
    pSkinW *= 1. - scalp;
  }
  if (r.y > 1.455 && r.z > .03 && abs(r.x) < .08) {
    // A generic face: colour in the cheeks, a glossier forehead and nose,
    // eyes as dark almond shapes under the brow with the lash line darkest,
    // brows, nostrils, lips, and on some men a shadow of stubble.
    float ax = abs(r.x);
    pCol *= 1. + .07 * exp(-pow((ax - .045) / .016, 2.) - pow((r.y - 1.566) / .016, 2.)) * vec3(1., .32, .26);
    pRough -= .15 * clamp(smoothstep(1.62, 1.655, r.y) + exp(-pow(r.x / .011, 2.)) * smoothstep(1.536, 1.552, r.y) * (1. - smoothstep(1.596, 1.61, r.y)), 0., 1.);
    float ex = ax - .0312, ey = r.y - 1.5916 - .0012 * ex / .0128;
    float ew = 1. - pow(clamp(ex / .0128, -1., 1.), 2.);
    float eu = .0042 * ew, el = .003 * ew;
    float eye = smoothstep(-.00045, .00045, eu - ey) * smoothstep(-.00045, .00045, ey + el) * step(abs(ex), .0128) * smoothstep(.07, .082, r.z);
    vec3 eyeC = mix(mix(pCol, vec3(.5, .47, .45), .4) * .8, vec3(.03, .021, .016), smoothstep(.0057, .0046, length(vec2(ex + .0006, ey + .0002))));
    eyeC = mix(eyeC, vec3(.016, .012, .011), smoothstep(.0015, .0003, eu - ey) * .9);
    pCol = mix(pCol, eyeC, eye);
    if (((pF2 >> ${PEOPLE_F2.lid}u) & 1u) == 1u) pCol *= 1. - .2 * smoothstep(.001, 0., abs(ey - eu - .0031)) * step(abs(ex), .0118);
    pCol *= 1. - .12 * smoothstep(.0022, 0., abs(ey + el + .0013)) * step(abs(ex), .011);
    float bt = clamp((ax - .012) / .041, 0., 1.), bw = mix(.002, .0009, bt);
    float brow = smoothstep(bw + .0005, bw - .0004, abs(r.y - 1.6116 - .0036 * sin(bt * 3.1416) + .001 * bt)) * step(.0115, ax) * step(ax, .054);
    pCol = mix(pCol, vPColB * .85, brow * mix(.85, .5, bt));
    pCol *= 1. - .6 * smoothstep(.0029, .0012, length(vec2((ax - .0073) * .9, (r.y - 1.5405) * 1.7)));
    float lip = smoothstep(1.06, .9, length(vec2(r.x / (.0236 - .003 * smoothstep(1.5185, 1.526, r.y)), (r.y - 1.5178) / .0088)));
    pCol *= mix(vec3(1.), vec3(.9, .64, .62), lip * .72);
    pRough -= .12 * lip;
    pCol *= 1. - .5 * smoothstep(.0009, .0002, abs(r.y - 1.5186 + .0007 * pow(ax / .023, 2.))) * smoothstep(.0245, .019, ax);
    if (((pF2 >> ${PEOPLE_F2.stubble}u) & 1u) == 1u)
      pCol *= mix(vec3(1.), vec3(.82, .84, .9), .5 * (1. - lip) * smoothstep(1.537, 1.527, r.y) * smoothstep(1.458, 1.475, r.y) * smoothstep(.065, .045, ax));
    // A face mask, where the person wears one, with its pleats.
    float mk = mod(floor(vPFlags + .5), 4.);
    if (mk > .5) {
      vec3 mc = mk < 1.5 ? vec3(.8, .82, .84) : mk < 2.5 ? vec3(.42, .5, .6) : vec3(.022);
      float mTop = 1.586 - .02 * smoothstep(.02, .07, ax), mLow = 1.466 + .035 * smoothstep(.015, .07, ax);
      float mask = smoothstep(-.002, .002, mTop - r.y) * smoothstep(-.002, .002, r.y - mLow) * smoothstep(.0, .004, .074 - ax) * step(.025, r.z);
      float pleat = .5 + .5 * sin((r.y - 1.536) * 420.);
      pCol = mix(pCol, mc * (.93 + .07 * pleat), mask);
      pAo = mix(pAo, 1., mask);
      pSkinW *= 1. - mask;
      pRough = mix(pRough, .9, mask);
      pBump += mask * .0005 * pleat * pNear;
    }
  }
} else if (pZ == 3) {
  pSkinW = 1.;
  pRough = .58;
} else if (pZ == 6 || (pZ >= 7 && pZ <= 9) || pZ == 19) {
  // Hair: strands with their own shades, roots a little darker; near ones
  // break into strands at the ends and in the loose outer layer.
  float hv = vPHair.y;
#ifdef PEOPLE_NEAR
  pHairW = 1.;
  float outer = step(.5, vPX.z);
  vec2 sk = vec2(1. + .7 * outer, 1.);
  vec4 st = textureGrad(peopleStrands, vPHair * sk + vec2(.37 * outer, 0.), pHst0 * sk, pHst1 * sk);
  float gw = clamp(max(length(pHst0), length(pHst1)) * 128. * sk.x, .5, 3.) * .5;
  float cover = outer > .5 ? st.r * smoothstep(.5, .6, st.g) : st.r;
  float need = outer > .5 ? .45 + .5 * smoothstep(.1, 1., hv) : pZ == 9 ? -1. : smoothstep(.8, 1., hv) * .9;
  // Bob and long hair thin out toward their open edges.
  float eu = pZ == 7 ? min(vPHair.x, 6. - vPHair.x) : pZ == 8 ? min(vPHair.x, 4. - vPHair.x) : 9.;
  need = max(need, .85 - .85 * smoothstep(0., .5, eu));
  pAlpha = clamp((cover - need) / gw + .5, 0., 1.);
  // Grey hair is salt and pepper: its strands differ more.
  float grey = smoothstep(.12, .25, pCol.g) * (1. - smoothstep(.02, .06, pCol.r - pCol.b));
  pCol *= mix(.6 + .75 * st.g, .3 + 1.15 * st.g, grey);
  pHairS = .25 + .9 * st.g * st.g;
#else
  pCol *= .92 + .08 * sin(vPHair.x * 37.7 + hv * 5.);
#endif
  pCol *= mix(.82, 1., smoothstep(0., .25, hv));
  pRough = .52;
  // The parting on top: a line of scalp.
  if (pZ == 6 && vPX.z < .5) {
    float px = ((pF2 >> ${PEOPLE_F2.partMiddle}u) & 1u) == 1u ? 0. : ((pF2 >> ${PEOPLE_F2.partRight}u) & 1u) == 1u ? -.021 : .021;
    float part = smoothstep(.0026, .0007, abs(r.x - px)) * smoothstep(.0, .035, r.z) * smoothstep(1.662, 1.682, r.y);
    pCol = mix(pCol, vPColC * .8, part * .75);
  }
} else if (pZ == 2) pSkinW = 1. - pUp;
else if (pZ == 4) pSkinW = (1. - pUp) * float((pF2 >> ${PEOPLE_F2.bare}u) & 1u);
if (pZ == 1) {
  float flags = floor((vPFlags + .5) / 4.);
  bool mirror = mod(flags, 2.) > .5;
  // Kimono: an obi round the waist.
  if (mod(floor(flags / 2.), 2.) > .5)
    pCol = mix(pCol, vPColC, smoothstep(.004, 0., abs(r.y - 1.06) - .075));
  // A shoulder bag's strap from the hip across the body to the other
  // shoulder, or a backpack's two straps, raised a little, with stitching.
  float sx = mirror ? -r.x : r.x;
  if (mod(floor(flags / 4.), 2.) > .5) {
    vec2 q = vec2(sx - .16, r.y - .96);
    float t = dot(q, vec2(-.537, .844)), d = abs(dot(q, vec2(.844, .537)));
    float strap = smoothstep(.019, .014, d) * step(0., t) * step(t, .56);
    pCol = mix(pCol, vPColC, strap);
    pBump += strap * .002 - .0004 * smoothstep(.0035, .0, abs(d - .0145)) * step(0., t) * step(t, .56);
  }
  if (mod(floor(flags / 8.), 2.) > .5 && r.z > 0.) {
    float d = abs(abs(r.x) - .088), strap = smoothstep(.017, .012, d) * step(1.02, r.y);
    pCol = mix(pCol, vPColC, strap);
    pBump += strap * .002;
  }
}
#ifdef PEOPLE_NEAR
PEOPLE_FABRIC
#else
// Fabric: a faint weave of light and shade so cloth is not flat paint.
if (pZ == 1 || pZ == 2 || pZ == 4 || pZ == 10 || pZ == 11) pCol *= 1. + .03 * sin(r.x * 310. + sin(r.y * 120.) * 2.) * sin(r.y * 290. + r.z * 200.);
#endif
diffuseColor.rgb *= pCol;
#ifdef PEOPLE_NEAR
if (pAlpha < .02) discard;
diffuseColor.a = pAlpha;
#endif
`;
// The near figure's clothes, as relief and fabric: folds where cloth
// bunches (elbows, knees, the waist, the ankles, under the arms), drape,
// side and leg seams, a crew neck, a shirt's collar, placket and buttons, a
// jacket's collar stand, zip and quilting, ribbed knit, cuffs and hems, a
// waistband with a fly and back pockets, twill, denim with its fading and
// stitching, suit wool with a crease, leather shoes that shine and laced
// trainers, and stitched edges on bags.
const peopleFabric = `
{
  float fine = 1. - smoothstep(2., 6., vPInfo.w);
  uint tk = pF2 & 3u, bk = (pF2 >> ${PEOPLE_F2.bottom}u) & 3u;
  if (pZ == 1 || pZ == 11) {
    float ang = atan(r.x, r.z + .01);
    if (pUp > .5 || pZ == 11) {
      float seam = smoothstep(.0028, .0007, abs(abs(ang) - 1.5708) * .17);
      pBump -= .0007 * seam;
      pCol *= 1. - .07 * seam;
      pBump += .0016 * sin(ang * 9. + r.y * 7.) * smoothstep(1.26, 1.04, r.y);
      pBump += .0018 * sin((r.y + abs(r.x) * .8) * 150.) * smoothstep(.11, .16, abs(r.x)) * exp(-pow((r.y - 1.26) / .05, 2.));
      float above = vPInfo.x;
      pBump += .0022 * sin(r.y * 170. + sin(ang * 3.) * 2.) * exp(-pow((above - .06) / .05, 2.)) * step(0., above);
      pBump -= .0012 * smoothstep(.012, .0, above);
      if (tk == 3u) {
        float collar = smoothstep(1.392, 1.4, r.y + .03 * smoothstep(.05, .0, abs(r.x)) * step(0., r.z));
        pCol *= 1. + .06 * collar;
        pBump += .0016 * collar;
        float plack = step(0., r.z) * step(r.y, 1.405);
        pBump -= .0006 * smoothstep(.0012, .0, abs(abs(r.x) - .011)) * plack;
        float by = (fract((1.385 - r.y) / .075 + .5) - .5) * .075;
        float button = smoothstep(.0046, .0032, length(vec2(r.x, by))) * plack;
        pCol *= 1. - .25 * button;
        pBump += .001 * button;
        pRough = .74;
      } else if (tk == 2u) {
        pRough = .46;
        pBump += .0018 * smoothstep(1.395, 1.41, r.y);
        float zip = smoothstep(.0016, .0004, abs(r.x)) * step(0., r.z);
        pCol = mix(pCol, pCol * .6, zip);
        pRough -= .2 * zip;
        if (((pF2 >> ${PEOPLE_F2.puffer}u) & 1u) == 1u) pBump += .0032 * sin(3.1416 * fract(r.y / .068));
      } else if (tk == 1u) {
        pRough = .96;
        pBump += .00035 * sin(ang * 260.) * fine;
        pBump += .0008 * smoothstep(1.405, 1.415, r.y) * sin(ang * 140.);
        pCol *= .97 + .05 * sin(ang * 260.) * fine;
      } else {
        pBump += .0009 * smoothstep(1.405, 1.418, r.y);
        pCol *= 1. - .05 * smoothstep(.003, .0, abs(r.y - 1.408));
        pCol *= 1. + .025 * sin(r.x * 900. + r.y * 40.) * sin(r.y * 860.) * fine;
      }
    } else {
      // The trousers' top: waistband, fly and back pockets.
      float top = -vPInfo.x;
      pBump += .0012 * smoothstep(.03, .035, top) - .0006 * smoothstep(.004, 0., abs(top - .033));
      pCol *= 1. - .1 * smoothstep(.004, 0., abs(top - .033));
      if (bk == 2u || bk == 0u) pCol = mix(pCol, vec3(.02), smoothstep(.006, .0, top - .022) * step(.0, top) * .85);
      float fly = smoothstep(.0012, .0, abs(r.x - .006)) * step(0., r.z) * step(.84, r.y);
      pBump -= .0006 * fly;
      if (r.z < -.05) {
        vec2 pq = vec2(abs(r.x) - .072, r.y - .9);
        float pocket = max(abs(pq.x) - .034, abs(pq.y) - .04);
        pBump -= .0005 * smoothstep(.0014, .0, abs(pocket)) + .0004 * step(pocket, 0.);
        if (bk == 1u) pCol = mix(pCol, vec3(.5, .33, .16), .35 * smoothstep(.0012, .0, abs(pocket + .003)));
      }
    }
  }
  if (pZ == 2 && pUp > .5) {
    float side = r.x > 0. ? 1. : -1.;
    float ang = atan(r.x - side * .175, r.z + .01);
    pBump += .0024 * sin(r.y * 190. + sin(ang * 2.) * 1.5) * exp(-pow((r.y - 1.075) / .045, 2.)) * (.6 + .4 * cos(ang));
    pBump += .0012 * sin(ang * 5. + r.y * 9.) * smoothstep(1.3, 1.12, r.y);
    pBump -= .0006 * smoothstep(.003, .001, abs(r.x - side * .14) ) * step(abs(r.z + .01), .02);
    float hem = vPInfo.x;
    if (tk == 1u) pBump += .0004 * sin(ang * 120.) * smoothstep(.03, .02, hem) * fine;
    pBump += .001 * smoothstep(.016, .012, hem) - .0008 * smoothstep(.003, .0, abs(hem - .014));
    pCol *= 1. - .06 * smoothstep(.003, .0, abs(hem - .014));
    if (tk == 2u) pRough = .46;
    else if (tk == 1u) pRough = .96;
  }
  if (pZ == 4) {
    float side = r.x > 0. ? 1. : -1.;
    float ang = atan(r.x - side * .085, r.z);
    if (pUp > .5) {
      pBump += .002 * sin(r.y * 150. + ang * 1.3) * exp(-pow((r.y - .48) / .05, 2.)) * (.5 + .5 * cos(ang));
      pBump += .0013 * sin(ang * 4. + r.y * 11.) ;
      float above = vPInfo.x;
      pBump += .0025 * sin(r.y * 120. + ang * 2.) * smoothstep(.1, .02, above) * step(r.y, .2);
      float outer = smoothstep(.0024, .0006, abs(side * ang - 1.5708) * .06);
      float inner = smoothstep(.0024, .0006, abs(side * ang + 1.5708) * .06);
      pBump -= .0006 * (outer + inner);
      pBump += .0008 * smoothstep(.012, .016, above) - .0006 * smoothstep(.003, .0, abs(above - .014));
      if (bk == 1u) {
        pRough = .9;
        pBump += .00025 * sin((r.y + ang * .06) * 1400.) * fine;
        pCol *= 1. + .16 * exp(-pow((r.y - .62) / .12, 2.)) * smoothstep(-.2, .8, cos(ang)) + .1 * exp(-pow((r.y - .47) / .04, 2.)) * smoothstep(0., 1., cos(ang));
        pCol = mix(pCol, vec3(.5, .33, .16), .4 * outer);
      } else if (bk == 2u) {
        pRough = .72;
        pBump += .0007 * smoothstep(.05, .0, abs(ang));
      } else if (bk == 3u) {
        pRough = .55;
      } else {
        pRough = .86;
        pBump += .00018 * sin((r.y - ang * .05) * 1500.) * fine;
      }
    } else if (pSkinW < .5) pRough = .5;
  }
  if (pZ == 10) {
    float ang = atan(r.x, r.z);
    pBump += .004 * sin(ang * 11. + vPInfo.z * 2.) * smoothstep(.15, 1., vPInfo.z);
    pBump -= .0008 * smoothstep(.97, 1., vPInfo.z);
  }
  if (pZ == 5) {
    if (((pF2 >> ${PEOPLE_F2.leather}u) & 1u) == 1u) pRough = pUp > .5 ? .3 : .6;
    else {
      pRough = .72;
      float lace = step(.055, r.y) * step(abs(abs(r.x) - .087), .02) * step(.03, r.z) * step(r.z, .13);
      pBump += .0007 * lace * smoothstep(.3, .0, abs(fract(r.z / .014) - .5));
    }
  }
  if (pZ >= 13 && pZ <= 15) {
    vec3 c = pZ == 13 ? vec3(.205, .93, .03) : pZ == 14 ? vec3(0., 1.17, -.168) : vec3(.19, .53, .005);
    vec3 hs = pZ == 13 ? vec3(.0325, .095, .125) : pZ == 14 ? vec3(.14, .2, .065) : vec3(.035, .135, .16);
    vec3 q = abs(r - c) - hs;
    float edge = smoothstep(.0012, .0, abs(max(q.y, max(q.x, q.z)) + .006)) * step(-.012, max(q.y, max(q.x, q.z)));
    pBump -= .0004 * edge;
    pCol *= 1. - .1 * edge;
    pRough = dot(pCol, vec3(.33)) < .05 ? .42 : .75;
    if (pZ == 14) pCol *= 1. - .3 * smoothstep(.0016, .0, abs(r.y - 1.355)) * step(abs(r.x), .12);
  }
}
`;
const peopleFragmentNormal = `
#include <normal_fragment_maps>
#ifdef PEOPLE_NEAR
{
  vec2 pdH = vec2(dFdx(pBump), dFdy(pBump));
  normal = pPerturb(-vViewPosition, normal, pdH, faceDirection);
  // The strand's direction, root to end, for the hair's highlight.
  vec3 pq0 = dFdx(-vViewPosition), pq1 = dFdy(-vViewPosition);
  vec3 pB = cross(pq1, normal) * pHst0.y + cross(normal, pq0) * pHst1.y;
  pHairT = pB / max(length(pB), 1e-7);
}
#endif
`;
// Light on skin and hair, in three's direct lighting: skin takes light round
// its edge, red furthest (a subsurface look); hair adds a strand highlight
// across its fall (shifted toward the root, white) and a broader, tinted one
// toward the ends, and a softer edge to its shading.
const peopleLights = () =>
  T.ShaderChunk.lights_physical_pars_fragment
    .replace(
      'vec3 irradiance = dotNL * directLight.color;',
      `vec3 irradiance = dotNL * directLight.color;
	vec3 pIrr = irradiance;
	float pNL = dot( geometryNormal, directLight.direction );
	if ( pSkinW > 0. ) {
		vec3 pWrap = clamp( ( vec3( pNL ) + vec3( .3, .14, .09 ) ) / vec3( 1.3, 1.14, 1.09 ), 0., 1. );
		pIrr = mix( pIrr, pWrap * directLight.color, pSkinW );
	}
	if ( pHairW > 0. ) {
		vec3 pH = normalize( directLight.direction + geometryViewDir );
		vec3 pT1 = normalize( pHairT + geometryNormal * .14 ), pT2 = normalize( pHairT - geometryNormal * .12 );
		float pa = dot( pT1, pH ), pb = dot( pT2, pH );
		float pS1 = pow( max( 1. - pa * pa, 0. ), 90. ), pS2 = pow( max( 1. - pb * pb, 0. ), 26. );
		reflectedLight.directSpecular += directLight.color * pHairW * pHairS * smoothstep( -.2, .4, pNL ) * ( .055 * pS1 + .2 * pS2 * ( material.diffuseColor * 1.6 + .012 ) );
		pIrr = mix( pIrr, directLight.color * clamp( pNL * .62 + .38, 0., 1. ) * smoothstep( -.4, .1, pNL ), pHairW * .55 );
	}`,
    )
    // The wrapped light reaches the diffuse term only: the specular keeps
    // three's own, which has no highlight on the side away from the light.
    .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'reflectedLight.directDiffuse += pIrr * BRDF_Lambert( material.diffuseColor );');
const peopleFragmentLight = `
// Contact shade and night lamp light from the street's light field, as on
// every other surface (materials.js lightShader); a body is lit from below
// less than from above.
float pLow = 1. - .3 * exp(-max(vPSite.y - pFloor, 0.) * 3.);
float pLight = pAo * pLow;
#ifdef PEOPLE_FIELD
vec2 pUV = (vPSite.xz - streetCenter) / 96. + .5;
vec3 pField = texture2D(streetField, clamp(pUV, 0., 1.)).rgb;
float pNearF = 1. - smoothstep(24., 35., distance(vPSite.xz, cameraPosition.xz));
float pAO = mix(1., mix(pField.r, 1., .45), (1. - smoothstep(0., .9, vPSite.y - pFloor)) * pNearF);
float pLamp = lampPower * .88 * pNearF * pField.g * exp(-abs(vPSite.y - 2.2) * .38);
outgoingLight = outgoingLight * pLight * mix(.3, 1., pAO) + diffuseColor.rgb * vec3(1., .49, .18) * pLamp * (.55 + .45 * pAo) * (1. + .25 * pSkinW);
#else
outgoingLight *= pLight;
#endif
`;

// The material of one level of the figure. Lit like the street (sun
// shadows, haze, the light field), never into the shadow map. The near one
// cuts its hair into strands with alpha to coverage.
function peopleMaterial(lod = 1) {
  const m = new T.MeshStandardMaterial({ roughness: 0.82, metalness: 0 }),
    lit = typeof localLighting === 'object',
    near = lod === 0;
  m.alphaToCoverage = near;
  m.userData.lod = { value: new T.Vector4(0, 1e9, 0, 1e4) };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.peopleTime = lifeTime;
    shader.uniforms.peopleLod = m.userData.lod;
    shader.uniforms.peopleStrands = { value: peopleStrandTexture() };
    if (lit) {
      shader.uniforms.streetCenter = localLighting.center;
      shader.uniforms.lampPower = localLighting.amount;
      shader.uniforms.streetField = localLighting.field;
    }
    shader.vertexShader = (peopleGlsl + peopleVertexFunctions + shader.vertexShader)
      .replace('#include <beginnormal_vertex>', peopleVertex)
      .replace('#include <begin_vertex>', 'vec3 transformed = pWorld;');
    shader.fragmentShader =
      (near ? '#define PEOPLE_NEAR\n' : '') +
      (lit ? '#define PEOPLE_FIELD\nuniform vec2 streetCenter;\nuniform float lampPower;\nuniform sampler2D streetField;\n' : '') +
      peopleFragmentHead +
      shader.fragmentShader
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
  {
    // Fade out a person the walker has stepped into, and cross-fade
    // between levels, by a screen-door pattern.
    float pD = pDither();
    if (vPInfo.w < .62 && smoothstep(.34, .62, vPInfo.w) < pD + .01) discard;
    if (pFadeOut(vPInfo.w, pD)) discard;
  }`,
        )
        .replace('#include <color_fragment>', peopleFragmentColor.replace('PEOPLE_FABRIC', peopleFabric))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(pRough, .2, 1.);')
        .replace('#include <normal_fragment_maps>', peopleFragmentNormal)
        .replace('#include <lights_physical_pars_fragment>', peopleLights())
        .replace('#include <opaque_fragment>', peopleFragmentLight + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'people' + (lit ? 1 : 0) + (near ? 'n' : 'm');
  return m;
}
// The bicycles' material: frame paint per bicycle, wheels and cranks turned
// on the GPU.
function peopleBikeMaterial() {
  const m = new T.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }),
    lit = typeof localLighting === 'object',
    G = peopleBikeGeometry;
  m.userData.lod = { value: new T.Vector4(0, 1e9, 0, 1e4) };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.peopleTime = lifeTime;
    shader.uniforms.peopleLod = m.userData.lod;
    if (lit) {
      shader.uniforms.streetCenter = localLighting.center;
      shader.uniforms.lampPower = localLighting.amount;
      shader.uniforms.streetField = localLighting.field;
    }
    shader.vertexShader =
      peopleGlsl +
      'attribute vec2 pBike;\nattribute vec4 bMove;\nattribute vec4 bGait;\nvarying vec3 vBColor;\nvarying vec3 vBInfo;\nvarying vec3 vPSite;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `if (pCull(bMove.xyz, 1.2)) { gl_Position = vec4(0., 0., -2., 1.); return; }
  int part = int(pBike.x + .5), zone = int(pBike.y + .5);
  vec3 v = position, nn = normal;
  float spin = 0.;
  vec3 hub = vec3(0.);
  if (part == 1 || part == 2) { spin = 12.566371 * bGait.x; hub = vec3(0., ${G.wheel.toFixed(3)}, part == 1 ? ${G.base.toFixed(3)} : ${(-G.base).toFixed(3)}); }
  if (part == 3) { spin = 6.2831853 * bGait.x; hub = vec3(${G.crank.map((c) => c.toFixed(3)).join(', ')}); }
  if (part != 0) { mat3 R = pRx(spin); v = R * (v - hub) + hub; nn = R * nn; }
  // Lean into a turn, about the line where the tyres meet the road.
  mat3 L = pRz(bGait.w);
  v = L * v; nn = L * nn;
  float c = cos(bMove.w), s = sin(bMove.w);
  vec3 bWorld = bMove.xyz + vec3(-c * v.x + s * v.z, v.y, -s * v.x - c * v.z);
  vec3 objectNormal = vec3(-c * nn.x + s * nn.z, nn.y, -s * nn.x - c * nn.z);
  vec3 paint = pLin(bGait.z);
  vBColor = zone == 0 ? paint : zone == 1 ? vec3(.62, .63, .64) : zone == 2 ? vec3(.018) : zone == 3 ? vec3(.07, .07, .075) : zone == 4 ? vec3(.03, .025, .022) : vec3(.8, .78, .7);
  vBInfo = vec3(zone == 1 ? .28 : zone == 0 ? .38 : zone == 2 ? .75 : .55, zone == 1 ? .85 : 0., length(bMove.xz - cameraPosition.xz));
  vPSite = bWorld;`,
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = bWorld;');
    shader.fragmentShader =
      (lit ? '#define PEOPLE_FIELD\nuniform vec2 streetCenter;\nuniform float lampPower;\nuniform sampler2D streetField;\n' : '') +
      'varying vec3 vBColor;\nvarying vec3 vBInfo;\nvarying vec3 vPSite;\nuniform vec4 peopleLod;\nconst float pFloor = 0.;\nfloat pSkinW = 0.;\n' +
      peopleDitherGlsl +
      shader.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (pFadeOut(vBInfo.z, pDither())) discard;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb *= vBColor;\nfloat pAo = 1.;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vBInfo.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vBInfo.y;')
        .replace('#include <opaque_fragment>', peopleFragmentLight + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'peopleBike' + (lit ? 1 : 0);
  return m;
}
// Soft shade on the ground under each person and bicycle, multiplied into
// the street (people do not draw into the sun's shadow map, which is not
// redrawn every frame).
function peopleShadowMaterial() {
  return new T.ShaderMaterial({
    uniforms: { peopleLod: { value: new T.Vector4(0, 175 * 175, 0, 0) } },
    vertexShader: `attribute vec4 sMove;
attribute vec4 sSize;
uniform vec4 peopleLod;
varying vec3 vS;
void main() {
  vec2 away = sMove.xz - cameraPosition.xz;
  float d2 = dot(away, away);
  if (d2 >= peopleLod.y) { gl_Position = vec4(0., 0., -2., 1.); return; }
  float c = cos(sMove.w), s = sin(sMove.w);
  vec2 q = position.xz * sSize.xy;
  vec3 w = vec3(sMove.x - c * q.x + s * q.y, sMove.y + .012, sMove.z - s * q.x - c * q.y);
  vS = vec3(position.xz, sSize.z * (1. - smoothstep(.45, 1., sqrt(d2) / sqrt(peopleLod.y))));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`,
    fragmentShader: `varying vec3 vS;
void main() {
  float r = length(vS.xy);
  float a = vS.z * (1. - smoothstep(.15, 1., r)) * (.75 + .25 * (1. - smoothstep(0., .35, r)));
  gl_FragColor = vec4(vec3(1. - a), 1.);
}`,
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.ZeroFactor,
    blendDst: T.SrcColorFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
}

// Sun shadows on the ground, as a second decal from the same list: each
// person's shadow is laid out away from the sun, as long as their height
// over the tangent of its elevation, as wide as they face across it, and
// soft further from the feet. It darkens only where the sun reaches the
// ground (three's shadow mask), so it is lost in the shade of a building.
// Off at night. People cast nothing into the shadow map itself.
function peopleSunMaterial() {
  const m = new T.ShadowMaterial({ color: 0, depthWrite: false });
  Object.assign(m, {
    toneMapped: false,
    fog: false,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.ZeroFactor,
    blendDst: T.SrcColorFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const sun = { value: new T.Vector3(0, 1, 0) },
    tint = { value: new T.Vector4(0.45, 0.49, 0.58, 1) };
  m.userData = { sun, tint };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.peopleSun = sun;
    shader.uniforms.peopleTint = tint;
    shader.vertexShader =
      'attribute vec4 sMove;\nattribute vec4 sSize;\nuniform vec3 peopleSun;\nvarying vec4 vSun;\nvarying float vSunW;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `vec2 back = -normalize(peopleSun.xz + 1e-5), side = vec2(back.y, -back.x);
  float H = sSize.w, L = clamp(H * length(peopleSun.xz) / max(peopleSun.y, .05), .3, 7.);
  float across = abs(dot(vec2(cos(sMove.w), sin(sMove.w)), side));
  float W = .34 * H / 1.7 * mix(.68, 1., across);
  float t = position.z * .5 + .5, along = t * (L + .3) - .14;
  vec2 g = sMove.xz + side * position.x * W + back * along;
  vec3 transformed = vec3(g.x, sMove.y + .014, g.y);
  vSun = vec4(position.x * W, along, L, (1. - smoothstep(38., 64., distance(sMove.xz, cameraPosition.xz))) * smoothstep(.06, .14, peopleSun.y));
  vSunW = W / .34 / H * 1.7;`,
      );
    shader.fragmentShader =
      'uniform vec4 peopleTint;\nvarying vec4 vSun;\nvarying float vSunW;\n' +
      shader.fragmentShader
        .replace(
          'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
          `float tt = vSun.y / vSun.z;
  // Half width along the body: legs, hips and shoulders, neck, head.
  float hw = mix(.09, .12, smoothstep(.05, .45, tt));
  hw = mix(hw, .19, smoothstep(.44, .52, tt));
  hw = mix(hw, .215, smoothstep(.6, .78, tt));
  hw = mix(hw, .065, smoothstep(.79, .83, tt));
  hw = mix(hw, .09, smoothstep(.84, .88, tt));
  hw *= vSunW;
  float soft = .015 + .05 * max(tt, 0.) * min(vSun.z, 4.) / 3.;
  float a = 1. - smoothstep(hw - soft, hw + soft, abs(vSun.x));
  a *= smoothstep(-.1, -.02, vSun.y) * (1. - smoothstep(.95, 1.0 + soft / max(vSun.z, .3), tt));
  a *= peopleTint.a * vSun.w * getShadowMask();
  gl_FragColor = vec4(mix(vec3(1.), peopleTint.rgb, a), 1.);`,
        )
        .replace('#include <tonemapping_fragment>', '')
        .replace('#include <colorspace_fragment>', '')
        .replace('#include <fog_fragment>', '');
  };
  m.customProgramCacheKey = () => 'people-sun';
  return m;
}
