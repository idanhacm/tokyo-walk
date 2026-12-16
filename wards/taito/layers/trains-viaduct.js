// Commuter trains on the elevated railway (streets-viaduct.js lays a deck
// under every mapped track). The mapped rail lines are joined end to end
// into tracks where one runs straight on into the next. Each track of 350 m
// or more carries ten-car trains of stainless-steel cars with a coloured
// band (no logos, no line names), one every two to three minutes, keeping
// left where a parallel track lies beside it and easing for curves. Where
// a train is follows from life time alone, so it is where it should be
// from the first frame after any travel. Cars are 20 m long on two bogies,
// every other one with a pantograph up to the contact wire; their windows
// light after dusk.
const TRAIN_CAR = 20,
  TRAIN_PITCH = 20.5,
  TRAIN_CARS = 10,
  TRAIN_RAIL = 6.35,
  TRAIN_BOGIE = 6.9;
const trainBands = [
  [0.47, 0.73, 0.16],
  [0.0, 0.62, 0.86],
  [0.98, 0.78, 0.05],
  [0.96, 0.5, 0.12],
];
const trains = { ready: false, tracks: [], meshes: null, lit: { value: 0 }, q: [0, 0, 0, 0], r: [0, 0, 0, 0], drawn: 0 };
// Joins the mapped lines into tracks: [{ pts, cum, len }].
function trainTracks() {
  const rails = data.rail,
    key = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10),
    ends = new Map();
  rails.forEach((p, i) => {
    for (const end of [0, 1]) {
      const k = end ? key(p[p.length - 2], p[p.length - 1]) : key(p[0], p[1]);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push([i, end]);
    }
  });
  // The direction a line leaves one of its ends.
  const away = (i, end) => {
    const p = rails[i],
      n = p.length;
    const [a, b, c, d] = end ? [p[n - 2], p[n - 1], p[n - 4], p[n - 3]] : [p[0], p[1], p[2], p[3]],
      l = Math.hypot(c - a, d - b) || 1;
    return [(c - a) / l, (d - b) / l];
  };
  const next = new Map();
  for (const list of ends.values()) {
    const pairs = [];
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        if (list[i][0] === list[j][0]) continue;
        const A = away(...list[i]),
          B = away(...list[j]);
        pairs.push([A[0] * B[0] + A[1] * B[1], list[i], list[j]]);
      }
    pairs.sort((a, b) => a[0] - b[0]);
    const used = new Set();
    for (const [dot, A, B] of pairs) {
      if (dot > -0.95) break;
      const a = A.join(),
        b = B.join();
      if (used.has(a) || used.has(b)) continue;
      used.add(a);
      used.add(b);
      next.set(a, B);
      next.set(b, A);
    }
  }
  const seen = new Set(),
    out = [];
  rails.forEach((_, start) => {
    if (seen.has(start)) return;
    // Back to one end of the chain, then forward along it.
    let cur = [start, 0],
      guard = 0;
    while (next.has(cur.join()) && guard++ < 2000) {
      const o = next.get(cur.join());
      cur = [o[0], 1 - o[1]];
      if (cur[0] === start) break;
    }
    const pts = [];
    let c = cur;
    while (c && !seen.has(c[0])) {
      const [line, end] = c,
        p = rails[line];
      seen.add(line);
      // Enter at `end`, leave at the other end.
      const n = p.length / 2;
      for (let i = 0; i < n; i++) {
        const q = end ? n - 1 - i : i;
        if (pts.length && i === 0) continue;
        pts.push(p[2 * q], p[2 * q + 1]);
      }
      c = next.get([line, 1 - end].join()) || null;
    }
    const cum = [0];
    for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
    const len = cum[cum.length - 1];
    if (len >= 350) out.push({ pts, cum, len });
  });
  return out;
}
// Each track's direction of running, speed profile and timetable.
function trainPlan(track, all) {
  const { pts, cum, len } = track,
    mid = len / 2,
    q = [0, 0, 0, 0];
  trafficAt(track, mid, q);
  // Keep left: a parallel track on the right when running forwards means
  // this is the left-hand track for that direction.
  let left = 0,
    right = 0;
  for (const other of all) {
    if (other === track) continue;
    const P = other.pts;
    for (let i = 2; i < P.length; i += 2) {
      const a = P[i - 2],
        b = P[i - 1],
        dx = P[i] - a,
        dz = P[i + 1] - b,
        l2 = dx * dx + dz * dz || 1,
        t = clamp(((q[0] - a) * dx + (q[1] - b) * dz) / l2, 0, 1),
        ox = a + dx * t - q[0],
        oz = b + dz * t - q[1],
        d = Math.hypot(ox, oz);
      if (d < 1.5 || d > 9) continue;
      // Left of the forward direction (q[2], q[3]) is (q[3], -q[2]).
      if (ox * q[3] - oz * q[2] > 0) left++;
      else right++;
    }
  }
  const seed = Math.abs(Math.round(pts[0] * 7 + pts[1] * 13 + len));
  track.dir = right > left ? 1 : left > right ? -1 : seed % 2 ? 1 : -1;
  // Speed limit by curvature (0.75 m/s² sideways, 60 km/h at most), then
  // smoothed to 0.6 m/s² of acceleration and braking, sampled every 5 m.
  const step = 5,
    n = Math.ceil(len / step) + 1,
    v = new Float32Array(n),
    p0 = [0, 0, 0, 0],
    p1 = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const s = Math.min(len, i * step);
    trafficAt(track, Math.max(0, s - 15), p0);
    trafficAt(track, Math.min(len, s + 15), p1);
    const turn = Math.abs(Math.atan2(p0[2] * p1[3] - p0[3] * p1[2], p0[2] * p1[2] + p0[3] * p1[3])),
      R = turn > 1e-4 ? 30 / turn : 1e6;
    v[i] = Math.min(16.7, Math.max(6, Math.sqrt(0.75 * R)));
  }
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * 0.6 * step));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 0.6 * step));
  // Time to reach each sample, running in the track's direction.
  const t = new Float32Array(n);
  const at = (i) => (track.dir > 0 ? v[i] : v[n - 1 - i]);
  for (let i = 1; i < n; i++) t[i] = t[i - 1] + (2 * step) / (at(i - 1) + at(i));
  track.step = step;
  track.speeds = v;
  track.times = t;
  track.vEnd = at(n - 1);
  track.vStart = at(0);
  track.span = t[n - 1] + (TRAIN_PITCH * TRAIN_CARS + 40) / track.vEnd;
  track.headway = 120 + (seed % 61);
  track.phase = (seed * 37) % track.headway;
  // One colour for the tracks of a line: the cell of the track's middle.
  track.band = trainBands[Math.floor(roadsHash(Math.round(q[0] / 400), Math.round(q[1] / 400), 31) * trainBands.length)];
  return track;
}
// Distance run (from the start of the track in its direction) τ seconds
// after a train entered it; before and after, at the end speeds.
function trainRun(track, tau) {
  const T = track.times,
    n = T.length;
  if (tau <= 0) return tau * track.vStart;
  if (tau >= T[n - 1]) return track.len + (tau - T[n - 1]) * track.vEnd;
  let lo = 0,
    hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (T[m] <= tau) lo = m;
    else hi = m;
  }
  const f = (tau - T[lo]) / (T[hi] - T[lo] || 1);
  return Math.min(track.len, (lo + f) * track.step);
}
function trainsStart() {
  if (trains.ready) return true;
  if (typeof trafficAt !== 'function' || !renderer) return false;
  trains.ready = true;
  trains.tracks = trainTracks();
  for (const t of trains.tracks) trainPlan(t, trains.tracks);
  const [map, mask] = trainSheet(),
    material = trainMaterial(map, mask);
  trains.meshes = ['mid', 'panto', 'cab'].map((kind) => {
    const g = trainGeometry(kind),
      cap = kind === 'cab' ? 48 : 160;
    g.setAttribute('trainBand', new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage));
    const mesh = new T.InstancedMesh(g, material, cap);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  });
  return true;
}
// The car sheet: a 20 m side, the cab front, roof grey, underframe, end.
// The mask's red marks the windows that light at night, green the band.
function trainSheet() {
  const W = 1024,
    H = 512;
  const sideY = (y) => 255 * (1 - (y - 1.05) / 2.2),
    sideX = (x) => ((x + 9.9) / 19.8) * W;
  const doors = [-7.35, -2.45, 2.45, 7.35],
    windows = [[-9.55, -8.05], [-6.55, -3.25], [-1.65, 1.65], [3.25, 6.55], [8.05, 9.55]];
  const rnd = random(55311);
  const albedo = paint(W, H, (c) => {
    // Stainless steel: cool grey with fine vertical grain.
    c.fillStyle = '#c4c9ce';
    c.fillRect(0, 0, W, 256);
    for (let x = 0; x < W; x += 2) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)';
      c.fillRect(x, 0, 1, 256);
    }
    // Beads along the lower body.
    for (let y = sideY(1.62); y < sideY(1.08); y += 7) {
      c.fillStyle = 'rgba(0,0,0,0.07)';
      c.fillRect(0, y, W, 1);
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(0, y + 1, W, 1);
    }
    // The band below the windows, white here: the shader colours it.
    c.fillStyle = '#ffffff';
    c.fillRect(0, sideY(1.86), W, sideY(1.7) - sideY(1.86));
    const glass = (x0, x1, y0, y1) => {
      c.fillStyle = '#121416';
      c.fillRect(sideX(x0) - 3, sideY(y1) - 3, sideX(x1) - sideX(x0) + 6, sideY(y0) - sideY(y1) + 6);
      const g = c.createLinearGradient(0, sideY(y1), 0, sideY(y0));
      g.addColorStop(0, '#3b4650');
      g.addColorStop(0.5, '#222b33');
      g.addColorStop(1, '#1a2026');
      c.fillStyle = g;
      c.fillRect(sideX(x0), sideY(y1), sideX(x1) - sideX(x0), sideY(y0) - sideY(y1));
    };
    for (const [x0, x1] of windows) {
      glass(x0, x1, 1.98, 2.86);
      // Mullions between panes.
      const n = Math.round((x1 - x0) / 1.7);
      for (let i = 1; i < n; i++) {
        c.fillStyle = '#16181a';
        c.fillRect(sideX(x0 + ((x1 - x0) * i) / n) - 2, sideY(2.86), 4, sideY(1.98) - sideY(2.86));
      }
    }
    for (const d of doors) {
      c.fillStyle = '#b5bbc1';
      c.fillRect(sideX(d - 0.66), sideY(3.02), sideX(d + 0.66) - sideX(d - 0.66), sideY(1.1) - sideY(3.02));
      c.strokeStyle = '#4a4f54';
      c.lineWidth = 2;
      c.strokeRect(sideX(d - 0.66), sideY(3.02), sideX(d + 0.66) - sideX(d - 0.66), sideY(1.1) - sideY(3.02));
      c.fillStyle = '#4a4f54';
      c.fillRect(sideX(d) - 1, sideY(3.02), 2, sideY(1.1) - sideY(3.02));
      for (const s of [-1, 1]) glass(d + s * 0.08 + (s < 0 ? -0.5 : 0), d + s * 0.08 + (s < 0 ? 0 : 0.5), 2.0, 2.82);
      // The band runs over the doors too, above the windows.
      c.fillStyle = '#ffffff';
      c.fillRect(sideX(d - 0.66), sideY(3.12), sideX(d + 0.66) - sideX(d - 0.66), sideY(3.03) - sideY(3.12));
    }
    // Grime along the bottom.
    const g = c.createLinearGradient(0, sideY(1.35), 0, 256);
    g.addColorStop(0, 'rgba(60,55,50,0)');
    g.addColorStop(1, 'rgba(60,55,50,0.35)');
    c.fillStyle = g;
    c.fillRect(0, sideY(1.35), W, 256 - sideY(1.35));
    // The cab front: a dark screen, lamps and the band.
    c.fillStyle = '#b9bfc5';
    c.fillRect(0, 256, 256, 256);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 256 + 150, 256, 18);
    c.fillStyle = '#101214';
    c.fillRect(14, 256 + 20, 228, 112);
    c.fillStyle = '#2a333b';
    c.fillRect(20, 256 + 26, 216, 100);
    c.fillStyle = '#16181a';
    c.fillRect(124, 256 + 20, 8, 112);
    for (const x of [40, 216]) {
      c.fillStyle = '#e8eef2';
      c.beginPath();
      c.arc(x, 256 + 196, 11, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#9b1a14';
      c.fillRect(x - 10, 256 + 216, 20, 8);
    }
    c.fillStyle = '#4b5056';
    c.fillRect(100, 256 + 172, 56, 74);
    // Roof grey, underframe, and the gangway end.
    c.fillStyle = '#8e9296';
    c.fillRect(256, 256, 256, 256);
    c.fillStyle = '#26282b';
    c.fillRect(512, 256, 256, 256);
    c.fillStyle = '#bfc4c9';
    c.fillRect(768, 256, 256, 256);
    c.fillStyle = '#3a3f44';
    c.fillRect(768 + 88, 256 + 40, 80, 216);
  });
  const mask = paint(W, H, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#ff0000';
    for (const [x0, x1] of windows) c.fillRect(sideX(x0), sideY(2.86), sideX(x1) - sideX(x0), sideY(1.98) - sideY(2.86));
    for (const d of doors) c.fillRect(sideX(d - 0.58), sideY(2.82), sideX(d + 0.58) - sideX(d - 0.58), sideY(2.0) - sideY(2.82));
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = '#00ff00';
    c.fillRect(0, sideY(1.86), W, sideY(1.7) - sideY(1.86));
    for (const d of doors) c.fillRect(sideX(d - 0.66), sideY(3.12), sideX(d + 0.66) - sideX(d - 0.66), sideY(3.03) - sideY(3.12));
    c.fillRect(0, 256 + 150, 256, 18);
  });
  albedo.colorSpace = T.SRGBColorSpace;
  for (const t of [albedo, mask]) {
    t.anisotropy = 4;
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
  }
  return [albedo, mask];
}
function trainMaterial(map, mask) {
  const m = new T.MeshStandardMaterial({ map, roughness: 0.36, metalness: 0.62, vertexColors: true, side: T.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.trainMask = { value: mask };
    shader.uniforms.trainLit = trains.lit;
    shader.vertexShader =
      'attribute vec3 trainBand;\nvarying vec3 vTrainBand;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTrainBand = trainBand;');
    shader.fragmentShader =
      'uniform sampler2D trainMask;\nuniform float trainLit;\nvarying vec3 vTrainBand;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  vec4 trainM = texture2D(trainMask, vMapUv);
  diffuseColor.rgb = mix(diffuseColor.rgb, vTrainBand, trainM.g);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(.9, .95, 1.) * trainM.r * trainLit;`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, .08, trainM.r);');
  };
  m.customProgramCacheKey = () => 'train';
  return m;
}
// A car: origin at its middle on the rail top, length along x (front +x).
function trainGeometry(kind) {
  const p = [],
    n = [],
    u = [],
    c = [],
    idx = [],
    U = (x, y) => [x / 1024, 1 - y / 512];
  const quad = (a, b, d, e, uv, col = [1, 1, 1]) => {
    const base = p.length / 3,
      nn = vehicleNorm(vehicleCross(vehicleSub(d, a), vehicleSub(e, b)));
    for (const v of [a, b, d, e]) p.push(...v), n.push(...nn), c.push(...col);
    u.push(...uv[0], ...uv[1], ...uv[2], ...uv[3]);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const plain = (px, py) => {
    const t = U(px, py);
    return [t, t, t, t];
  };
  const box = (x0, y0, z0, x1, y1, z1, uv, col) => {
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uv, col);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], uv, col);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], uv, col);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], uv, col);
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], uv, col);
  };
  const L = 9.9,
    Wd = 1.475,
    y0 = 1.05,
    y1 = 3.25,
    roof = 3.62;
  // Sides.
  for (const s of [-1, 1]) {
    const z = s * Wd,
      uv = s > 0 ? [U(0, 255), U(1024, 255), U(1024, 0), U(0, 0)] : [U(1024, 255), U(0, 255), U(0, 0), U(1024, 0)];
    if (s > 0) quad([-L, y0, z], [L, y0, z], [L, y1, z], [-L, y1, z], uv);
    else quad([L, y0, z], [-L, y0, z], [-L, y1, z], [L, y1, z], uv);
  }
  // The roof: four facets curving over.
  const arc = [[Wd, y1], [Wd - 0.12, y1 + 0.18], [Wd - 0.45, roof - 0.06], [0.8, roof], [-0.8, roof], [-Wd + 0.45, roof - 0.06], [-Wd + 0.12, y1 + 0.18], [-Wd, y1]];
  for (let i = 0; i + 1 < arc.length; i++) {
    const [za, ya] = arc[i],
      [zb, yb] = arc[i + 1];
    quad([-L, ya, za], [L, ya, za], [L, yb, zb], [-L, yb, zb], plain(384, 384));
  }
  // Ends: a cab front, or a gangway end.
  for (const e of [-1, 1]) {
    const x = e * L,
      cab = kind === 'cab' && e > 0,
      uv = cab ? [U(0, 511), U(256, 511), U(256, 256), U(0, 256)] : [U(768, 511), U(1024, 511), U(1024, 256), U(768, 256)];
    quad([x, y0, e * Wd], [x, y0, -e * Wd], [x, y1, -e * Wd], [x, y1, e * Wd], uv);
    // The end of the roof's curve.
    for (let i = 0; i + 1 < arc.length; i++) {
      const [za, ya] = arc[i],
        [zb, yb] = arc[i + 1];
      if (e > 0) quad([x, y1, 0], [x, y1, 0], [x, yb, zb], [x, ya, za], plain(384, 384));
      else quad([x, y1, 0], [x, y1, 0], [x, ya, za], [x, yb, zb], plain(384, 384));
    }
    if (cab) {
      // A skirt under the cab and a coupler.
      box(L - 0.25, 0.55, -1.3, L + 0.05, y0, 1.3, plain(640, 384), [0.8, 0.8, 0.8]);
      box(L, 0.75, -0.12, L + 0.35, 0.95, 0.12, plain(640, 384));
    }
  }
  // Underframe equipment and the bogies.
  box(-5.2, 0.5, -1.25, 5.2, y0, 1.25, plain(640, 384));
  for (const bx of [-TRAIN_BOGIE, TRAIN_BOGIE]) {
    box(bx - 1.35, 0.32, -1.05, bx + 1.35, 0.78, 1.05, plain(640, 384), [1.4, 1.4, 1.4]);
    for (const wx of [-1.05, 1.05])
      for (const wz of [-0.535, 0.535]) {
        const R = 0.43,
          seg = 10;
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * 2 * PI,
            a1 = ((i + 1) / seg) * 2 * PI,
            P = (a, z) => [bx + wx + Math.cos(a) * R, R + Math.sin(a) * R, wz + z];
          quad(P(a0, 0.07), P(a1, 0.07), P(a1, -0.07), P(a0, -0.07), plain(640, 384), [1.6, 1.6, 1.6]);
          quad([bx + wx, R, wz + 0.07 * Math.sign(wz)], [bx + wx, R, wz + 0.07 * Math.sign(wz)], P(wz > 0 ? a0 : a1, 0.07 * Math.sign(wz)), P(wz > 0 ? a1 : a0, 0.07 * Math.sign(wz)), plain(640, 384), [1.2, 1.2, 1.2]);
        }
      }
  }
  // Air conditioners on the roof.
  for (const ax of [-4.6, 4.6]) box(ax - 1.4, roof - 0.02, -0.75, ax + 1.4, roof + 0.32, 0.75, plain(384, 384), [1.15, 1.15, 1.15]);
  if (kind === 'panto') {
    // A single-arm pantograph raised to the contact wire 4.95 m up.
    const g = [0.35, 0.36, 0.38];
    box(1.2, roof, -0.55, 2.4, roof + 0.18, 0.55, plain(640, 384), g);
    const arm = (a, b, w) => {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        l = Math.hypot(dx, dy),
        nx = (-dy / l) * w,
        ny = (dx / l) * w;
      for (const z of [-0.32, 0.32]) {
        quad([a[0] + nx, a[1] + ny, z - w], [b[0] + nx, b[1] + ny, z - w], [b[0] + nx, b[1] + ny, z + w], [a[0] + nx, a[1] + ny, z + w], plain(640, 384), g);
        quad([a[0] - nx, a[1] - ny, z + w], [b[0] - nx, b[1] - ny, z + w], [b[0] - nx, b[1] - ny, z - w], [a[0] - nx, a[1] - ny, z - w], plain(640, 384), g);
        quad([a[0] + nx, a[1] + ny, z + w], [b[0] + nx, b[1] + ny, z + w], [b[0] - nx, b[1] - ny, z + w], [a[0] - nx, a[1] - ny, z + w], plain(640, 384), g);
        quad([a[0] - nx, a[1] - ny, z - w], [b[0] - nx, b[1] - ny, z - w], [b[0] + nx, b[1] + ny, z - w], [a[0] + nx, a[1] + ny, z - w], plain(640, 384), g);
      }
    };
    const knee = [3.3, roof + 0.95],
      head = [1.9, 4.9];
    arm([1.6, roof + 0.18], knee, 0.04);
    arm(knee, head, 0.03);
    box(head[0] - 0.12, head[1], -0.85, head[0] + 0.12, head[1] + 0.05, 0.85, plain(640, 384), g);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  geo.setIndex(idx);
  return geo;
}
// Places every car of every train in reach. True when one in view moved.
function trainsMove(dt, time) {
  if (!trainsStart()) return false;
  trafficFrustum();
  const { x, z } = player,
    q = trains.q,
    r = trains.r,
    counts = [0, 0, 0],
    M = trains.meshes.map((m) => m.instanceMatrix.array),
    B = trains.meshes.map((m) => m.geometry.attributes.trainBand.array);
  trains.lit.value = mode === 2 ? 1.6 : mode === 1 ? 0.45 : 0;
  let busy = false;
  for (const tr of trains.tracks) {
    // Skip tracks with no point within 520 m.
    if (tr.far === undefined || Math.abs(tr.far - time) > 5) {
      tr.far = time;
      let near = Infinity;
      for (let i = 0; i < tr.pts.length; i += 8) near = Math.min(near, Math.hypot(tr.pts[i] - x, tr.pts[i + 1] - z));
      tr.near = near;
    }
    if (tr.near > 520) continue;
    const clock = time + tr.phase,
      first = Math.floor((clock - tr.span) / tr.headway),
      last = Math.floor(clock / tr.headway);
    for (let k = first; k <= last; k++) {
      const tau = clock - k * tr.headway,
        run = trainRun(tr, tau);
      for (let i = 0; i < TRAIN_CARS; i++) {
        const sf = run - i * TRAIN_PITCH - (TRAIN_PITCH - TRAIN_CAR) / 2,
          a = sf - (TRAIN_CAR / 2 - TRAIN_BOGIE),
          b = sf - (TRAIN_CAR / 2 + TRAIN_BOGIE);
        if (b < 0 || a > tr.len) continue;
        // Along the track in its direction of running.
        const sa = tr.dir > 0 ? a : tr.len - a,
          sb = tr.dir > 0 ? b : tr.len - b;
        trafficAt(tr, sa, q);
        trafficAt(tr, sb, r);
        const cx = (q[0] + r[0]) / 2,
          cz = (q[1] + r[1]) / 2;
        let hx = q[0] - r[0],
          hz = q[1] - r[1];
        const hl = Math.hypot(hx, hz) || 1;
        hx /= hl;
        hz /= hl;
        if (Math.hypot(cx - x, cz - z) > 480 || !trafficInView(cx, cz, 12)) continue;
        const cab = i === 0 || i === TRAIN_CARS - 1,
          kind = cab ? 2 : i % 2 ? 1 : 0,
          j = counts[kind]++;
        if (j >= trains.meshes[kind].instanceMatrix.count) continue;
        // The rear cab faces backwards.
        const fx = cab && i > 0 ? -hx : hx,
          fz = cab && i > 0 ? -hz : hz,
          e = M[kind],
          o = j * 16;
        e[o] = fx;
        e[o + 1] = 0;
        e[o + 2] = fz;
        e[o + 3] = 0;
        e[o + 4] = 0;
        e[o + 5] = 1;
        e[o + 6] = 0;
        e[o + 7] = 0;
        e[o + 8] = -fz;
        e[o + 9] = 0;
        e[o + 10] = fx;
        e[o + 11] = 0;
        e[o + 12] = cx;
        e[o + 13] = TRAIN_RAIL;
        e[o + 14] = cz;
        e[o + 15] = 1;
        B[kind].set(tr.band, j * 3);
        busy = true;
      }
    }
  }
  trains.meshes.forEach((m, i) => {
    const n = Math.min(counts[i], m.instanceMatrix.count);
    if (!n && !m.count) return;
    m.count = n;
    m.visible = n > 0;
    m.instanceMatrix.needsUpdate = true;
    m.geometry.attributes.trainBand.needsUpdate = true;
  });
  trains.drawn = counts[0] + counts[1] + counts[2];
  return busy;
}
lifeMovers.push({ move: trainsMove });
