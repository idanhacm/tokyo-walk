// Moving traffic, part 2: vehicles on the lane network of traffic-roads.js.
// Cars, taxis, vans, trucks and two-wheelers keep left, follow the car ahead
// (the intelligent driver model: smooth starts, gaps that grow with speed,
// firm but not sudden braking), slow for the turn ahead and take it on a
// curve, stop at red lights and at the stop markings of minor roads, give
// way across a junction box to whoever is in it (and go into one only with
// room past the zebra beyond it), ease out round parked cars,
// wait short of a zebra while people crossing on it are in or coming into
// their way (people-places.js), and wait for anyone standing in their path. Main roads within TRAFFIC_R m
// of the walker carry steady traffic, lanes within TRAFFIC_LANE m now and
// then a car or scooter; vehicles appear and leave out of sight at the edge.
// The models and paint sheet are the parked fleet's (vehicles-models.js),
// drawn instanced with a near and a far version, lamps lit by the shader.
const TRAFFIC_R = 180,
  TRAFFIC_LANE = 85,
  TRAFFIC_NEAR = 42,
  TRAFFIC_FAR = 170,
  // Milliseconds a tick for the walk's refresh of the lanes in reach.
  TRAFFIC_STEP_MS = 2.5;
// Desired speed by road rank (m/s) and vehicles per metre of lane.
const trafficSpeed = [0, 4.7, 9.4, 12.2, 13.6],
  trafficDensity = [0, 1 / 320, 1 / 46, 1 / 33, 1 / 34];
const trafficMix = {
  main: [['taxi', 21], ['sedan', 15], ['minivan', 12], ['hatch', 8], ['keiBox', 7], ['van', 10], ['keiVan', 4], ['boxTruck', 10], ['keiTruck', 2], ['bus', 4], ['scooter', 2.5], ['scooterBox', 1.5], ['motorbike', 3]],
  two: [['taxi', 13], ['sedan', 11], ['minivan', 10], ['hatch', 10], ['keiBox', 15], ['van', 10], ['keiVan', 9], ['boxTruck', 5], ['keiTruck', 5], ['scooter', 5], ['scooterBox', 3], ['motorbike', 4]],
  lane: [['keiBox', 30], ['keiVan', 18], ['scooter', 15], ['scooterBox', 9], ['hatch', 8], ['keiTruck', 12], ['motorbike', 5]],
};
const traffic = {
  ready: false,
  cars: [],
  active: [],
  centre: null,
  last: null,
  job: null,
  frame: 0,
  next: 1,
  rnd: random(90211),
  spawnClock: 0,
  models: [],
  index: new Map(),
  frustum: new T.Frustum(),
  view: new T.Matrix4(),
  sphere: new T.Sphere(),
  night: { value: 0 },
  lit: -1,
  q: [0, 0, 0, 0],
  r: [0, 0, 0, 0],
  limit: { c: null, v0: 0, acc: Infinity },
};
// Everything the cars need: the network, the models and the meshes.
function trafficStart() {
  if (traffic.ready) return true;
  if (typeof vehicleReady !== 'function' || !vehicleReady() || !trafficBuild()) return false;
  traffic.ready = true;
  const map = vehicleFleet.near.map,
    surface = vehicleFleet.near.roughnessMap,
    material = trafficMaterial(map, surface, true),
    distant = trafficMaterial(map, surface, false);
  if (typeof vehicleShadowMesh === 'function') traffic.shadow = vehicleShadowMesh(200);
  const list = [...new Set(Object.values(trafficMix).flatMap((m) => m.map(([n]) => n)))],
    moving = typeof vehicleMoving === 'function' ? vehicleMoving() : [];
  for (const name of list) {
    // The bus, and two-wheelers upright with a rider, only move.
    const model = moving.find((m) => m.name === name) || vehicleFleet.models.find((m) => m.name === name);
    if (!model) continue;
    const bike = !!model.spec.bike,
      hubs = model.high.userData.wheels,
      first = hubs ? hubs.findIndex((v, i) => i % 4 === 3 && v > 0.5 && v < 1.5) : -1,
      entry = {
        name, len: model.len, wid: model.wid, bike,
        big: name === 'bus' || name === 'boxTruck',
        near: trafficMesh(model.high, material, 40),
        far: trafficMesh(model.low, distant, 120),
        lamps: model.lamps || trafficLampSpots(model),
        high: (typeof vehicleHeights === 'object' && vehicleHeights[name]) || 1.6,
        // Wheel radius, for how fast the wheels turn.
        R: first > 0 ? hubs[first - 2] : 0.3,
      };
    traffic.index.set(name, traffic.models.length);
    traffic.models.push(entry);
  }
  if (typeof trafficLightsSetup === 'function') trafficLightsSetup();
  return true;
}
function trafficMesh(src, material, cap) {
  const g = new T.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color', 'vehicleKind']) if (src.attributes[name]) g.setAttribute(name, src.attributes[name]);
  g.setIndex(src.index);
  if (!src.userData.wheelHubs) src.userData.wheelHubs = new T.BufferAttribute(src.userData.wheels || new Float32Array(src.attributes.position.count * 4), 4);
  g.setAttribute('vehicleWheel', src.userData.wheelHubs);
  for (const [name, n] of [['vehicleTint', 3], ['vehicleFinish', 2], ['vehicleLamps', 4], ['vehicleDrive', 4]])
    g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(T.DynamicDrawUsage));
  const mesh = new T.InstancedMesh(g, material, cap);
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  return mesh;
}
// Front and rear lamp centres of a model (x, y, z of the right-hand one).
function trafficLampSpots(model) {
  const s = model.spec || {},
    f = s.front?.lamp,
    r = s.rear?.lamp,
    L = model.len / 2;
  if (model.spec.bike) return { head: [L - 0.12, 0.95, 0], tail: [-L + 0.1, 0.78, 0], one: true };
  if (model.name === 'boxTruck') return { head: [3.02, 0.58, 0.65], tail: [-3.08, 0.55, 0.75] };
  if (model.name === 'bus') return { head: [5.27, 0.6, 0.88], tail: [-5.27, 0.95, 1.06] };
  if (model.name === 'keiTruck') return { head: [1.71, 0.75, 0.46], tail: [-1.71, 0.55, 0.6] };
  return {
    head: [L + 0.01, f ? (f[0] + f[1]) / 2 : 0.6, f ? (f[2] + Math.min(f[3], model.wid / 2 - 0.05)) / 2 : 0.55],
    tail: [-L - 0.01, r ? (r[0] + r[1]) / 2 : 0.8, r ? (r[2] + Math.min(r[3], model.wid / 2 - 0.05)) / 2 : 0.6],
  };
}
// The parked fleet's material, every instance in reach, with its lamps lit:
// head lamps and tail lamps after dusk, brake lamps whenever braking, and
// the indicators on the side of a turn. The wheels turn about their hubs by
// the angle each vehicle has rolled, and the front ones steer. near: the
// detailed version, with a driver at the wheel.
function trafficMaterial(map, surface, near) {
  const m = vehicleMaterial(map, surface, false, { near, driver: near, reach: TRAFFIC_NEAR }),
    base = m.onBeforeCompile;
  m.userData.lod.value.set(-1, 1e12);
  m.onBeforeCompile = (shader, r) => {
    base(shader, r);
    shader.uniforms.trafficNight = traffic.night;
    shader.uniforms.trafficTime = lifeTime;
    shader.vertexShader =
      'uniform float trafficTime;\nattribute vec4 vehicleLamps;\nattribute vec4 vehicleWheel;\nattribute vec4 vehicleDrive;\nvarying float vCompanion;\nvarying vec3 vTrafficLamps;\nvarying float vTrafficBlink;\nvarying float vTrafficRear;\nvarying vec3 vTrafficFwd;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
  float onWheel = step(.5, vehicleWheel.w) * step(vehicleWheel.w, 1.5);
  float wheelA = -vehicleLamps.w * onWheel;
  mat2 wheelTurn = mat2(cos(wheelA), sin(wheelA), -sin(wheelA), cos(wheelA));
  float steerA = vehicleDrive.x * onWheel * step(0., vehicleWheel.x);
  mat2 steerTurn = mat2(cos(steerA), sin(steerA), -sin(steerA), cos(steerA));
  objectNormal.xy = wheelTurn * objectNormal.xy;
  objectNormal.xz = steerTurn * objectNormal.xz;
  // Wipers (w = 2 + the angle of the screen's slope): while it rains they
  // sweep up the screen about their pivots and back, 1.1 s in every 1.9.
  float wipeA = 0.;
  vec2 wipeU = vec2(0., 1.);
  if (vehicleWheel.w > 1.5 && vehicleDrive.w > .5) {
    wipeU = vec2(cos(vehicleWheel.w - 2.), sin(vehicleWheel.w - 2.));
    wipeA = .86 * (1. - cos(6.2832 * min(mod(trafficTime + vehicleDrive.w, 1.9) / 1.1, 1.)));
  }
  mat2 wipeTurn = mat2(cos(wipeA), sin(wipeA), -sin(wipeA), cos(wipeA));
  vec2 wipeN = vec2(wipeU.y, -wipeU.x), wipeNz = wipeTurn * vec2(dot(objectNormal.xy, wipeU), objectNormal.z);
  objectNormal = vec3(wipeU * wipeNz.x + wipeN * dot(objectNormal.xy, wipeN), wipeNz.y);`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  transformed.xy = vehicleWheel.xy + wheelTurn * (transformed.xy - vehicleWheel.xy);
  transformed.xz = vehicleWheel.xz + steerTurn * (transformed.xz - vehicleWheel.xz);
  if (wipeA > 0.) {
    vec3 wipeQ = transformed - vehicleWheel.xyz;
    vec2 wipeQz = wipeTurn * vec2(dot(wipeQ.xy, wipeU), wipeQ.z);
    transformed = vehicleWheel.xyz + vec3(wipeU * wipeQz.x + wipeN * dot(wipeQ.xy, wipeN), wipeQz.y);
  }
  vTrafficLamps = vehicleLamps.xyz;
  vCompanion = step(2.,vTrafficLamps.x);
  vTrafficLamps.x -= 2.*vCompanion;
  vTrafficBlink = position.z > 0. ? vehicleDrive.z : vehicleDrive.y;
  vTrafficRear = step(position.x, 0.);
  #ifdef USE_INSTANCING
    vTrafficFwd = (modelMatrix * instanceMatrix * vec4(1., 0., 0., 0.)).xyz;
  #else
    vTrafficFwd = (modelMatrix * vec4(1., 0., 0., 0.)).xyz;
  #endif`,
        );
    shader.fragmentShader =
      'varying float vCompanion;\nvarying vec3 vTrafficLamps;\nvarying float vTrafficBlink;\nvarying float vTrafficRear;\nvarying vec3 vTrafficFwd;\nuniform float trafficNight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `#ifdef USE_MAP
  vec2 lampUV = vMapUv;
  float lampRow = step(.0625, lampUV.y) * step(lampUV.y, .125),
    lampTop = step(lampUV.y, .0625),
    inHead = step(.625, lampUV.x) * step(lampUV.x, .75) * lampRow + step(.875, lampUV.x) * step(lampUV.x, .9375) * lampTop,
    inTail = step(.75, lampUV.x) * step(lampUV.x, .875) * lampRow + step(.9375, lampUV.x) * lampTop,
    inAmber = step(abs(lampUV.x - .84375) + abs(lampUV.y - .03125), .004),
    inStop = step(abs(lampUV.x - .90625) + abs(lampUV.y - .53125), .004),
    inRoof = step(abs(lampUV.x - .96875) + abs(lampUV.y - .53125), .004),
    inDest = step(.75, lampUV.x) * step(.625, lampUV.y) * step(lampUV.y, .6875) * smoothstep(.25, .6, diffuseColor.r),
    // LED strips: a head lamp's running light, a tail lamp's light guide.
    inLedHead = step(abs(lampUV.x - .53125) + abs(lampUV.y - .78125), .004),
    inLedTail = step(abs(lampUV.x - .59375) + abs(lampUV.y - .78125), .004),
    // A bus's windows (vehicleCells.litGlass): its saloon lit at night,
    // traced inside on the near version close by, an even glow beyond.
    inSaloon = step(abs(lampUV.x - .564453) + abs(lampUV.y - .0625), .0008) * trafficNight;
  inHead += inLedHead;
  inTail += inLedTail;
  outgoingLight += vec3(.5, .54, .56) * vColor * inSaloon${near ? ` * smoothstep(${(TRAFFIC_NEAR * 0.58).toFixed(1)}, ${(TRAFFIC_NEAR * 0.97).toFixed(1)}, distance(vVehicleSite, cameraPosition))` : ''};
  // Lamps light through their lenses: brightest at the bulbs, projector
  // lenses and reflectors of a head lamp and the red core of a tail lamp,
  // the dark housing round them barely lit, and never the white of a
  // reversing lamp. A head lamp throws its light ahead: seen from in front,
  // in its beam, it dazzles; from the side only its lenses and running
  // light glow, so the lamp keeps its shape. A tail lamp spreads wider.
  float lampLum = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)),
    lampAxis = dot(normalize(cameraPosition - vVehicleSite), normalize(vTrafficFwd)),
    headBeam = mix(1., .13 + .87 * pow(clamp(lampAxis, 0., 1.), 6.), vehicleLook.z),
    tailBeam = mix(1., .5 + .5 * pow(clamp(-lampAxis, 0., 1.), 2.), vehicleLook.z),
    headCore = smoothstep(.12, .5, lampLum),
    headK = mix(1., .03 + 1.5 * headCore * headCore, vehicleLook.z),
    tailK = mix(1., .05 + 2.6 * clamp(diffuseColor.r - diffuseColor.g * 1.5, 0., 1.), vehicleLook.z);
  outgoingLight += vec3(1., .93, .82) * inHead * headK * vTrafficLamps.x * (1.2 + 6.2 * trafficNight * headBeam)
    + vec3(1., .05, .025) * inTail * tailK * (vTrafficLamps.y * (.6 + 1.5 * trafficNight * tailBeam) + vTrafficLamps.z * (2.6 + 3. * trafficNight * tailBeam))
    + vec3(1., .05, .025) * inStop * vTrafficLamps.z * (3. + 3.4 * trafficNight)
    + vec3(1., .8, .46) * inRoof * (.3 + 2.6 * trafficNight)
    + vec3(1., .52, .1) * inDest * (.8 + 2.4 * trafficNight)
    + vec3(1., .36, .03) * inAmber * vTrafficBlink * (2.2 + 4. * trafficNight);
  // The rear plate, lit from its lamp above (brighter at the top), and the
  // lamp's own lens; the panel itself gives no light.
  float inPlate = step(lampUV.x, .5) * step(.75, lampUV.y) * step(lampUV.y, .8125),
    inPlateLamp = step(abs(lampUV.x - .84375) + abs(lampUV.y - .59375), .004);
  outgoingLight += diffuseColor.rgb * inPlate * vTrafficRear * vTrafficLamps.y * trafficNight * (.5 - .34 * fract(lampUV.y * 16.))
    + vec3(1., .97, .9) * inPlateLamp * vTrafficLamps.y * (.4 + 2.6 * trafficNight);
  #endif
  #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'trafficVehicle' + (typeof localLighting === 'object' ? 1 : 0) + (near ? 'n' : 'f');
  return m;
}
// How much of a lamp's glare (traffic-lights.js) reaches the eye: a head
// lamp (dir 1) dazzles only from within its beam ahead, a tail lamp (dir -1)
// shows over a wider angle behind; from the side the glare shrinks to the
// lens, so a lamp seen across the street keeps its shape.
function trafficLampBeam(c, px, py, pz, dir) {
  const ex = camera.position.x - px,
    ey = camera.position.y - py,
    ez = camera.position.z - pz,
    a = Math.max(0, (dir * (c.hx * ex + c.hz * ez)) / (Math.hypot(ex, ey, ez) || 1));
  return dir > 0 ? 0.08 + 0.92 * a ** 6 : 0.3 + 0.7 * a * a;
}
function trafficPick(list, rnd) {
  let pick = rnd() * list.reduce((s, c) => s + c[1], 0);
  for (const [name, w] of list) if ((pick -= w) <= 0) return name;
  return list[0][0];
}
// A new vehicle on a lane at s, seeded.
function trafficCar(path, s, seed, v = null) {
  const rnd = random(seed),
    list = path.k >= 3 ? trafficMix.main : path.k === 2 ? trafficMix.two : trafficMix.lane;
  let name = trafficPick(list, rnd);
  if (!traffic.index.has(name)) name = 'sedan';
  const m = traffic.index.get(name),
    model = traffic.models[m],
    fleet = vehicleFleet.models.findIndex((f) => f.name === name),
    [hex, metal] = fleet >= 0 ? vehiclePaint(fleet, rnd) : [[0xeeece4, 0xe8e6dc, 0xf2f2ee][Math.floor(rnd() * 3)], 0.05],
    work = ['keiVan', 'van', 'keiTruck', 'boxTruck', 'bus'].includes(name);
  const v0 = trafficSpeed[path.k] * (0.88 + 0.22 * rnd()) * (model.big ? 0.9 : 1) * (model.bike && path.k <= 1 ? 1.15 : 1);
  const car = {
    id: traffic.next++, m, name, len: model.len, wid: model.wid, hw: model.wid / 2, big: model.big, bike: model.bike,
    path, s, v: v === null ? v0 * 0.85 : v, a: 0, v0, prev: null, turn: null, exit: null,
    tint: vehicleTint(hex), finish: [metal, clamp((work ? 0.4 : 0.1) + rnd() * 0.5, 0, 1)],
    wait: 0, stopped: 0, committed: false, boxNode: null, boxTurn: null, brake: 0, braking: 0, zebra: false, lat: 0, seen: false,
    x: 0, z: 0, hx: 1, hz: 0, rnd: random(seed * 31 + 7), roll: rnd() * 6.28, R: model.R,
    steer: 0, aim: 0, signal: 0, blink: 0, phase: rnd() * 0.7,
  };
  trafficRoute(car);
  return car;
}
// Picks the way on at the end of the car's lane: straight on mostly, left
// from the outer lane, right from the inner one, seldom off a main road into
// a lane, and never back the way it came.
function trafficRoute(car) {
  const P = car.path;
  car.turn = car.exit = null;
  car.committed = false;
  car.stopped = 0;
  if (P.turn) return;
  // Chosen already when the lane before was short (see below).
  const after = car.after;
  car.after = null;
  const pick = after && after.from === P ? [after.exit, after.turn] : trafficChoose(car, P);
  car.signal = 0;
  if (!pick) return;
  [car.exit, car.turn] = pick;
  // Which way it turns, for the indicators: +1 right, -1 left.
  const a = trafficAt(P, P.len, traffic.r),
    ax = a[2],
    az = a[3],
    b = trafficAt(car.exit, 0, traffic.r),
    cross = ax * b[3] - az * b[2];
  car.signal = cross > 0.35 ? 1 : cross < -0.35 ? -1 : 0;
  // Past a lane shorter than 15 m (two junctions close together) the way on
  // beyond it is chosen now, so the car can judge both junctions before it
  // goes into the first.
  if (car.exit.len < 15) {
    const next = trafficChoose(car, car.exit);
    if (next) car.after = { from: car.exit, exit: next[0], turn: next[1] };
  }
}
function trafficChoose(car, P) {
  const node = P.endNode,
    inx = -P.endArm.dx,
    inz = -P.endArm.dz,
    lanes = trafficLaneOffsets[P.k].length,
    options = [];
  let total = 0;
  for (const A of node.arms) {
    if (A === P.endArm || !A.link.drive) continue;
    const ahead = A.dx * inx + A.dz * inz,
      left = A.dx * inz - A.dz * inx;
    if (ahead < -0.8) continue;
    const type = ahead > 0.72 ? 0 : left > 0 ? 1 : 2;
    if (lanes > 1 && ((P.j === 0 && type === 1) || (P.j === lanes - 1 && type === 2))) continue;
    const k = A.link.k;
    if ((car.big && k < 2) || (car.name === 'bus' && k < 3)) continue;
    let w = type === 0 ? 3 : 1;
    if (k < 2 && P.k >= 2) w *= 0.1;
    if (k >= 2 && P.k < 2) w *= 2;
    const far = trafficNet.nodes.get(A.dir > 0 ? A.link.to : A.link.from);
    // Never into a dead end: there is no way on from it.
    if (!far.arms.some((B) => B.link !== A.link && B.link.drive)) continue;
    const out = trafficLaneOffsets[k].length,
      j = type === 1 ? out - 1 : type === 2 ? 0 : Math.min(P.j, out - 1);
    options.push([w, A, j]);
    total += w;
  }
  if (!options.length) return null;
  let pick = car.rnd() * total;
  for (const [w, A, j] of options)
    if ((pick -= w) <= 0 || options.length === 1) {
      const exit = trafficPath(A.link, A.dir, j);
      return [exit, trafficTurn(P, exit)];
    }
  return null;
}
// Leaves the current path for the next: a lane into its turn, a turn into
// its exit lane.
function trafficAdvance(car) {
  const P = car.path;
  if (!P.turn) {
    trafficEnter(car);
    car.prev = P;
    car.path = car.turn;
    car.s -= P.len;
  } else {
    car.prev = P;
    car.s -= P.len;
    car.path = car.exit;
    trafficRoute(car);
  }
}
// A car is in a junction box from when its front enters until its rear
// leaves, or until it enters the next box past a lane shorter than itself.
function trafficEnter(car) {
  if (!car.turn || car.boxNode === car.turn.node) return;
  if (car.boxNode) trafficLeave(car);
  car.boxNode = car.turn.node;
  car.boxTurn = car.turn;
  car.boxNode.box.push(car);
}
function trafficLeave(car) {
  const box = car.boxNode?.box;
  if (box) {
    const i = box.indexOf(car);
    if (i >= 0) box.splice(i, 1);
  }
  car.boxNode = car.boxTurn = null;
}
// The cars on a path, rear first, rebuilt each step.
function trafficSort() {
  for (const P of traffic.touched) P.cars.length = 0;
  traffic.touched.clear();
  for (const c of traffic.cars) {
    c.path.cars.push(c);
    traffic.touched.add(c.path);
  }
  for (const P of traffic.touched) if (P.cars.length > 1) P.cars.sort((a, b) => a.s - b.s);
}
// The intelligent driver model's acceleration towards gap g (bumper to
// bumper) behind something moving at u.
function trafficIdm(c, g, u, v0) {
  const a = c.big ? 1.0 : c.bike ? 2.0 : 1.5,
    b = 2.4,
    s0 = c.bike ? 1.6 : 2.2,
    T = c.bike ? 1.0 : 1.3,
    v = c.v,
    want = s0 + Math.max(0, v * T + (v * (v - u)) / (2 * Math.sqrt(a * b)));
  return a * (1 - (v / Math.max(v0, 0.1)) ** 4 - (want / Math.max(g, 0.1)) ** 2);
}
// The rearmost car on a path and its position.
function trafficRear(P) {
  return P.cars.length ? P.cars[0] : null;
}
// Whether the car may drive into the junction box at the end of its lane.
// A car whose front is already over the box's edge goes before any that came
// in after it: two arriving together would otherwise each wait for the other
// for good, nose to nose at the edge (and on the stripes there).
function trafficMayEnter(c, time) {
  const turn = c.turn;
  if (!turn) return false;
  const node = turn.node,
    ex = c.exit,
    box = node.box,
    mine = c.boxNode === node ? box.indexOf(c) : -1,
    before = mine >= 0 ? mine : box.length;
  // A lane carries one vehicle at a time.
  if (ex.k <= 1) {
    for (const j of [0])
      for (const d of [1, -1]) {
        const Q = trafficNet.paths.get(ex.link.id * 8 + (d > 0 ? 4 : 0) + j);
        if (Q && Q.cars.length) return false;
      }
    for (let i = 0; i < before; i++) if (box[i] !== c && box[i].boxTurn.to.link === ex.link) return false;
  }
  // Room on the exit lane past the box, and past the zebra just beyond it,
  // as the lane will stand once everyone on it, and everyone in the box
  // before this car bound for it, has closed up behind its stop line: no car
  // goes in that would have to stop in the box or on the stripes. Short of
  // the box, the last car on the lane must also be far enough along already
  // and the turn clear of the car ahead on it; once in, it just follows them.
  const need = c.len + 3 + trafficZebraEnd(ex);
  let used = 0,
    bound = 0;
  for (const o of ex.cars) used += o.len + 2.5;
  for (let i = 0; i < before; i++) {
    const o = box[i];
    if (o !== c && o.boxTurn.to === ex && (o.path !== ex || ex.cars.indexOf(o) < 0)) bound += o.len + 2.5;
  }
  // Those ahead of it in its lane, not in yet, bound the same way: they go
  // first.
  const lane = c.path.cars;
  if (!c.path.turn)
    for (let i = lane.indexOf(c) + 1; i > 0 && i < lane.length; i++) {
      const o = lane[i];
      if (o.exit === ex && o.boxNode !== node) bound += o.len + 2.5;
    }
  if ((used || bound) && ex.stop - used - bound < need) return false;
  // Two junctions close together (trafficRoute): room past the second too,
  // and no one in its box in the way, or the car would stand between them.
  const A = c.after;
  if (A && A.from === ex) {
    const E = A.exit,
      far = A.turn.node;
    let used2 = 0;
    for (const o of E.cars) used2 += o.len + 2.5;
    for (const o of far.box) {
      if (o.boxTurn.to === E && (o.path !== E || E.cars.indexOf(o) < 0)) used2 += o.len + 2.5;
      if (trafficConflict(o.boxTurn, A.turn)) return false;
    }
    for (const o of ex.cars) if (o.exit === E && o.boxNode !== far) used2 += o.len + 2.5;
    for (let i = 0; i < before; i++) {
      const o = box[i];
      if (o !== c && o.path !== ex && o.after && o.after.exit === E) used2 += o.len + 2.5;
    }
    if (used2 && E.stop - used2 < c.len + 3 + trafficZebraEnd(E)) return false;
  }
  if (mine < 0) {
    const rear = trafficRear(ex);
    if (rear && rear.s - rear.len / 2 < need + bound) return false;
    if (turn.cars.length && turn.cars[0].s - turn.cars[0].len / 2 < c.len + 2) return false;
  }
  for (let i = 0; i < before; i++) if (box[i] !== c && trafficConflict(box[i].boxTurn, turn)) return false;
  // At a junction without signals a minor road gives way to cars coming on
  // the main road (not once in the box: they wait for it).
  if (mine < 0 && !trafficSignalPlan(node) && c.path.k < node.major) {
    for (const o of node.near)
      if (o !== c && o.path.k >= node.major && o.eta < 4.5 && trafficConflict(o.turn || turn, turn)) return false;
  }
  return true;
}
// Whether the car may go on into the box at the end of its lane P: room and
// no conflict there, no red just past it (with margin s of green to spare;
// not asked once the car is in the box), and no parked cars beyond to wait
// for oncoming traffic round.
function trafficMayGo(c, P, front, time, margin) {
  return (
    trafficMayEnter(c, time) &&
    (c.boxNode === c.turn.node || !trafficRedAhead(c, P, front, time, margin)) &&
    !(c.exit && trafficYield(c, c.exit, front - P.len - c.turn.len) < Infinity) &&
    !(c.after && trafficYield(c, c.after.exit, front - P.len - c.turn.len - c.exit.len - c.after.turn.len) < Infinity)
  );
}
// How far along a lane from its start the zebra there reaches (0 without
// one): the stripes over the arm it leaves the junction by.
function trafficZebraEnd(P) {
  if (P.zebraEnd === undefined) {
    const A = P.startNode.arms.length > 2 ? trafficPlanArm(P.startNode, P.startArm) : null;
    P.zebraEnd = A && A.cross ? clamp(A.cross[1] - P.box0, 0, P.len) : 0;
  }
  return P.zebraEnd;
}
function trafficNodePrep(node) {
  if (node.major === undefined) node.major = Math.max(0, ...node.arms.filter((A) => A.link.drive).map((A) => A.k));
  if (node.frame !== traffic.frame) {
    node.frame = traffic.frame;
    if (node.near) node.near.length = 0;
    else node.near = [];
  }
}
// How far ahead (from the front bumper) the walker stands in the car's way.
function trafficWalker(c, ahead) {
  const dx = player.x - c.x,
    dz = player.z - c.z;
  if (dx * dx + dz * dz > (ahead + 8) ** 2) return Infinity;
  const car=typeof streetRiding==='function' && streetRiding() && sprint.run.car;
  const q = traffic.r,
    reach = c.hw + (car?sprint.run.model.len/2+.42:.75);
  let P = c.path,
    s = c.s + c.len / 2,
    d = 0;
  for (let n = 0; n < 3 && P && d < ahead; n++) {
    for (; s <= P.len && d < ahead; s += 1.2, d += 1.2) {
      trafficAt(P, s, q);
      const ex = player.x - q[0],
        ez = player.z - q[1];
      if (Math.abs(ex) < reach + 0.3 && Math.abs(ez) < reach + 0.3) {
        const lat = c.lat * (P === c.path ? 1 : 0),
          px = q[0] + q[3] * lat,
          pz = q[1] - q[2] * lat;
        if(car){
          const vx=player.x-px,vz=player.z-pz,M=car.matrix, model=sprint.run.model;
          if(Math.abs(vx*M[0]+vz*M[2])<model.len/2+c.hw+.4 &&
             Math.abs(vz*M[0]-vx*M[2])<model.wid/2+c.hw+.32)return d;
        }else if (Math.hypot(player.x - px, player.z - pz) < reach) return d;
      }
    }
    s -= P.len;
    P = P === c.path ? (P.turn ? c.exit : c.turn) : P === c.turn ? c.exit : null;
  }
  return Infinity;
}
// People walking across at the zebras (people-places.js): each group's
// place and size, and the line it walks along from the kerb where it waited
// to the far side, with the zebra's width. Read only; anything not as
// expected counts as no one crossing.
function trafficCrossers() {
  const out = traffic.crossers || (traffic.crossers = []),
    pool = traffic.crosserPool || (traffic.crosserPool = []);
  out.length = 0;
  if (typeof crowd !== 'object' || !crowd || !Array.isArray(crowd.agents)) return out;
  for (const a of crowd.agents) {
    const C = a && a.on && a.state === 2 ? a.cx : null;
    if (!C || !C.go || !Number.isFinite(a.x + a.z + C.wx + C.wz + C.fx + C.fz)) continue;
    const ux = C.fx - C.wx,
      uz = C.fz - C.wz,
      len = Math.hypot(ux, uz);
    if (len < 1) continue;
    // The records are kept from tick to tick, not made anew.
    const p = pool[out.length] || (pool[out.length] = {});
    p.x = a.x;
    p.z = a.z;
    p.r = 0.3 + (a.spread || 0);
    p.wx = C.wx;
    p.wz = C.wz;
    p.ux = ux / len;
    p.uz = uz / len;
    p.len = len;
    p.half = Math.max(1.5, (C.z?.wide || 4) / 2);
    // Standing aside for a car on the stripes (people-places.js crowdCross).
    p.yield = !!C.yielding;
    out.push(p);
  }
  return out;
}
// How far ahead (from the front bumper) the car must stop for people on a
// zebra in its way: short of the stripes while anyone on them is in the
// car's way or will walk into it before the car is across. Already on the
// stripes, it drives clear: on over the way of anyone whose line it has
// reached (they wait for it to go by) and past anyone standing aside for it,
// waiting only for someone right in front of it.
function trafficCrossing(c, ahead, list) {
  const near = traffic.crossNear || (traffic.crossNear = []);
  near.length = 0;
  for (const p of list) if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < (ahead + c.len + 12) ** 2) near.push(p);
  if (!near.length) return Infinity;
  const q = traffic.r;
  let P = c.path,
    s = c.s + c.len / 2,
    d = 0;
  for (let n = 0; n < 3 && P && d < ahead; n++) {
    for (; s <= P.len && d < ahead; s += 0.8, d += 0.8) {
      trafficAt(P, s, q);
      for (const p of near) {
        // The sample along the person's line (from where they set out) and off it.
        const rx = q[0] - p.wx,
          rz = q[1] - p.wz,
          u = rx * p.ux + rz * p.uz,
          off = rx * p.uz - rz * p.ux;
        if (Math.abs(off) > p.half + c.hw + 0.6 || u < -1 || u > p.len + 1) continue;
        // How far the person is short of (negative) or past the car's line.
        const rel = (p.x - p.wx) * p.ux + (p.z - p.wz) * p.uz - u,
          clear = c.hw + 0.9 + p.r;
        // Is the person's line still ahead of the car's front?
        const ahead = d > 0 || off * (q[2] * p.uz - q[3] * p.ux) < 0;
        if (p.yield) {
          // Standing aside (for this car or another): only someone right in
          // its way stops it.
          if (ahead && Math.abs(rel) < c.hw + p.r) return d;
          continue;
        }
        if (d === 0) {
          if (ahead && Math.abs(rel) < clear) return d;
          continue;
        }
        if (Math.abs(rel) < clear) return d;
        if (rel < 0 && (-rel - clear) / 1.5 < (d + 2 * p.half + 2 * c.hw + c.len) / Math.max(c.v, 2) + 1) return d;
      }
    }
    s -= P.len;
    P = P === c.path ? (P.turn ? c.exit : c.turn) : P === c.turn ? c.exit : null;
  }
  return Infinity;
}
// Easing out round parked cars on narrow roads: the car's offset from its
// lane centre at s (negative: towards the centre line) and the zone ahead
// that takes it over the centre line, if any.
function trafficSwerve(c, P, s) {
  let lat = 0;
  if (P.turn || !P.parked.length) return lat;
  for (const [s0, s1, inner] of P.parked) {
    if (s < s0 - 10 || s > s1 + 10) continue;
    const target = Math.min(P.off, inner - 0.35 - c.hw),
      w = s < s0 ? clamp((s - (s0 - 10)) / 7, 0, 1) : s > s1 ? clamp((s1 + 10 - s) / 7, 0, 1) : 1,
      ease = w * w * (3 - 2 * w);
    lat = Math.min(lat, (target - P.off) * ease);
  }
  return lat;
}
// The stretches of a lane where a vehicle of half width hw eases out round
// parked cars, in lane terms, with how far its right side then comes over
// the centre line (negative: short of it). Parked cars less than 14 m apart
// make one stretch: a vehicle does not get back to its lane between them.
function trafficNarrow(P, hw) {
  const cache = P.narrow || (P.narrow = new Map());
  let out = cache.get(hw);
  if (out) return out;
  out = [];
  for (const [s0, s1, inner] of [...P.parked].sort((a, b) => a[0] - b[0])) {
    const over = 2 * hw + 0.35 - inner,
      last = out[out.length - 1];
    if (last && s0 - last[1] < 14) (last[1] = Math.max(last[1], s1)), (last[2] = Math.max(last[2], over));
    else out.push([s0, s1, over]);
  }
  cache.set(hw, out);
  return out;
}
// Whether to wait on this side of the junction for the light at the end of
// the lane beyond it (or beyond the next, past a short lane): that lane is
// too short to stop on after the turn, and its light is not green or will
// not stay green until the car is through. Too close to stop firmly, the
// car goes on.
function trafficRedAhead(c, P, front, time, margin = 0) {
  const toEnd = P.len - front;
  if (!c.exit || toEnd < (c.v * c.v) / 12) return false;
  const vt = Math.min(c.v0, c.turn.vmax || c.v0);
  let before = toEnd + c.turn.len;
  for (const [E, T2] of [[c.exit, c.after?.turn], [c.after?.exit, null]]) {
    if (!E || E.turn) break;
    const sig = trafficSignalPlan(E.endNode);
    if (sig && sig.group.has(E.endArm) && before - toEnd + E.stop < c.len + 2 + (vt * vt) / 5) {
      const [state, left] = trafficLight(sig, sig.group.get(E.endArm), time);
      if (state !== 0 || left < (before + E.stop + c.len) / Math.max(c.v, 3) + 1.5 + margin) return true;
    }
    if (!T2) break;
    before += E.len + T2.len;
  }
  return false;
}
// Whether s lies in or near a stretch of a two-lane road where a vehicle of
// half width hw comes close to the centre line: no vehicle appears there,
// so none can appear face to face with one already easing out.
function trafficInNarrow(P, s, hw) {
  if (P.k !== 2 || !P.parked.length) return false;
  for (const [s0, s1, over] of trafficNarrow(P, hw)) if (over > -0.5 && s > s0 - 12 && s < s1 + 12) return true;
  return false;
}
// Whether the car must wait before a narrow stretch of a two-lane road (its
// front stops 8 m short): an oncoming vehicle that would pass within 25 cm
// of it there is in the stretch or nearer to it. Both sides judge alike, so
// one goes and the other waits.
function trafficYield(c, P, front) {
  if (P.k !== 2 || !P.parked.length) return Infinity;
  const Q = trafficNet.paths.get(P.link.id * 8 + (P.dir > 0 ? 0 : 4));
  if (!Q) return Infinity;
  // Those coming the other way: on that lane, and those about to go onto it
  // from its junction box or the lanes into the box (their fronts short of
  // its start, so negative).
  // Each one and where its front is, in two lists kept from call to call.
  const coming = traffic.coming || (traffic.coming = []),
    fronts = traffic.fronts || (traffic.fronts = []),
    start = Q.startNode;
  coming.length = fronts.length = 0;
  for (const o of Q.cars) coming.push(o), fronts.push(o.s + o.len / 2);
  for (const o of start.box) if (o.path === o.boxTurn && o.boxTurn.to === Q) coming.push(o), fronts.push(o.s + o.len / 2 - o.path.len);
  if (start.frame === traffic.frame && start.near)
    for (const o of start.near)
      if (o.exit === Q && o.path.endNode === start && !o.path.turn) coming.push(o), fronts.push(o.s + o.len / 2 - o.path.len - o.turn.len);
  if (!coming.length) return Infinity;
  for (const [s0, s1, over] of trafficNarrow(P, c.hw)) {
    if (over < -0.75 || s1 + 10 < front - c.len || s0 - 8 > front + 40 || front > s0 - 7.5) continue;
    const mine = s0 - 7.5 - front;
    for (let n = 0; n < coming.length; n++) {
      const o = coming[n],
        of = fronts[n];
      // Where it eases out over against our stretch (in its own lane's
      // terms), else our stretch mirrored with it keeping its lane.
      let zone = null,
        reach = o.hw - Q.off;
      for (const [t0, t1, o2] of trafficNarrow(Q, o.hw))
        if (Q.len - t0 + 12 >= s0 && Q.len - t1 - 12 <= s1 && o2 > reach) (reach = o2), (zone = [t0, t1]);
      if (over + reach < -0.25) continue;
      const [t0, t1] = zone || [Q.len - s1, Q.len - s0];
      if (of >= t0 - 7.5 && of - o.len <= t1 + 10) return s0 - 8 - front;
      const near = t0 - 7.5 - of;
      if (near < 30 && (near < mine || (near === mine && o.id < c.id))) return s0 - 8 - front;
    }
  }
  return Infinity;
}
// Lowers the acceleration of the car in hand (traffic.limit, set by
// trafficStep) to what the driver model asks for to stop short of something
// g ahead moving at u.
function trafficLimit(g, u) {
  const lim = traffic.limit,
    a = trafficIdm(lim.c, g, u, lim.v0);
  if (a < lim.acc) lim.acc = a;
}
function trafficStep(dt, time) {
  traffic.frame++;
  trafficSort();
  const cars = traffic.cars,
    crossers = trafficCrossers();
  // Cars near the end of their lane, for the junctions to see.
  for (const c of cars) {
    const P = c.path;
    if (P.turn) continue;
    const left = P.len - c.s - c.len / 2;
    if (left < 45) {
      trafficNodePrep(P.endNode);
      c.eta = left / Math.max(c.v, 0.5);
      P.endNode.near.push(c);
    }
  }
  for (const c of cars) {
    const P = c.path,
      front = c.s + c.len / 2;
    // The firmest of the accelerations each limit asks for (trafficLimit).
    const lim = traffic.limit;
    lim.c = c;
    lim.v0 = c.v0;
    lim.acc = Infinity;
    // The car ahead: on this path, else on the way on.
    const i = P.cars.indexOf(c),
      inLane = i >= 0 && i + 1 < P.cars.length ? P.cars[i + 1] : null;
    let lead = inLane,
      gap = lead ? lead.s - lead.len / 2 - front : Infinity;
    if (!lead) {
      const next = P.turn ? c.exit : c.turn;
      let ahead = P.len - front;
      if (next) {
        const r = trafficRear(next);
        if (r) (lead = r), (gap = ahead + r.s - r.len / 2);
        else if (!P.turn && c.exit) {
          const r2 = trafficRear(c.exit);
          if (r2) (lead = r2), (gap = ahead + next.len + r2.s - r2.len / 2);
        }
        // Past a short lane between two junctions: whoever has just gone on
        // from its end into the next box.
        const E = c.exit;
        if (!lead && E && E.len < 25) {
          const before = ahead + (P.turn ? 0 : next.len) + E.len;
          for (const o of E.endNode.box)
            if (o.boxTurn.from === E && o.path === o.boxTurn) {
              const g = before + o.s - o.len / 2;
              if (g < gap) (lead = o), (gap = g);
            }
        }
      }
      // A car just gone into the box from this lane on another turn.
      if (!P.turn && P.endNode.box.length)
        for (const o of P.endNode.box)
          if (o.path === o.boxTurn && o.boxTurn.from === P && o.path !== next && o.s < 10) {
            const g = ahead + o.s - o.len / 2;
            if (g < gap) (lead = o), (gap = g);
          }
    }
    if (P.turn) lim.v0 = Math.min(lim.v0, P.vmax);
    else if (c.turn) {
      const d = Math.max(0, P.len - front);
      lim.v0 = Math.min(lim.v0, Math.sqrt(c.turn.vmax ** 2 + 2 * 1.4 * d));
    }
    if (lead) trafficLimit(gap, lead.v);
    else lim.acc = trafficIdm(c, 1e4, 0, lim.v0);
    // The IDM gives a desired deceleration. Keep a separate geometric
    // limit for a newly visible signal closer than one integration step.
    let stopDistance = Infinity;
    // Stop lines, markings and the junction box.
    if (!P.turn) {
      const node = P.endNode,
        sig = trafficSignalPlan(node),
        prep = trafficNodePrep(node),
        toLine = P.stop - front,
        toEnd = P.len - front;
      let hold = false;
      if (sig) {
        // Past the line it goes on; at yellow it stops if it can; at red
        // it stops, even having meant to go, unless it is over the line.
        const [state] = trafficLight(sig, sig.group.get(P.endArm), time);
        if (toLine < 0) c.committed = true;
        else if (state === 2) c.committed = false;
        // At yellow, go on only if it cannot stop firmly and will be over the
        // line before red.
        else if (state === 1 && !c.committed && c.v > 3 && toLine < (c.v * c.v) / 7 + 1 && toLine / c.v < trafficLight(sig, sig.group.get(P.endArm), time)[1]) c.committed = true;
        if (!c.committed && state !== 0) {
          stopDistance = Math.max(0,toLine-.02);
          trafficLimit(Math.max(toLine, 0.05), 0);
          hold = true;
        }
      } else if (node.arms.length > 2 && (P.k < node.major || (node.major <= 1 && P.k <= 1))) {
        // Minor roads come to a stop at the marking first.
        if (c.stopped < 0.8 && toLine > -0.5) {
          trafficLimit(Math.max(toLine + 0.3, 0.05), 0);
          hold = true;
          if (toLine < 1.2 && c.v < 0.3) c.stopped += dt;
        }
      }
      // Into the box only with the way on clear, also past parked cars just
      // beyond it that take the way on over the centre line. Where a zebra
      // lies between the stop line and the box, it waits short of the line,
      // off the stripes; once it means to go it counts as in the box (ahead
      // of any that come after, with its room on the way out kept), so it
      // never stands long on the stripes, waiting at the box's edge.
      if (P.zebra === undefined) P.zebra = !!(sig && node.arms.length > 2 && trafficPlanArm(node, P.endArm)?.cross);
      // It means to go only with green enough ahead to be through with time
      // to spare; once in, a red coming up ahead no longer holds it.
      const atLine = P.zebra && toLine > Math.max(0.3, (c.v * c.v) / 10),
        to = atLine ? toLine : toEnd;
      if (!c.turn) trafficLimit(Math.max(toEnd, 0.05), 0);
      else if (P.zebra && c.boxNode === c.turn.node) {
        // In already: held by the light short of the line, it gives its
        // place up; else it waits only for those in before it (short of the
        // line, giving its place up, while it still can stop there).
        if (hold && toLine > 0) trafficLeave(c);
        else if (!trafficMayGo(c, P, front, time, 0)) {
          if (atLine) trafficLeave(c);
          trafficLimit(Math.max(to, 0.05), 0);
        }
      } else if (!hold && (to < Math.max(6, (c.v * c.v) / 3 + 3) || (P.zebra && !atLine))) {
        if (!trafficMayGo(c, P, front, time, atLine ? 1 : 0)) trafficLimit(Math.max(to, 0.05), 0);
        // Going: in the box from here, behind the car ahead in its lane if
        // that is in (not while its rear is still in the box behind).
        else if (P.zebra && !c.boxNode && (!inLane || inLane.boxNode === node)) trafficEnter(c);
      }
      // Parked cars: wait for the other way to clear before easing out.
      const y = trafficYield(c, P, front);
      if (y < Infinity) trafficLimit(Math.max(y, 0.05), 0);
    }
    // The walker.
    const ahead = 6 + (c.v * c.v) / 3;
    const w = trafficWalker(c, ahead + 4);
    if (w < Infinity) trafficLimit(Math.max(w - 1.4, 0.05), 0);
    // People crossing at a zebra.
    const was = lim.acc,
      zc = crossers.length ? trafficCrossing(c, ahead + 4, crossers) : Infinity;
    if (zc < Infinity) trafficLimit(Math.max(zc + 1.2, 0.05), 0);
    c.zebra = lim.acc < was;
    c.a = clamp(lim.acc, -8, 3);
    let v = Math.max(0, c.v + c.a * dt);
    let ds = (c.v + v) * 0.5 * dt;
    if (ds >= stopDistance) {
      ds = stopDistance;
      v = 0;
    }
    // Never closer than half a metre to the car ahead.
    if (lead && gap - ds < 0.5) ds = Math.max(0, gap - 0.5);
    c.v = ds > 0 || v < c.v ? v : 0;
    if (ds <= 0 && c.v < 0.05) c.v = 0;
    c.s += ds;
    c.roll = (c.roll + ds / c.R) % (2 * PI);
    // Brake lamps: on while slowing firmly or standing, held a moment so
    // they do not flicker.
    c.braking = c.a < -0.45 || c.v < 0.4 ? 0.4 : Math.max(0, c.braking - dt);
    c.brake = c.braking > 0 ? 1 : 0;
    c.wait = c.v < 0.3 ? c.wait + dt : 0;
    if (!c.path.turn && c.turn && c.s + c.len / 2 > c.path.len - 0.3) trafficEnter(c);
    while (c.s > c.path.len && (c.path.turn ? c.exit : c.turn)) trafficAdvance(c);
    if (c.boxNode && !c.path.turn && c.path !== c.boxTurn.from && c.s - c.len / 2 > 0.3) trafficLeave(c);
    if (c.s > c.path.len) c.s = c.path.len;
    c.lat = trafficSwerve(c, c.path, c.s);
    trafficPlace(c);
    c.steer += (c.aim - c.steer) * Math.min(1, dt * 5);
  }
}
// Where each car is and which way it points: its middle on the path, eased
// round parked cars, and the line from a point behind to one ahead.
// The lane point s along the car's path, or past its end on the way on.
function trafficAhead(c, s) {
  const P = c.path;
  if (s <= P.len) return trafficAt(P, s, traffic.r);
  const next = P.turn ? c.exit : c.turn;
  return next ? trafficAt(next, s - P.len, traffic.r) : trafficAt(P, s, traffic.r);
}
function trafficPlace(c) {
  const q = traffic.q,
    P = c.path,
    off = c.len * 0.32;
  trafficAt(P, c.s, q);
  let x = q[0],
    z = q[1];
  const f = trafficAhead(c, c.s + off),
    fx = f[0],
    fz = f[1],
    sb = c.s - off,
    b = sb >= 0 || !c.prev ? trafficAt(P, sb, traffic.r) : trafficAt(c.prev, c.prev.len + sb, traffic.r);
  let hx = fx - b[0],
    hz = fz - b[1];
  const hl = Math.hypot(hx, hz);
  if (hl > 1e-3) (hx /= hl), (hz /= hl);
  else (hx = q[2]), (hz = q[3]);
  if (c.lat) {
    x += hz * c.lat;
    z -= hx * c.lat;
  }
  c.x = x;
  c.z = z;
  c.hx = hx;
  c.hz = hz;
  // The front wheels follow the lane's direction at the front axle: about
  // twice the turn between the body and that point (+ to the right).
  const a = trafficAhead(c, c.s + c.len * 0.3),
    cross = hx * a[3] - hz * a[2];
  c.aim = clamp(2 * Math.asin(clamp(cross, -1, 1)), -0.6, 0.6);
}
// Region: the lanes in reach of the walker, refreshed every 20 m walked.
// While walking the refresh runs a lane at a time between frames, a few
// milliseconds a tick (trafficRegionStep), as the city streams in (cityStep
// in src/city.js), so no frame pays for it whole; the lanes of the last
// refresh carry the traffic meanwhile. After a travel or a load it runs at
// once (trafficRegion).
function* trafficRegionWork(x, z, fresh) {
  const active = [],
    q = traffic.q;
  for (const link of trafficLinksNear(x, z, TRAFFIC_R)) {
    const r = link.k >= 2 ? TRAFFIC_R : TRAFFIC_LANE;
    let near = Infinity;
    const P = link.pts;
    for (let i = 2; i < P.length; i += 2) {
      const a = P[i - 2],
        b = P[i - 1],
        dx = P[i] - a,
        dz = P[i + 1] - b,
        t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      near = Math.min(near, Math.hypot(a + dx * t - x, b + dz * t - z));
    }
    if (near > r) continue;
    for (const dir of [1, -1])
      for (let j = 0; j < trafficLaneOffsets[link.k].length; j++) {
        // A lane met for the first time takes a while to lay out (its
        // parked cars, its stop line): a step of its own.
        let path = trafficNet.paths.get(link.id * 8 + (dir > 0 ? 4 : 0) + j);
        if (!path) {
          path = trafficPath(link, dir, j);
          yield;
        }
        if (path.len < 1) continue;
        // The stretch of lane within reach, sampled every 8 m.
        let s0 = Infinity,
          s1 = -Infinity;
        for (let s = 0; s <= path.len; s += 8) {
          trafficAt(path, s, q);
          if (Math.hypot(q[0] - x, q[1] - z) < r) (s0 = Math.min(s0, s)), (s1 = Math.max(s1, s));
        }
        if (s0 > s1) continue;
        path.reach = [Math.max(0, s0 - 4), Math.min(path.len, s1 + 4)];
        path.radius = r;
        active.push(path);
        // On a walk, the ways on from its end too, a step each, before the
        // cars that will take them get there (trafficChoose).
        if (!fresh)
          for (const A of path.endNode.arms) {
            if (A === path.endArm || !A.link.drive) continue;
            for (let k = 0; k < trafficLaneOffsets[A.link.k].length; k++)
              if (!trafficNet.paths.has(A.link.id * 8 + (A.dir > 0 ? 4 : 0) + k)) {
                trafficPath(A.link, A.dir, k);
                yield;
              }
          }
        if (fresh || !path.filled) trafficFill(path, fresh);
        yield;
      }
  }
  const kept = new Set(active);
  for (const P of traffic.active) if (!kept.has(P)) P.filled = false;
  traffic.active = active;
}
function trafficRegion(x, z, fresh) {
  traffic.centre = [x, z];
  traffic.job = null;
  for (const _ of trafficRegionWork(x, z, fresh));
}
// Runs the walk's refresh for about budget ms; true while some is left.
function trafficRegionStep(budget) {
  const job = traffic.job;
  if (!job) return false;
  const end = performance.now() + budget;
  do {
    if (job.next().done) {
      traffic.job = null;
      return false;
    }
  } while (performance.now() < end);
  return true;
}
// Seeds a lane with vehicles in its reach, the same on every visit: queued
// at a red light, spaced out elsewhere. A walk only fills lanes out of sight.
function trafficFill(path, fresh) {
  path.filled = true;
  const rnd = random(path.id * 7919 + 13),
    [r0, r1] = path.reach,
    density = trafficDensity[path.k],
    sig = trafficSignalPlan(path.endNode),
    t = lifeTime.value,
    red = sig && trafficLight(sig, sig.group.get(path.endArm), t)[0] === 2;
  if (path.k <= 1) {
    const Q = trafficNet.paths.get(path.link.id * 8 + (path.dir > 0 ? 0 : 4));
    if (rnd() > 0.35 || (Q && traffic.cars.some((o) => o.path === Q))) return;
  }
  let s = path.len - (red ? Math.max(0, path.len - path.stop) + 1 : 6 + rnd() * 30);
  const placed = [];
  // Off the zebra at the lane's start: a queue at the red ends short of it,
  // and no more cars than leave it clear once all have closed up behind the
  // stop line (one driving over it goes on). Clear too of the room kept for
  // cars already in the junction box behind, bound for the lane
  // (trafficMayEnter): none nearer its start than that room and the zebra.
  const zebra = trafficZebraEnd(path);
  let keep = zebra && zebra + 0.5,
    bound = 0;
  for (const o of path.startNode.box) if (o.boxTurn.to === path && o.path !== path) bound += o.len + 2.5;
  if (bound) keep = bound + 3 + zebra;
  let spare = keep ? path.stop - keep : Infinity;
  if (keep) for (const o of traffic.cars) if (o.path === path) spare -= o.len + 2.5;
  while (s > r0) {
    if (s < r1) {
      const car = trafficCar(path, 0, Math.floor(rnd() * 1e9)),
        mid = s - car.len / 2;
      car.s = mid;
      car.v = red && path.len - s < 70 ? 0 : car.v0 * (0.8 + 0.2 * rnd());
      // Do not seed a vehicle with more speed than it can shed before
      // a changing signal. The normal lane-following model takes over.
      if (sig && s<path.stop && trafficLight(sig,sig.group.get(path.endArm),t)[0]!==0)
        car.v=Math.min(car.v,Math.sqrt(6*Math.max(0,path.stop-s-1)));
      car.lat = trafficSwerve(car, path, mid);
      trafficPlace(car);
      const q = traffic.q;
      trafficAt(path, mid, q);
      const dx = q[0] - player.x,
        dz = q[1] - player.z,
        clash = traffic.cars.some((o) => o.path === path && Math.abs(o.s - mid) < (o.len + car.len) / 2 + 3) || placed.some((o) => Math.abs(o.s - mid) < (o.len + car.len) / 2 + 3);
      const seen = !fresh && (dx * dx + dz * dz < 140 * 140 && trafficInView(q[0], q[1], 4));
      if (!clash && !seen && (keep && (bound || !car.v) ? mid - car.len / 2 > keep : mid > 0) && !trafficInNarrow(path, mid, car.hw) && (spare -= car.len + 2.5) >= 0) {
        placed.push(car);
        traffic.cars.push(car);
        if (path.k <= 1) return;
      }
      s = mid - car.len / 2 - (car.v ? 6 + rnd() * 2 / density : 2.2 + rnd() * 0.8);
    } else s -= 5;
  }
}
function trafficInView(x, z, r, frustum = traffic.frustum) {
  traffic.sphere.center.set(x, 1.2, z);
  traffic.sphere.radius = r;
  return frustum.intersectsSphere(traffic.sphere);
}
function trafficFrustum() {
  camera.updateMatrixWorld();
  traffic.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  traffic.frustum.setFromProjectionMatrix(traffic.view);
}
// Keeps each lane near its share of vehicles: new ones join out of sight at
// the far end of the lane's reach, cars that drive out of reach leave.
function trafficSpawn(dt) {
  const { x, z } = player,
    cars = traffic.cars;
  // In place: no new list each tick.
  let kept = 0;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i],
      d = Math.hypot(c.x - x, c.z - z),
      r = c.path.k >= 2 || (c.path.turn && c.exit && c.exit.k >= 2) ? TRAFFIC_R : TRAFFIC_LANE,
      gone = d > r + 25 || (!c.turn && !c.path.turn && c.s >= c.path.len - c.len / 2 - 0.5 && c.wait > 2) || c.wait > 150;
    if (!gone || (d < 150 && c.seen)) cars[kept++] = c;
    else trafficLeave(c);
  }
  cars.length = kept;
  traffic.spawnClock += dt;
  if (traffic.spawnClock < 0.35) return;
  traffic.spawnClock = 0;
  const lanes = traffic.active;
  if (!lanes.length) return;
  for (let tries = 0; tries < 6; tries++) {
    const P = lanes[Math.floor(traffic.rnd() * lanes.length)],
      [r0, r1] = P.reach;
    let n = 0;
    for (const c of P.cars) if (c.s >= r0 && c.s <= r1) n++;
    if (P.k <= 1) {
      if (n || traffic.rnd() > 0.05) continue;
      const Q = trafficNet.paths.get(P.link.id * 8 + (P.dir > 0 ? 0 : 4));
      if (Q && Q.cars.length) continue;
    } else if (n >= (r1 - r0) * trafficDensity[P.k]) continue;
    // Join where the lane enters reach, out of sight, off the zebra at its
    // start even if long, wholly short of the stop line at its end, and not
    // while anyone in the junction box behind is bound for it (its room
    // kept).
    const s = Math.max(r0 > 0.5 ? r0 + 3 : 9, trafficZebraEnd(P) + 6.5),
      q = traffic.q,
      junction = P.endNode.arms.length > 2;
    if (s > P.len - 4 || (junction && P.stop - s < 4.5) || P.startNode.box.some((o) => o.boxTurn.to === P) || trafficInNarrow(P, s, 1)) continue;
    trafficAt(P, s, q);
    const d = Math.hypot(q[0] - x, q[1] - z);
    if ((d < 130 && trafficInView(q[0], q[1], 5)) || d < 30) continue;
    const rear = trafficRear(P);
    if (rear && rear.s - rear.len / 2 < s + 9) continue;
    const car = trafficCar(P, s, Math.floor(traffic.rnd() * 1e9));
    if (junction && P.stop - s - car.len / 2 < 2.5) continue;
    car.s = s;
    // Joining short of a junction (its light may not be green, nor its box
    // clear), or close behind the last car, it comes in slow enough to stop.
    if (P.endNode.arms.length > 2) car.v = Math.min(car.v, Math.sqrt(6 * Math.max(0, P.stop - s - car.len / 2 - 1)));
    if (rear) car.v = Math.min(car.v, rear.v + Math.sqrt(8 * Math.max(0, rear.s - rear.len / 2 - s - car.len / 2 - 2)));
    car.lat = trafficSwerve(car, P, s);
    trafficPlace(car);
    traffic.cars.push(car);
    break;
  }
}
// After a travel or a load: no cars, then the lanes around seeded afresh.
function trafficReset(x, z) {
  for (const c of traffic.cars) trafficLeave(c);
  traffic.cars = [];
  // Lanes a walk's refresh in hand had filled count as empty again too.
  if (traffic.job) for (const P of trafficNet.paths.values()) P.filled = false;
  else for (const P of traffic.active) P.filled = false;
  traffic.active = [];
  trafficSort();
  trafficRegion(x, z, true);
  trafficSort();
}
// Writes the instances: each model's near and far versions, cars in view
// only, and the contact shadows of those within 90 m. True when a car in
// view moved or a lamp in view changed.
function trafficDraw(mirror) {
  // Reuse the instance buffers for the mirror pass. Keep visibility,
  // indicators and spawn decisions owned by the primary camera.
  let frustum = traffic.frustum;
  if (mirror) {
    frustum = traffic.mirrorFrustum ??= new T.Frustum();
    frustum.setFromProjectionMatrix(traffic.view.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse));
  }
  const models = traffic.models,
    count = models.map(() => [0, 0]),
    night = mode === 2 ? 1 : mode === 1 ? 0.45 : 0,
    lamps = mode > 0 ? 1 : 0,
    t = lifeTime.value,
    shade = traffic.shadow,
    wet = typeof vehicleRain === 'object' && vehicleRain.value > 0;
  traffic.night.value = night;
  if (typeof vehicleStreetReady === 'function') vehicleStreetReady();
  let busy = false,
    shaded = 0;
  // Reserve the first draw slot for the player's car. It uses the same
  // cabin, wheels and lighting but never enters the AI lane simulation.
  if(!mirror)traffic.pilotDirty=false;
  for(let i=traffic.pilot?-1:0;i<traffic.cars.length;i++){
    const c=i<0?traffic.pilot:traffic.cars[i];
    if (c.taken) continue;
    const dx = c.x - camera.position.x,
      dz = c.z - camera.position.z,
      d2 = dx * dx + dz * dz;
    const visible = (i<0 && !mirror) || (d2 < TRAFFIC_FAR * TRAFFIC_FAR && trafficInView(c.x, c.z, c.len / 2 + 1.5, frustum));
    if (!mirror) c.seen = visible;
    if (!visible) continue;
    // Indicators blink about 85 times a minute from 35 m before the turn
    // until it is taken.
    const P = c.path,
      signal = c.signal && (P.turn || P.len - c.s - c.len / 2 < 35) ? c.signal : 0,
      on = signal && (t + c.phase) % 0.7 < 0.38 ? 1 : 0;
    if (c.v > 0.02 || c.brake !== c.shown || on !== c.blink) busy = true;
    if (!mirror) { c.shown = c.brake; c.blink = on; }
    const e = models[c.m],
      near = d2 < TRAFFIC_NEAR * TRAFFIC_NEAR,
      mesh = near ? e.near : e.far,
      k = count[c.m][near ? 0 : 1]++;
    if (k >= mesh.instanceMatrix.count) continue;
    const M = mesh.instanceMatrix.array,
      o = k * 16;
    M[o] = c.hx;
    M[o + 1] = 0;
    M[o + 2] = c.hz;
    M[o + 3] = 0;
    M[o + 4] = 0;
    M[o + 5] = 1;
    M[o + 6] = 0;
    M[o + 7] = 0;
    M[o + 8] = -c.hz;
    M[o + 9] = 0;
    M[o + 10] = c.hx;
    M[o + 11] = 0;
    M[o + 12] = c.x;
    M[o + 13] = -0.012;
    M[o + 14] = c.z;
    M[o + 15] = 1;
    const at = mesh.geometry.attributes,
      L = at.vehicleLamps.array,
      D = at.vehicleDrive.array;
    at.vehicleTint.array.set(c.tint, k * 3);
    at.vehicleFinish.array.set(c.finish, k * 2);
    // A second occupant shares the lighting attribute's unused upper bit.
    L[k * 4] = lamps + (c.passenger?2:0);
    L[k * 4 + 1] = lamps;
    L[k * 4 + 2] = c.brake;
    L[k * 4 + 3] = c.roll;
    D[k * 4] = c.steer;
    D[k * 4 + 1] = on && signal < 0 ? 1 : 0;
    D[k * 4 + 2] = on && signal > 0 ? 1 : 0;
    // In the rain the wipers run, each car at its own phase (> 1 = on);
    // within 20 m their sweep is worth drawing for.
    D[k * 4 + 3] = wet && !e.bike ? 1 + (Math.abs(c.phase) * 7.31) % 1.9 : 0;
    if (wet && d2 < 400 && !e.bike) busy = true;
    if (shade && d2 < 8100 && shaded < shade.instanceMatrix.count) vehicleShadowSet(shade, shaded++, M, o, c.len, c.wid, e.high, 1);
  }
  models.forEach((e, i) => {
    for (const [mesh, n] of [[e.near, count[i][0]], [e.far, count[i][1]]]) {
      const shown = Math.min(n, mesh.instanceMatrix.count);
      if (!shown && !mesh.count) continue;
      mesh.count = shown;
      mesh.visible = shown > 0;
      mesh.instanceMatrix.needsUpdate = true;
      const at = mesh.geometry.attributes;
      at.vehicleTint.needsUpdate = at.vehicleFinish.needsUpdate = at.vehicleLamps.needsUpdate = at.vehicleDrive.needsUpdate = true;
    }
  });
  if (shade) vehicleShadowDone(shade, shaded);
  if (typeof trafficLightsDraw === 'function' && trafficLightsDraw(count)) busy = true;
  return busy;
}
function trafficMove(dt, time) {
  if (!trafficStart()) return false;
  const { x, z } = player;
  trafficFrustum();
  if (!traffic.last || Math.hypot(x - traffic.last[0], z - traffic.last[1]) > 60) trafficReset(x, z);
  else if (!traffic.job && Math.hypot(x - traffic.centre[0], z - traffic.centre[1]) > 20) {
    traffic.centre[0] = x;
    traffic.centre[1] = z;
    traffic.job = trafficRegionWork(x, z, false);
  }
  if (traffic.job) trafficRegionStep(TRAFFIC_STEP_MS);
  if (traffic.last) (traffic.last[0] = x), (traffic.last[1] = z);
  else traffic.last = [x, z];
  trafficStep(dt, time);
  trafficSpawn(dt);
  return trafficDraw();
}
traffic.touched = new Set();
lifeMovers.push({ move: trafficMove });
