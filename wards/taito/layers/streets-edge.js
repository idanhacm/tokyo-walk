// Street edges: bevelled kerb stones along pavements, concrete L-shaped
// gutters along lanes without one, steel grates, tree pits, and the small
// fixtures planned lazily per road segment (bollards at crossings, pad-mounted
// transformers, fire-hydrant markers and park benches). The extras only test
// the fixed ward plan (kerbOpen), never each other across segments, so they
// land in the same place whatever order the sectors load in.
const edgeKerbTint = 0xbeb8ac,
  edgeApronTint = 0xc9c1b4,
  edgeJointTint = 0x6a655e;
// How far a kerb or gutter stops short of the end of a segment at (u, v): to
// the corner at a junction, on to the vertex at a bend, just short at an end.
function edgeTrim(u, v, lane) {
  if (!kerb.ready) return lane ? 0.3 : 5;
  const here = kerb.vertices.get(kerbKey(u, v));
  if (!here) return 0.3;
  if (here.length === 1) {
    const [row, , i] = here[0];
    return i === 0 || i === data.roads[row].length - 3 ? 0.3 : 0;
  }
  let m = 0;
  for (const [, r] of here) m = Math.max(m, widths[r] / 2);
  return lane ? m + 0.25 : clamp(m + 1.9, 2.5, 9);
}
// The runs of the kerb or gutter on the two sides of the current segment
// frame, local -z then +z: [x0, x1, ramps, round at x0, round at x1], or
// null where too short. A junction planned by roads-junctions.js trims each
// side to its own corner and lowers the kerb across its crossings and round
// the mouths of lanes; elsewhere the run stops short as before.
function edgeRuns(len, k) {
  const lane = k < 2,
    [ua, va] = world(-len / 2, 0),
    [uc, vc] = world(len / 2, 0),
    plan = typeof roadsEnd === 'function',
    start = plan ? roadsEnd(ua, va, frame[2], frame[3], k) : null,
    end = plan ? roadsEnd(uc, vc, -frame[2], -frame[3], k) : null;
  return [-1, 1].map((s) => {
    // The arm's left is local +z at the start and -z at the end.
    const c0 = start && (s > 0 ? start.cornerL : start.cornerR),
      c1 = end && (s > 0 ? end.cornerR : end.cornerL),
      x0 = -len / 2 + (start ? (s > 0 ? start.trimL : start.trimR) : edgeTrim(ua, va, lane)),
      x1 = len / 2 - (end ? (s > 0 ? end.trimR : end.trimL) : edgeTrim(uc, vc, lane));
    if (x1 - x0 <= 1) return null;
    const r0 = c0?.type === 'round' ? c0 : null,
      r1 = c1?.type === 'round' ? c1 : null,
      ramps = [];
    if (start?.cross) ramps.push([-len / 2 + start.cross[0], -len / 2 + start.cross[1]]);
    if (end?.cross) ramps.push([len / 2 - end.cross[1], len / 2 - end.cross[0]]);
    if (!lane && r0?.kind === 'ramp') ramps.push([x0, x0 + 1.2]);
    if (!lane && r1?.kind === 'ramp') ramps.push([x1 - 1.2, x1]);
    const merged = [];
    for (const [p, q] of ramps
      .map(([p, q]) => [Math.max(p, x0), Math.min(q, x1)])
      .filter(([p, q]) => q - p > 0.2)
      .sort((u, v) => u[0] - v[0]))
      if (merged.length && p <= merged[merged.length - 1][1] + 0.6) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], q);
      else merged.push([p, q]);
    return [x0, x1, merged, r0, r1];
  });
}
// A profile swept along x from x0 to x1 on side s: [across, height] points,
// changing to profile Q by x1 if given.
function edgeSweep(x0, x1, s, P, tints, Q = P) {
  if (x1 - x0 < 0.005) return;
  for (let i = 0; i + 1 < P.length; i++) {
    const [za, ya] = P[i],
      [zb, yb] = P[i + 1],
      [zc, yc] = Q[i],
      [zd, yd] = Q[i + 1];
    quad(pos(x0, ya, s * za), pos(x1, yc, s * zc), pos(x1, yd, s * zd), pos(x0, yb, s * zb), tints[i]);
  }
}
// A kerb stone, or the kerb lowered to a 2 cm lip where a crossing meets it.
function edgeKerbProfile(w, y, low = false) {
  const h = w / 2,
    top = low ? y + 0.035 : 0.13;
  return [
    [h + 0.005, y - 0.012],
    [h + 0.005, top - 0.03],
    [h + 0.035, top],
    [h + 0.2, top],
    [h + 0.24, -0.03],
  ];
}
function edgeGutterProfile(w, y) {
  const h = w / 2;
  return [
    [h - 0.42, y + 0.012],
    [h - 0.07, y + 0.016],
    [h - 0.07, 0.075],
    [h - 0.045, 0.1],
    [h + 0.1, 0.1],
    [h + 0.13, -0.03],
  ];
}
// City layer, from streetDetail: kerbs and the gutter band on roads with
// pavements, L-gutters on lanes.
function edgeStreet(len, w, k, y) {
  const runs = edgeRuns(len, k),
    T = edgeKerbTint,
    TT = [T, T, T, T];
  for (const s of [-1, 1]) {
    const run = runs[s > 0 ? 1 : 0];
    if (!run) continue;
    const [x0, x1, ramps, r0, r1] = run;
    if (k >= 2) {
      const P = edgeKerbProfile(w, y),
        low = edgeKerbProfile(w, y, true);
      // Full height between the crossings, sloping down to a lip across each.
      let x = x0;
      for (const [p, q] of ramps) {
        const a = Math.max(x, p - 0.5),
          b = Math.min(x1, q + 0.5);
        edgeSweep(x, a, s, P, TT);
        edgeSweep(a, p, s, P, TT, low);
        edgeSweep(p, q, s, low, TT);
        edgeSweep(q, b, s, low, TT, P);
        x = b;
      }
      edgeSweep(x, x1, s, P, TT);
      // End faces, except where the kerb carries on round a corner.
      for (const [xe, r] of [[x0, r0], [x1, r1]]) {
        if (r) continue;
        const E = ramps.some(([p, q]) => xe >= p - 0.01 && xe <= q + 0.01) ? low : P;
        quad(pos(xe, E[0][1], s * E[0][0]), pos(xe, E[1][1], s * E[1][0]), pos(xe, E[3][1], s * E[3][0]), pos(xe, E[4][1], s * E[4][0]), T);
      }
      edgeSweep(x0, x1, s, [[w / 2 - 0.26, y + 0.02], [w / 2 + 0.006, y + 0.02]], [edgeApronTint]);
    } else {
      const P = edgeGutterProfile(w, y);
      edgeSweep(x0, x1, s, P, [edgeApronTint, T, T, T, T]);
      for (const [xe, r] of [[x0, r0], [x1, r1]])
        if (r?.kind !== 'gutter') quad(pos(xe, P[1][1], s * P[1][0]), pos(xe, P[2][1], s * P[2][0]), pos(xe, P[4][1], s * P[4][0]), pos(xe, P[5][1], s * P[5][0]), T);
    }
  }
}
// Detail layer: joints between kerb stones and drain grates in the gutters.
function edgeDetail(s) {
  for (let [a, b, c, d, k] of s.roads) {
    if (pavedPath(a, b) || pedestrianStreet(a, b)) continue;
    if (typeof landRoad === 'function') [a, b, c, d] = landRoad(a, b, c, d, k) ?? [a, b, c, d];
    const w = widths[k],
      y = -0.017 + k * 0.003;
    segment(a, b, c, d, (len) => {
      // The kerb round each corner whose fill this segment laid (roadsAsphalt).
      if (typeof roadsCornerKerb === 'function') {
        const dx = (c - a) / len,
          dz = (d - b) / len;
        for (const e of [roadsEnd(a, b, dx, dz, k), roadsEnd(c, d, -dx, -dz, k)])
          if (e?.own && e.cornerL?.type === 'round') roadsCornerKerb(e.cornerL);
      }
      if (len < 6) return;
      const runs = edgeRuns(len, k),
        h = w / 2,
        r = random(Math.abs(Math.floor(a * 71 + b * 13)) + 1);
      for (const s of [-1, 1]) {
        const run = runs[s > 0 ? 1 : 0];
        if (!run) continue;
        const [x0, x1, ramps, r0, r1] = run,
          clear = (x, m) => !ramps.some(([p, q]) => x > p - m && x < q + m),
          // A grate where the gutter starts round each corner.
          corners = [r0 && x0 + 0.55, r1 && x1 - 0.55].filter((x) => x && clear(x, 0.9));
        if (k >= 2) {
          for (let x = x0 + 1.2; x < x1 - 0.3; x += 1.2)
            if (clear(x, 0.5)) quad(pos(x - 0.007, y, s * h), pos(x + 0.007, y, s * h), pos(x + 0.007, 0.1, s * h), pos(x - 0.007, 0.1, s * h), edgeJointTint);
          const grates = [];
          for (let x = x0 + 3 + r() * 4; x < x1 - 1; x += 12) if (clear(x, 0.9) && !corners.some((c) => Math.abs(c - x) < 2)) grates.push(x);
          for (const x of [...grates, ...corners]) {
            const z = s * (h - 0.13);
            kerbQuad(pos(x - 0.32, y + 0.026, z - 0.11), pos(x + 0.32, y + 0.026, z - 0.11), pos(x + 0.32, y + 0.026, z + 0.11), pos(x - 0.32, y + 0.026, z + 0.11), 'grate');
          }
          // Yellow warning blocks behind each lowered kerb, two rows deep.
          for (const [p, q] of ramps) edgeTactile(p + 0.15, q - 0.15, s, h + 0.3, 0.6);
          // Iron lids of water meters, valves and cable pits: small ones
          // between the kerb and the warning strip, larger ones towards
          // the building line.
          if (typeof lotsLid === 'function' && materials.lotKit)
            for (let x = x0 + 3 + r() * 10; x < x1 - 1; x += 8 + r() * 16) {
              const near = r() < 0.35,
                a = near ? 0.15 : r() < 0.6 ? 0.17 : 0.26;
              if (clear(x, 0.6 + a)) lotsLid(x, s * (h + (near ? 0.5 : 1.38)), a, -0.017);
            }
        } else {
          const grates = [];
          for (let x = x0 + 2 + r() * 5; x < x1 - 1; x += 9 + r() * 3) if (!corners.some((c) => Math.abs(c - x) < 2)) grates.push(x);
          for (const x of [...grates, ...corners]) {
            const z = s * (h - 0.25);
            kerbQuad(pos(x - 0.28, y + 0.022, z - 0.15), pos(x + 0.28, y + 0.022, z - 0.15), pos(x + 0.28, y + 0.022, z + 0.15), pos(x - 0.28, y + 0.022, z + 0.15), 'grate');
          }
        }
      }
    });
  }
  edgeExtras(s, true);
}
// Tactile warning blocks (dots) on the pavement from x0 to x1, from z (from
// the centre line, on side s) for a depth d, in 30 cm blocks of two rows.
function edgeTactile(x0, x1, s, z, d) {
  if (x1 - x0 < 0.3) return;
  const n = Math.max(1, Math.round((x1 - x0) / 0.6)),
    step = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * step,
      b = a + step;
    kerbQuad(pos(a, -0.012, s * z), pos(b, -0.012, s * z), pos(b, -0.012, s * (z + d)), pos(a, -0.012, s * (z + d)), 'tactileDots');
  }
}
// A square tree pit with a cast-iron grate and a kerb frame, for trees
// planted in paving (wardTree).
function edgeTreePit(x, z) {
  kerbAtlas();
  at(x, z, 0, () => {
    kerbQuad(pos(-0.62, 0.012, 0.62), pos(0.62, 0.012, 0.62), pos(0.62, 0.012, -0.62), pos(-0.62, 0.012, -0.62), 'treeGrate');
    for (let i = 0; i < 4; i++)
      at(0, 0, (i * PI) / 2, () => box(0, -0.03, 0.68, 1.48, 0.075, 0.12, 0xbdb4a5));
  });
}
// Lazily planned extras per road segment, cached by its end points.
const edgePlans = new Map();
function edgePlan(a, b, c, d, k) {
  const key = a + ',' + b + ',' + c + ',' + d;
  if (edgePlans.has(key)) return edgePlans.get(key);
  const items = [];
  edgePlans.set(key, items);
  const len = Math.hypot(c - a, d - b);
  if (len < 8 || pavedPath(a, b) || pedestrianStreet(a, b)) return items;
  kerbPlan();
  const dx = (c - a) / len,
    dz = (d - b) / len,
    w = widths[k],
    h = w / 2,
    angle = Math.atan2(dz, dx),
    seg = [(a + c) / 2, (b + d) / 2, dx, dz],
    r = random(Math.abs(Math.floor(a * 131 + b * 37)) + 11),
    mine = [],
    free = (u, v, rad) => kerbOpen(u, v, rad) && !mine.some(([x, z, R]) => Math.hypot(x - u, z - v) < rad + R),
    add = (x, z, type, rad, extra = {}) => {
      const [u, v] = furnitureAt(seg, x, z);
      mine.push([u, v, rad]);
      items.push({ u, v, angle: angle + (z > 0 ? PI : 0), type, ...extra });
    };
  const [cu, cv] = furnitureAt(seg, 0, 0);
  if (kerbBanned(cu, cv)) return items;
  // Bollards at the kerb either side of each crossing (roads-paint.js).
  const crossings = typeof roadsCrossSpans === 'function' ? roadsCrossSpans(a, b, c, d, k) : k >= 3 && len > 24 ? [[-len / 2 + 4.5, -len / 2 + 7.5]] : [];
  for (const [p, q] of crossings)
    for (const s of [-1, 1])
      for (const x of [p - 0.35, q + 0.35]) {
        const [u, v] = furnitureAt(seg, x, s * (h + 0.32));
        if (free(u, v, 0.14)) add(x, s * (h + 0.32), 'bollard', 0.14);
      }
  // A pad-mounted transformer at the kerb where the pavement is wide enough
  // to leave 1.3 m clear behind it.
  if (k >= 3 && len > 30)
    for (const s of [-1, 1]) {
      if (r() > 0.32) continue;
      const x = -len / 2 + 10 + r() * (len - 20),
        z = h + 0.62,
        spots = [[x - 0.6, z - 0.3], [x + 0.6, z - 0.3], [x - 0.6, z + 0.3], [x + 0.6, z + 0.3], [x, z]];
      if (!spots.every(([p, q]) => free(...furnitureAt(seg, p, s * q), 0.1))) continue;
      let clear = true;
      for (let q = z + 0.35; q < z + 1.75 && clear; q += 0.2) clear = !kerbBuilt(...furnitureAt(seg, x, s * q), 0.6);
      if (clear) add(x, s * z, 'transformer', 0.75, { green: r() < 0.5, solid: [1.1, 0.55] });
    }
  // A fire-hydrant marker on some blocks.
  if (k >= 1 && len > 20 && r() < 0.3) {
    const s = r() < 0.5 ? -1 : 1,
      x = -len / 2 + 6 + r() * (len - 12),
      z = k >= 2 ? h + 0.22 : h + 0.18,
      [u, v] = furnitureAt(seg, x, s * z);
    if (free(u, v, 0.15) && (k >= 2 || !kerbBuilt(u, v, 0.35))) add(x, s * z, 'hydrant', 0.15, { solid: [0.1, 0.1] });
  }
  // Benches on the verge of a road running past a park.
  if (k >= 2) {
    const park = parks.find(([x, z, A, B]) => {
      const e = ((cu - x) / A) ** 2 + ((cv - z) / B) ** 2;
      return e > 1 && e < 1.3;
    });
    if (park) {
      const [px, pz] = park,
        s = (px - cu) * -dz + (pz - cv) * dx > 0 ? 1 : -1,
        z = h + 2.2;
      for (const x of [-len * 0.2, len * 0.2]) {
        if (len < 20) continue;
        const ok = [[-0.9, -0.3], [0.9, -0.3], [-0.9, 0.35], [0.9, 0.35]].every(([p, q]) => {
          const [u, v] = furnitureAt(seg, x + p, s * (z + q));
          return !kerbBuilt(u, v) && !kerbOnRoad(u, v, -1, 1.5) && !kerbWet(u, v) && inside(u, v, data.border) && !stops.some(([, , X, Z]) => Math.hypot(u - X, v - Z) < 9);
        });
        if (ok) add(x, s * z, 'bench', 1, { solid: [1.7, 0.55] });
      }
    }
  }
  return items;
}
// Registers footprints in the city layer and draws the extras in the detail
// layer, in materials every detail group already has.
function edgeExtras(s, detail) {
  for (const [a, b, c, d, k] of s.roads)
    for (const item of edgePlan(a, b, c, d, k))
      at(item.u, item.v, item.angle, () => {
        if (!detail && registering && item.solid) obstacle(0, 0, ...item.solid);
        if (!detail && registering && item.type === 'bollard') obstacle(0, 0, 0.16, 0.16);
        edgeDraw(item, detail);
      });
}
function edgeDraw(item, detail) {
  switch (item.type) {
    case 'bollard':
      if (!detail) return;
      pole(0, 0, 0, 0.075, 0.82, 0x9ea3a7, 8, 0.07);
      pole(0, 0.82, 0, 0.07, 0.05, 0x6f7377, 8, 0.03);
      pole(0, 0.6, 0, 0.078, 0.08, 0xf2f1ea, 8);
      pole(0, -0.02, 0, 0.12, 0.04, 0x6f7377, 8, 0.09);
      return;
    case 'transformer': {
      if (!detail) return;
      const body = item.green ? 0x7f8b80 : 0xa9aca8;
      box(0, -0.02, 0, 1.18, 0.12, 0.62, 0xbdb4a5);
      box(0, 0.1, 0, 1.06, 1.16, 0.5, body);
      box(0, 1.26, 0, 1.12, 0.05, 0.56, item.green ? 0x6d786e : 0x959894);
      // The louvred doors face the pavement, away from the road (local -z).
      for (const x of [-0.26, 0.26])
        kerbQuad(pos(x + 0.25, 0.2, -0.252), pos(x - 0.25, 0.2, -0.252), pos(x - 0.25, 1.18, -0.252), pos(x + 0.25, 1.18, -0.252), 'vent', 'streetKit', item.green ? white : 0xd4d6d2);
      return;
    }
    case 'hydrant':
      if (!detail) return;
      pole(0, 0, 0, 0.032, 2.45, 0xc8c9c6, 6);
      for (let i = 0; i < 3; i++) pole(0, 0.25 + i * 0.36, 0, 0.034, 0.18, 0xc8211f, 6);
      at(0, 0, PI / 2, () => {
        kerbPanel(0, 1.95, 0.04, 0.42, 0.42, 'hydrant');
        kerbPanel(0, 1.95, -0.04, 0.42, 0.42, 'hydrant');
      });
      box(0, 1.94, 0, 0.44, 0.44, 0.07, 0x9a9da0);
      return;
    case 'bench':
      if (!detail) return;
      // Seat and back slats on two cast legs, facing the road (local +z).
      for (const x of [-0.7, 0.7]) {
        box(x, 0, 0, 0.07, 0.42, 0.48, 0x4a4c4f);
        box(x, 0.42, -0.2, 0.07, 0.45, 0.06, 0x4a4c4f);
      }
      for (let i = 0; i < 3; i++) box(0, 0.42, -0.16 + i * 0.15, 1.7, 0.035, 0.11, 0x8a6a4a);
      for (let i = 0; i < 2; i++) box(0, 0.58 + i * 0.14, -0.23, 1.7, 0.1, 0.03, 0x8a6a4a);
      return;
  }
}
