// Birds, part one: the bodies. One procedural bird, modelled at the size of
// a feral pigeon (32 cm, 66 cm across the wings), in a near version of some
// 470 triangles and a far one of some 110. Every vertex knows the part it
// belongs to (body, neck and head, the arm or hand of a wing, a leg, the
// tail) and the patch of plumage it shows, so one draw of each version
// poses and paints every bird on the GPU: a pigeon, a jungle crow, a tree
// sparrow, pintails, tufted ducks and shovelers (drakes and ducks), a
// black-headed gull in winter plumage and a great cormorant. Each instance
// carries where it is and how it stands (heading, pitch, bank), its wings
// (folded or spread, the flap's phase and depth, the dihedral of a glide),
// its head (bob, peck, turn), its legs (stride, tucked in flight, reaching
// to land) and its tail; birds-flock.js moves them on the CPU. Sun shadows
// are soft decals laid on the ground away from the sun, which follow a
// bird into the air and fade as it climbs.
const BIRD_STRIDE = 20,
  BIRD_SPECIES = { pigeon: 0, crow: 1, sparrow: 2, pintail: 3, tufted: 4, shoveler: 5, gull: 6, cormorant: 7 };
// Per species, three vec4s: (body length, width, height, neck length),
// (head size, bill length, bill width, bill depth), (tail length, wing span,
// wing chord, leg length). The overall size is per instance.
const birdShapes = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1.02, 0.86, 0.92, 0.8, 1.1, 1.8, 1.5, 2.5, 1.35, 1.12, 1.12, 1.35],
  [0.95, 1.05, 1.08, 0.45, 1.32, 0.75, 1.9, 1.9, 0.95, 0.95, 1.1, 0.9],
  [1.18, 1.16, 0.8, 1.5, 0.95, 1.55, 2.4, 0.62, 1.15, 1.0, 0.85, 0.7],
  [1.0, 1.22, 0.9, 0.7, 1.22, 1.35, 2.3, 0.7, 0.7, 0.92, 0.9, 0.7],
  [1.1, 1.2, 0.84, 0.95, 1.05, 2.1, 3.6, 0.62, 0.8, 0.95, 0.88, 0.7],
  [1.08, 0.9, 0.92, 0.9, 1.0, 1.55, 1.1, 1.05, 1.0, 1.55, 0.88, 1.3],
  [1.3, 0.92, 0.9, 1.75, 0.92, 2.2, 1.15, 1.1, 1.5, 1.05, 0.95, 0.75],
];
// The pivots of the model, in metres (x forward, y up).
const birdGlslConst = `
const vec3 B_BODY = vec3(-.02, .124, 0.), B_NECK = vec3(.078, .168, 0.), B_HEAD = vec3(.104, .222, 0.),
  B_BILL = vec3(.135, .223, 0.), B_TAIL = vec3(-.105, .115, 0.), B_SHOULDER = vec3(.04, .162, .04),
  B_HIP = vec3(.005, .09, .018);
const float B_ARM = .12;`;
// Builds one version of the bird. near: the detailed one.
function birdGeometry(near) {
  const P = [],
    N = [],
    S = [],
    R = [],
    U = [],
    I = [];
  let n = 0;
  const vert = (p, nrm, part, w, region, u = 0, v = 0) => {
    P.push(p[0], p[1], p[2]);
    const l = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
    N.push(nrm[0] / l, nrm[1] / l, nrm[2] / l);
    S.push(part, w);
    R.push(region);
    U.push(u, v);
    return n++;
  };
  const tri = (a, b, c) => I.push(a, b, c);
  // A tube along a spine in the x-y plane: rings of [x, y, a (radius
  // across the spine in that plane), b (radius sideways), weight]. region(i,
  // up, side) names the plumage of each vertex.
  const loft = (rings, segs, part, region, capStart, capEnd) => {
    const base = n,
      count = rings.length;
    rings.forEach((r, i) => {
      const prev = rings[Math.max(0, i - 1)],
        next = rings[Math.min(count - 1, i + 1)],
        tx = next[0] - prev[0],
        ty = next[1] - prev[1],
        tl = Math.hypot(tx, ty) || 1,
        nx = -ty / tl,
        ny = tx / tl;
      for (let j = 0; j < segs; j++) {
        const t = (j / segs) * 2 * PI,
          c = Math.cos(t),
          s = Math.sin(t);
        // Ellipse normal: scaled by the other radius.
        const en = [nx * c * r[3], ny * c * r[3], s * r[2]];
        vert([r[0] + nx * r[2] * c, r[1] + ny * r[2] * c, r[3] * s], en, part, r[4], region(i, c, s), i / (count - 1), j / segs);
      }
    });
    for (let i = 0; i < count - 1; i++)
      for (let j = 0; j < segs; j++) {
        const a = base + i * segs + j,
          b = base + i * segs + ((j + 1) % segs),
          c = a + segs,
          d = b + segs;
        tri(a, c, b);
        tri(b, c, d);
      }
    const cap = (i, dir) => {
      const r = rings[i],
        o = rings[i + (dir > 0 ? -1 : 1)],
        tx = r[0] - o[0],
        ty = r[1] - o[1],
        l = Math.hypot(tx, ty) || 1,
        tip = vert([r[0] + (tx / l) * r[2] * 0.6, r[1] + (ty / l) * r[2] * 0.6, 0], [tx, ty, 0], part, r[4], region(i, 0, 0), i / (count - 1), 0);
      for (let j = 0; j < segs; j++) {
        const a = base + i * segs + j,
          b = base + i * segs + ((j + 1) % segs);
        if (dir > 0) tri(a, b, tip);
        else tri(b, a, tip);
      }
    };
    if (capStart) cap(0, -1);
    if (capEnd) cap(count - 1, 1);
  };
  // Regions: 0 belly, 1 back, 2 neck, 3 breast, 4 head, 5 bill, 6 cere,
  // 7 eye, 8 legs, 9 tail, 10 upper wing (arm), 11 upper wing (hand),
  // 12 under wing, 13 under tail, 14 rump.
  const bodyRings = [
    [-0.12, 0.112, 0.012, 0.016, 0],
    [-0.1, 0.113, 0.032, 0.038, 0],
    [-0.06, 0.118, 0.05, 0.052, 0],
    [-0.015, 0.124, 0.058, 0.058, 0],
    [0.025, 0.133, 0.058, 0.056, 0],
    [0.058, 0.148, 0.048, 0.046, 0],
    [0.078, 0.168, 0.036, 0.034, 0.05],
    [0.09, 0.19, 0.027, 0.026, 0.35],
    [0.099, 0.208, 0.022, 0.021, 0.7],
    [0.104, 0.222, 0.018, 0.017, 1],
  ];
  const ringsNear = bodyRings,
    ringsFar = [bodyRings[0], bodyRings[2], bodyRings[3], bodyRings[5], bodyRings[7], bodyRings[9]];
  const rings = near ? ringsNear : ringsFar;
  // Body and neck: parts 0 (body) and 1 (neck, weighted toward the head).
  const neckFrom = rings.findIndex((r) => r[4] > 0);
  const bodyRegion = (i, up) => {
    const r = rings[i];
    if (r[4] > 0) return up < -0.2 && r[4] < 0.5 ? 3 : 2;
    if (r[0] > 0.04) return up < 0.1 ? 3 : 1;
    if (r[0] < -0.085) return up < 0 ? 13 : 14;
    return up < -0.05 ? 0 : 1;
  };
  loft(rings.map((r) => [r[0], r[1], r[2], r[3], r[4]]), near ? 10 : 6, 0, bodyRegion, true, false);
  // The neck rings belong to part 1, blended toward the head by weight.
  {
    const segs = near ? 10 : 6;
    for (let i = neckFrom; i < rings.length; i++) for (let j = 0; j < segs; j++) S[(i * segs + j) * 2] = 1;
  }
  // The head: an egg longer than it is tall, and the bill.
  {
    const cx = 0.114,
      cy = 0.228,
      rx = 0.027,
      ry = 0.023,
      rz = 0.02,
      lat = near ? 6 : 3,
      lon = near ? 10 : 6,
      base = n;
    for (let i = 0; i <= lat; i++) {
      const a = (i / lat) * PI,
        sa = Math.sin(a),
        ca = Math.cos(a);
      for (let j = 0; j < lon; j++) {
        const b = (j / lon) * 2 * PI,
          x = cx + rx * ca,
          y = cy + ry * sa * Math.cos(b),
          z = rz * sa * Math.sin(b);
        // A flatter crown and a fuller face.
        vert([x, y, z], [ca / rx, (sa * Math.cos(b)) / ry, (sa * Math.sin(b)) / rz], 1, 1, 4, ca * 0.5 + 0.5, j / lon);
      }
    }
    for (let i = 0; i < lat; i++)
      for (let j = 0; j < lon; j++) {
        const a = base + i * lon + j,
          b = base + i * lon + ((j + 1) % lon),
          c = a + lon,
          d = b + lon;
        tri(a, b, c);
        tri(b, d, c);
      }
    const bill = near
      ? [
          [0.133, 0.2235, 0.0068, 0.0058, 1],
          [0.139, 0.2225, 0.0058, 0.0048, 1],
          [0.151, 0.2195, 0.0036, 0.003, 1],
          [0.161, 0.2165, 0.0012, 0.001, 1],
        ]
      : [
          [0.133, 0.2235, 0.0068, 0.0058, 1],
          [0.161, 0.2165, 0.0012, 0.001, 1],
        ];
    loft(bill, near ? 6 : 4, 1, (i) => (i === 0 && near ? 6 : 5), false, true);
    if (near)
      for (const s of [-1, 1]) {
        // Eyes: a small disc on each side of the head, facing out.
        const ex = 0.121,
          ey = 0.2325,
          ez = s * 0.0178,
          c = vert([ex, ey, ez + s * 0.0012], [0.2, 0.1, s], 1, 1, 7, 0.5, 0.5),
          k = 6,
          first = n;
        for (let j = 0; j < k; j++) {
          const t = (j / k) * 2 * PI;
          vert([ex + Math.cos(t) * 0.0048, ey + Math.sin(t) * 0.0048, ez], [0.2, 0.1, s], 1, 1, 7, 0.5 + Math.cos(t) * 0.5, 0.5 + Math.sin(t) * 0.5);
        }
        for (let j = 0; j < k; j++) {
          const a = first + j,
            b = first + ((j + 1) % k);
          if (s > 0) tri(c, a, b);
          else tri(c, b, a);
        }
      }
  }
  // The tail: a fan, thicker at its root, weighted along its length.
  {
    const st = near ? [0, 0.35, 0.7, 1] : [0, 1],
      top = [],
      bot = [];
    for (const f of st) {
      const x = -0.1 - 0.115 * f,
        y = 0.116 - 0.018 * f,
        w = 0.02 + 0.022 * f,
        t = 0.005 * (1 - f) + 0.0015;
      const row = [];
      const rowB = [];
      for (const k of [-1, -0.5, 0, 0.5, 1]) {
        const z = k * w * (1 - 0.06 * Math.abs(k) * (f > 0.9 ? 1 : 0));
        row.push(vert([x, y + t, z], [0.05, 1, 0], 5, f, 9, f, k * 0.5 + 0.5));
        rowB.push(vert([x, y - t, z], [0.05, -1, 0], 5, f, 13, f, k * 0.5 + 0.5));
      }
      top.push(row);
      bot.push(rowB);
    }
    for (let i = 0; i < st.length - 1; i++)
      for (let j = 0; j < 4; j++) {
        tri(top[i][j], top[i][j + 1], top[i + 1][j]);
        tri(top[i][j + 1], top[i + 1][j + 1], top[i + 1][j]);
        tri(bot[i][j], bot[i + 1][j], bot[i][j + 1]);
        tri(bot[i][j + 1], bot[i + 1][j], bot[i + 1][j + 1]);
      }
  }
  // The wings, spread flat: an arm (part 2) from the shoulder to the wrist
  // and a hand (part 3) of primaries to the tip. Stations along the span:
  // [span from the shoulder, leading edge x, chord].
  const armSt = near
      ? [
          [0, 0.04, 0.1],
          [0.06, 0.043, 0.108],
          [0.12, 0.046, 0.1],
        ]
      : [
          [0, 0.04, 0.1],
          [0.12, 0.046, 0.1],
        ],
    handSt = near
      ? [
          [0.12, 0.046, 0.1],
          [0.17, 0.038, 0.088],
          [0.22, 0.024, 0.074],
          [0.27, 0.004, 0.056],
          [0.31, -0.022, 0.03],
        ]
      : [
          [0.12, 0.046, 0.1],
          [0.22, 0.024, 0.074],
          [0.31, -0.022, 0.03],
        ];
  const chordSt = near ? [0, 0.25, 1] : [0, 1];
  for (const s of [-1, 1])
    for (const [part, st] of [
      [2, armSt],
      [3, handSt],
    ]) {
      const up = [],
        down = [];
      for (const [span, lead, chord] of st) {
        const ru = [],
          rd = [];
        for (const c of chordSt) {
          const x = lead - chord * c,
            z = s * (0.04 + span),
            th = 0.0045 * (1 - c) * (1 - span / 0.4) + 0.0008,
            y = 0.162 + 0.002 * (1 - c);
          const u = span / 0.31;
          ru.push(vert([x, y + th, z], [0, 1, 0], part, chord * c, part === 2 ? 10 : 11, u, c));
          rd.push(vert([x, y - th, z], [0, -1, 0], part, chord * c, 12, u, c));
        }
        up.push(ru);
        down.push(rd);
      }
      for (let i = 0; i < st.length - 1; i++)
        for (let j = 0; j < chordSt.length - 1; j++) {
          const flip = s > 0;
          const q = (g, a, b, c, d, f) => (f ? (tri(g[a[0]][a[1]], g[c[0]][c[1]], g[b[0]][b[1]]), tri(g[b[0]][b[1]], g[c[0]][c[1]], g[d[0]][d[1]])) : (tri(g[a[0]][a[1]], g[b[0]][b[1]], g[c[0]][c[1]]), tri(g[b[0]][b[1]], g[d[0]][d[1]], g[c[0]][c[1]])));
          q(up, [i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1], flip);
          q(down, [i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1], !flip);
        }
      // The leading edge closes the two skins.
      for (let i = 0; i < st.length - 1; i++) {
        const a = up[i][0],
          b = up[i + 1][0],
          c = down[i][0],
          d = down[i + 1][0];
        if (s > 0) {
          tri(a, c, b);
          tri(b, c, d);
        } else {
          tri(a, b, c);
          tri(b, d, c);
        }
      }
    }
  // Legs and feet (near only): a tapered shank from the hip to the foot,
  // three toes forward and one back.
  if (near)
    for (const s of [-1, 1]) {
      const hip = [0.005, 0.09, s * 0.018],
        foot = [0.012, 0.004, s * 0.022],
        k = 4,
        rows = [0, 0.5, 1],
        base = n;
      for (const w of rows) {
        const cx = hip[0] + (foot[0] - hip[0]) * w,
          cy = hip[1] + (foot[1] - hip[1]) * w,
          cz = hip[2] + (foot[2] - hip[2]) * w,
          r = 0.0062 - 0.0026 * w;
        for (let j = 0; j < k; j++) {
          const t = (j / k) * 2 * PI + PI / 4;
          vert([cx + Math.cos(t) * r, cy, cz + Math.sin(t) * r], [Math.cos(t), 0, Math.sin(t)], 4, w, w < 0.2 ? 0 : 8, w, j / k);
        }
      }
      for (let i = 0; i < rows.length - 1; i++)
        for (let j = 0; j < k; j++) {
          const a = base + i * k + j,
            b = base + i * k + ((j + 1) % k),
            c = a + k,
            d = b + k;
          tri(a, b, c);
          tri(b, d, c);
        }
      for (const [ang, len] of [
        [-0.42, 0.032],
        [0, 0.038],
        [0.42, 0.032],
        [PI, 0.02],
      ]) {
        const dx = Math.cos(ang),
          dz = Math.sin(ang) * s,
          px = -dz * 0.0022,
          pz = dx * 0.0022,
          a = vert([foot[0] + px, 0.003, foot[2] + pz], [0, 1, 0], 4, 1, 8, 1, 0),
          b = vert([foot[0] - px, 0.003, foot[2] - pz], [0, 1, 0], 4, 1, 8, 1, 1),
          c = vert([foot[0] + dx * len + px * 0.5, 0.0015, foot[2] + dz * len + pz * 0.5], [0, 1, 0], 4, 1, 8, 1, 0),
          d = vert([foot[0] + dx * len - px * 0.5, 0.0015, foot[2] + dz * len - pz * 0.5], [0, 1, 0], 4, 1, 8, 1, 1);
        tri(a, b, c);
        tri(b, d, c);
        tri(a, c, b);
        tri(b, c, d);
      }
    }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  g.setAttribute('bSkin', new T.Float32BufferAttribute(S, 2));
  g.setAttribute('bRegion', new T.Float32BufferAttribute(R, 1));
  g.setAttribute('bUv', new T.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
// The pose, as GLSL: from the rest position p (normal q) of a vertex to the
// world, for the instance's attributes. Shared by the bodies and nothing
// else; the shadows only need the instance.
const birdPoseGlsl = `${birdGlslConst}
attribute vec4 bPos, bBody, bWing, bHead, bMisc;
attribute vec2 bSkin, bUv;
attribute float bRegion;
uniform vec4 birdShape[24];
uniform float birdTime;
flat varying float vBirdKind;
varying float vBirdRegion;
varying vec2 vBirdUv;
varying vec3 vBirdRest;
varying float vBirdFold;
mat3 birdRotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 birdRotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 birdRotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
mat3 birdAxis(vec3 k, float a) {
  float c = cos(a), s = sin(a), t = 1. - c;
  return mat3(t * k.x * k.x + c, t * k.x * k.y + s * k.z, t * k.x * k.z - s * k.y,
    t * k.x * k.y - s * k.z, t * k.y * k.y + c, t * k.y * k.z + s * k.x,
    t * k.x * k.z + s * k.y, t * k.y * k.z - s * k.x, t * k.z * k.z + c);
}
vec3 birdP, birdN;
void birdPose(vec3 p, vec3 q) {
  int sp = int(floor(bBody.w / 16. + .01));
  vec4 sA = birdShape[sp * 3], sB = birdShape[sp * 3 + 1], sC = birdShape[sp * 3 + 2];
  float part = bSkin.x, w = bSkin.y, side = p.z < 0. ? -1. : 1.;
  vec3 bodyK = vec3(sA.x, sA.z, sA.y);
  vec3 neckTop = B_BODY + (B_NECK - B_BODY) * bodyK + (B_HEAD - B_NECK) * sA.w;
  vec3 hipC = B_BODY + (vec3(B_HIP.xy, 0.) - B_BODY) * bodyK;
  float legK = sC.w;
  vec3 o = p;
  vec3 n = q;
  // Walking: the head thrusts forward and holds still while the body walks
  // up to it, once a step.
  float step = bHead.z, walking = bHead.w;
  float f = fract(step);
  float bob = walking * .03 * (f < .8 ? 1. - f / .4 : -1. + (f - .8) / .1);
  float tuck = bMisc.x;
  float pitchK = 1.;
  if (part < .5) {
    o = B_BODY + (p - B_BODY) * bodyK;
  } else if (part < 1.5) {
    // Neck and head: the head turns and pecks about the top of the neck.
    vec3 h = p;
    if (w > .99) {
      h = B_HEAD + (p - B_HEAD) * sB.x;
      if (bRegion > 4.5 && bRegion < 6.5) h = B_HEAD + (B_BILL - B_HEAD) * sB.x + (p - B_BILL) * vec3(sB.y, sB.w, sB.z);
    }
    vec3 head = h + neckTop - B_HEAD;
    float peck = bHead.x;
    mat3 hr = birdRotY(bHead.y) * birdRotZ(-peck * 1.2);
    vec3 reach = vec3(.045 * peck + bob, -.11 * peck * sA.w, 0.);
    vec3 posed = neckTop + hr * (head - neckTop) + reach;
    vec3 base = B_BODY + (p - B_BODY) * bodyK;
    o = mix(base, posed, w);
    n = normalize(mix(q, hr * q, w));
  } else if (part < 3.5) {
    // Wings: spread and flapping about the shoulder, the hand bending at the
    // wrist behind the arm; or folded along the flank, the arm tucked short
    // and the primaries' tips crossing over the tail.
    float fold = bWing.x, ph = bWing.y, amp = bWing.z * (1. - fold);
    float flap = sin(ph) * amp + bWing.w * (1. - fold);
    float hand = flap + sin(ph - .9) * amp * .55;
    vec3 shR = vec3(B_SHOULDER.xy, side * B_SHOULDER.z);
    vec3 sh = B_BODY + (shR - B_BODY) * bodyK;
    float sweep = -cos(ph) * amp * .25;
    mat3 arm = birdRotY(sweep * side) * birdRotX(-side * flap);
    vec3 r = p - shR;
    float spanK = sC.y, chordK = sC.z;
    vec3 wristRest = vec3(.006, 0., side * B_ARM);
    vec3 spread, sn;
    if (part < 2.5) {
      spread = sh + arm * (r * vec3(chordK, 1., spanK));
      sn = arm * q;
    } else {
      vec3 wr = wristRest * vec3(chordK, 1., spanK);
      vec3 rh = (r - wristRest) * vec3(chordK, 1., spanK);
      mat3 bend = birdRotX(-side * (hand - flap));
      spread = sh + arm * (wr + bend * rh);
      sn = arm * bend * q;
    }
    float u = bUv.x * .31, cn = w * chordK;
    float xf = B_SHOULDER.x - (u < B_ARM ? .3 * u : .036 + (u - B_ARM)) * (.55 + .45 * spanK);
    float dx = xf + .015;
    float zw = max(.059 - (dx > 0. ? 2.6 : 2.9) * dx * dx, .006);
    float yt = max(.186 - 3.4 * xf * xf, .116);
    float k2 = cn / .1;
    vec3 folded = vec3(xf, yt - .006 - cn * .62, side * (max(zw * (1. - .5 * k2 * k2), .006) + (q.y > 0. ? .0045 : .003)));
    folded = B_BODY + (folded - B_BODY) * bodyK;
    // Rounded over the flank: facing up along the top, out and down below.
    vec3 fn = normalize(vec3(0., mix(.75, -.25, clamp(k2, 0., 1.)), side)) * (q.y > 0. ? 1. : -1.);
    float k = fold * fold * (3. - 2. * fold);
    o = mix(spread, folded, k);
    n = normalize(mix(sn, fn, k));
  } else if (part < 4.5) {
    // Legs: from the hip to a foot that stays where it was put down while
    // the body walks over it; tucked back in flight, reaching to land.
    vec3 hip = B_BODY + (vec3(B_HIP.xy, side * B_HIP.z) - B_BODY) * bodyK;
    float legLen = .058 * legK;
    float swing = fract(step + (side > 0. ? 0. : .5));
    float stride = .05 * walking * legK;
    float fx = 0., lift = 0.;
    if (swing < .5) fx = stride * (.5 - swing * 2.);
    else {
      float u = (swing - .5) * 2.;
      fx = stride * (-.5 + u);
      lift = sin(u * 3.1416) * .016 * walking * legK;
    }
    vec3 foot = vec3(hip.x + .007 * legK + fx, hip.y - legLen + lift, side * (abs(hip.z) + .004));
    vec3 tucked = hip + vec3(-.075, -.012, 0.) * legK;
    vec3 reach = hip + vec3(.03, -.055, 0.) * legK;
    foot = tuck > 0. ? mix(foot, tucked, tuck) : mix(foot, reach, -tuck);
    vec3 restHip = vec3(B_HIP.xy, side * B_HIP.z), restFoot = vec3(.012, .004, side * .022);
    float t = clamp(w, 0., 1.);
    o = mix(hip, foot, t) + (p - mix(restHip, restFoot, t)) * mix(1., legK, t);
    pitchK = abs(tuck);
  } else {
    // The tail tilts at its root and fans in flight.
    vec3 root = B_BODY + (B_TAIL - B_BODY) * bodyK;
    vec3 r = (p - B_TAIL) * vec3(sC.x, 1., (.7 + .3 * sC.x) * mix(1., 1.7, (1. - bWing.x) * w));
    mat3 tilt = birdRotZ(bMisc.y * w);
    o = root + tilt * r;
    n = tilt * q;
  }
  // The body pitches about the hips (planted feet stay put), then banks.
  mat3 pitch = birdRotZ(bBody.x * pitchK);
  o = hipC + pitch * (o - hipC);
  n = pitch * n;
  mat3 bank = birdRotX(bBody.y);
  o = B_BODY + bank * (o - B_BODY);
  n = bank * n;
  // Standing height: the feet on the ground whatever the legs' length.
  o.y += .058 * legK + .004 - hipC.y + bMisc.z;
  mat3 yaw = birdRotY(-bPos.w);
  birdP = bPos.xyz + yaw * (o * bBody.z);
  birdN = yaw * n;
}`;
// GLSL: the plumage of each species and region (birdPaint), the colour
// before lighting and a roughness. kind = species * 16 + variant.
const birdPaintGlsl = `
flat varying float vBirdKind;
varying float vBirdRegion;
varying vec2 vBirdUv;
varying vec3 vBirdRest;
varying float vBirdFold;
float birdHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
// How much of the sky the plumage mirrors: feathers have a soft sheen, far
// from the polish of glass or paint, which would turn a black bird grey.
float birdSheen = .3;
vec3 birdPaint(out float rough, out float iris) {
  int sp = int(floor(vBirdKind / 16. + .01));
  float vr = vBirdKind - float(sp) * 16.;
  int rg = int(vBirdRegion + .5);
  // A folded wing shows the back's colours, its underside hidden.
  if (vBirdFold > .5 && (rg == 12 || (rg == 10 && sp >= 3 && sp != 6))) rg = 1;
  vec2 uv = vBirdUv;
  vec3 p = vBirdRest;
  float speck = birdHash(floor(p * 260.));
  rough = .8;
  iris = 0.;
  vec3 c = vec3(.5);
  if (rg == 7) { rough = .2; return sp == 0 ? vec3(.75, .32, .06) : sp == 4 ? vec3(.85, .7, .08) : vec3(.02); }
  if (sp == 0) {
    // Feral pigeons: blue-bar, chequer, dark, red and pied.
    vec3 grey = vec3(.42, .44, .5), dark = vec3(.2, .21, .25);
    float morph = vr < 6. ? 0. : vr < 9. ? 1. : vr < 12. ? 2. : vr < 14. ? 3. : 4.;
    vec3 body = morph == 2. ? vec3(.12, .12, .14) : morph == 3. ? vec3(.46, .3, .24) : grey;
    vec3 head = morph == 3. ? vec3(.38, .25, .2) : morph == 2. ? vec3(.09, .09, .1) : vec3(.26, .28, .33);
    c = body;
    if (rg == 0) c = body * 1.02;
    else if (rg == 1 || rg == 10) {
      c = body * 1.08;
      // Two dark bars across the secondaries; chequers on the coverts.
      if (rg == 10 && morph < 2.) c *= 1. - .75 * (smoothstep(.5, .56, uv.y) * (1. - smoothstep(.64, .7, uv.y)) + smoothstep(.78, .84, uv.y) * (1. - smoothstep(.92, .97, uv.y))) * step(.08, uv.x);
      if (morph == 1. && (rg == 10 || rg == 1)) c *= .55 + .45 * step(.5, birdHash(floor(p * 90.)));
    } else if (rg == 11) c = morph == 3. ? vec3(.5, .38, .3) : dark * (morph == 2. ? .6 : 1.);
    else if (rg == 12) c = body * 1.25;
    else if (rg == 14) c = morph == 0. ? body * 1.35 : body;
    else if (rg == 9 || rg == 13) c = mix(body * .95, vec3(.06), smoothstep(.72, .8, uv.x));
    else if (rg == 2) { c = head * 1.05; iris = morph == 3. ? .5 : 1.; }
    else if (rg == 3) c = morph == 3. ? body : vec3(.4, .36, .4);
    else if (rg == 4) c = head;
    else if (rg == 5) c = vec3(.1, .09, .09);
    else if (rg == 6) c = vec3(.86, .84, .8);
    else if (rg == 8) c = vec3(.62, .2, .22);
    if (morph == 4. && rg != 5 && rg != 8 && birdHash(floor(p * 40.) + vr) < .45) c = vec3(.88, .87, .84);
    c *= .92 + .16 * speck;
  } else if (sp == 1) {
    // Jungle crow: black all over, glossy.
    c = vec3(.022, .022, .027) * (.9 + .2 * speck);
    rough = rg == 5 ? .5 : .42;
    birdSheen = .42;
    if (rg == 11 || rg == 12) c *= .8;
  } else if (sp == 2) {
    // Tree sparrow: chestnut cap, white cheek with a black spot, streaked back.
    vec3 brown = vec3(.42, .3, .18);
    c = brown;
    if (rg == 0 || rg == 3 || rg == 13) c = vec3(.62, .58, .52);
    else if (rg == 1 || rg == 10) c = mix(brown, vec3(.12, .08, .05), step(.62, birdHash(floor(p * 160.)))) * (rg == 10 ? (1. + .9 * smoothstep(.3, .36, uv.y) * (1. - smoothstep(.42, .48, uv.y))) : 1.);
    else if (rg == 11 || rg == 9) c = vec3(.25, .18, .11);
    else if (rg == 4 || rg == 2) {
      c = p.y > .236 ? vec3(.42, .2, .1) : vec3(.86, .84, .8);
      if (abs(p.z) > .012 && p.x > .105 && p.x < .12 && p.y < .232 && p.y > .218) c = vec3(.06);
      if (p.y < .218 && p.x > .11) c = vec3(.06);
    } else if (rg == 5 || rg == 6) c = vec3(.08);
    else if (rg == 8) c = vec3(.5, .38, .3);
    c *= .9 + .2 * speck;
  } else if (sp >= 3 && sp <= 5) {
    // Ducks. Even variants are drakes, odd ones ducks.
    bool drake = mod(vr, 2.) < .5;
    vec3 hen = mix(vec3(.42, .31, .2), vec3(.16, .11, .07), step(.55, birdHash(floor(p * 120.))));
    c = drake ? vec3(.5) : hen;
    if (!drake) {
      if (rg == 5 || rg == 6) c = sp == 5 ? vec3(.55, .35, .15) : vec3(.18, .19, .2);
      else if (rg == 11 || rg == 12) c = vec3(.3, .25, .2);
      else if (rg == 10) c = mix(hen, sp == 4 ? vec3(.9) : vec3(.05, .25, .15), smoothstep(.72, .78, uv.y) * step(.15, uv.x) * (1. - step(.4, uv.x)));
      if (sp == 4) c *= .55;
    } else if (sp == 3) {
      // Pintail: chocolate head, white stripe up the neck, grey flanks.
      vec3 vermic = vec3(.54, .55, .56) * (.85 + .3 * step(.5, fract(p.y * 900.)));
      c = vermic;
      if (rg == 4) c = vec3(.27, .17, .1);
      else if (rg == 2) c = p.x - p.y * .25 > .045 ? vec3(.9, .89, .86) : vec3(.2, .14, .09);
      else if (rg == 3) c = vec3(.9, .89, .86);
      else if (rg == 14 || rg == 9) c = vec3(.05);
      else if (rg == 13) c = vec3(.05);
      else if (rg == 11) c = vec3(.35, .34, .33);
      else if (rg == 10) c = mix(vec3(.5, .5, .5), vec3(.08, .3, .2), smoothstep(.72, .78, uv.y) * step(.15, uv.x) * (1. - step(.4, uv.x)));
      else if (rg == 5 || rg == 6) c = abs(p.z) < .002 || p.x > .152 ? vec3(.06) : vec3(.42, .5, .58);
      if (rg == 0 && p.x < -.08) c = vec3(.86, .8, .62);
    } else if (sp == 4) {
      // Tufted duck: black, with white flanks and a golden eye.
      c = vec3(.035, .035, .045);
      if (rg == 0) c = vec3(.9, .9, .9);
      else if (rg == 10) c = mix(c, vec3(.92), smoothstep(.72, .78, uv.y) * step(.12, uv.x));
      else if (rg == 5 || rg == 6) c = p.x > .152 ? vec3(.04) : vec3(.55, .6, .68);
      rough = .5;
      if (rg == 4 || rg == 2) iris = .35;
    } else {
      // Shoveler: dark green head, white breast, chestnut flanks.
      c = vec3(.08, .1, .1);
      if (rg == 4 || rg == 2) { c = vec3(.03, .1, .05); iris = .7; }
      else if (rg == 3) c = vec3(.9, .9, .88);
      else if (rg == 0) c = vec3(.52, .22, .1);
      else if (rg == 10) c = mix(vec3(.55, .62, .7), vec3(.06, .3, .16), smoothstep(.72, .78, uv.y) * step(.12, uv.x));
      else if (rg == 5 || rg == 6) c = vec3(.04);
      else if (rg == 13 || rg == 14 || rg == 9) c = vec3(.05);
    }
    if (rg == 8) c = vec3(.75, .45, .2);
    c *= .92 + .16 * speck;
  } else if (sp == 6) {
    // Black-headed gull in winter: white, a pale grey back, black tips,
    // a dark smudge behind the eye, red bill and legs.
    c = vec3(.93, .93, .92);
    if (rg == 1 || rg == 10) c = vec3(.68, .71, .76);
    else if (rg == 11) c = mix(vec3(.88, .89, .9), vec3(.05), smoothstep(.8, .86, uv.x) * smoothstep(.25, .45, uv.y));
    else if (rg == 12) c = mix(vec3(.82), vec3(.2), smoothstep(.78, .9, uv.x));
    else if (rg == 4 && p.x < .118 && p.x > .1 && p.y > .222 && abs(p.z) > .01) c = vec3(.18, .18, .2);
    else if (rg == 5 || rg == 6) c = p.x > .153 ? vec3(.08) : vec3(.7, .1, .1);
    else if (rg == 8) c = vec3(.72, .14, .12);
    rough = .7;
  } else {
    // Great cormorant: blackish brown, bronze scaled back, white throat.
    c = vec3(.05, .045, .04);
    if (rg == 1 || rg == 10) {
      vec2 sc = fract(vec2(p.x * 70., abs(p.z) * 70.));
      c = mix(vec3(.24, .2, .12), vec3(.03), smoothstep(.65, .9, max(sc.x, sc.y)));
    } else if (rg == 4 && p.y < .228 && p.x > .11) c = vec3(.8, .78, .72);
    else if (rg == 5) c = vec3(.25, .24, .2);
    else if (rg == 6) c = vec3(.8, .62, .2);
    rough = .5;
    if (rg == 4 || rg == 2) iris = .25;
  }
  return c;
}`;
// The material: three's standard lighting and the aerial haze, painted and
// posed per instance. far: the far version (no legs, eyes or iridescence).
// Both versions draw with one program: the near one's iridescence is behind a
// uniform (birdNear), which the far one sets to 0.
function birdMaterial(shapes, far) {
  const m = new T.MeshStandardMaterial({ roughness: 0.8, metalness: 0 }),
    near = { value: far ? 0 : 1 };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.birdShape = shapes;
    shader.uniforms.birdTime = lifeTime;
    shader.uniforms.birdNear = near;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', birdPoseGlsl + '\nvoid main() {')
      .replace(
        '#include <beginnormal_vertex>',
        `birdPose(position, normal);
  vec3 objectNormal = birdN;
  vBirdKind = bBody.w;
  vBirdRegion = bRegion;
  vBirdUv = bUv;
  vBirdRest = position;
  vBirdFold = bWing.x;`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = birdP;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float birdNear;\n' + birdPaintGlsl + '\nvoid main() {')
      .replace(
        '#include <color_fragment>',
        `float birdRough, birdIris;
  diffuseColor.rgb = birdPaint(birdRough, birdIris);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = birdRough;`,
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
  // Feathers scatter what a smooth coat would mirror at a glance.
  float birdFacing = abs(dot(normal, normalize(vViewPosition)));
  reflectedLight.indirectSpecular *= birdSheen * birdFacing;
  reflectedLight.directSpecular *= birdSheen * birdFacing;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `// Iridescent necks: green face-on, purple at a glance.
  if (birdNear > .5 && birdIris > 0.) {
    float facing = abs(dot(normal, normalize(vViewPosition)));
    diffuseColor.rgb += birdIris * mix(vec3(.16, .02, .2), vec3(.02, .2, .08), smoothstep(.2, .8, facing)) * .55;
  }`,
      );
  };
  m.customProgramCacheKey = () => 'bird';
  return m;
}
// Sun shadows of birds: a soft oval on the ground below and away from the
// sun, as long as the sun is low, fading as the bird climbs; a contact
// shade under birds that stand. Off at night.
function birdShadowMaterial() {
  const sun = { value: new T.Vector3(0, 1, 0) },
    strength = { value: 1 };
  const m = new T.ShaderMaterial({
    uniforms: { birdSun: sun, birdShade: strength },
    vertexShader: `attribute vec4 sPos;
attribute vec4 sSize;
uniform vec3 birdSun;
uniform float birdShade;
varying vec3 vS;
void main() {
  // sPos: bird x, ground y, z, height of the body over the ground;
  // sSize: length, width, heading, darkness.
  vec3 sunDir = normalize(birdSun);
  vec2 away = -sunDir.xz / max(sunDir.y, .12);
  vec2 c = sPos.xz + away * sPos.w;
  float L = sSize.x * (1. + .6 * length(away) * .4), W = sSize.y;
  float ch = cos(sSize.z), sh = sin(sSize.z);
  vec2 fwd = vec2(ch, sh), side = vec2(-sh, ch);
  vec2 g = c + fwd * position.x * L * .5 + side * position.z * W * .5;
  float up = sPos.w;
  float fade = sSize.w * birdShade * (1. - smoothstep(1.5, 7., up)) * smoothstep(.05, .14, sunDir.y);
  vS = vec3(position.x, position.z, up == 0. ? sSize.w : fade);
  gl_Position = projectionMatrix * viewMatrix * vec4(g.x, sPos.y + .01, g.y, 1.);
}`,
    fragmentShader: `varying vec3 vS;
void main() {
  float r = length(vS.xy);
  float a = vS.z * (1. - smoothstep(.35, 1., r));
  gl_FragColor = vec4(vec3(1. - a * .55), 1.);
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
  m.userData = { sun, strength };
  return m;
}
// One instanced draw: geometry, material, a buffer of cap instances.
function birdMesh(geo, material, cap, stride, fields) {
  const g = new T.InstancedBufferGeometry();
  for (const [k, v] of Object.entries(geo.attributes)) g.setAttribute(k, v);
  g.setIndex(geo.index);
  const buffer = new T.InstancedInterleavedBuffer(new Float32Array(cap * stride), stride, 1);
  buffer.setUsage(T.DynamicDrawUsage);
  for (const [name, offset] of fields) g.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, offset));
  g.instanceCount = 0;
  const mesh = new T.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = !material.isShaderMaterial;
  mesh.userData = { buffer, stride, cap, count: 0 };
  scene.add(mesh);
  return mesh;
}
const birdFields = [
  ['bPos', 0],
  ['bBody', 4],
  ['bWing', 8],
  ['bHead', 12],
  ['bMisc', 16],
];
// The near and far bodies and the shadows, made on first use.
function birdMeshes() {
  if (birdMeshes.made) return birdMeshes.made;
  const shapes = { value: birdShapes.flatMap((s) => [new T.Vector4(...s.slice(0, 4)), new T.Vector4(...s.slice(4, 8)), new T.Vector4(...s.slice(8, 12))]) };
  const quad = new T.BufferGeometry();
  quad.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  quad.setIndex([0, 2, 1, 0, 3, 2]);
  const made = {
    near: birdMesh(birdGeometry(true), birdMaterial(shapes, false), 160, BIRD_STRIDE, birdFields),
    far: birdMesh(birdGeometry(false), birdMaterial(shapes, true), 900, BIRD_STRIDE, birdFields),
    shadow: birdMesh(quad, birdShadowMaterial(), 260, 8, [
      ['sPos', 0],
      ['sSize', 4],
    ]),
  };
  made.shadow.renderOrder = 2;
  birdMeshes.made = made;
  return made;
}
