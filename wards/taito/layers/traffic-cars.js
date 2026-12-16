// Moving traffic, part 2: vehicles on the lane network of traffic-roads.js.
// Cars, taxis, vans, trucks and two-wheelers keep left, follow the car ahead
// (the intelligent driver model: smooth starts, gaps that grow with speed,
// firm but not sudden braking), slow for the turn ahead and take it on a
// curve, stop at red lights and at the stop markings of minor roads, give
// way across a junction box to whoever is in it, ease out round parked cars
// and wait for anyone standing in their path. Main roads within TRAFFIC_R m
// of the walker carry steady traffic, lanes within TRAFFIC_LANE m now and
// then a car or scooter; vehicles appear and leave out of sight at the edge.
// The models and paint sheet are the parked fleet's (vehicles-models.js),
// drawn instanced with a near and a far version, lamps lit by the shader.
const TRAFFIC_R = 200,
  TRAFFIC_LANE = 85,
  TRAFFIC_NEAR = 60,
  TRAFFIC_FAR = 205;
// Desired speed by road rank (m/s) and vehicles per metre of lane.
const trafficSpeed = [0, 4.7, 9.4, 12.2, 13.6],
  trafficDensity = [0, 1 / 320, 1 / 46, 1 / 33, 1 / 34];
const trafficMix = {
  main: [['taxi', 21], ['sedan', 15], ['minivan', 12], ['hatch', 8], ['keiBox', 7], ['van', 10], ['keiVan', 4], ['boxTruck', 10], ['keiTruck', 2], ['bus', 4], ['scooter', 4], ['motorbike', 3]],
  two: [['taxi', 13], ['sedan', 11], ['minivan', 10], ['hatch', 10], ['keiBox', 15], ['van', 10], ['keiVan', 9], ['boxTruck', 5], ['keiTruck', 5], ['scooter', 8], ['motorbike', 4]],
  lane: [['keiBox', 30], ['keiVan', 18], ['scooter', 24], ['hatch', 8], ['keiTruck', 12], ['motorbike', 5]],
};
const traffic = {
  ready: false,
  cars: [],
  active: [],
  centre: null,
  last: null,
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
};
// Everything the cars need: the network, the models and the meshes.
function trafficStart() {
  if (traffic.ready) return true;
  if (typeof vehicleReady !== 'function' || !vehicleReady() || !trafficBuild()) return false;
  traffic.ready = true;
  const map = vehicleFleet.near.map,
    surface = vehicleFleet.near.roughnessMap,
    material = trafficMaterial(map, surface);
  const list = [...new Set(Object.values(trafficMix).flatMap((m) => m.map(([n]) => n)))],
    moving = typeof vehicleMoving === 'function' ? vehicleMoving() : [];
  for (const name of list) {
    // The bus, and two-wheelers upright with a rider, only move.
    const model = moving.find((m) => m.name === name) || vehicleFleet.models.find((m) => m.name === name);
    if (!model) continue;
    const bike = !!model.spec.bike,
      hubs = model.high.userData.wheels,
      first = hubs ? hubs.findIndex((v, i) => i % 3 === 2 && v > 0) : -1,
      entry = {
        name, len: model.len, wid: model.wid, bike,
        big: name === 'bus' || name === 'boxTruck',
        near: trafficMesh(model.high, material, 40),
        far: trafficMesh(model.low, material, 120),
        lamps: model.lamps || trafficLampSpots(model),
        // Wheel radius, for how fast the wheels turn.
        R: first > 0 ? hubs[first - 1] : 0.3,
      };
    traffic.index.set(name, traffic.models.length);
    traffic.models.push(entry);
  }
  if (typeof trafficLightsSetup === 'function') trafficLightsSetup();
  return true;
}
function trafficMesh(src, material, cap) {
  const g = new T.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) g.setAttribute(name, src.attributes[name]);
  g.setIndex(src.index);
  if (!src.userData.wheelHubs) src.userData.wheelHubs = new T.BufferAttribute(src.userData.wheels || new Float32Array(src.attributes.position.count * 3), 3);
  g.setAttribute('vehicleWheel', src.userData.wheelHubs);
  for (const [name, n] of [['vehicleTint', 3], ['vehicleFinish', 2], ['vehicleLamps', 4]])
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
// head lamps and tail lamps after dusk, brake lamps whenever braking. The
// wheels turn about their hubs by the angle each vehicle has rolled.
function trafficMaterial(map, surface) {
  const m = vehicleMaterial(map, surface, false),
    base = m.onBeforeCompile;
  m.userData.lod.value.set(-1, 1e12);
  m.onBeforeCompile = (shader, r) => {
    base(shader, r);
    shader.uniforms.trafficNight = traffic.night;
    shader.vertexShader =
      'attribute vec4 vehicleLamps;\nattribute vec3 vehicleWheel;\nvarying vec3 vTrafficLamps;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
  float wheelA = -vehicleLamps.w * vehicleWheel.z;
  mat2 wheelTurn = mat2(cos(wheelA), sin(wheelA), -sin(wheelA), cos(wheelA));
  objectNormal.xy = wheelTurn * objectNormal.xy;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  transformed.xy = vehicleWheel.xy + wheelTurn * (transformed.xy - vehicleWheel.xy);
  vTrafficLamps = vehicleLamps.xyz;`,
        );
    shader.fragmentShader =
      'varying vec3 vTrafficLamps;\nuniform float trafficNight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `#ifdef USE_MAP
  vec2 lampUV = vMapUv;
  float lampRow = step(.0625, lampUV.y) * step(lampUV.y, .125),
    lampTop = step(lampUV.y, .0625),
    inHead = step(.625, lampUV.x) * step(lampUV.x, .75) * lampRow + step(.875, lampUV.x) * step(lampUV.x, .9375) * lampTop,
    inTail = step(.75, lampUV.x) * step(lampUV.x, .875) * lampRow + step(.9375, lampUV.x) * lampTop;
  outgoingLight += vec3(1., .92, .78) * inHead * vTrafficLamps.x * (1.2 + 7. * trafficNight)
    + vec3(1., .05, .025) * inTail * (vTrafficLamps.y * (.6 + 1.8 * trafficNight) + vTrafficLamps.z * (2.6 + 3.4 * trafficNight));
  #endif
  #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'trafficVehicle' + (typeof localLighting === 'object' ? 1 : 0);
  return m;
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
    wait: 0, stopped: 0, committed: false, boxNode: null, boxTurn: null, brake: 0, lat: 0, seen: false,
    x: 0, z: 0, hx: 1, hz: 0, rnd: random(seed * 31 + 7), roll: rnd() * 6.28, R: model.R,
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
    if (!far.arms.some((B) => B.link !== A.link && B.link.drive)) w *= 0.03;
    const out = trafficLaneOffsets[k].length,
      j = type === 1 ? out - 1 : type === 2 ? 0 : Math.min(P.j, out - 1);
    options.push([w, A, j]);
    total += w;
  }
  if (!options.length) return;
  let pick = car.rnd() * total;
  for (const [w, A, j] of options)
    if ((pick -= w) <= 0 || options.length === 1) {
      car.exit = trafficPath(A.link, A.dir, j);
      car.turn = trafficTurn(P, car.exit);
      return;
    }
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
// A car is in a junction box from when its front enters until its rear leaves.
function trafficEnter(car) {
  if (car.boxNode || !car.turn) return;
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
function trafficMayEnter(c, time) {
  const turn = c.turn;
  if (!turn) return false;
  const node = turn.node,
    ex = c.exit;
  // A lane carries one vehicle at a time.
  if (ex.k <= 1) {
    for (const j of [0])
      for (const d of [1, -1]) {
        const Q = trafficNet.paths.get(ex.link.id * 8 + (d > 0 ? 4 : 0) + j);
        if (Q && Q.cars.length) return false;
      }
    for (const o of node.box) if (o !== c && o.boxTurn.to.link === ex.link) return false;
  }
  // Room on the exit lane past the box.
  const rear = trafficRear(ex);
  let need = c.len + 3;
  for (const o of node.box) if (o !== c && o.boxTurn.to === ex && o.path !== ex) need += o.len + 2.5;
  if (rear && rear.s - rear.len / 2 < need) return false;
  if (turn.cars.length && turn.cars[0].s - turn.cars[0].len / 2 < c.len + 2) return false;
  for (const o of node.box) if (o !== c && trafficConflict(o.boxTurn, turn)) return false;
  // At a junction without signals a minor road gives way to cars coming on
  // the main road.
  if (!trafficSignalPlan(node) && c.path.k < node.major) {
    for (const o of node.near)
      if (o !== c && o.path.k >= node.major && o.eta < 4.5 && trafficConflict(o.turn || turn, turn)) return false;
  }
  return true;
}
function trafficNodePrep(node) {
  if (node.major === undefined) node.major = Math.max(0, ...node.arms.filter((A) => A.link.drive).map((A) => A.k));
  if (node.frame !== traffic.frame) {
    node.frame = traffic.frame;
    node.near = [];
  }
}
// How far ahead (from the front bumper) the walker stands in the car's way.
function trafficWalker(c, ahead) {
  const dx = player.x - c.x,
    dz = player.z - c.z;
  if (dx * dx + dz * dz > (ahead + 8) ** 2) return Infinity;
  const q = traffic.r,
    reach = c.hw + 0.75;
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
        if (Math.hypot(player.x - px, player.z - pz) < reach) return d;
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
// Whether the car must wait before easing out over the centre line because
// a car comes the other way.
function trafficYield(c, P, front) {
  if (P.k !== 2) return Infinity;
  for (const [s0, s1, inner] of P.parked) {
    if (s1 < front - c.len || s0 > front + 30) continue;
    if (inner - 0.35 - c.hw * 2 > 0.05) continue;
    if (front > s0 - 6) return Infinity;
    const Q = trafficNet.paths.get(P.link.id * 8 + (P.dir > 0 ? 0 : 4));
    if (!Q) return Infinity;
    for (const o of Q.cars) {
      const so = Q.len - o.s;
      if (so > s0 - 20 && so < s1 + 35 && !(o.v < 0.3 && o.wait > 1.5 && o.id > c.id)) return s0 - 4 - front;
    }
  }
  return Infinity;
}
function trafficStep(dt, time) {
  traffic.frame++;
  trafficSort();
  const cars = traffic.cars;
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
    let v0 = c.v0,
      acc = Infinity;
    const limit = (g, u) => {
      const a = trafficIdm(c, g, u, v0);
      if (a < acc) acc = a;
    };
    // The car ahead: on this path, else on the way on.
    const i = P.cars.indexOf(c);
    let lead = i >= 0 && i + 1 < P.cars.length ? P.cars[i + 1] : null,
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
      }
      // A car just gone into the box from this lane on another turn.
      if (!P.turn && P.endNode.box.length)
        for (const o of P.endNode.box)
          if (o.path === o.boxTurn && o.boxTurn.from === P && o.path !== next && o.s < 10) {
            const g = ahead + o.s - o.len / 2;
            if (g < gap) (lead = o), (gap = g);
          }
    }
    if (P.turn) v0 = Math.min(v0, P.vmax);
    else if (c.turn) {
      const d = Math.max(0, P.len - front);
      v0 = Math.min(v0, Math.sqrt(c.turn.vmax ** 2 + 2 * 1.4 * d));
    }
    if (lead) limit(gap, lead.v);
    else acc = trafficIdm(c, 1e4, 0, v0);
    // Stop lines, markings and the junction box.
    if (!P.turn) {
      const node = P.endNode,
        sig = trafficSignalPlan(node),
        prep = trafficNodePrep(node),
        toLine = P.stop - front,
        toEnd = P.len - front;
      let hold = false;
      if (sig) {
        const [state] = trafficLight(sig, sig.group.get(P.endArm), time);
        if (toLine < -0.3) {
          if (state !== 2) c.committed = true;
        } else if (state === 2 || (state === 1 && toLine > (c.v * c.v) / 7 + 1)) {
          limit(Math.max(toLine, 0.05), 0);
          hold = true;
        } else if (toLine < 1.5) c.committed = true;
        if (!hold && toEnd < 18 && !c.committed && state === 2) hold = true;
      } else if (node.arms.length > 2 && (P.k < node.major || (node.major <= 1 && P.k <= 1))) {
        // Minor roads come to a stop at the marking first.
        if (c.stopped < 0.8 && toLine > -0.5) {
          limit(Math.max(toLine + 0.3, 0.05), 0);
          hold = true;
          if (toLine < 1.2 && c.v < 0.3) c.stopped += dt;
        }
      }
      if (!c.turn) limit(Math.max(toEnd, 0.05), 0);
      else if (!hold && toEnd < Math.max(6, (c.v * c.v) / 3 + 3) && !trafficMayEnter(c, time)) limit(Math.max(toEnd, 0.05), 0);
      // Parked cars: wait for the other way to clear before easing out.
      const y = trafficYield(c, P, front);
      if (y < Infinity) limit(Math.max(y, 0.05), 0);
    }
    // The walker.
    const ahead = 6 + (c.v * c.v) / 3;
    const w = trafficWalker(c, ahead + 4);
    if (w < Infinity) limit(Math.max(w - 1.4, 0.05), 0);
    c.a = clamp(acc, -7, 3);
    const v = Math.max(0, c.v + c.a * dt);
    let ds = (c.v + v) * 0.5 * dt;
    // Never closer than half a metre to the car ahead.
    if (lead && gap - ds < 0.5) ds = Math.max(0, gap - 0.5);
    c.v = ds > 0 || v < c.v ? v : 0;
    if (ds <= 0 && c.v < 0.05) c.v = 0;
    c.s += ds;
    c.roll = (c.roll + ds / c.R) % (2 * PI);
    c.brake = c.a < -0.6 || c.v < 0.4 ? 1 : 0;
    c.wait = c.v < 0.3 ? c.wait + dt : 0;
    if (!c.path.turn && c.turn && c.s + c.len / 2 > c.path.len - 0.3) trafficEnter(c);
    while (c.s > c.path.len && (c.path.turn ? c.exit : c.turn)) trafficAdvance(c);
    if (c.boxNode && !c.path.turn && c.path !== c.boxTurn.from && c.s - c.len / 2 > 0.3) trafficLeave(c);
    if (c.s > c.path.len) c.s = c.path.len;
    c.lat = trafficSwerve(c, c.path, c.s);
    trafficPlace(c);
  }
}
// Where each car is and which way it points: its middle on the path, eased
// round parked cars, and the line from a point behind to one ahead.
function trafficPlace(c) {
  const q = traffic.q,
    P = c.path,
    off = c.len * 0.32;
  trafficAt(P, c.s, q);
  let x = q[0],
    z = q[1];
  const ahead = (s) => {
    if (s <= P.len) return trafficAt(P, s, traffic.r);
    const next = P.turn ? c.exit : c.turn;
    return next ? trafficAt(next, s - P.len, traffic.r) : trafficAt(P, s, traffic.r);
  };
  const behind = (s) => (s >= 0 || !c.prev ? trafficAt(P, s, traffic.r) : trafficAt(c.prev, c.prev.len + s, traffic.r));
  const f = ahead(c.s + off),
    fx = f[0],
    fz = f[1],
    b = behind(c.s - off);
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
}
// Region: the lanes in reach of the walker, refreshed every 20 m walked.
function trafficRegion(x, z, fresh) {
  traffic.centre = [x, z];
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
        const path = trafficPath(link, dir, j);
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
        if (fresh || !path.filled) trafficFill(path, fresh);
      }
  }
  for (const P of traffic.active) if (!active.includes(P)) P.filled = false;
  traffic.active = active;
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
  while (s > r0) {
    if (s < r1) {
      const car = trafficCar(path, 0, Math.floor(rnd() * 1e9)),
        mid = s - car.len / 2;
      car.s = mid;
      car.v = red && path.len - s < 70 ? 0 : car.v0 * (0.8 + 0.2 * rnd());
      car.lat = trafficSwerve(car, path, mid);
      trafficPlace(car);
      const q = traffic.q;
      trafficAt(path, mid, q);
      const dx = q[0] - player.x,
        dz = q[1] - player.z,
        clash = traffic.cars.some((o) => o.path === path && Math.abs(o.s - mid) < (o.len + car.len) / 2 + 3) || placed.some((o) => Math.abs(o.s - mid) < (o.len + car.len) / 2 + 3);
      const seen = !fresh && (dx * dx + dz * dz < 140 * 140 && trafficInView(q[0], q[1], 4));
      if (!clash && !seen && mid > 0) {
        placed.push(car);
        traffic.cars.push(car);
        if (path.k <= 1) return;
      }
      s = mid - car.len / 2 - (car.v ? 6 + rnd() * 2 / density : 2.2 + rnd() * 0.8);
    } else s -= 5;
  }
}
function trafficInView(x, z, r) {
  traffic.sphere.center.set(x, 1.2, z);
  traffic.sphere.radius = r;
  return traffic.frustum.intersectsSphere(traffic.sphere);
}
function trafficFrustum() {
  camera.updateMatrixWorld();
  traffic.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  traffic.frustum.setFromProjectionMatrix(traffic.view);
}
// Keeps each lane near its share of vehicles: new ones join out of sight at
// the far end of the lane's reach, cars that drive out of reach leave.
function trafficSpawn(dt) {
  const { x, z } = player;
  traffic.cars = traffic.cars.filter((c) => {
    const d = Math.hypot(c.x - x, c.z - z),
      r = c.path.k >= 2 || (c.path.turn && c.exit && c.exit.k >= 2) ? TRAFFIC_R : TRAFFIC_LANE,
      gone = d > r + 25 || (!c.turn && !c.path.turn && c.s >= c.path.len - c.len / 2 - 0.5 && c.wait > 2) || c.wait > 150;
    if (!gone || (d < 150 && c.seen)) return true;
    trafficLeave(c);
    return false;
  });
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
    // Join where the lane enters reach, out of sight.
    const s = r0 > 0.5 ? r0 + 3 : 5,
      q = traffic.q;
    if (s > P.len - 4) continue;
    trafficAt(P, s, q);
    const d = Math.hypot(q[0] - x, q[1] - z);
    if ((d < 130 && trafficInView(q[0], q[1], 5)) || d < 30) continue;
    const rear = trafficRear(P);
    if (rear && rear.s - rear.len / 2 < s + 9) continue;
    const car = trafficCar(P, s, Math.floor(traffic.rnd() * 1e9));
    car.s = s;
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
  for (const P of traffic.active) P.filled = false;
  traffic.active = [];
  trafficSort();
  trafficRegion(x, z, true);
  trafficSort();
}
// Writes the instances: each model's near and far versions, cars in view
// only. True when a car in view moved.
function trafficDraw() {
  const { x, z } = player,
    models = traffic.models,
    count = models.map(() => [0, 0]),
    night = mode === 2 ? 1 : mode === 1 ? 0.45 : 0,
    lamps = mode > 0 ? 1 : 0;
  traffic.night.value = night;
  let busy = false;
  for (const c of traffic.cars) {
    const dx = c.x - camera.position.x,
      dz = c.z - camera.position.z,
      d2 = dx * dx + dz * dz;
    c.seen = d2 < TRAFFIC_FAR * TRAFFIC_FAR && trafficInView(c.x, c.z, c.len / 2 + 1.5);
    if (!c.seen) continue;
    if (c.v > 0.02 || c.brake !== c.shown) busy = true;
    c.shown = c.brake;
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
    const at = mesh.geometry.attributes;
    at.vehicleTint.array.set(c.tint, k * 3);
    at.vehicleFinish.array.set(c.finish, k * 2);
    at.vehicleLamps.array[k * 4] = lamps;
    at.vehicleLamps.array[k * 4 + 1] = lamps;
    at.vehicleLamps.array[k * 4 + 2] = c.brake;
    at.vehicleLamps.array[k * 4 + 3] = c.roll;
  }
  models.forEach((e, i) => {
    for (const [mesh, n] of [[e.near, count[i][0]], [e.far, count[i][1]]]) {
      const shown = Math.min(n, mesh.instanceMatrix.count);
      if (!shown && !mesh.count) continue;
      mesh.count = shown;
      mesh.visible = shown > 0;
      mesh.instanceMatrix.needsUpdate = true;
      const at = mesh.geometry.attributes;
      at.vehicleTint.needsUpdate = at.vehicleFinish.needsUpdate = at.vehicleLamps.needsUpdate = true;
    }
  });
  if (typeof trafficLightsDraw === 'function' && trafficLightsDraw(count)) busy = true;
  return busy;
}
function trafficMove(dt, time) {
  if (!trafficStart()) return false;
  const { x, z } = player;
  trafficFrustum();
  if (!traffic.last || Math.hypot(x - traffic.last[0], z - traffic.last[1]) > 60) trafficReset(x, z);
  else if (Math.hypot(x - traffic.centre[0], z - traffic.centre[1]) > 20) trafficRegion(x, z, false);
  traffic.last = [x, z];
  trafficStep(dt, time);
  trafficSpawn(dt);
  return trafficDraw(time);
}
traffic.touched = new Set();
lifeMovers.push({ move: trafficMove });
