// People, part three: where they wait, sit and line up (the crowd itself is
// in people-crowd.js). At a signalised junction with zebra crossings
// (roads-junctions.js) some walkers cross the road: they wait at the kerb
// while their walk light is red, then cross on the stripes in a group when
// it turns green, keeping left; the walk light is green while the road being
// crossed has red in the junction's signal plan (traffic-roads.js). Some sit
// on park benches (streets-edge.js) and on the benches and the fountain's rim
// at Ueno (landmarks.js), and a few line up at shop fronts and stalls.

// The signalised zebra crossings at crowd node n, by the crowd edge that
// leaves the node with one: where the stripes are and which light the
// walkers there go on. Null where there are none; undefined (ask again)
// until the road and signal plans are ready.
function crowdZebras(n) {
  const N = crowd.nodes[n];
  if (N.zebra !== undefined) return N.zebra;
  if (typeof trafficBuild !== 'function' || typeof roadsJunction !== 'function' || typeof roadsPick !== 'function' || !trafficBuild()) return null;
  N.zebra = null;
  const tn = trafficNet.nodes.get(Math.round(N.x * 10) + ',' + Math.round(N.z * 10)),
    sig = tn && trafficSignalPlan(tn),
    plan = sig && roadsJunction(N.x, N.z);
  if (!plan) return null;
  const out = new Map();
  for (const id of N.e) {
    const f = crowd.edges[id],
      dir = f.a === n ? 1 : -1,
      dx = f.ux * dir,
      dz = f.uz * dir;
    if (f.kind !== CROWD_STREET) continue;
    const A = roadsPick(plan, dx, dz);
    if (!A || !A.cross) continue;
    let arm = null,
      best = 0.9;
    for (const B of tn.arms) {
      const t = B.dx * dx + B.dz * dz;
      if (t > best) (best = t), (arm = B);
    }
    const dc = (A.cross[0] + A.cross[1]) / 2;
    if (!arm || !sig.group.has(arm) || dc + 3 > f.len) continue;
    out.set(id, { node: n, edge: id, dir, dx, dz, dc, wide: A.cross[1] - A.cross[0], h: A.h, sig, g: 1 - sig.group.get(arm) });
  }
  return (N.zebra = out.size ? out : null);
}
// Near the crossing a walker means to take: picks a place to wait at the
// kerb, clear of street furniture and of others waiting there, on the left
// of the stripes for the way they will cross (most people keep left).
function crowdCrossStart(a) {
  const Z = a.zeb.z,
    V = crowd.nodes[Z.node],
    lx = Z.dz,
    lz = -Z.dx,
    side = Math.sign((a.x - V.x) * lx + (a.z - V.z) * lz) || 1,
    wx = -side * lx,
    wz = -side * lz,
    left = Math.sign(wz * Z.dx - wx * Z.dz) || 1,
    half = Math.max(0.15, Z.wide / 2 - 0.45 - a.spread),
    rnd = random(a.seed + 977);
  let spot = null;
  for (let t = 0; t < 8 && !spot; t++) {
    const along = Z.dc + (rnd() < 0.85 ? left : -left) * rnd() * half,
      back = Z.h + 0.6 + rnd() * (t < 4 ? 0.5 : 1.5),
      x = V.x + Z.dx * along + lx * side * back,
      z = V.z + Z.dz * along + lz * side * back;
    if (Math.hypot(x - a.x, z - a.z) > 9 || !crowdOpen(x, z, 0.3 + a.spread)) continue;
    let taken = false;
    for (const b of crowd.agents)
      if (b.on && b !== a && b.state === 2 && b.cx.z === Z && !b.cx.go && Math.hypot(b.cx.wx - x, b.cx.wz - z) < 0.7 + a.spread + b.spread) taken = true;
    if (!taken) spot = [x, z, along];
  }
  const after = a.zeb.after;
  a.zeb = a.zebNext = null;
  if (!spot) return false;
  const [x, z, along] = spot,
    far = Z.h + 0.9;
  a.cx = {
    z: Z, edge: Z.edge, after, wx: x, wz: z, fx: V.x + Z.dx * along - lx * side * far, fz: V.z + Z.dz * along - lz * side * far,
    go: false, at: false, green: 0, react: 0.3 + rnd() * 1.5, face: Math.atan2(wx, -wz), stuck: 0, phone: rnd() < 0.3,
  };
  a.state = 2;
  for (const m of a.members) m.room = 1;
  return true;
}
// A walker at a crossing: to the kerb, wait for the green with time enough
// to cross (each with their own moment's delay), then over the stripes,
// quicker if the light changes, and on along the far pavement.
function crowdCross(a, dt) {
  const C = a.cx,
    Z = C.z,
    [light, left] = trafficLight(Z.sig, Z.g, lifeTime.value);
  if (!C.go) {
    const need = ((2 * Z.h + 1.8) / Math.max(0.7, a.v0)) * 0.45 + 1.5;
    C.green = light === 0 && left > need ? C.green + dt : 0;
    if (C.green > C.react && (C.at || Math.hypot(C.wx - a.x, C.wz - a.z) < 1.2)) {
      C.go = true;
      for (const m of a.members) m.pose = 0;
    }
  }
  // At its place at the kerb. Off on the green before it got there (it came
  // up as the light changed), it steps to that place first and only then
  // over the stripes, so as not to walk out beside them.
  if (!C.at && Math.hypot(C.wx - a.x, C.wz - a.z) < (C.go ? 0.4 : 0.25)) {
    C.at = true;
    if (!C.go && C.phone && a.members.length === 1) a.members[0].pose = 1;
  }
  const over = C.go && C.at,
    tx = over ? C.fx : C.wx,
    tz = over ? C.fz : C.wz,
    d = Math.hypot(tx - a.x, tz - a.z),
    blocker = over ? crowdRound(a, tx, tz) : null,
    passing = over && !blocker && crowdPassing(a, tx, tz);
  // A car on the stripes in the way: wait for it to drive on, as people do,
  // and step round it, off the stripes, only once it has stood still there a
  // while (held in a queue over the zebra), not while it still creeps on.
  // One driving over them across the way: wait for it to go by.
  C.held = blocker ? (C.held || 0) + (blocker[2].v < 0.3 ? dt : 0) : 0;
  const yielding = (!!blocker && C.held < 4) || passing,
    round = yielding ? null : blocker,
    dx = (round ? round[0] : tx) - a.x,
    dz = (round ? round[1] : tz) - a.z,
    dm = Math.hypot(dx, dz);
  // Seen by the traffic (traffic-cars.js trafficCrossers): standing aside.
  C.yielding = yielding;
  const waiting = C.at && !C.go,
    vt = yielding ? 0 : C.go ? a.v0 * (light === 0 ? 1.05 : 1.3) : waiting ? 0 : Math.min(a.v0, 0.25 + d * 1.2);
  a.vt = vt;
  a.v += clamp(vt - a.v, -2.2 * dt, 1.2 * dt);
  const want = waiting || dm < 0.05 ? C.face : Math.atan2(dx, -dz);
  a.h += clamp(crowdAngle(want - a.h), -2.6 * dt, 2.6 * dt);
  a.hs = a.h;
  a.turn = 0;
  // Brushed by the walker: a step out of the way.
  const px = a.x - player.x,
    pz = a.z - player.z,
    pd = Math.hypot(px, pz);
  if (pd < 0.95 && pd > 0.01) {
    const nx = a.x + (px / pd) * 0.6 * dt,
      nz = a.z + (pz / pd) * 0.6 * dt;
    if (crowdOpen(nx, nz)) (a.x = nx), (a.z = nz);
  }
  if (!waiting && dm > 0.01) {
    const step = Math.min(a.v * dt, dm),
      nx = a.x + (dx / dm) * step,
      nz = a.z + (dz / dm) * step;
    if (step > 0 && crowdSolid(nx, nz, 0.21, 0.27)) {
      // Something in the way: give it a moment, then walk on instead.
      a.v = 0;
      C.stuck += dt;
      if (C.stuck > 3) crowdCrossEnd(a, over ? C.after : 1 - C.after);
      return;
    }
    a.x = nx;
    a.z = nz;
  }
  if (over && d < 0.35) crowdCrossEnd(a, C.after);
}
// A car stopped on the stripes in the way to the far kerb: where to make for
// to step round its nearer end, along its side and then across in front of
// or behind it, and the car; or null. Reads the traffic's cars
// (traffic-cars.js) and changes nothing there; a car waits while someone is
// in its way.
function crowdRound(a, tx, tz) {
  if (typeof traffic !== 'object' || !traffic || !Array.isArray(traffic.cars)) return null;
  for(let i=traffic.pilot?-1:0;i<traffic.cars.length;i++){
    const c=i<0?traffic.pilot:traffic.cars[i];
    if (!(c.v < 0.8) || c.bike || (a.x - c.x) ** 2 + (a.z - c.z) ** 2 > 81) continue;
    const L = c.len / 2 + 0.55,
      W = c.hw + 0.5 + (a.spread || 0),
      pu = (a.x - c.x) * c.hx + (a.z - c.z) * c.hz,
      pw = (a.z - c.z) * c.hx - (a.x - c.x) * c.hz,
      qu = (tx - c.x) * c.hx + (tz - c.z) * c.hz,
      qw = (tz - c.z) * c.hx - (tx - c.x) * c.hz;
    if (Math.abs(qw) < W) continue;
    // Does the straight way, within the next 6 m, cross the car's footprint
    // (with room to pass)? Already within that room, as just in front of or
    // behind it, only the car itself counts: on across past its end.
    const du = qu - pu,
      dw = qw - pw,
      len = Math.hypot(du, dw),
      reach = Math.min(1, 6 / Math.max(len, 1e-3)),
      within = Math.abs(pu) < L && Math.abs(pw) < W;
    if (!crowdCrosses(pu, pw, du, dw, within ? c.len / 2 : L, within ? c.hw + 0.1 : W, reach)) continue;
    // Beside the car, to its nearer corner (or straight out along it); past
    // its end, across.
    const su = pu + 0.3 * du >= 0 ? 1 : -1,
      u = su * (L + 0.15),
      w = Math.abs(pu) >= L ? qw : Math.abs(pw) > W ? Math.sign(pw) * W : pw;
    return [c.x + c.hx * u - c.hz * w, c.z + c.hz * u + c.hx * w, c];
  }
  return null;
}
// Whether the way from (pu, pw) by (du, dw), up to t = reach, enters the box
// |u| < L, |w| < W (in a car's own frame).
function crowdCrosses(pu, pw, du, dw, L, W, reach) {
  let t0 = 0,
    t1 = reach;
  for (const [p, q] of [[-du, pu + L], [du, L - pu], [-dw, pw + W], [dw, W - pw]]) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else if (p < 0) t0 = Math.max(t0, q / p);
    else t1 = Math.min(t1, q / p);
  }
  return t0 <= t1;
}
// A vehicle driving over the stripes whose way, a moment ahead, crosses the
// walker's within the next 2.5 m: true to wait for it to go by (never once
// already in its way: then on out of it).
function crowdPassing(a, tx, tz) {
  if (typeof traffic !== 'object' || !traffic || !Array.isArray(traffic.cars)) return false;
  for(let i=traffic.pilot?-1:0;i<traffic.cars.length;i++){
    const c=i<0?traffic.pilot:traffic.cars[i];
    if (c.v < 0.8 || (a.x - c.x) ** 2 + (a.z - c.z) ** 2 > 144) continue;
    const end = c.len / 2 + 0.6,
      back = end + (c.reverse ? c.v * 1.5 : 0),
      front = end + (c.reverse ? 0 : c.v * 1.5),
      W = c.hw + 0.6 + (a.spread || 0),
      pu = (a.x - c.x) * c.hx + (a.z - c.z) * c.hz,
      pw = (a.z - c.z) * c.hx - (a.x - c.x) * c.hz,
      qu = (tx - c.x) * c.hx + (tz - c.z) * c.hz,
      qw = (tz - c.z) * c.hx - (tx - c.x) * c.hz,
      du = qu - pu,
      dw = qw - pw,
      len = Math.hypot(du, dw);
    let t0 = 0,
      t1 = Math.min(1, 2.5 / Math.max(len, 1e-3));
    for (const [p, q] of [[-du, pu + back], [du, front - pu], [-dw, pw + W], [dw, W - pw]]) {
      if (Math.abs(p) < 1e-9) {
        if (q < 0) t0 = 2;
      } else if (p < 0) t0 = Math.max(t0, q / p);
      else t1 = Math.min(t1, q / p);
    }
    if (t0 > 0 && t0 <= t1) return true;
  }
  return false;
}
// Back to walking along the crossed street's pavement, toward the junction
// (after = 1) or away from it.
function crowdCrossEnd(a, after) {
  const C = a.cx,
    Z = C.z,
    e = crowd.edges[C.edge];
  a.state = 0;
  a.cx = null;
  a.edge = C.edge;
  a.dir = after ? -Z.dir : Z.dir;
  const S = crowd.nodes[a.dir > 0 ? e.a : e.b],
    ux = e.ux * a.dir,
    uz = e.uz * a.dir;
  a.s = clamp((a.x - S.x) * ux + (a.z - S.z) * uz, 0, e.len);
  a.o = (a.x - S.x) * uz - (a.z - S.z) * ux;
  const sg = Math.sign(a.o) || 1;
  a.ot = e.lo > 0 ? sg * clamp(Math.abs(a.o), e.lo + a.spread, Math.max(e.lo + a.spread, e.hi - a.spread)) : clamp(a.o, -e.hi, e.hi);
  a.next = -1;
  a.uturn = false;
  a.check = 0;
  a.vt = a.v0;
  for (const m of a.members) m.pose = 0;
}
// After a turn onto edge id at node n (or on joining an edge, its far end):
// whether this walker will cross that street on its zebra there.
function crowdZebraIntent(a, id, n, chance, after) {
  if (a.bike || a.members[0].kind === 'jogger') return null;
  const Z = crowdZebras(n)?.get(id);
  if (!Z) return null;
  const rnd = random(a.seed + id * 13 + n);
  return rnd() < chance ? { edge: id, z: Z, after: after ?? (rnd() < 0.5 ? 1 : 0) } : null;
}

// Seats. Each bench or stretch of rim is a few places to sit: [x, z] at the
// sitter's feet, the heading they face and the seat's height above the
// pavement, with how full it may get.
const crowdSeats = { fixed: null, near: [] };
// A seat whose sitter faces local +z of the frame (cx, cz, angle) at local
// (x, z) of the hips: the feet half a metre in front.
function crowdSeatAt(cx, cz, angle, x, z, y) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    fx = -s,
    fz = c,
    hx = cx + c * x - s * z,
    hz = cz + s * x + c * z;
  return { x: hx + fx * 0.5, z: hz + fz * 0.5, h: Math.atan2(fx, -fz), y: y + 0.016 };
}
// Ueno's fountain square: the stone rim, sat on facing out, and the slab
// benches between the lamps, sat on from either side (landmarks.js). A
// quarter turn of the frame faces a sitter along the frame's own x.
function crowdFixedSeats() {
  if (crowdSeats.fixed) return crowdSeats.fixed;
  const out = [],
    a = 0.51,
    add = (slots, p = 1) => out.push({ slots, place: CROWD_PARK, busy: null, x: slots[0].x, z: slots[0].z, p });
  for (const s of [-1, 1]) {
    // The long rims at local x = +-12 and the short ones at z = +-24.
    for (let t = -21.5; t <= 21.5; t += 2.4)
      add([t, t + 0.62].map((u) => (s > 0 ? crowdSeatAt(-1951, -692, a - PI / 2, -u, 12.12, 0.45) : crowdSeatAt(-1951, -692, a + PI / 2, u, 12.12, 0.45))), 0.45);
    for (let t = -10; t <= 9; t += 2.4)
      add([t, t + 0.62].map((u) => (s > 0 ? crowdSeatAt(-1951, -692, a, u, 24.12, 0.45) : crowdSeatAt(-1951, -692, a + PI, -u, 24.12, 0.45))), 0.45);
  }
  for (let i = 0; i < 8; i += 2)
    for (const s of [-1, 1]) {
      const ox = -1973 + i * 4 + s * 19,
        oz = -655 - i * 6.95 + s * 11;
      for (const side of [-1, 1])
        add([-0.5, 0.5].map((t) => (side > 0 ? crowdSeatAt(ox, oz, a - PI / 2, -(2.6 + t), 0.1, 0.45) : crowdSeatAt(ox, oz, a + PI / 2, 2.6 + t, 0.1, 0.45))));
    }
  return (crowdSeats.fixed = out);
}
// Benches on park verges along the streets near the walker (streets-edge.js
// plans them per road segment; the plan is shared, so these are the very
// benches drawn): two places each, facing the road.
function crowdEdgeSeats(e) {
  if (e.seats !== undefined) return e.seats;
  e.seats = [];
  if (typeof edgePlan !== 'function' || e.k < 2 || !e.p) return e.seats;
  const [a, b, c, d] = e.p,
    cu = (a + c) / 2,
    cv = (b + d) / 2;
  // Only where a park's verge is (the plan itself is dearer).
  if (!parks.some(([x, z, A, B]) => {
    const q = ((cu - x) / A) ** 2 + ((cv - z) / B) ** 2;
    return q > 0.95 && q < 1.35;
  })) return e.seats;
  for (const it of edgePlan(a, b, c, d, e.k))
    if (it.type === 'bench') e.seats.push({ slots: [-0.42, 0.42].map((x) => crowdSeatAt(it.u, it.v, it.angle, x, 0.03, 0.455)), place: CROWD_PARK, busy: null, x: it.u, z: it.v, p: 1 });
  return e.seats;
}
// Seats within r of (x, z), free ones only.
function crowdSeatsNear(x, z, r) {
  const out = [];
  for (const S of crowdFixedSeats()) if (!S.busy && Math.hypot(S.x - x, S.z - z) < r) out.push(S);
  for (const id of crowd.local?.list || []) {
    const e = crowd.edges[id];
    if (e.k < 2 || Math.hypot(e.mx - x, e.mz - z) > r + e.len) continue;
    for (const S of crowdEdgeSeats(e)) if (!S.busy && Math.hypot(S.x - x, S.z - z) < r) out.push(S);
  }
  return out;
}
// Someone (or two) sits down on seat S: still for a few minutes, a phone in
// hand for some, then gone once nobody is looking.
function crowdSitDown(rnd, S, far) {
  const agent = crowd.agents.find((a) => !a.on);
  if (!agent) return false;
  const n = rnd() < 0.3 ? 2 : 1,
    first = n === 2 ? 0 : Math.floor(rnd() * 2),
    slots = S.slots.slice(first, first + n);
  if (crowd.members.filter((m) => !m.on).length < n) return false;
  for (const p of slots) {
    const d = Math.hypot(p.x - player.x, p.z - player.z);
    if (d > PEOPLE_RANGE - 3 || d < (far ? 40 : 3) || (far && d < 95 && crowdSeen(p.x, p.z)) || !crowdClear(p.x, p.z)) return false;
  }
  Object.assign(agent, {
    on: true, edge: -1, dir: 1, s: 0, o: 0, ot: 0, x: slots[0].x, z: slots[0].z, h: slots[0].h, v: 0, vt: 0, v0: 1,
    next: -1, ndir: 1, no: 0, state: 3, timer: 90 + rnd() * 300, check: 0, place: S.place, bike: false,
    spread: 0, side: 1, turn: 0, stand: 0, pose: 0, seed: Math.floor(rnd() * 1e9), blend: 0, lean: 0, squeeze: 0, hs: slots[0].h,
    zeb: null, zebNext: null, cx: null, seat: S,
  });
  agent.members.length = 0;
  for (let i = 0; i < n; i++) {
    const m = crowd.members.find((q) => !q.on),
      p = slots[i];
    let kind = crowdKindOf(rnd, S.place, mode, p.x, p.z);
    if (kind === 'jogger') kind = 'adult';
    crowdLook(rnd, kind, S.place, mode, m.data, 0);
    m.data[23] = p.y;
    // Nobody sits under an open umbrella.
    m.data[4] = m.data[4] & ~(1 << PEOPLE_ZONES.umbrella);
    Object.assign(m, {
      on: true, agent, i, kind, shared:null, chat:0, phase: rnd(), speed: 0, x: p.x, z: p.z, h: p.h, pose: 3, param: rnd() < 0.35 ? 1 : 0,
      lat: 0, fore: 0, turn: 0, kimono: !!(m.data[4] & (1 << PEOPLE_ZONES.obi)),
    });
    agent.members.push(m);
  }
  S.busy = agent;
  return true;
}
// Seated: the time runs; when it is up they go while nobody is looking.
function crowdSit(a, dt) {
  if(typeof benchBreak!=='undefined' && benchBreak.guest?.agent===a && benchBreak.seed===a.seed &&
      Math.hypot(a.x-player.x,a.z-player.z)<85) return;
  a.timer -= dt;
  if (a.timer > 0) return;
  if (Math.hypot(a.x - player.x, a.z - player.z) > 25 && !crowdSeen(a.x, a.z)) crowdDrop(a);
  else a.timer = 20;
}
// Fills some of the seats about the walker; far: out of sight only.
function crowdSeatPeople(rnd, far) {
  const chance = [0.55, 0.42, 0.1][mode] * (far ? 0.4 : 1);
  for (const S of crowdSeatsNear(player.x, player.z, 120)) if (rnd() < chance * S.p) crowdSitDown(rnd, S, far);
}

// Queues: a short line at a shop front or stall on a shopping street, the
// temple path or the market: along the outer edge of the walk, facing along
// it, the first one turned to the counter.
function crowdQueueUp(rnd) {
  const agent = crowd.agents.find((a) => !a.on);
  if (!agent || !crowd.local?.total) return false;
  for (let tries = 0; tries < 10; tries++) {
    const id = crowdSample(rnd),
      e = crowd.edges[id];
    if (!(e.kind === CROWD_TEMPLE || e.kind === CROWD_MARKET || (e.kind === CROWD_STREET && shoppingArea(e.mx, e.mz))) || e.len < 6) continue;
    const n = 3 + Math.floor(rnd() * 3),
      dir = rnd() < 0.5 ? 1 : -1,
      side = rnd() < 0.5 ? 1 : -1,
      s = 0.7 * n + rnd() * Math.max(0, e.len - 0.7 * n - 1),
      o = side * (e.hi - 0.3),
      pts = [];
    for (let i = 0; i < n; i++) pts.push(crowdPoint(e, dir, s - 0.68 * i, o));
    if (pts.some(([x, z]) => marketEntrance(x,z) || Math.hypot(x - player.x, z - player.z) < 5 || Math.hypot(x - player.x, z - player.z) > 90 || !crowdOpen(x, z, 0.3))) continue;
    if (crowd.members.filter((m) => !m.on).length < n) return false;
    const [x, z] = pts[0],
      h = Math.atan2(e.ux * dir, -e.uz * dir),
      turn = (side > 0 ? -PI / 2 : PI / 2) * 0.85;
    Object.assign(agent, {
      on: true, edge: id, dir, s, o, ot: o, x, z, h, v: 0, vt: 0, v0: 1, next: -1, ndir: 1, no: 0, state: 1, timer: 40 + rnd() * 120,
      check: 0, place: e.kind, bike: false, spread: 0, side, turn: 0, stand: 4, pose: 0, seed: Math.floor(rnd() * 1e9), blend: 0, lean: 0,
      squeeze: 0, hs: h, face: h, zeb: null, zebNext: null, cx: null, seat: null,
    });
    agent.members.length = 0;
    for (let i = 0; i < n; i++) {
      const m = crowd.members.find((q) => !q.on);
      let kind = crowdKindOf(rnd, e.kind, mode, x, z);
      if (kind === 'jogger') kind = 'adult';
      crowdLook(rnd, kind, e.kind, mode, m.data, 0);
      Object.assign(m, {
        on: true, agent, i, kind, phase: rnd(), speed: 0, x: pts[i][0], z: pts[i][1], h, pose: i > 0 && rnd() < 0.3 ? 1 : 0, param: 0,
        lat: 0, fore: -0.68 * i, turn: i === 0 ? turn : (rnd() - 0.5) * 0.4, kimono: !!(m.data[4] & (1 << PEOPLE_ZONES.obi)),
      });
      agent.members.push(m);
    }
    agent.v0 = 1;
    crowdPlace(agent, 0);
    return true;
  }
  return false;
}

// People at prayer at Sensō-ji: round the incense burner in the court,
// wafting its smoke over themselves, and in a row before the offertory box
// at the top of the main hall's steps, where each bows, prays a while with
// joined hands (no claps at a Buddhist temple), bows again and goes back
// down into the crowd.
// The places are data (the burner and the box are the temple's own): the
// burner's centre and how far round it people stand; the hall's frame
// (mainHall(8, -453, 0.08)), its podium 1 m high with its front edge 20.5 m
// from its centre and six steps of 0.48 m down from there; the places
// before the box in a row across the porch, in the hall's own x, between
// the box (its front 19.1 m out, hall-entrance.js) and the porch's edge.
// People stand only where the walker could, so while the walk map counts
// the porch and the steps as solid, a place comes down the stair line to
// the first open spot (today the foot of the steps, where they pray toward
// the hall); opened to the walker, the same places stand on the porch.
const crowdPrayer = {
  burner: { x: 3.1, z: -412, r: 1.5, n: 7 },
  hall: { x: 8, z: -453, a: 0.08 },
  box: { lz: 19.75, xs: [-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1] },
  // How many at each by light (day, golden hour, night).
  many: { burner: [4, 3, 1], box: [4, 3, 1] },
  slots: null,
  rnd: null,
  t: 0,
};
// A point of the hall's frame in the world (as at() and world() in
// src/engine.js turn it).
function crowdHallPoint(lx, lz) {
  const H = crowdPrayer.hall,
    c = Math.cos(H.a),
    s = Math.sin(H.a);
  return [H.x + c * lx - s * lz, H.z + s * lx + c * lz];
}
// The floor under a world point before the hall: the podium, the steps
// (as one slope through the middle of each tread) and the court.
function crowdStepY(x, z) {
  const H = crowdPrayer.hall,
    lz = Math.cos(H.a) * (z - H.z) - Math.sin(H.a) * (x - H.x),
    y = lz < 20.5 ? 1 : lz < 20.75 ? 0.96 : lz < 23.15 ? 0.96 - (0.15 * (lz - 20.75)) / 0.48 : (0.21 * (23.55 - lz)) / 0.4;
  return y > 0 ? y + 0.004 : undefined;
}
function crowdPrayerSlots() {
  const P = crowdPrayer;
  if (P.slots) return P.slots;
  const B = P.burner,
    out = [];
  for (let i = 0; i < B.n; i++) {
    const t = ((i + 0.5) / B.n) * 2 * PI,
      x = B.x + Math.sin(t) * B.r,
      z = B.z - Math.cos(t) * B.r;
    out.push({ kind: 4, x, z, h: Math.atan2(B.x - x, -(B.z - z)), t, busy: null });
  }
  for (const lx of P.box.xs) {
    const [x, z] = crowdHallPoint(lx, P.box.lz);
    out.push({ kind: 5, lx, lz: P.box.lz, x, z, h: P.hall.a, busy: null });
  }
  return (P.slots = out);
}
// A place before the box, down the stair line to where one can stand.
function crowdBoxPlace(S) {
  for (let lz = crowdPrayer.box.lz; lz < 26; lz += 0.1) {
    const [x, z] = crowdHallPoint(S.lx, lz);
    if (crowdOpen(x, z)) return Object.assign(S, { x, z, lz });
  }
  return null;
}
// The way to a place and back: before the box up the steps from the court
// and down again; at the burner in from a little further out and back.
function crowdRitePath(S, out) {
  if (S.kind === 5) {
    const zs = out ? [Math.max(S.lz + 0.3, 23.9), 26.5] : [26.5, Math.max(S.lz + 0.3, 23.9), S.lz];
    return zs.map((lz, i) => crowdHallPoint(S.lx + (out && i ? 0.4 * Math.sin(S.lx * 9) : 0), lz));
  }
  const B = crowdPrayer.burner,
    r = out ? 3.2 : 2.8;
  return out ? [[B.x + Math.sin(S.t) * r, B.z - Math.cos(S.t) * r]] : [[B.x + Math.sin(S.t) * r, B.z - Math.cos(S.t) * r], [S.x, S.z]];
}
// One person takes place S: someone already walking by (agent a), who
// walks over, or a newcomer standing there already, some way into it.
function crowdRiteStart(rnd, S, a) {
  let m;
  if (a) {
    m = a.members[0];
    a.state = 4;
    a.v0 = Math.min(a.v0, 1.2);
  } else {
    a = crowd.agents.find((q) => !q.on);
    m = crowd.members.find((q) => !q.on);
    if (!a || !m) return false;
    Object.assign(a, {
      on: true, edge: -1, dir: 1, s: 0, o: 0, ot: 0, x: S.x, z: S.z, h: S.h, v: 0, vt: 0, v0: 1, next: -1, ndir: 1, no: 0,
      state: 4, timer: 0, check: 0, place: CROWD_TEMPLE, bike: false, spread: 0, side: 1, turn: 0, stand: 0, pose: 0,
      seed: Math.floor(rnd() * 1e9), blend: 0, lean: 0, squeeze: 0, hs: S.h, zeb: null, zebNext: null, cx: null, seat: null,
    });
    a.members.length = 0;
    let kind = crowdKindOf(rnd, CROWD_TEMPLE, mode, S.x, S.z);
    if (kind === 'jogger' || kind === 'child' || kind === 'rider') kind = 'adult';
    a.v0 = crowdLook(rnd, kind, CROWD_TEMPLE, mode, m.data, 0);
    // Both hands free: no umbrella, no bag or cup in hand, no stick.
    m.data[4] &= ~((1 << PEOPLE_ZONES.umbrella) | (1 << PEOPLE_ZONES.handBag));
    m.data[20] &= ~(3 << PEOPLE_F2.item);
    m.data[27] &= ~((1 << (PEOPLE_ZONES.stick - 8)) | (1 << (PEOPLE_ZONES.suitcase - 8)) | (1 << (PEOPLE_ZONES.walker - 8)));
    Object.assign(m, {
      on: true, agent: a, i: 0, kind, phase: rnd(), speed: 0, x: S.x, z: S.z, h: S.h, pose: S.kind, param: 0,
      lat: 0, fore: 0, turn: 0, kimono: !!(m.data[4] & (1 << PEOPLE_ZONES.obi)), hold: null, talk: false, hy: 0,
    });
    a.members.push(m);
  }
  const arrive = !m.pose;
  a.rite = {
    S, path: arrive ? crowdRitePath(S, false) : null, i: 0, out: false,
    t: arrive ? 0 : rnd() * (S.kind === 5 ? 11 : 20),
    dur: S.kind === 5 ? 12.4 : 18 + rnd() * 30,
  };
  m.y = S.kind === 5 ? crowdStepY(m.x, m.z) : undefined;
  S.busy = a;
  return true;
}
// A walker who could go to place S: alone, hands free, near the way in
// and with nothing between.
function crowdRiteWho(S) {
  const [ax, az] = crowdRitePath(S, false)[0];
  for (const a of crowd.agents) {
    if (!a.on || a.state !== 0 || a.bike || a.members.length !== 1 || a.zeb) continue;
    const m = a.members[0],
      d = crowdLen(ax - a.x, az - a.z);
    if (d > 16 || d < 1 || m.kind === 'child' || m.kind === 'jogger' || m.pose) continue;
    if (m.data[4] & ((1 << PEOPLE_ZONES.umbrella) | (1 << PEOPLE_ZONES.handBag)) || m.data[20] & (3 << PEOPLE_F2.item)) continue;
    if (m.data[27] & ((1 << (PEOPLE_ZONES.stick - 8)) | (1 << (PEOPLE_ZONES.suitcase - 8)) | (1 << (PEOPLE_ZONES.walker - 8)))) continue;
    // Heading that way already, roughly.
    if (Math.cos(Math.atan2(ax - a.x, -(az - a.z)) - a.h) < 0.3) continue;
    let clear = true;
    for (let k = 1; k * 0.5 < d && clear; k++) clear = crowdClear(a.x + ((ax - a.x) * k * 0.5) / d, a.z + ((az - a.z) * k * 0.5) / d, 0.3);
    if (clear) return a;
  }
  return null;
}
// Keeps the places about as full as the light has them: on arrival some
// are there already, partway through; later, passers-by come over (or,
// out of sight, newcomers are there).
function crowdPrayers(full) {
  const P = crowdPrayer,
    B = P.burner;
  if (crowdLen(player.x - B.x, player.z - B.z) > PEOPLE_RANGE - 15) return;
  if (full || !P.rnd) P.rnd = random(52711 + mode * 7919);
  const rnd = P.rnd,
    slots = crowdPrayerSlots();
  for (const kind of [4, 5]) {
    const mine = slots.filter((S) => S.kind === kind),
      free = mine.filter((S) => !S.busy || !S.busy.on || S.busy.rite?.S !== S);
    for (const S of free) S.busy = null;
    let busy = mine.length - free.length;
    const want = P.many[kind === 4 ? 'burner' : 'box'][mode];
    for (let tries = 0; busy < want && tries < 4 && free.length; tries++) {
      const S = free.splice(Math.floor(rnd() * free.length), 1)[0],
        d = crowdLen(S.x - player.x, S.z - player.z);
      if (kind === 4 ? !crowdOpen(S.x, S.z) : !crowdBoxPlace(S)) continue;
      if (full) {
        if (d > 2 && crowdRiteStart(rnd, S, null)) busy++;
        continue;
      }
      const a = crowdRiteWho(S);
      if (a) {
        a.members[0].pose = 0;
        if (crowdRiteStart(rnd, S, a)) busy++;
      } else if (d > 40 && (d > 95 || !crowdSeen(S.x, S.z)) && crowdRiteStart(rnd, S, null)) busy++;
    }
  }
}
// At prayer: walk to the place, through the rite, and away again into the
// crowd on the nearest walk.
function crowdRite(a, dt) {
  const R = a.rite,
    m = a.members[0];
  if (!R.path) {
    R.t += dt;
    m.param = R.t;
    a.vt = 0;
    a.v = Math.max(0, a.v - 2 * dt);
    a.h += crowdAngle(R.S.h - a.h) * Math.min(1, dt * 3);
    if (R.t >= R.dur) {
      R.path = crowdRitePath(R.S, true);
      R.i = 0;
      R.out = true;
      m.pose = 0;
      m.param = 0;
      R.S.busy = null;
    }
  } else {
    const [tx, tz] = R.path[R.i],
      dx = tx - a.x,
      dz = tz - a.z,
      d = crowdLen(dx, dz),
      last = R.i === R.path.length - 1,
      onSteps = m.y !== undefined;
    a.vt = Math.min(onSteps ? 0.6 : a.v0, last && !R.out ? 0.25 + d * 1.2 : 9);
    a.v += clamp(a.vt - a.v, -2 * dt, 0.9 * dt);
    // Turning round on the spot first, a step or two.
    const turn = d > 0.05 ? crowdAngle(Math.atan2(dx, -dz) - a.h) : 0;
    if (Math.abs(turn) > 1.2) a.v = Math.min(a.v, 0.3);
    const step = Math.abs(turn) > 1.2 ? 0 : Math.min(d, Math.max(a.v, 0.05) * dt);
    if (d > 1e-3) {
      a.x += (dx / d) * step;
      a.z += (dz / d) * step;
      a.h += clamp(turn, -2.6 * dt, 2.6 * dt);
    }
    a.hs = a.h;
    if (d - step < 0.02) {
      R.i++;
      if (R.i >= R.path.length) {
        if (R.out) return crowdRiteDone(a);
        R.path = null;
        R.t = 0;
        m.pose = R.S.kind;
      }
    }
  }
  m.x = a.x;
  m.z = a.z;
  m.h = a.h;
  m.y = R.S.kind === 5 ? crowdStepY(a.x, a.z) : undefined;
}
// Back into the crowd: onto the nearest walk, going on the way they face,
// or, with none near, gone once nobody is looking.
function crowdRiteDone(a) {
  const m = a.members[0];
  let best = null,
    bd = 4;
  for (const id of crowd.local?.list || []) {
    const e = crowd.edges[id],
      A = crowd.nodes[e.a],
      s = (a.x - A.x) * e.ux + (a.z - A.z) * e.uz,
      o = (a.x - A.x) * e.uz - (a.z - A.z) * e.ux,
      dd = Math.max(0, Math.abs(o) - e.hi) + Math.max(0, -s, s - e.len);
    if (dd < bd && s > 0.5 && s < e.len - 0.5) (bd = dd), (best = id);
  }
  m.y = undefined;
  if (best === null) {
    a.v = a.vt = 0;
    a.rite.path = [[a.x, a.z]];
    a.rite.i = 0;
    if (!crowdSeen(a.x, a.z) || crowdLen(a.x - player.x, a.z - player.z) > 60) crowdDrop(a);
    return;
  }
  const e = crowd.edges[best],
    dir = Math.cos(Math.atan2(e.ux, -e.uz) - a.h) >= 0 ? 1 : -1,
    S = crowd.nodes[dir > 0 ? e.a : e.b],
    ux = e.ux * dir,
    uz = e.uz * dir;
  a.edge = best;
  a.dir = dir;
  a.s = (a.x - S.x) * ux + (a.z - S.z) * uz;
  a.o = (a.x - S.x) * uz - (a.z - S.z) * ux;
  a.ot = e.lo > 0 ? (Math.sign(a.o) || 1) * clamp(Math.abs(a.o), e.lo, e.hi) : clamp(a.o, -e.hi, e.hi);
  a.next = -1;
  a.state = 0;
  a.vt = a.v0;
  a.timer = 20 + (a.seed % 30);
  a.rite = null;
  m.pose = 0;
  m.param = 0;
}
