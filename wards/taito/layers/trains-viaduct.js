// Commuter trains on the elevated railway (streets-viaduct.js lays a deck
// under every mapped track). The mapped rail lines are joined end to end
// into tracks where one runs straight on into the next. Each track of 350 m
// or more carries ten-car trains of stainless-steel cars with a coloured
// band (no logos, no line names), one every two to three minutes, keeping
// left where a parallel track lies beside it and easing for curves. Where
// a train is follows from life time alone, so it is where it should be
// from the first frame after any travel. Each train starts standing at the
// first end of its track (the ends lie at stations such as Ueno and
// Uguisudani, or at the edge of the ward) and finishes standing at the
// other, stops at Okachimachi and Asakusabashi on the way, and opens its
// doors while it stands. It is shown at a start only once the walker has
// not had it in view, and leaves an end the first time it is out of view,
// so trains neither appear nor vanish before the walker's eyes. Cars are
// 20 m long on two bogies, every other one with a pantograph up to the
// contact wire; through the windows stand passengers, and the windows
// light after dusk.
const TRAIN_CAR = 20,
  TRAIN_PITCH = 20.5,
  TRAIN_CARS = 10,
  TRAIN_RAIL = 6.35,
  TRAIN_BOGIE = 6.9,
  // Cars nearer than this draw their detailed version.
  TRAIN_NEAR = 110;
const trainBands = [
  [0.47, 0.73, 0.16],
  [0.0, 0.62, 0.86],
  [0.98, 0.78, 0.05],
  [0.96, 0.5, 0.12],
];
const trains = { ready: false, tracks: [], meshes: null, lit: { value: 0 }, q: [0, 0, 0, 0], r: [0, 0, 0, 0], drawn: 0, state: new Map() };
// Stations on the way, where every train passing stops (x, z on the map).
const trainStations = [
  [-1964, 363],
  [-1086, 1466],
];
const TRAIN_WAIT = 32,
  TRAIN_STOP = 24;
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
  // Speed limit by curvature (0.75 m/s² sideways, 60 km/h at most), sampled
  // every 5 m in the direction of running.
  const step = 5,
    n = Math.ceil(len / step) + 1,
    v = new Float32Array(n),
    p0 = [0, 0, 0, 0],
    p1 = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const sr = Math.min(len, i * step),
      st = track.dir > 0 ? sr : len - sr;
    trafficAt(track, Math.max(0, st - 15), p0);
    trafficAt(track, Math.min(len, st + 15), p1);
    const turn = Math.abs(Math.atan2(p0[2] * p1[3] - p0[3] * p1[2], p0[2] * p1[2] + p0[3] * p1[3])),
      R = turn > 1e-4 ? 30 / turn : 1e6;
    v[i] = Math.min(16.7, Math.max(6, Math.sqrt(0.75 * R)));
  }
  // Where the front stands: at the start with the whole train on the track,
  // at the end, and at each station with the train centred on it. A station
  // less than 150 m from an end becomes that end.
  const train = TRAIN_PITCH * TRAIN_CARS,
    wait = new Float32Array(n);
  let i0 = Math.ceil((train + 2) / step),
    iE = Math.floor((len - 2) / step);
  track.doors = new Int8Array(n);
  const stops = [];
  for (const [sx, sz] of trainStations) {
    let best = Infinity,
      at = 0;
    for (let i = 0; i < n; i++) {
      trafficAt(track, track.dir > 0 ? i * step : len - i * step, p0);
      const d = Math.hypot(p0[0] - sx, p0[1] - sz);
      if (d < best) (best = d), (at = i);
    }
    const j = at + Math.round(train / 2 / step);
    if (best < 120 && j >= i0 && j <= iE) stops.push(j);
  }
  for (const j of stops)
    if (j - i0 < 30) i0 = j;
    else if (iE - j < 30) iE = j;
  for (const j of stops)
    if (j > i0 && j < iE) {
      wait[j] = TRAIN_STOP;
      trafficAt(track, track.dir > 0 ? j * step : len - j * step, p0);
      track.doors[j] = roadsHash(Math.round(p0[0]), Math.round(p0[1]), 41) < 0.5 ? -1 : 1;
    }
  wait[i0] = TRAIN_WAIT;
  wait[iE] = TRAIN_WAIT;
  // Doors open on one side at the ends too.
  for (const i of [i0, iE]) {
    trafficAt(track, track.dir > 0 ? i * step : len - i * step, p0);
    track.doors[i] = roadsHash(Math.round(p0[0]), Math.round(p0[1]), 43) < 0.5 ? -1 : 1;
  }
  for (let i = 0; i < n; i++) if (wait[i] || i <= i0 || i >= iE) v[i] = 0;
  // Smoothed to 0.6 m/s² of acceleration and braking.
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * 0.6 * step));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 0.6 * step));
  // When the front reaches each sample and leaves it again.
  const arrive = new Float32Array(n),
    leave = new Float32Array(n);
  arrive[i0] = 0;
  leave[i0] = wait[i0];
  for (let i = i0 + 1; i <= iE; i++) {
    arrive[i] = leave[i - 1] + (2 * step) / Math.max(0.05, v[i - 1] + v[i]);
    leave[i] = arrive[i] + wait[i];
  }
  Object.assign(track, { step, speeds: v, arrive, leave, wait, i0, iE });
  track.span = leave[iE];
  track.headway = 120 + (seed % 61);
  track.phase = (seed * 37) % track.headway;
  // A train still in view at the end may stand on there until the next one
  // comes within 30 m of its rear.
  const back = Math.max(i0, iE - Math.ceil((train + 30) / step));
  track.hold = Math.max(0, track.headway - wait[iE] - (arrive[iE] - arrive[back]) - 5);
  // One colour for the tracks of a line: the cell of the track's middle.
  track.band = trainBands[Math.floor(roadsHash(Math.round(q[0] / 400), Math.round(q[1] / 400), 31) * trainBands.length)];
  return track;
}
// Where the front of a train is τ seconds after it was due at the start
// of its track, in metres from that start in its direction, and how it
// stands: [run, standing (0 moving, 1 at the start, 2 at a station, 3 at
// the end), doors (0 shut to 1 open, signed by the side), or null before
// and after. Between samples it runs at constant acceleration.
function trainRun(track, tau, out) {
  const { arrive: A, leave: D, i0, iE, step, speeds: v } = track;
  if (tau < 0 || tau > D[iE]) return null;
  let lo = i0,
    hi = iE;
  while (hi > lo) {
    const m = (lo + hi + 1) >> 1;
    if (A[m] <= tau) lo = m;
    else hi = m - 1;
  }
  out[2] = 0;
  if (lo >= iE || (tau <= D[lo] && track.wait[lo] > 0)) {
    out[0] = lo * step;
    out[1] = lo === i0 ? 1 : lo >= iE ? 3 : 2;
    const open = Math.min(clamp((tau - A[lo] - 2) / 2.5, 0, 1), clamp((D[lo] - tau - 2) / 2.5, 0, 1));
    out[2] = open * (track.doors[lo] || 1);
    return out;
  }
  const T = A[lo + 1] - D[lo],
    t = tau - D[lo],
    a = (v[lo + 1] - v[lo]) / (T || 1);
  out[0] = lo * step + Math.min(step, v[lo] * t + 0.5 * a * t * t);
  out[1] = 0;
  return out;
}
function trainsStart() {
  if (trains.ready) return true;
  if (typeof trafficAt !== 'function' || !renderer) return false;
  trains.ready = true;
  trains.tracks = trainTracks();
  for (const t of trains.tracks) trainPlan(t, trains.tracks);
  const [map, mask] = trainSheet(),
    material = trainMaterial(map, mask);
  // The detailed versions of a middle car, one with a pantograph and a cab
  // car, then their far versions.
  trains.meshes = ['mid', 'panto', 'cab', 'mid', 'panto', 'cab'].map((kind, i) => {
    const g = trainGeometry(kind, i > 2),
      cap = kind === 'cab' ? 48 : 160;
    g.setAttribute('trainBand', new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage));
    // Per car: a seed for its passengers, the doors open on its right and
    // left (0 to 1), and how full it is.
    g.setAttribute('trainInfo', new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage));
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
    // The destination display over the screen: amber dots on black,
    // blurred past reading.
    c.fillStyle = '#060606';
    c.fillRect(74, 256 + 27, 108, 20);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = 'rgba(214,128,30,' + (0.35 + 0.4 * rnd()) + ')';
      c.fillRect(80 + i * 3.7 + rnd(), 256 + 31 + rnd() * 3, 2.4, 6 + rnd() * 6);
    }
    for (const x of [40, 216]) {
      // A lamp housing: the head lamp's lens over the tail lamp.
      c.fillStyle = '#16191c';
      c.fillRect(x - 17, 256 + 180, 34, 50);
      c.fillStyle = '#e8eef2';
      c.beginPath();
      c.arc(x, 256 + 196, 11, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#9b1a14';
      c.fillRect(x - 12, 256 + 214, 24, 10);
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
// vTrainInfo is flat: interpolated, its seed differed in the last bits from
// pixel to pixel, which the passengers' hash turned into stripes up close.
function trainMaterial(map, mask) {
  const m = new T.MeshStandardMaterial({ map, roughness: 0.36, metalness: 0.62, vertexColors: true, side: T.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.trainMask = { value: mask };
    shader.uniforms.trainLit = trains.lit;
    shader.vertexShader =
      'attribute vec3 trainBand;\nattribute vec4 trainInfo;\nvarying vec3 vTrainBand;\nflat varying vec4 vTrainInfo;\nvarying vec3 vTrainLocal;\nvarying vec3 vTrainEye;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vTrainBand = trainBand;
  vTrainInfo = trainInfo;
  vTrainLocal = position;
  mat4 trainW = modelMatrix * instanceMatrix;
  vTrainEye = transpose(mat3(trainW)) * (cameraPosition - trainW[3].xyz);`,
      );
    shader.fragmentShader =
      'uniform sampler2D trainMask;\nuniform float trainLit;\nvarying vec3 vTrainBand;\nflat varying vec4 vTrainInfo;\nvarying vec3 vTrainLocal;\nvarying vec3 vTrainEye;\n' +
      shader.fragmentShader
        .replace('void main() {', vehicleShadingHead(false) + trainInsideGlsl + '\nvoid main() {')
        .replace(
          '#include <map_fragment>',
          `// The doors slide apart into the body: the leaves are drawn shifted,
  // the gap shows the inside.
  vec2 trainUv = vMapUv;
  float trainGap = 0.;
  if (vMapUv.y > .5) {
    float tx = vTrainLocal.x, dc = sign(tx) * (abs(tx) < 4.9 ? 2.45 : 7.35), dx = tx - dc;
    float g = (vTrainLocal.z > 0. ? vTrainInfo.y : vTrainInfo.z) * .62;
    if (g > 0. && abs(dx) < .66 && vTrainLocal.y > 1.1 && vTrainLocal.y < 3.02) {
      if (abs(dx) < g && vTrainLocal.y > 1.2) trainGap = 1.;
      else trainUv.x = (dc + sign(dx) * max(abs(dx) - g, 0.) + 9.9) / 19.8;
    }
  }
  vec4 sampledDiffuseColor = textureGrad(map, trainUv, dFdx(vMapUv), dFdy(vMapUv));
  diffuseColor *= sampledDiffuseColor;
  vec4 trainM = textureGrad(trainMask, trainUv, dFdx(vMapUv), dFdy(vMapUv));
  diffuseColor.rgb = mix(diffuseColor.rgb, vTrainBand, trainM.g);`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, .08, trainM.r);')
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
  {
    // Beads pressed along the stainless panels under the windows, every
    // 4.5 cm, catching the light; gone on the door leaves, and faded out
    // where a pixel spans more than a bead.
    float by = vTrainLocal.y, ax = abs(vTrainLocal.x), dd = abs(ax - (ax < 4.9 ? 2.45 : 7.35));
    float bead = step(1.3, abs(vTrainLocal.z)) * step(.5, vMapUv.y) * step(1.14, by) * step(by, 1.94) * step(.7, dd) * step(ax, 9.85) * (1. - trainGap);
    bead *= 1. - smoothstep(.006, .018, fwidth(by));
    if (bead > 0.) {
      vec3 trUp = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
      normal = normalize(normal + trUp * sin(by * 139.6) * .13 * bead);
    }
  }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `{
    // Windows and open doorways: the lit inside with its passengers seen
    // through tinted glass, with the sky mirrored over it.
    float trainWin = max(step(.5, trainM.r) * step(.5, vMapUv.y), trainGap);
    if (trainWin > 0.) {
      vec3 trN = inverseTransformDirection(normal, viewMatrix);
      vec3 trV = inverseTransformDirection(normalize(-vViewPosition), viewMatrix);
      vec3 trAmb = (irradiance + iblIrradiance) * RECIPROCAL_PI;
      vec3 trLamp = vec3(.95, .97, 1.) * trainLit;
      float trDist = length(vViewPosition);
      vec3 trIn = trAmb * .05 + trLamp * .3;
      if (trDist < 260.) {
        vec3 trRd = normalize(vTrainLocal - vTrainEye);
        vec4 c = trainInside(vTrainLocal + trRd * .01, trRd, vTrainInfo, trAmb * .5 + trLamp * .32, trLamp);
        vec3 trOut = trV.y < -.04 ? vec3(.07) * trAmb : vehicleSky(trV) * .8;
        trIn = mix(mix(c.rgb, trOut, c.a), trIn, smoothstep(200., 260., trDist));
      }
      float trNV = clamp(-dot(trV, trN), 0., 1.);
      float trF = (.04 + .96 * pow(1. - trNV, 5.)) * (1. - trainGap);
      vec3 trM = vehicleMirror(reflect(trV, trN), vec3(0.), trN, trAmb, vec3(0.), 0.);
      outgoingLight = mix(trIn * mix(vec3(.72, .8, .78), vec3(1.), trainGap), trM, trF) + reflectedLight.directSpecular * (1. - trainGap);
    }
    // The cab: head lamps lit at the front of the train, tail lamps at the
    // back, and the destination display's amber dots, too blurred to read.
    if (vMapUv.x < .25 && vMapUv.y < .5) {
      vec3 tc = sampledDiffuseColor.rgb;
      float trRear = step(5., vTrainInfo.x),
        trWhite = smoothstep(.55, .75, min(tc.r, min(tc.g, tc.b))) * (1. - trainM.g),
        trRed = step(.2, tc.r - tc.g * 3.) * step(tc.g, .06),
        trAmber = step(.1, tc.r) * step(.03, tc.g) * step(tc.b, .03) * step(tc.g * 1.5, tc.r);
      outgoingLight += vec3(1., .95, .86) * trWhite * (1. - trRear) * (.6 + 4.2 * trainLit)
        + vec3(1., .07, .03) * trRed * trRear * (.5 + 2.6 * trainLit)
        + vec3(1., .55, .12) * trAmber * (.3 + 1.2 * trainLit);
    }
  }
  #include <opaque_fragment>`,
        );
  };
  m.customProgramCacheKey = () => 'train2';
  return m;
}
// The inside of a car seen along rd from ro on its side (car space): long
// seats under the windows, lamps along the ceiling, passengers standing in
// two lines down the aisle and sitting on the seats. rgb is lit; a is 1
// where the ray leaves through a window on the other side.
const trainInsideGlsl = `
float trainHash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.545);}
vec4 trainInside(vec3 ro,vec3 rd,vec4 info,vec3 light,vec3 lamp){
  vec3 inv=1./rd;
  vec3 tA=(vec3(-9.75,1.2,-1.38)-ro)*inv,tB=(vec3(9.75,3.1,1.38)-ro)*inv,tF=max(tA,tB);
  float t=min(min(tF.x,tF.y),tF.z);
  vec3 p=ro+rd*t,alb=vec3(.6,.62,.64),n=vec3(0.,0.,-sign(rd.z));
  float glow=0.,a=0.;
  if(t==tF.y){
    if(rd.y>0.){alb=vec3(.66,.68,.7);glow=step(abs(abs(p.z)-.55),.08);n=vec3(0.,-1.,0.);}
    else{alb=vec3(.2,.21,.22);n=vec3(0.,1.,0.);}
  }else if(t==tF.z){
    float wx=abs(p.x),dd=abs(wx-(wx<4.9?2.45:7.35));
    if(dd<.66){
      a=step(.08,dd)*step(dd,.58)*step(2.,p.y)*step(p.y,2.82);
      alb=vec3(.55,.58,.6);
    }else{
      a=float(wx<1.65||(wx>3.25&&wx<6.55)||(wx>8.05&&wx<9.55))*step(1.98,p.y)*step(p.y,2.86);
      if(p.y<1.95&&p.y>1.5)alb=mix(vec3(.12,.22,.36),vec3(.38,.16,.14),step(.5,trainHash(vec2(info.x,3.))));
    }
  }else{
    n=vec3(-sign(rd.x),0.,0.);
    if(abs(p.z)<.45&&p.y<2.95)alb*=.55;
  }
  vec3 col=alb*(light*(.55+.45*max(n.y,0.)+.25*abs(n.z))+lamp*glow*2.);
  col=mix(col,vec3(0.),a);
  // Passengers: lines at z -.32 and .32 standing, -1.06 and 1.06 seated.
  float best=t;
  vec3 pc=vec3(0.);
  float hit=0.;
  for(int l=0;l<4;l++){
    float zl=l==0?-.32:l==1?.32:l==2?-1.06:1.06,seat=float(l>1),sp=mix(.62,.52,seat);
    float tl=(zl-ro.z)/rd.z;
    if(tl<=0.||tl>best+.5)continue;
    float s0=floor((ro.x+rd.x*tl)/sp+.5);
    for(int k=-1;k<=1;k++){
      float s=s0+float(k);
      vec2 h=vec2(s,float(l)*7.1+info.x*131.);
      float cx=s*sp+(trainHash(h+3.1)-.5)*.16;
      float door=abs(abs(cx)-(abs(cx)<4.9?2.45:7.35));
      if(trainHash(h)>info.w*mix(1.,1.25,seat)||abs(cx)>9.4||(seat>.5&&door<.95))continue;
      float top=seat>.5?2.52+.08*trainHash(h+5.):2.68+.26*trainHash(h+7.3);
      vec3 hc=vec3(cx,top-.11,zl);
      // The head.
      vec3 oc=ro-hc;
      float b=dot(oc,rd),c=dot(oc,oc)-.0121,d=b*b-c;
      if(d>0.){
        float th=-b-sqrt(d);
        if(th>0.&&th<best){
          best=th;hit=1.;
          vec3 q=ro+rd*th,nn=normalize(q-hc);
          vec3 skin=mix(vec3(.62,.45,.34),vec3(.42,.29,.2),trainHash(h+9.));
          vec3 hair=mix(vec3(.03,.025,.02),vec3(.16,.12,.08),trainHash(h+11.));
          float back=seat>.5?step(0.,zl*ro.z):step(.5,trainHash(h+15.));
          pc=mix(skin,hair,max(step(.3,nn.y),back*step(-.45,nn.y)))*(light*(.6+.4*nn.y)+lamp*.2);
        }
      }
      // The body: shoulders to the floor or the seat.
      vec2 o2=ro.xz-vec2(cx,zl);
      float A=dot(rd.xz,rd.xz),B=dot(o2,rd.xz),C=dot(o2,o2)-.036,D=B*B-A*C;
      if(D>0.){
        float tb=(-B-sqrt(D))/A,y=ro.y+rd.y*tb;
        if(tb>0.&&tb<best&&y<top-.24&&y>(seat>.5?1.6:1.2)){
          best=tb;hit=1.;
          vec3 nn=vec3(o2.x+rd.x*tb,0.,o2.y+rd.z*tb)/.19;
          float pick=trainHash(h+13.);
          vec3 cloth=pick<.3?vec3(.05,.06,.09):pick<.5?vec3(.2,.21,.23):pick<.65?vec3(.72,.72,.7):pick<.8?vec3(.34,.27,.2):vec3(.1,.16,.28);
          if(y>top-.62&&pick>.55)cloth=vec3(.78,.8,.82);
          pc=cloth*(light*(.7+.3*abs(nn.z))+lamp*.15);
        }
      }
    }
  }
  return hit>0.?vec4(pc,0.):vec4(col,a);
}
`;
// A car: origin at its middle on the rail top, length along x (front +x).
// Near (far false): a wide body that bulges out above the skirt and leans
// in under the cantrail, beaded below the windows (in the shader), rubber
// bellows of folds at the gangways, a cab with a raked screen standing
// proud of the body on chamfered corners, bogies with side frames, axle
// boxes, coil springs and brake units, equipment cases under the floor and
// air conditioners with their fans on the roof. Far: the same outline in a
// few faces.
function trainGeometry(kind, far = false) {
  const p = [],
    n = [],
    u = [],
    c = [],
    idx = [],
    U = (x, y) => [x / 1024, 1 - y / 512];
  const quadN = (a, b, d, e, uv, col, ns) => {
    const base = p.length / 3,
      nn = vehicleNorm(vehicleCross(vehicleSub(d, a), vehicleSub(e, b)));
    [a, b, d, e].forEach((v, i) => {
      p.push(...v);
      n.push(...(ns ? ns[i] : nn));
      c.push(...col);
    });
    u.push(...uv[0], ...uv[1], ...uv[2], ...uv[3]);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const quad = (a, b, d, e, uv, col = [1, 1, 1], ns = null) => quadN(a, b, d, e, uv, col, ns);
  const plain = (px, py) => {
    const t = U(px, py);
    return [t, t, t, t];
  };
  const box = (x0, y0, z0, x1, y1, z1, uv, col, bottom = false) => {
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uv, col);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], uv, col);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], uv, col);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], uv, col);
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], uv, col);
    if (bottom) quad([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], uv, col);
  };
  // A tube along x (or y when up) of radius r with seg sides.
  const tube = (a, b, r, seg, uv, col, axis = 'x') => {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * 2 * PI,
        a1 = ((i + 1) / seg) * 2 * PI,
        P = (o, t) => (axis === 'x' ? [o[0], o[1] + Math.cos(t) * r, o[2] + Math.sin(t) * r] : [o[0] + Math.cos(t) * r, o[1], o[2] + Math.sin(t) * r]),
        N = (t) => (axis === 'x' ? [0, Math.cos(t), Math.sin(t)] : [Math.cos(t), 0, Math.sin(t)]);
      if (axis === 'x') quad(P(a, a1), P(b, a1), P(b, a0), P(a, a0), uv, col, [N(a1), N(a1), N(a0), N(a0)]);
      else quad(P(a, a0), P(b, a0), P(b, a1), P(a, a1), uv, col, [N(a0), N(a0), N(a1), N(a1)]);
    }
  };
  const L = 9.9,
    Wd = 1.475,
    y0 = 1.05,
    y1 = 3.25,
    roof = 3.62,
    dark = plain(640, 384),
    grey = plain(384, 384),
    sideV = (y) => 1 - (255 * (1 - (y - 1.05) / 2.2)) / 512;
  // The body's section, skirt to cantrail, as [z, y].
  const sec = far
    ? [[Wd - 0.05, y0], [Wd, 1.6], [Wd - 0.04, y1]]
    : [[Wd - 0.085, y0], [Wd - 0.035, 1.16], [Wd - 0.006, 1.38], [Wd, 1.75], [Wd, 2.45], [Wd - 0.014, 2.95], [Wd - 0.042, y1]];
  // Normals at each row: across the section, smoothed between strips.
  const secN = sec.map((_, i) => {
    const a = sec[Math.max(0, i - 1)],
      b = sec[Math.min(sec.length - 1, i + 1)],
      dz = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dz, dy) || 1;
    return [0, -dz / l, dy / l];
  });
  for (const s of [-1, 1])
    for (let i = 0; i + 1 < sec.length; i++) {
      const [za, ya] = sec[i],
        [zb, yb] = sec[i + 1],
        na = [0, secN[i][1], secN[i][2] * s],
        nb = [0, secN[i + 1][1], secN[i + 1][2] * s],
        va = sideV(ya),
        vb = sideV(yb);
      if (s > 0) quad([-L, ya, za], [L, ya, za], [L, yb, zb], [-L, yb, zb], [[0, va], [1, va], [1, vb], [0, vb]], [1, 1, 1], [na, na, nb, nb]);
      else quad([L, ya, -za], [-L, ya, -za], [-L, yb, -zb], [L, yb, -zb], [[1, va], [0, va], [0, vb], [1, vb]], [1, 1, 1], [na, na, nb, nb]);
    }
  // The roof: an arc from the cantrail over the top, smooth shaded.
  const top = sec[sec.length - 1][0],
    arc = far
      ? [[top, y1], [Wd - 0.4, roof - 0.07], [-(Wd - 0.4), roof - 0.07], [-top, y1]]
      : [[top, y1], [top - 0.1, y1 + 0.15], [Wd - 0.42, roof - 0.08], [0.75, roof - 0.01], [-0.75, roof - 0.01], [-(Wd - 0.42), roof - 0.08], [-(top - 0.1), y1 + 0.15], [-top, y1]];
  const arcN = arc.map((_, i) => {
    const a = arc[Math.max(0, i - 1)],
      b = arc[Math.min(arc.length - 1, i + 1)],
      dz = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dz, dy) || 1;
    return [0, -dz / l, dy / l];
  });
  for (let i = 0; i + 1 < arc.length; i++) {
    const [za, ya] = arc[i],
      [zb, yb] = arc[i + 1],
      na = arcN[i],
      nb = arcN[i + 1];
    quad([-L, ya, za], [L, ya, za], [L, yb, zb], [-L, yb, zb], grey, [1, 1, 1], [na, na, nb, nb]);
  }
  // The ends: a gangway end, or a cab.
  const endFace = (x, e, cell) => {
    // Strips following the section, the end's cell spread over them.
    const [cu0, cu1] = cell;
    for (let i = 0; i + 1 < sec.length; i++) {
      const [za, ya] = sec[i],
        [zb, yb] = sec[i + 1],
        V = (y) => 1 - (511 - ((y - y0) / (y1 - y0)) * 255) / 512,
        Uz = (z) => (cu0 + ((Wd - e * z) / (2 * Wd)) * (cu1 - cu0)) / 1024;
      quad([x, ya, e * za], [x, ya, -e * za], [x, yb, -e * zb], [x, yb, e * zb], [[Uz(e * za), V(ya)], [Uz(-e * za), V(ya)], [Uz(-e * zb), V(yb)], [Uz(e * zb), V(yb)]]);
    }
    // The end of the roof's arc.
    for (let i = 0; i + 1 < arc.length; i++) {
      const [za, ya] = arc[i],
        [zb, yb] = arc[i + 1];
      if (e > 0) quad([x, y1, 0], [x, y1, 0], [x, yb, zb], [x, ya, za], grey);
      else quad([x, y1, 0], [x, y1, 0], [x, ya, za], [x, yb, zb], grey);
    }
  };
  for (const e of [-1, 1]) {
    const cab = kind === 'cab' && e > 0;
    if (!cab) {
      endFace(e * L, e, [768, 1024]);
      continue;
    }
    if (far) {
      endFace(L, 1, [0, 256]);
      box(L - 0.25, 0.55, -1.3, L + 0.05, y0, 1.3, dark, [0.8, 0.8, 0.8]);
      continue;
    }
    // The cab: its face stands 0.3 m proud of the body on chamfered
    // corners, upright to the waist and raked back above it to the roof.
    const xs = L + 0.3,
      xt = L + 0.07,
      yw = 2.06,
      wn = Wd - 0.24,
      fx = (y) => (y <= yw ? xs : xs + ((xt - xs) * (y - yw)) / (y1 - yw)),
      V = (y) => 1 - (511 - ((y - y0) / (y1 - y0)) * 255) / 512,
      Uz = (z) => ((wn - z) / (2 * wn)) * 0.25,
      rows = [y0, 1.38, 1.75, yw, 2.6, y1],
      zs = (y) => {
        let z = sec[0][0];
        for (let i = 0; i + 1 < sec.length; i++) if (y >= sec[i][1] && y <= sec[i + 1][1]) z = sec[i][0] + ((sec[i + 1][0] - sec[i][0]) * (y - sec[i][1])) / (sec[i + 1][1] - sec[i][1] || 1);
        return z;
      };
    for (let i = 0; i + 1 < rows.length; i++) {
      const ya = rows[i],
        yb = rows[i + 1],
        xa = fx(ya),
        xb = fx(yb);
      // The face, across the cab texture.
      quad([xa, ya, wn], [xa, ya, -wn], [xb, yb, -wn], [xb, yb, wn], [[Uz(wn), V(ya)], [Uz(-wn), V(ya)], [Uz(-wn), V(yb)], [Uz(wn), V(yb)]]);
      // The chamfered corners back to the body's side, the cab's paint
      // and band carried round them.
      for (const k of [-1, 1]) {
        const ua = 0.004,
          A = [L, ya, k * zs(ya)],
          B = [L, yb, k * zs(yb)],
          C = [xb, yb, k * wn],
          D = [xa, ya, k * wn],
          uv = [[ua, V(ya)], [ua, V(yb)], [ua, V(yb)], [ua, V(ya)]];
        if (k > 0) quad(A, B, C, D, uv);
        else quad(A, D, C, B, [uv[0], uv[3], uv[2], uv[1]]);
      }
    }
    // The cab roof over the raked screen, back to the body's roof.
    const zt = zs(y1);
    quad([L, y1, zt], [L, y1, -zt], [xt, y1, -wn], [xt, y1, wn], grey);
    for (let i = 0; i + 1 < arc.length; i++) {
      const [za, ya] = arc[i],
        [zb, yb] = arc[i + 1];
      quad([L, y1, 0], [L, y1, 0], [L, yb, zb], [L, ya, za], grey);
    }
    // The skirt under the cab, the coupler and its cover.
    box(L - 0.2, 0.5, -1.25, xs + 0.02, y0, 1.25, dark, [0.85, 0.85, 0.85], true);
    box(xs, 0.72, -0.13, xs + 0.32, 0.92, 0.13, dark, [1.2, 1.2, 1.2]);
    // Wiper arms lying on the screen.
    for (const z of [-0.45, 0.45]) quad([fx(2.2) + 0.012, 2.2, z - 0.4], [fx(2.2) + 0.012, 2.2, z + 0.02], [fx(2.24) + 0.012, 2.24, z + 0.02], [fx(2.24) + 0.012, 2.24, z - 0.4], dark, [0.6, 0.6, 0.6]);
  }
  // Rubber gangway bellows of folds, meeting the next car's in the gap.
  for (const e of [-1, 1]) {
    if (kind === 'cab' && e > 0) continue;
    if (far) {
      box(Math.min(e * L, e * (L + 0.245)), 1.2, -0.62, Math.max(e * L, e * (L + 0.245)), 3.08, 0.62, dark, [0.55, 0.55, 0.55]);
      continue;
    }
    for (let f = 0; f < 5; f++) {
      const a = e * (L + f * 0.05),
        b = e * (L + f * 0.05 + 0.05),
        w = f % 2 ? 0.6 : 0.66,
        h = f % 2 ? 0.03 : 0;
      box(Math.min(a, b), 1.18 + h, -w, Math.max(a, b), 3.1 - h, w, dark, f % 2 ? [0.45, 0.45, 0.45] : [0.7, 0.7, 0.72]);
    }
  }
  // Under the floor: the sole bar and equipment cases of several sizes,
  // an air tank.
  if (far) box(-5.2, 0.5, -1.25, 5.2, y0, 1.25, dark);
  else {
    box(-L + 0.4, 0.92, -1.32, L - 0.4, y0, 1.32, dark, [0.7, 0.7, 0.7]);
    for (const [xa, xb, ya, d, k] of [[-5.1, -3.0, 0.42, 1.18, 1.1], [-2.7, -0.4, 0.5, 1.22, 0.95], [-0.1, 1.5, 0.36, 1.1, 1.25], [1.8, 3.4, 0.55, 1.2, 1.0], [3.7, 5.0, 0.45, 1.15, 1.15]])
      box(xa, ya, -d, xb, 0.92, d, dark, [k, k, k * 1.02], true);
    tube([-2.6, 0.62, -0.85], [-0.5, 0.62, -0.85], 0.2, 8, dark, [1.3, 1.3, 1.3]);
  }
  // The bogies: wheel sets, and near ones their side frames with axle
  // boxes and coil springs over them, brake units and a bolster.
  for (const bx of [-TRAIN_BOGIE, TRAIN_BOGIE]) {
    if (far) {
      box(bx - 1.35, 0.25, -1.05, bx + 1.35, 0.8, 1.05, dark, [1.2, 1.2, 1.2]);
      continue;
    }
    for (const k of [-1, 1]) {
      const z = k * 0.86;
      // Side frame: deep in the middle, lifting over the axle boxes.
      box(bx - 0.55, 0.42, z - 0.08, bx + 0.55, 0.72, z + 0.08, dark, [1.35, 1.35, 1.35]);
      for (const s of [-1, 1]) {
        box(bx + s * 0.55, 0.62, z - 0.07, bx + s * 1.45, 0.76, z + 0.07, dark, [1.35, 1.35, 1.35]);
        // Axle box and the coil spring over it.
        box(bx + s * 1.05 - 0.16, 0.3, z - 0.1, bx + s * 1.05 + 0.16, 0.52, z + 0.1, dark, [1.1, 1.1, 1.1]);
        tube([bx + s * 1.05, 0.52, z], [bx + s * 1.05, 0.64, z], 0.085, 8, dark, [0.8, 0.8, 0.8], 'y');
        // A brake unit inside the wheel.
        box(bx + s * 0.62, 0.34, z - 0.42 * k - 0.09, bx + s * 0.82, 0.56, z - 0.42 * k + 0.09, dark, [0.9, 0.9, 0.9]);
      }
    }
    // The bolster across, with the air springs under the body.
    box(bx - 0.3, 0.55, -1.0, bx + 0.3, 0.74, 1.0, dark, [1.2, 1.2, 1.2]);
    for (const k of [-1, 1]) tube([bx, 0.74, k * 0.98], [bx, 0.9, k * 0.98], 0.2, 10, dark, [0.7, 0.7, 0.7], 'y');
    // Wheels: tread and flange, a face with its hub.
    for (const wx of [-1.05, 1.05])
      for (const wz of [-0.535, 0.535]) {
        const R = 0.43,
          seg = 14;
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * 2 * PI,
            a1 = ((i + 1) / seg) * 2 * PI,
            P = (a, z, r = R) => [bx + wx + Math.cos(a) * r, R + Math.sin(a) * r, wz + z],
            sg = Math.sign(wz);
          quad(P(a0, 0.07), P(a1, 0.07), P(a1, -0.07), P(a0, -0.07), dark, [1.7, 1.7, 1.7], [[Math.cos(a0), Math.sin(a0), 0], [Math.cos(a1), Math.sin(a1), 0], [Math.cos(a1), Math.sin(a1), 0], [Math.cos(a0), Math.sin(a0), 0]]);
          // The face, dished to the hub.
          const hub = [bx + wx, R, wz + 0.09 * sg];
          if (sg > 0) quad(P(a0, 0.07), P(a1, 0.07), P(a1, 0.08, R * 0.3), P(a0, 0.08, R * 0.3), dark, [1.15, 1.15, 1.15]);
          else quad(P(a1, -0.07), P(a0, -0.07), P(a0, -0.08, R * 0.3), P(a1, -0.08, R * 0.3), dark, [1.15, 1.15, 1.15]);
          quad(hub, hub, P(sg > 0 ? a1 : a0, 0.08 * sg, R * 0.3), P(sg > 0 ? a0 : a1, 0.08 * sg, R * 0.3), dark, [1.4, 1.4, 1.4]);
        }
      }
  }
  // Air conditioners on the roof: a low case on a plinth, a darker top
  // with two fans in their rings.
  for (const ax of [-4.6, 4.6]) {
    if (far) {
      box(ax - 1.4, roof - 0.02, -0.75, ax + 1.4, roof + 0.32, 0.75, grey, [1.15, 1.15, 1.15]);
      continue;
    }
    box(ax - 1.45, roof - 0.04, -0.8, ax + 1.45, roof + 0.05, 0.8, grey, [0.8, 0.8, 0.8]);
    box(ax - 1.38, roof + 0.05, -0.74, ax + 1.38, roof + 0.3, 0.74, grey, [1.2, 1.2, 1.2]);
    for (const fx of [-0.7, 0.7]) {
      tube([ax + fx, roof + 0.3, 0], [ax + fx, roof + 0.33, 0], 0.36, 12, grey, [1.0, 1.0, 1.0], 'y');
      const seg = 12,
        y = roof + 0.33;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * 2 * PI,
          a1 = ((i + 1) / seg) * 2 * PI,
          C = [ax + fx, y - 0.04, 0],
          P = (a) => [ax + fx + Math.cos(a) * 0.36, y, Math.sin(a) * 0.36];
        quad(C, C, P(a0), P(a1), dark, [0.5, 0.5, 0.5]);
      }
    }
  }
  if (!far) {
    // A roof walkway of grating along the middle and the antenna at the cab.
    box(-3.0, roof - 0.01, -0.2, 3.0, roof + 0.03, 0.2, dark, [0.9, 0.9, 0.9]);
    if (kind === 'cab') box(L - 1.4, roof - 0.01, 0.3, L - 1.0, roof + 0.18, 0.34, dark, [0.8, 0.8, 0.8]);
  }
  if (kind === 'panto') {
    // A single-arm pantograph raised to the contact wire 4.95 m up, on
    // insulators over its base frame.
    const g = [0.35, 0.36, 0.38];
    box(1.2, roof, -0.55, 2.4, roof + 0.18, 0.55, plain(640, 384), g);
    if (!far) for (const [ix, iz] of [[1.3, -0.45], [1.3, 0.45], [2.3, -0.45], [2.3, 0.45]]) tube([ix, roof - 0.02, iz], [ix, roof + 0.16, iz], 0.05, 6, grey, [1.4, 1.35, 1.2], 'y');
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
// A train is shown from its start only once it has stood there out of
// view (one first met already on its way is shown at once), and it leaves
// the end of its track the first time it is out of view.
function trainsMove(dt, time) {
  trains.audible=null;
  if (!trainsStart()) return false;
  trafficFrustum();
  const { x, z } = player,
    q = trains.q,
    r = trains.r,
    run = trains.run || (trains.run = [0, 0, 0]),
    cars = trains.cars || (trains.cars = new Float32Array(TRAIN_CARS * 5)),
    counts = [0, 0, 0, 0, 0, 0],
    M = trains.meshes.map((m) => m.instanceMatrix.array),
    B = trains.meshes.map((m) => m.geometry.attributes.trainBand.array),
    I = trains.meshes.map((m) => m.geometry.attributes.trainInfo.array),
    was = trains.state,
    now = new Map();
  trains.lit.value = mode === 2 ? 1.6 : mode === 1 ? 0.45 : 0;
  let busy = false;
  trains.tracks.forEach((tr, ti) => {
    // Skip tracks with no point within 520 m.
    if (tr.far === undefined || Math.abs(tr.far - time) > 5) {
      tr.far = time;
      let near = Infinity;
      for (let i = 0; i < tr.pts.length; i += 8) near = Math.min(near, Math.hypot(tr.pts[i] - x, tr.pts[i + 1] - z));
      tr.near = near;
    }
    if (tr.near > 520) return;
    const clock = time + tr.phase,
      first = Math.floor((clock - tr.span - tr.hold) / tr.headway),
      last = Math.floor(clock / tr.headway);
    for (let k = first; k <= last; k++) {
      const tau = clock - k * tr.headway,
        key = ti * 1e6 + k;
      let state = was.get(key);
      if (state === 0 || !trainRun(tr, Math.min(tau, tr.span), run)) {
        if (state === 0) now.set(key, 0);
        continue;
      }
      // Where each car is, and whether any is in view.
      let seen = false;
      for (let i = 0; i < TRAIN_CARS; i++) {
        const sf = run[0] - i * TRAIN_PITCH - (TRAIN_PITCH - TRAIN_CAR) / 2,
          a = sf - (TRAIN_CAR / 2 - TRAIN_BOGIE),
          b = sf - (TRAIN_CAR / 2 + TRAIN_BOGIE),
          o = i * 5;
        cars[o + 4] = 0;
        if (b < 0 || a > tr.len) continue;
        // Along the track in its direction of running.
        trafficAt(tr, tr.dir > 0 ? a : tr.len - a, q);
        trafficAt(tr, tr.dir > 0 ? b : tr.len - b, r);
        const cx = (q[0] + r[0]) / 2,
          cz = (q[1] + r[1]) / 2,
          hl = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1;
        cars[o] = cx;
        cars[o + 1] = cz;
        cars[o + 2] = (q[0] - r[0]) / hl;
        cars[o + 3] = (q[1] - r[1]) / hl;
        const distance=Math.hypot(cx-x,cz-z);
        // A train behind the listener is audible even when culled visually.
        if(streetAudio && run[1]===0 && distance<(trains.audible?.distance??185))
          trains.audible={x:cx,z:cz,distance,time};
        if (distance > 480 || !trafficInView(cx, cz, 12)) continue;
        cars[o + 4] = 1;
        seen = true;
      }
      // 1 shown, 2 waiting at its start to be shown, 0 never (again).
      if (state === undefined) state = run[1] === 1 && seen ? 2 : 1;
      if (state === 2) state = run[1] !== 1 ? 0 : seen ? 2 : 1;
      if (state === 1 && tau > tr.span && (!seen || tau > tr.span + tr.hold)) {
        state = 0;
        if (seen) busy = true;
      }
      now.set(key, state);
      if (state !== 1) continue;
      const doors = run[2],
        moving = run[1] === 0 || (Math.abs(doors) > 0 && Math.abs(doors) < 1),
        crowd = 0.22 + 0.5 * roadsHash(ti, k, 47);
      for (let i = 0; i < TRAIN_CARS; i++) {
        const o = i * 5;
        if (!cars[o + 4]) continue;
        const cab = i === 0 || i === TRAIN_CARS - 1,
          kind = (cab ? 2 : i % 2 ? 1 : 0) + (Math.hypot(cars[o] - x, cars[o + 1] - z) > TRAIN_NEAR ? 3 : 0),
          j = counts[kind]++;
        if (j >= trains.meshes[kind].instanceMatrix.count) continue;
        // The rear cab faces backwards.
        const back = cab && i > 0,
          fx = back ? -cars[o + 2] : cars[o + 2],
          fz = back ? -cars[o + 3] : cars[o + 3],
          e = M[kind],
          m = j * 16;
        e[m] = fx;
        e[m + 1] = 0;
        e[m + 2] = fz;
        e[m + 3] = 0;
        e[m + 4] = 0;
        e[m + 5] = 1;
        e[m + 6] = 0;
        e[m + 7] = 0;
        e[m + 8] = -fz;
        e[m + 9] = 0;
        e[m + 10] = fx;
        e[m + 11] = 0;
        e[m + 12] = cars[o];
        e[m + 13] = TRAIN_RAIL;
        e[m + 14] = cars[o + 1];
        e[m + 15] = 1;
        B[kind].set(tr.band, j * 3);
        // Doors on the right of the running direction are on a car's +z
        // side, unless it faces backwards.
        const right = Math.max(0, back ? -doors : doors),
          left = Math.max(0, back ? doors : -doors),
          f = I[kind],
          n = j * 4;
        // A cab at the back of the train shows its tail lamps (+10).
        f[n] = roadsHash(ti * 31 + i, k, 53) + (back ? 10 : 0);
        f[n + 1] = right;
        f[n + 2] = left;
        f[n + 3] = crowd;
        if (moving) busy = true;
      }
    }
  });
  trains.state = now;
  trains.meshes.forEach((m, i) => {
    const n = Math.min(counts[i], m.instanceMatrix.count);
    if (!n && !m.count) return;
    m.count = n;
    m.visible = n > 0;
    m.instanceMatrix.needsUpdate = true;
    m.geometry.attributes.trainBand.needsUpdate = true;
    m.geometry.attributes.trainInfo.needsUpdate = true;
  });
  trains.drawn = counts.reduce((a, b) => a + b, 0);
  return busy;
}
lifeMovers.push({ move: trainsMove });
