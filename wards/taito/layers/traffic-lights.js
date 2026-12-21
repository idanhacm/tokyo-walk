// Moving traffic, part 3: lights. The lit lamp of each signal head that
// road() stands (green, yellow or red as the junction's cycle says; a head
// away from any junction stays green), and the lamps of moving vehicles at
// night: a glow over each head and tail lamp (and over the brake lamps
// whenever they are on) and a soft pool of headlight on the road ahead.
const trafficGlow = { ready: false, lamps: null, flares: null, pools: null, heads: [], at: null, frame: 0 };
const trafficSignalColours = [
  [0.1, 1.0, 0.78],
  [1.0, 0.66, 0.08],
  [1.0, 0.1, 0.05],
];
function trafficLightsSetup() {
  if (trafficGlow.ready || !renderer) return;
  trafficGlow.ready = true;
  // Signal lamps: discs just in front of the static lenses.
  const disc = new T.CircleGeometry(0.108, 18);
  trafficGlow.lamps = new T.InstancedMesh(disc, new T.MeshBasicMaterial({ color: 0xffffff }), 256);
  trafficGlow.lamps.count = 0;
  trafficGlow.lamps.frustumCulled = false;
  trafficGlow.lamps.instanceColor = new T.InstancedBufferAttribute(new Float32Array(256 * 3), 3);
  scene.add(trafficGlow.lamps);
  // Glows: camera-facing quads, added on top.
  const plane = new T.PlaneGeometry(1, 1),
    flare = new T.InstancedBufferGeometry();
  flare.index = plane.index;
  flare.setAttribute('position', plane.attributes.position);
  flare.setAttribute('uv', plane.attributes.uv);
  flare.setAttribute('flare', new T.InstancedBufferAttribute(new Float32Array(1200 * 4), 4).setUsage(T.DynamicDrawUsage));
  flare.setAttribute('flareColor', new T.InstancedBufferAttribute(new Float32Array(1200 * 3), 3).setUsage(T.DynamicDrawUsage));
  flare.instanceCount = 0;
  trafficGlow.flares = new T.Mesh(
    flare,
    new T.ShaderMaterial({
      vertexShader: `attribute vec4 flare;
attribute vec3 flareColor;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vUv = uv;
  vec4 mv = viewMatrix * vec4(flare.xyz, 1.);
  // A lamp keeps a few pixels' glow far off, and fades into the haze.
  float d = -mv.z;
  vColor = flareColor * exp(-d * .0045);
  mv.xy += position.xy * flare.w * max(1., d / 45.);
  mv.xyz *= 1. - min(.45, d * .5) / max(d, .01);
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `varying vec2 vUv;
varying vec3 vColor;
void main() {
  vec2 p = vUv * 2. - 1.;
  float r = dot(p, p);
  float a = (exp(-r * 14.) * 1.3 + exp(-r * 3.5) * .22) * (1. - smoothstep(.75, 1., r));
  gl_FragColor = vec4(vColor * a, 1.);
}`,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  trafficGlow.flares.frustumCulled = false;
  trafficGlow.flares.renderOrder = 3;
  scene.add(trafficGlow.flares);
  // Headlight pools: flat quads on the road ahead of each car.
  const pool = new T.InstancedBufferGeometry();
  pool.index = plane.index;
  pool.setAttribute('position', plane.attributes.position);
  pool.setAttribute('uv', plane.attributes.uv);
  pool.setAttribute('pool', new T.InstancedBufferAttribute(new Float32Array(300 * 4), 4).setUsage(T.DynamicDrawUsage));
  pool.setAttribute('poolSize', new T.InstancedBufferAttribute(new Float32Array(300 * 3), 3).setUsage(T.DynamicDrawUsage));
  pool.instanceCount = 0;
  trafficGlow.pools = new T.Mesh(
    pool,
    new T.ShaderMaterial({
      vertexShader: `attribute vec4 pool;
attribute vec3 poolSize;
varying vec2 vUv;
varying float vPower;
varying vec2 vSize;
void main() {
  vUv = uv;
  vPower = poolSize.z;
  vSize = poolSize.xy;
  vec2 dir = pool.zw, left = vec2(dir.y, -dir.x);
  vec2 p = pool.xy + dir * (uv.y * poolSize.x) + left * ((uv.x - .5) * poolSize.y * (.45 + .55 * uv.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, .006, p.y, 1.);
}`,
      fragmentShader: `varying vec2 vUv;
varying float vPower;
varying vec2 vSize;
void main() {
  // Metres ahead of the bumper, and to the left of the middle.
  float d = vUv.y * vSize.x, s = (vUv.x - .5) * vSize.y * (.45 + .55 * vUv.y);
  // Two low beams from lamps either side, each a cone spreading wider on
  // the kerb side (left) than towards oncoming traffic, brightest some
  // metres out where they meet the road, fading with distance.
  float lobe = 0.;
  for (int i = 0; i < 2; i++) {
    float a = (s - (i == 0 ? .62 : -.62)) / (d + .9), w = a > 0. ? .44 : .3;
    lobe += exp(-a * a / (w * w));
  }
  float fall = smoothstep(.6, 6., d) / (1. + d * d / 150.) * (1. - smoothstep(.8, 1., vUv.y)) * (1. - smoothstep(.4, .5, abs(vUv.x - .5)));
  gl_FragColor = vec4(vec3(1., .9, .74) * lobe * .55 * fall * vPower, 1.);
}`,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  trafficGlow.pools.frustumCulled = false;
  trafficGlow.pools.renderOrder = 2;
  scene.add(trafficGlow.pools);
}
// The light each head shows now: 0 green, 1 yellow, 2 red.
function trafficHeadState(head, t) {
  const sig = head.node && trafficSignalPlan(head.node);
  if (!sig || !head.arm || !sig.group.has(head.arm)) return 0;
  return trafficLight(sig, sig.group.get(head.arm), t)[0];
}
// The signal lamps: the lit lamp of every head within 170 m. Called by
// trafficSignal() as heads are stood (so they show even while life rests,
// at the light of the life time they rest at) and by trafficLightsDraw().
// True when a lamp in view changed.
const trafficLampScratch = { M: new T.Matrix4(), Q: new T.Quaternion(), S: new T.Vector3(1, 1, 1), P: new T.Vector3(), Z: new T.Vector3(0, 0, 1), F: new T.Vector3() };
function trafficLamps() {
  trafficLightsSetup();
  const g = trafficGlow,
    t = lifeTime.value,
    { x, z } = player,
    { M, Q, S, P, Z, F } = trafficLampScratch;
  let busy = false;
  // Heads within 170 m, refreshed every 20 m walked or as heads register.
  if (!g.at || Math.hypot(x - g.at[0], z - g.at[1]) > 20 || g.known !== trafficNet.heads.size) {
    g.at = [x, z];
    g.known = trafficNet.heads.size;
    g.heads = [...trafficNet.heads.values()].filter((h) => Math.hypot(h.u - x, h.v - z) < 170);
    busy = true;
  }
  const L = g.lamps,
    power = mode === 2 ? 5.5 : mode === 1 ? 3.6 : 2.4;
  let n = 0;
  for (const h of g.heads) {
    const state = trafficHeadState(h, t);
    if (state !== h.state) {
      if (h.state >= 0 && trafficInView(h.u, h.v, 6)) busy = true;
      h.state = state;
    }
    if (n >= 256) break;
    const p = h.lamps[state];
    P.set(p[0], p[1], p[2]);
    F.set(h.face[0], 0, h.face[1]).normalize();
    Q.setFromUnitVectors(Z, F);
    M.compose(P, Q, S);
    L.setMatrixAt(n, M);
    const c = trafficSignalColours[state];
    L.instanceColor.setXYZ(n, c[0] * power, c[1] * power, c[2] * power);
    n++;
  }
  L.count = n;
  L.visible = n > 0;
  L.instanceMatrix.needsUpdate = true;
  L.instanceColor.needsUpdate = true;
  return busy;
}
// Fills the lamps, glows and pools for the frame. True when a lamp in view
// changed.
function trafficLightsDraw() {
  const g = trafficGlow;
  if (!g.ready) return false;
  const night = mode === 2 ? 1 : mode === 1 ? 0.5 : 0,
    busy = trafficLamps(),
    F = trafficLampScratch.F;
  const fl = g.flares.geometry.attributes.flare.array,
    fc = g.flares.geometry.attributes.flareColor.array;
  let f = 0;
  const glow = (px, py, pz, size, r, gr, b) => {
    if (f >= 1200) return;
    fl[f * 4] = px;
    fl[f * 4 + 1] = py;
    fl[f * 4 + 2] = pz;
    fl[f * 4 + 3] = size;
    fc[f * 3] = r;
    fc[f * 3 + 1] = gr;
    fc[f * 3 + 2] = b;
    f++;
  };
  if (night > 0)
    for (const h of g.heads) {
      const p = h.lamps[h.state],
        c = trafficSignalColours[h.state];
      F.set(h.face[0], 0, h.face[1]).normalize();
      glow(p[0] + F.x * 0.05, p[1], p[2] + F.z * 0.05, 0.9, c[0] * 1.6 * night, c[1] * 1.6 * night, c[2] * 1.6 * night);
    }
  // Vehicle lamps after dusk, brake lamps by day too (smaller).
  const pa = g.pools.geometry.attributes.pool.array,
    ps = g.pools.geometry.attributes.poolSize.array;
  let np = 0;
  for(let i=traffic.pilot?-1:0;i<traffic.cars.length;i++){
    const c=i<0?traffic.pilot:traffic.cars[i];
    if (!c.seen) continue;
    const e = traffic.models[c.m],
      spots = e.lamps,
      hx = c.hx,
      hz = c.hz,
      at = (p, side) => [c.x + hx * p[0] - hz * p[2] * side, p[1], c.z + hz * p[0] + hx * p[2] * side];
    const sides = spots.one ? [1] : [-1, 1];
    if (night > 0) {
      for (const sd of sides) {
        const [px, py, pz] = at(spots.head, sd),
          k = typeof trafficLampBeam === 'function' ? trafficLampBeam(c, px, py, pz, 1) : 1;
        glow(px, py, pz, 0.75 * (0.4 + 0.6 * k), 1.5 * night * k, 1.36 * night * k, 1.12 * night * k);
      }
      if (np < 300 && !e.bike) {
        pa[np * 4] = c.x + hx * (c.len / 2 + 0.3);
        pa[np * 4 + 1] = c.z + hz * (c.len / 2 + 0.3);
        pa[np * 4 + 2] = hx;
        pa[np * 4 + 3] = hz;
        ps[np * 3] = 18;
        ps[np * 3 + 1] = Math.max(4.4, c.wid * 2.6);
        ps[np * 3 + 2] = 0.55 * night;
        np++;
      }
    }
    if (night > 0 || c.brake) {
      const red = c.brake ? 1.0 : 0.32;
      for (const sd of sides) {
        const [px, py, pz] = at(spots.tail, sd),
          k = typeof trafficLampBeam === 'function' ? trafficLampBeam(c, px, py, pz, -1) : 1;
        glow(px, py, pz, (night > 0 ? 0.55 : 0.3) * (0.4 + 0.6 * k), red * (night > 0 ? 1.4 : 0.35) * k, red * 0.08 * k, red * 0.04 * k);
      }
    }
  }
  g.flares.geometry.instanceCount = f;
  g.flares.visible = f > 0;
  g.flares.geometry.attributes.flare.needsUpdate = g.flares.geometry.attributes.flareColor.needsUpdate = true;
  g.pools.geometry.instanceCount = np;
  g.pools.visible = np > 0;
  g.pools.geometry.attributes.pool.needsUpdate = g.pools.geometry.attributes.poolSize.needsUpdate = true;
  return busy;
}
