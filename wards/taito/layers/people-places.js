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
  const tx = C.go ? C.fx : C.wx,
    tz = C.go ? C.fz : C.wz,
    d = Math.hypot(tx - a.x, tz - a.z),
    round = C.go ? crowdRound(a, tx, tz) : null,
    dx = (round ? round[0] : tx) - a.x,
    dz = (round ? round[1] : tz) - a.z,
    dm = Math.hypot(dx, dz);
  if (!C.go && !C.at && d < 0.25) {
    C.at = true;
    if (C.phone && a.members.length === 1) a.members[0].pose = 1;
  }
  const waiting = C.at && !C.go,
    vt = C.go ? a.v0 * (light === 0 ? 1.05 : 1.3) : waiting ? 0 : Math.min(a.v0, 0.25 + d * 1.2);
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
      if (C.stuck > 3) crowdCrossEnd(a, C.go ? C.after : 1 - C.after);
      return;
    }
    a.x = nx;
    a.z = nz;
  }
  if (C.go && d < 0.35) crowdCrossEnd(a, C.after);
}
// A car stopped on the stripes in the way to the far kerb: where to make for
// to step round its nearer end, along its side and then across in front of
// or behind it, or null. Reads the traffic's cars (traffic-cars.js) and
// changes nothing there; a car waits while someone is in its way.
function crowdRound(a, tx, tz) {
  if (typeof traffic !== 'object' || !traffic || !Array.isArray(traffic.cars)) return null;
  for (const c of traffic.cars) {
    if (!(c.v < 0.8) || c.bike || (a.x - c.x) ** 2 + (a.z - c.z) ** 2 > 81) continue;
    const L = c.len / 2 + 0.55,
      W = c.hw + 0.5,
      pu = (a.x - c.x) * c.hx + (a.z - c.z) * c.hz,
      pw = (a.z - c.z) * c.hx - (a.x - c.x) * c.hz,
      qu = (tx - c.x) * c.hx + (tz - c.z) * c.hz,
      qw = (tz - c.z) * c.hx - (tx - c.x) * c.hz;
    if (Math.abs(qw) < W) continue;
    // Does the straight way, within the next 6 m, cross the car's footprint?
    const du = qu - pu,
      dw = qw - pw,
      len = Math.hypot(du, dw);
    let t0 = 0,
      t1 = Math.min(1, 6 / Math.max(len, 1e-3));
    for (const [p, q] of [[-du, pu + L], [du, L - pu], [-dw, pw + W], [dw, W - pw]]) {
      if (Math.abs(p) < 1e-9) {
        if (q < 0) t0 = 2;
      } else if (p < 0) t0 = Math.max(t0, q / p);
      else t1 = Math.min(t1, q / p);
    }
    if (t0 > t1) continue;
    // Beside the car, to its nearer corner (or straight out along it); past
    // its end, across.
    const su = pu + 0.3 * du >= 0 ? 1 : -1,
      u = su * (L + 0.15),
      w = Math.abs(pu) >= L ? qw : Math.abs(pw) > W ? Math.sign(pw) * W : pw;
    return [c.x + c.hx * u - c.hz * w, c.z + c.hz * u + c.hx * w];
  }
  return null;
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
        add([-0.5, 0.5].map((t) => (side > 0 ? crowdSeatAt(ox, oz, a - PI / 2, -(2.6 + t), 0.1, 0.64) : crowdSeatAt(ox, oz, a + PI / 2, 2.6 + t, 0.1, 0.64))));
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
      on: true, agent, i, kind, phase: rnd(), speed: 0, x: p.x, z: p.z, h: p.h, pose: 3, param: rnd() < 0.35 ? 1 : 0,
      lat: 0, fore: 0, turn: 0, kimono: !!(m.data[4] & (1 << PEOPLE_ZONES.obi)),
    });
    agent.members.push(m);
  }
  S.busy = agent;
  return true;
}
// Seated: the time runs; when it is up they go while nobody is looking.
function crowdSit(a, dt) {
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
    if (pts.some(([x, z]) => Math.hypot(x - player.x, z - player.z) < 5 || Math.hypot(x - player.x, z - player.z) > 90 || !crowdOpen(x, z, 0.3))) continue;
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
