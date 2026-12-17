// People, part one: the figures. Pedestrians and cyclists are original,
// procedural figures made here in code, with no assets: one rigged body in a
// bind pose, lofted from rings, with the parts a person may wear or carry
// (skirt, dress or coat, hair styles, bags, phone, umbrella, cap) folded in
// and hidden per person. Each vertex names its bone, how much of the bone's
// parent it follows at a joint, a colour zone and a little baked occlusion.
// The vertex shader (peopleVertex) poses every person on the GPU from its
// gait phase, speed and pose: heel strike, knee flex, hip sway and pelvis
// turn, counter-turning shoulders, arm swing, a steady head, standing idles,
// a phone held up and pedalling. people-crowd.js decides where they walk.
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
// A point on the head at height y and angle a (0 to the left, PI/2 ahead),
// pushed out by `out`, for the hair and the cap.
function peopleHeadAt(y, a, out) {
  const H = peopleHead;
  let i = 0;
  while (i < H.length - 2 && H[i + 1][0] < y) i++;
  const t = clamp((y - H[i][0]) / (H[i + 1][0] - H[i][0]), 0, 1),
    l = (k) => H[i][k] + (H[i + 1][k] - H[i][k]) * t,
    c = Math.cos(a),
    s = Math.sin(a);
  return [(l(1) + out) * c, y, l(4) + (l(s > 0 ? 2 : 3) + out) * s];
}
// The figure at one level of detail: 0 near, 1 mid, 2 far.
function peopleBody(lod) {
  const P = [],
    K = [],
    I = [],
    B = PEOPLE_BONES,
    Z = PEOPLE_ZONES,
    n3 = (a, b, c) => [a, b, c][lod];
  const vert = (x, y, z, bone, w, zone, ao) => {
    P.push(x, y, z);
    K.push(bone, w, zone, ao);
    return P.length / 3 - 1;
  };
  // Rings round the vertical, low to high: [y, rx, front, back, cx, cz, d]
  // where d is the coarsest detail that keeps the ring. at(y, x, z, a) gives
  // [bone, parent share, zone, occlusion]. arc: an open shell between angles.
  function loft(rings, n, at, { sq = 2, bottom = false, top = null, arc = null } = {}) {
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
        I.push(a, c, b, b, c, d);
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
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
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
      [1.345, 0.18, 0.09, 0.09, 0, 0, 0],
      [1.385, 0.165, 0.07, 0.075, 0, -0.005, 1],
      [1.415, 0.11, 0.055, 0.06, 0, -0.01, 2],
      [1.44, 0.058, 0.05, 0.055, 0, -0.012, 0],
      [1.48, 0.05, 0.047, 0.05, 0, -0.014, 1],
      [1.512, 0.046, 0.044, 0.046, 0, -0.012, 2],
    ],
    n3(16, 10, 6),
    (y, x, z) => {
      const armpit = Math.abs(x) > 0.12 && y > 1.16 && y < 1.37 ? 0.72 + 0.28 * smooth(0.12, 0.18, Math.abs(x)) * 0 : 1,
        crotch = y < 0.83 ? 0.6 + 0.4 * smooth(0.77, 0.86, y) : 1,
        chin = y > 1.44 && z > 0 ? 0.72 : 1;
      if (y >= 1.43) return [B.head, y > 1.5 ? 0.35 : y > 1.46 ? 0.6 : 0.88, Z.skin, chin];
      if (y < 0.95) return [B.pelvis, 0, Z.torso, crotch];
      if (y < 1.1) return [B.chest, smooth(1.1, 0.95, y), Z.torso, 1];
      return [B.chest, 0, Z.torso, armpit];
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
        [1.33, 0.05, 0.05, 0.049, ax, -0.01, 0],
        [1.38, 0.051, 0.052, 0.05, ax, -0.01, 2],
        [1.408, 0.04, 0.042, 0.04, ax - s * 0.008, -0.01, 1],
        [1.425, 0.022, 0.024, 0.022, ax - s * 0.016, -0.01, 2],
      ],
      n3(8, 6, 4),
      (y, x) => {
        const inner = s * (x - ax) < 0 && y > 1.2 ? 0.8 : 1;
        if (y > 1.37) return [upper, 0.85 * smooth(1.35, 1.425, y), Z.arm, inner];
        if (y > 1.1) return [upper, 0, Z.arm, inner];
        if (y > 1.03) return [fore, 0.7 * smooth(1.03, 1.1, y), Z.arm, 0.92];
        return [fore, 0, Z.arm, 1];
      },
    );
    // Hand, fingers relaxed.
    loft(
      [
        [0.645, 0.008, 0.016, 0.016, ax - s * 0.004, 0.004, 2],
        [0.668, 0.014, 0.03, 0.028, ax - s * 0.004, 0.004, 0],
        [0.705, 0.016, 0.036, 0.032, ax - s * 0.004, 0.004, 1],
        [0.75, 0.019, 0.039, 0.035, ax - s * 0.004, 0.004, 0],
        [0.8, 0.02, 0.037, 0.033, ax - s * 0.004, 0.002, 2],
        [0.838, 0.02, 0.028, 0.026, ax, -0.006, 1],
      ],
      n3(6, 5, 4),
      () => [fore, 0, Z.hand, 1],
      { bottom: true },
    );
    if (lod === 0) {
      // Thumb, along the front of the hand.
      loft(
        [
          [0.742, 0.008, 0.009, 0.009, ax - s * 0.013, 0.04, 2],
          [0.772, 0.011, 0.012, 0.012, ax - s * 0.012, 0.034, 2],
          [0.81, 0.012, 0.013, 0.013, ax - s * 0.008, 0.022, 2],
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
      n3(10, 7, 5),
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
      n3(8, 6, 4),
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
  // The head, with a soft nose, brow, cheeks and ears pressed into the rings.
  const headFirst = P.length / 3,
    hn = n3(18, 10, 6);
  loft(
    peopleHead.map((r, i) => [r[0], r[1], r[2], r[3], 0, r[4], [1, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0][i]]),
    hn,
    (y, x, z) => [B.head, 0, Z.skin, y < 1.49 && z > -0.01 ? 0.75 : 1],
    { top: 1.702 },
  );
  if (lod < 2)
    for (let v = headFirst; v < P.length / 3; v++) {
      const x = P[v * 3],
        y = P[v * 3 + 1],
        z = P[v * 3 + 2],
        a = Math.atan2(z, x),
        front = Math.abs(a - PI / 2),
        bump = (c, w, h, hy) => h * Math.exp(-(((front - c) / w) ** 2)) * Math.exp(-(((y - hy) / 0.016) ** 2));
      // Nose, brow, eye sockets and cheekbones push out or in along z.
      let dz = 0;
      if (z > 0) {
        dz += bump(0, 0.2, 0.018, 1.558) + bump(0, 0.2, 0.008, 1.585) + bump(0, 0.25, 0.004, 1.527);
        dz += lod ? 0 : bump(0.45, 0.32, 0.004, 1.617) - bump(0.42, 0.16, 0.005, 1.588) + bump(0.78, 0.25, 0.003, 1.56);
        P[v * 3 + 2] += dz;
      }
      // Ears, at the sides and a little behind.
      const side = Math.min(Math.abs(a + 0.12), Math.abs(Math.abs(a) - PI + 0.12));
      if (y > 1.54 && y < 1.63) {
        const ear = 0.011 * Math.exp(-((side / 0.24) ** 2)) * Math.sin(((y - 1.54) / 0.09) * PI);
        P[v * 3] += Math.sign(x) * ear;
      }
    }
  // Hair: a cap over the crown down to the hairline, which sits on the
  // forehead, above the ears and low at the nape, its edge close to the
  // scalp (a fringe is brought down over the forehead in the shader).
  const hairline = (a) => {
    const s = Math.sin(a);
    return s > 0 ? 1.6 + 0.048 * s ** 1.5 : 1.6 - 0.07 * (-s) ** 1.3;
  };
  {
    const n = n3(16, 10, 6),
      us = [[0.14, 0.32, 0.52, 0.7, 0.86, 1], [0.35, 0.68, 1], [0.5, 1]][lod],
      first = P.length / 3;
    for (let i = us.length - 1; i >= 0; i--)
      for (let j = 0; j < n; j++) {
        const a = ((j + 0.5) / n) * 2 * PI,
          u = us[i],
          y = 1.704 - u * (1.704 - hairline(a)),
          [x, , z] = peopleHeadAt(y, a, 0.004 + 0.015 * (1 - u) ** 0.7);
        vert(x, y, z, B.head, 0, Z.hair, u > 0.9 ? 0.85 : 1);
      }
    for (let i = 0; i + 1 < us.length; i++)
      for (let j = 0; j < n; j++) {
        const a = first + i * n + j,
          b = first + i * n + ((j + 1) % n),
          c = a + n,
          d = b + n;
        I.push(a, c, b, b, c, d);
      }
    const last = first + (us.length - 1) * n,
      pole = vert(0, 1.716, -0.004, B.head, 0, Z.hair, 1);
    for (let j = 0; j < n; j++) I.push(pole, last + ((j + 1) % n), last + j);
  }
  // Bob: hair hanging to the jaw at the sides and back, open at the face.
  {
    const n = n3(13, 8, 5),
      ys = [[1.475, 1.51, 1.55, 1.59, 1.625], [1.475, 1.55, 1.625], [1.475, 1.625]][lod],
      arc = [PI / 2 + 0.95, PI / 2 + 2 * PI - 0.95];
    loft(
      ys.map((y) => {
        const [xs] = peopleHeadAt(Math.max(y, 1.585), 0, 0),
          [, , zf] = peopleHeadAt(Math.max(y, 1.585), PI / 2, 0),
          [, , zb] = peopleHeadAt(Math.max(y, 1.585), -PI / 2, 0),
          f = 0.017 + 0.014 * clamp((1.6 - y) / 0.125, 0, 1);
        return [y, xs + f, zf + f, -zb + f, 0, 0];
      }),
      n,
      (y) => [B.head, 0, Z.bob, y < 1.5 ? 0.8 : 1],
      { arc },
    );
  }
  // Long hair down the back.
  {
    const n = n3(9, 6, 4),
      ys = [[1.22, 1.3, 1.38, 1.46, 1.53, 1.58], [1.22, 1.38, 1.53, 1.58], [1.22, 1.45, 1.58]][lod];
    loft(
      ys.map((y) => {
        const back = y > 1.47 ? -peopleHeadAt(Math.max(y, 1.52), -PI / 2, 0)[2] + 0.018 : 0.11 + 0.012 * (1.47 - y);
        return [y, 0.085 + 0.025 * clamp((1.5 - y) / 0.25, 0, 1), 0.06, back, 0, 0];
      }),
      n,
      (y) => [B.head, y >= 1.5 ? 0 : y > 1.4 ? 0.7 * (1.5 - y) * 10 : 0.95, Z.long, y < 1.3 ? 0.85 : 1],
      { arc: [(3 * PI) / 2 - 1.05, (3 * PI) / 2 + 1.05] },
    );
  }
  if (lod < 2) {
    // Bun at the back of the crown, and a ponytail.
    const bun = [];
    for (let i = 0; i <= 4; i++) {
      const y = 1.665 - 0.042 + (0.084 * i) / 4,
        r = Math.sqrt(Math.max(0.042 ** 2 - (y - 1.665) ** 2, 0)) + 0.004;
      bun.push([y, r, r, r, 0, -0.112]);
    }
    loft(bun, n3(8, 6, 0), () => [B.head, 0, Z.bun, 1], { bottom: true, top: 1.71 });
    loft(
      [
        [1.4, 0.012, 0.012, 0.012, 0, -0.142],
        [1.47, 0.026, 0.024, 0.028, 0, -0.14],
        [1.56, 0.032, 0.028, 0.032, 0, -0.128],
        [1.625, 0.024, 0.02, 0.024, 0, -0.11],
      ],
      n3(6, 4, 0),
      (y) => [B.head, y > 1.55 ? 0 : 0.6, Z.tail, 1],
      { bottom: true, top: 1.632 },
    );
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
      n3(16, 10, 6),
      (y, x) => {
        const u = (1.035 - y) / (1.035 - 0.47);
        return [x > 0 ? B.thighL : B.thighR, 1 - 0.62 * smooth(0.12, 1, u), Z.skirt, u];
      },
      { sq: 2.3 },
    );
  }
  // Obi bow at the back of the waist.
  box(0, 1.075, -0.12, 0.22, 0.11, 0.06, B.chest, 0.5, Z.obi);
  // Bags: one on the hip from a strap over the other shoulder, one on the
  // back, one in the left hand.
  box(0.205, 0.93, 0.03, 0.065, 0.19, 0.25, B.pelvis, 0, Z.shoulderBag);
  box(0, 1.17, -0.168, 0.28, 0.4, 0.13, B.chest, 0, Z.backpack);
  box(0.19, 0.52, 0.005, 0.06, 0.3, 0.33, B.foreL, 0, Z.handBag);
  if (lod === 0)
    for (const z of [-0.07, 0.07]) box(0.19, 0.7, z, 0.012, 0.06, 0.012, B.foreL, 0, Z.handBag, 0.8);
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
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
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

// GLSL shared by the figures and their bicycles.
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
// The figure's vertex shader, in place of three's beginnormal chunk: it
// culls, poses and skins the vertex and leaves world position and normal.
const peopleVertex = `
float pHs = pBody.x / 1.7;
if (pCull(pMove.xyz, 1.3 * pHs + (abs(pGait.z - 2.) < .5 ? .7 : 0.))) { gl_Position = vec4(0., 0., -2., 1.); return; }
uint pFlags = uint(pStyle.x);
int pZone = int(pSkin.z + .5);
if (pZone >= 7 && ((pFlags >> uint(pZone)) & 1u) == 0u) { gl_Position = vec4(0., 0., -2., 1.); return; }
int pBone = int(pSkin.x + .5);
float pPhase = pGait.x, pSpeed = pGait.y, pKind = pGait.z;
float pT = peopleTime + pLook.w * 61.;
bool pCycle = abs(pKind - 2.) < .5, pPhone = abs(pKind - 1.) < .5;
float pKimono = float((pFlags >> 12u) & 1u), pUmb = float((pFlags >> 17u) & 1u);
float pWalk = pCycle ? 0. : smoothstep(.05, .42, pSpeed);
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
// A fringe: the front of the hairline comes down over the forehead.
if (pZone == 6 && ((pFlags >> 2u) & 1u) == 1u && pSkin.w < .9 && v.z > 0.) {
  float drop = (.018 + .01 * fract(pLook.w * 7.)) * smoothstep(0., .07, v.z);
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
  float flare = 1. + max(u - .18, 0.) / .82 * pLook.y;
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
if (pPhone) pHeadDown = .45;
if (pIdle > .5 && pGait.w > .5) pHeadDown += .18;
vec3 pivot = vec3(0., .88, 0.), pivotQ = pivot;
mat3 Rb = Rp, Rq = Rp;
vec3 ob = oP, oq = oP;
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
    if (side < 0. && pPhone) { swing = .42; elbow = 1.8; abd = .16; }
    if (side < 0. && pUmb > .5) { swing = .36; elbow = 1.42; abd = .12; }
    if (side > 0. && pIdle > .5 && pGait.w > 1.5) { swing = .25; elbow = 1.6; abd = .2; }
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
} else if (pBone >= 7 && pZone != 10) {
  float side = pBone <= 9 ? 1. : -1.;
  vec4 f = side > 0. ? fL : fR;
  vec3 hipR = vec3(side * .085, .88, 0.);
  vec3 h = Rp * (hipR - pivot) + oP;
  vec3 knee, ankle;
  mat3 Rt, Rs;
  pLeg(h, f.xyz, normalize(vec3(side * (pCycle ? .25 : .1), 0., 1.)), Rt, Rs, knee, ankle);
  if (pBone == 7 || pBone == 10) { Rb = Rt; ob = h; pivot = hipR; }
  else if (pBone == 8 || pBone == 11) { Rb = Rs; ob = knee; pivot = hipR - vec3(0., .4, 0.); Rq = Rt; oq = h; pivotQ = hipR; }
  else {
    Rb = pRy(side * .1) * pRx(-f.w);
    ob = ankle;
    pivot = vec3(side * .085, .08, 0.);
    Rq = Rs; oq = knee; pivotQ = hipR - vec3(0., .4, 0.);
  }
}
vec3 pLocal = mix(Rb * (v - pivot) + ob, Rq * (v - pivotQ) + oq, pSkin.y);
vec3 pNl = normalize(mix(Rb * normal, Rq * normal, pSkin.y));
if (pZone == 10) {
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
else if (pZone == 6 || (pZone >= 7 && pZone <= 9) || pZone == 19) { A = Bc = cHair; rough = .45; }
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
`;
// Helpers of the figure's vertex shader.
const peopleVertexFunctions = `
attribute vec4 pSkin;
attribute vec4 pMove;
attribute vec4 pGait;
attribute vec4 pBody;
attribute vec4 pStyle;
attribute vec4 pLook;
attribute vec4 pColA;
attribute vec4 pColB;
varying vec3 vPColA;
varying vec3 vPColB;
varying vec3 vPColC;
varying vec4 vPInfo;
varying vec3 vPRest;
varying vec3 vPSite;
varying float vPRough;
varying float vPFlags;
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
// The figure's fragment shader: colour, face, straps, mask, light field.
const peopleFragmentColor = `
float pFw = fwidth(vPInfo.x) + 1e-4;
vec3 pCol = mix(vPColA, vPColB, smoothstep(-pFw, pFw, vPInfo.x));
int pZ = int(vPInfo.y + .5);
vec3 r = vPRest;
float pAo = vPInfo.z;
if (pZ == 10) pAo = 1. - .25 * smoothstep(.85, 1., vPInfo.z);
if (pZ == 0 && r.y > 1.47 && r.z > .045) {
  // A soft generic face: shaded sockets and a faint iris, brows, lips.
  float ex = abs(r.x) - .032, ey = r.y - 1.592;
  float socket = exp(-(ex * ex + ey * ey * 1.6) / .00022);
  pCol *= 1. - .22 * socket;
  float iris = smoothstep(.0068, .0042, length(vec2(ex, ey * 1.2)));
  pCol = mix(pCol, vec3(.035, .025, .02), iris * .85 * smoothstep(.07, .085, r.z));
  float brow = smoothstep(.0045, .0018, abs(r.y - 1.618 - .006 * (1. - pow((abs(r.x) - .033) / .02, 2.)))) * smoothstep(.055, .045, abs(abs(r.x) - .033) + .028);
  pCol = mix(pCol, vPColB * .8, brow * .55);
  float lip = smoothstep(.006, .002, abs(r.y - 1.522)) * smoothstep(.024, .016, abs(r.x));
  pCol *= mix(vec3(1.), vec3(.84, .62, .6), lip * .7);
  pCol *= 1. + .05 * exp(-pow((abs(r.x) - .045) / .015, 2.) - pow((r.y - 1.56) / .015, 2.)) * vec3(1., .5, .4);
  // A face mask, where the person wears one.
  float mk = mod(floor(vPFlags + .5), 4.);
  vec3 mc = mk < 1.5 ? vec3(.8, .82, .84) : mk < 2.5 ? vec3(.42, .5, .6) : vec3(.022);
  float mask = step(.5, mk) * smoothstep(.006, .0, abs(r.y - 1.535) - .045) * smoothstep(.0, .006, .075 - abs(r.x)) * step(.03, r.z);
  pCol = mix(pCol, mc, mask);
  pAo = mix(pAo, 1., mask);
}
if (pZ == 1) {
  float flags = floor((vPFlags + .5) / 4.);
  bool mirror = mod(flags, 2.) > .5;
  // Kimono: an obi round the waist.
  if (mod(floor(flags / 2.), 2.) > .5)
    pCol = mix(pCol, vPColC, smoothstep(.004, 0., abs(r.y - 1.06) - .075));
  // A shoulder bag's strap from the hip across the body to the other
  // shoulder, or a backpack's two straps.
  float sx = mirror ? -r.x : r.x;
  if (mod(floor(flags / 4.), 2.) > .5) {
    vec2 q = vec2(sx - .16, r.y - .96);
    float t = dot(q, vec2(-.537, .844)), d = abs(dot(q, vec2(.844, .537)));
    pCol = mix(pCol, vPColC, smoothstep(.019, .014, d) * step(0., t) * step(t, .56));
  }
  if (mod(floor(flags / 8.), 2.) > .5 && r.z > 0.)
    pCol = mix(pCol, vPColC, smoothstep(.017, .012, abs(abs(r.x) - .088)) * step(1.02, r.y));
}
// Fabric: a faint weave of light and shade so cloth is not flat paint.
if (pZ == 1 || pZ == 2 || pZ == 4 || pZ == 10 || pZ == 11) {
  float n = sin(r.x * 310. + sin(r.y * 120.) * 2.) * sin(r.y * 290. + r.z * 200.);
  pCol *= 1. + .03 * n;
}
diffuseColor.rgb *= pCol;
`;
const peopleFragmentLight = `
// Contact shade and night lamp light from the street's light field, as on
// every other surface (materials.js lightShader); a body is lit from below
// less than from above.
float pLow = 1. - .3 * exp(-max(vPSite.y - pFloor, 0.) * 3.);
float pLight = pAo * pLow;
#ifdef PEOPLE_FIELD
vec2 pUV = (vPSite.xz - streetCenter) / 96. + .5;
vec3 pField = texture2D(streetField, clamp(pUV, 0., 1.)).rgb;
float pNear = 1. - smoothstep(24., 35., distance(vPSite.xz, cameraPosition.xz));
float pAO = mix(1., mix(pField.r, 1., .45), (1. - smoothstep(0., .9, vPSite.y - pFloor)) * pNear);
float pLamp = lampPower * .88 * pNear * pField.g * exp(-abs(vPSite.y - 2.2) * .38);
outgoingLight = outgoingLight * pLight * mix(.3, 1., pAO) + diffuseColor.rgb * vec3(1., .49, .18) * pLamp * (.55 + .45 * pAo);
#else
outgoingLight *= pLight;
#endif
`;

// The material shared by the three levels of the figure. Lit like the
// street (sun shadows, haze, the light field), never into the shadow map.
function peopleMaterial() {
  const m = new T.MeshStandardMaterial({ roughness: 0.82, metalness: 0 }),
    lit = typeof localLighting === 'object';
  m.userData.lod = { value: new T.Vector4(0, 1e9, 0, 0) };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.peopleTime = lifeTime;
    shader.uniforms.peopleLod = m.userData.lod;
    if (lit) {
      shader.uniforms.streetCenter = localLighting.center;
      shader.uniforms.lampPower = localLighting.amount;
      shader.uniforms.streetField = localLighting.field;
    }
    shader.vertexShader = (peopleGlsl + peopleVertexFunctions + shader.vertexShader)
      .replace('#include <beginnormal_vertex>', peopleVertex)
      .replace('#include <begin_vertex>', 'vec3 transformed = pWorld;');
    shader.fragmentShader =
      (lit ? '#define PEOPLE_FIELD\nuniform vec2 streetCenter;\nuniform float lampPower;\nuniform sampler2D streetField;\n' : '') +
      'varying vec3 vPColA;\nvarying vec3 vPColB;\nvarying vec3 vPColC;\nvarying vec4 vPInfo;\nvarying vec3 vPRest;\nvarying vec3 vPSite;\nvarying float vPRough;\nvarying float vPFlags;\nconst float pFloor = 0.;\n' +
      shader.fragmentShader
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
  // Fade out a person the walker has stepped into, by a screen-door pattern.
  if (vPInfo.w < .62) {
    float pDither = fract(dot(floor(gl_FragCoord.xy), vec2(.5, .25)) + fract(floor(gl_FragCoord.y * .5) * .5));
    if (smoothstep(.34, .62, vPInfo.w) < pDither + .01) discard;
  }`,
        )
        .replace('#include <color_fragment>', peopleFragmentColor)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vPRough;')
        .replace('#include <opaque_fragment>', peopleFragmentLight + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'people' + (lit ? 1 : 0);
  return m;
}
// The bicycles' material: frame paint per bicycle, wheels and cranks turned
// on the GPU.
function peopleBikeMaterial() {
  const m = new T.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }),
    lit = typeof localLighting === 'object',
    G = peopleBikeGeometry;
  m.userData.lod = { value: new T.Vector4(0, 1e9, 0, 0) };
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
      'attribute vec2 pBike;\nattribute vec4 bMove;\nattribute vec4 bGait;\nvarying vec3 vBColor;\nvarying vec2 vBInfo;\nvarying vec3 vPSite;\n' +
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
  vBInfo = vec2(zone == 1 ? .28 : zone == 0 ? .38 : zone == 2 ? .75 : .55, zone == 1 ? .85 : 0.);
  vPSite = bWorld;`,
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = bWorld;');
    shader.fragmentShader =
      (lit ? '#define PEOPLE_FIELD\nuniform vec2 streetCenter;\nuniform float lampPower;\nuniform sampler2D streetField;\n' : '') +
      'varying vec3 vBColor;\nvarying vec2 vBInfo;\nvarying vec3 vPSite;\nconst float pFloor = 0.;\n' +
      shader.fragmentShader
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
