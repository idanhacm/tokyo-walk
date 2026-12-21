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
// and scaled per person. December clothes: a wool coat, a down jacket or a
// tailored jacket over the top, worn with bulk (the shader swells the
// clothed body along its normals), long coats, scarves, knit hats with or
// without a bobble, hoods and turned-up collars, gloves and boots; and the
// things people take about: a walking stick, a folded umbrella, a wheeled
// suitcase or shopping trolley pulled behind, a shopping walker pushed in
// front and a camera on the chest. A hand reaches its handle, or a child's
// hand a parent's, by a two-bone arm (pArm).
const PEOPLE_BONES = {
  pelvis: 0, chest: 1, head: 2, upperL: 3, foreL: 4, upperR: 5, foreR: 6,
  thighL: 7, shinL: 8, footL: 9, thighR: 10, shinR: 11, footR: 12, root: 13,
};
// Colour zones. Zones from 7 up are parts a person may lack; bit z of the
// person's flags shows zone z below 20, bit z - 8 of the wear flags (pWear.w)
// from 20 up.
const PEOPLE_ZONES = {
  skin: 0, torso: 1, arm: 2, hand: 3, leg: 4, shoe: 5, hair: 6, bob: 7, long: 8, bun: 9,
  skirt: 10, sleeve: 11, obi: 12, shoulderBag: 13, backpack: 14, handBag: 15, phone: 16,
  umbrella: 17, cap: 18, tail: 19,
  scarf: 20, scarfEnds: 21, beanie: 22, bobble: 23, stick: 24, folded: 25, suitcase: 26,
  walker: 27, camera: 28, hood: 29, collar: 30, bag: 31, cup: 32, goods: 33,
};
// Bits of a person's second flags (pExtra.x): the fabric of the top (0 a
// cotton T-shirt, 1 knit, 2 a synthetic jacket, 3 a shirt) and of the
// trousers (0 cotton twill, 1 denim, 2 suit wool, 3 sportswear), where the
// hair parts, a double eyelid, a shadow of stubble, leather shoes, bare legs,
// a down jacket's puffs, the umbrella's colour (3 bits), a pleated skirt,
// what the right hand carries (2 bits: 1 a paper shopping bag, 2 a cup),
// the age of the face (2 bits: 0 young, 1 middle-aged, 2 old), make-up,
// permed hair, a balding crown and a heavy build.
const PEOPLE_F2 = { top: 0, bottom: 2, partRight: 4, partMiddle: 5, lid: 6, stubble: 7, leather: 8, bare: 9, puffer: 10, umbrella: 11, pleats: 14, item: 15, age: 17, makeup: 19, curl: 20, bald: 21, heavy: 22 };
// Umbrellas at night (1 + their index in PEOPLE_F2's three umbrella bits;
// 0 takes the accent colour): clear vinyl from a convenience store most
// often, black, navy, grey, burgundy, beige, green. [hex, weight]
const PEOPLE_UMBRELLAS = [['#e8eef2', 9], ['#151517', 6], ['#1f2a44', 2.5], ['#3a3c40', 2], ['#5a1f2a', 1], ['#b9a98a', 1], ['#22392f', 1]];
// Bits of the wear flags (pWear.w), below the parts' own bits: the outer
// layer (0 none, 1 a wool coat, 2 a down jacket, 3 a tailored jacket), its
// front (0 closed, 1 lapels open in a V over a shirt, 2 unbuttoned over the
// inner layer, 3 zipped), a tie and its colour (2 bits), gloves, boots, a
// tartan check (scarf, trolley), hands kept in the pockets, fur on the hood.
const PEOPLE_F3 = { outer: 0, front: 2, tie: 4, tieColour: 5, gloves: 7, boots: 8, check: 9, pockets: 10, fur: 11 };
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
const peopleHairline = (s) => (s > 0 ? 1.603 + 0.045 * s ** 1.3 : 1.603 - 0.078 * (-s) ** 0.75);
function peopleHeadAt(y, a, out) {
  const [w, f, b, cz] = peopleSkull(clamp(y, peopleHead[0][0], peopleHead[peopleHead.length - 1][0])),
    c = Math.cos(a),
    s = Math.sin(a);
  return [(w + out) * c, y, cz + ((s > 0 ? f : b) + out) * s];
}
// The face's relief in front of the skull at (x, y), in metres: brow ridge,
// eye sockets with the eyeball and lids in them, the nose's bridge from a
// shallow root to a rounded tip with its wings, cheekbones and the fold from
// the nose to the mouth, lips with a cupid's bow that recede to their
// corners, the hollow under the lower lip, the chin. Returns the relief and
// how much of it a person's proportions scale (prominence) and soften
// (brow). Generic proportions: no one's likeness.
function peopleFace(x, y) {
  const g = (v, c, w) => Math.exp(-(((v - c) / w) ** 2)),
    sm = peopleSmooth,
    ax = Math.abs(x);
  // Every form here is broader than the mesh's spacing (3.5 to 4 mm): a
  // narrower one samples into blotches; the fragment shader paints the fine
  // lines (lids, the lips' edges, creases).
  const brow = 0.0042 * g(y, 1.6125, 0.0068) * g(ax, 0.025, 0.026) + 0.0016 * g(y, 1.606, 0.007) * g(x, 0, 0.011),
    socket =
      -0.0094 * g(y, 1.595, 0.0092) * g(ax, 0.031, 0.015) -
      0.0026 * g(y, 1.5995, 0.0055) * g(ax, 0.02, 0.009) +
      0.0044 * g(y, 1.5905, 0.0048) * g(ax, 0.0315, 0.0095),
    t = clamp((1.6005 - y) / 0.0525, 0, 1),
    xf = 0.021 + 0.29 * (1.545 - y),
    nose =
      (0.0024 + 0.0172 * t ** 1.45) * sm(1.5355, 1.549, y) * sm(1.613, 1.599, y) * g(x, 0, 0.0062 + 0.0048 * t * t) +
      0.0026 * g(y, 1.5505, 0.0055) * g(x, 0, 0.009) +
      0.0062 * g(y, 1.5425, 0.0048) * g(ax, 0.0138, 0.0058),
    cheek =
      0.0054 * g(y, 1.5725, 0.013) * g(ax, 0.046, 0.019) +
      0.0022 * g(y, 1.547, 0.014) * g(ax, 0.042, 0.014) +
      (0.0006 * g(ax, xf + 0.007, 0.005) - 0.0006 * g(ax, xf, 0.0045)) * sm(1.51, 1.52, y) * sm(1.554, 1.542, y) -
      0.0015 * g(y, 1.612, 0.014) * g(ax, 0.066, 0.008),
    bow = 1.5245 + 0.0008 * g(ax, 0.0055, 0.0035),
    lips =
      0.0048 * g(y, bow, 0.0042) * g(x, 0, 0.0195) -
      0.0014 * g(y, 1.5185, 0.0022) * g(x, 0, 0.024) +
      0.005 * g(y, 1.5115, 0.0046) * g(x, 0, 0.0175) -
      0.0022 * g(y, 1.519, 0.004) * g(ax, 0.0245, 0.0045),
    chin = -0.0026 * g(y, 1.4995, 0.0042) * g(x, 0, 0.022) + 0.0069 * g(y, 1.484, 0.009) * g(x, 0, 0.0175);
  return [brow + socket + nose + cheek + lips + chin, nose + chin * 0.8 + brow * 0.5 + cheek * 0.3, brow * 0.7];
}
// The figure at one level of detail (PEOPLE_LEVELS): 0 close, 1 near, 2 mid,
// 3 far. The near figure is the close one made lighter (lite): the same
// rings, but the head, hair, skirt, scarf and things carried in fewer
// columns and the fingers together, as a few metres off they are too small
// to see; lod is the build below (0 close and near, 1 mid, 2 far).
function peopleBody(level) {
  const lod = Math.max(0, level - 1),
    lite = level === 1,
    P = [],
    K = [],
    AU = [],
    I = [],
    B = PEOPLE_BONES,
    Z = PEOPLE_ZONES,
    n3 = (a, b, c, l = a) => (lite ? l : [a, b, c][lod]);
  // A vertex: position, [bone, parent share, zone, occlusion], strand
  // coordinates (hair) and the face's three morph weights, packed in one
  // attribute (pAux): hair has no face and the face no strands, so the
  // face's third weight takes the first strand slot on the skin.
  const vert = (x, y, z, bone, w, zone, ao, hu = 0, hv = 0, fa = 0, fb = 0, fc = 0) => {
    P.push(x, y, z);
    K.push(bone, w, zone, ao);
    AU.push(zone === Z.skin ? fc : hu, zone === Z.skin ? 0 : hv, fa, fb);
    return P.length / 3 - 1;
  };
  let headSpan = null;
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
      k = [[-1, 0.7], [-0.9, 1], [0.9, 1], [1, 0.7]];
    loft(
      k.map(([t, s]) => [cy + t * hy, hx * s, hz * s, hz * s, cx, cz]),
      n3(12, 6, 4, 10),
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
    n3(20, 10, 6, 16),
    (y, x, z) => {
      // The front of the neck is shaded most under the jaw.
      const crotch = y < 0.83 ? 0.6 + 0.4 * smooth(0.77, 0.86, y) : 1,
        chin = y > 1.435 ? 1 - 0.2 * smooth(1.43, 1.5, y) * smooth(-0.01, 0.03, z) : 1;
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
      n3(10, 6, 4, 8),
      (y, x) => {
        const inner = s * (x - ax) < 0 && y > 1.2 ? 0.8 + 0.2 * smooth(1.28, 1.36, y) : 1;
        if (y > 1.365) return [upper, 0.85 * smooth(1.345, 1.41, y), Z.arm, inner];
        if (y > 1.1) return [upper, 0, Z.arm, inner];
        if (y > 1.03) return [fore, 0.7 * smooth(1.03, 1.1, y), Z.arm, 0.92];
        return [fore, 0, Z.arm, 1];
      },
    );
    if (lod === 0 && !lite) {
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
          [0.668, 0.014, 0.03, 0.028, ax - s * 0.004, 0.004, 0],
          [0.705, 0.016, 0.036, 0.032, ax - s * 0.004, 0.004, 1],
          [0.75, 0.019, 0.039, 0.035, ax - s * 0.004, 0.004, 0],
          [0.8, 0.02, 0.037, 0.033, ax - s * 0.004, 0.002, 2],
          [0.838, 0.02, 0.028, 0.026, ax, -0.006, 1],
        ],
        n3(6, 4, 4, 6),
        () => [fore, 0, Z.hand, 1],
        { bottom: true },
      );
      if (lite)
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
      n3(12, 7, 5, 10),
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
      n3(10, 6, 4, 8),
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
      n3(8, 5, 4, 6),
      (y) => (y > 1.12 ? [upper, 0, Z.sleeve, 1] : [fore, y > 1.0 ? 0.5 : 0, Z.sleeve, y < 0.9 ? 0.8 : 1]),
      { bottom: true },
    );
  }
  if (lod < 2) {
    // The sculpted head: rings up the skull, denser across the face, with
    // the face's relief pressed in front; each vertex keeps how far it moves
    // with a person's prominence, jaw width and softness.
    // A column runs down the middle of the face and the back of the head,
    // so the profile keeps the nose's ridge, the lips and the chin.
    const n = lod ? 12 : lite ? 26 : 52,
      ys = lod
        ? [1.452, 1.475, 1.5, 1.52, 1.54, 1.56, 1.58, 1.6, 1.625, 1.655, 1.685, 1.701]
        : lite
        ? [1.452, 1.466, 1.477, 1.487, 1.497, 1.506, 1.514, 1.522, 1.53, 1.538, 1.546, 1.555, 1.565, 1.575, 1.585, 1.593, 1.601, 1.609, 1.618, 1.632, 1.654, 1.68, 1.701]
        : [1.452, 1.459, 1.466, 1.472, 1.477, 1.482, 1.487, 1.492, 1.497, 1.502, 1.506, 1.51, 1.514, 1.518, 1.522, 1.526, 1.53, 1.534, 1.538, 1.542, 1.546, 1.55, 1.555, 1.56, 1.565, 1.57, 1.575, 1.58, 1.585, 1.589, 1.593, 1.597, 1.601, 1.605, 1.609, 1.613, 1.618, 1.624, 1.631, 1.638, 1.645, 1.652, 1.659, 1.666, 1.673, 1.68, 1.686, 1.692, 1.697, 1.701, 1.704],
      e = 2 / 2.05,
      k0 = lod ? 0.55 : lite ? 0.3 : 0.42,
      first = P.length / 3;
    for (const y of ys) {
      const [hw, rf, rb, cz] = peopleSkull(y);
      for (let j = 0; j < n; j++) {
        const t = (j / n) * 2 - 1,
          a = PI / 2 + PI * (k0 * t + (1 - k0) * t ** 3),
          c = Math.cos(a),
          s = Math.sin(a),
          // The lower face narrows to the chin in front of the jaw's angle.
          taper = 1 - 0.22 * Math.exp(-(((y - 1.488) / 0.034) ** 2)) * Math.max(s, 0) ** 1.4,
          // The jaw: below the ears the head's sides come in behind the
          // jaw's angle toward the neck, so the jaw's back edge and lower
          // border stand clear of the throat.
          jw = smooth(1.522, 1.49, y) * smooth(0.25, -0.2, s);
        const x = Math.abs(c) < 1e-9 ? 0 : Math.sign(c) * Math.abs(c) ** e * hw * taper * (1 - 0.15 * jw);
        let z = cz + Math.sign(s) * Math.abs(s) ** e * (s > 0 ? rf : rb) * (s < 0 ? 1 - 0.28 * jw : 1);
        const front = smooth(0.05, 0.5, s),
          [dz, mA, mC] = peopleFace(x, y),
          jaw = Math.sign(x) * 0.0045 * Math.exp(-(((y - 1.5) / 0.024) ** 2)) * Math.abs(c) ** 0.7;
        z += front * dz;
        // Occlusion under the jaw only. The face's hollows are shaded per
        // pixel (peopleFragmentColor): taken from the relief's curvature at
        // each vertex, they came out as rings round every cheekbone, wing and
        // lip, sampled on this grid into patches that read as dirt.
        const ao = 1 - 0.25 * smooth(1.478, 1.46, y) * smooth(-0.02, 0.03, z);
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
    headSpan = [first, pole];
    for (let j = 0; j < n; j++) I.push(pole, last + ((j + 1) % n), last + j);
    // Ears: flattened shells, tilted back, their back edges standing off
    // the head, darker in the bowl and on the side toward the head.
    for (const s of [1, -1]) {
      const rows = lod ? 3 : lite ? 4 : 6,
        m = lod ? 5 : lite ? 6 : 8,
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
  // The close figure adds a third, sparse layer further out: the stray
  // hairs that stand off a head of hair and break its outline, bright
  // against the light (the strand sheet's blue).
  for (const layer of lod ? [0] : lite ? [0, 1] : [0, 1, 2]) {
    const n = n3(24, 12, 6),
      us = lite ? [1, 0.955, 0.82, 0.61, 0.37, 0.14, 0.05] : [[1, 0.955, 0.9, 0.82, 0.72, 0.61, 0.49, 0.37, 0.25, 0.14, 0.05], [1, 0.85, 0.6, 0.3], [1, 0.5]][lod],
      reps = n3(7, 4, 2),
      first = band(us.length, n, (i, f) => {
        const a = f * 2 * PI,
          u = us[i],
          y = 1.704 - u * (1.704 - hairline(a)),
          out = 0.0016 + 0.0174 * (1 - u) ** 0.8 + layer * (0.0035 + 0.004 * (1 - u)),
          // Over the crown the hair stands up off the skull rather than
          // out, so the top is a dome and not a peak.
          up = smooth(1.655, 1.704, y),
          [x, , z] = peopleHeadAt(y, a, out * (1 - 0.55 * up)),
          fringe = smooth(0.5, 1, u) * smooth(0.3, 0.85, Math.sin(a));
        return [x, y + out * 0.8 * up, z, B.head, 0, Z.hair, u > 0.9 ? 0.85 : 1, f * reps, u, layer, fringe, 0];
      }),
      last = first + (us.length - 1) * (n + 1),
      pole = vert(0, 1.716 + layer * 0.007, -0.004, B.head, 0, Z.hair, 1, reps / 2, 0, layer, 0, 0);
    for (let j = 0; j < n; j++) I.push(pole, last + j + 1, last + j);
  }
  // Bob: hair hanging to the jaw at the sides and back, open at the face,
  // with an inner face.
  {
    const n = n3(17, 8, 5),
      ys = lite ? [1.475, 1.488, 1.53, 1.6, 1.635] : [[1.475, 1.488, 1.505, 1.53, 1.565, 1.6, 1.635], [1.475, 1.55, 1.635], [1.475, 1.635]][lod],
      arc = [PI / 2 + 0.95, PI / 2 + 2 * PI - 0.95],
      reps = n3(6, 3, 1);
    for (const inner of lod === 2 ? [0] : [0, 1])
      loft(
        ys.map((y) => {
          const [xs] = peopleHeadAt(Math.max(y, 1.585), 0, 0),
            [, , zf] = peopleHeadAt(Math.max(y, 1.585), PI / 2, 0),
            [, , zb] = peopleHeadAt(Math.max(y, 1.585), -PI / 2, 0),
            f = 0.012 + 0.01 * clamp((1.6 - y) / 0.125, 0, 1) - 0.008 * smooth(1.494, 1.475, y) - inner * 0.0035;
          return [y, xs + f, zf + f, -zb + f, 0, 0];
        }),
        n,
        (y, x, z, a) => [B.head, 0, Z.bob, (y < 1.5 ? 0.8 : 1) * (inner ? 0.7 : 1), ((a - arc[0]) / (arc[1] - arc[0])) * reps, (1.635 - y) / 0.16],
        { arc, flip: !!inner },
      );
  }
  // Long hair down the back, with an inner face. Near by it starts up
  // under the cap, closer to the skull as it rises, so the cap runs on into
  // it with no ledge between them (the cap does not end in locks at the
  // back over long hair: the vertex shader).
  {
    const n = n3(11, 6, 4),
      ys = lite ? [1.22, 1.33, 1.45, 1.55, 1.58, 1.63] : [[1.22, 1.27, 1.33, 1.39, 1.45, 1.51, 1.55, 1.58, 1.61, 1.64], [1.22, 1.38, 1.53, 1.58, 1.63], [1.22, 1.45, 1.58]][lod],
      arc = [(3 * PI) / 2 - 1.2, (3 * PI) / 2 + 1.2],
      reps = n3(4, 2, 1);
    for (const inner of lod === 2 ? [0] : [0, 1])
      loft(
        ys.map((y) => {
          const t = clamp((y - 1.58) / 0.06, 0, 1),
            back = (y > 1.47 ? -peopleHeadAt(Math.max(y, 1.52), -PI / 2, 0)[2] + 0.02 - 0.012 * t : 0.118 + 0.02 * (1.47 - y) - 0.06 * clamp((1.3 - y) / 0.1, 0, 1)) - inner * 0.006,
            side = y > 1.58 ? peopleHeadAt(y, 0, 0.016 - 0.01 * t)[0] : 0.09 + 0.04 * clamp((1.5 - y) / 0.2, 0, 1) - 0.035 * clamp((1.3 - y) / 0.08, 0, 1);
          return [y, side - inner * 0.005, 0.06, back, 0, 0];
        }),
        n,
        (y, x, z, a) => [B.head, y >= 1.5 ? 0 : y > 1.4 ? 0.7 * (1.5 - y) * 10 : 0.95, Z.long, (y < 1.3 ? 0.85 : 1) * (inner ? 0.7 : 1), ((a - arc[0]) / (arc[1] - arc[0])) * reps, (1.64 - y) / 0.42],
        { arc, flip: !!inner },
      );
  }
  if (lod < 2) {
    // Bun at the back of the crown, and a ponytail with its tie.
    const nb = n3(10, 6, 0, 8),
      rows = lod || lite ? 4 : 6;
    band(rows + 1, nb, (i, f) => {
      const t = i / rows,
        y = 1.665 - 0.042 + 0.084 * t,
        r = Math.sqrt(Math.max(0.042 ** 2 - (y - 1.665) ** 2, 0)) + 0.004,
        a = f * 2 * PI;
      return [Math.cos(a) * r, y, -0.112 + Math.sin(a) * r, B.head, 0, Z.bun, 1, f * 2, 0.15 + 0.5 * t];
    });
    const nt = n3(8, 4, 0, 6),
      tail = [
        [1.4, 0.008, -0.142],
        [1.44, 0.02, -0.142],
        [1.5, 0.028, -0.138],
        [1.56, 0.032, -0.128],
        [1.6, 0.028, -0.118],
        [1.625, 0.022, -0.11],
      ].filter((r, i) => (lod === 0 && !lite) || i % 2 === 0 || i === 5);
    band(tail.length, nt, (i, f) => {
      const [y, r, cz] = tail[i],
        a = f * 2 * PI;
      return [Math.cos(a) * r, y, cz + Math.sin(a) * r, B.head, y > 1.55 ? 0 : 0.6, Z.tail, 1, f * 2, (1.625 - y) / 0.225];
    });
    if (lod === 0 && !lite) loft([[1.598, 0.03, 0.03, 0.03, 0, -0.12], [1.612, 0.027, 0.027, 0.027, 0, -0.116]], 8, () => [B.head, 0, Z.tail, 0.6, 0, 0.02]);
  }
  // Cap with a visor.
  {
    const n = n3(14, 8, 5, 10),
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
  // toward the hem. It is open down the front (the strand slot runs from -1
  // at the right front edge round the back to 1 at the left), where a long
  // coat parts below its last button; the near figure lines it inside.
  const seams = [];
  {
    const us = lite ? [1, 0.75, 0.4, 0.18, 0] : [[1, 0.88, 0.75, 0.6, 0.4, 0.18, 0], [1, 0.6, 0.18, 0], [1, 0.4, 0]][lod],
      n = n3(41, 15, 7);
    for (const lining of lod ? [0] : [0, 1])
      seams.push([
        loft(
          us.map((u) => {
            const y = 1.035 - u * (1.035 - 0.47),
              hip = smooth(0, 0.18, u),
              k = lining * 0.004;
            return [y, 0.156 + 0.024 * hip - k, 0.094 + 0.008 * hip - k, 0.092 + 0.036 * hip - k, 0, 0];
          }),
          n,
          (y, x, z, a) => {
            const u = (1.035 - y) / (1.035 - 0.47),
              f = (a - 1.5 * PI) / PI;
            return [f > 0 ? B.thighL : B.thighR, 1 - 0.62 * smooth(0.12, 1, u), Z.skirt, u, clamp(f, -1, 1), lining];
          },
          { sq: 2.3, arc: [PI / 2, PI / 2 + 2 * PI], flip: !!lining },
        ),
        us.length,
        n,
      ]);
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
  if (lod === 0 && !lite) {
    rod([-0.03, 1.37, -0.17], [0, 1.395, -0.17], 0.007, B.chest, 0, Z.backpack);
    rod([0, 1.395, -0.17], [0.03, 1.37, -0.17], 0.007, B.chest, 0, Z.backpack);
  }
  rbox(0.19, 0.53, 0.005, 0.07, 0.27, 0.32, B.foreL, 0, Z.handBag);
  if (lod === 0 && !lite)
    for (const z of [-0.06, 0.06]) {
      rod([0.19, 0.664, z - 0.035], [0.19, 0.735, z * 0.25], 0.0055, B.foreL, 0, Z.handBag);
      rod([0.19, 0.735, z * 0.25], [0.19, 0.664, z + 0.035], 0.0055, B.foreL, 0, Z.handBag);
    }
  else if (lod === 1 || lite) for (const z of [-0.07, 0.07]) box(0.19, 0.7, z, 0.012, 0.06, 0.012, B.foreL, 0, Z.handBag, 0.8);
  if (lod < 2) box(-0.17, 0.735, 0.024, 0.068, 0.142, 0.009, B.foreR, 0, Z.phone);
  // Things in the hand (PEOPLE_F2 item; the figure's shader shows and poses
  // them): a paper shopping bag in the right hand, both handles gathered in
  // the grip, which it hangs from; a coffee cup with a lid and a card
  // sleeve, upright once the forearm comes up to carry it; goods held up in
  // the left hand at a stall. The strand slot marks the bag's handles and
  // runs up the cup.
  box(-0.215, 0.47, 0, 0.11, 0.3, 0.25, B.foreR, 0, Z.bag);
  if (lod < 2) {
    const first = P.length / 3;
    for (const x of [-0.161, -0.269])
      for (const z of [-0.048, 0.048]) rod([x, 0.616, z], [-0.168, 0.712, z * 0.12], lod ? 0.005 : 0.0042, B.foreR, 0, Z.bag, 3);
    for (let i = first * 4; i < AU.length; i += 4) AU[i] = 1;
  }
  if (lod < 2) {
    const first = P.length / 3;
    loft(
      [[-0.05, 0.027, 0.027, 0.027], [0.048, 0.036, 0.036, 0.036], [0.051, 0.0395, 0.0395, 0.0395], [0.061, 0.039, 0.039, 0.039], [0.066, 0.031, 0.031, 0.031]],
      n3(14, 5, 4, 10),
      (y) => [B.foreR, 0, Z.cup, 1, 0, (y + 0.05) / 0.116],
      { bottom: true, top: 0.067 },
    );
    // Stood up along the hanging forearm's forward axis, which turns up as
    // the elbow bends to carry it.
    for (let i = first * 3; i < P.length; i += 3) {
      const y = P[i + 1],
        z = P[i + 2];
      P[i] -= 0.141;
      P[i + 1] = 0.722 - z;
      P[i + 2] = 0.009 + y;
    }
    box(0.163, 0.705, 0.058, 0.088, 0.125, 0.03, B.foreL, 0, Z.goods);
  }
  // Umbrella in the right hand: built along the forearm's own forward axis,
  // which points up once the elbow bends to hold it. A domed canopy of
  // eight panels that sag between the ribs, with its underside, a shaft and
  // a tip; the strand slot carries the angle round (ribs) and how far out.
  {
    const hx = -0.175,
      hy = 0.72,
      R = 0.5,
      ribs = 8,
      n = n3(16, 8, 6),
      rs = lite ? [0.55, 1] : [[0.32, 0.65, 1], [0.55, 1], [1]][lod],
      top = 0.89,
      at = (r, a, under) => {
        const sag = n > ribs ? Math.sin(PI * ((((a / (2 * PI)) * ribs) % 1 + 1) % 1)) * r ** 3 : 0;
        return [hx + R * r * (1 - 0.05 * sag) * Math.cos(a), hy + R * r * (1 - 0.05 * sag) * Math.sin(a), top - 0.2 * r * r - 0.035 * sag - (under ? 0.007 : 0)];
      };
    box(hx, hy, 0.42, 0.013, 0.013, 0.9, B.foreR, 0, Z.umbrella, 0.5);
    if (lod < 2) box(hx, hy, top + 0.025, 0.008, 0.008, 0.05, B.foreR, 0, Z.umbrella, 0.5);
    for (const under of [0, 1]) {
      const apex = vert(hx, hy, top - (under ? 0.007 : 0), B.foreR, 0, Z.umbrella, under ? 0.5 : 1, 0, 0),
        first = P.length / 3;
      // n + 1 vertices a ring: the last repeats the first at a full turn,
      // so the slot round runs on to the eighth rib there.
      for (const r of rs)
        for (let j = 0; j <= n; j++) {
          const a = (j / n) * 2 * PI,
            p = at(r, a, under);
          vert(p[0], p[1], p[2], B.foreR, 0, Z.umbrella, under ? 0.5 : 1, (j / n) * ribs, r);
        }
      for (let j = 0; j < n; j++) {
        const j1 = j + 1;
        if (under) I.push(apex, first + j1, first + j);
        else I.push(apex, first + j, first + j1);
        for (let i = 0; i + 1 < rs.length; i++) {
          const a = first + i * (n + 1) + j,
            b = first + i * (n + 1) + j1,
            c = a + n + 1,
            d = b + n + 1;
          if (under) I.push(a, b, c, b, d, c);
          else I.push(a, c, b, b, c, d);
        }
      }
    }
    // In the rain, drops gather at the ribs' tips and fall: a quad at each
    // tip that the vertex shader drops and stretches into a streak (strand
    // slot: across, 2 + along, the drop's own phase); close and near only.
    if (lod === 0)
      for (let k = 0; k < ribs; k++) {
        const p = at(1, (k / ribs) * 2 * PI, 0),
          q = P.length / 3;
        for (const [cx, cy] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) vert(p[0] + 0.0005 * cx, p[1], p[2] - 0.004 - 0.001 * cy, B.foreR, 0, Z.umbrella, 1, cx, 2 + cy, (k * 0.618) % 1);
        I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
      }
  }
  // Winter things. A box with its own axes (u, v, w right-handed) and half
  // sizes, and the chest's front at height y, for parts that lie on it.
  function obox(c, u, v, w, h, bone, zone, ao = 1) {
    const ax = [u, v, w];
    for (let k = 0; k < 3; k++)
      for (const s of [1, -1]) {
        const a = ax[(k + 1) % 3],
          b = ax[(k + 2) % 3],
          first = P.length / 3;
        for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const o = [0, 1, 2].map((i) => c[i] + ax[k][i] * s * h[k] + a[i] * p * s * h[(k + 1) % 3] + b[i] * q * h[(k + 2) % 3]);
          vert(o[0], o[1], o[2], bone, 0, zone, ao);
        }
        I.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
  }
  const chestFront = (y) => {
    const F = [[0.95, 0.085], [1.01, 0.085], [1.08, 0.09], [1.15, 0.1], [1.22, 0.108], [1.29, 0.105], [1.345, 0.092], [1.385, 0.071], [1.41, 0.053], [1.426, 0.043], [1.44, 0.038]];
    let i = 0;
    while (i < F.length - 2 && F[i + 1][0] < y) i++;
    const t = clamp((y - F[i][0]) / (F[i + 1][0] - F[i][0]), 0, 1);
    return F[i][1] + (F[i + 1][1] - F[i][1]) * t;
  };
  // A scarf wound round the neck: a thick, lumpy roll resting on the
  // shoulders, lower in front (strand slot: the angle round and round the
  // roll, for its knit).
  {
    const n = n3(20, 8, 6, 14),
      k = n3(8, 4, 4, 6);
    band(k + 1, n, (i, f) => {
      const a = f * 2 * PI - PI / 2,
        t = (i / k) * 2 * PI - PI / 2,
        c = Math.cos(a),
        s = Math.sin(a),
        ez = s > 0 ? 0.09 : 0.088,
        cy = 1.452 - 0.024 * Math.max(s, 0) ** 1.5 + 0.004 * Math.sin(3 * a + 1),
        ro = 0.03 + 0.004 * Math.sin(2 * a + 0.5),
        ru = 0.025,
        ox = c / 0.088,
        oz = s / ez,
        ol = Math.hypot(ox, oz),
        x = c * 0.088 + (Math.cos(t) * ro * ox) / ol,
        z = -0.012 + s * ez + (Math.cos(t) * ro * oz) / ol,
        y = cy + Math.sin(t) * ru;
      return [x, y, z, B.chest, 0, Z.scarf, 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t)), f * 8, i / k];
    });
    // Its two ends hanging down the chest, flat, with a fringe.
    if (lod < 2)
      for (const s of [1, -1]) {
        const ys = lod || lite ? [1.03, 1.16, 1.3, 1.43] : [1.03, 1.09, 1.16, 1.23, 1.3, 1.37, 1.43],
          hw = 0.052,
          th = 0.006,
          first = P.length / 3;
        for (const y of ys) {
          const t = (1.43 - y) / 0.4,
            cx = s * (0.048 + 0.022 * t),
            // Let the fringe clear the coat's forward drape and its
            // raised hem band. Keep both ends tucked at the knot.
            drape = 0.027 * smooth(1.30, 1.07, y),
            cz = Math.max(chestFront(y), 0.06) + 0.014 + 0.004 * s + drape;
          for (const [dx, dz] of [[hw, -th], [hw, th], [-hw, th], [-hw, -th]]) vert(cx + dx, y, cz + dz, B.chest, 0, Z.scarfEnds, dz > 0 ? 1 : 0.7, (dx + hw) / (2 * hw), t);
        }
        for (let i = 0; i + 1 < ys.length; i++)
          for (let j = 0; j < 4; j++) {
            const a = first + i * 4 + j,
              b = first + i * 4 + ((j + 1) % 4);
            I.push(a, a + 4, b, b, a + 4, b + 4);
          }
        I.push(first, first + 2, first + 1, first, first + 3, first + 2);
      }
  }
  // A knit hat: a deep cuff turned up round the head, the crown slouching
  // a little above the hair; a bobble on top for some.
  {
    const n = n3(24, 10, 6, 16),
      rim = (a) => {
        const s = Math.sin(a);
        return s > 0 ? 1.612 + 0.02 * s ** 1.5 : 1.612 - 0.024 * (-s) ** 1.3;
      },
      rows = [
        [[0, 0.021], [0.3, 0.024], [0.34, 0.019], [0.55, 0.021], [0.78, 0.023], [1, 0.024]],
        [[0, 0.021], [0.32, 0.024], [0.36, 0.019], [0.7, 0.022], [1, 0.024]],
        [[0, 0.021], [1, 0.024]],
      ][lite ? 1 : lod],
      first = band(rows.length, n, (i, f) => {
        const a = f * 2 * PI - PI / 2,
          [t, out] = rows[i],
          y0 = rim(a),
          y = y0 + t * (1.703 - y0),
          [x, , z] = peopleHeadAt(y, a, out);
        return [x, y, z, B.head, 0, Z.beanie, i === 0 ? 0.8 : t > 0.3 && t < 0.36 ? 0.82 : 1, f * 12, t];
      }),
      last = first + (rows.length - 1) * (n + 1),
      pole = vert(0, 1.742, -0.006, B.head, 0, Z.beanie, 1, 6, 1.2);
    for (let j = 0; j < n; j++) I.push(pole, last + j + 1, last + j);
    if (lod < 2) {
      const m = n3(8, 5, 0, 6),
        rows2 = lod || lite ? 4 : 6;
      band(rows2, m, (i, f) => {
        const ph = -PI / 2 + ((i + 0.5) / rows2) * PI,
          a = f * 2 * PI,
          r = 0.033;
        return [Math.cos(a) * Math.cos(ph) * r, 1.765 + Math.sin(ph) * r, -0.008 + Math.sin(a) * Math.cos(ph) * r, B.head, 0, Z.bobble, 0.85 + 0.15 * Math.sin(ph), f * 6, i / rows2];
      });
    }
  }
  // A hood lying on the upper back (parkas and down jackets), and a coat's
  // collar turned up round the back and sides of the neck; both with an
  // inner face.
  if (lod < 2) {
    const hood = [
      [1.3, 0.06, 0.06, 0.122],
      [1.355, 0.1, 0.1, 0.148],
      [1.41, 0.118, 0.118, 0.146],
      [1.452, 0.104, 0.104, 0.118],
      [1.47, 0.08, 0.08, 0.086],
    ].filter((r, i) => (lod === 0 && !lite) || i % 2 === 0);
    for (const inner of [0, 1])
      loft(
        hood.map(([y, rs, rf, rb]) => [y, rs - inner * 0.006, rf - inner * 0.006, rb - inner * 0.007, 0, -0.012]),
        n3(11, 6, 0, 8),
        (y) => [B.chest, 0, Z.hood, (inner ? 0.55 : 1) * (y < 1.33 ? 0.85 : 1), 0, (1.47 - y) / 0.17],
        { arc: [PI - 0.35, 2 * PI + 0.35], flip: !!inner },
      );
    const collar = [[1.405, 0.088, 0.084, 0.086], [1.442, 0.082, 0.078, 0.082], [1.487, 0.087, 0.083, 0.09]].filter((r, i) => lod === 0 || i !== 1);
    for (const inner of [0, 1])
      loft(
        collar.map(([y, rs, rf, rb]) => [y, rs - inner * 0.005, rf - inner * 0.005, rb - inner * 0.005, 0, -0.012]),
        n3(14, 8, 0, 10),
        (y) => [B.chest, y > 1.44 ? 0.3 : 0, Z.collar, (inner ? 0.6 : 1) * (y < 1.42 ? 0.85 : 1), 0, (y - 1.405) / 0.082],
        { arc: [PI / 2 + 0.62, PI / 2 + 2 * PI - 0.62], flip: !!inner },
      );
  }
  // A walking stick in the right hand. Its rings are placed by the shader
  // between the hand and the tip on the ground: y is 0 at the tip and 1 at
  // the hand, then 2 to 4 round the crook; x and z are the ring's offsets.
  if (lod < 2) {
    const n = n3(5, 4, 0, 4),
      rings = [[0, 0.0085], [0.5, 0.0095], [1, 0.0105], [2, 0.011], [3, 0.011], [4, 0.0105]].filter((r, i) => (lod === 0 && !lite) || i !== 1),
      first = P.length / 3;
    for (const [t, r] of rings)
      for (let j = 0; j < n; j++) {
        const a = (j / n) * 2 * PI;
        vert(Math.cos(a) * r, t, Math.sin(a) * r, B.foreR, 0, Z.stick, 0.9);
      }
    for (let i = 0; i + 1 < rings.length; i++)
      for (let j = 0; j < n; j++) {
        const a = first + i * n + j,
          b = first + i * n + ((j + 1) % n);
        I.push(a, a + n, b, b, a + n, b + n);
      }
    // A folded umbrella hanging from the right hand by its handle.
    loft(
      [[0.075, 0.002, 0.002, 0.002], [0.1, 0.005, 0.005, 0.005], [0.2, 0.013, 0.013, 0.013], [0.35, 0.019, 0.02, 0.02], [0.48, 0.02, 0.021, 0.021], [0.6, 0.012, 0.013, 0.013], [0.64, 0.006, 0.006, 0.006], [0.79, 0.008, 0.008, 0.008]]
        .filter((r, i) => (lod === 0 && !lite) || i % 2 === 1 || i === 7)
        .map(([y, rx, rf, rb]) => [y, rx, rf, rb, -0.178, 0.012]),
      n3(6, 4, 0, 5),
      (y) => [B.foreR, 0, Z.folded, y < 0.64 ? 0.9 : 1, 0, y],
      { bottom: true, top: 0.795 },
    );
  }
  // A wheeled suitcase (or a shopping trolley) pulled behind on the right,
  // tilted back on its two wheels; its handle where the right hand reaches
  // (pArm). It rides with the walker's root, not a bone.
  {
    const a = [0, 0.735, 0.678],
      nn = [0, 0.678, -0.735],
      W = [-0.25, 0.035, -0.907],
      at = (s, t, x = 0) => [W[0] + x, W[1] + a[1] * s + nn[1] * t, W[2] + a[2] * s + nn[2] * t],
      u = [1, 0, 0],
      w = [0, -0.735, 0.678];
    obox(at(0.3, 0.13), u, a, w, [0.19, 0.27, 0.12], B.root, Z.suitcase);
    if (lod < 2) {
      for (const x of [-0.08, 0.08]) rod(at(0.56, 0.012, x), at(0.98, 0.012, x), 0.006, B.root, 0, Z.suitcase, lod || lite ? 3 : 4);
      rod(at(0.985, 0.012, -0.1), at(0.985, 0.012, 0.1), 0.012, B.root, 0, Z.suitcase, lod || lite ? 3 : 5);
      for (const x of [-0.165, 0.165]) rod(at(0, 0, x - 0.014), at(0, 0, x + 0.014), 0.035, B.root, 0, Z.suitcase, lod || lite ? 5 : 8);
    }
  }
  // A shopping walker pushed in front with both hands: a bag on a light
  // frame with four small wheels and a handlebar.
  {
    const bar = [0, 0.86, 0.3];
    obox([0, 0.5, 0.58], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.18, 0.15, 0.16], B.root, Z.walker);
    if (lod < 2) {
      obox([0, 0.665, 0.58], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.195, 0.015, 0.175], B.root, Z.walker, 0.9);
      rod([-0.21, bar[1], bar[2]], [0.21, bar[1], bar[2]], 0.014, B.root, 0, Z.walker, lod || lite ? 4 : 6);
      for (const s of [-1, 1]) {
        rod([s * 0.2, bar[1], bar[2]], [s * 0.2, 0.07, 0.78], 0.01, B.root, 0, Z.walker, 4);
        rod([s * 0.2, 0.62, 0.36], [s * 0.2, 0.07, 0.4], 0.01, B.root, 0, Z.walker, 4);
        for (const z of [0.4, 0.78]) rod([s * 0.2 - 0.014, 0.06, z], [s * 0.2 + 0.014, 0.06, z], 0.06, B.root, 0, Z.walker, lod || lite ? 5 : 8);
      }
    }
  }
  // A camera hanging on the chest from its strap.
  if (lod < 2) {
    obox([0.03, 1.19, 0.122], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.06, 0.038, 0.028], B.chest, Z.camera);
    rod([0.045, 1.186, 0.14], [0.045, 1.186, 0.2], 0.025, B.chest, 0, Z.camera, lod || lite ? 5 : 8);
    if (lod === 0 && !lite) {
      rod([-0.025, 1.226, 0.115], [-0.068, 1.43, 0.035], 0.004, B.chest, 0, Z.camera, 3);
      rod([0.085, 1.226, 0.115], [0.075, 1.43, 0.035], 0.004, B.chest, 0, Z.camera, 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('pSkin', new T.Float32BufferAttribute(K, 4));
  g.setAttribute('pAux', new T.Float32BufferAttribute(AU, 4));
  g.setIndex(I);
  g.computeVertexNormals();
  {
    const N = g.attributes.normal.array;
    for (const [first, rings, n] of seams)
      for (let i = 0; i < rings; i++) {
        const a = (first + i * n) * 3,
          b = (first + i * n + n - 1) * 3,
          m = [N[a] + N[b], N[a + 1] + N[b + 1], N[a + 2] + N[b + 2]],
          l = Math.hypot(...m) || 1;
        for (let k = 0; k < 3; k++) N[a + k] = N[b + k] = m[k] / l;
      }
  }
  // Light turns over the face as over one rounded form: its normals lean
  // toward those of an egg round the whole head, so a low sun shades the
  // cheeks smoothly rather than breaking along the mesh's planes; the nose,
  // lips and chin keep most of their own.
  if (headSpan) {
    const N = g.attributes.normal.array,
      gs = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));
    for (let i = headSpan[0]; i < headSpan[1]; i++) {
      const x = P[i * 3],
        y = P[i * 3 + 1],
        z = P[i * 3 + 2],
        k = 0.18 * peopleSmooth(0.0, 0.05, z) * (1 - 0.8 * gs(x, 0, 0.013) * peopleSmooth(1.53, 1.545, y) * peopleSmooth(1.615, 1.6, y)) * (1 - 0.6 * gs(x, 0, 0.02) * gs(y, 1.505, 0.02)),
        ex = x / 0.074 ** 2,
        ey = (y - 1.585) / 0.118 ** 2,
        ez = (z - 0.004) / 0.094 ** 2,
        el = Math.hypot(ex, ey, ez) || 1,
        nx = N[i * 3] * (1 - k) + (ex / el) * k,
        ny = N[i * 3 + 1] * (1 - k) + (ey / el) * k,
        nz = N[i * 3 + 2] * (1 - k) + (ez / el) * k,
        nl = Math.hypot(nx, ny, nz) || 1;
      N[i * 3] = nx / nl;
      N[i * 3 + 1] = ny / nl;
      N[i * 3 + 2] = nz / nl;
    }
  }
  return g;
}

// The hair's strand sheet, made once: red is coverage, green each strand's
// shade. u runs across the strands (repeating), v from the roots down to
// the ends. Strands lie in locks: a lock's strands gather toward its middle
// and its tip, those at its sides end sooner, so its end is a point and
// each lock ends at its own length; a lock is lighter along its middle and
// darker at its sides, so hair reads as clumps rather than paint, and its
// ends break into points instead of fading out. A few stray strands cross
// the locks.
function peopleStrandTexture() {
  if (peopleStrandTexture.tex) return peopleStrandTexture.tex;
  const W = 128,
    H = 128,
    px = new Uint8Array(W * H * 4),
    r = random(5113);
  const strand = (x0, len, w, shade, at) => {
    for (let y = 0; y < H * len; y++) {
      const v = y / H,
        cx = at(v),
        taper = 1 - peopleSmooth(len - 0.1, len, v) * 0.65;
      for (let dx = -2; dx <= 2; dx++) {
        const p = Math.floor(cx) + dx,
          cover = clamp(w * taper - Math.abs(p + 0.5 - cx) + 0.5, 0, 1);
        if (cover <= 0) continue;
        const i = ((((p % W) + W) % W) + y * W) * 4;
        px[i] = Math.max(px[i], Math.round(cover * 255));
        if (cover > 0.5) px[i + 1] = Math.round(clamp(shade, 0, 1) * 255);
      }
    }
  };
  // Locks side by side round the head, 6 to 15 texels wide (3 to 9 mm on a
  // short cut), overlapping a little at the roots.
  for (let x = 0; x < W; ) {
    const w = 6 + r() * 9,
      cx = x + w / 2,
      len = 0.52 + 0.48 * r() ** 0.6,
      base = 0.5 + 0.5 * r(),
      sway = (r() - 0.5) * 5,
      bend = (r() - 0.5) * 3,
      ph = r() * 6.28;
    for (let k = 0, n = Math.round(w * 3.4); k < n; k++) {
      const off = (r() - 0.5) * w,
        e = Math.abs(off) / (w / 2),
        sl = len * (1 - 0.42 * e * e * (0.5 + 0.5 * r())),
        sh = base * (0.78 + 0.3 * r()) * (1 - 0.38 * e * e),
        wv = (r() - 0.5) * 1.2;
      strand(cx + off, sl, 0.45 + 0.6 * r(), sh, (v) => cx + off * (1 - 0.8 * peopleSmooth(0.15, 1, v / sl)) + sway * v + bend * v * v + Math.sin(v * 7 + ph) * wv);
    }
    x += w * (0.8 + 0.25 * r());
  }
  // Stray strands across the locks, long and thin.
  for (let k = 0; k < 70; k++) {
    const x0 = r() * W,
      len = 0.6 + 0.4 * r(),
      drift = (r() - 0.5) * 14,
      ph = r() * 6.28;
    strand(x0, len, 0.4 + 0.3 * r(), 0.6 + 0.5 * r(), (v) => x0 + drift * v + Math.sin(v * 5 + ph) * 1.5);
  }
  // Toward the roots the locks close up: no gaps to the scalp.
  for (let i = 0; i < W * H; i++) {
    const v = Math.floor(i / W) / H;
    px[i * 4] = Math.max(px[i * 4], Math.round(255 * (1 - peopleSmooth(0.22, 0.4, v))));
    if (!px[i * 4 + 1]) px[i * 4 + 1] = 110;
    px[i * 4 + 3] = 255;
  }
  // Blue: stray hairs alone, for the close figure's outermost layer: a
  // few long, fine ones that wander and curl at their ends, wispier
  // toward the tips.
  for (let k = 0; k < 15; k++) {
    const x0 = r() * W,
      v0 = 0.05 + 0.3 * r(),
      len = 0.45 + 0.5 * r(),
      drift = (r() - 0.5) * 22,
      curlA = 2 + 4 * r(),
      ph = r() * 6.28;
    for (let y = Math.floor(v0 * H); y < Math.min(H, (v0 + len) * H); y++) {
      const t = (y / H - v0) / len,
        cx = x0 + drift * t * t + Math.sin(t * curlA + ph) * 2.2 * t,
        a = 0.85 * (1 - peopleSmooth(0.7, 1, t)) * peopleSmooth(0, 0.12, t);
      for (let dx = -1; dx <= 1; dx++) {
        const p = Math.floor(cx) + dx,
          cover = clamp(0.62 - Math.abs(p + 0.5 - cx), 0, 1) * a;
        if (cover <= 0) continue;
        const i = ((((p % W) + W) % W) + y * W) * 4 + 2;
        px[i] = Math.max(px[i], Math.round(cover * 255));
      }
    }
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
uniform float peopleWet;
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
uint pFlags = uint(pStyle.x);
uint pF3 = uint(pWear.w + .5);
float pPhase = pGait.x, pSpeed = pGait.y, pKind = pGait.z, pParam = pGait.w;
// Negative poses are reserved for a stagger or fall. Rotate the actual
// joints and their normals, keeping the feet as the pivot.
float pFall = max(0., -1. - pKind);
bool pStruck = pKind <= -1.;
if (pStruck) { pKind=0.; pParam=0.; }
bool pCycle = abs(pKind - 2.) < .5, pPhone = abs(pKind - 1.) < .5, pSit = abs(pKind - 3.) < .5;
// At prayer (pParam the seconds since they began): 4 at the incense burner,
// 5 before the offertory box.
bool pWaft = abs(pKind - 4.) < .5, pPray = abs(pKind - 5.) < .5, pRite = pWaft || pPray;
// A suitcase trails a metre behind, a walker goes ahead.
bool pCase = ((pF3 >> 18u) & 1u) == 1u && !pSit, pCart = ((pF3 >> 19u) & 1u) == 1u && !pSit;
if (pCull(pMove.xyz, 1.3 * pHs + (pCycle ? .7 : pSit ? .5 : 0.) + (pCase || pCart ? .8 : 0.))) { gl_Position = vec4(0., 0., -2., 1.); return; }
int pZone = int(pSkin.z + .5);
// A wool coat's or a tailored jacket's collar lies folded down round the
// neck where it is not turned up (the collar's own zone, reshaped below),
// unless a scarf or a hood is there.
bool pFoldC = pZone == 30 && ((pF3 >> 22u) & 1u) == 0u && ((pF3 & 3u) == 1u || (pF3 & 3u) == 3u) && ((pF3 >> 12u) & 1u) == 0u && ((pF3 >> 21u) & 1u) == 0u;
if (pZone >= 7 && pZone != 16 && pZone < 31 && !pFoldC && (((pZone < 20 ? pFlags >> uint(pZone) : pF3 >> uint(pZone - 8)) & 1u) == 0u)) { gl_Position = vec4(0., 0., -2., 1.); return; }
// What the right hand carries (PEOPLE_F2 item: 1 a shopping bag, 2 a cup),
// not on a bicycle; on a seat the bag stands beside the hips and the cup
// stays in the hand unless it holds a phone. Goods in the left hand of one
// who browses a stall with that hand up (no tote in it).
uint pItem = (uint(pExtra.x + .5) >> ${PEOPLE_F2.item}u) & 3u;
if (pZone >= 31 && (pCycle || (pSit && (pZone == 33 || (pZone == 32 && abs(pParam - 1.) < .5))) || (pZone == 33 ? abs(pParam - 2.) > .5 || pGait.y > .235 || ((pFlags >> 15u) & 1u) == 1u : pItem != uint(pZone - 30)))) { gl_Position = vec4(0., 0., -2., 1.); return; }
// A phone shows while it is held (reading one, or on a seat), unless the
// hand holds something else.
if (pZone == 16 && !((pPhone || (pSit && abs(pParam - 1.) < .5)) && ((pFlags >> 17u) & 1u) == 0u && ((pF3 >> 16u) & 15u) == 0u)) { gl_Position = vec4(0., 0., -2., 1.); return; }
bool pBeanie = ((pF3 >> 14u) & 1u) == 1u;
// The loose outer layer of hair stays under a cap or a knit hat, a bun
// under the hat; nothing is carried on a seat but an umbrella.
if ((pZone == 6 && pAux.z > .5 && (((pFlags >> 18u) & 1u) == 1u || pBeanie)) || (pZone == 9 && pBeanie) || (pSit && pZone >= 24 && pZone <= 27)) { gl_Position = vec4(0., 0., -2., 1.); return; }
int pBone = int(pSkin.x + .5);
float pT = peopleTime + pLook.w * 61.;
float pKimono = float((pFlags >> 12u) & 1u), pUmb = float((pFlags >> 17u) & 1u);
// Under a roof an umbrella comes down and is furled (pExtra.w, 0 up to 1
// furled, from people-crowd.js; a seat's height on a seat): the arm lowers
// it (pLower) as its ribs fold down along the shaft (pFold) and it tips
// forward to be carried tip first (pTip); going out, the other way round.
float pFurl = pUmb > .5 && !pSit ? clamp(pExtra.w, 0., 1.) : 0.;
float pFold = smoothstep(.05, .6, pFurl), pLower = smoothstep(.05, .85, pFurl), pTip = smoothstep(.15, .9, pFurl);
// The person's own walk (crowdStrideK in people-crowd.js takes the same
// stride): its length, the swing of the arms, the bend of the elbows, toes
// turned out, the width of the step and the lean.
float pL = pLook.w;
float pStrideK = .93 + .14 * fract(pL * 13.7);
float pSwingK = .55 + .9 * fract(pL * 7.13);
float pElbowK = fract(pL * 3.31);
float pToe = .04 + .18 * fract(pL * 5.77);
float pWidthK = (.85 + .3 * fract(pL * 9.41)) * (.94 + .55 * max(pBody.y - 1., 0.));
float pLeanK = -.012 + .05 * fract(pL * 2.39);
// And how much the body bounces and the knees give as each heel takes the
// weight (less with age), how far the hips sway and drop, how far the
// shoulders turn and rock against them, and how far the back rounds (a
// slouch, the head brought forward to look ahead).
float pBounceK = (.55 + .9 * fract(pL * 19.31)) * (((uint(pExtra.x + .5) >> ${PEOPLE_F2.age}u) & 3u) > 1u ? .55 : 1.);
float pHipK = (.7 + .7 * fract(pL * 8.73)) * (1. + .3 * pBody.z);
float pTwistK = 1.3 + .7 * fract(pL * 15.17);
float pRockK = .5 + fract(pL * 4.43);
float pSlouch = .1 * pow(fract(pL * 27.1), 2.) + (abs(pKind - 1.) < .5 ? .05 : 0.);
float pWalk = pCycle || pSit ? 0. : smoothstep(.05, .42, pSpeed);
float pRun = smoothstep(1.9, 2.7, pSpeed);
float pIdle = 1. - pWalk;
float pS = 1.7 * (.5 + .26 * pSpeed) * mix(1., .66, pKimono) * pWalk * pStrideK;
float pBeta = mix(mix(.64, .59, clamp((pSpeed - .9) * 1.2, 0., 1.)), .4, pRun);
float pFem = pBody.z, pBuild = pBody.y;
// Winter layers: how far a coat (1), a down jacket (2) or a tailored jacket
// (3) stands off the body, a knit top a little; a man's belly with a
// heavier build.
uint pOuter = pF3 & 3u;
float pBulk = pOuter == 2u ? .025 + .012 * fract(pL * 4.1) : pOuter == 1u ? .013 : pOuter == 3u ? .006 : (uint(pExtra.x + .5) & 3u) == 1u ? .004 : 0.;
float pBelly = smoothstep(1.03, 1.16, pBuild) * (1. - .55 * pFem);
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
  if (v.z > 0.) {
    float mid = 1. - smoothstep(.06, .15, abs(v.x)) * .6;
    v.z += pFem * .03 * exp(-pow((y - 1.215) / .055, 2.)) * smoothstep(.0, .07, v.z) * mid;
    v.z += pBelly * .045 * exp(-pow((y - 1.) / .1, 2.)) * smoothstep(.0, .06, v.z) * mid;
  }
  if (v.z < 0.) v.z -= pFem * .014 * exp(-pow((y - .9) / .06, 2.));
}
// The face: each person's own prominence of brow, nose and chin, width of
// jaw, and a softer brow for a woman's face.
uint pF2v = uint(pExtra.x + .5);
float pAge = float((pF2v >> ${PEOPLE_F2.age}u) & 3u);
if (pBone == 2 && pZone == 0) {
  v.z += 1.3 * pExtra.y * pAux.z - pFem * pAux.x;
  v.x += pExtra.z * pAux.w;
  // Each face's own fullness of the cheeks and length of the lower face.
  float pFr = smoothstep(.02, .06, v.z);
  v.x *= 1. + .08 * (fract(pL * 17.31) - .5) * pFr * exp(-pow((v.y - 1.545) / .035, 2.));
  v.y -= .009 * (fract(pL * 23.17) - .5) * pFr * smoothstep(1.54, 1.48, v.y);
  // A neck: thicker on a man, slimmer on a woman's figure, fuller with
  // the build; the throat and the muscles from behind the ears to the
  // breastbone stand out a little at the front.
  if (pSkin.y > 0.) {
    v.xz = vec2(0., -.012) + (v.xz - vec2(0., -.012)) * (1.07 - .17 * pFem) * (.9 + .1 * pBuild);
    if (v.z > .02 && v.y > 1.435) {
      float scm = exp(-pow((abs(v.x) - mix(.016, .036, smoothstep(1.44, 1.5, v.y))) / .011, 2.));
      v.z += .0035 * scm * (1. - .4 * pFem) + .004 * (1. - pFem) * exp(-pow(v.x / .009, 2.) - pow((v.y - 1.462) / .008, 2.));
    }
  }
  // Age: the jowls and the cheeks under the eyes sag a little, the face
  // below the cheekbones hollows.
  if (pAge > 1.5 && v.z > .02) {
    float ax = abs(v.x);
    float jowl = exp(-pow((ax - .046) / .014, 2.) - pow((v.y - 1.49) / .014, 2.));
    v.y -= .0025 * jowl;
    v.x += sign(v.x) * .0015 * jowl;
    v.z -= .0012 * exp(-pow((ax - .05) / .012, 2.) - pow((v.y - 1.535) / .012, 2.));
  }
}
// Every head its own: a broader or narrower skull, a longer or shorter face
// below the eyes (hair, hats and all move with it).
if (pBone == 2) {
  float hw = 1. + .1 * (fract(pL * 41.3) - .5) - .025 * pFem + .22 * max(pBuild - 1., 0.);
  float hl = 1. + .09 * (fract(pL * 29.7) - .5) + .02 * (1. - pFem);
  v.x *= hw;
  if (v.y < 1.585) v.y -= (1.585 - v.y) * (hl - 1.) * smoothstep(1.43, 1.47, v.y);
}
// A fringe: the front of the hairline comes down over the forehead.
if (pZone == 6 && ((pFlags >> 2u) & 1u) == 1u && pAux.w > 0.) {
  float drop = (.02 + .012 * fract(pLook.w * 7.)) * pAux.w;
  v.y -= drop;
  v.xz *= 1. + (pBeanie ? 2. : 4.2) * drop;
}
// Hair falls in locks: each person's own clumps lift its surface and leave
// the ends at different lengths, so the outline is broken; most men keep
// the back and sides short, close to the head below the top's volume. (Too
// small to see on the far figure.)
// Over long hair the cap's layers do not follow the skull in to the nape
// at the back: the hair hangs from the back of the head straight down, its
// ends lying over the long hair that starts under it.
if (pZone == 6 && ((pFlags >> 8u) & 1u) == 1u) v.z = mix(v.z, min(v.z, -.119 - .004 * pAux.z), smoothstep(1.64, 1.58, v.y) * smoothstep(-.02, -.07, v.z) * smoothstep(.085, .045, abs(v.x)));
#ifndef PEOPLE_FAR
if (pZone == 6 || pZone == 7 || pZone == 8) {
  vec3 hd = v - vec3(0., 1.585, -.005);
  vec3 hn = hd / max(length(hd), 1e-4);
  float hv = pAux.y, ha = atan(hd.x, -hd.z), sd = fract(pL * 23.7) * 6.2832;
  float lump = .6 * sin(ha * 7. + sd + hv * 1.5) + .4 * sin(ha * 13. - sd * 1.7 + hv * 2.5);
  if (pZone == 6) {
    float thick = .0016 + .0174 * pow(1. - hv, .8) + pAux.z * (.0035 + .004 * (1. - hv));
    float shortS = (1. - pFem) * step(fract(pL * 5.3), .8) * smoothstep(1.674, 1.638, v.y) * smoothstep(.5, .15, hn.z) * (1. - pAux.w);
    v -= hn * (shortS * max(thick - .0032, 0.) + (1. - pFem) * (1. - pAux.w) * .22 * thick);
    float spike = sin(ha * 31. + sd * 3.1 + hv * 4.) * sin(ha * 17. - sd + hv * 7.);
    v += hn * ((.0024 + .0032 * pAux.z) * lump + .0016 * pAux.z * spike) * (1. - .75 * shortS) * smoothstep(.05, .3, hv);
    v.y -= .006 * max(lump, 0.) * smoothstep(.8, 1., hv) * (1. - shortS);
    // A perm: fuller, in tight curls.
    if (((pF2v >> ${PEOPLE_F2.curl}u) & 1u) == 1u) v += hn * (.005 + .0035 * sin(ha * 23. + hv * 19.) * sin(ha * 15. - hv * 13.)) * smoothstep(.0, .25, hv);
  } else {
    v += hn * .0035 * lump * smoothstep(.1, .6, hv);
    v.y -= (pZone == 7 ? .007 : .022) * (.5 + .5 * lump) * smoothstep(.7, 1., hv);
  }
}
#endif
vec3 pAxis = vec3(0.);
if (pArmBone) {
  float side = pBone <= 4 ? 1. : -1.;
  pAxis = vec3(side * .175, 0., -.01);
  if (pZone == 2) v.xz = pAxis.xz + (v.xz - pAxis.xz) * (.86 + .14 * pBuild) * (v.y > pStyle.w ? 1.1 : 1.);
  // A coat's sleeve hangs wide over the forearm to a cuff that stands off
  // the wrist; a down jacket's sleeve puffs out above its elastic cuff.
  if (pZone == 2 && pOuter != 0u && v.y > pStyle.w - .015) {
    vec2 d = v.xz - pAxis.xz;
    float r = length(d);
    float rm = pOuter == 2u ? mix(.028, .045, smoothstep(.84, .9, v.y)) : mix(pOuter == 3u ? .038 : .043, .049, smoothstep(.86, 1.12, v.y));
    v.xz = pAxis.xz + d * .5 * (r + rm + sqrt((r - rm) * (r - rm) + 1e-5)) / max(r, 1e-4);
  }
  v.x += side * .175 * (pShoulder - 1.);
}
bool pLongCoat = pStyle.y < 0. && pLook.x > .7;
// The skirt is open down the front (pAux.x runs from -1 at its right front
// edge round the back to 1 at its left; pAux.y marks the lining, which only
// the close and near figures have): a long coat's fronts part there near
// by, each going with its own thigh; elsewhere, and on a coat zipped to
// the hem (a long down coat), the two edges are one (both on the right
// thigh, as the front was) and the lining is left out.
bool pPart = pLongCoat && pNearL && !pSit && ((pF3 >> 2u) & 3u) != 3u;
if (pZone == 10 && !pPart) {
  if (pAux.y > .5) { gl_Position = vec4(0., 0., -2., 1.); return; }
  if (pAux.x > .999) pBone = 10;
}
if (pZone == 4) {
  float side = pBone <= 9 ? 1. : -1.;
  vec2 c0 = vec2(side * .085, 0.), d = (v.xz - c0) * (.84 + .16 * pBuild + .04 * pFem);
  // Trousers (not tights, bare legs or a skirt; under a long coat, yes) are
  // cut wider than the leg and fall straight from the knee to a hem that
  // stands off the ankle, each cut its own width (jeans and sportswear
  // slimmer, suit trousers widest), and break where they rest on the shoe.
  if (v.y > pStyle.z && pStyle.z < .3 && (((pFlags >> 10u) & 1u) == 0u || pLongCoat) && ((pF2v >> ${PEOPLE_F2.bare}u) & 1u) == 0u) {
    d *= 1.13;
    uint bk = (pF2v >> ${PEOPLE_F2.bottom}u) & 3u;
    float rh = (bk == 1u ? .045 : bk == 3u ? .042 : bk == 2u ? .056 : .052) * (1. - .08 * pFem) * (.88 + .12 * pBuild);
    float r = length(d), rm = rh * mix(1., 1.1, smoothstep(.1, .47, v.y));
    d *= .5 * (r + rm + sqrt((r - rm) * (r - rm) + 1e-5)) / max(r, 1e-4);
    v.y -= .009 * smoothstep(.12, .076, v.y) * smoothstep(-.3, .8, d.y / max(length(d), 1e-4));
  }
  v.xz = c0 + d;
}
if (pZone == 10) {
  float hem = abs(pStyle.y), u = pSkin.w;
  float flare = 1. + max(u - .18, 0.) / .82 * pLook.y * (pSit ? .3 : 1.);
  v.y = 1.035 - u * (1.035 - hem);
  // A long coat hangs as front and back panels, flaring less at the sides.
  v.xz *= vec2(pLongCoat ? 1. + (flare - 1.) * .55 : flare, flare) * vec2(pBuild, .6 + .4 * pBuild);
  // The cloth hangs in soft folds that deepen toward the hem, each person's
  // own (a school skirt in knife pleats, a coat in fewer, stiffer ones), and
  // the hem swings with the stride, a little behind the hips and the knees.
#ifndef PEOPLE_FAR
  bool pleats = ((uint(pExtra.x + .5) >> ${PEOPLE_F2.pleats}u) & 1u) == 1u;
  float fa = atan(position.x, position.z), fk = pleats ? 20. : 8. + floor(fract(pL * 3.7) * 4.);
  float fold = pleats ? abs(fract(fa * fk / 6.2832 + pL) - .5) * 4. - 1. : .7 * sin(fa * fk + pL * 40.) + .3 * sin(fa * fk * 1.7 - pL * 23.);
  float depth = (pleats ? .008 : .004 + .026 * pLook.y) * smoothstep(.12, 1., u) * (pStyle.y < 0. ? .65 : 1.) * (pSit ? .4 : 1.);
  v.xz += normalize(v.xz + vec2(0., 1e-4)) * depth * fold;
  v.y += .005 * fold * u * u;
#endif
  float sw = pWalk * u * u * (pStyle.y < 0. ? 1.3 : 1.) * (.6 + .4 * pLook.y / .45);
  v.x += sw * .026 * sin(6.2832 * (pPhase - .14));
  v.z += sw * (.016 * cos(12.566 * (pPhase - .1)) - .012);
  v.y += .008 * pWalk * u * u * sin(12.566 * pPhase - 2.4);
}
// A coat, a down jacket or (less) a tailored jacket hangs from the chest
// and the shoulder blades straight past the waist, so the body's waist is
// filled under it (and at the top of a long coat's skirt, to match), and a
// short one's hem stands off the hips as a layer of its own.
if (pOuter != 0u && (pZone == 1 || (pZone == 10 && pLongCoat))) {
  float y = v.y;
  float coat = pZone == 10 ? 1. : smoothstep(pLook.x - .035, pLook.x + .005, y);
  float hang = smoothstep(.84, .99, y) * smoothstep(1.32, 1.1, y) * coat * (pOuter == 3u ? .45 : 1. - .3 * pFem);
  v.x *= 1. + .14 * hang;
  v.z += v.z > 0. ? .017 * hang * smoothstep(.0, .05, v.z) : -.012 * hang * smoothstep(.0, -.05, v.z);
  if (pZone == 1 && !pLongCoat) {
    float band = smoothstep(pLook.x - .03, pLook.x + .004, y) * smoothstep(pLook.x + .11, pLook.x + .035, y);
    v.xz += v.xz / max(length(v.xz), .05) * (pOuter == 2u ? .004 : .009 + .3 * pBulk) * band;
  }
}
if (pZone == 13 && (pFlags & (1u << 20u)) != 0u) v.x = -v.x;
// What hangs or lies loose answers the walk a beat late, as a damped spring
// driven by the stride would once it has settled into it: it swings with
// the hips' sway (once a stride) and bounces with each step (twice), its
// phase behind the body's by the spring's own lag. A shoulder bag swings
// forward and back on its strap and kicks out off the thigh; a backpack
// rides up and down; a scarf's ends lift off the chest and swing; hair
// swings at its ends and a ponytail from its tie (below, in the head's
// frame); a coat's hem bounces (above).
float pK2 = pWalk * (1. - pRun);
if (pK2 > 0. && pZone >= 13 && pZone <= 21) {
  float sway = sin(6.2831853 * pPhase - 2.2), bob = sin(12.566371 * pPhase - 2.5);
  if (pZone == 13) {
    vec3 piv = vec3(sign(v.x) * .2, 1.1, .03);
    v = piv + pRx(.09 * pK2 * sin(6.2831853 * pPhase - 2.1)) * pRz(sign(v.x) * .05 * pK2 * (.6 + .4 * bob)) * (v - piv);
    v.y += .01 * pK2 * pBounceK * bob;
  } else if (pZone == 14) v.y += .007 * pK2 * pBounceK * bob;
  else if (pZone == 21) {
    float t = clamp((1.43 - v.y) / .4, 0., 1.);
    v.z += t * t * .02 * pK2 * (.6 + .4 * bob);
    v.x += t * t * .02 * pK2 * sway;
  } else if (pZone == 19) {
    vec3 piv = vec3(0., 1.605, -.118);
    float w = smoothstep(1.6, 1.5, v.y);
    v = piv + pRz(.22 * pK2 * sway * w) * pRx(-.1 * pK2 * bob * w) * (v - piv);
  } else if (pZone == 7 || pZone == 8) {
    float w = pZone == 8 ? smoothstep(1.52, 1.22, v.y) : smoothstep(1.57, 1.475, v.y);
    v.x += (pZone == 8 ? .014 : .005) * pK2 * w * sway;
    v.y += .004 * pK2 * w * bob;
  }
}
// A collar folded down: low round the back of the neck, its fall lying out
// over the shoulders and its points coming down to the lapels.
if (pFoldC) {
  vec2 cz = vec2(0., -.012), d = v.xz - cz;
  float t = clamp((v.y - 1.405) / .082, 0., 1.), ends = smoothstep(1.75, .7, abs(atan(d.x, d.y)));
  v.xz = cz + d * (1. + .3 * (1. - t) + .08 * ends);
  v.y = 1.398 + (v.y - 1.405) * .5 - .035 * ends * (1. - .4 * t);
}
// A scarf's knot: the wound cloth gathers into a lump in front where its
// ends come out.
if (pZone == 20) {
  float k = exp(-pow((v.x - .012) / .034, 2.)) * smoothstep(.02, .085, v.z);
  v += vec3(.004, -.011, .017) * k + normal * .006 * k;
}
// Winter layers swell the clothed body along its normals; what lies on
// them (a scarf, a hood, a collar, bags, a camera) moves out with them.
if (pBulk > 0.) {
  float sw = pZone == 1 ? smoothstep(pLook.x - .015, pLook.x + .015, position.y) : pZone == 2 ? .75 * smoothstep(pStyle.w - .012, pStyle.w + .008, position.y) : pZone == 10 ? (pStyle.y < 0. ? .55 : .15) : 0.;
  v += (pZone == 10 && pAux.y > .5 ? -normal : normal) * pBulk * sw;
  if (pZone == 20 || pZone == 29 || pZone == 30) {
    v.xz = vec2(0., -.012) + (v.xz - vec2(0., -.012)) * (1. + pBulk / (pZone == 29 ? .12 : .088));
    v.y += pBulk * .55;
  } else if (pZone == 21 || pZone == 28) v.z += pBulk;
  else if (pZone == 14) v.z -= pBulk;
  else if (pZone == 13) v.x += sign(v.x) * pBulk * .9;
}
if (pBone == 2) v = vec3(0., 1.5, 0.) + (v - vec3(0., 1.5, 0.)) * pBody.w;
// Fingers curl toward the palm as a relaxed hand's do, the little finger
// most, and close round a handle, a cup or a phone: each finger bends along
// an arc from its knuckle (the close figure's fingers each their own, the
// others' hands as one). The rest position (vPRest) stays straight, so the
// nails and creases keep their places.
vec3 pN0 = normal;
if (pZone == 17 && pFurl > 0.) {
  // Furling: each rib turns down about the top notch (.89 along the shaft)
  // toward the shaft, the cloth between the ribs tucking in further; the
  // canopy's normals turn with it.
  vec2 ax = vec2(-.175, .72);
  if (pAux.y > 0. && pAux.y < 1.5) {
    vec2 d = v.xy - ax;
    float rr = length(d), dz = .89 - v.z;
    vec2 dir = rr > 1e-5 ? d / rr : vec2(1., 0.);
    float rho = length(vec2(rr, dz)), phiO = atan(rr, max(dz, 1e-4));
    float phi = mix(phiO, (.045 + .035 * pAux.y) * (1. - .55 * sin(3.14159 * fract(pAux.x))), pFold);
    v.xy = ax + dir * rho * sin(phi);
    v.z = .89 - rho * cos(phi);
    float dl = phi - phiO, nr = dot(pN0.xy, dir), cd = cos(dl), sdl = sin(dl);
    vec2 nt = pN0.xy - dir * nr;
    pN0 = vec3(nt + dir * (nr * cd - pN0.z * sdl), nr * sdl + pN0.z * cd);
  }
  // Carried furled: held a hand's width down the shaft and swung down from
  // the hand, so it hangs tip first a little ahead of the arm.
  if (pTip > 0.) {
    v.z -= .2 * pTip;
    float th = 1.45 * pTip, ct = cos(th), st = sin(th);
    vec2 q = vec2(v.y - ax.y, v.z);
    v.yz = vec2(ax.y + q.x * ct - q.y * st, q.x * st + q.y * ct);
    pN0.yz = vec2(pN0.y * ct - pN0.z * st, pN0.y * st + pN0.z * ct);
  }
}
if (pZone == 3 && v.y < .752) {
  float sd = sign(v.x);
  bool grip = pCart || pCycle || (sd < 0. ? pItem != 0u || pUmb > .5 || ((pF3 >> 16u) & 3u) != 0u || pCase || pPhone : ((pFlags >> 15u) & 1u) == 1u);
  float curl = grip ? 1.7 : pRite ? .3 : .75 + .4 * fract(pL * 5.1 + sd * .3);
  float k = curl / .072 * (peopleLevel < .5 ? .85 + .15 * clamp(floor((.0384 - v.z) / .0173), 0., 3.) : .8);
  float a = k * (.752 - v.y), ca = cos(a), sa = sin(a), ox = v.x - sd * .172;
  v.xy = vec2(sd * .172 - sd * (1. - ca) / k + ox * ca, .752 - sa / k - sd * ox * sa);
  pN0.xy = vec2(pN0.x * ca + sd * pN0.y * sa, -sd * pN0.x * sa + pN0.y * ca);
}
// Feet: where each ankle is and how the foot is pitched.
vec4 fL, fR;
float pTilt, pLean, pHip;
vec3 oP;
mat3 Rp;
float pYaw = 0., pRoll = 0., pSway = 0., pHeadTurn = 0., pHeadDown = 0.;
float pc = cos(6.2831853 * pPhase), ps = sin(6.2831853 * pPhase);
// Where the head turns, from the crowd (ahead into a turn, at the walker,
// at a shop, at a friend).
// (pAct.x also carries, in steps of 2, how far a held hand has gone to its
// hold, 20 steps to the whole way; none: all the way, as remote rows.)
float pHoldQ = floor(pAct.x * .5 + .5), pHoldW = pHoldQ > .5 ? min(pHoldQ / 20., 1.) : 1.;
float pLookYaw = clamp(pAct.x - 2. * pHoldQ, -.75, .75);
// Talking: a friend in a group speaks now and then, with a hand.
float pTalk = abs(pParam - 4.) < .5 && !pRite ? smoothstep(.15, .75, sin(pT * .41 + pL * 30.)) : 0.;
// Standing still is never frozen. The weight moves from one leg to the
// other every few seconds, now and then onto both (pRest: 1 on the left
// leg, -1 on the right); the head turns to look about and holds; and in
// their own time a person puts their hands in their pockets, folds their
// arms or clasps them, straightens the collar or a strap, or looks at the
// time (pGest, eased in and out by pGenv). Each person keeps their own
// rhythm, from their look.
float pStand = pIdle * float(!pSit && !pCycle);
float pRest = 0., pLookAbout = 0., pGest = 1., pGenv = 0., pGive = 0.;
if (pStand > 0.) {
  float wp = pT / (4. + 5. * fract(pL * 3.9)) + pL * 11., wc = floor(wp);
  pRest = pStand * mix(pShift(wc - 1., pL), pShift(wc, pL), smoothstep(0., .16, fract(wp)));
  float hp = pT / (2.5 + 3. * fract(pL * 6.7)) + pL * 5., hc = floor(hp);
  pLookAbout = mix(pLookAt(pHash(hc - 1. + pL * 17.)), pLookAt(pHash(hc + pL * 17.)), smoothstep(0., .12, fract(hp)));
  float gl = 8. + 8. * fract(pL * 2.3), gp = pT / gl + pL * 3., gt = fract(gp) * gl;
  pGest = pHash(floor(gp) + pL * 13.);
  // A brief gesture lasts two or three seconds, a hold its whole while.
  pGenv = pGest > .55 && pGest < .73 ? smoothstep(.3, .9, gt) * smoothstep(3.3, 2.6, gt) : smoothstep(.3, 1.2, gt) * smoothstep(gl - .2, gl - 1.1, gt);
}
// Before the offertory box: a bow, the hands brought up and held together
// in prayer, a bow again (pBow how far down, pUp the hands up in front); no
// claps, as Sensō-ji is a Buddhist temple and clapping belongs at a Shinto
// shrine. At the incense burner:
// both hands waft the smoke toward the face, a few strokes at a time, then
// rest (pWaftK in a bout, pScoop the stroke from out over the bowl to the
// face).
float pBow = 0., pUp = 0., pWaftK = 0., pScoop = 0.;
if (pPray) {
  float t = pParam;
  pBow = smoothstep(1., 1.6, t) * smoothstep(2.8, 2.2, t) + smoothstep(9.3, 9.9, t) * smoothstep(11., 10.4, t);
  pUp = smoothstep(2.7, 3.2, t) * smoothstep(9.2, 8.7, t);
  pRest *= .3;
} else if (pWaft) {
  float b = mod(pParam + 9.5 * fract(pL * 7.3), 9.5);
  pWaftK = smoothstep(.2, .8, b) * smoothstep(6.6, 6., b);
  pScoop = .5 - .5 * cos(6.2832 * pParam / (1.3 + .3 * fract(pL * 3.1)));
  pRest *= .5;
}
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
  pHeadTurn = pLookYaw * .5;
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
  pHeadTurn = pParam == 3. ? pLookYaw : .5 * sin(pT * .19) * smoothstep(.1, .8, sin(pT * .07 + pLook.w * 9.)) + pLookYaw;
} else {
  fL = pFoot(pPhase, pS, pBeta, pWidthK, pWalk, pSpeed, pRun);
  fR = pFoot(fract(pPhase + .5), pS, pBeta, -pWidthK, pWalk, pSpeed, pRun);
  // Standing, the free leg eases: it steps a little forward and out, its
  // heel lifts and its knee bends.
  float freeL = max(-pRest, 0.), freeR = max(pRest, 0.);
  fL += vec4(.03, .022, .075, -.2) * freeL;
  fR += vec4(-.03, .022, .075, -.2) * freeR;
  // The body sways over the stance foot, each person by their own hips;
  // standing, it rides over the leg that bears the weight and balances.
  float pHeavy = smoothstep(1.02, 1.2, pBuild);
  pSway = .02 * pHipK * ps * pWalk * (1. - pRun) * (1. + .6 * max(pBuild - 1., 0.)) + pIdle * (.045 * pRest + .006 * sin(pT * .83 + pL * 20.) + .004 * sin(pT * 1.9 + pL * 7.));
  // The pelvis turns with the swing leg and drops on its side; a heavier
  // build rolls more over each step.
  pYaw = -(.065 + .045 * fract(pL * 2.71)) * pc * pWalk * (.7 + .3 * min(pSpeed, 1.6));
  pRoll = .05 * pHipK * (1. + .5 * pHeavy) * sin(6.2831853 * (pPhase + .06)) * pWalk * (1. - .5 * pRun) + pIdle * (.085 * pRest + .012 * sin(pT * .83 + pL * 20.));
  pTilt = .05 + .04 * pWalk + .08 * pRun;
  pLean = .03 + .045 * pWalk * min(pSpeed, 1.6) + .1 * pRun + .012 * sin(pT * 1.55) + pLook.z + pLeanK + pSlouch + (pCart ? .12 : 0.);
  // The stance legs hold the hips up as far as they reach: the body rises
  // over a straight leg and dips between steps. A springy walker's knees
  // give as each heel takes the weight, the body dropping into the step; a
  // flat one keeps the knees a little bent throughout.
  float Lm = .796;
  float cL = fL.y + sqrt(max(Lm * Lm - pow(fL.x - .085 - pSway, 2.) - fL.z * fL.z, 1e-4));
  float cR = fR.y + sqrt(max(Lm * Lm - pow(fR.x + .085 - pSway, 2.) - fR.z * fR.z, 1e-4));
  pHip = pSmin(.872 - .035 * pRun - .004 * pIdle * (1. + sin(pT * .42)) - .03 * max(.9 - pBounceK, 0.) * pWalk, pSmin(cL, cR, .03), .025);
  float d1 = fract(pPhase + .42) - .5, d2 = fract(pPhase + .92) - .5;
  pGive = (exp(-d1 * d1 / .0049) + exp(-d2 * d2 / .0049)) * pWalk * (1. - pRun);
  pHip -= .022 * pBounceK * pGive;
  pHip += .045 * pRun * max(0., -cos(12.566371 * pPhase));
  // A bow folds at the hips, which go back over the heels; at the burner
  // the body leans in to the smoke.
  pTilt += .12 * pBow;
  pLean += .5 * pBow + .05 * pUp + .15 * pWaftK;
  oP = vec3(pSway, pHip, -.035 * pBow);
  // Standing: a look about now and then.
  pHeadTurn = pLookYaw + (pParam < .5 && !pPhone ? pStand * pLookAbout : 0.);
}
Rp = pRy(pYaw) * pRz(pRoll) * pRx(pTilt);
if (pPhone || (pSit && abs(pParam - 1.) < .5)) pHeadDown = .45;
else if (pSit) pHeadDown = pParam == 3. ? -.19 + .06 * sin(pT * 4.) : .1;
if (pIdle > .5 && !pSit && pParam > .5 && pParam < 2.5) pHeadDown += .18;
pHeadDown += .045 * sin(pT * 4.3) * pTalk;
if (pStand > 0. && pParam < .5 && pGest > .65 && pGest < .73) pHeadDown += .32 * pGenv;
pHeadDown += .45 * pBow + .22 * pUp + .12 * pWaftK;
vec3 pivot = vec3(0., .88, 0.), pivotQ = pivot;
// How far the joints of this part bend, for the creases the fragment shader
// draws: the waist's forward lean; an arm's elbow and how far the upper arm
// swings forward; a leg's knee and how far the thigh comes forward.
vec2 pBendA = vec2(pLean + pTilt, pYaw);
mat3 Rb = Rp, Rq = Rp;
vec3 ob = oP, oq = oP;
float pW = pSkin.y;
if (pSit && pZone == 10) pW = .75 * (1. - smoothstep(0., .45, pSkin.w));
mat3 Rc = Rp * pRy(-pTwistK * pYaw) * pRz(-(pRockK + .7 * pStand) * pRoll) * pRx(pLean);
vec3 oC = Rp * vec3(0., .14, 0.) + oP;
if (pBone == 13) {
  // Carried on the ground with the walker (suitcase, walker): no bone.
  Rb = mat3(1.); ob = vec3(0.); pivot = vec3(0.); pW = 0.;
} else if (pBone >= 1 && pBone <= 6) {
  if (pBone == 1) { Rb = Rc; ob = oC; pivot = vec3(0., 1.02, 0.); }
  else if (pBone == 2) {
    float hPitch = -(pTilt + pLean) * .75 - .25 * pSlouch + pHeadDown + .022 * pGive;
    Rb = Rc * pRy(.85 * (pTwistK - 1.) * pYaw + pHeadTurn) * pRz(.8 * (pRockK + .7 * pStand - 1.) * pRoll) * pRx(hPitch);
    ob = Rc * vec3(0., .48, 0.) + oC;
    pivot = vec3(0., 1.5, 0.);
    Rq = Rc; oq = oC; pivotQ = vec3(0., 1.02, 0.);
  } else {
    float side = pBone <= 4 ? 1. : -1.;
    float lag = 6.2831853 * (pPhase - .05);
    float amp = (.27 + .12 * pRun) * pWalk * (.55 + .45 * min(pSpeed, 1.6)) * mix(1., .45, pKimono) * pSwingK;
    float swing = .04 - side * amp * cos(lag) + pIdle * .03 * sin(pT * .42 + side);
    float elbow = .14 + .24 * pElbowK + .6 * max(.04 - side * amp * cos(lag - .5), 0.) + .06 * pIdle + 1.25 * pRun;
    float abd = .085 + .03 * pBuild + 2.2 * pBulk - .3 * max(swing - .04, 0.) * pWalk, twist = 0.;
    bool stick = ((pF3 >> 16u) & 1u) == 1u, folded = ((pF3 >> 17u) & 1u) == 1u, handBag = ((pFlags >> 15u) & 1u) == 1u;
    // Clear of a skirt, a dress or a coat.
    if (((pFlags >> 10u) & 1u) == 1u) abd += .04 + .22 * pLook.y;
    // In a kimono the hands rest together in front.
    if (pKimono > .5) { swing = .2 + .3 * (swing - .04); elbow = 1.2; abd = .16; twist = .55; }
    if (pCycle) { swing = .95; elbow = .3; abd = .17; twist = 0.; }
    // Seated: forearms on the thighs, or a phone held up.
    if (pSit) { swing = .46; elbow = .95; abd = .1; twist = .12; if (side < 0. && abs(pParam - 1.) < .5) { swing = .5; elbow = 1.75; abd = .16; twist = 0.; } }
    if (pSit && side < 0. && pItem == 2u && pParam != 1.) {
      // Keep the drink upright and lift it in greeting.
      swing = pParam == 3. ? .48 : .27;
      elbow = 1.46 - swing;
      abd = .18;
    }
    if (side < 0. && pPhone) { swing = .42; elbow = 1.8; abd = .16; }
    if (side < 0. && pUmb > .5 && !pSit) { swing = mix(.36, swing, pLower); elbow = mix(1.42, elbow, pLower); abd = mix(.12, abd, pLower); }
    if (side > 0. && pIdle > .5 && !pSit && pParam > 1.5 && pParam < 2.5 && !handBag) { swing = .25; elbow = 1.6; abd = .2; }
    // A shopping bag weighs the arm down and out; a cup is carried in front
    // with the forearm level, hardly swinging.
    bool carry = side < 0. && pItem != 0u && !pSit && !pCycle;
    if (carry && pItem == 1u) { swing = .04 + .55 * (swing - .04); elbow *= .6; abd += .05; }
    if (carry && pItem == 2u) { swing = .1 + .15 * (swing - .04) + .03 * sin(pT * .5); elbow = 1.45; abd = .1; twist = .12; }
    // A stick: the hand stays low and close, the stick follows the other foot.
    if (side < 0. && stick && !pSit) { swing = .06 + .1 * (swing - .04); elbow = .3; abd = .16 + 2.2 * pBulk; }
    // Talking with a hand.
    if (side < 0. && pTalk > 0. && !pPhone && pUmb < .5 && !stick && !folded && !carry) {
      float k = pTalk * (1. - .4 * pWalk);
      swing = mix(swing, .32 + .1 * sin(pT * 2.3), k);
      elbow = mix(elbow, 1.05 + .3 * sin(pT * 3.7 + 1.), k);
      abd = mix(abd, .2 + .06 * sin(pT * 1.7), k);
      twist = mix(twist, .35, k);
    }
    mat3 Ru = Rc * pRz(side * abd) * pRx(-swing) * pRy(-side * twist), Rf = Ru * pRx(-elbow);
    vec3 sh = vec3(side * .175 * pShoulder, 1.375 + .01 * pBulk / .03, -.01 + .15 * pSlouch);
    vec3 oS = Rc * (sh - vec3(0., 1.02, 0.)) + oC;
    // Hands that reach for something: a walker's handlebar, a suitcase's
    // handle, a child's (or a parent's) hand, the coat's pockets, the other
    // arm (folded) or each other behind the back.
    bool hold = abs(pAct.y) > .01 && side * pAct.y > 0. && !pRite;
    bool free = !hold && !pCart && !pCycle && !pSit && pKimono < .5 && pRun < .5 && pTalk * float(side < 0.) < .1 &&
      (side > 0. ? !handBag && pParam < 1.5 : !pPhone && pUmb < .5 && !stick && !folded && !pCase && !carry);
    // Standing, the hands change what they do now and then (pGest): into
    // the pockets, arms folded (behind the back with a stoop) or clasped in
    // front, a hand to the collar, the wrist up to read the time; each eased
    // in from the hanging arm and back. Walking, some hold their bag's strap
    // or both straps of a backpack.
    bool standing = pIdle > .5 && !pSit && !pCycle && pParam < .5;
    float idleArm = standing ? pGest : fract(pL * 17.3);
    bool pockets = ((pF3 >> 10u) & 1u) == 1u, mirror = (pFlags & (1u << 20u)) != 0u;
    bool strap = pWalk > .5 && fract(pL * 41.7) < .4;
    vec3 tgt = vec3(0.), pole = vec3(side * .45, -.2, -1.);
    bool ik = true, ease = standing;
    if (pRite) {
      // At prayer the hands come to the front of the thighs for a bow, up
      // to the chest to be held together, palm to palm; at the
      // burner they scoop the smoke from over the bowl toward the face.
      vec3 thigh = vec3(side * mix(.16, .045, pFem), .73, mix(.05, .13, pFem) + pBulk), chest = Rc * (vec3(side * .012, 1.25, .22 + 1.2 * pBulk) - vec3(0., 1.02, 0.)) + oC;
      vec3 waft = Rc * (vec3(side * (.09 + .03 * pScoop), 1.16 + .24 * pScoop, .5 - .25 * pScoop + pBulk) - vec3(0., 1.02, 0.)) + oC;
      float w = pPray ? smoothstep(.4, 1., pParam) * smoothstep(11.8, 11.2, pParam) : pWaftK;
      tgt = mix(oS - Ru[1] * .3 - Rf[1] * .315, pPray ? mix(thigh, chest, pUp) : waft, w);
      pole = vec3(side * (pPray ? .45 : .6), -1., pPray ? -.05 - .35 * (1. - pUp) : -.2);
      ease = false;
      if (w < .01) ik = false;
    }
    else if (pCart) { tgt = vec3(side * .17, .86, .3); pole = vec3(side * .7, -.4, -1.); ease = false; }
    else if (pCase && side < 0.) { tgt = vec3(-.25, .767, -.248); ease = false; }
    else if (hold) { tgt = mix(oS - Ru[1] * .3 - Rf[1] * .315, pAct.yzw, pHoldW); ease = false; }
    else if (free && (pockets || (standing && idleArm < .3 && pOuter != 0u))) {
      tgt = Rp * (vec3(side * (.13 + .6 * pBulk), .9, .075 + 1.2 * pBulk) - vec3(0., .88, 0.)) + oP;
      pole = vec3(side * .35, -.2, -1.);
      ease = ease && !pockets;
    } else if (free && standing && idleArm >= .3 && idleArm < .42 && pLook.z < .05) {
      tgt = Rc * (vec3(-side * .1, 1.1 - .015 * side, .135 + pBulk) - vec3(0., 1.02, 0.)) + oC;
      pole = vec3(side * .8, -1., .1);
    } else if (free && standing && idleArm >= .3 && idleArm < .42) {
      tgt = Rp * (vec3(side * .035, .97, -.14 - pBulk) - vec3(0., .88, 0.)) + oP;
      pole = vec3(side, -.3, .4);
    } else if (free && standing && idleArm >= .42 && idleArm < .55) {
      tgt = Rp * (vec3(side * .03, .935, .125 + 1.3 * pBulk) - vec3(0., .88, 0.)) + oP;
      pole = vec3(side * .5, -.3, -1.);
    } else if (free && standing && idleArm >= .55 && idleArm < .65 && side < 0.) {
      tgt = Rc * (vec3(.06, 1.325 + .01 * sin(pT * 5.3), .115 + 1.2 * pBulk) - vec3(0., 1.02, 0.)) + oC;
      pole = vec3(side * .8, -1., .2);
    } else if (free && standing && idleArm >= .65 && idleArm < .73 && side > 0.) {
      tgt = Rc * (vec3(.03, 1.14, .27 + pBulk) - vec3(0., 1.02, 0.)) + oC;
      pole = vec3(side * .9, -1., -.1);
    } else if (free && strap && ((pFlags >> 13u) & 1u) == 1u && side == (mirror ? 1. : -1.)) {
      tgt = Rc * (vec3(mirror ? -.02 : .02, 1.18, .12 + 1.2 * pBulk) - vec3(0., 1.02, 0.)) + oC;
      pole = vec3(side * .6, -1., -.3);
    } else if (free && strap && fract(pL * 41.7) < .3 && ((pFlags >> 14u) & 1u) == 1u) {
      tgt = Rc * (vec3(side * .085, 1.25, .115 + 1.2 * pBulk) - vec3(0., 1.02, 0.)) + oC;
      pole = vec3(side * .7, -1., -.2);
    } else ik = false;
    // Each eases from the hanging arm, and back to it as a person starts or
    // stops (gestures fade out as the walk sets in, a strap is taken once
    // under way), so no hand jumps.
    float k = ease ? pGenv * smoothstep(.5, .8, pIdle) : strap && ik && !hold && !pCart && !(pCase && side < 0.) && !(free && pockets) ? smoothstep(.5, .8, pWalk) : 1.;
    if (ik && k < .01) ik = false;
    else if (ik && k < 1.) tgt = mix(oS - Ru[1] * .3 - Rf[1] * .315, tgt, k);
    if (ik) pArm(oS, tgt, Rc * normalize(pole), Ru, Rf);
    vec3 pUa = transpose(Rc) * -Ru[1];
    pBendA = vec2(acos(clamp(dot(Ru[1], Rf[1]), -1., 1.)), atan(pUa.z, -pUa.y));
    if (pBone == 3 || pBone == 5) { Rb = Ru; ob = oS; pivot = sh; Rq = Rc; oq = oC; pivotQ = vec3(0., 1.02, 0.); }
    else {
      Rb = Rf;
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
  vec3 pUl = transpose(Rp) * -Rt[1];
  pBendA = vec2(acos(clamp(dot(Rt[1], Rs[1]), -1., 1.)), atan(pUl.z, -pUl.y));
  if (pBone == 7 || pBone == 10) { Rb = Rt; ob = h; pivot = hipR; }
  else if (pBone == 8 || pBone == 11) { Rb = Rs; ob = knee; pivot = hipR - vec3(0., .4, 0.); Rq = Rt; oq = h; pivotQ = hipR; }
  else {
    Rb = pRy(side * pToe) * pRx(-f.w);
    ob = ankle;
    pivot = vec3(side * .085, .08, 0.);
    Rq = Rs; oq = knee; pivotQ = hipR - vec3(0., .4, 0.);
  }
}
vec3 pLocal = mix(Rb * (v - pivot) + ob, Rq * (v - pivotQ) + oq, pW);
vec3 pNl = normalize(mix(Rb * pN0, Rq * pN0, pW));
if (pZone == 24) {
  // The stick: from the hand down to its tip, which is set down with the
  // other foot and lifted as it steps; the crook curls forward over the hand.
  vec3 hand = Rb * vec3(0., -.305, .015) + ob;
  vec3 tip = vec3(-.31, max(fL.y - .08, 0.) * .7, fL.z + .16);
  float t = position.y;
  if (t < 1.5) { pLocal = mix(tip, hand, t) + vec3(position.x, 0., position.z); pNl = normalize(vec3(position.x, 0., position.z)); }
  else { pLocal = hand + (t < 2.5 ? vec3(0., .03, -.012) : t < 3.5 ? vec3(0., .048, .03) : vec3(0., .034, .078)) + vec3(position.x, position.z, 0.); pNl = normalize(vec3(position.x, position.z, 0.)); }
}
if (pZone == 15 && !pCycle && !pSit) {
  // A tote hangs from the hand, upright with the hips, and swings a little
  // behind the arm.
  vec3 G = vec3(.19, .735, 0.);
  float bs = -.5 * (.27 + .12 * pRun) * pWalk * (.55 + .45 * min(pSpeed, 1.6)) * pSwingK * .5 * cos(6.2831853 * (pPhase - .17));
  mat3 Rh = Rp * pRx(-bs) * pRz(.05);
  pLocal = Rb * (G - pivot) + ob + Rh * (v - G);
  pNl = Rh * normal;
}
if (pZone == 31 && pSit) {
  // Set down on the seat against the right hip, upright, its handles up.
  pLocal = v + vec3(-.04, pExtra.w / pHs - .32, -.44 / pHs);
  pNl = normal;
} else if (pZone == 31) {
  // The shopping bag hangs from the grip, upright with the hips, and swings
  // a little behind the arm, its foot clear of the leg.
  vec3 G = vec3(-.168, .712, 0.);
  float bs = .5 * (.27 + .12 * pRun) * pWalk * (.55 + .45 * min(pSpeed, 1.6)) * pSwingK * .55 * cos(6.2831853 * (pPhase - .17));
  mat3 Rh = Rp * pRx(-bs) * pRz(-.05);
  pLocal = Rb * (G - pivot) + ob + Rh * (v - G);
  pNl = Rh * normal;
}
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
    // A long coat's front panel, where it parts, drapes over its own leg
    // alone.
    float wk = pPart && (k == 0) != (pAux.x > 0.) ? 1. - smoothstep(.4, .75, abs(pAux.x)) : 1.;
    req = max(req, r0 + (dot(q.xz - cY.xz, dir) + rl + .024 + pBulk * .5 - r0) * wk);
  }
  pLocal.xz = cY.xz + dir * (r0 + max(req - r0, 0.) * smoothstep(1., .84, v.y));
  if (pPart) {
    // So the fronts part below the last button as the knee steps through
    // (an unbuttoned coat's hang a hand apart), the gap over the leading
    // leg.
    float u = pSkin.w, st = clamp((fL.z - fR.z) * 2.2, -1., 1.), sd = sign(pAux.x);
    float gap = (((pF3 >> 2u) & 3u) == 2u ? .022 + .03 * u : 0.) + smoothstep(.2, .9, u) * .03 * pWalk * abs(st);
    pLocal += Rp * vec3(sd * gap * smoothstep(.55, 1., abs(pAux.x)) * (1. + .5 * st * sd), 0., 0.);
  }
}
if (pStruck) {
  float t = pGait.w;
  float lift = smoothstep(1.08,1.55,pLocal.y);
  // Shoulder recoil precedes the hips. Bend both knees on landing.
  pLocal.z -= lift*.115*t;
  pLocal.y -= t*.095*smoothstep(.12,.86,pLocal.y);
  pLocal.z += .12*sin(pFall)*max(0.,1.-abs(pLocal.y-.47)*2.35);
  float ca=cos(pFall), sa=sin(pFall);
  mat2 tumble=mat2(ca,-sa,sa,ca);
  pLocal.yz=tumble*pLocal.yz;
  pNl.yz=tumble*pNl.yz;
  pLocal.y+=sa*.215;
}
float pCh = cos(pMove.w), pSh = sin(pMove.w);
// The sun in the head's own frame, for the shadows its forms cast on the
// face and the neck (no person draws into the shadow map).
// (Only the skin shades itself.)
vPSun = pZone != 0 ? vec3(0.) : transpose(Rb) * vec3(-pCh * peopleSun.x - pSh * peopleSun.z, peopleSun.y, pSh * peopleSun.x - pCh * peopleSun.z);
// Hair has no use for the sun there: the slot carries the strands' way in
// the world, root to tip, for the highlights that run across them. Hair
// falls away from its parting over the head's surface (to either side on
// top, down the sides and the back, forward into a fringe) and hangs.
if ((pZone >= 6 && pZone <= 9) || pZone == 19) {
  float px = ((pF2v >> ${PEOPLE_F2.partMiddle}u) & 1u) == 1u ? 0. : ((pF2v >> ${PEOPLE_F2.partRight}u) & 1u) == 1u ? -.021 : .021;
  vec3 d = position - vec3(px, 1.712, position.z * .6 - .02), t0 = d - pN0 * dot(pN0, d);
  t0 = dot(t0, t0) > 1e-8 ? normalize(t0) : vec3(0., 0., -1.);
  vec3 tl = mix(Rb * t0, Rq * t0, pW);
  vPSun = vec3(-pCh * tl.x + pSh * tl.z, tl.y, -pSh * tl.x - pCh * tl.z);
}
vec3 pWorld = pMove.xyz + vec3(-pCh * pLocal.x + pSh * pLocal.z, pLocal.y, -pSh * pLocal.x - pCh * pLocal.z) * pHs;
// A drop from a wet umbrella's rib tip: it swells there, lets go and falls,
// a streak as long as it moves in a thirtieth of a second, turned to face
// the eye; none in the dry, and none on a seat.
if (pZone == 17 && pAux.y > 1.5) {
  float per = .7 + .9 * fract(pAux.z * 7.3 + pL * 3.1), t = fract(pT / per + pAux.z) * per;
  if (peopleWet < .5 || pSit || t > .5 || pFurl > .12) { gl_Position = vec4(0., 0., -2., 1.); return; }
  float fall = 4.9 * t * t, len = .006 + .33 * t;
  vec3 side = cross(vec3(0., 1., 0.), cameraPosition - pWorld);
  side = side / max(length(side), 1e-4) * (.0008 + .0004 * distance(cameraPosition, pWorld));
  pWorld += side * pAux.x - vec3(0., fall + len * (pAux.y - 2.), 0.);
  // Turned to the eye (and a little up, to the lamps), in the body's frame.
  vec3 nw = normalize(normalize(cameraPosition - pWorld) + vec3(0., .5, 0.));
  pNl = vec3(-pCh * nw.x - pSh * nw.z, nw.y, pSh * nw.x - pCh * nw.z);
}
vec3 objectNormal = vec3(-pCh * pNl.x + pSh * pNl.z, pNl.y, -pSh * pNl.x - pCh * pNl.z);
// Colours either side of a hem: A below, B above (vPInfo.x is how far
// above the hem the vertex is, in metres of the body).
vec3 cSkin = pLin(pColA.x), cHair = pLin(pColA.y), cTop = pLin(pColA.z), cBot = pLin(pColA.w);
vec3 cShoe = pLin(pColB.x), cBag = pLin(pColB.y), cAcc = pLin(pColB.z), cLeg = pLin(pColB.w);
// The person's own skin: a little pinker or more olive, lighter or darker;
// and darker than its paint as a whole: skin reflects a third of the light
// or less, where the palette's tones, lit like cloth, made pale masks of
// faces next to a white shirt.
cSkin *= mix(vec3(1.035, .985, .96), vec3(.975, 1., 1.03), fract(pL * 5.3)) * (.95 + .1 * fract(pL * 3.7)) * vec3(.75, .735, .745);
cSkin = mix(vec3(dot(cSkin, vec3(.2126, .7152, .0722))), cSkin, .88);
vec3 cInner = pLin(pWear.x), cScarf = pLin(pWear.y), cHat = pLin(pWear.z);
vec3 A = cSkin, Bc = cSkin, C = cBag;
float split = 1., rough = .82;
if (pZone == 0) { Bc = cHair; split = -1.; rough = .56; }
else if (pZone == 1) { A = cBot; Bc = cTop; split = position.y - pLook.x; C = pKimono > .5 ? cAcc : cBag; }
else if (pZone == 2) { Bc = cTop; split = position.y - pStyle.w; }
else if (pZone == 3) { rough = .6; if (((pF3 >> 7u) & 1u) == 1u) { A = Bc = abs(pFem - .15) < .01 ? cHat : vec3(.016, .014, .013); rough = .5; } }
else if (pZone == 4) { A = cLeg; Bc = cBot; split = position.y - pStyle.z; }
else if (pZone == 5) { A = mix(cShoe, vec3(.8), step(.45, dot(cShoe, vec3(.33)))) * .9; Bc = cShoe; split = position.y - .016; rough = .55; }
else if (pZone == 6 || (pZone >= 7 && pZone <= 9) || pZone == 19) { A = Bc = cHair; C = cSkin; rough = .5; }
else if (pZone == 10) {
  A = Bc = pStyle.y < 0. ? cTop : cAcc; C = cBot; split = pStyle.y < 0. ? 1. : -1.;
  // A coat's lining: smooth, a shade darker than the cloth.
  if (pAux.y > .5) { A = Bc = mix(cTop, vec3(dot(cTop, vec3(.3, .55, .15))), .35) * .5 + vec3(.005, .004, .003); rough = .42; }
}
else if (pZone == 11) A = Bc = cTop;
else if (pZone == 12) A = Bc = cAcc;
else if (pZone >= 13 && pZone <= 15) { A = Bc = cBag; rough = .6; }
else if (pZone == 16) { A = Bc = vec3(.012); rough = .25; }
else if (pZone == 17) { uint uc = (uint(pExtra.x + .5) >> ${PEOPLE_F2.umbrella}u) & 7u; A = vec3(.03); Bc = uc == 0u ? cAcc : pUmbrella(uc); split = position.z - .6; rough = .6; }
else if (pZone == 18) A = Bc = cAcc;
else if (pZone == 20 || pZone == 21) { A = Bc = cScarf; rough = .95; }
else if (pZone == 22 || pZone == 23) { A = Bc = cHat; rough = .95; }
else if (pZone == 24) { A = Bc = fract(pL * 11.) < .5 ? vec3(.33, .34, .36) : vec3(.03, .022, .016); rough = .4; }
else if (pZone == 25) { A = cAcc; Bc = vec3(.025); split = position.y - .64; rough = .5; }
else if (pZone == 26) { A = Bc = position.y < .072 ? vec3(.02) : position.z > -.5 ? vec3(.3, .31, .33) : cBag; rough = .4; }
else if (pZone == 27) { bool fr = abs(position.x) > .185 || position.y > .69 || position.y < .34; A = Bc = fr ? (position.y < .13 ? vec3(.02) : vec3(.42, .44, .46)) : cBag; rough = fr ? .35 : .85; }
else if (pZone == 28) { A = Bc = vec3(.018); rough = .4; }
else if (pZone == 29 || pZone == 30) A = Bc = cTop;
else if (pZone == 31) {
  // Kraft paper with twisted paper handles, or a white, black or coloured
  // shop's bag with cord handles and a printed mark.
  float k = fract(pL * 9.1);
  A = k < .38 ? vec3(.42, .22, .095) : k < .66 ? vec3(.8, .79, .75) : k < .8 ? vec3(.017, .017, .019) : k < .9 ? vec3(.3, .035, .03) : vec3(.03, .05, .13);
  Bc = k < .38 ? A * .8 : k < .66 ? (fract(pL * 3.3) < .5 ? vec3(.02) : vec3(.7)) : A * 1.3;
  C = k < .38 ? A * .4 : k < .66 ? (fract(pL * 2.1) < .5 ? vec3(.25, .02, .02) : vec3(.02, .04, .1)) : k < .8 ? vec3(.6, .58, .52) : vec3(.8, .76, .62);
  split = pAux.x - .5; rough = .85;
}
else if (pZone == 32) { A = vec3(.8, .78, .74); Bc = fract(pL * 4.7) < .5 ? vec3(.02) : vec3(.76); C = vec3(.3, .17, .085); split = pAux.y - .85; rough = .5; }
else if (pZone == 33) {
  float k = fract(pL * 6.3);
  A = Bc = k < .3 ? vec3(.45, .05, .04) : k < .5 ? vec3(.7, .58, .36) : k < .7 ? vec3(.05, .12, .3) : k < .85 ? vec3(.82, .8, .75) : vec3(.1, .25, .12);
  C = k < .5 || k > .85 ? vec3(.8, .78, .7) : vec3(.4, .04, .03);
  rough = .5;
}
// The neckline, across the band between the neck's lowest ring and the
// top's highest: both rings carry the skin's colour as A and the top's as
// B, and the hem's split changes sign half way across, where the zone
// does, so the top's edge is one clean line. (Mixed with the hair's colour
// and the trousers', the band came out as a broad brown collar of skin
// with a string of dark beads round its edge.)
if (pZone == 0 && position.y < 1.445) Bc = cTop;
if (pZone == 1 && position.y > 1.42) { A = cSkin; split = 1.; }
vPColA = A;
vPColB = Bc;
vPColC = C;
vPInner = cInner;
vPInfo = vec4(split, float(pZone), pSkin.w, length(pMove.xz - cameraPosition.xz));
vPRest = position;
vPSite = pWorld;
vPRough = rough;
// (Its fraction carries the person's look, for the rhythm of their blinks.)
vPFlags = float((pFlags >> 20u) * 4u + (pFlags & 3u)) + .45 * fract(pL);
// Clothes on the body take the joints' bend where hair takes its strands.
// Skin has no strand UVs. Carry the glance there without another
// varying or texture. Each eye uses the sign of its own face coordinate.
vPHair = pZone == 0 ? vec2(pLookYaw,pHeadDown) : pZone == 1 || pZone == 2 || pZone == 4 ? pBendA : pZone == 10 ? vec2(pAux.x, pAux.y + (pPart ? 2. : 0.)) : pAux.xy;
vPX = vec4(pExtra.x, pFem, pAux.z, pWear.w);
`;
// Helpers of the figure's vertex shader.
const peopleVertexFunctions = `
vec3 pUmbrella(uint i) {
  ${PEOPLE_UMBRELLAS.map(([h], i) => `if (i == ${i + 1}u) return pLin(${parseInt(h.slice(1), 16)}.);`).join('\n  ')}
  return vec3(.03);
}
attribute vec4 pSkin;
attribute vec4 pAux;
attribute vec4 pMove;
attribute vec4 pGait;
attribute vec4 pBody;
attribute vec4 pStyle;
attribute vec4 pLook;
attribute vec4 pColA;
attribute vec4 pColB;
attribute vec4 pExtra;
attribute vec4 pWear;
attribute vec4 pAct;
varying vec3 vPColA;
varying vec3 vPColB;
varying vec3 vPColC;
varying vec3 vPInner;
varying vec4 vPInfo;
varying vec3 vPRest;
varying vec3 vPSite;
varying float vPRough;
// The flags ride flat: interpolated, a value near 2^22 (a turned-up collar's
// bit) came out a little off at some pixels and flipped the low bits, the
// outer layer's fabric among them, in a dotted pattern over dark coats.
flat varying float vPFlags;
varying vec2 vPHair;
flat varying vec4 vPX;
varying vec3 vPSun;
uniform vec3 peopleSun;
float pHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// The leg a standing person rests on in their c-th while: the other one each
// time, now and then both (pRest).
float pShift(float c, float l) { float h = pHash(c + l * 31.); return (mod(c, 2.) < .5 ? 1. : -1.) * (h < .2 ? .15 : .65 + .35 * h); }
// Where a standing person looks in a while: ahead, or off to a side.
float pLookAt(float h) { return h < .4 ? 0. : (h - .7) * 2.; }
float pSmin(float a, float b, float k) {
  float h = clamp(.5 + .5 * (b - a) / k, 0., 1.);
  return mix(b, a, h) - k * h * (1. - h);
}
// The ankle (xyz) and the foot's pitch, toe up positive (w), for a leg at
// phase p of its cycle: heel strike at 0, the foot flat, the heel rising to
// toe-off at beta, then the swing. S is the stride (both steps); side is
// +-1 times the person's own width of step.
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
// Two-bone arm from the shoulder s to a target t for the middle of the
// hand: the upper arm (0.3) and the forearm to the hand (0.315), the elbow
// toward pole. Gives each bone's rotation, as the arm's own swing would.
void pArm(vec3 s, vec3 t, vec3 pole, out mat3 Ru, out mat3 Rf) {
  vec3 d = t - s;
  float L = clamp(length(d), .08, .612);
  vec3 dn = d / max(length(d), 1e-4);
  vec3 pp = pole - dn * dot(pole, dn);
  pp = dot(pp, pp) > 1e-8 ? normalize(pp) : vec3(0., 0., -1.);
  float ca = clamp((.09 + L * L - .099225) / (.6 * L), -1., 1.);
  float sa = sqrt(max(1. - ca * ca, 0.));
  vec3 u1 = dn * ca + pp * sa;
  vec3 z1 = dn * sa - pp * ca;
  Ru = mat3(cross(-u1, z1), -u1, z1);
  Rf = Ru * pRx(-acos(clamp((L * L - .189225) / .189, -1., 1.)));
}
`;
// Declarations of the figure's fragment shader: its varyings, the strand
// sheet, the weights the lighting reads (skin, hair and the strand's
// direction, cloth's sheen, how strongly a surface reflects head on and at
// a grazing angle) and relief from a height (three's bump mapping, by
// screen derivatives).
const peopleFragmentHead = `
varying vec3 vPColA;
varying vec3 vPColB;
varying vec3 vPColC;
varying vec3 vPInner;
varying vec4 vPInfo;
varying vec3 vPRest;
varying vec3 vPSite;
varying float vPRough;
flat varying float vPFlags;
varying vec2 vPHair;
flat varying vec4 vPX;
uniform vec4 peopleLod;
uniform sampler2D peopleStrands;
varying vec3 vPSun;
uniform vec3 peopleSun;
const float pFloor = 0.;
float pSkinW = 0., pHairW = 0., pHairS = 1., pHairThin = 0., pSheen = 0., pSpec = 1., pF90 = 1.;
// The hair's strand direction (view space), each strand's own shift of its
// highlights, the strength and sharpness of the white band.
vec3 pHairT = vec3(0., 1., 0.);
float pHairShift = 0., pHairR = .085, pHairE = 80.;
// The sun as the head's own forms let it through (pSelf, from the shadows
// the nose, the brows and the jaw cast in the head's frame), the sky as the
// face's hollows let it in (pCav), light through the ears (pTrans), and the
// sun's direction in the view, to know it among the lights.
float pSelf = 1., pCav = 1., pTrans = 0.;
vec3 pSunV = vec3(0., 1., 0.);
// Rain (at night): 1 while it falls; and the time, for the drops.
uniform float peopleWet;
uniform float peopleTime;
// Skin's oily sheen, a second, sharper lobe over its own (forehead, nose,
// cheekbones and chin most), broken by its pores.
float pOil = 0.;
// How much light passes a capsule from a to b of radius rad on its way
// from ro along rd (1 when ro lies on it).
float pCap(vec3 ro, vec3 rd, vec3 a, vec3 b, float rad) {
  vec3 ab = b - a, w = ro - a;
  float cc = dot(ab, ab), ee = dot(ab, w);
  if (length(w - ab * clamp(ee / cc, 0., 1.)) < rad * 1.35) return 1.;
  float bb = dot(rd, ab), dd = dot(rd, w);
  float s = clamp((ee - bb * dd) / max(cc - bb * bb, 1e-9), 0., 1.);
  float t = max(s * bb - dd, 0.);
  return smoothstep(rad * .4, rad * 1.6, length(w + rd * t - ab * s));
}
// The same past an ellipsoid round c with radii rad.
float pEll(vec3 ro, vec3 rd, vec3 c, vec3 rad) {
  vec3 o = (ro - c) / rad, d = rd / rad;
  float t = max(-dot(o, d) / dot(d, d), 0.);
  return smoothstep(.86, 1.1, length(o + d * t));
}
// A soft value noise, for cloth's mottle and wear.
float pNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  float n = dot(i, vec3(1., 57., 113.));
  vec4 a = fract(sin(mod(vec4(n, n + 1., n + 57., n + 58.), 6283.1853)) * 43758.5453);
  vec4 b = fract(sin(mod(vec4(n + 113., n + 114., n + 170., n + 171.), 6283.1853)) * 43758.5453);
  vec4 m = mix(a, b, f.z);
  vec2 k = mix(m.xz, m.yw, f.x);
  return mix(k.x, k.y, f.y);
}
vec3 pPerturb(vec3 p, vec3 n, vec2 dH, float fd) {
  // Mikkelsen's surface gradient with unnormalised screen derivatives, so a
  // height in metres gives the same relief at any distance.
  vec3 sx = dFdx(p), sy = dFdy(p);
  // No relief on a figure is steeper than 45 degrees. A steeper slope comes
  // from a 2 x 2 pixel block that straddles a triangle's edge, and it flipped
  // the normal there: white specks on glossy cloth such as a down jacket.
  vec2 lim = vec2(length(sx), length(sy));
  dH = clamp(dH, -lim, lim);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * fd;
  vec3 m = abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2);
  float l = dot(m, m);
  return l > 1e-26 ? m * inversesqrt(l) : n;
}
// The pixel's footprint on the body in metres (set per pixel): details are
// drawn at their true size and fade into their average as they shrink, so
// nothing shimmers far off.
float pPx = .001;
// Relief known by its slope along the body's height (the down jacket's
// baffles): its screen gradient is the slope times the screen derivatives
// of the rest height, which are smooth, where the derivatives of a height
// come in 2 x 2 pixel blocks that glossy cloth shows up as a checker.
vec2 pDy = vec2(0.), pBumpG = vec2(0.);
// A line of half width w at distance d, kept at its true weight as it
// narrows below a pixel: it neither shimmers nor vanishes with distance.
float pLine(float d, float w) {
  float h = max(w, pPx * .6);
  return (1. - smoothstep(h - pPx * .5, h + pPx * .5, abs(d))) * min(1., w / h);
}
// How much of a pattern of this period shows: all while a period spans
// three and a half pixels, none at two.
float pRes(float period) { return smoothstep(2., 3.5, period / pPx); }
// A row of stitches d away, a along it: dashes of thread that merge into a
// fine line as they shrink.
float pStitch(float d, float a) { return pLine(d, .00045) * mix(.6, step(.36, fract(a / .0034)), pRes(.0034)); }
// A seam d away: x the shade of its groove, y its relief (the allowances
// under the cloth raise it either side), z a row of top stitches off away.
vec3 pSeam(float d, float a, float off) {
  float g = pLine(d, .00065);
  float ridge = (smoothstep(.007, .0022, abs(d)) - smoothstep(.0016, .0005, abs(d))) * pRes(.007);
  return vec3(g, .00055 * ridge - .0004 * g * pRes(.003), off > 0. ? pStitch(abs(d) - off, a) : 0.);
}
void pSew(inout vec3 col, inout float bump, vec3 s, vec3 thread) {
  col *= 1. - .45 * s.x;
  bump += s.y;
  col = mix(col, thread, .6 * s.z);
}
// A button r across at d from its middle: a domed disc, its rim catching
// the light, four holes close by. x its cover, y its relief.
vec2 pButton(vec2 d, float r) {
  float l = length(d), c = 1. - smoothstep(r - pPx * .7, r + pPx * .7, l);
  float holes = smoothstep(.0011, .0006, length(abs(d) - r * .28)) * pRes(r);
  return vec2(c, c * (.0012 * (1. - l * l / (r * r)) + .0005 * smoothstep(r * .55, r * .85, l)) - .0008 * holes * c);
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
pPx = max(length(dFdx(r)), length(dFdy(r))) + 1e-5;
pDy = vec2(dFdx(r.y), dFdy(r.y));
float pAo = vPInfo.z;
float pRough = vPRough;
uint pF2 = uint(vPX.x + .5), pF3 = uint(vPX.w + .5);
uint pOuter = pF3 & 3u, pFront = (pF3 >> 2u) & 3u;
float pFem = vPX.y;
float pBump = 0., pAlpha = 1., pOpen = 0.;
// How wet the rain makes a person's things: under an umbrella they stay
// dry.
float pWetK = peopleWet * (((pF2 >> ${PEOPLE_F2.umbrella}u) & 7u) != 0u ? 0. : 1.);
float pNear = 1. - smoothstep(4., 11., vPInfo.w);
vec2 pHst0 = dFdx(vPHair), pHst1 = dFdy(vPHair);
pSunV = normalize(mat3(viewMatrix) * peopleSun);
// Cloth unless said otherwise: it hardly reflects, least of all at a
// grazing angle, and its fibres catch the light toward its edges.
pSpec = .45; pF90 = .4; pSheen = .3;
if (pZ == 10) pAo = 1. - .25 * smoothstep(.85, 1., vPInfo.z);
// A long coat's lining (the skirt's strand slot y odd), in the coat's
// shade; and whether its fronts part (y from 2 up), as they do near by.
bool pLining = pZ == 10 && mod(vPHair.y + .25, 2.) > 1., pParted = pZ == 10 && vPHair.y > 1.5;
if (pLining) { pAo *= .6; pSpec = .8; pF90 = .7; pSheen = .1; }
if (pZ == 0) {
  pSkinW = 1.;
  pRough = .58;
  pSpec = .6; pF90 = .7; pSheen = 0.;
  float age = float((pF2 >> ${PEOPLE_F2.age}u) & 3u), old = step(1.5, age), mid = step(.5, age);
  bool makeup = ((pF2 >> ${PEOPLE_F2.makeup}u) & 1u) == 1u;
  float ax = abs(r.x);
  // Skin in daylight reads less saturated than its paint: the sun and the
  // light scattered under the skin warm it already.
  pCol = mix(vec3(dot(pCol, vec3(.3, .55, .15))), pCol, .86);
  // Its sheen: oilier down the forehead, the nose and the chin and over the
  // cheekbones, drier on the cheeks; older skin drier, powder mattes it.
  pOil = .22 + .55 * smoothstep(1.6, 1.64, r.y) * smoothstep(.06, .02, ax)
    + .6 * exp(-pow(r.x / .011, 2.)) * smoothstep(1.53, 1.545, r.y) * smoothstep(1.615, 1.59, r.y)
    + .35 * exp(-pow((ax - .042) / .013, 2.) - pow((r.y - 1.572) / .009, 2.))
    + .25 * exp(-pow(r.x / .014, 2.) - pow((r.y - 1.478) / .01, 2.));
  pOil *= (1. - .3 * old) * (makeup ? .5 : 1.) * step(.0, r.z) * smoothstep(1.455, 1.47, r.y);
  // The person's own hash, from their skin and hair tones.
  float ph = fract(vPColA.r * 97.31 + vPColB.g * 53.7);
  if (r.y > 1.5) {
    // The scalp under the hair takes the hair's colour up from a soft
    // hairline, with a sideburn before each ear; a receding hairline and a
    // bare crown on some older men.
    vec2 hp = vec2(r.x / .074, r.z / (r.z > 0. ? .09 : .097));
    float hs = hp.y / max(length(hp), 1e-4);
    float hl = hs > 0. ? 1.603 + .045 * pow(hs, 1.3) : 1.603 - .078 * pow(-hs, .75);
    hl -= .034 * smoothstep(.05, .12, hs) * smoothstep(.34, .24, hs) * step(.05, ax);
    // Short hairs thicken over the first few centimetres above the line,
    // so the ends of the locks show skin between them rather than a hard
    // painted edge; finer than a pixel they soften into their average.
    float hn = pNoise(vec3(r.x * 900., r.y * 180., r.z * 900.)) - .5;
    hn *= 1. - smoothstep(.4, 1.2, fwidth(r.x * 900.) + fwidth(r.z * 900.));
    float scalp = clamp(smoothstep(hl - .004, hl + .03, r.y) + 1.2 * hn * smoothstep(hl - .006, hl + .004, r.y) * smoothstep(hl + .045, hl + .012, r.y), 0., 1.);
    float thin = (1. - step(.5, pFem)) * smoothstep(.1, .2, vPColB.g) * step(fract(vPX.x * .618), .6) * smoothstep(1.655, 1.69, r.y);
    float bald = ((pF2 >> ${PEOPLE_F2.bald}u) & 1u) == 1u ? smoothstep(1.64, 1.675, r.y + .02 * smoothstep(.0, .08, r.z) - .03 * smoothstep(.03, .06, ax)) : 0.;
    // Grey hair's fine roots barely show against the skin.
    float greyRoot = smoothstep(.12, .25, vPColB.g) * (1. - smoothstep(.14, .3, (vPColB.r - vPColB.b) / max(vPColB.r, .001)));
    pCol = mix(pCol, vPColB * .78, scalp * .9 * (1. - .7 * thin) * (1. - .92 * bald) * (1. - .6 * greyRoot));
    pSkinW *= 1. - scalp * (1. - bald);
    // A bare scalp shines.
    pRough -= .2 * bald;
  }
  if (r.y > 1.455 && r.z > .03 && ax < .08) {
#ifndef PEOPLE_FAR
    float fwf = max(fwidth(r.y), 1e-5), aa = max(.00035, fwf * .7), detail = smoothstep(.0032, .0012, fwf);
    // Tones of a face: the cheeks, the nose and the ears warmer, the forehead
    // paler, the skin round the eyes darker and browner, the upper lids a
    // little duskier; the December cold flushes the nose and cheeks, more on
    // some than others. Make-up evens the tone and puts the warmth back as
    // blush.
    float cold = .5 + fract(vPColA.r * 53.7);
    float cheek = exp(-pow((ax - .046) / .017, 2.) - pow((r.y - 1.56) / .016, 2.));
    float noseT = exp(-pow(r.x / .012, 2.) - pow((r.y - 1.55) / .011, 2.));
    float red = (.35 + .4 * cold) * cheek + (.3 + .5 * cold) * noseT;
    red = makeup ? .35 * red + .55 * cheek : red;
    pCol *= mix(vec3(1.), makeup ? vec3(1.06, .94, .96) : vec3(1.06, .95, .93), min(red, 1.));
    pCol *= mix(vec3(1.), vec3(1.02, 1., .97), smoothstep(1.615, 1.64, r.y));
    float under = exp(-pow((ax - .032) / .015, 2.) - pow((r.y - 1.5835) / .0055, 2.));
    float lidA = exp(-pow((ax - .031) / .015, 2.) - pow((r.y - 1.5985) / .0045, 2.));
    pCol *= 1. - (under * (.1 + .08 * old) * (makeup ? .4 : 1.)) * vec3(.85, 1., .9) - lidA * vec3(.06, .1, .09);
    // The beard under a man's skin, grey-blue on the upper lip, the chin and
    // the jaw; a shadow of stubble on some.
    float beardA = smoothstep(1.539, 1.53, r.y) * smoothstep(1.458, 1.474, r.y) * smoothstep(.066, .046, ax);
    // Eyes. The opening: an almond tilted up at its outer corner, the upper
    // lid's fold over the inner corner; a crease above on some.
    float ew = .0134, ex = ax - .0313, ey = r.y - 1.5918 - .0016 * ex / ew, exn = clamp(ex / ew, -1., 1.);
    // (The lids cover much of the eye: the iris shows as a disc cut off by
    // the upper lid, and a little by the lower.)
    float eu = .0044 * (1. - exn * exn) * (1. - .22 * exn) * (1. - .1 * old), el = .0028 * (1. - exn * exn) * (1. + .15 * exn);
    // A blink every few seconds, each person in their own rhythm and now
    // and then two together: the upper lid sweeps down over the eye in some
    // 80 ms, rests a moment and rises again more slowly, and the lower lid
    // lifts a little to meet it. (The fold and crease above keep their place.)
    float pLk = fract(vPFlags) / .45, euO = eu, blP = 2.6 + 3.4 * fract(pLk * 7.31), blT = fract(peopleTime / blP + fract(pLk * 3.17)) * blP;
    float blink = smoothstep(0., .075, blT) * (1. - smoothstep(.13, .32, blT));
    if (fract(pLk * 11.3) < .25) blink = max(blink, smoothstep(.42, .495, blT) * (1. - smoothstep(.55, .74, blT)));
    eu = mix(eu, -el - .0003, blink);
    el *= 1. - .3 * blink;
    float eye = smoothstep(-aa, aa, eu - ey) * smoothstep(-aa, aa, ey + el) * smoothstep(ew + aa, ew - aa, abs(ex)) * smoothstep(.07, .082, r.z);
    vec2 gaze = vec2(.0023 * sign(r.x) * vPHair.x, -.002 * vPHair.y);
    vec2 ic = vec2(ex + .0005, ey + .0004) - gaze;
    float ir = length(ic), irR = .0057;
    // The white is never white: greyish, pinker toward the corners, in the
    // shadow of the upper lid and its lashes along the top.
    vec3 sclera = mix(pCol, vec3(.56, .53, .5), .5) * (.64 + .3 * smoothstep(ew, .004, abs(ex)));
    sclera *= 1. - .6 * smoothstep(.0032, -.0002, eu - ey);
    // The iris: dark brown with lighter streaks round the pupil, a darker
    // ring at its rim; blue, grey, green or hazel in some fair faces.
    float light = step(.7, vPColA.r) * step(fract(ph * 7.13), .55);
    vec3 irisIn = light > .5 ? mix(vec3(.13, .2, .26), vec3(.16, .17, .07), step(.5, fract(ph * 3.1))) : vec3(.085, .045, .022);
    float streak = detail > 0. ? .75 + .25 * sin(atan(ic.y, ic.x) * 23. + ph * 40.) * detail : .75;
    vec3 irisC = mix(irisIn * 1.6 * streak, irisIn * streak, smoothstep(.0016, .0045, ir));
    irisC = mix(irisC, irisIn * .25, smoothstep(irR - .0014, irR - .0002, ir));
    irisC = mix(irisC, vec3(.004), smoothstep(.0021, .0015, ir));
    vec3 eyeC = mix(sclera, irisC * (1. - .5 * smoothstep(.0022, -.0002, eu - ey)), smoothstep(irR + aa, irR - aa, ir));
    // The pink of the inner corner.
    eyeC = mix(eyeC, pCol * vec3(1.02, .7, .68), smoothstep(-.7, -.93, exn) * detail);
    // The sky in the wet eye, toward the light.
    eyeC = mix(eyeC, vec3(.9), .8 * smoothstep(.0011, .0005, length(ic - vec2(.0016 * sign(r.x), .0017))) * smoothstep(-.0004, .0008, eu - ey) * detail);
    pCol = mix(pCol, mix(pCol * .38, eyeC, detail), eye);
    // A wet eye, glossy against the skin, and domed (the cornea); further
    // off, where the eye is a pixel or less, its glint would be a white dot.
    pRough = mix(pRough, .1, eye * detail);
    pSpec = mix(pSpec, 1.2, eye * detail);
    pBump += eye * .0011 * (1. - min(dot(ic, ic) / (irR * irR * 2.2), 1.)) * pNear;
    // The lash line along the upper lid, thick and darkest toward the outer
    // corner (lined on some women); the lid's skin above it and its fold;
    // the lower lid's wet rim and the shade beneath it.
    float liner = makeup ? 1.5 : 1.;
    float lash = smoothstep(.0012 * liner + aa * .5, 0., abs(ey - eu - .0003)) * smoothstep(ew + .0012 + .0018 * liner * step(0., ex), ew * .5, abs(ex)) * (.6 + .4 * smoothstep(-.6, .9, exn));
    pCol *= 1. - .78 * lash;
    // Close by, the upper lid is a lid: its rim stands over the eye and
    // catches the light above the lashes, its skin rolls back into the
    // crease; the lashes come out over the rim as fine dark strokes, swept
    // outward and longest at the outer corner, merging into a soft fringe
    // where they are finer than a pixel.
    float hU = ey - eu, lidSpan = smoothstep(ew + .001, ew * .4, abs(ex));
    pBump += (.00055 * smoothstep(-.0003, .0011, hU) * smoothstep(.006, .0016, hU) - .0003 * exp(-pow((ey - euO - .0045 + .0012 * float((pF2 >> ${PEOPLE_F2.lid}u) & 1u)) / .0012, 2.))) * lidSpan * pNear;
    pCol *= 1. + .09 * exp(-pow((hU - .0012) / .0005, 2.)) * lidSpan * detail;
    if (detail > 0. && hU > 0. && hU < .0024 && abs(ex) < ew + .0025) {
      float oc = clamp(exn, -1., 1.), len = mix(.0009, .0017, smoothstep(-.3, .9, oc)) * (.85 + .3 * pFem) * liner;
      float ex0 = ex - (.25 + .9 * max(oc, 0.)) * hU, sp = .00072, q = fract(ex0 / sp) - .5;
      float stroke = smoothstep(.0001 + aa * .25, 0., abs(q) * sp - .00008 * (1. - hU / len)) * smoothstep(len, len * .35, hU);
      float lashes = mix(.3 * smoothstep(len, 0., hU), stroke, pRes(sp)) * smoothstep(ew + .0025, ew * .3, abs(ex0));
      pCol *= 1. - .7 * lashes * detail;
    }
    pCol *= 1. - .14 * exp(-pow((ey - eu - .0024) / .0022, 2.)) * step(abs(ex), ew + .001);
    if (((pF2 >> ${PEOPLE_F2.lid}u) & 1u) == 1u) pCol *= 1. - .28 * smoothstep(.0008 + aa * .5, 0., abs(ey - euO - .0031 - .0004 * exn)) * smoothstep(ew, ew * .55, abs(ex));
    pCol = mix(pCol, pCol * vec3(1.05, .9, .9), .5 * smoothstep(.0007 + aa * .4, 0., abs(ey + el + .0003)) * step(abs(ex), ew * .9));
    pCol *= 1. - .12 * smoothstep(.0024, 0., abs(ey + el + .0018)) * step(abs(ex), ew);
    // The lower lid's wet rim along the eye, catching the light, and its
    // few short lashes below.
    float rimL = smoothstep(.0005 + aa * .4, 0., abs(ey + el - .00025)) * step(abs(ex), ew * .85) * detail;
    pRough = mix(pRough, .14, rimL);
    pSpec = mix(pSpec, 1.1, rimL);
    pCol *= 1. - .22 * smoothstep(.0006 + aa * .4, 0., abs(ey + el + .001)) * smoothstep(ew, ew * .3, abs(ex - .003)) * detail;
    // Eye shadow on some women.
    if (makeup) pCol *= mix(vec3(1.), vec3(.86, .78, .76), exp(-pow((ey - euO - .0035) / .003, 2.)) * smoothstep(ew + .002, ew * .4, abs(ex)) * step(0., ey - eu));
    // Brows: hairs that rise from the inner end and lie along the arch to
    // the tail, thinning outward, a feathered edge where single hairs stray;
    // heavier and lower on men, thinner on the old.
    float bt = clamp((ax - .011) / .045, 0., 1.), bc = 1.6118 + .0038 * sin(bt * 2.6) - .0014 * bt - .0012 * (1. - pFem);
    float bw = mix(.0034, .0011, bt * bt) * (1. + .35 * (1. - pFem)) * (1. - .25 * old) * (.85 + .3 * fract(ph * 5.3));
    float bdy = r.y - bc, ang = mix(1.25, .3, smoothstep(.0, .35, bt));
    vec2 bh = vec2(ax * cos(ang) - bdy * sin(ang), ax * sin(ang) + bdy * cos(ang));
    // (Single hairs only within a metre or so; further off they cost
    // nothing.)
    float jag = 0., hairs = 0.;
    if (pPx < .0012) {
      jag = pNoise(vec3(bh.x * 1100., bh.y * 260., ph * 9.)) - .5;
      hairs = pNoise(vec3(bh.x * 2600., bh.y * 380., ph * 5.)) - .5;
    }
    float edge = bw * (1. + .7 * jag * pRes(.0018));
    float brow = smoothstep(edge + aa * 1.2, edge - aa * .6, abs(bdy)) * step(.0105, ax) * smoothstep(.06, .053, ax);
    brow *= mix(.8, .5, bt) * (1. + .5 * jag * pRes(.0018) + .8 * hairs * pRes(.0008)) * (1. - .5 * old * step(.5, pFem));
    pCol = mix(pCol, vPColB * .62, brow);
    // The nose: its nostrils, the crease round each wing, a shinier tip.
    pCol *= 1. - .6 * smoothstep(.003, .0012, length(vec2((ax - .0074) * .9, (r.y - 1.5404) * 1.7)));
    float alar = abs(length(vec2(ax - .0128, (r.y - 1.5435) * 1.15)) - .0068);
    pCol *= 1. - .1 * smoothstep(.0016 + aa * .5, 0., alar) * step(1.539, r.y) * step(.008, ax);
    // The nose's wings are thin: with the light behind them they glow red.
    pTrans = max(pTrans, .5 * smoothstep(.009, .003, length(vec2(ax - .0128, (r.y - 1.5435) * 1.15))));
    pRough -= .16 * noseT + .1 * smoothstep(1.62, 1.66, r.y) + .06 * exp(-pow(r.x / .014, 2.) - pow((r.y - 1.48) / .01, 2.));
    // The philtrum: a groove between two ridges from the nose to the lip.
    float phx = ax / .0045;
    pCol *= 1. - .045 * exp(-phx * phx) * smoothstep(1.528, 1.532, r.y) * smoothstep(1.54, 1.535, r.y);
    pBump += (.00025 * exp(-pow((ax - .0045) / .0018, 2.)) - .0002 * exp(-phx * phx)) * smoothstep(1.527, 1.531, r.y) * smoothstep(1.54, 1.534, r.y) * pNear;
    // Lips: the upper with a cupid's bow, both with a sharp vermilion
    // border and a fine pale roll above it, the upper darker (it faces
    // down), the lower fuller and wet; the line between them darkest at the
    // corners. Their colour comes from the skin's own, rose to brown;
    // painted on many women. Thinner with age.
    float ux = ax / .0228;
    float thinL = 1. - .25 * old;
    float upEdge = 1.5186 + (.0087 + .001 * exp(-pow((ax - .0057) / .0034, 2.)) - .0006 * exp(-pow(ax / .002, 2.)) - .0034 * ux * ux) * thinL;
    float stom = 1.5186 - .0006 * ux * ux, lowEdge = 1.5186 - (.0104 - .0046 * ux * ux) * thinL, soft = max(.00045, fwf * .8);
    float wide = smoothstep(.0248, .0195, ax);
    float upper = smoothstep(upEdge + soft, upEdge - soft, r.y) * smoothstep(stom - soft * .5, stom + soft * .5, r.y) * wide;
    float lower = smoothstep(lowEdge - soft, lowEdge + soft, r.y) * smoothstep(stom + soft * .5, stom - soft * .5, r.y) * wide;
    float lip = max(upper, lower);
    float rouge = pFem > .5 && (makeup || fract(vPColA.r * 97.) < .35) ? 1. : 0.;
    vec3 lipC = mix(vec3(.93, .62, .62) * mix(vec3(1.), vec3(.82, .8, .85), smoothstep(.45, .2, vPColA.r)), vec3(.78, .36, .4), rouge * (.7 + .3 * fract(ph * 9.7)));
    pCol *= mix(vec3(1.), lipC * .8, upper * .9) * mix(vec3(1.), lipC * 1.02, lower * .85);
    pCol = mix(pCol, pCol * 1.12 + .01, .5 * smoothstep(soft * 1.6, 0., abs(r.y - upEdge - soft * 1.2)) * smoothstep(.022, .012, ax));
    pRough -= (.24 + .12 * rouge) * lower + .1 * upper;
    pSpec += .5 * lower;
    pCol *= 1. - .55 * smoothstep(soft * 1.5, 0., abs(r.y - stom)) * smoothstep(.0248, .016, ax);
    pCol *= 1. - .16 * exp(-pow((ax - .0238) / .0026, 2.) - pow((r.y - 1.5183) / .0022, 2.));
    // Fine vertical lines across the lips, near by.
    pBump -= lip * .00004 * (.5 + .5 * sin(ax * 2400. + ph * 9.)) * pRes(.0026) * pNear;
    bool stub = ((pF2 >> ${PEOPLE_F2.stubble}u) & 1u) == 1u;
    pCol *= mix(vec3(1.), vec3(.8, .82, .88), beardA * (1. - lip) * (stub ? .6 : .2 * mid * (1. - pFem)));
    // Close by, the stubble is dots: each hair's cut end, dark, and a
    // matt skin between them.
    if (stub && pPx < .0015) {
      float fol = smoothstep(.62, .8, pNoise(r * 3600. + ph * 7.)) * pRes(.0007);
      pCol *= 1. - .45 * fol * beardA * (1. - lip);
      pOil *= 1. - .6 * beardA;
    }
    // The folds and lines of a face, deepening with age: from each nose
    // wing round the mouth, at the outer corners of the eyes, under the
    // eyes, across the forehead, from the mouth's corners down.
    float ageL = .25 * mid + .75 * old;
    float ox = ax - .0205 - .3 * (1.545 - r.y);
    float fold = exp(-pow(ox / (.0022 + .0016 * old), 2.)) * smoothstep(1.505, 1.52, r.y) * smoothstep(1.552, 1.54, r.y);
    pCol *= 1. - (.03 + .12 * ageL) * fold;
    pCol = mix(pCol, pCol * 1.05, ageL * exp(-pow((ox + .004) / .003, 2.)) * smoothstep(1.505, 1.52, r.y) * smoothstep(1.552, 1.54, r.y));
    pBump -= .0004 * ageL * fold * pNear;
    vec2 cf = vec2(ax - .046, r.y - 1.594);
    float crow = ageL <= 0. ? 0. : pow(.5 + .5 * sin(atan(cf.y, cf.x) * 11. + 1.), 6.) * smoothstep(.0022, .006, length(cf)) * smoothstep(.013, .006, length(cf)) * step(0., cf.x);
    pCol *= 1. - .1 * ageL * crow * mix(.4, 1., detail);
    float bag = exp(-pow((r.y - 1.5835 + .0035 * (1. - exn * exn)) / .0012, 2.)) * smoothstep(ew + .002, ew * .3, abs(ex));
    pCol *= 1. - .14 * ageL * bag;
    float fh = .5 + .5 * sin(r.y * 1650. + sin(r.x * 70. + ph * 6.) * 2.2 + 9. * r.x * r.x / .002);
    pCol *= 1. - .05 * old * smoothstep(.55, 1., fh) * smoothstep(1.625, 1.635, r.y) * smoothstep(1.66, 1.645, r.y) * smoothstep(.05, .03, ax) * mix(.5, 1., detail);
    float mar = exp(-pow((ax - .026 - .1 * (1.518 - r.y)) / .0018, 2.)) * smoothstep(1.518, 1.512, r.y) * smoothstep(1.484, 1.498, r.y);
    pCol *= 1. - .1 * old * mar;
    // Freckles and age spots on some.
    float spots = pPx < .00075 ? smoothstep(.72, .86, pNoise(r * 900. + ph * 17.)) * pRes(.0015) : 0.;
    pCol *= 1. - spots * (.14 * old + .08 * step(.8, fract(ph * 13.3)) * step(.74, vPColA.r)) * vec3(.7, 1., 1.2);
    // The face's hollows, as soft shade in the light of the sky (pCav),
    // deeper in age: the eye sockets, deepest at the inner corners under the
    // brow, beside the nose's bridge, under the nose, the folds from the
    // nose's wings to the mouth's corners, under the lower lip.
    pCav *= 1. - .34 * exp(-pow((ax - .021) / .011, 2.) - pow((r.y - 1.595) / .009, 2.))
      - .22 * exp(-pow((ax - .036) / .016, 2.) - pow((r.y - 1.5965) / .0075, 2.)) * (1. + .3 * old)
      - .09 * exp(-pow((ax - .0145) / .0075, 2.) - pow((r.y - 1.572) / .011, 2.))
      - .28 * exp(-pow(r.x / .012, 2.) - pow((r.y - 1.5395) / .004, 2.))
      - (.05 + .1 * ageL) * fold
      - .18 * exp(-pow(r.x / .017, 2.) - pow((r.y - 1.5015) / .005, 2.));
    pAo *= 1. - .06 * exp(-pow((ax - .021) / .011, 2.) - pow((r.y - 1.595) / .009, 2.));
    // Blush on some.
    if (makeup) pCol *= mix(vec3(1.), vec3(1.06, .95, .97), exp(-pow((ax - .05) / .016, 2.) - pow((r.y - 1.556) / .014, 2.)));
    // The shadows the face casts on itself in the sun: the nose across the
    // cheek and the lip, the brows on the lids; faded out where a face is
    // too small for them to show.
    float selfK = smoothstep(.006, .004, fwf);
    if (selfK > 0.) {
      vec3 L = normalize(vPSun);
      if (L.y > -.2) {
        vec3 ro = r + vec3(0., 0., .0006);
        vec3 nA = vec3(0., 1.598, .092), nB = vec3(0., 1.551, .105);
        float d0 = length(ro - mix(nA, nB, clamp(dot(ro - nA, nB - nA) / dot(nB - nA, nB - nA), 0., 1.)));
        if (d0 > .0125) pSelf = min(pSelf, .3 + .7 * pCap(ro, L, nA, nB, .0085));
        pSelf = min(pSelf, .5 + .5 * pCap(ro, L, vec3(sign(r.x) * .013, 1.6122, .0935), vec3(sign(r.x) * .048, 1.6085, .0805), .0034 + .0008 * (1. - pFem)));
        pSelf = mix(1., pSelf, selfK);
      }
    }
#endif
    // A face mask, where the person wears one, with its pleats.
    float mk = mod(floor(vPFlags + .5), 4.);
    if (mk > .5) {
      vec3 mc = mk < 1.5 ? vec3(.8, .82, .84) : mk < 2.5 ? vec3(.42, .5, .6) : vec3(.022);
      float mTop = 1.586 - .02 * smoothstep(.02, .07, ax), mLow = 1.466 + .035 * smoothstep(.015, .07, ax);
      float mask = smoothstep(-.002, .002, mTop - r.y) * smoothstep(-.002, .002, r.y - mLow) * smoothstep(.0, .004, .074 - ax) * step(.025, r.z);
      float pleat = .5 + .5 * sin((r.y - 1.536) * 420.);
      pCol = mix(pCol, mc * (.93 + .07 * pleat), mask);
      pAo = mix(pAo, 1., mask);
      pCav = mix(pCav, 1., mask);
      pSelf = mix(pSelf, 1., mask);
      pSkinW *= 1. - mask;
      pRough = mix(pRough, .9, mask);
      pSpec = mix(pSpec, .6, mask);
      pBump = mix(pBump, .0005 * pleat * pNear, mask);
    }
  }
  // Ears: warmer, as the light comes through them; the bowl darker, the
  // rim and the lobe catching the light, the lobe pinker. All of it within
  // the ear's own outline, fading at its edge: the box round the ear once
  // tinted the side of the face in front of it, a pink square by the cheek.
  if (ax > .058 && r.y > 1.53 && r.y < 1.625 && abs(r.z + .012) < .04) {
    vec2 eq = vec2((r.y - 1.5755) / .031, (r.z + .0118) / .0165);
    float er = length(eq), earW = smoothstep(1.12, .9, er) * smoothstep(.06, .066, ax);
    pCol *= mix(vec3(1.), vec3(1.1, .93, .9), earW);
    pCav *= 1. - .35 * smoothstep(.75, .25, er) * step(ax, .085);
    pCol *= 1. + (.08 * smoothstep(.65, .9, er) - .1 * smoothstep(.45, .1, er)) * earW;
    pCol *= mix(vec3(1.), vec3(1.08, .92, .92), smoothstep(-.4, -.85, eq.x) * earW);
    pTrans = max(pTrans, earW);
  }
  // The neck: the shadow of the jaw and the head on the throat in the sun,
  // the throat's shade under the chin, the muscles either side.
  if (r.y < 1.49) {
    vec3 L = normalize(vPSun);
    if (L.y > -.2) {
      float sh = pEll(r, L, vec3(0., 1.585, .004), vec3(.074, .118, .094));
      sh = min(sh, pCap(r, L, vec3(-.022, 1.476, .066), vec3(.022, 1.476, .066), .016));
      sh = min(sh, pCap(r, L, vec3(sign(r.x) * .024, 1.474, .064), vec3(sign(r.x) * .058, 1.5, -.002), .013));
      if (r.y < 1.47) pSelf = min(pSelf, sh);
    }
    pCav *= 1. - .3 * smoothstep(1.45, 1.475, r.y) * smoothstep(.0, .04, r.z) * step(r.y, 1.48);
    float scm = exp(-pow((ax - mix(.016, .036, smoothstep(1.44, 1.5, r.y))) / .009, 2.)) * smoothstep(.01, .03, r.z) * step(r.y, 1.475);
    pBump += .0006 * scm * pNear;
    pCol *= mix(vec3(1.), vec3(1.02, 1., .97), smoothstep(1.47, 1.44, r.y));
  }
#ifdef PEOPLE_NEAR
  // Close by, skin is never one flat tone or one gloss: a faint mottle of
  // warmer and paler patches, its sheen varying with it; fine bumps and
  // pores, gone into the gloss's variation before a pixel can hold them.
  {
    float sn = pNoise(r * 160. + vPColA * 7.), sf = pNoise(r * 520. + vPColA * 3.);
    pCol *= (.982 + .036 * sn) * mix(vec3(1.), vec3(1.035, .975, .965), (sf - .3) * pRes(.006));
    pRough += .1 * (sf - .5) * pRes(.006) + .04 * (sn - .5);
    if (pPx < .003) {
      float pore = pNoise(r * 2300. + ph * 31.);
      pBump -= .000025 * smoothstep(.55, .85, pore) * pRes(.0012) * (1. - .5 * pFem);
      pBump += .00006 * (pNoise(r * 900. + 5.) - .5) * pRes(.0028);
      // The pores break the oily sheen into a fine stipple, and where they
      // are too fine to see they still dull it a little.
      pOil *= 1. - mix(.25, .8 * smoothstep(.5, .8, pore), pRes(.0012));
      pRough += .06 * (pore - .5) * (1. - pRes(.0012)) * smoothstep(1.53, 1.56, r.y) * smoothstep(.003, .0015, pPx);
    }
  }
#endif
  // Blood under the skin: the shaded hollows redder and deeper.
  pCol *= mix(vec3(1.), vec3(1.07, .9, .85), clamp((1. - pAo * pCav) * 1.2, 0., .5));
} else if (pZ == 3) {
  if (((pF3 >> ${PEOPLE_F3.gloves}u) & 1u) == 1u) {
    // Gloves: leather, or knit mittens on a child.
    bool knit = abs(pFem - .15) < .01;
    pRough = knit ? .95 : .42;
    pSpec = knit ? .3 : 1.;
    pF90 = knit ? .3 : 1.;
    pSheen = knit ? .6 : .1;
  } else {
    pSkinW = 1.;
    pRough = .58;
    pSpec = .7; pF90 = .75; pSheen = 0.;
    pCol *= mix(vec3(1.), vec3(1.05, .93, .9), .5 * smoothstep(.79, .74, r.y));
#ifdef PEOPLE_NEAR
    // Close by, the fingers have nails on their backs at the tips, creases
    // across their joints and shade between them; the knuckles stand pale.
    float hs = sign(r.x), fi = clamp(floor((.0384 - r.z) / .0173), 0., 3.);
    float fz = fi < .5 ? .0265 : fi < 1.5 ? .0088 : fi < 2.5 ? -.009 : -.0255;
    float fl = fi < .5 ? .07 : fi < 1.5 ? .078 : fi < 2.5 ? .073 : .058;
    float ft = ((fi < .5 ? .751 : fi < 1.5 ? .748 : fi < 2.5 ? .749 : .753) + .004 - r.y) / fl;
    if (ft > -.08 && ft < 1.05 && abs(r.x) > .145) {
      float dors = hs * (r.x - hs * (.172 - .021 * pow(max(ft, 0.), 1.7)));
      float dz = r.z - (.003 + fz + .003 * ft);
      float nail = smoothstep(.75, .8, ft) * smoothstep(.0004, .0018, dors) * smoothstep(.0064, .0048, abs(dz)) * pRes(.009);
      pCol = mix(pCol, pCol * vec3(1.06, .93, .93) + vec3(.05, .042, .042), nail * .85);
      // The fold of skin round the nail's root, its pale free edge.
      pCol *= 1. - .18 * nail * smoothstep(.025, .0, abs(ft - .765));
      pCol = mix(pCol, vec3(.7, .66, .6), .5 * nail * smoothstep(.95, 1.01, ft));
      pRough = mix(pRough, .28, nail);
      pSpec = mix(pSpec, 1.3, nail);
      float jt = min(abs(ft - .42), abs(ft - .72)) * fl;
      pCol *= 1. - (dors < 0. ? .22 : .12) * smoothstep(.0011, .0, jt) * pRes(.0045);
      pCol *= 1. + .06 * smoothstep(.006, .0, abs(ft) * fl) * step(0., dors);
      pCav *= 1. - .3 * smoothstep(.0045, .0085, abs(dz)) * step(0., ft);
    }
#endif
  }
} else if (pZ == 6 || (pZ >= 7 && pZ <= 9) || pZ == 19) {
  // Hair's shine is its own bands (peopleLights) more than a surface's.
  pSpec = .3; pF90 = .35; pSheen = 0.;
  // Hair: strands with their own shades, roots a little darker; near ones
  // break into strands at the ends and in the loose outer layer. Its
  // highlights run across the strands at every level, from their way in
  // the world (the vertex shader's).
  pHairW = 1.;
  pHairT = normalize(mat3(viewMatrix) * vPSun);
  float hv = vPHair.y;
#ifdef PEOPLE_NEAR
  float outer = step(.5, vPX.z);
  // Permed hair (older women): short curls in place of long locks.
  bool curl = pZ == 6 && ((pF2 >> ${PEOPLE_F2.curl}u) & 1u) == 1u;
  // The close figure's outermost layer: stray hairs alone (the sheet's
  // blue), standing off the head.
  float halo = step(1.5, vPX.z);
  vec2 sk = curl ? vec2(2.6, 1.8) : vec2((1. + .7 * outer - .4 * halo) * (1. - .45 * pWetK), 1.);
  vec2 hst = vPHair + (curl ? vec2(.05 * sin(hv * 46. + vPHair.x * 9.), 0.) : vec2(0.));
  vec4 st = textureGrad(peopleStrands, hst * sk + vec2(.37 * outer, 0.), pHst0 * sk, pHst1 * sk);
  float cover = halo > .5 ? st.b : outer > .5 ? st.r * smoothstep(.5, .6, st.g) : st.r;
  // The fringe and the hair's edges over the ears and the nape break up
  // into strands, the skin showing between them.
  float need = halo > .5 ? .06 : outer > .5 ? .45 + .5 * smoothstep(.1, 1., hv) : pZ == 9 ? -1. : pZ == 6 ? smoothstep(r.z > .03 ? .5 : .56, 1., hv) * .97 : smoothstep(.78, 1., hv) * .92;
  // No strand of the loose layers lies across the parting, so its line of
  // scalp shows between the hair falling away to either side.
  if (pZ == 6 && outer > .5) {
    float px = ((pF2 >> ${PEOPLE_F2.partMiddle}u) & 1u) == 1u ? 0. : ((pF2 >> ${PEOPLE_F2.partRight}u) & 1u) == 1u ? -.021 : .021;
    need = max(need, 1.2 * smoothstep(.0035, .001, abs(r.x - px)) * smoothstep(.0, .035, r.z) * smoothstep(.088, .065, r.z) * smoothstep(1.655, 1.68, r.y));
  }
  // Bob and long hair thin out toward their open edges; long hair's top,
  // up under the cap, comes out from under it in strands.
  float eu = pZ == 7 ? min(vPHair.x, 6. - vPHair.x) : pZ == 8 ? min(vPHair.x, 4. - vPHair.x) : 9.;
  need = max(need, .85 - .85 * smoothstep(0., .5, eu));
  if (pZ == 8) need = max(need, smoothstep(.07, .0, hv));
  // Grey hair thins on the crown of some men, the scalp showing through.
  float thin = pZ == 6 ? (1. - step(.5, pFem)) * smoothstep(.1, .2, vPColA.g) * step(fract(vPX.x * .618), .6) : 0.;
  need = max(need, thin * smoothstep(.55, .05, hv) * (outer > .5 ? .62 : .5));
  // A bare crown and a receding hairline on some older men.
  if (pZ == 6 && ((pF2 >> ${PEOPLE_F2.bald}u) & 1u) == 1u)
    need = max(need, 1.2 * smoothstep(1.638, 1.668, r.y + .02 * smoothstep(.0, .08, r.z) - .03 * smoothstep(.03, .06, abs(r.x))));
  // Close by, its outline against what lies behind breaks up into strands
  // too: where the hair turns away from the eye, whose ray there passes
  // through hair alone, clear of the head under it (the cap stands off the
  // skull most over the crown, least at the hairline).
  // A few metres off (the near figure) the outline still thins into
  // locks, over a narrower edge.
  if (pZ != 9 && halo < .5) {
    float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))), cl = step(peopleLevel, .5);
    need = max(need, mix(.75, .92, cl) * smoothstep((pZ == 6 ? .06 + .36 * sqrt(max(1. - hv, 0.)) : .3) * mix(.55, 1., cl), 0., nv));
  }
  // Hair shows where its strands' coverage beats what this place needs,
  // with an edge a pixel wide: locks end in points and part in gaps
  // instead of fading into a dithered band. Stray hairs, finer than a
  // pixel, cover as much of it as they do (alpha to coverage).
  float cn = cover - need;
  pAlpha = halo > .5 ? clamp(cn * 1.8, 0., 1.) : clamp(cn / max(fwidth(cn) * 1.2, .02) + .5, 0., 1.);
  // Grey hair is salt and pepper, a little yellowed: its strands differ
  // more, some still dark.
  float grey = smoothstep(.12, .25, pCol.g) * (1. - smoothstep(.14, .3, (pCol.r - pCol.b) / max(pCol.r, .001)));
  pCol *= mix(vec3(.6 + .75 * st.g), (.12 + .5 * st.g) * vec3(1., .96, .9), grey);
  pCol = mix(pCol, vec3(.035, .03, .027), grey * .75 * step(.7, fract(st.g * 37.)) * pRes(.003));
  // Curls: each a little ball of light and shade.
  if (curl) pCol *= .7 + .45 * pNoise(vec3(vPHair.x * 14., hv * 30., 3.)) * pRes(.006);
  // Dark hair shows its strands mostly by their sheen: lighter ones catch
  // a little more of the light, the gaps between locks stay dark.
  pCol += vec3(.006, .0047, .0037) * smoothstep(.55, 1., st.g) * (1. - grey) * smoothstep(.2, .02, dot(pCol, vec3(.333)));
  pHairS = .25 + .9 * st.g * st.g;
  // Each strand lies at its own small tilt, so the bands break into
  // strands and locks instead of running round as one smooth stripe; a
  // lock rounds over its middle, a little relief that catches the light.
  pHairShift = (pZ == 8 ? .05 : .1) * (st.g - .65);
  // Hanging hair is never quite straight: its locks wave a little, each a
  // little out of step with the next, so the light catches them in patches
  // down their length. Long hair's locks wave more, and its band is
  // narrower, so that its straight fall, with the sun behind the eye, does
  // not light up as one grey sheet but in a glint here and there.
  float lock = floor(vPHair.x * 5.);
  if (pZ == 7) pHairShift += .06 * sin(hv * 9. + vPHair.x * 2.1 + 1.7 * sin(lock * 1.37));
  if (pZ == 8) {
    pHairShift += .3 * sin(hv * 8. + vPHair.x * 1.1 + 2.4 * sin(lock * 1.37)) + .05 * sin(hv * 23. + lock * 2.9);
    pHairE = 120.; pHairR = .065;
  }
  pBump += .0004 * (st.g - .65) * pNear * (1. - halo);
  // How thin the hair is here, for the light through it: its ends, the
  // loose outer layer, a fringe, where it breaks into strands.
  pHairThin = clamp(smoothstep(.35, .95, hv) * (pZ == 9 ? 0. : 1.) + .6 * outer + .5 * (1. - pAlpha), 0., 1.);
#else
  pCol *= .92 + .08 * sin(vPHair.x * 37.7 + hv * 5.);
  // Further off the outline still breaks: where the hair turns away from
  // the eye, its locks thin out softly, each at its own place along the
  // edge (alpha to coverage, no hard rim).
  if (pZ != 9) {
    float nv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    float lk = .5 + .5 * sin(vPHair.x * 25.13 + hv * 4.) * sin(vPHair.x * 11.3 - 1.7);
    pAlpha = smoothstep(.02, .24, nv - .09 * lk);
  }
#endif
  // Greying at the temples first, on some middle-aged men: salt and
  // pepper over the ears and up the sides.
  if (pZ == 6 && pFem < .5 && ((pF2 >> ${PEOPLE_F2.age}u) & 3u) == 1u && fract(vPX.x * .0013) < .4) {
    float tg = smoothstep(.045, .068, abs(r.x)) * smoothstep(1.67, 1.6, r.y) * smoothstep(.06, -.02, r.z);
    pCol = mix(pCol, vec3(.2, .195, .185) * (.55 + .7 * fract(hv * 23. + vPHair.x * 7.3)), .55 * tg);
  }
  pCol *= mix(.82, 1., smoothstep(0., .25, hv));
  pRough = .52;
  // Rain-wet hair: darker, gathered into fewer locks, its strands smooth
  // under the water and their band sharper and brighter.
  pCol *= 1. - .4 * pWetK;
  pHairE = mix(pHairE, 170., pWetK);
  pHairR = mix(pHairR, .13, pWetK);
  // The parting on top: a line of scalp.
  if (pZ == 6 && vPX.z < .5) {
    float px = ((pF2 >> ${PEOPLE_F2.partMiddle}u) & 1u) == 1u ? 0. : ((pF2 >> ${PEOPLE_F2.partRight}u) & 1u) == 1u ? -.021 : .021;
    float part = smoothstep(.0015, .0004, abs(r.x - px)) * smoothstep(.0, .035, r.z) * smoothstep(.088, .065, r.z) * smoothstep(1.662, 1.682, r.y);
    pCol = mix(pCol, vPColC * .6, part * .6);
  }
} else if (pZ == 2) {
  pSkinW = 1. - pUp;
  if (pUp < .5) { pSpec = .7; pF90 = .75; pSheen = 0.; }
} else if (pZ == 4 && pUp < .5) {
  pSkinW = float((pF2 >> ${PEOPLE_F2.bare}u) & 1u);
  if (pSkinW > .5) { pSpec = .7; pF90 = .75; pSheen = 0.; }
  else if (((pF3 >> ${PEOPLE_F3.boots}u) & 1u) == 1u) {
    // Boots: polished leather, creased at the ankle.
    pRough = .34; pSpec = 1.1; pF90 = 1.; pSheen = 0.;
    pCol *= 1. - .12 * smoothstep(.02, .0, abs(r.y - .16)) * pNear;
  } else { pRough = .5; pSpec = .6; pF90 = .9; pSheen = .55; }
}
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
PEOPLE_WEAR
#ifdef PEOPLE_NEAR
PEOPLE_FABRIC
#else
#ifndef PEOPLE_FAR
// Fabric: a faint weave of light and shade so cloth is not flat paint.
if (pZ == 1 || pZ == 2 || pZ == 4 || pZ == 10 || pZ == 11) pCol *= 1. + .03 * sin(r.x * 310. + sin(r.y * 120.) * 2.) * sin(r.y * 290. + r.z * 200.);
#endif
if ((pZ == 1 || pZ == 2 || pZ == 10 || pZ == 29 || pZ == 30) && pUp > .5 && pOuter != 0u && pOpen < .5) {
  if (pOuter == 2u) {
    float q = fract((r.y - .9) / (pZ == 2 ? .065 : .075));
    pCol *= .78 + .22 * smoothstep(.0, .3, min(q, 1. - q));
    pRough = .32; pSpec = 1.25; pF90 = 1.; pSheen = .12;
  } else if (pOuter == 1u) { pRough = .93; pSpec = .35; pF90 = .3; pSheen = .6; }
}
#endif
// Out in the rain without an umbrella: the shoulders, the top of the
// back, a hood or a hat darker where the water has soaked in, and
// glossy; the face wet.
if (pWetK > 0.) {
  if (pZ == 0) pOil += .5 * pWetK;
  else if (pZ != 17 && pHairW < .5 && pSkinW < .5) {
    float w = pWetK * smoothstep(.95, 1.3, r.y) * (.3 + .7 * smoothstep(-.1, .6, dot(normalize(vNormal), mat3(viewMatrix) * vec3(0., 1., 0.))));
#ifndef PEOPLE_FAR
    w *= .7 + .6 * pNoise(r * 55.);
#endif
    w = min(w, 1.);
    pCol *= 1. - .4 * w;
    pRough = mix(pRough, .36, w);
    pSpec = mix(pSpec, .95, w); pF90 = mix(pF90, .95, w);
    pSheen *= 1. - w;
  }
}
diffuseColor.rgb *= pCol;
#ifdef PEOPLE_NEAR
if (pAlpha < .02) discard;
#endif
diffuseColor.a = pAlpha;
`;
// Winter wear in the fragment shader, at every level: the front of a coat
// or jacket (lapels open in a V over a shirt and tie, an unbuttoned coat
// over the layer beneath, a zip, buttons), the scarf's knit, check and
// fringe, the knit hat's ribs and cuff, fur on a hood, the umbrella's ribs
// and clear vinyl, a suitcase's shell or a trolley's check, and the cloth's
// own mottle near by.
const peopleWear = `
#ifndef PEOPLE_FAR
if (pZ == 1 && pUp > .5 && r.z > 0. && pOuter != 0u) {
  float ax = abs(r.x), fx = fwidth(r.x) + 1e-4;
  if (pFront == 1u) {
    float yV = pOuter == 3u ? 1.19 : 1.13;
    float w = .011 + max(r.y - yV, 0.) / (1.41 - yV) * .058;
    float open = smoothstep(fx, -fx, ax - w) * smoothstep(yV - .004, yV + .004, r.y);
    vec3 inner = vPInner;
    if (((pF3 >> ${PEOPLE_F3.tie}u) & 1u) == 1u) {
      uint tc = (pF3 >> ${PEOPLE_F3.tieColour}u) & 3u;
      vec3 tie = tc == 0u ? vec3(.025, .04, .1) : tc == 1u ? vec3(.16, .022, .035) : tc == 2u ? vec3(.09, .1, .12) : vec3(.03, .065, .04);
      float tw = mix(.0105, .0062, smoothstep(1.3, 1.385, r.y)) + .0035 * smoothstep(1.377, 1.39, r.y);
      tie *= 1. + .14 * step(.5, fract((r.y - ax * .7) * 60.)) * pNear;
      inner = mix(inner, tie, smoothstep(fx, -fx, ax - tw) * step(r.y, 1.405));
    }
    pCol = mix(pCol, inner, open);
    pOpen = open;
    // The lapels roll over at their edge.
    float edge = smoothstep(.0035, .0, abs(ax - w - .0015)) * smoothstep(yV - .01, yV + .01, r.y);
    pCol *= 1. - .3 * edge;
    pBump += (.0014 * smoothstep(.0, .006, ax - w) * smoothstep(.045, .02, ax - w) * step(yV, r.y) - .0006 * edge) * pNear;
    if (open > .5) { pSpec = .5; pF90 = .5; pSheen = .15; pRough = .8; }
    for (int k = 0; k < 2; k++) {
      float b = smoothstep(.0072, .0058, length(vec2(r.x, r.y - yV + .055 + .1 * float(k))));
      pCol = mix(pCol, pCol * .5, b);
      pBump += .0012 * b * pNear;
    }
  } else if (pFront == 2u) {
    float w = .026 + .032 * smoothstep(1.3, 1.41, r.y);
    float open = smoothstep(fx, -fx, abs(r.x + .005) - w);
    pCol = mix(pCol, vPInner, open);
    pOpen = open;
    pCol *= 1. - .3 * smoothstep(.004, .0, abs(abs(r.x + .005) - w));
    if (open > .5) { pSpec = .4; pF90 = .4; pSheen = .4; pRough = .9; }
  } else if (pFront == 3u) {
    // A zip: its tape, the teeth catching the light, and the puller
    // hanging from the slider under the chin.
    float zip = pLine(r.x, .004);
    pCol = mix(pCol, pCol * .5, zip);
    pRough = mix(pRough, .35, zip);
    float teeth = step(.5, fract(r.y / .0026 + step(0., r.x) * .5)) * pLine(r.x, .0022) * pRes(.0026);
    pCol = mix(pCol, pCol * 1.6 + .01, .5 * teeth);
    pBump += (.0016 * smoothstep(1.39, 1.41, r.y) - .0006 * zip) * pNear;
    vec2 pq = vec2(r.x, r.y - 1.382);
    float tab = 1. - smoothstep(-pPx * .6, pPx * .6, max(abs(pq.x) - .0048, abs(pq.y) - .015));
    float slot = 1. - smoothstep(-pPx * .6, pPx * .6, max(abs(pq.x) - .0016, abs(pq.y + .003) - .0065));
    pCol = mix(pCol, mix(vec3(.16, .16, .17), pCol * .4, slot * pRes(.005)), tab);
    pRough = mix(pRough, .28, tab);
    pSpec = mix(pSpec, 1.3, tab);
    pBump += .0014 * tab * pNear;
  } else {
    // A closed coat: the left front lapping over the right, its edge
    // stitched, and the buttons.
    float ed = r.x - .03, top = pOuter == 2u ? 1.41 : 1.325;
    pCol *= 1. - .35 * pLine(ed, .0009) * step(r.y, top);
    pCol = mix(pCol, min(pCol * 1.45 + .014, vec3(.8)), .5 * pStitch(ed + .0065, r.y) * step(r.y, top));
    pBump += .0009 * smoothstep(.0, -.003, ed) * smoothstep(-.03, -.006, ed) * step(r.y, top) * pNear;
    if (pOuter != 2u) {
      // Lapels lying on the chest, buttoned up to their foot: their rolled
      // edges, stitched, the collar's notch, the cloth deeper between them.
      vec2 a0 = vec2(.022, 1.325), ba = vec2(.066, .093), pa = vec2(ax, r.y) - a0;
      float lt = dot(pa, ba) / dot(ba, ba), dl = dot(pa, normalize(vec2(ba.y, -ba.x)));
      float on = step(0., lt) * step(lt, 1.);
      float vee = smoothstep(.0, -.002, dl) * step(lt, 1.) * step(0., lt);
      pCol = mix(pCol, vPInner * .85, vee);
      pOpen = max(pOpen, vee);
      pCol *= 1. - .38 * pLine(dl, .001) * on;
      pCol = mix(pCol, min(pCol * 1.45 + .014, vec3(.8)), .45 * pStitch(dl - .006, r.y) * on);
      pBump += (.0014 * smoothstep(.0, .004, dl) * smoothstep(.055, .035, dl) - .0005 * pLine(dl, .001)) * on * pNear;
      pCol *= 1. - .35 * pLine(length(vec2(ax - .074, r.y - 1.392)) - .008, .0008) * step(ax, .074) * step(1.392, r.y) * step(.0, dl);
    }
    if (r.y > 1.0 && r.y < 1.35) {
      float by = (fract((1.33 - r.y) / .095 + .5) - .5) * .095;
      vec2 bt = pButton(vec2(r.x - .004, by), .0085);
      pCol = mix(pCol, pCol * .42 + vec3(.012, .009, .006), bt.x);
      pBump += bt.y * pNear;
    }
  }
}
if (pZ == 10 && pUp > .5 && pOuter != 0u && r.z > 0. && !pLining) {
  float fx = fwidth(r.x) + 1e-4;
  if (pParted) {
    // The fronts' own edges, rolled under and stitched.
    float ed = (1. - abs(vPHair.x)) * .35;
    pCol *= 1. - .3 * smoothstep(.01, .0, ed);
    pCol = mix(pCol, min(pCol * 1.45 + .014, vec3(.8)), .4 * pStitch(ed - .008, r.y));
  } else if (pFront == 2u) {
    // An open coat: the trousers between its fronts, in their shade.
    float w = .026 + .04 * vPInfo.z;
    float open = smoothstep(fx, -fx, abs(r.x + .005) - w);
    pCol = mix(pCol, vPColC * .55, open);
    pOpen = open;
    pCol *= 1. - .3 * smoothstep(.004, .0, abs(abs(r.x + .005) - w));
  } else pCol *= 1. - .22 * smoothstep(.003, .0, abs(r.x - (pFront == 3u ? 0. : .012)));
  // Pocket flaps.
  float pk = max(abs(abs(r.x) - .105) - .035, abs(vPInfo.z - .14) - .004);
  pCol *= 1. - .2 * smoothstep(.003, .0, abs(pk)) * step(.2, pNear);
  pBump += .0008 * smoothstep(.003, .0, abs(pk)) * pNear;
}
if (pZ == 20 || pZ == 21) {
  pRough = .95; pSpec = .3; pF90 = .3; pSheen = .65;
  float u = vPHair.x, w = vPHair.y;
  if (((pF3 >> ${PEOPLE_F3.check}u) & 1u) == 1u) {
    // A tartan check.
    float cu = fract(u * (pZ == 20 ? 2. : 1.5)), cw = fract(w * (pZ == 20 ? 2. : 5.));
    pCol *= .55 + .25 * step(.5, cu) + .25 * step(.5, cw);
    pCol = mix(pCol, vec3(.5, .44, .3), .55 * max(smoothstep(.03, .0, abs(cu - .25)), smoothstep(.03, .0, abs(cw - .75))));
  }
#ifdef PEOPLE_NEAR
  // Knit ribs along the scarf; its ends fray into a fringe.
  pBump += .0009 * abs(sin(pZ == 20 ? w * 37.7 : u * 31.4)) * pNear;
  if (pZ == 21 && w > .95) pAlpha = step(.45, fract(u * 14.));
#endif
}
if (pZ == 22 || pZ == 23) {
  pRough = .95; pSpec = .3; pF90 = .3; pSheen = .6;
#ifdef PEOPLE_NEAR
  if (pZ == 22) {
    float t = vPHair.y;
    pBump += (t < .34 ? .0011 : .0006) * abs(sin(vPHair.x * 18.85)) * pNear;
    pCol *= 1. - .16 * smoothstep(.04, .0, abs(t - .34));
  } else pBump += .0012 * (pNoise(r * 700.) - .5) * pNear;
#endif
}
if (pZ == 29) {
  // A hood lying on the back: a seam down its middle, its rim rolled over
  // round the opening, a soft fold where it gathers at the neck.
  float hs = smoothstep(.004, .0012, abs(r.x));
  pCol *= 1. - .08 * hs;
  pBump += (.0016 * smoothstep(.12, .03, vPHair.y) - .0005 * hs + .0012 * sin(atan(r.x, -r.z) * 5.) * smoothstep(.4, 1., vPHair.y)) * pNear;
  pCol *= 1. - .1 * smoothstep(.02, .0, abs(vPHair.y - .13)) * pNear;
  if (((pF3 >> ${PEOPLE_F3.fur}u) & 1u) == 1u && vPHair.y < .3) {
    float fur = smoothstep(.3, .18, vPHair.y);
    pCol = mix(pCol, vec3(.3, .26, .2) * (.7 + .6 * pNoise(r * 900.)), fur);
    pRough = mix(pRough, 1., fur);
    pSheen = mix(pSheen, .9, fur);
#ifdef PEOPLE_NEAR
    pBump += .0016 * pNoise(r * 1600.) * fur * pNear;
#endif
  }
}
if (pZ == 30) {
  pCol *= .95 - .08 * smoothstep(.012, .0, abs(vPHair.y - .88)) * pNear;
  pBump += .0012 * smoothstep(.75, .95, vPHair.y) * pNear;
}
#endif
if (pZ == 17 && pUp > .5) {
  float rib = fract(vPHair.x), rl = smoothstep(.035, .0, min(rib, 1. - rib)) * step(.05, vPHair.y);
  float hem = smoothstep(.96, .99, vPHair.y);
  if (dot(vPColB, vec3(.333)) > .7) {
    // Clear vinyl: milky where it is not seen through, the ribs white.
    pCol = mix(vec3(.6, .65, .7), vec3(.85), max(rl, hem));
    pRough = .12; pSpec = 1.2; pF90 = 1.; pSheen = 0.;
#ifdef PEOPLE_NEAR
    pAlpha = .42 + .58 * max(rl, hem);
#endif
  } else {
    pCol *= 1. - .25 * rl - .15 * hem;
    pRough = .45; pSpec = .8; pF90 = .8; pSheen = .1;
  }
  if (vPHair.y > 1.5) {
    // A falling drop: clear water, its streak brightest down its middle.
    pCol = vec3(.85);
    pRough = .25; pSpec = 1.6; pF90 = 1.; pSheen = 0.;
    pAlpha = .65 * (1. - vPHair.x * vPHair.x) * smoothstep(2., 2.15, vPHair.y);
  } else if (peopleWet > 0.) {
    // In the rain the canopy is wet through: a little darker, glossy with
    // its film of water; close by, beads stand on it and drops run down to
    // the rim between the ribs.
    pCol *= 1. - .22 * peopleWet * step(dot(vPColB, vec3(.333)), .7);
    pRough = mix(pRough, .16, peopleWet); pSpec = mix(pSpec, 1.3, peopleWet); pF90 = 1.;
#ifdef PEOPLE_NEAR
    float uu = vPHair.x * .39 * max(vPHair.y, .05), vv = vPHair.y * .52;
    float bead = smoothstep(.7, .82, pNoise(vec3(uu * 240., vv * 240., 4.))) * pRes(.004);
    float ci = floor(uu / .02), h = fract(sin(ci * 78.233 + 1.3) * 43758.5453);
    vec2 dd = vec2((fract(uu / .02) - .5) * .02, vv - fract(peopleTime * (.05 + .07 * h) + h) * .56);
    float run = smoothstep(.0028, .0012, length(vec2(dd.x, dd.y * (dd.y < 0. ? .3 : 1.)))) * step(.45, fract(h * 7.3)) * pRes(.006);
    float wd = max(bead, run) * peopleWet;
    pRough = mix(pRough, .05, wd); pSpec = mix(pSpec, 2., wd);
    pCol *= 1. - .3 * wd;
    pBump += .0008 * wd * pNear;
#endif
  }
}
#ifndef PEOPLE_FAR
if (pZ == 25 && pUp < .5) {
  pRough = .5; pSpec = .7; pF90 = .7; pSheen = .15;
#ifdef PEOPLE_NEAR
  pBump += .0012 * sin(atan(r.x + .178, r.z - .012) * 5.) * pNear;
#endif
}
if (pZ == 24 || pZ == 28 || (pZ == 27 && vPRough < .5)) { pSpec = 1.1; pF90 = 1.; pSheen = 0.; }
if (pZ == 31) {
  // Paper: matt, dark inside the open top, the shop's mark on both broad
  // sides, a crease down each gusset and across above the foot.
  pSpec = .5; pF90 = .5; pSheen = .15;
  if (vPHair.x < .5) {
    float bx = abs(r.x + .215);
    pCol *= r.y > .6195 ? .2 : 1.;
    pCol = mix(pCol, vPColC, step(.0535, bx) * step(abs(r.y - .52), .022) * step(abs(r.z), .06));
#ifdef PEOPLE_NEAR
    float crease = smoothstep(.0025, .0, bx) * step(.12, abs(r.z));
    pBump -= .0006 * crease * pNear;
    pCol *= 1. - .06 * smoothstep(.004, .0, abs(r.y - .345)) * pNear;
#endif
  }
}
if (pZ == 32) {
  // A card sleeve round the cup's middle, a glossy plastic lid.
  pCol = mix(pCol, vPColC, step(.3, vPHair.y) * step(vPHair.y, .63));
  if (pUp > .5) { pRough = .3; pSpec = 1.; pF90 = .9; pSheen = 0.; }
  else { pRough = .6; pSpec = .6; pF90 = .6; pSheen = .1; }
}
if (pZ == 33) {
  // A printed band across the packet.
  pCol = mix(pCol, vPColC, step(abs(r.y - .7), .018));
  pRough = .45; pSpec = .8; pF90 = .8; pSheen = .05;
}
if (pZ == 26 && r.y > .072 && r.z < -.5) {
  if (((pF3 >> ${PEOPLE_F3.check}u) & 1u) == 1u) {
    float cu = fract(r.x * 9.), cw = fract((r.y + r.z) * 7.);
    pCol *= .55 + .25 * step(.5, cu) + .25 * step(.5, cw);
    pRough = .9; pSpec = .4; pF90 = .4; pSheen = .4;
  } else {
    pRough = .3; pSpec = 1.1; pF90 = 1.; pSheen = 0.;
#ifdef PEOPLE_NEAR
    pBump += .0012 * smoothstep(.2, .8, abs(sin(r.x * 37.7))) * pNear;
#endif
  }
}
if (pZ == 5 || (pZ >= 13 && pZ <= 15)) {
  bool dark = dot(pCol, vec3(.33)) < .06;
  pSpec = dark ? .9 : .5; pF90 = dark ? .9 : .5; pSheen = dark ? .05 : .25;
}
#endif
#ifdef PEOPLE_NEAR
// Cloth near by is never one flat colour: a soft mottle and wear.
if (pSheen > .2 && pSkinW < .5 && pZ != 6) pCol *= .95 + .1 * pNoise(r * vec3(13., 9., 13.) + vPColB * 23.);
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
  // A number of the person's own, for the choices that vary (cable or rib,
  // tweed or melton, sole colours).
  float pV = fract(dot(vPColA + vPColB * 1.7, vec3(91.7, 47.3, 23.9)));
  // The joints' bend (the vertex shader's pBendA) on the torso, arms and legs.
  vec2 bend = vPHair;
  // The outer layer's own cloth, where it shows (not through an open front).
  // The hood and the turned-up collar are the coat's own cloth too.
  bool pCoat = pUp > .5 && pOpen < .5 && pOuter != 0u && (pZ == 1 || pZ == 2 || (pZ == 10 && pOuter != 3u && !pLining) || pZ == 30 || (pZ == 29 && !(((pF3 >> ${PEOPLE_F3.fur}u) & 1u) == 1u && vPHair.y < .3)));
  vec3 thread = min(pCol * 1.45 + .014, vec3(.8));
  bool denim = pZ == 4 && pUp > .5 && bk == 1u || pZ == 1 && pUp < .5 && bk == 1u;
  if (denim) thread = vec3(.56, .37, .13);
  if (pZ == 1 || pZ == 11) {
    float ang = atan(r.x, r.z + .01), arc = ang * .15;
    if (pUp > .5 || pZ == 11) {
      float off = pCoat ? .0055 : tk == 0u ? 0. : .004;
      // Seams: down each side, over each shoulder, a coat's centre back and
      // a shirt's or jacket's yoke across the back.
      pSew(pCol, pBump, pSeam((abs(ang) - 1.5708) * .16, r.y, off), thread);
      if (r.y > 1.35 && abs(r.x) > .05) pSew(pCol, pBump, pSeam(r.z + .006, r.x, off), thread);
      if (pCoat && r.z < 0. && r.y < 1.4) pSew(pCol, pBump, pSeam(r.x, r.y, 0.), thread);
      if ((tk == 3u || tk == 2u) && !pCoat && r.z < 0.) pSew(pCol, pBump, pSeam(r.y - 1.31, r.x, .004), thread);
      // Drape below the chest, folds under the arms, the cloth gathering
      // above the hem.
      pBump += .0016 * sin(ang * 9. + r.y * 7.) * smoothstep(1.26, 1.04, r.y);
      pBump += .0018 * sin((r.y + abs(r.x) * .8) * 150.) * smoothstep(.11, .16, abs(r.x)) * exp(-pow((r.y - 1.26) / .05, 2.));
      float above = vPInfo.x;
      if (!pCoat) pBump += .0018 * sin(r.y * 170. + sin(ang * 3.) * 2. + 1.8 * sin(ang * 7. + r.y * 40.)) * exp(-pow((above - .06) / .05, 2.)) * step(0., above) * pRes(.03);
      pBump -= .0012 * smoothstep(.012, .0, above);
      // Bunching at the waist as the body bends forward.
      float lean = smoothstep(.06, .3, bend.x), wf = sin(r.y * 210. + sin(ang * 4.) * 1.5);
      float wz = exp(-pow((r.y - 1.02) / .07, 2.)) * smoothstep(-.2, .6, cos(ang));
      wf = sin(r.y * 190. + 2.2 * sin(ang * 5. + r.y * 30.) + ang * 2.);
      pBump += (pCoat ? .4 : 1.) * (.0006 + .003 * lean) * wz * wf * pRes(.03);
      pAo *= 1. - .2 * lean * wz * max(-wf, 0.);
      if (pCoat) {
        // The coat's own cloth, below.
      } else if (tk == 3u) {
        // A shirt: its collar standing off the neck with a stitched edge,
        // the placket down the front with its buttons.
        float collar = smoothstep(1.392, 1.4, r.y + .03 * smoothstep(.05, .0, abs(r.x)) * step(0., r.z));
        pCol *= 1. + .06 * collar;
        pBump += .0016 * collar;
        pCol = mix(pCol, thread, .5 * pStitch(r.y - 1.4 - .006, r.x) * step(0., r.z));
        float plack = step(0., r.z) * step(r.y, 1.405);
        pCol *= 1. - .3 * pLine(abs(r.x) - .011, .0005) * plack;
        pBump -= .0005 * smoothstep(.0014, .0, abs(abs(r.x) - .011)) * plack;
        float by = (fract((1.385 - r.y) / .075 + .5) - .5) * .075;
        vec2 bt = pButton(vec2(r.x, by), .0048) * plack;
        pCol = mix(pCol, pCol * .82 + .03, bt.x);
        pBump += bt.y;
        pRough = .74; pSpec = .5; pF90 = .45; pSheen = .25;
      } else if (tk == 2u) {
        // A synthetic jacket zipped up: the zip's tape and teeth, a collar.
        pRough = .46; pSpec = .9; pF90 = .8; pSheen = .15;
        pBump += .0018 * smoothstep(1.395, 1.41, r.y);
        float zip = pLine(r.x, .0035) * step(0., r.z);
        pCol = mix(pCol, pCol * .55, zip);
        pRough -= .2 * zip;
        pBump += .0004 * zip * (abs(fract(r.y / .0024) - .5) - .25) * pRes(.0024);
        if (((pF2 >> ${PEOPLE_F2.puffer}u) & 1u) == 1u) pBump += .0032 * sin(3.1416 * fract(r.y / .068));
      } else if (tk == 1u) {
        // Knitwear: a rib, fine or chunky, cables down the front of some,
        // the knit's loops close by; ribbed bands at the hem and the neck.
        pRough = .96; pSpec = .3; pF90 = .3; pSheen = .65;
        float rp = fract(pV * 7.) < .5 ? .0075 : .0045;
        float band = smoothstep(.006, .0, above - .05) + smoothstep(1.4, 1.41, r.y);
        float rib = sin(arc / (band > .5 ? .004 : rp) * 6.2832);
        float cable = 0.;
        if (fract(pV * 13.) < .35 && band < .5) {
          float cu = fract(arc / .05 + .5) - .5, cv = r.y / .036;
          float twist = .2 * sin(cv * 3.1416), over = step(0., cos(cv * 3.1416));
          float rope = max(smoothstep(.16, .02, abs(cu - twist)) * mix(.6, 1., 1. - over), smoothstep(.16, .02, abs(cu + twist)) * mix(.6, 1., over));
          float inC = smoothstep(.36, .3, abs(cu));
          cable = rope * inC;
          rib *= 1. - inC;
          pAo *= 1. - .22 * inC * (1. - rope) * pRes(.02);
        }
        float rr = pRes(band > .5 ? .004 : rp);
        pBump += .0006 * rib * rr + .0024 * cable * pRes(.02);
        pCol *= 1. + .07 * rib * rr + .05 * cable * pRes(.02);
        // The loops: a V in each rib, row above row.
        pBump += .00025 * (abs(fract(r.y / (rp * .8) + abs(fract(arc / rp) - .5)) - .5) - .25) * pRes(rp * .8);
        pCol *= 1. - .1 * pLine(above - .05, .0008) - .1 * pLine(r.y - 1.4, .0008);
        pBump += .0009 * smoothstep(1.405, 1.415, r.y) * sin(ang * 140.) * pRes(.007);
      } else {
        // A T-shirt's jersey: a ribbed crew neck, the hem stitched twice.
        pBump += .0009 * smoothstep(1.405, 1.418, r.y);
        pCol *= 1. - .08 * pLine(r.y - 1.407, .001);
        pBump += .0004 * sin(arc / .003 * 6.2832) * smoothstep(1.405, 1.41, r.y) * pRes(.003);
        pCol = mix(pCol, thread, .35 * (pStitch(above - .014, r.x) + pStitch(above - .02, r.x)));
        pCol *= 1. + .025 * sin(r.x * 900. + r.y * 40.) * sin(r.y * 860.) * fine * pRes(.007);
      }
    } else {
      // The trousers' top: waistband with belt loops, a belt on some, the
      // fly, pockets; on jeans the yoke across the back, rivets and the
      // gold stitching.
      float top = -vPInfo.x;
      float wb = step(0., top) * step(top, .035);
      pBump += .0012 * smoothstep(.03, .035, top) - .0006 * smoothstep(.004, 0., abs(top - .033));
      pCol *= 1. - .14 * pLine(top - .034, .0008);
      pCol = mix(pCol, thread, .5 * (pStitch(top - .029, r.x) + pStitch(top - .006, r.x)) * (denim ? 1. : .5));
      bool belt = (bk == 2u || bk == 0u) && fract(pV * 5.) < .6;
      if (belt) {
        float bb = smoothstep(.006, .0, top - .025) * step(.004, top);
        pCol = mix(pCol, vec3(.02, .016, .013), bb * .9);
        pRough = mix(pRough, .35, bb);
        // The buckle at the front.
        float buckle = smoothstep(pPx, -pPx, max(abs(r.x - .004) - .018, abs(top - .0145) - .0115)) * step(0., r.z);
        pCol = mix(pCol, vec3(.42, .4, .37), buckle * (1. - .7 * smoothstep(.004, .002, max(abs(r.x - .004) - .012, abs(top - .0145) - .006))));
        pBump += .0012 * buckle;
        pRough = mix(pRough, .25, buckle);
      }
      // Belt loops round the waistband, a band of cloth stitched down at both ends.
      {
        float la = abs(ang), lw = .0055;
        float dl = min(min(abs(la - .55), abs(la - 1.5)), min(abs(la - 2.5), abs(la - 3.1416))) * .16;
        float loop = (1. - smoothstep(lw - pPx * .5, lw + pPx * .5, dl)) * step(.001, top) * step(top, .036);
        pBump += .0014 * loop * pRes(.01);
        pCol *= 1. - .3 * pLine(dl - lw, .0007) * step(top, .036) * step(.001, top);
        pCol = mix(pCol, pCol * 1.08, loop * (belt ? 0. : 1.));
      }
      float fly = pLine(r.x - .006, .0007) * step(0., r.z) * step(.84, r.y);
      pCol *= 1. - .3 * fly;
      pBump -= .0006 * fly;
      // The fly's stitched J.
      float jx = r.x + .006 - .02, jy = top - .1;
      float jd = r.y > .84 ? (top < .1 ? abs(jx + .004) : length(vec2(jx + .004 - .012, jy)) - .012) : 9.;
      pCol = mix(pCol, thread, .55 * pStitch(jd, r.y + r.x) * step(0., r.z) * step(.04, top));
      if (r.z > .02) {
        // Front pockets: a curve from the waistband down to the side seam.
        float ax = abs(r.x), pc = top - .035 - .085 * pow(clamp((ax - .06) / .09, 0., 1.), 1.6);
        float pin = step(.06, ax) * step(ax, .16);
        pCol *= 1. - .35 * pLine(pc, .0008) * pin;
        pBump += .0005 * smoothstep(.0, -.004, pc) * pin * pRes(.008);
        pCol = mix(pCol, thread, .55 * pStitch(pc + .006, ax) * pin * (denim ? 1. : .4));
        if (denim) pCol = mix(pCol, vec3(.62, .45, .25), smoothstep(.0026, .0018, length(vec2(ax - .063, top - .04))) * .9);
      }
      if (r.z < -.05) {
        vec2 pq = vec2(abs(r.x) - .072, r.y - .9);
        float pocket = max(abs(pq.x) - .034 + pq.y * .12, abs(pq.y) - .04);
        pCol *= 1. - .22 * pLine(pocket, .0007);
        pBump -= .0004 * step(pocket, 0.) * pRes(.008);
        if (denim) {
          pCol = mix(pCol, thread, .6 * pStitch(pocket + .004, r.x + r.y));
          // The yoke: a V across the back above the pockets.
          float yk = r.y - .95 + .1 * abs(r.x) - .02;
          pCol *= 1. - .3 * pLine(yk, .0007);
          pCol = mix(pCol, thread, .6 * (pStitch(yk - .004, r.x) + pStitch(yk - .009, r.x)));
        }
      }
    }
  }
  if (pZ == 2 && pUp > .5) {
    float side = r.x > 0. ? 1. : -1.;
    float ang = atan(r.x - side * .175, r.z + .01), arc = ang * .042;
    float hem = vPInfo.x;
    // The sleeve's seams: round the top of the arm, under it, and down the
    // back of a coat's two-piece sleeve.
    float off = pCoat ? .005 : 0.;
    pSew(pCol, pBump, pSeam(r.y - 1.352 + .014 * cos(ang), arc, off), thread);
    pSew(pCol, pBump, pSeam((ang + side * 1.5708) * .042, r.y, 0.), thread);
    if (pCoat && pOuter != 2u) pSew(pCol, pBump, pSeam((ang - side * 2.4) * .042, r.y, 0.), thread);
    // Folds at the elbow, crowding into the inside of the bend as it bends,
    // and gathered above the cuff.
    float eb = smoothstep(.1, 1.3, bend.x), ey = r.y - 1.085;
    float inner = .5 + .5 * cos(ang), ez = exp(-pow(ey / (.06 + .02 * eb), 2.));
    float ef = sin(ey * (230. + 120. * eb) + ang * 1.3 - side * ang * .6 + 1.6 * sin(ang * 3. + ey * 90.));
    pBump += (.0006 + .0036 * eb) * ez * (.35 + .65 * inner) * ef * pRes(.025);
    pAo *= 1. - .3 * eb * ez * inner * max(-ef, 0.);
    pBump += .0012 * sin(ang * 5. + r.y * 9.) * smoothstep(1.3, 1.12, r.y);
    pBump += (pCoat ? .0009 : .0018) * sin(r.y * 150. + 2.5 * sin(ang * 3. + 1.) + ang * 2.) * smoothstep(.12, .03, hem) * pRes(.035);
    // The upper arm swung forward: folds from the armpit across the front.
    float sf = smoothstep(.2, .9, bend.y);
    pBump += .0022 * sf * sin(r.y * 160. + ang * 2.) * exp(-pow((r.y - 1.29) / .045, 2.)) * smoothstep(-.3, .6, cos(ang + side * .8));
    // Cuffs and hems.
    if (pCoat && pOuter == 2u) {
      // A down jacket's elastic cuff, darker and ribbed.
      float cuff = smoothstep(.032 + pPx, .032 - pPx, hem);
      pCol = mix(pCol, pCol * .45 + .006, cuff);
      pBump += cuff * .0004 * sin(arc / .0035 * 6.2832) * pRes(.0035) + .0008 * smoothstep(.026, .036, hem) * smoothstep(.05, .036, hem);
      pCol *= 1. - .25 * pLine(hem - .033, .001);
    } else if (pCoat) {
      // A coat's or jacket's sleeve: the hem turned up inside, stitched;
      // buttons up the vent at the back.
      pCol *= 1. - .25 * pLine(hem - .002, .0012);
      pCol = mix(pCol, thread, .55 * pStitch(hem - .045, ang));
      for (int k = 0; k < 3; k++) {
        vec2 bt = pButton(vec2((ang - side * 2.35) * .042, hem - .03 - .02 * float(k)), .0055);
        pCol = mix(pCol, pCol * .45 + .01, bt.x);
        pBump += bt.y;
      }
    } else if (tk == 1u) {
      // A knit's ribbed cuff.
      float cuff = smoothstep(.055 + pPx, .055 - pPx, hem);
      pBump += .0006 * cuff * sin(arc / .004 * 6.2832) * pRes(.004);
      pCol *= 1. - .1 * pLine(hem - .055, .0008) + .06 * cuff * sin(arc / .004 * 6.2832) * pRes(.004);
    } else if (tk == 3u) {
      // A shirt's cuff with its button.
      pCol *= 1. - .25 * pLine(hem - .06, .0008) - .2 * pLine(hem - .001, .001);
      vec2 bt = pButton(vec2((ang - side * 2.6) * .042, hem - .03), .0045);
      pCol = mix(pCol, pCol * .8 + .03, bt.x);
      pBump += bt.y;
    } else pCol = mix(pCol, thread, .3 * pStitch(hem - .015, ang));
    if (pCoat) {}
    else if (tk == 2u) { pRough = .46; pSpec = .9; pF90 = .8; pSheen = .15; }
    else if (tk == 1u) {
      pRough = .96; pSpec = .3; pF90 = .3; pSheen = .65;
      pBump += .0005 * sin(arc / .006 * 6.2832) * pRes(.006) * smoothstep(.05, .06, hem);
    }
  }
  if (pZ == 4) {
    float side = r.x > 0. ? 1. : -1.;
    float ang = atan(r.x - side * .085, r.z), arc = ang * .055;
    if (pUp > .5) {
      float above = vPInfo.x;
      // Folds at the knee, behind it most as it bends; across the top of
      // the thigh as it comes forward; stacked above the shoe.
      float kb = smoothstep(.1, 1.1, bend.x), ky = r.y - .47, back = .5 - .5 * cos(ang);
      float kz = exp(-pow(ky / (.055 + .02 * kb), 2.)), kf = sin(ky * (260. + 100. * kb) + ang * 1.4 + 1.5 * sin(ang * 3. - ky * 80.));
      pBump += (.0011 + .0034 * kb) * kz * (.3 + .7 * back) * kf * pRes(.025);
      pAo *= 1. - .28 * kb * kz * back * max(-kf, 0.);
      float hf = smoothstep(.1, .8, bend.y), hz = exp(-pow((r.y - .82) / .06, 2.)) * smoothstep(-.3, .7, cos(ang + side * .4));
      float hfold = sin(r.y * 200. - side * ang * 3.);
      pBump += (.001 + .0026 * hf) * hz * hfold * pRes(.03);
      pAo *= 1. - .16 * hf * hz * max(-hfold, 0.);
      pBump += .0013 * sin(ang * 4. + r.y * 11.);
      pBump += .0025 * sin(r.y * 120. + ang * 2.) * smoothstep(.1, .02, above) * step(r.y, .2);
      // The side seams, outside and in, and the hem.
      float dOut = (side * ang - 1.5708) * .06, dIn = (side * ang + 1.5708) * .06;
      pSew(pCol, pBump, pSeam(dOut, r.y, bk == 1u ? 0. : bk == 2u ? 0. : .004), thread);
      pSew(pCol, pBump, pSeam(dIn, r.y, bk == 1u ? .003 : 0.), thread);
      if (bk == 1u) pCol = mix(pCol, thread, .6 * pStitch(abs(dIn) - .009, r.y));
      pBump += .0008 * smoothstep(.012, .016, above) - .0006 * smoothstep(.003, .0, abs(above - .014));
      pCol *= 1. - .1 * pLine(above - .001, .0012);
      if (bk == 1u) {
        // Denim: indigo twill with slubs along the warp, faded where it
        // wears (thighs, knees, the creases at the hips and behind the
        // knees), roped along the outseam and the hem.
        pRough = .9; pSpec = .4; pF90 = .35; pSheen = .35;
        float slub = pNoise(vec3(arc * 700., r.y * 40., side * 3.)) - .5, mott = pNoise(vec3(arc * 150., r.y * 26., side * 5.)) - .5;
        pCol *= 1. + .22 * slub * pRes(.003) + .12 * mott * pRes(.015);
        pBump += .0002 * sin((r.y + arc * .5) / .0016 * 6.2832) * pRes(.0016);
        float wear = .16 * exp(-pow((r.y - .62) / .12, 2.)) * smoothstep(-.2, .8, cos(ang)) + .14 * exp(-pow((r.y - .47) / .04, 2.)) * smoothstep(0., 1., cos(ang));
        float whisk = smoothstep(.55, 1., sin(r.y * 180. - side * ang * 5.)) * exp(-pow((r.y - .8) / .05, 2.)) * smoothstep(-.2, .8, cos(ang + side * .6));
        float comb = smoothstep(.5, 1., sin(r.y * 240. + abs(fract(arc / .025) - .5) * 30.)) * exp(-pow((r.y - .455) / .03, 2.)) * back;
        float rope = (.5 + .5 * sin((r.y - abs(dOut) * 1.2) / .009 * 6.2832)) * smoothstep(.008, .002, abs(dOut)) + (.5 + .5 * sin((arc - above) / .012 * 6.2832)) * smoothstep(.02, .006, above);
        float fade = clamp(wear + (.22 * whisk + .2 * comb) * pRes(.02) + .25 * rope * pRes(.012), 0., 1.);
        pCol = mix(pCol, pCol * vec3(1.45, 1.55, 1.5) + vec3(.012, .016, .022), fade);
      } else if (bk == 2u) {
        // Suit wool, pressed to a crease down the front.
        pRough = .72; pSpec = .45; pF90 = .4; pSheen = .3;
        float cr = pLine(arc, .0012);
        pBump += .0007 * smoothstep(.05, .0, abs(ang));
        pCol *= 1. + .12 * cr;
        pCol *= 1. + .06 * (pNoise(vec3(arc * 600., r.y * 600., 1.)) - .5) * pRes(.003);
      } else if (bk == 3u) {
        // Sportswear, a piped stripe down the outside.
        pRough = .55; pSpec = .8; pF90 = .7; pSheen = .2;
        pCol = mix(pCol, vec3(.72), pLine(dOut, .0035));
      } else {
        pRough = .86;
        pBump += .00018 * sin((r.y - ang * .05) * 1500.) * fine * pRes(.004);
        pCol *= 1. + .05 * (pNoise(vec3(arc * 300., r.y * 300., 2.)) - .5) * pRes(.006);
      }
    } else if (pSkinW < .5) pRough = .5;
  }
  if (pZ == 10) {
    float ang = atan(r.x, r.z);
    pBump += .004 * sin(ang * 11. + vPInfo.z * 2.) * smoothstep(.15, 1., vPInfo.z) * (pUp > .5 ? .5 : 1.);
    pBump -= .0008 * smoothstep(.97, 1., vPInfo.z);
    if (pCoat) {
      // A coat's skirt: its centre back seam and vent, side seams, the hem
      // turned up and stitched.
      if (!pParted || r.z < 0.) pSew(pCol, pBump, pSeam(r.x, r.y, 0.), thread);
      pSew(pCol, pBump, pSeam((abs(ang) - 1.5708) * .17, r.y, .0055), thread);
      pCol *= 1. - .3 * pLine(r.x - .012, .0008) * step(r.z, 0.) * step(.55, vPInfo.z);
      pCol = mix(pCol, thread, .5 * pStitch((1. - vPInfo.z) * .55 - .035, ang));
    }
  }
  if (pCoat) {
    // The coat's own cloth: wool with a soft nap, mottled and flecked, a
    // herringbone on some, its fibres catching the light; a down jacket's
    // glossy nylon puffed between stitched baffles (closer on the sleeves)
    // that pinch in at their seams; a tailored jacket's twill.
    float ax = abs(r.x);
    if (pOuter == 2u) {
      float k = pZ == 2 ? .065 : .075, q = fract((r.y - .9) / k), d = min(q, 1. - q) * k;
      // Puffed fuller toward the foot of each baffle, flat at the zip.
      float flt = pZ == 1 && ((pF3 >> 2u) & 3u) == 3u ? smoothstep(.008, .02, ax) : 1.;
      pRough = .4; pSpec = 1.05; pF90 = 1.; pSheen = .12;
      {
        float sq = max(sin(3.1416 * q), .04), w = 1. + .2 * (.5 - q);
        float dhdq = k * .1 * (.8 * pow(sq, -.2) * cos(3.1416 * q) * 3.1416 * w - .2 * pow(sq, .8));
        pBumpG += clamp(dhdq / k, -1.2, 1.2) * flt * pDy;
      }
      // The stitched seam pinches in: a dark crease, puckers either side.
      float crease = exp(-pow(d / .0045, 2.));
      pAo *= 1. - .5 * crease * flt;
      pCol *= 1. - .35 * pLine(d, .0008) * flt;
      float around = pZ == 2 ? atan(r.x - sign(r.x) * .175, r.z + .01) * .042 : atan(r.x, r.z + .01) * .15;
      pBump += .0006 * sin(around / .011 * 6.2832 + q * 3.) * exp(-pow(d / .01, 2.)) * pRes(.016) * flt;
      if (pZ == 1) {
        float above = vPInfo.x;
        // The hem's elastic binding, and pockets: a welt slanting down
        // each side of the front.
        float bind = smoothstep(.018 + pPx, .018 - pPx, above);
        pCol = mix(pCol, pCol * .55 + .004, bind);
        pRough = mix(pRough, .8, bind);
        pCol *= 1. - .3 * pLine(above - .018, .001);
        float pw = ax - .1 - (r.y - .93) * .22;
        float pk = step(.93, r.y) * step(r.y, 1.06) * step(.0, r.z);
        pCol *= 1. - .5 * pLine(pw, .0012) * pk;
        pBump -= .0008 * smoothstep(.003, .0, abs(pw)) * pk;
      }
    } else if (pOuter == 1u) {
      float nap = pNoise(r * vec3(380., 300., 380.)), fleck = pNoise(r * 1300.);
      float mott = pNoise(r * vec3(90., 70., 90.));
      pRough = .94; pSpec = .3; pF90 = .28; pSheen = .85;
      pBump += .0004 * (nap - .5) * pRes(.006);
      pCol *= (.94 + .12 * mott) * (1. + .14 * (nap - .5) * pRes(.006) + .18 * smoothstep(.82, .95, fleck) * pRes(.0025));
      if (fract(pV * 11.) < .35) {
        // Herringbone: twill whose slant turns every column.
        float ang = pZ == 2 ? atan(r.x - sign(r.x) * .175, r.z + .01) * .042 : atan(r.x, r.z + .01) * .15;
        float col = fract(ang / .014), dir = step(.5, col) * 2. - 1.;
        float tw = sin((r.y + dir * (col - .5) * .014 * 1.6) / .0045 * 6.2832);
        pCol *= 1. + .09 * tw * pRes(.0045);
        pBump += .00025 * tw * pRes(.0045);
      }
      if (pZ == 1) {
        // A short coat's pocket flaps at the hips.
        float pk = max(abs(ax - .1) - .06, abs(r.y - .975) - .022);
        pCol *= 1. - .35 * pLine(pk, .0008) * step(.0, r.z) * step(r.y - vPInfo.x, .93);
        pAo *= 1. - .3 * smoothstep(.006, .0, abs(r.y - .953)) * step(abs(ax - .1), .06) * step(.0, r.z) * step(r.y - vPInfo.x, .93);
        pCol = mix(pCol, thread, .4 * pStitch(pk + .005, r.x + r.y) * step(.0, r.z) * step(r.y - vPInfo.x, .93));
      }
    } else {
      pRough = .72; pSpec = .45; pF90 = .4; pSheen = .3;
      pBump += .00018 * sin((r.y + r.x * .5) * 1500.) * pRes(.0042);
      pCol *= 1. + .05 * (pNoise(r * 500.) - .5) * pRes(.004);
      if (pZ == 1) {
        // A tailored jacket's breast pocket and flap pockets.
        float wp = max(abs(r.x - .085) - .045, abs(r.y - 1.235 + (r.x - .085) * .12) - .008);
        pCol *= 1. - .3 * pLine(wp, .0007) * step(.0, r.z);
        float pk = max(abs(ax - .1) - .06, abs(r.y - .975) - .02);
        pCol *= 1. - .3 * pLine(pk, .0007) * step(.0, r.z);
        pAo *= 1. - .25 * smoothstep(.005, .0, abs(r.y - .955)) * step(abs(ax - .1), .06) * step(.0, r.z);
      }
    }
  }
  if (pZ == 5) {
    // Shoes: soles, laces, toe caps. A trainer's rubber sole stands up
    // round the foot, white on most, with a line round it and a bumper over
    // the toe; a leather shoe's thin sole has its welt stitched above it and
    // a heel; laces cross between eyelets over the tongue.
    float cx = r.x - sign(r.x) * .087, ax = abs(cx);
    bool leather = ((pF2 >> ${PEOPLE_F2.leather}u) & 1u) == 1u;
    vec3 shoe = vPColB;
    float soleH = leather ? .016 : .024 + .012 * smoothstep(.17, .2, r.z);
    float inSole = smoothstep(soleH + pPx * .6, soleH - pPx * .6, r.y);
    vec3 soleC = leather ? vec3(.025, .02, .017) : fract(pV * 3.) < .72 ? vec3(.74, .72, .68) : dot(shoe, vec3(.33)) < .05 ? vec3(.02) : vec3(.35, .22, .1);
    pCol = mix(shoe, soleC, inSole);
    pCol *= 1. - .35 * pLine(r.y - soleH, .0008) - .2 * pLine(r.y - .006, .0008) * inSole;
    if (leather) {
      pRough = mix(.28 + .15 * smoothstep(.06, .1, r.y) * smoothstep(.0, .05, r.z), .6, inSole);
      pSpec = 1.1; pF90 = 1.; pSheen = 0.;
      pCol = mix(pCol, vec3(.3, .26, .2) * shoe * 3., .5 * pStitch(r.y - soleH - .003, r.z) * (1. - inSole));
      // The toe cap's seam, creases across the vamp, the heel block.
      pCol *= 1. - .3 * pLine(r.z - .145 - 8. * cx * cx, .0007) * step(.03, r.y);
      pBump += .0004 * sin(r.z / .004 * 6.2832) * exp(-pow((r.z - .095) / .012, 2.)) * pRes(.004) * step(.05, r.y);
      pCol *= 1. - .3 * step(r.z, -.03) * inSole;
    } else {
      pRough = mix(.75, .55, inSole); pSpec = mix(.5, .7, inSole); pF90 = .5; pSheen = mix(.35, .05, inSole);
      pBump += .0007 * inSole * step(.17, r.z);
      pCol *= 1. + .05 * (pNoise(r * vec3(900., 900., 900.)) - .5) * pRes(.003) * (1. - inSole);
    }
    // Laces: rows of eyelets either side of the tongue, the lace crossing
    // between them.
    float lz = (r.z - .012) / (leather ? .019 : .015), lu = cx / .019;
    if (r.y > .04 && lz > 0. && lz < (leather ? 4.6 : 6.6) && ax < .024) {
      vec3 laceC = leather ? vec3(.02) : fract(pV * 5.) < .25 ? shoe * .8 : vec3(.72, .71, .68);
      float x1 = abs(fract(lz + lu * .5) - .5), x2 = abs(fract(lz - lu * .5) - .5);
      float lace = max(smoothstep(.16, .08, x1), smoothstep(.16, .08, x2) * step(.5, fract(lz * .5 + .25))) * step(abs(lu), 1.05);
      lace *= pRes(.012);
      float eye = smoothstep(.0028, .0018, length(vec2(ax - .02, (fract(lz) - .5) * (leather ? .019 : .015))));
      pCol = mix(pCol, pCol * .55, .7 * smoothstep(.9, 1.1, abs(lu)) * pRes(.012));
      pCol = mix(pCol, laceC, lace * .9);
      pCol = mix(pCol, leather ? pCol * .4 : vec3(.3, .3, .32), eye * pRes(.008));
      pBump += .0008 * lace + .0004 * eye;
    }
  }
  if (pZ >= 13 && pZ <= 15) {
    vec3 c = pZ == 13 ? vec3(.205, .93, .03) : pZ == 14 ? vec3(0., 1.17, -.168) : vec3(.19, .53, .005);
    vec3 hs = pZ == 13 ? vec3(.0325, .095, .125) : pZ == 14 ? vec3(.14, .2, .065) : vec3(.035, .135, .16);
    vec3 q = abs(r - c) - hs;
    float e = max(q.y, max(q.x, q.z));
    float edge = pLine(e + .006, .0006) * step(-.012, e);
    pBump -= .0004 * edge;
    pCol *= 1. - .14 * edge;
    pCol = mix(pCol, min(pCol * 1.6 + .02, vec3(.7)), .4 * pStitch(e + .01, r.x + r.y + r.z));
    pRough = dot(pCol, vec3(.33)) < .05 ? .42 : .75;
    if (pZ == 14) pCol *= 1. - .3 * smoothstep(.0016, .0, abs(r.y - 1.355)) * step(abs(r.x), .12);
  }
}
`;
const peopleFragmentNormal = `
#include <normal_fragment_maps>
#ifdef PEOPLE_NEAR
{
  vec2 pdH = vec2(dFdx(pBump), dFdy(pBump)) + pBumpG;
  normal = pPerturb(-vViewPosition, normal, pdH, faceDirection);
}
#endif
`;
// Light on skin, hair and cloth, in three's lighting: skin takes light round
// its edge, red furthest (a subsurface look); hair adds a strand highlight
// across its fall (shifted toward the root, white) and a broader, tinted one
// toward the ends, and a softer edge to its shading; cloth has a sheen at
// its edges, in sun and in the sky's light.
const peopleLights = () =>
  T.ShaderChunk.lights_physical_pars_fragment
    .replace(
      'vec3 irradiance = dotNL * directLight.color;',
      `vec3 irradiance = dotNL * directLight.color;
	// The sun as the head's own forms let it through.
	float pSunK = pSelf < 1. && dot( directLight.direction, pSunV ) > .999 ? pSelf : 1.;
	irradiance *= pSunK;
	vec3 pIrr = irradiance;
	float pNL = dot( geometryNormal, directLight.direction );
	if ( pSkinW > 0. ) {
		// Light scattered under the skin: red light reaches round past the
		// terminator, which glows warm, while the lit side keeps its shape.
		vec3 pWrap = clamp( ( vec3( pNL ) + vec3( .2, .085, .05 ) ) / vec3( 1.2, 1.085, 1.05 ), 0., 1. );
		pWrap += vec3( .07, .012, .004 ) * smoothstep( -.3, .05, pNL ) * smoothstep( .5, .05, pNL );
		// Where the face shades itself, light scattered in from the sunlit
		// skin nearby keeps the shadow warm rather than grey.
		pIrr = mix( pIrr, pWrap * directLight.color * ( pSunK + ( 1. - pSunK ) * vec3( .16, .05, .025 ) ), pSkinW );
		// Light through the ears with the light behind them.
		if ( pTrans > 0. ) reflectedLight.directDiffuse += directLight.color * pSunK * pTrans * pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 2. ) * material.diffuseColor * vec3( .55, .12, .06 );
#ifndef PEOPLE_FAR
		// The oily film's own, sharper sheen over the skin's.
		if ( pOil > 0. ) {
			PhysicalMaterial pM = material;
			pM.roughness = .3;
			reflectedLight.directSpecular += irradiance * pOil * pSkinW * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, pM );
		}
#endif
	}
	if ( pHairW > 0. ) {
		// Hair, after Kajiya and Kay with Marschner's two lobes: light glances
		// off the strands' scales in a white band a little toward the roots,
		// and comes back out through them in a broader band toward the tips,
		// tinted by the hair; both run across the strands, so a head of
		// straight hair wears a ring of light. Each strand's own tilt breaks
		// the bands into locks near by (pHairShift); a wet strand is smoother
		// and its band sharper (pHairE).
		vec3 pH = normalize( directLight.direction + geometryViewDir );
		vec3 pT1 = normalize( pHairT + geometryNormal * ( .1 + pHairShift ) ), pT2 = normalize( pHairT - geometryNormal * ( .12 - pHairShift ) );
		float pa = dot( pT1, pH ), pb = dot( pT2, pH );
		float pS1 = pow( max( 1. - pa * pa, 0. ), pHairE ), pS2 = pow( max( 1. - pb * pb, 0. ), 20. );
		reflectedLight.directSpecular += directLight.color * pSunK * pHairS * smoothstep( -.2, .4, pNL ) * ( pHairR * pS1 * ( 1. - .6 * pHairThin ) + .45 * pS2 * ( material.diffuseColor * 1.3 + .003 ) );
		pIrr = mix( pIrr, directLight.color * clamp( pNL * .62 + .38, 0., 1. ) * smoothstep( -.4, .1, pNL ), .55 );
		// Hair is a loose mass that light crosses strand to strand: the side
		// turned from the light (the inside of a bob by the cheek) keeps some.
		pIrr += directLight.color * pSunK * .2 * smoothstep( .1, -.6, pNL );
		// Light through thin hair with the light behind it: a warm glow
		// tinted by the hair, strongest straight into the light.
		float pTr = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 3. ) * pHairThin;
		reflectedLight.directDiffuse += directLight.color * pTr * ( material.diffuseColor * 2.2 + vec3( .02, .011, .005 ) );
	}
#ifndef PEOPLE_FAR
	if ( pSheen > 0. ) {
		// Cloth's fibres light up toward its edges, round past the light's
		// terminator a little.
		float pNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.directDiffuse += directLight.color * smoothstep( -.25, .5, pNL ) * pSheen * pow( 1. - pNV, 4. ) * BRDF_Lambert( material.diffuseColor * 1.6 + .015 );
	}
#endif`,
    )
    .replace(
      'reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}',
      'reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor ) * ( 1. + pSheen * 1.2 * pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 4. ) );\n}',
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
// Diffuse bounce from the warm display lights under the two Nakamise
// awnings. Project back into the rotated market frame from landmarks.js.
// Fade across the threshold and out at the back wall, including passers-by.
if (vPSite.z < -65. && vPSite.z > -317.) {
  float lateral = dot(vPSite.xz - vec2(-24.3,-52.),vec2(.997113,.075927));
  float across = abs(lateral);
  float spill = smoothstep(3.1,4.9,across) * (1. - smoothstep(6.4,7.85,across));
  float lift = mix(.22,1.,smoothstep(.15,1.6,vPSite.y - pFloor));
  vec3 lampDir = normalize(vec3(-sign(lateral),.8,.42));
  float wrap = max(0.,dot(inverseTransformDirection(normal,viewMatrix),lampDir) * .75 + .25);
  outgoingLight += diffuseColor.rgb * vec3(.198,.165,.132) * spill * lift * (.22 + wrap) * pAo;
}
`;

// The sky in what reflects it (the scene has no environment map): the
// hemisphere's light from the reflected direction, blurred toward the
// normal with roughness, as radiance. Glossy nylon, leather, wet eyes and
// a clear umbrella show it; matte cloth hardly does (pSpec, pF90).
const peopleSkyGlint = `
#if NUM_HEMI_LIGHTS > 0
if (pHairW > 0.) {
  // Hair mirrors the sky as it does the sun, along its strands: a soft
  // band across them where they face up toward it (the ring a head of
  // straight dark hair wears in the shade), none on hair turned to the
  // ground; no gloss of a smooth surface.
  vec3 pUp = hemisphereLights[0].direction;
  vec3 pHs = normalize(pUp + geometryViewDir);
  float ps = dot(normalize(pHairT + geometryNormal * (.1 + pHairShift)), pHs);
  float pSky = pow(max(1. - ps * ps, 0.), pHairE * .14) * smoothstep(-.2, .6, dot(geometryNormal, pUp));
  reflectedLight.indirectSpecular += hemisphereLights[0].skyColor * pSky * pHairS * pHairR * .25 * pCav;
} else {
  vec3 pRd = normalize(mix(reflect(-geometryViewDir, geometryNormal), geometryNormal, material.roughness * material.roughness));
  radiance += getHemisphereLightIrradiance(hemisphereLights[0], pRd) * RECIPROCAL_PI;
}
#endif
// The face's hollows see less of the sky (and of the light bounced round
// them: after the canyon's, below).
radiance *= pCav;
`;
// The figure's levels of detail, near to far: [name, the program's level].
// One program draws them all and takes its level from a uniform (so load
// compiles one): the close and near levels cut hair into strands with alpha
// to coverage and add cloth's relief and the hair's highlight; the far one
// leaves out the face's details, cloth's sheen, hair locks and folds.
const PEOPLE_LEVELS = ['close', 'near', 'mid', 'far'];
// The people shaders' level blocks (#ifdef PEOPLE_NEAR, #ifndef PEOPLE_FAR
// and their #else and #endif) as branches on that uniform; other
// conditionals stay as they are.
function peopleBranches(src) {
  const stack = [];
  return src
    .split('\n')
    .map((line) => {
      const t = line.trim(),
        m = t.match(/^#if(n?)def (PEOPLE_NEAR|PEOPLE_FAR)$/);
      if (m) {
        stack.push(true);
        return `if (${m[1] ? '!' : ''}${m[2] === 'PEOPLE_NEAR' ? 'pNearL' : 'pFarL'}) {`;
      }
      if (/^#if/.test(t)) stack.push(false);
      else if (t === '#else' && stack[stack.length - 1]) return '} else {';
      else if (t === '#endif' && stack.pop()) return '}';
      return line;
    })
    .join('\n');
}
const peopleLevelGlsl = 'uniform float peopleLevel;\n#define pNearL (peopleLevel < 1.5)\n#define pFarL (peopleLevel > 2.5)\n';
// The material of one level of the figure. Lit like the street (sun
// shadows, haze, the light field), never into the shadow map.
function peopleMaterial(level = 2) {
  const m = new T.MeshStandardMaterial({ roughness: 0.82, metalness: 0 }),
    lit = typeof localLighting === 'object';
  // On at every level, so all share one program; where alpha stays 1 it
  // covers fully.
  m.alphaToCoverage = true;
  m.userData.lod = { value: new T.Vector4(0, 1e9, 0, 1e4) };
  m.userData.level = { value: level };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.peopleTime = lifeTime;
    shader.uniforms.peopleLod = m.userData.lod;
    shader.uniforms.peopleLevel = m.userData.level;
    shader.uniforms.peopleStrands = { value: peopleStrandTexture() };
    shader.uniforms.peopleSun = peopleSunUniform();
    shader.uniforms.peopleWet = peopleWetUniform();
    if (lit) {
      shader.uniforms.streetCenter = localLighting.center;
      shader.uniforms.lampPower = localLighting.amount;
      shader.uniforms.streetField = localLighting.field;
    }
    shader.vertexShader = (peopleGlsl + peopleLevelGlsl + peopleVertexFunctions + shader.vertexShader)
      .replace('#include <beginnormal_vertex>', peopleBranches(peopleVertex))
      .replace('#include <begin_vertex>', 'vec3 transformed = pWorld;');
    shader.fragmentShader =
      peopleLevelGlsl +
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
        .replace('#include <color_fragment>', peopleBranches(peopleFragmentColor.replace('PEOPLE_WEAR', peopleWear).replace('PEOPLE_FABRIC', peopleFabric)))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(pRough, .2, 1.);')
        .replace('#include <normal_fragment_maps>', peopleBranches(peopleFragmentNormal))
        .replace('#include <lights_physical_pars_fragment>', peopleBranches(peopleLights()))
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= pSpec;\nmaterial.specularF90 = pF90;')
        .replace('#include <lights_fragment_end>', peopleSkyGlint + '#include <lights_fragment_end>')
        // The face's hollows see less of the light from round about: the
        // sky's and what the canyon bounces off the walls and the floor
        // (canyonShader puts that in before this include).
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= pCav;')
        .replace('#include <opaque_fragment>', peopleFragmentLight + '#include <opaque_fragment>');
    if (typeof canyonShader === 'function') canyonShader(shader, 'vPSite');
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
varying vec4 vS;
void main() {
  vec2 away = sMove.xz - cameraPosition.xz;
  float d2 = dot(away, away);
  if (d2 >= peopleLod.y) { gl_Position = vec4(0., 0., -2., 1.); return; }
  float c = cos(sMove.w), s = sin(sMove.w);
  vec2 q = position.xz * sSize.xy;
  vec3 w = vec3(sMove.x - c * q.x + s * q.y, sMove.y + .012, sMove.z - s * q.x - c * q.y);
  // Seated shadows extend from behind the seat to both planted feet.
  float seated = float(abs(sSize.y - .65) < .001);
  vS = vec4(position.xz, sSize.z * (1. - smoothstep(.45, 1., sqrt(d2) / sqrt(peopleLod.y))), seated);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`,
    fragmentShader: `varying vec4 vS;
void main() {
  float r = length(vS.xy);
  float a = vS.z * (1. - smoothstep(.15, 1., r)) * (.75 + .25 * (1. - smoothstep(0., .35, r)));
  if(vS.w > .5) {
    vec2 shoe = vec2(abs(vS.x)-.28, vS.y-.52) * vec2(3.5,3.05);
    a = max(a*.66, vS.z * (1.-smoothstep(.22,1.,length(shoe))));
  }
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

// The direction toward the sun, shared by the figures (the shadows their
// heads cast on their own faces and necks) and the shadows they lay on the
// ground; people-crowd.js sets it before each view.
// Whether it rains on the crowd (at night: people-crowd.js crowdLists).
function peopleWetUniform() {
  return peopleWetUniform.u || (peopleWetUniform.u = { value: 0 });
}
function peopleSunUniform() {
  return peopleSunUniform.u || (peopleSunUniform.u = { value: new T.Vector3(-60, 62, 85).normalize() });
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
  const sun = peopleSunUniform(),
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
