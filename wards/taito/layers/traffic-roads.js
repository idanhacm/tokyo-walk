// Moving traffic, part 1: the lane network and the signals. Built lazily
// from the map's roads and the junction plans of roads-junctions.js, so it
// is the same whatever loads first. A link runs from one node (a junction,
// an end, a sharp bend or a change of rank) to the next; each direction of a
// link has lanes kept on the left (Japan drives on the left), offset from the
// centre line and trimmed to the edge of the junction box at either end.
// Turns through a junction box are smooth curves from an incoming lane to an
// outgoing one. traffic-cars.js drives the vehicles on them.
// Lane centres from the road's centre line, inner lane first. Main roads
// keep their kerb lane for parked and loading vehicles (vehicles-fleet.js).
const trafficLaneOffsets = [[], [0.95], [1.75], [1.6], [1.72, 4.75]];
const trafficNet = {
  ready: false,
  nodes: new Map(),
  links: [],
  cells: new Map(),
  paths: new Map(),
  turns: new Map(),
  conflicts: new Map(),
  heads: new Map(),
};
const TRAFFIC_CELL = 64;
// Whether vehicles may drive at (u, v): not the temple way, the park's paths,
// the Ameyoko market lane, open water or outside the ward.
function trafficDriveable(u, v) {
  return (
    inside(u, v, data.border) &&
    !pedestrianStreet(u, v) &&
    !pavedPath(u, v) &&
    !(typeof ameyokoLane === 'function' && ameyokoLane(u, v)) &&
    !kerbWet(u, v)
  );
}
// A vertex where a link must end: anything but a gentle bend of one road.
function trafficBreak(key) {
  const found = roadsArms(key);
  if (!found) return true;
  const { arms } = found;
  if (arms.length !== 2) return true;
  const [A, B] = arms;
  return A.k !== B.k || A.dx * B.dx + A.dz * B.dz > -0.55;
}
function trafficNode(key) {
  let n = trafficNet.nodes.get(key);
  if (!n) {
    const found = roadsArms(key);
    n = { key, V: found ? found.V : null, arms: [], plan: undefined, signal: undefined, box: [], waiting: 0 };
    trafficNet.nodes.set(key, n);
  }
  return n;
}
// Builds every link once. About 30 ms for the whole ward.
function trafficBuild() {
  if (trafficNet.ready) return true;
  if (typeof kerb !== 'object' || !kerb.ready) return false;
  trafficNet.ready = true;
  const seen = new Set(),
    { links, cells } = trafficNet;
  for (const key of kerb.vertices.keys()) {
    if (!trafficBreak(key)) continue;
    const found = roadsArms(key);
    if (!found) continue;
    for (const A of found.arms) {
      const sig = key + '>' + kerbKey(...A.to);
      if (seen.has(sig)) continue;
      const pts = [found.V[0], found.V[1], A.to[0], A.to[1]];
      let at = A.to,
        dx = A.dx,
        dz = A.dz,
        guard = 0;
      while (!trafficBreak(kerbKey(...at)) && guard++ < 4000) {
        const next = roadsArms(kerbKey(...at)),
          on = next.arms.find((B) => B.dx * -dx + B.dz * -dz < 0.98);
        if (!on) break;
        (dx = on.dx), (dz = on.dz), (at = on.to);
        pts.push(at[0], at[1]);
        if (kerbKey(...at) === key) break;
      }
      const n = pts.length;
      seen.add(sig);
      seen.add(kerbKey(pts[n - 2], pts[n - 1]) + '>' + kerbKey(pts[n - 4], pts[n - 3]));
      const cum = [0];
      for (let i = 2; i < n; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
      const len = cum[cum.length - 1];
      if (len < 0.5) continue;
      let drive = A.k >= 1;
      for (let i = 0; drive && i + 2 < n; i += 2) {
        const l = cum[i / 2 + 1] - cum[i / 2],
          steps = Math.max(1, Math.ceil(l / 6));
        for (let j = 0; j <= steps && drive; j++) {
          const f = j / steps;
          if (!trafficDriveable(pts[i] + (pts[i + 2] - pts[i]) * f, pts[i + 1] + (pts[i + 3] - pts[i + 1]) * f)) drive = false;
        }
      }
      const link = { id: links.length, k: A.k, pts, cum, len, from: key, to: kerbKey(pts[n - 2], pts[n - 1]), drive };
      links.push(link);
      const a = trafficNode(link.from),
        b = trafficNode(link.to);
      a.arms.push({ link, dir: 1, dx: A.dx, dz: A.dz, k: A.k });
      const ex = pts[n - 4] - pts[n - 2],
        ez = pts[n - 3] - pts[n - 1],
        el = Math.hypot(ex, ez) || 1;
      b.arms.push({ link, dir: -1, dx: ex / el, dz: ez / el, k: A.k });
      if (!drive) continue;
      for (let i = 0; i + 2 < n; i += 2) {
        const l = cum[i / 2 + 1] - cum[i / 2],
          steps = Math.max(1, Math.ceil(l / 24));
        for (let j = 0; j <= steps; j++) {
          const f = j / steps,
            id = hash(pts[i] + (pts[i + 2] - pts[i]) * f, pts[i + 1] + (pts[i + 3] - pts[i + 1]) * f, TRAFFIC_CELL);
          if (!cells.has(id)) cells.set(id, new Set());
          cells.get(id).add(link);
        }
      }
    }
  }
  return true;
}
// Driveable links with a point within r of (x, z).
function trafficLinksNear(x, z, r) {
  const out = new Set(),
    n = Math.ceil(r / TRAFFIC_CELL);
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) for (const l of trafficNet.cells.get(hash(x + i * TRAFFIC_CELL, z + j * TRAFFIC_CELL, TRAFFIC_CELL)) || []) out.add(l);
  return out;
}
// How far from the node's vertex the arm's lanes reach the junction box: past
// the crossing roads' half widths, measured along the arm.
function trafficBoxEdge(node, arm) {
  const live = node.arms.filter((B) => B.link.drive || B.k >= 2);
  if (live.length <= 1) return 0;
  let e = 0;
  for (const B of node.arms) {
    if (B === arm) continue;
    const sin = Math.abs(arm.dx * B.dz - arm.dz * B.dx);
    if (sin < 0.3) continue;
    e = Math.max(e, (widths[B.k] / 2 + (B.k >= 2 ? 1.3 : 0.6)) / Math.max(sin, 0.5));
  }
  if (node.arms.length === 2) e = Math.min(e, 2.5);
  return Math.min(e, 26);
}
// The junction plan's arm leaving the node in the arm's direction.
function trafficPlanArm(node, arm) {
  if (node.plan === undefined) node.plan = node.arms.length > 2 ? roadsJunction(...node.V) : null;
  return roadsPick(node.plan, arm.dx, arm.dz);
}
// The lane of a link in a direction (+1 from its first vertex), index j.
function trafficPath(link, dir, j) {
  const id = link.id * 8 + (dir > 0 ? 4 : 0) + j;
  let p = trafficNet.paths.get(id);
  if (p) return p;
  const src = link.pts,
    n = src.length / 2,
    P = [];
  for (let i = 0; i < n; i++) {
    const q = dir > 0 ? i : n - 1 - i;
    P.push(src[2 * q], src[2 * q + 1]);
  }
  const off = trafficLaneOffsets[link.k][j],
    startNode = trafficNet.nodes.get(dir > 0 ? link.from : link.to),
    endNode = trafficNet.nodes.get(dir > 0 ? link.to : link.from),
    startArm = startNode.arms.find((A) => A.link === link && A.dir === dir),
    endArm = endNode.arms.find((A) => A.link === link && A.dir === -dir);
  // Offset to the left of the travel direction, mitred at bends.
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1);
    let nx = 0,
      nz = 0;
    for (const [s, e] of [[a, i], [i, b]]) {
      if (s === e) continue;
      const dx = P[2 * e] - P[2 * s],
        dz = P[2 * e + 1] - P[2 * s + 1],
        l = Math.hypot(dx, dz) || 1;
      nx += dz / l;
      nz += -dx / l;
    }
    const l = Math.hypot(nx, nz) || 1;
    let k = 1;
    if (i > 0 && i < n - 1) {
      const dx = P[2 * i] - P[2 * a],
        dz = P[2 * i + 1] - P[2 * a + 1],
        dl = Math.hypot(dx, dz) || 1;
      k = 1 / Math.max(0.5, ((nx / l) * dz) / dl - ((nz / l) * dx) / dl);
    }
    pts.push(P[2 * i] + (nx / l) * off * k, P[2 * i + 1] + (nz / l) * off * k);
  }
  const cum = [0];
  for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
  const full = cum[cum.length - 1];
  let e0 = trafficBoxEdge(startNode, startArm),
    e1 = trafficBoxEdge(endNode, endArm);
  if (e0 + e1 > full - 1) {
    const f = Math.max(0, full - 1) / (e0 + e1 || 1);
    e0 *= f;
    e1 *= f;
  }
  const cut = trafficCut(pts, cum, e0, full - e1);
  p = {
    id, link, dir, j, k: link.k, off,
    pts: cut.pts, cum: cut.cum, len: cut.cum[cut.cum.length - 1],
    startNode, endNode, startArm, endArm,
    box0: e0, box1: e1,
    cars: [],
    stop: null,
  };
  // The stop line (or the stop marking of a minor road), in metres along.
  const plan = endNode.arms.length > 2 ? trafficPlanArm(endNode, endArm) : null;
  if (plan) {
    const at = plan.stop ?? (plan.queue || null);
    if (at !== null && at !== undefined) p.stop = clamp(p.len - Math.max(0, at - e1), 0, p.len);
  }
  if (p.stop === null) p.stop = Math.max(0, p.len - 0.5);
  p.parked = trafficParked(p);
  trafficNet.paths.set(id, p);
  return p;
}
// The part of a polyline from distance a to b.
function trafficCut(pts, cum, a, b) {
  const out = [],
    c = [];
  const at = (s) => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const f = clamp((s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), 0, 1);
    return [pts[2 * i - 2] + (pts[2 * i] - pts[2 * i - 2]) * f, pts[2 * i - 1] + (pts[2 * i + 1] - pts[2 * i - 1]) * f];
  };
  b = Math.max(b, a + 0.5);
  out.push(...at(a));
  for (let i = 1; i < cum.length - 1; i++) if (cum[i] > a + 0.05 && cum[i] < b - 0.05) out.push(pts[2 * i], pts[2 * i + 1]);
  out.push(...at(b));
  c.push(0);
  for (let i = 2; i < out.length; i += 2) c.push(c[c.length - 1] + Math.hypot(out[i] - out[i - 2], out[i + 1] - out[i - 1]));
  return { pts: out, cum: c };
}
// Position and direction at distance s along a path: writes [x, z, dx, dz].
function trafficAt(path, s, out) {
  const { pts, cum } = path;
  let i = 1;
  const n = cum.length;
  if (s <= 0) i = 1;
  else if (s >= cum[n - 1]) i = n - 1;
  else {
    let lo = 1,
      hi = n - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (cum[m] < s) lo = m + 1;
      else hi = m;
    }
    i = lo;
  }
  const l = cum[i] - cum[i - 1] || 1,
    f = (s - cum[i - 1]) / l,
    ax = pts[2 * i - 2],
    az = pts[2 * i - 1],
    dx = (pts[2 * i] - ax) / l,
    dz = (pts[2 * i + 1] - az) / l;
  out[0] = ax + dx * l * f;
  out[1] = az + dz * l * f;
  out[2] = dx;
  out[3] = dz;
  return out;
}
// Where parked cars stand beside a lane: [s0, s1, inner edge from the
// centre line] for the ones on its own side, from the same street plan that
// vehicles-fleet.js parks by (vehiclePlanned), segment by mapped segment.
function trafficParked(p) {
  const out = [];
  if (typeof vehiclePlanned !== 'function' || p.k > 2) return out;
  const L = p.link.pts,
    { pts, cum } = p,
    cars = [];
  for (let i = 2; i < L.length; i += 2) {
    const a = L[i - 2],
      b = L[i - 1],
      c = L[i],
      d = L[i + 1],
      row = roadsRow(a, b, c, d);
    if (!row) continue;
    const k = data.roads[row[0]][0];
    cars.push(...(row[2] > 0 ? vehiclePlanned(a, b, c, d, k) : vehiclePlanned(c, d, a, b, k)));
  }
  for (const car of cars) {
    let best = Infinity,
      bs = 0,
      side = 0;
    for (let i = 1; i < cum.length; i++) {
      const ax = pts[2 * i - 2],
        az = pts[2 * i - 1],
        l = cum[i] - cum[i - 1] || 1,
        dx = (pts[2 * i] - ax) / l,
        dz = (pts[2 * i + 1] - az) / l,
        t = clamp((car.u - ax) * dx + (car.v - az) * dz, 0, l),
        ox = car.u - ax - dx * t,
        oz = car.v - az - dz * t,
        d = Math.hypot(ox, oz);
      // Left of the travel direction is (dz, -dx).
      if (d < best) (best = d), (bs = cum[i - 1] + t), (side = ox * dz - oz * dx);
    }
    const across = side + p.off;
    if (across < 0.2 || across > widths[p.k] / 2 + 0.5) continue;
    out.push([bs - car.len / 2, bs + car.len / 2, across - car.wid / 2]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
// The curve through a node's box from the end of lane a to the start of lane
// b: a cubic from tangent to tangent, as points every metre or so.
function trafficTurn(a, b) {
  const id = a.id + ':' + b.id;
  let t = trafficNet.turns.get(id);
  if (t) return t;
  const n = a.pts.length,
    P0 = [a.pts[n - 2], a.pts[n - 1]],
    t0 = [(a.pts[n - 2] - a.pts[n - 4]) / (a.cum[a.cum.length - 1] - a.cum[a.cum.length - 2] || 1), (a.pts[n - 1] - a.pts[n - 3]) / (a.cum[a.cum.length - 1] - a.cum[a.cum.length - 2] || 1)],
    P3 = [b.pts[0], b.pts[1]],
    t3 = [(b.pts[2] - b.pts[0]) / (b.cum[1] || 1), (b.pts[3] - b.pts[1]) / (b.cum[1] || 1)],
    chord = Math.hypot(P3[0] - P0[0], P3[1] - P0[1]);
  // Handles reach towards where the two lines cross, as a circular arc would.
  const den = t0[0] * t3[1] - t0[1] * t3[0];
  let h0 = chord / 3,
    h3 = chord / 3;
  if (Math.abs(den) > 0.2) {
    const wx = P3[0] - P0[0],
      wz = P3[1] - P0[1],
      u = (wx * t3[1] - wz * t3[0]) / den,
      w = (wx * t0[1] - wz * t0[0]) / den;
    if (u > 0.3 && w > 0.3 && u < chord * 2 && w < chord * 2) {
      h0 = 0.55 * u;
      h3 = 0.55 * w;
    }
  }
  const P1 = [P0[0] + t0[0] * h0, P0[1] + t0[1] * h0],
    P2 = [P3[0] - t3[0] * h3, P3[1] - t3[1] * h3],
    steps = Math.max(4, Math.ceil(chord / 1.2)),
    pts = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps,
      r = 1 - s,
      k0 = r * r * r,
      k1 = 3 * r * r * s,
      k2 = 3 * r * s * s,
      k3 = s * s * s;
    pts.push(k0 * P0[0] + k1 * P1[0] + k2 * P2[0] + k3 * P3[0], k0 * P0[1] + k1 * P1[1] + k2 * P2[1] + k3 * P3[1]);
  }
  const cum = [0];
  for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
  // The tightest radius sets the speed through the turn.
  let curve = 0;
  for (let i = 2; i + 2 < pts.length; i += 2) {
    const ax = pts[i] - pts[i - 2],
      az = pts[i + 1] - pts[i - 1],
      bx = pts[i + 2] - pts[i],
      bz = pts[i + 3] - pts[i + 1],
      la = Math.hypot(ax, az) || 1,
      lb = Math.hypot(bx, bz) || 1,
      turn = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));
    curve = Math.max(curve, turn / ((la + lb) / 2));
  }
  const len = cum[cum.length - 1];
  t = {
    id, from: a, to: b, node: a.endNode, pts, cum, len, cars: [], turn: true,
    // Lateral acceleration of about 2.2 m/s² at the tightest point.
    vmax: curve > 1e-4 ? clamp(Math.sqrt(2.2 / curve), 3.2, 16) : 16,
  };
  trafficNet.turns.set(id, t);
  return t;
}
// Whether two turns through the same box come within reach of each other.
function trafficConflict(A, B) {
  if (A === B) return false;
  if (A.from === B.from) return false;
  const id = A.id < B.id ? A.id + '|' + B.id : B.id + '|' + A.id;
  let c = trafficNet.conflicts.get(id);
  if (c !== undefined) return c;
  c = A.to === B.to;
  const P = A.pts,
    Q = B.pts;
  for (let i = 0; !c && i < P.length; i += 2)
    for (let j = 0; j < Q.length; j += 2)
      if (Math.abs(P[i] - Q[j]) < 3.3 && Math.abs(P[i + 1] - Q[j + 1]) < 3.3 && Math.hypot(P[i] - Q[j], P[i + 1] - Q[j + 1]) < 3.3) {
        c = true;
        break;
      }
  trafficNet.conflicts.set(id, c);
  return c;
}

// Signals. A junction where three or more arms of main roads meet, or where
// road() stands a signal head, cycles between the main axis and the cross
// roads in 60 to 90 s: green, 3 s of yellow, 2 s of red both ways.
function trafficHasHead(node) {
  // road() stands a head 4 m past a vertex on main roads over 21 m long.
  for (const A of node.arms) {
    if (A.k < 3) continue;
    const { link, dir } = A,
      seg = dir > 0 ? Math.hypot(link.pts[2] - link.pts[0], link.pts[3] - link.pts[1]) : Math.hypot(link.pts[link.pts.length - 4] - link.pts[link.pts.length - 2], link.pts[link.pts.length - 3] - link.pts[link.pts.length - 1]);
    if (seg > 21) return true;
  }
  return false;
}
function trafficSignalPlan(node) {
  if (node.signal !== undefined) return node.signal;
  node.signal = null;
  const arms = node.arms;
  if (arms.length < 3) return null;
  const main = arms.filter((A) => A.k >= 2);
  if (main.length < 3 && !(main.length >= 2 && trafficHasHead(node))) return null;
  // The main axis: the straightest pair among the widest arms.
  let best = null,
    score = -Infinity;
  for (let i = 0; i < arms.length; i++)
    for (let j = i + 1; j < arms.length; j++) {
      const A = arms[i],
        B = arms[j],
        s = (A.k + B.k) * 2 - (A.dx * B.dx + A.dz * B.dz) * 3;
      if (s > score) (score = s), (best = [A, B]);
    }
  const al = Math.hypot(best[0].dx - best[1].dx, best[0].dz - best[1].dz) || 1,
    h = roadsHash(node.V[0], node.V[1], 21),
    C = 60 + Math.round(h * 30),
    G0 = Math.round((C - 10) * (0.52 + 0.12 * roadsHash(node.V[0], node.V[1], 22)));
  let plan = { C, G0, G1: C - 10 - G0, offset: roadsHash(node.V[0], node.V[1], 23) * C, ax: (best[0].dx - best[1].dx) / al, az: (best[0].dz - best[1].dz) / al };
  // Signals less than 30 m apart (a wide junction mapped as two) keep one
  // timing and one main axis, as one controller would, so nobody is caught
  // between a green and a red.
  for (const A of arms) {
    if (A.link.len > 30 || !A.link.drive) continue;
    const nb = trafficNet.nodes.get(A.dir > 0 ? A.link.to : A.link.from),
      other = nb && nb !== node ? trafficSignalPlan(nb) : null;
    if (other) {
      plan = { C: other.C, G0: other.G0, G1: other.G1, offset: other.offset, ax: other.ax, az: other.az };
      break;
    }
  }
  plan.group = new Map();
  for (const A of arms) plan.group.set(A, Math.abs(A.dx * plan.ax + A.dz * plan.az) > 0.6 ? 0 : 1);
  node.signal = plan;
  return plan;
}
// The light shown to an arm's group at life time t: 0 green, 1 yellow, 2 red,
// and the seconds left in it. The pair is reused by the next call (callers
// read it at once), so asking every car every tick makes no garbage.
const trafficLightOut = [0, 0];
function trafficLight(sig, g, t) {
  const u = (((t + sig.offset) % sig.C) + sig.C) % sig.C,
    s0 = g ? sig.G0 + 5 : 0,
    G = g ? sig.G1 : sig.G0,
    x = (((u - s0) % sig.C) + sig.C) % sig.C,
    out = trafficLightOut;
  if (x < G) (out[0] = 0), (out[1] = G - x);
  else if (x < G + 3) (out[0] = 1), (out[1] = G + 3 - x);
  else (out[0] = 2), (out[1] = sig.C - x);
  return out;
}
// Called by signals() in src/city.js for each head it stands, in the
// segment's frame: records where its three lamps are and which approach it
// shows its light to.
function trafficSignal(x, z, side) {
  if (!trafficBuild()) return null;
  const [u, v] = world(x, z),
    id = Math.round(u * 10) + ',' + Math.round(v * 10);
  if (trafficNet.heads.has(id)) return null;
  // The traffic it faces drives along the segment away from the vertex 4 m
  // back, side +1 at the segment's start.
  const dx = frame[2] * side,
    dz = frame[3] * side,
    bx = u - dx * 4,
    bz = v - dz * 4;
  let node = null,
    arm = null,
    best = 13;
  for (const l of trafficLinksNear(bx, bz, 20))
    for (const key of [l.from, l.to]) {
      const n = trafficNet.nodes.get(key),
        d = Math.hypot(n.V[0] - bx, n.V[1] - bz);
      if (d >= best) continue;
      const A = n.arms.reduce((p, q) => (q.dx * dx + q.dz * dz > (p ? p.dx * dx + p.dz * dz : 0.8) ? q : p), null);
      if (A) (best = d), (node = n), (arm = A);
    }
  const lamps = [];
  at(x, z, (side * PI) / 2, () => {
    for (let i = -1; i <= 1; i++) lamps.push(pos(-1.86 * side + i * 0.34, 4.435 + 0.12, 0.15 + 0.03));
  });
  const n = lamps[1],
    f = pos(-1.86 * side, 4.555, 1.15);
  trafficNet.heads.set(id, { u, v, node, arm, lamps, face: [f[0] - n[0], f[2] - n[2]], state: -1 });
  if (typeof trafficLamps === 'function') trafficLamps();
  return null;
}
