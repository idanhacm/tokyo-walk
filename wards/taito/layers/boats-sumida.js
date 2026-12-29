// Boats. Generic water buses (long and low, a glazed cabin under a white
// roof, no line or company markings) run up and down the Sumida every few
// minutes each way, and small launches pass now and then; they keep to the
// channel, pass under the railway bridge, leave a wake of foam and wash,
// and light their windows and running lights after dusk. Where a boat is
// follows from life time alone, so it is where it should be on the first
// frame after any travel. On Shinobazu Pond a row of swan pedal boats lies
// moored at the boathouse pier on the boat pond, rocking a little, and
// wooden posts stand in the water for the cormorants (birds-flock.js).
// Moving ducks draw a small wake of their own here too.
const BOAT_RANGE = 900;
const boats = {
  ready: false,
  failed: false,
  path: null,
  bus: null,
  launch: null,
  wake: null,
  dock: null,
  lit: { value: 0 },
  frustum: null,
  sphere: null,
  m: null,
};
// Runs on the river: [kind, metres a second, period s, phase s, lane, direction].
// Downstream (south) boats keep to the Taitō side of the channel.
const boatRuns = [
  ['bus', 4.6, 900, 0, 0.38, 1],
  ['bus', 4.6, 900, 450, 0.38, 1],
  ['bus', 4.4, 900, 225, 0.68, -1],
  ['bus', 4.4, 900, 675, 0.68, -1],
  ['launch', 5.5, 760, 120, 0.45, 1],
  ['launch', 6.2, 820, 380, 0.62, -1],
];
// The Sumida's channel: the river polygon's widest wet run at each 25 m of
// southing, its east end on the ward's border mid-river. Returns lines at a
// fraction of the way across, from the Taitō bank out.
function boatChannel() {
  const found = data.water.find(([o]) => inside(255, -40, o));
  if (!found) return [];
  const river = found[0];
  const rows = [];
  let z0 = Infinity,
    z1 = -Infinity;
  for (let i = 1; i < river.length; i += 2) (z0 = Math.min(z0, river[i])), (z1 = Math.max(z1, river[i]));
  for (let z = z0 + 30; z < z1 - 30; z += 25) {
    const xs = [];
    edges(
      river,
      (a, b, c, d) => {
        if ((b > z) !== (d > z)) xs.push(a + ((z - b) * (c - a)) / (d - b));
      },
      true,
    );
    xs.sort((p, q) => p - q);
    // The easternmost wet run: the Sumida, not the Kanda.
    let best = null;
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 45 && (!best || xs[i] > best[0])) best = [xs[i], xs[i + 1]];
    if (best) rows.push([best[0], best[1], z]);
  }
  return rows;
}
function boatLine(rows, f) {
  const pts = [],
    cum = [0];
  for (const [a, b, z] of rows) pts.push(a + (b - a) * f, z);
  // Smooth the line a little.
  for (let k = 0; k < 2; k++)
    for (let i = 2; i < pts.length - 2; i += 2) pts[i] = (pts[i - 2] + pts[i] * 2 + pts[i + 2]) / 4;
  for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
  return { pts, cum, len: cum[cum.length - 1] };
}
// The point s metres along a line, written to out[0] and out[1].
function boatPoint({ pts, cum }, s, out) {
  let i = 1;
  while (i < cum.length - 1 && cum[i] < s) i++;
  const f = clamp((s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), 0, 1);
  out[0] = pts[i * 2 - 2] + (pts[i * 2] - pts[i * 2 - 2]) * f;
  out[1] = pts[i * 2 - 1] + (pts[i * 2 + 1] - pts[i * 2 - 1]) * f;
}
// Where a boat is s metres along a line, and its heading. The line is made of
// straight runs, so the heading is that of the chord between the points
// BOAT_CHORD either side: a hull's length apart, it swings round a bend
// gradually. It depends on s alone, like the place.
const BOAT_CHORD = 15,
  boatAhead = [0, 0];
function boatAt(line, s, out) {
  boatPoint(line, s + BOAT_CHORD, boatAhead);
  boatPoint(line, s - BOAT_CHORD, out);
  out[2] = Math.atan2(boatAhead[1] - out[1], boatAhead[0] - out[0]);
  boatPoint(line, s, out);
  return out;
}
// A little mesh builder: boxes and lofted hulls with colours and a glow
// flag (1 windows, 2 red, 3 green, 4 white running lights).
function boatBuilder() {
  const P = [],
    N = [],
    C = [],
    G = [];
  const col = new T.Color();
  const face = (a, b, c, d, n, hex, glow = 0) => {
    col.setHex(hex);
    for (const v of [a, b, c, a, c, d]) {
      P.push(...v);
      N.push(...n);
      C.push(col.r, col.g, col.b);
      G.push(glow);
    }
  };
  const box = (x0, y0, z0, x1, y1, z1, hex, glow = 0, sides = 63) => {
    const p = (x, y, z) => [x, y, z];
    if (sides & 1) face(p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1), [1, 0, 0], hex, glow);
    if (sides & 2) face(p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), p(x0, y0, z0), [-1, 0, 0], hex, glow);
    if (sides & 4) face(p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), [0, 1, 0], hex, glow);
    if (sides & 8) face(p(x0, y0, z1), p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), [0, -1, 0], hex, glow);
    if (sides & 16) face(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), [0, 0, 1], hex, glow);
    if (sides & 32) face(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), [0, 0, -1], hex, glow);
  };
  // A hull from stern to bow: stations [x, half beam, bottom y, top y],
  // painted dark below band and light above.
  const hull = (st, band, low, high) => {
    for (let i = 0; i + 1 < st.length; i++) {
      const [xa, wa, ba, ta] = st[i],
        [xb, wb, bb, tb] = st[i + 1];
      for (const s of [-1, 1]) {
        // Sides in two colours: below the band and above.
        const mid = (y0, y1, hex) => {
          const n = [0, 0.15, s];
          const A = [xa, y0, s * wa],
            B = [xb, y0, s * wb],
            Cc = [xb, y1, s * wb],
            D = [xa, y1, s * wa];
          if (s > 0) face(A, B, Cc, D, n, hex);
          else face(B, A, D, Cc, [0, 0.15, -1], hex);
        };
        mid(Math.max(ba, bb), band, low);
        mid(band, Math.min(ta, tb), high);
      }
      // The deck.
      face([xa, ta, -wa], [xa, ta, wa], [xb, tb, wb], [xb, tb, -wb], [0, 1, 0], 0x8d8f8c);
    }
    const [xs, ws, , ts] = st[0];
    face([xs, -0.6, ws], [xs, ts, ws], [xs, ts, -ws], [xs, -0.6, -ws], [-1, 0, 0], high);
  };
  const geometry = () => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
    g.setAttribute('boatGlow', new T.Float32BufferAttribute(G, 1));
    return g;
  };
  return { box, face, hull, geometry };
}
// The water bus: 30 m long, a glazed saloon nearly the length of the hull.
function boatBusGeometry() {
  const B = boatBuilder(),
    white = 0xe8e9e6,
    navy = 0x1d2a3a;
  const st = [];
  for (let i = 0; i <= 12; i++) {
    const x = -15 + i * 2.5,
      bow = Math.max(0, (x - 4) / 11),
      w = 3.1 * Math.sqrt(Math.max(0.02, 1 - bow * bow)),
      top = 1.0 + 0.35 * bow * bow;
    st.push([x, w, -0.6, top]);
  }
  B.hull(st, 0.32, navy, white);
  // A rubbing strake.
  B.box(-15, 0.95, -3.16, 5, 1.08, 3.16, 0x5c6a78, 0, 3 | 16 | 32);
  // The saloon: low walls, a long band of glass, pillars, the roof.
  B.box(-10, 1.0, -2.75, 9, 1.55, 2.75, white);
  B.box(-10, 1.55, -2.72, 9, 2.75, 2.72, 0x1b2228, 1);
  for (let x = -10; x <= 9; x += 1.9) B.box(x - 0.09, 1.55, -2.76, x + 0.09, 2.75, 2.76, white, 0, 3 | 16 | 32);
  B.box(9, 1.0, -2.4, 10.6, 2.75, 2.4, 0x1b2228, 1, 1 | 16 | 32);
  B.box(-10.2, 2.75, -2.95, 10.7, 2.98, 2.95, 0xf2f2ef);
  B.box(-9.2, 2.98, -2.4, 9.6, 3.08, 2.4, 0xc9ccce);
  // The wheelhouse forward on the roof.
  B.box(5.4, 3.08, -1.4, 8.6, 3.75, 1.4, white);
  B.box(7.6, 3.2, -1.38, 8.65, 3.7, 1.38, 0x1b2228, 1, 1 | 16 | 32);
  B.box(5.3, 3.75, -1.55, 8.8, 3.86, 1.55, 0xf2f2ef);
  // Running lights: white mast light, red to port (left), green to starboard.
  B.box(6.9, 3.86, -0.08, 7.1, 4.6, 0.08, 0x9a9c9e);
  B.box(6.92, 4.6, -0.1, 7.12, 4.75, 0.1, 0xfff8e8, 4);
  B.box(8.0, 3.3, -1.52, 8.3, 3.45, -1.4, 0xa01010, 2);
  B.box(8.0, 3.3, 1.4, 8.3, 3.45, 1.52, 0x10a030, 3);
  // The open stern deck with its rail.
  for (const z of [-2.9, 2.9]) B.box(-15, 1.7, z - 0.03, -10, 1.76, z + 0.03, 0xd8d8d4);
  B.box(-15.03, 1.0, -2.9, -14.97, 1.76, 2.9, 0xd8d8d4, 0, 1 | 2);
  for (let x = -15; x <= -10; x += 1.25) for (const z of [-2.9, 2.9]) B.box(x - 0.03, 1.0, z - 0.03, x + 0.03, 1.7, z + 0.03, 0xd8d8d4);
  return B.geometry();
}
// A small launch: 8 m, a cabin forward, an open well aft.
function boatLaunchGeometry() {
  const B = boatBuilder(),
    hullC = 0xdfe0dc;
  const st = [];
  for (let i = 0; i <= 8; i++) {
    const x = -4 + i,
      bow = Math.max(0, (x - 0.5) / 3.5),
      w = 1.25 * Math.sqrt(Math.max(0.03, 1 - bow * bow));
    st.push([x, w, -0.45, 0.75 + 0.25 * bow * bow]);
  }
  B.hull(st, 0.18, 0x2c3c52, hullC);
  B.box(-0.6, 0.75, -0.95, 1.8, 1.55, 0.95, 0xeeeeea);
  B.box(1.2, 0.95, -0.92, 1.85, 1.45, 0.92, 0x1b2228, 1, 1 | 16 | 32);
  B.box(-0.7, 1.55, -1.05, 1.95, 1.62, 1.05, 0x5d7085);
  B.box(-4.05, 0.2, -0.25, -3.7, 0.9, 0.25, 0x2a2b2e);
  B.box(0.3, 1.62, -0.05, 0.4, 2.3, 0.05, 0x9a9c9e);
  B.box(0.28, 2.3, -0.07, 0.42, 2.4, 0.07, 0xfff8e8, 4);
  B.box(1.7, 1.2, -1.0, 1.85, 1.3, -0.94, 0xa01010, 2);
  B.box(1.7, 1.2, 0.94, 1.85, 1.3, 1.0, 0x10a030, 3);
  return B.geometry();
}
// A swan pedal boat: a round white tub with a canopy, raised wings and a
// long neck to an orange-billed head, 2.9 m long. Origin at the waterline.
function boatSwanGeometry() {
  const B = boatBuilder(),
    white = 0xf1f0ea;
  const st = [];
  for (let i = 0; i <= 8; i++) {
    const x = -1.4 + i * 0.35,
      t = (x + 1.4) / 2.8,
      w = 0.78 * Math.sin(Math.min(PI, 0.35 + t * 2.6)) ** 0.5 + 0.05;
    st.push([x, w, -0.25, 0.55 + 0.1 * Math.cos(t * PI)]);
  }
  B.hull(st, 0.02, 0x8b8e8a, white);
  // Raised wings along the sides.
  for (const s of [-1, 1]) {
    const z = s * 0.82;
    B.face([-1.3, 0.55, z], [0.6, 0.55, z], [0.3, 0.98, z * 1.04], [-1.15, 1.1, z * 1.02], [0, 0.2, s], white);
    B.face([0.6, 0.55, z], [-1.3, 0.55, z], [-1.15, 1.1, z * 1.02], [0.3, 0.98, z * 1.04], [0, 0.2, -s], white);
  }
  // The canopy on four posts.
  for (const x of [-0.9, 0.25]) for (const z of [-0.6, 0.6]) B.box(x - 0.03, 0.55, z - 0.03, x + 0.03, 1.45, z + 0.03, 0xdedfd9);
  B.box(-1.05, 1.45, -0.72, 0.42, 1.52, 0.72, white);
  // Seats inside.
  B.box(-0.75, 0.55, -0.55, -0.35, 0.72, 0.55, 0x5f7f9a);
  // The neck in segments, curving up and forward, and the head.
  let prev = null;
  for (let i = 0; i <= 7; i++) {
    const t = i / 7,
      x = 0.75 + 0.55 * t - 0.15 * Math.sin(t * PI),
      y = 0.55 + 1.25 * Math.sin(t * PI * 0.5) ** 0.8,
      r = 0.16 - 0.07 * t;
    if (prev) B.box(Math.min(prev[0], x) - r, prev[1], -r, Math.max(prev[0], x) + r, y + 0.02, r, white);
    prev = [x, y];
  }
  const [hx, hy] = prev;
  B.box(hx - 0.14, hy, -0.12, hx + 0.2, hy + 0.2, 0.12, white);
  B.box(hx + 0.2, hy + 0.04, -0.06, hx + 0.42, hy + 0.12, 0.06, 0xe2711d);
  B.box(hx + 0.18, hy + 0.06, -0.125, hx + 0.24, hy + 0.15, 0.125, 0x161616, 0, 16 | 32);
  return B.geometry();
}
// The boathouse pier and the cormorants' posts, one static mesh.
function boatDockGeometry(dock) {
  const B = boatBuilder();
  if (dock) {
    const { x, z, dx, dz, n } = dock,
      len = n * 1.9 + 2,
      nx = -dz,
      nz = dx;
    // A floating pier of boards along the bank, with a rail on the shore side.
    const at = (s, o, y) => [x + dx * s + nx * o, y, z + dz * s + nz * o];
    for (let s = -1; s < len; s += 0.32) {
      const shade = (Math.floor(s * 7) % 3) * 0x050403;
      B.face(at(s, 0, 0.32), at(s + 0.3, 0, 0.32), at(s + 0.3, 2.2, 0.32), at(s, 2.2, 0.32), [0, 1, 0], 0x8a7a64 - shade);
    }
    B.face(at(-1, 2.2, 0.32), at(len, 2.2, 0.32), at(len, 2.2, 0.0), at(-1, 2.2, 0.0), [nx, 0, nz], 0x55504a);
    B.face(at(len, 0, 0.32), at(-1, 0, 0.32), at(-1, 0, 0.0), at(len, 0, 0.0), [-nx, 0, -nz], 0x55504a);
    for (let s = -1; s < len; s += 2) {
      const [px, , pz] = at(s, 0.1, 0);
      B.box(px - 0.05, 0.32, pz - 0.05, px + 0.05, 1.3, pz + 0.05, 0x6b6156);
    }
    const [ax, , az] = at(-1, 0.1, 0),
      [bx, , bz] = at(len, 0.1, 0);
    for (const y of [1.25, 0.8]) {
      const P = [ax, y, az],
        Q = [bx, y, bz];
      B.face(P, Q, [Q[0], y + 0.06, Q[2]], [P[0], y + 0.06, P[2]], [nx, 0, nz], 0x6b6156);
      B.face(Q, P, [P[0], y + 0.06, P[2]], [Q[0], y + 0.06, Q[2]], [-nx, 0, -nz], 0x6b6156);
    }
  }
  for (const [px, pz, h] of birdPosts) {
    const k = 8;
    for (let i = 0; i < k; i++) {
      const a = (i / k) * 2 * PI,
        b = ((i + 1) / k) * 2 * PI,
        r = 0.13;
      const A = [px + Math.cos(a) * r, -0.4, pz + Math.sin(a) * r],
        Bp = [px + Math.cos(b) * r, -0.4, pz + Math.sin(b) * r];
      B.face(Bp, A, [A[0], h, A[2]], [Bp[0], h, Bp[2]], [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)], 0x4a3f33);
      B.face([px, h, pz], [Bp[0], h, Bp[2]], [A[0], h, A[2]], [px, h, pz], [0, 1, 0], 0x5a4e40);
    }
  }
  return B.geometry();
}
// Shared boat material: painted vertex colours, windows that light after
// dusk, running lights at night, and the street's light field.
function boatMaterial(rock) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.boatLit = boats.lit;
    shader.uniforms.boatTime = lifeTime;
    shader.vertexShader =
      'attribute float boatGlow;\nvarying float vBoatGlow;\nuniform float boatTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
  vBoatGlow = boatGlow;` +
          (rock
            ? `
  #ifdef USE_INSTANCING
  float boatPh = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .23;
  #else
  float boatPh = 0.;
  #endif
  float boatRoll = sin(boatTime * 1.3 + boatPh) * .025, boatPitch = sin(boatTime * .9 + boatPh * 1.7) * .018;
  transformed.y += transformed.z * boatRoll + transformed.x * boatPitch + sin(boatTime * 1.1 + boatPh) * .02;`
            : ''),
      );
    shader.fragmentShader =
      'varying float vBoatGlow;\nuniform float boatLit;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
  // Glass: smooth, dark by day.
  if (vBoatGlow > .5 && vBoatGlow < 1.5) roughnessFactor = .08;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  if (vBoatGlow > .5) {
    vec3 boatLight = vBoatGlow < 1.5 ? vec3(1., .82, .58) * .9 : vBoatGlow < 2.5 ? vec3(1., .08, .05) * 4. : vBoatGlow < 3.5 ? vec3(.1, 1., .3) * 4. : vec3(1., .96, .88) * 5.;
    totalEmissiveRadiance += boatLight * boatLit;
  }`,
        );
  };
  m.customProgramCacheKey = () => 'boat' + (rock ? 'r' : '');
  return m;
}
// Wakes: a V of foam lines from the stern and the churned wash behind it,
// fading astern. Laid on the water as quads, one per boat or duck.
function boatWakeMaterial() {
  return new T.ShaderMaterial({
    uniforms: { wakeLight: { value: 1 }, wakeTime: lifeTime },
    vertexShader: `attribute vec4 wakeInfo;
varying vec2 vW;
varying vec2 vInfo;
uniform float wakeTime;
void main() {
  vW = position.xz;
  vInfo = wakeInfo.xy;
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * viewMatrix * p;
}`,
    fragmentShader: `varying vec2 vW;
varying vec2 vInfo;
uniform float wakeLight;
uniform float wakeTime;
float wakeNoise(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  // vW.x: 0 at the stern to 1 far astern; vW.y: -1 to 1 across.
  float a = clamp(vW.x, 0., 1.), c = vW.y;
  float arm = abs(abs(c) - (.18 + .82 * sqrt(a)));
  float lines = exp(-arm * arm / (.0025 + .01 * a)) * (1. - a) * (1. - a);
  float ripple = .5 + .5 * sin((abs(c) * 3. - a * 5.) * 14. + vInfo.y * 7.);
  float wash = exp(-c * c / (.02 + .1 * a)) * (1. - a) * (1. - a) * (.55 + .45 * wakeNoise(vec2(vW.x * 80., c * 12.) + vInfo.y));
  float alpha = (lines * (.55 + .45 * ripple) * .7 + wash * .75) * vInfo.x;
  gl_FragColor = vec4(vec3(.82, .86, .86) * wakeLight, clamp(alpha, 0., .85));
}`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
}
function boatsReady() {
  if (boats.ready) return true;
  if (boats.failed || typeof T === 'undefined' || !renderer) return false;
  try {
    const rows = boatChannel();
    boats.lines = rows.length > 8 ? [0.32, 0.38, 0.45, 0.62, 0.68, 0.76].reduce((o, f) => ((o[f] = boatLine(rows, f)), o), {}) : null;
    const mat = boatMaterial(true),
      still = boatMaterial(false);
    // Each boat mesh is culled by the sphere around its boats (boatsPlace
    // works it out afresh), so nothing is drawn while the boats are out of view.
    const inst = (geo, cap, material) => {
      const mesh = new T.InstancedMesh(geo, material, cap);
      mesh.count = 0;
      mesh.visible = false;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      if (typeof reflectWard === 'function') mesh.layers.enable(1);
      scene.add(mesh);
      return mesh;
    };
    boats.bus = inst(boatBusGeometry(), 4, mat);
    boats.launch = inst(boatLaunchGeometry(), 2, mat);
    // The wakes.
    const wq = new T.PlaneGeometry(1, 2);
    wq.rotateX(-PI / 2);
    wq.translate(0.5, 0, 0);
    const info = new T.InstancedBufferAttribute(new Float32Array(80 * 4), 4);
    info.setUsage(T.DynamicDrawUsage);
    wq.setAttribute('wakeInfo', info);
    boats.wake = new T.InstancedMesh(wq, boatWakeMaterial(), 80);
    Object.assign(boats.wake, { count: 0, visible: false, renderOrder: 3 });
    boats.wake.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(boats.wake);
    // The swan boats at the boathouse, and the pier and posts.
    boats.dock = boatDockPlace();
    const swans = inst(boatSwanGeometry(), 24, mat);
    const M = new T.Matrix4(),
      d = boats.dock;
    if (d) {
      let n = 0;
      const rnd = random(4411);
      for (let i = 0; i < d.n; i++) {
        const s = 0.6 + i * 1.9,
          x = d.x + d.dx * s - d.dz * 3.9,
          z = d.z + d.dz * s + d.dx * 3.9;
        if (!birdWet(x, z)) continue;
        // Bows out to the water, sterns to the pier, a little askew.
        const yaw = Math.atan2(d.dx, -d.dz) + (rnd() - 0.5) * 0.12;
        M.makeRotationY(-yaw).setPosition(x, 0.0, z);
        swans.setMatrixAt(n++, M);
      }
      swans.count = n;
      swans.visible = n > 0;
      swans.instanceMatrix.needsUpdate = true;
      swans.computeBoundingSphere();
    }
    boats.swans = swans;
    const dock = new T.Mesh(boatDockGeometry(d), still);
    dock.receiveShadow = true;
    dock.castShadow = false;
    if (typeof reflectWard === 'function') dock.layers.enable(1);
    scene.add(dock);
    boats.dockMesh = dock;
    boats.frustum = new T.Frustum();
    boats.view = new T.Matrix4();
    boats.sphere = new T.Sphere(new T.Vector3(), 20);
    boats.m = new T.Matrix4();
    boats.q = new T.Quaternion();
    boats.e = new T.Euler();
    boats.v = new T.Vector3();
    boats.one = new T.Vector3(1, 1, 1);
    boats.sc = new T.Vector3(1, 1, 1);
  } catch (e) {
    boats.failed = true;
    console.warn('boats: none', e);
    return false;
  }
  boats.ready = true;
  return true;
}
// The boathouse pier: along the east bank of the boat pond (the western
// basin of Shinobazu), found by walking west from the causeway.
function boatDockPlace() {
  const pond = data.water.find(([outer]) => inside(-2440, -150, outer));
  if (!pond) return null;
  const wet = (x, z) => inside(x, z, pond[0]);
  const bank = (z) => {
    for (let x = -2330; x > -2500; x -= 0.5) if (wet(x, z) && wet(x - 2, z) && wet(x - 4, z)) return x;
    return null;
  };
  const z0 = -178,
    z1 = -150,
    a = bank(z0),
    b = bank(z1);
  if (a === null || b === null) return null;
  const len = Math.hypot(b - a, z1 - z0),
    dx = (b - a) / len,
    dz = (z1 - z0) / len;
  // The pier lies a metre off the bank, on the water side (west).
  const nx = dz,
    nz = -dx;
  void nx;
  void nz;
  return { x: a - dz, z: z0 + dx, dx, dz, n: 12 };
}
// Places the boats on the river for life time t; returns true if one in
// view moved. Ducks' wakes are added from birds-flock.js's list.
function boatsPlace(t) {
  if (!boats.ready) return false;
  const { x, z } = player,
    out = boats.out || (boats.out = [0, 0, 0]),
    m = boats.m,
    counts = { bus: 0, launch: 0 };
  let wakes = 0,
    waking = 0,
    seen = false;
  const W = boats.wake,
    info = W.geometry.attributes.wakeInfo.array;
  boats.lit.value = mode === 2 ? 1 : mode === 1 ? 0.35 : 0;
  W.material.uniforms.wakeLight.value = mode === 2 ? 0.08 : mode === 1 ? 0.6 : 1;
  camera.updateMatrixWorld();
  boats.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  boats.frustum.setFromProjectionMatrix(boats.view);
  if (boats.lines)
    boatRuns.forEach(([kind, v, period, phase, lane, dir], i) => {
      const line = boats.lines[[0.32, 0.38, 0.45, 0.62, 0.68, 0.76].reduce((p, q) => (Math.abs(q - lane) < Math.abs(p - lane) ? q : p))];
      const run = ((t + phase) % Math.max(period, line.len / v + 90)) * v,
        s = dir > 0 ? run : line.len - run;
      if (run > line.len) return;
      boatAt(line, s, out);
      const heading = dir > 0 ? out[2] : out[2] + PI;
      if (Math.hypot(out[0] - x, out[1] - z) > BOAT_RANGE) return;
      const mesh = boats[kind];
      if (counts[kind] >= mesh.instanceMatrix.count) return;
      const bob = Math.sin(t * 1.1 + i) * 0.03;
      boats.e.set(Math.sin(t * 0.8 + i) * 0.012, -heading, Math.sin(t * 0.6 + i * 2) * 0.008, 'YXZ');
      boats.q.setFromEuler(boats.e);
      boats.v.set(out[0], bob, out[1]);
      m.compose(boats.v, boats.q, boats.one);
      mesh.setMatrixAt(counts[kind]++, m);
      // The wake is drawn on the water (surfaces-water.js): the stern, the
      // heading, the speed and the water run since setting out.
      const L = kind === 'bus' ? 70 : 38,
        stern = kind === 'bus' ? 14 : 3.8;
      if (typeof waterLane === 'object' && waking < 6) {
        const c = Math.cos(heading),
          s = Math.sin(heading),
          reach = Math.min(run, kind === 'bus' ? 340 : 200),
          mid = stern + reach / 2;
        // Only a wake in view and near enough for its waves to show.
        boats.sphere.center.set(out[0] - c * mid, 0, out[1] - s * mid);
        boats.sphere.radius = 0.66 * reach + 6;
        if (Math.hypot(boats.sphere.center.x - x, boats.sphere.center.z - z) < 700 + boats.sphere.radius && boats.frustum.intersectsSphere(boats.sphere)) {
          waterLane.wakes.value[waking].set(out[0] - c * stern, out[1] - s * stern, c, s);
          waterLane.wakeRuns.value[waking++].set(v, reach, kind === 'bus' ? 1 : 0.55, 0);
        }
      }
      boats.sphere.center.set(out[0], 1.5, out[1]);
      boats.sphere.radius = L;
      if (boats.frustum.intersectsSphere(boats.sphere)) seen = true;
    });
  if (typeof waterLane === 'object') waterLane.wakeCount.value = waking;
  for (const kind of ['bus', 'launch']) {
    const mesh = boats[kind],
      n = counts[kind];
    if (!n && !mesh.count) continue;
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  // Ducks paddling leave small wakes.
  if (typeof birds === 'object' && birds.ready)
    for (const site of birds.sites) {
      if (!site.on || site.kind !== 'water') continue;
      for (const b of site.members) {
        if (wakes >= W.instanceMatrix.count) break;
        if (!b.water || b.speed < 0.05 || Math.hypot(b.x - x, b.z - z) > 70) continue;
        const L = 2.6 * b.scale,
          h = b.h + PI;
        boats.e.set(0, -h, 0, 'YXZ');
        boats.q.setFromEuler(boats.e);
        m.compose(boats.v.set(b.x - Math.cos(b.h) * 0.1 * b.scale, 0.012, b.z - Math.sin(b.h) * 0.1 * b.scale), boats.q, boats.sc.set(L, 1, L * 0.35));
        W.setMatrixAt(wakes, m);
        info[wakes * 4] = Math.min(1, b.speed * 3) * 0.8;
        info[wakes * 4 + 1] = b.seed0;
        wakes++;
      }
    }
  if (wakes || W.count) {
    W.count = wakes;
    W.visible = wakes > 0;
    W.instanceMatrix.needsUpdate = true;
    W.geometry.attributes.wakeInfo.needsUpdate = true;
    W.computeBoundingSphere();
  }
  return seen;
}
lifeMovers.push({
  boats: true,
  move(dt, time) {
    if (!boatsReady()) return false;
    const seen = boatsPlace(time);
    // The swan boats rock on life time.
    if (boats.swans && boats.swans.visible) {
      boats.sphere.center.set(boats.dock.x, 0.5, boats.dock.z);
      boats.sphere.radius = 30;
      if (Math.hypot(boats.dock.x - player.x, boats.dock.z - player.z) < 120 && boats.frustum.intersectsSphere(boats.sphere)) return true;
    }
    return seen;
  },
});
