// Moving traffic and trains keep to the road, the rails and the rules.
//   node tests/traffic/traffic.cjs preview.html
// An instrumented copy of the build (written to a temporary folder) exposes
// the traffic and train state of wards/taito/layers/traffic-*.js and
// trains-*.js; a missing name fails loudly instead of passing. The movers
// are stepped from the test at 1/15 s, so the result does not depend on how
// fast the software renderer draws.
// 1. At four main-road spots, 40 s of traffic each:
//    - every vehicle stands on a mapped carriageway: its middle within the
//      road's half width (with 0.6 m more on a turn across a junction box),
//      and its body inside the kerbs of the road it drives along;
//    - it keeps left of that road's centre line (when easing out round a
//      parked car, by no more than 0.9 m over it);
//    - no two vehicles overlap, and none overlaps a parked one;
//    - no vehicle crosses its stop line while its signal shows red.
// 2. The walker stands in a lane of a two-lane or main road: no vehicle reaches the
//    walker, the first one stops and waits behind, and drives on once the
//    walker steps back onto the pavement.
// 2b. People on a zebra: first, someone near Kuramae really crosses at a
//    zebra with what the traffic reads of them (people-places.js: state 2,
//    cx.go, the line from cx.wx/wz to cx.fx/fz). Then, the crowd held still
//    and set aside, a vehicle turns on green at a junction with signals into
//    an arm with a zebra while two people walk over that zebra into its
//    way: it must stop short of the stripes and wait at least 1 s, never come
//    within 0.3 m of them, and drive on once they are across.
// 3. Trains: over ten minutes of life time, every car drawn has both bogies
//    on a mapped rail line, at rail height.
// 4. With "Moving people and traffic" unticked, walking and turning for 8 s
//    move nothing: life time, vehicles and trains stay as they were. Ticked,
//    the same walk moves them.
// Any HTTP or WebSocket attempt fails the test.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const path = require('path');

const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
const SPOTS = [
  ['Asakusabashi', -1086, 1482],
  ['Kuramae', -269, 738],
  ['Iriya', -1095, -1102],
  ['Kappabashi', -756, -9],
];
const NAMES = ['traffic', 'trafficNet', 'trafficSignalPlan', 'trafficLight', 'trains', 'vehicleFleet', 'widths', 'lifeTime', 'lifeMovers', 'player', 'placeCamera', 'data', 'camera', 'crowd', 'trafficMove', 'trafficPath', 'trafficTurn', 'trafficPlanArm', 'trafficCar', 'trafficLaneOffsets', 'trafficStep', 'trafficPlace'];
function instrument(html) {
  const tail = '</script></body></html>';
  const i = html.lastIndexOf(tail);
  if (i < 0) throw new Error('No module tail in the build');
  const expose = `\nwindow.__tr = { ${NAMES.map((n) => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(', ')}, get look() { return look; } };\n`;
  return html.slice(0, i) + expose + html.slice(i);
}

// Runs inside the page: steps the movers and checks every vehicle.
function drive([steps, label]) {
  const tr = window.__tr,
    T = tr.traffic,
    dt = 1 / 15,
    out = { label, samples: 0, vehicles: 0, held: 0, problems: [], kinds: {} };
  const bad = (msg) => out.problems.length < 12 && out.problems.push(msg);
  const f1 = (v) => v.toFixed(1);
  // Map road segments near the spot, for the carriageway and keep-left checks.
  const segs = [];
  for (const [k, ...p] of tr.data.roads)
    for (let i = 2; i < p.length; i += 2) {
      const a = p[i - 2], b = p[i - 1], c = p[i], d = p[i + 1];
      if (Math.min(a, c) > tr.player.x + 400 || Math.max(a, c) < tr.player.x - 400 || Math.min(b, d) > tr.player.z + 400 || Math.max(b, d) < tr.player.z - 400) continue;
      const L = Math.hypot(c - a, d - b);
      if (L > 0.01) segs.push({ k, a, b, dx: (c - a) / L, dz: (d - b) / L, L, w: tr.widths[k] / 2 });
    }
  const across = (s, x, z) => {
    const t = Math.max(0, Math.min(s.L, (x - s.a) * s.dx + (z - s.b) * s.dz));
    return [Math.hypot(s.a + s.dx * t - x, s.b + s.dz * t - z), t];
  };
  // Oriented boxes: overlap by separating axes, each shrunk by 5 cm.
  const corners = (x, z, hx, hz, len, wid) => {
    const l = len / 2 - 0.05, w = wid / 2 - 0.05;
    return [[x + hx * l - hz * w, z + hz * l + hx * w], [x + hx * l + hz * w, z + hz * l - hx * w], [x - hx * l + hz * w, z - hz * l - hx * w], [x - hx * l - hz * w, z - hz * l + hx * w]];
  };
  const overlap = (A, B) => {
    for (const P of [A, B])
      for (let i = 0; i < 4; i++) {
        const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % 4], nx = z1 - z0, nz = x0 - x1;
        let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
        for (const [x, z] of A) { const v = x * nx + z * nz; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
        for (const [x, z] of B) { const v = x * nx + z * nz; b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
        if (a1 < b0 || b1 < a0) return false;
      }
    return true;
  };
  const parked = [];
  for (const p of tr.vehicleFleet.placed.values()) {
    const m = p.matrix, model = tr.vehicleFleet.models[p.model];
    if (Math.hypot(m[12] - tr.player.x, m[14] - tr.player.z) < 330) parked.push({ x: m[12], z: m[14], box: corners(m[12], m[14], m[0], m[2], model.len, model.wid), name: model.name });
  }
  const before = new Map();
  for (let step = 0; step < steps; step++) {
    tr.lifeTime.value += dt;
    for (const m of tr.lifeMovers) m.move(dt, tr.lifeTime.value);
    const t = tr.lifeTime.value;
    // Red lights: no front may pass the stop line while the light is red.
    for (const c of T.cars) {
      const P = c.path,
        front = c.s + c.len / 2,
        was = before.get(c);
      before.set(c, { P, front });
      if (P.turn) continue;
      const sig = tr.trafficSignalPlan(P.endNode);
      if (!sig || !sig.group.has(P.endArm)) continue;
      const red = tr.trafficLight(sig, sig.group.get(P.endArm), t)[0] === 2;
      if (!red) continue;
      if (front > P.stop - 4 && front <= P.stop + 0.3 && c.v < 0.1) out.held++;
      if (was && was.P === P && was.front <= P.stop + 0.05 && front > P.stop + 0.3 && tr.trafficLight(sig, sig.group.get(P.endArm), t - dt)[0] === 2)
        bad(`${c.name} ${c.id} ran a red light at (${f1(c.x)}, ${f1(c.z)})`);
    }
    if (step % 5) continue;
    out.samples++;
    const boxes = T.cars.map((c) => corners(c.x, c.z, c.hx, c.hz, c.len, c.wid));
    T.cars.forEach((c, i) => {
      out.vehicles++;
      out.kinds[c.name] = (out.kinds[c.name] || 0) + 1;
      const where = `${c.name} ${c.id} at (${f1(c.x)}, ${f1(c.z)})`;
      // On a carriageway at all.
      let inside = Infinity;
      for (const s of segs) inside = Math.min(inside, across(s, c.x, c.z)[0] - s.w);
      if (inside > (c.path.turn ? 0.6 : 0)) bad(`${where} is ${f1(inside)} m off the carriageway`);
      if (!c.path.turn) {
        // The road it drives along: of its lane's kind (a lane never changes
        // kind, trafficBreak in traffic-roads.js, and at a junction a narrow
        // lane crossing a main road can pass nearer a car turning there than
        // the main road's centre line), lined up with it, the most central.
        let best = null, off = 0, bestD = Infinity;
        for (const s of segs) {
          if (s.k !== c.path.k || Math.abs(s.dx * c.hx + s.dz * c.hz) < 0.85) continue;
          const [d, tt] = across(s, c.x, c.z);
          if (d > s.w + 0.5 || d >= bestD) continue;
          // Signed offset, positive to the left of the vehicle's heading.
          const px = s.a + s.dx * tt, pz = s.b + s.dz * tt;
          bestD = d;
          best = s;
          off = (c.x - px) * c.hz - (c.z - pz) * c.hx;
        }
        if (best) {
          if (Math.abs(off) + c.wid / 2 > best.w + 0.15) bad(`${where} overhangs the kerb of its road by ${f1(Math.abs(off) + c.wid / 2 - best.w)} m`);
          const easing = Math.abs(c.lat) > 0.05;
          if (off < (easing ? -0.9 : 0.25)) bad(`${where} is ${f1(-off)} m right of the centre line${easing ? ' passing a parked car' : ''}`);
        }
      }
      for (let j = i + 1; j < T.cars.length; j++) {
        const o = T.cars[j];
        if (Math.abs(o.x - c.x) > 13 || Math.abs(o.z - c.z) > 13) continue;
        if (overlap(boxes[i], boxes[j])) bad(`${where} overlaps ${o.name} ${o.id}`);
      }
      for (const p of parked) {
        if (Math.abs(p.x - c.x) > 9 || Math.abs(p.z - c.z) > 9) continue;
        if (overlap(boxes[i], p.box)) bad(`${where} overlaps a parked ${p.name} at (${f1(p.x)}, ${f1(p.z)})`);
      }
    });
  }
  return out;
}

// Runs inside the page: the walker steps into the lane ahead of a vehicle.
function walker() {
  const tr = window.__tr,
    T = tr.traffic,
    dt = 1 / 15,
    p = tr.player;
  const run = (n, each) => {
    for (let i = 0; i < n; i++) {
      tr.lifeTime.value += dt;
      for (const m of tr.lifeMovers) m.move(dt, tr.lifeTime.value);
      if (each && each() === false) return false;
    }
    return true;
  };
  const at = (P, s) => {
    let i = 1;
    while (i < P.cum.length - 1 && P.cum[i] < s) i++;
    const f = (s - P.cum[i - 1]) / (P.cum[i] - P.cum[i - 1] || 1), q = P.pts;
    return [q[2 * i - 2] + (q[2 * i] - q[2 * i - 2]) * f, q[2 * i - 1] + (q[2 * i + 1] - q[2 * i - 1]) * f];
  };
  // A vehicle running freely on a long lane of a main road near the spot.
  let car = null;
  for (let tries = 0; tries < 400 && !car; tries++) {
    car = T.cars.find((c) => !c.path.turn && c.path.k >= 2 && c.v > 4 && !c.bike && !c.lat && c.path.len - c.s > 42 && Math.hypot(c.x - p.x, c.z - p.z) < 90) || null;
    if (!car) run(3);
  }
  if (!car) return { problems: ['No vehicle on a main road near the walker to test with'] };
  const P = car.path,
    sw = car.s + 34,
    [wx, wz] = at(P, sw);
  // Walk there in short steps, so the traffic around is kept.
  for (let h = 1, n = Math.ceil(Math.hypot(wx - p.x, wz - p.z) / 10), x0 = p.x, z0 = p.z; h <= n; h++) {
    p.x = x0 + ((wx - x0) * h) / n;
    p.z = z0 + ((wz - z0) * h) / n;
    tr.placeCamera();
    for (const m of tr.lifeMovers) m.move(0.0001, tr.lifeTime.value);
  }
  const problems = [];
  let closest = Infinity, waited = 0;
  run(450, () => {
    for (const c of T.cars) {
      // Distance from the walker to the vehicle's footprint.
      const dx = p.x - c.x, dz = p.z - c.z, along = dx * c.hx + dz * c.hz, side = -dx * c.hz + dz * c.hx;
      const d = Math.hypot(Math.max(0, Math.abs(along) - c.len / 2), Math.max(0, Math.abs(side) - c.wid / 2));
      closest = Math.min(closest, d);
      if (d < 0.3 && problems.length < 5) problems.push(`${c.name} ${c.id} came within ${d.toFixed(2)} m of the walker`);
    }
    if (car.v < 0.05 && car.path === P && T.cars.includes(car)) waited += dt;
  });
  const stoppedAt = sw - (car.s + car.len / 2);
  if (!T.cars.includes(car) || car.path !== P) problems.push(`The ${car.name} did not wait behind the walker (it left its lane)`);
  else if (waited < 10) problems.push(`The ${car.name} waited ${waited.toFixed(1)} s behind the walker, not the whole time`);
  // Back onto the pavement: the vehicle drives on.
  const nx = car.hz, nz = -car.hx;
  for (let k = 1; k <= 8; k++) {
    p.x = wx + nx * k * 1.5;
    p.z = wz + nz * k * 1.5;
    tr.placeCamera();
    for (const m of tr.lifeMovers) m.move(0.0001, tr.lifeTime.value);
  }
  const s0 = car.s;
  run(150);
  const moved = car.path !== P || car.s - s0 > 5;
  if (!moved) problems.push(`The ${car.name} did not drive on after the walker stepped away`);
  return { car: car.name, waited, stoppedAt, closest, moved, problems };
}

// Runs inside the page: a vehicle turning across a zebra while a person
// walks over it (2b above).
function zebra() {
  const tr = window.__tr,
    T = tr.traffic,
    dt = 1 / 15,
    p = tr.player,
    traffic = tr.lifeMovers.find((m) => m.move === tr.trafficMove);
  if (!traffic) return { problems: ['The traffic mover is not among the life movers'] };
  const run = (n, movers, each) => {
    for (let i = 0; i < n; i++) {
      tr.lifeTime.value += dt;
      for (const m of movers) m.move(dt, tr.lifeTime.value);
      if (each && each() === false) return false;
    }
    return true;
  };
  // Someone really crossing, as the traffic reads them.
  let real = null;
  run(15 * 300, tr.lifeMovers, () => {
    real = tr.crowd.agents.find((a) => a.on && a.state === 2 && a.cx && a.cx.go && Number.isFinite(a.x + a.z + a.cx.wx + a.cx.wz + a.cx.fx + a.cx.fz)) || null;
    return !real;
  });
  if (!real) return { problems: ['No one crossed at a zebra near the walker in five minutes, or crossing no longer reads as the traffic expects (state 2, cx.go, cx.wx/wz, cx.fx/fz)'] };
  // A junction with signals near the walker: an arm with a zebra, and a lane
  // that turns into it on green from an arm across it.
  let pick = null;
  for (const node of tr.trafficNet.nodes.values()) {
    if (pick) break;
    const sig = node.arms.length > 2 && Math.hypot(node.V[0] - p.x, node.V[1] - p.z) < 160 ? tr.trafficSignalPlan(node) : null;
    if (!sig) continue;
    for (const B of node.arms) {
      const plan = B.link.drive && B.k >= 2 ? tr.trafficPlanArm(node, B) : null;
      if (pick || !plan || !plan.cross) continue;
      for (const A of node.arms) {
        if (A === B || !A.link.drive || A.k < 2 || !sig.group.has(A) || Math.abs(A.dx * B.dx + A.dz * B.dz) > 0.5) continue;
        const lanes = tr.trafficLaneOffsets[A.k].length,
          out = tr.trafficLaneOffsets[B.k].length,
          left = B.dx * -A.dz - B.dz * -A.dx > 0,
          P = tr.trafficPath(A.link, -A.dir, left ? lanes - 1 : 0),
          E = tr.trafficPath(B.link, B.dir, left ? out - 1 : 0);
        if (P.endNode !== node || E.startNode !== node || P.len < 45 || E.len < 25) continue;
        pick = { node, sig, A, B, P, E, plan, turn: tr.trafficTurn(P, E) };
        break;
      }
    }
  }
  if (!pick) return { problems: ['No junction with signals and a zebra near the walker to test with'] };
  const { node, sig, A, B, P, E, plan, turn } = pick;
  // Green for the lane in, with time to spare.
  run(15 * 200, [traffic], () => {
    const [state, left] = tr.trafficLight(sig, sig.group.get(A), tr.lifeTime.value);
    return !(state === 0 && left > 25);
  });
  // The way clear of other vehicles near the junction; the vehicle 32 m short of it.
  for (const c of T.cars.filter((c) => Math.hypot(c.x - node.V[0], c.z - node.V[1]) < 90)) {
    if (c.boxNode) c.boxNode.box.splice(c.boxNode.box.indexOf(c), 1);
    T.cars.splice(T.cars.indexOf(c), 1);
  }
  let car = null;
  for (let seed = 4711; !car || car.bike || car.big; seed++) car = tr.trafficCar(P, P.len - 32, seed, 6);
  Object.assign(car, { exit: E, turn, after: null });
  T.cars.push(car);
  // The people: a pair on the zebra at the edge of the vehicle's way out (on
  // the side of the centre line), setting out across it at 0.9 m/s when the
  // vehicle's front is 10 m from where its lane meets the zebra.
  const dc = (plan.cross[0] + plan.cross[1]) / 2,
    wide = plan.cross[1] - plan.cross[0],
    cx = node.V[0] + B.dx * dc,
    cz = node.V[1] + B.dz * dc,
    lx = B.dz,
    lz = -B.dx,
    start = E.off - car.hw - 1.5,
    end = plan.h + 0.6,
    meet = [cx + lx * E.off, cz + lz * E.off],
    person = { on: true, state: 2, spread: 0.5, x: cx + lx * start, z: cz + lz * start, members: [], cx: { go: true, wx: cx + lx * start, wz: cz + lz * start, fx: cx + lx * end, fz: cz + lz * end, z: { wide } } };
  const saved = tr.crowd.agents;
  tr.crowd.agents = [];
  const problems = [];
  let held = 0, closest = Infinity, short = Infinity, placed = false, gone = false, drove = false;
  try {
    run(15 * 60, [traffic], () => {
      if (!T.cars.includes(car)) return false;
      if (!placed && Math.hypot(car.x + (car.hx * car.len) / 2 - meet[0], car.z + (car.hz * car.len) / 2 - meet[1]) < 10) (placed = true), (tr.crowd.agents = [person]);
      if (tr.crowd.agents.length && !gone) {
        // Walking over; off the zebra at the far side.
        const ux = person.cx.fx - person.x, uz = person.cx.fz - person.z, d = Math.hypot(ux, uz);
        if (d < 0.1) (gone = true), (tr.crowd.agents = []);
        else (person.x += (ux / d) * Math.min(d, 0.9 * dt)), (person.z += (uz / d) * Math.min(d, 0.9 * dt));
        const dx = person.x - car.x, dz = person.z - car.z, along = dx * car.hx + dz * car.hz, side = -dx * car.hz + dz * car.hx;
        closest = Math.min(closest, Math.hypot(Math.max(0, Math.abs(along) - car.len / 2), Math.max(0, Math.abs(side) - car.wid / 2)) - 0.8);
        if (car.v < 0.1 && car.zebra) {
          held += dt;
          // The front's distance outside the stripes (negative: on them).
          const fx = car.x + (car.hx * car.len) / 2 - cx, fz = car.z + (car.hz * car.len) / 2 - cz;
          short = Math.min(short, Math.abs(fx * B.dx + fz * B.dz) - wide / 2);
        }
      }
      if (gone && car.path === E && car.s > 8) return !(drove = true);
    });
  } finally {
    tr.crowd.agents = saved;
  }
  if (closest < 0.3) problems.push(`The ${car.name} came within ${Math.max(0, closest).toFixed(2)} m of the people on the zebra`);
  if (held < 1) problems.push(`The ${car.name} turning into the arm with the zebra did not stop and wait for the people crossing (held ${held.toFixed(1)} s)`);
  else if (short < 0) problems.push(`The ${car.name} waited ${(-short).toFixed(1)} m onto the stripes`);
  if (!placed) problems.push(`The ${car.name} never came near the zebra`);
  else if (!gone) problems.push('The people never got across');
  else if (!drove) problems.push(`The ${car.name} did not drive on once the people were across`);
  return { car: car.name, held, closest, short, drove, problems };
}

// Runs inside the page: trains over ten minutes, bogies on the rails.
function rails() {
  const tr = window.__tr,
    R = tr.data.rail,
    out = { cars: 0, worst: 0, problems: [] };
  const near = (x, z) => {
    let best = Infinity;
    for (const p of R)
      for (let i = 2; i < p.length; i += 2) {
        const a = p[i - 2], b = p[i - 1], dx = p[i] - a, dz = p[i + 1] - b, l2 = dx * dx + dz * dz || 1;
        if (Math.abs(x - a) > 600 && Math.abs(x - p[i]) > 600) continue;
        const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / l2));
        best = Math.min(best, Math.hypot(a + dx * t - x, b + dz * t - z));
      }
    return best;
  };
  for (let n = 0; n < 300; n++) {
    tr.lifeTime.value += 2;
    for (const m of tr.lifeMovers) m.move(2, tr.lifeTime.value);
    if (n % 3) continue;
    for (const mesh of tr.trains.meshes) {
      const M = mesh.instanceMatrix.array;
      for (let k = 0; k < mesh.count; k++) {
        const o = k * 16, hx = M[o], hz = M[o + 2], x = M[o + 12], y = M[o + 13], z = M[o + 14];
        out.cars++;
        for (const s of [-1, 1]) {
          const d = near(x + hx * s * 6.9, z + hz * s * 6.9);
          out.worst = Math.max(out.worst, d);
          if (d > 0.05 && out.problems.length < 8) out.problems.push(`A train car at (${x.toFixed(1)}, ${z.toFixed(1)}) has a bogie ${d.toFixed(2)} m off the rails`);
        }
        if (Math.abs(y - 6.35) > 0.01 && out.problems.length < 8) out.problems.push(`A train car at (${x.toFixed(1)}, ${z.toFixed(1)}) runs at ${y.toFixed(2)} m, not on the rail top`);
      }
    }
  }
  return out;
}

// A lane that loads just as the signal changes can have a car less than
// one integration step from the line. Use a real Kuramae lane and clock.
// This test runs last in a disposable browser context.
function stopLine() {
  const tr=window.__tr, T=tr.traffic;
  let path, signal, group, best=Infinity;
  for(const p of T.active) {
    if(p.turn || p.stop<9 || !p.endNode?.V) continue;
    const sig=tr.trafficSignalPlan(p.endNode);
    if(!sig?.group.has(p.endArm)) continue;
    const d=Math.hypot(p.endNode.V[0]+355.1,p.endNode.V[1]-666.9);
    if(d>=best) continue;
    path=p; signal=sig; group=sig.group.get(p.endArm); best=d;
  }
  if(!path || best>60) throw Error('Missing signalled Kuramae approach');
  const t=(group?signal.G0+5+signal.G1:signal.G0)+3-signal.offset+signal.C;
  for (const dt of [1/60,1/15,.25]) {
    const c=tr.trafficCar(path,0,1938,8);
    const gap=.075;
    c.s=path.stop-c.len/2-gap;
    c.committed=true;
    T.cars=[c];
    tr.trafficPlace(c);
    if(tr.trafficLight(signal,group,t+dt)[0]!==2) throw Error('Expected red');
    for(let j=1;j<=5;j++) {
      tr.trafficStep(dt,t+j*dt);
      const overshoot=c.s+c.len/2-path.stop;
      if(overshoot>1e-6) throw Error('Bumper crossed by '+overshoot.toFixed(3)+' m at dt '+dt);
    }
    if(c.v>.01 || !c.brake) throw Error('The car did not come to rest');
  }
  return 'Kuramae stop line held at 60, 15 and 4 Hz';
}

async function launch(browser, network, problems, life) {
  const context = await browser.newContext({ viewport: { width: 640, height: 400 } });
  await context.route(/^(https?|wss?):/, (route) => (network.push(route.request().url()), route.abort()));
  if (!life) await context.addInitScript(() => localStorage.setItem('tokyo-walk:look', JSON.stringify({ speed: 1, life: false })));
  const page = await context.newPage();
  page.setDefaultTimeout(480000);
  page.on('pageerror', (e) => problems.push(e.message));
  const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'traffic-')), 'instrumented.html');
  fs.writeFileSync(copy, instrument(fs.readFileSync(file, 'utf8')));
  await page.goto(pathToFileURL(copy).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
  const missing = await page.evaluate((names) => names.filter((n) => window.__tr[n] === undefined), NAMES);
  if (missing.length) throw new Error('Not in the build: ' + missing.join(', '));
  return { context, page };
}
async function go(page, x, z, deg) {
  await page.evaluate((at) => (location.hash = '#at=' + at), `${x},${z},${deg}`);
  await page.waitForFunction(([x, z]) => Math.hypot(window.__tr.player.x - x, window.__tr.player.z - z) < 1, [x, z]);
  await page.waitForTimeout(500);
}
// A snapshot of everything that moves: life time, vehicles and train cars.
const snapshot = (page) =>
  page.evaluate(() => {
    const tr = window.__tr;
    return JSON.stringify({
      life: tr.lifeTime.value,
      cars: tr.traffic.cars.map((c) => [c.id, c.x.toFixed(3), c.z.toFixed(3)]),
      trains: (tr.trains.meshes || []).map((m) => [m.count, Array.from(m.instanceMatrix.array.slice(0, m.count * 16)).map((v) => v.toFixed(3)).join()]),
    });
  });
async function walkAround(page) {
  await page.locator('#view').focus();
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(2000);
  await page.keyboard.up('ArrowLeft');
  await page.waitForTimeout(3000);
}

(async () => {
  if (!file) throw new Error('usage: node tests/traffic/traffic.cjs preview.html');
  const browser = await chromium.launch();
  const problems = [],
    network = [];
  try {
    // 1 and 2: traffic at the spots (a fresh page for each, so a long run
    // does not pile up memory), the walker in a lane.
    let context, page;
    let held = 0;
    for (const [name, x, z] of SPOTS) {
      ({ context, page } = await launch(browser, network, problems, true));
      await go(page, x, z, 0);
      const r = await page.evaluate(drive, [600, name]);
      held += r.held;
      if(name==='Kuramae') console.log(await page.evaluate(stopLine));
      const kinds = Object.entries(r.kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${Math.round(n / r.samples)}`).join(', ');
      console.log(`${name}: ${Math.round(r.vehicles / r.samples)} vehicles on average (${kinds}); ${r.held} vehicle-steps held at red; ${r.problems.length ? r.problems.length + ' problems' : 'OK'}`);
      for (const p of r.problems) console.log('  ' + p), problems.push(`${name}: ${p}`);
      if (r.vehicles / r.samples < 20) problems.push(`${name}: only ${Math.round(r.vehicles / r.samples)} vehicles about a main road`);
      await context.close();
    }
    ({ context, page } = await launch(browser, network, problems, true));
    if (!held) problems.push('No vehicle was ever held at a red light: the signal check saw nothing');
    await go(page, -1086, 1482, 0);
    const w = await page.evaluate(walker);
    if (w.car) console.log(`Walker in the lane: the ${w.car} stopped ${w.stoppedAt.toFixed(1)} m short and waited ${w.waited.toFixed(1)} s (closest any vehicle came: ${w.closest.toFixed(2)} m); ${w.moved ? 'drove on' : 'stayed'} once the walker stepped away`);
    for (const p of w.problems) console.log('  ' + p), problems.push(p);
    // 2b: people on a zebra.
    await context.close();
    ({ context, page } = await launch(browser, network, problems, true));
    await go(page, -269, 738, 0);
    const zb = await page.evaluate(zebra);
    if (zb.car) console.log(`People on a zebra: the ${zb.car} turning across it waited ${zb.held.toFixed(1)} s, its front ${zb.short.toFixed(1)} m short of the stripes (closest it came to them: ${zb.closest.toFixed(2)} m); ${zb.drove ? 'drove on' : 'stayed'} once they were across`);
    for (const p of zb.problems) console.log('  ' + p), problems.push(p);
    // 3: trains.
    await context.close();
    ({ context, page } = await launch(browser, network, problems, true));
    await go(page, -2014, 888, 285);
    const t = await page.evaluate(rails);
    console.log(`Trains: ${t.cars} car positions checked, bogies at most ${t.worst.toFixed(3)} m from a mapped rail line`);
    if (t.cars < 50) problems.push(`Only ${t.cars} train cars were drawn near the viaduct in ten minutes`);
    for (const p of t.problems) console.log('  ' + p), problems.push(p);
    // 4b: ticked, a walk moves things (so the unticked check is not empty).
    await go(page, -1086, 1482, 0);
    const a = await snapshot(page);
    await walkAround(page);
    const b = await snapshot(page);
    if (a === b) problems.push('With "Moving people and traffic" ticked, walking moved nothing');
    else console.log('Ticked: walking for 8 s moved life on');
    await context.close();
    // 4: unticked, nothing moves.
    ({ context, page } = await launch(browser, network, problems, false));
    const off = await page.evaluate(() => window.__tr.look.life);
    if (off) problems.push('Could not untick "Moving people and traffic"');
    await go(page, -1086, 1482, 0);
    const c = await snapshot(page);
    await walkAround(page);
    await go(page, -2014, 888, 285);
    await walkAround(page);
    const d = await snapshot(page);
    if (c !== d) problems.push('With "Moving people and traffic" unticked, something moved: ' + c.slice(0, 120) + ' → ' + d.slice(0, 120));
    else console.log('Unticked: walking and travelling moved nothing (life time ' + JSON.parse(d).life + ')');
    if (network.length) problems.push('Network attempts: ' + network.join(', '));
    await context.close();
  } finally {
    await browser.close();
  }
  if (problems.length) {
    console.error([...new Set(problems)].join('\n'));
    process.exit(1);
  }
  console.log('OK traffic keeps left on the carriageways, keeps apart, stops at red, for the walker and for people on a zebra; trains stay on the rails; unticked, nothing moves');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
