// Junctions for the road kit: the arms of each mapped junction, the radius
// their kerbs turn the corner with, and where crossings and stop lines sit.
// Planned lazily per map vertex from the road data alone, so every sector
// draws the same corners whichever of them loads first. road() lays the
// asphalt through roadsAsphalt(), which also fills each rounded corner and
// sweeps its kerb or gutter; streets-edge.js trims the straight kerbs to
// meet them and lowers them at the crossings that roads-paint.js marks.
const roadsJunctions = new Map(),
  roadsWalk = 1.68; // pavement width beside roads of rank 2 and up

function roadsHash(x, z, salt = 0) {
  let h = Math.imul(Math.round(x * 10) | 0, 73856093) ^ Math.imul(Math.round(z * 10) | 0, 19349663) ^ Math.imul(salt + 1, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function roadsSeed(a, b, c, d) {
  return Math.floor(roadsHash(a + c, b + d, 7) * 251);
}
// The arms leaving the map vertex at key, widest first among any that leave
// together, sorted round by angle; each knows its far vertex.
const roadsArmCache = new Map();
function roadsArms(key) {
  if (roadsArmCache.has(key)) return roadsArmCache.get(key);
  let out = null;
  const here = kerb.vertices.get(key);
  if (here) {
    const [row0, , i0] = here[0],
      V = [data.roads[row0][i0 + 1], data.roads[row0][i0 + 2]];
    let arms = [];
    for (const [row, k, i] of here) {
      const p = data.roads[row];
      for (const j of [i - 2, i + 2]) {
        if (j < 0 || j + 2 >= p.length) continue;
        const x = p[j + 1] - V[0],
          z = p[j + 2] - V[1],
          len = Math.hypot(x, z);
        if (len < 0.3) continue;
        arms.push({ k, h: widths[k] / 2, walk: k >= 2 ? roadsWalk : 0, dx: x / len, dz: z / len, len, ang: Math.atan2(z, x), to: [p[j + 1], p[j + 2]] });
      }
    }
    // Mapped roads that overlap: keep the wider of two arms leaving together.
    const close = (A, B) => Math.abs(((A.ang - B.ang + 3 * PI) % (2 * PI)) - PI) < 0.12;
    arms = arms.filter((A, n) => !arms.some((B, m) => m !== n && close(A, B) && (B.k > A.k || (B.k === A.k && m < n))));
    arms.sort((A, B) => A.ang - B.ang);
    out = { V, arms };
  }
  roadsArmCache.set(key, out);
  return out;
}
// Follows a road from vertex V along arm A through bends of the same rank
// until a junction, an end or 90 m: [metres, ends at a junction].
function roadsFollow(V, A, cap = 90) {
  let d = A.len,
    dx = A.dx,
    dz = A.dz,
    at = A.to;
  while (d < cap) {
    const next = roadsArms(kerbKey(...at));
    if (!next || next.arms.length !== 2) return [d, !!next && next.arms.length > 2];
    const on = next.arms.find((B) => B.dx * -dx + B.dz * -dz < 0.98);
    if (!on || on.k !== A.k || on.dx * dx + on.dz * dz < 0.9) return [d, false];
    d += on.len;
    (dx = on.dx), (dz = on.dz), (at = on.to);
  }
  return [d, false];
}
// The plan at the map vertex nearest (u, v), or null where fewer than two
// arms meet or the ground is a plaza or the temple way.
function roadsJunction(u, v) {
  if (!kerb.ready) return null;
  const key = kerbKey(u, v);
  let plan = roadsJunctions.get(key);
  if (plan === undefined) {
    plan = roadsPlan(key);
    roadsJunctions.set(key, plan);
  }
  return plan;
}
function roadsPlan(key) {
  const found = roadsArms(key);
  if (!found || found.arms.length < 2) return null;
  const { V } = found;
  if (pavedPath(...V) || pedestrianStreet(...V)) return null;
  // Copies, so the arm records kept for following roads stay plain.
  const arms = found.arms.map((A) => ({ ...A })),
    plan = { V, arms, corners: [] },
    n = arms.length,
    m = Math.max(...arms.map((A) => A.h));
  for (const A of arms) {
    const [reach, junction] = n > 2 ? roadsFollow(V, A) : [A.len, false];
    // How far out this junction's marks may reach along the arm.
    A.room = junction ? reach * 0.5 : reach - 2;
    A.reach = reach;
  }
  for (let j = 0; j < n; j++) {
    const A = arms[j],
      B = arms[(j + 1) % n];
    let th = B.ang - A.ang;
    if (th <= 1e-6) th += 2 * PI;
    // A bend of one road: the kerbs on the inside mitre to meet; on the
    // outside they turn round the vertex on an arc (roadsArcDraw).
    if (n === 2) {
      if (A.k === B.k && th > PI + 0.02) {
        A.trimL = B.trimR = 0;
        A.arcL = { A, B, th };
        continue;
      }
      const t = A.k === B.k && Math.abs(Math.sin(th)) > 0.05 ? clamp(A.h / Math.tan(th / 2), 0, 3) : 0,
        fits = t * 2 + 1 < Math.min(A.len, B.len);
      A.trimL = B.trimR = fits ? t : 0;
      continue;
    }
    const corner = roadsCorner(V, A, B, th);
    A.cornerL = B.cornerR = corner;
    plan.corners.push(corner);
    if (corner?.type === 'open' && A.k === B.k && th > PI + 0.02) A.arcL = { A, B, th };
    if (corner) {
      A.trimL = corner.tA + (corner.L || 0);
      B.trimR = corner.tB + (corner.L || 0);
    } else A.trimL = B.trimR = null;
  }
  // Where no corner could be planned, stop short as streets-edge.js always did.
  for (const A of arms) {
    const old = A.walk ? clamp(m + 1.9, 2.5, 9) : m + 0.25;
    if (A.trimL === null) A.trimL = old;
    if (A.trimR === null) A.trimR = old;
  }
  if (n > 2) roadsCrossings(plan);
  return plan;
}
// The corner between arm A and the next arm B, th radians round from A.
function roadsCorner(V, A, B, th) {
  if (th >= PI - 0.3) {
    // A straight run past the junction: the kerbs meet without a corner.
    const s = Math.sin(th),
      tA = th < PI ? clamp((B.h + A.h * Math.cos(th)) / s, 0, 3) : 0,
      tB = th < PI ? clamp((A.h + B.h * Math.cos(th)) / s, 0, 3) : 0;
    return { type: 'open', tA, tB, A, B };
  }
  if (th < 0.15) return null;
  const s = Math.sin(th),
    co = Math.cos(th),
    tA = (B.h + A.h * co) / s,
    tB = (A.h + B.h * co) / s;
  if (tA < 0.4 || tB < 0.4) return null;
  const C = [V[0] + A.dx * tA - A.dz * A.h, V[1] + A.dz * tA + A.dx * A.h];
  if (kerbWet(...C)) return null;
  // Too sharp a fork, or too little road, to round: the kerbs meet in a
  // point where the two road edges cross.
  const mitre = tA < Math.min(A.reach, 40) && tB < Math.min(B.reach, 40) ? { type: 'mitre', tA, tB, C, A, B, slope: Math.tan(th / 2) } : null;
  if (th < 0.5) return mitre;
  const half = Math.sin(th / 2),
    tanHalf = Math.tan(th / 2);
  let R, kind;
  if (A.walk && B.walk) {
    // Pavements both ways: a kerb on a radius that stays within them.
    R = Math.min(Math.max(A.k, B.k) >= 3 ? 3 : 2, (0.85 * roadsWalk) / (1 - half));
    kind = 'kerb';
  } else if (A.walk || B.walk) {
    // A lane joining a road with a pavement: the kerb ramps down round the
    // mouth and ends where the pavement does.
    R = Math.min(1.4, (1.45 * tanHalf) / s);
    kind = 'ramp';
  } else {
    R = A.k + B.k >= 2 ? 1.5 : 1;
    kind = 'gutter';
  }
  // Leave each arm a straight run of at least a metre.
  R = Math.min(R, (A.room - tA - 1) * tanHalf, (B.room - tB - 1) * tanHalf);
  const bx = A.dx + B.dx,
    bz = A.dz + B.dz,
    bl = Math.hypot(bx, bz);
  const fillet = (r) => {
    const L = r / tanHalf,
      O = [C[0] + (bx / bl) * (r / half), C[1] + (bz / bl) * (r / half)],
      TA = [C[0] + A.dx * L, C[1] + A.dz * L],
      TB = [C[0] + B.dx * L, C[1] + B.dz * L],
      phiA = Math.atan2(TA[1] - O[1], TA[0] - O[0]),
      phiB = Math.atan2(TB[1] - O[1], TB[0] - O[0]),
      delta = ((phiB - phiA + 3 * PI) % (2 * PI)) - PI,
      M = [O[0] - (bx / bl) * r, O[1] - (bz / bl) * r];
    return { type: 'round', kind, R: r, L, tA, tB, C, O, TA, TB, phiA, delta, M, A, B, y: -0.014 + Math.max(A.k, B.k) * 0.003 };
  };
  // Lots built right up to a lane corner keep it square.
  for (let tries = 0; tries < 2 && R >= 0.5; tries++) {
    const f = fillet(R);
    if (kind !== 'gutter' || !(kerbBuilt(...f.M) || kerbBuilt(...C, 0.2))) return f;
    R *= 0.5;
  }
  return kind === 'gutter' ? null : mitre;
}
// Crossings on the arms of junctions of two or more roads with pavements,
// set back past the corner, with a stop line on the approach side; lanes
// and minor roads get a stop position for the oil and tyre wear.
function roadsCrossings(plan) {
  const { V, arms } = plan,
    main = arms.filter((A) => A.k >= 2),
    straight = main.length === 2 && main[0].dx * main[1].dx + main[0].dz * main[1].dz < -0.85,
    // A main road running past lanes is crossed on one side at some of them.
    past = straight && Math.min(main[0].k, main[1].k) >= 3 && roadsHash(V[0], V[1], 8) < 0.5 ? main[roadsHash(V[0], V[1], 10) < 0.5 ? 0 : 1] : null;
  for (const A of arms) {
    const top = Math.max(...arms.filter((B) => B !== A).map((B) => B.k)),
      edge = Math.max(A.trimL, A.trimR),
      // Across a fork the crossing may start inside the shared road; its
      // stripes stop at the line halfway between the two arms.
      forkL = A.cornerL?.type === 'mitre',
      forkR = A.cornerR?.type === 'mitre',
      clear = forkL && forkR ? Math.min(A.trimL, A.trimR) : forkL ? A.trimR : forkR ? A.trimL : edge;
    A.queue = 0;
    if (A.k >= 2 && main.length >= 2 && (!straight || A === past) && !(A.k === 2 && roadsHash(V[0] + A.dx, V[1] + A.dz, 3) < 0.2)) {
      const d0 = Math.max(clear, 1) + 0.5,
        wide = A.k >= 3 ? 4 : 3;
      if (d0 + wide + 2.6 <= A.room) {
        A.cross = [d0, d0 + wide];
        A.stop = d0 + wide + 2;
        A.queue = A.stop + 0.45;
        continue;
      }
    }
    if (top > A.k && edge + 2 <= A.room) {
      // A minor road meeting a bigger one stops at its kerb line.
      const reach = A.k >= 2 ? edge + 1 : Math.max(...arms.filter((B) => B !== A).map((B) => B.h + B.walk)) + 0.6;
      if (A.k >= 2) A.stop = reach;
      A.queue = reach + 0.45;
    }
  }
}
// What shapes a segment's end at map vertex (u, v), the segment running
// away from it in direction (dx, dz): the arm of the junction there, or of
// one up to 60 m behind a bend, with distances (trims, crossing, stop line,
// queue) measured from this end. own is set on the junction's own segment of
// that arm (its rank matching), the one that draws the corner fill.
const roadsEnds = new Map();
// The arm of a plan leaving in direction (x, z), if one does.
function roadsPick(plan, x, z) {
  let best = null,
    dot = 0.99;
  for (const A of plan?.arms || []) {
    const t = A.dx * x + A.dz * z;
    if (t > dot) (dot = t), (best = A);
  }
  return best;
}
function roadsEnd(u, v, dx, dz, k) {
  if (!kerb.ready) return null;
  const key = kerbKey(u, v) + ':' + Math.round(dx * 1e3) + ',' + Math.round(dz * 1e3) + ':' + k;
  if (roadsEnds.has(key)) return roadsEnds.get(key);
  let out = null;
  const pick = roadsPick;
  const here = roadsJunction(u, v),
    arm = pick(here, dx, dz);
  if (here && arm && here.arms.length > 2) out = roadsShift(here, arm, 0, arm.k === k);
  else if (here && arm) {
    // A bend: its own mitre, unless a junction just behind reaches past it.
    out = { plan: here, arm, D: 0, trimL: arm.trimL, trimR: arm.trimR, queue: 0 };
    const back = roadsArms(kerbKey(u, v))?.arms.find((B) => B.dx * dx + B.dz * dz < -0.9);
    if (back && back.k === arm.k) {
      let d = back.len,
        bx = back.dx,
        bz = back.dz,
        at = back.to;
      while (d < 60) {
        const next = roadsArms(kerbKey(...at));
        if (!next) break;
        if (next.arms.length > 2) {
          const J = roadsJunction(...at),
            A = pick(J, -bx, -bz);
          if (A && A.k === arm.k) {
            const far = roadsShift(J, A, d, false);
            far.trimL = Math.max(far.trimL, arm.trimL);
            far.trimR = Math.max(far.trimR, arm.trimR);
            out = far;
          }
          break;
        }
        const on = next.arms.length === 2 && next.arms.find((B) => B.dx * -bx + B.dz * -bz < 0.98);
        if (!on || on.k !== arm.k || on.dx * bx + on.dz * bz < 0.9) break;
        d += on.len;
        (bx = on.dx), (bz = on.dz), (at = on.to);
      }
    }
  }
  roadsEnds.set(key, out);
  return out;
}
// A junction arm's distances as seen from D metres along it.
function roadsShift(plan, A, D, own) {
  const less = (t) => (t === undefined || t === null ? null : t - D),
    trimL = A.trimL - D,
    trimR = A.trimR - D;
  return {
    plan,
    arm: A,
    D,
    own,
    trimL,
    trimR,
    cornerL: trimL > 0 ? A.cornerL : null,
    cornerR: trimR > 0 ? A.cornerR : null,
    cross: A.cross && A.cross[1] - D > 0 ? [A.cross[0] - D, A.cross[1] - D] : null,
    stop: less(A.stop),
    queue: A.queue ? A.queue - D : 0,
    room: A.room - D,
  };
}
// The crossings of the map segment (a, b)-(c, d) of rank k, as [x0, x1]
// spans along it measured from its middle.
function roadsCrossSpans(a, b, c, d, k) {
  const len = Math.hypot(c - a, d - b),
    dx = (c - a) / len,
    dz = (d - b) / len,
    s = roadsEnd(a, b, dx, dz, k),
    e = roadsEnd(c, d, -dx, -dz, k),
    out = [],
    // Each crossing belongs to the segment holding its middle.
    mine = (q) => q && (q[0] + q[1]) / 2 >= 0 && (q[0] + q[1]) / 2 < len;
  if (mine(s?.cross)) out.push([-len / 2 + s.cross[0], -len / 2 + s.cross[1]]);
  if (mine(e?.cross)) out.push([len / 2 - e.cross[1], len / 2 - e.cross[0]]);
  return out;
}
// The mapped road a segment belongs to, and how far along it the segment
// starts and which way it runs, so dashes keep their step round bends and
// a road keeps one style of centre line: [row, metres, +1 or -1] or null.
const roadsRowCache = new Map();
function roadsRow(a, b, c, d) {
  const A = kerb.vertices.get(kerbKey(a, b)),
    C = kerb.vertices.get(kerbKey(c, d));
  for (const [row, , i] of A || [])
    for (const [other, , j] of C || []) {
      if (row !== other || Math.abs(i - j) !== 2) continue;
      if (!roadsRowCache.has(row)) {
        const p = data.roads[row],
          sum = [0];
        for (let q = 3; q < p.length; q += 2) sum.push(sum[sum.length - 1] + Math.hypot(p[q] - p[q - 2], p[q + 1] - p[q - 1]));
        roadsRowCache.set(row, sum);
      }
      return [row, roadsRowCache.get(row)[i / 2], j > i ? 1 : -1];
    }
  return null;
}
// Lays a segment's asphalt in the current segment frame. Its texture
// coordinates are road()'s; the vertex colours carry, for the asphalt shader,
// the metres behind each end's stop line (red from the start, green from the
// end) and a seed per segment (blue). Rounded corners owned by this segment
// follow.
function roadsAsphalt(a, b, c, d, k, len, w, y) {
  const dx = (c - a) / len,
    dz = (d - b) / len,
    start = roadsEnd(a, b, dx, dz, k),
    end = roadsEnd(c, d, -dx, -dz, k),
    // Along a mapped road the texture runs on from segment to segment, so
    // its resurfaced stretches, cuts and covers carry on round the bends.
    row = roadsRow(a, b, c, d),
    seed = row ? row[0] % 251 : roadsSeed(a, b, c, d),
    off = row && row[2] > 0 ? row[1] : 0,
    qs = start?.queue || 1000,
    qe = end?.queue || 1000,
    g = buf('worn_asphalt'),
    n = g.p.length / 3;
  for (const [x, z] of [[-len / 2 - 0.25, w / 2], [len / 2 + 0.25, w / 2], [len / 2 + 0.25, -w / 2], [-len / 2 - 0.25, -w / 2]]) {
    const s = x + len / 2;
    g.p.push(...pos(x, y, z));
    g.c.push(s - qs, len - s - qe, seed);
    g.u.push((off + s + 0.25) / 6, 16 * k - z / 6);
  }
  g.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
  if (pedestrianStreet(a, b)) return;
  // The corner on the arm's left (+90 degrees round): local +z at the start,
  // local -z at the end.
  for (const e of [start, end])
    if (e?.own && e.cornerL?.type === 'round') roadsCornerDraw(e.cornerL, len, k, seed, off);
  // The outside of a bend, or of a road running on past a junction.
  for (const [u, v, x, z] of [[a, b, dx, dz], [c, d, -dx, -dz]]) {
    const P = roadsJunction(u, v),
      A = roadsPick(P, x, z);
    if (A?.arcL && A.k === k) roadsArcDraw(P.V, A.arcL, len, k, seed, y, off);
  }
}
// The asphalt, pavement, kerb or gutter and apron turned round the vertex V
// on the outside of a bend: from arm A's left edge to the next arm's right.
function roadsArcDraw(V, arc, len, k, seed, y, off) {
  const { A, th } = arc,
    h = A.h,
    turn = th - PI,
    steps = Math.max(1, Math.ceil(turn / 0.2)),
    at = (i, r) => {
      const phi = A.ang + PI / 2 + (turn * i) / steps;
      return [V[0] + r * Math.cos(phi), V[1] + r * Math.sin(phi)];
    },
    [mx, mz] = world(0, 0),
    fx = frame[2],
    fz = frame[3],
    fan = (key, r, yy, vert) => {
      const g = buf(key),
        n = g.p.length / 3;
      vert(g, V, yy);
      for (let i = 0; i <= steps; i++) vert(g, at(i, r), yy);
      for (let i = 0; i < steps; i++) g.i.push(n, n + i + 2, n + i + 1);
    };
  // Just under the two segments' own asphalt, which it meets.
  fan('worn_asphalt', h + 0.005, y - 0.001, (g, [x, z], yy) => {
    const lx = (x - mx) * fx + (z - mz) * fz,
      lz = -(x - mx) * fz + (z - mz) * fx;
    g.p.push(x, yy, z);
    g.c.push(-1000, -1000, seed);
    g.u.push((off + lx + len / 2 + 0.25) / 6, 16 * k - lz / 6);
  });
  const ring = (P, tints) => {
    for (let i = 0; i < steps; i++)
      for (let j = 0; j + 1 < P.length; j++) {
        const [ra, ya] = P[j],
          [rb, yb] = P[j + 1],
          p0 = at(i, ra),
          p1 = at(i + 1, ra),
          p2 = at(i + 1, rb),
          p3 = at(i, rb);
        quad([p0[0], ya, p0[1]], [p1[0], ya, p1[1]], [p2[0], yb, p2[1]], [p3[0], yb, p3[1]], tints[j]);
      }
  };
  const K = edgeKerbTint;
  if (k < 2) return ring(edgeGutterProfile(2 * h, y), [edgeApronTint, K, K, K, K]);
  // The pavement's tint, a shade greener: pavingShader knows it has no
  // across coordinate for the grime along its edges.
  const col = color(0xc3c1be);
  fan('paving', h + 1.66, -0.0225, (g, [x, z], yy) => {
    g.p.push(x, yy, z);
    g.c.push(col.r, col.g, col.b);
    g.u.push(x / 4, z / 4);
  });
  ring(edgeKerbProfile(2 * h, y), [K, K, K, K]);
  ring([[h - 0.26, y + 0.02], [h + 0.006, y + 0.02]], [edgeApronTint]);
}
// Points round a rounded corner: step i of n at radius r from its centre.
// Steps keep the chords within 2.5 cm of the arc.
function roadsCornerSteps(f) {
  return Math.max(2, Math.ceil(Math.abs(f.delta) / Math.sqrt(0.2 / f.R)));
}
function roadsCornerAt(f, n, i, r) {
  const phi = f.phiA + (f.delta * i) / n;
  return [f.O[0] + r * Math.cos(phi), f.O[1] + r * Math.sin(phi)];
}
// The asphalt fill of one rounded corner, in world space, for the city
// layer. Texture coordinates continue the current segment's, which start
// off metres along its mapped road.
function roadsCornerDraw(f, len, k, seed, off) {
  const { R, C, TA, TB } = f,
    steps = roadsCornerSteps(f),
    at = (i, r) => roadsCornerAt(f, steps, i, r),
    [mx, mz] = world(0, 0),
    fx = frame[2],
    fz = frame[3],
    g = buf('worn_asphalt'),
    vert = ([x, z]) => {
      const lx = (x - mx) * fx + (z - mz) * fz,
        lz = -(x - mx) * fz + (z - mz) * fx;
      g.p.push(x, f.y, z);
      g.c.push(-1000, -1000, seed);
      g.u.push((off + lx + len / 2 + 0.25) / 6, 16 * k - lz / 6);
    };
  const n = g.p.length / 3,
    // Wind the fan to face up, as road() winds its quads.
    up = (TA[1] - C[1]) * (TB[0] - C[0]) - (TA[0] - C[0]) * (TB[1] - C[1]) > 0;
  vert(C);
  vert(TA);
  for (let i = 1; i < steps; i++) vert(at(i, R));
  vert(TB);
  for (let i = 0; i < steps; i++) g.i.push(n, up ? n + i + 1 : n + i + 2, up ? n + i + 2 : n + i + 1);
}
// The kerb or gutter and apron round a rounded corner, for the detail layer
// (streets-edge.js): far off, the fill's edge against the pavement reads
// as the corner without them.
function roadsCornerKerb(f) {
  const { R } = f,
    steps = roadsCornerSteps(f),
    at = (i, r) => roadsCornerAt(f, steps, i, r),
    // The pavement lies towards the centre.
    y = f.y - 0.003,
    sweep = (P, tints) => {
      for (let i = 0; i < steps; i++)
        for (let j = 0; j + 1 < P.length; j++) {
          const [oa, ya] = P[j],
            [ob, yb] = P[j + 1],
            p0 = at(i, R - oa),
            p1 = at(i + 1, R - oa),
            p2 = at(i + 1, R - ob),
            p3 = at(i, R - ob);
          quad([p0[0], ya, p0[1]], [p1[0], ya, p1[1]], [p2[0], yb, p2[1]], [p3[0], yb, p3[1]], tints[j]);
        }
    },
    K = edgeKerbTint,
    top = f.kind === 'ramp' ? y + 0.035 : 0.13;
  if (f.kind === 'gutter') sweep(edgeGutterProfile(0, y), [edgeApronTint, K, K, K, K]);
  else {
    sweep([[0.005, y - 0.012], [0.005, top - 0.03], [0.035, top], [0.2, top], [0.24, -0.03]], [K, K, K, K]);
    sweep([[-0.26, y + 0.02], [0.006, y + 0.02]], [edgeApronTint]);
  }
}
