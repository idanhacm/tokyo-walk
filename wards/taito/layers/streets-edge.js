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
// The run of the kerb or gutter along the current segment frame.
function edgeRun(len, k) {
  const lane = k < 2,
    x0 = -len / 2 + edgeTrim(...world(-len / 2, 0), lane),
    x1 = len / 2 - edgeTrim(...world(len / 2, 0), lane);
  return x1 - x0 > 1 ? [x0, x1] : null;
}
// A profile swept along x from x0 to x1 on side s: [across, height] points.
function edgeSweep(x0, x1, s, P, tints) {
  for (let i = 0; i + 1 < P.length; i++) {
    const [za, ya] = P[i],
      [zb, yb] = P[i + 1];
    quad(pos(x0, ya, s * za), pos(x1, ya, s * za), pos(x1, yb, s * zb), pos(x0, yb, s * zb), tints[i]);
  }
}
function edgeKerbProfile(w, y) {
  const h = w / 2;
  return [
    [h + 0.005, y - 0.012],
    [h + 0.005, 0.1],
    [h + 0.035, 0.13],
    [h + 0.2, 0.13],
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
  const run = edgeRun(len, k);
  if (!run) return;
  const [x0, x1] = run,
    T = edgeKerbTint;
  for (const s of [-1, 1]) {
    if (k >= 2) {
      const P = edgeKerbProfile(w, y);
      edgeSweep(x0, x1, s, P, [T, T, T, T]);
      for (const x of [x0, x1]) quad(pos(x, P[0][1], s * P[0][0]), pos(x, P[1][1], s * P[1][0]), pos(x, P[3][1], s * P[3][0]), pos(x, P[4][1], s * P[4][0]), T);
      edgeSweep(x0, x1, s, [[w / 2 - 0.26, y + 0.02], [w / 2 + 0.006, y + 0.02]], [edgeApronTint]);
    } else {
      const P = edgeGutterProfile(w, y);
      edgeSweep(x0, x1, s, P, [edgeApronTint, T, T, T, T]);
      for (const x of [x0, x1]) quad(pos(x, P[1][1], s * P[1][0]), pos(x, P[2][1], s * P[2][0]), pos(x, P[4][1], s * P[4][0]), pos(x, P[5][1], s * P[5][0]), T);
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
      if (len < 6) return;
      const run = edgeRun(len, k);
      if (!run) return;
      const [x0, x1] = run,
        h = w / 2,
        r = random(Math.abs(Math.floor(a * 71 + b * 13)) + 1);
      for (const s of [-1, 1]) {
        if (k >= 2) {
          for (let x = x0 + 1.2; x < x1 - 0.3; x += 1.2)
            quad(pos(x - 0.007, y, s * h), pos(x + 0.007, y, s * h), pos(x + 0.007, 0.1, s * h), pos(x - 0.007, 0.1, s * h), edgeJointTint);
          for (let x = x0 + 3 + r() * 4; x < x1 - 1; x += 12) {
            const z = s * (h - 0.13);
            kerbQuad(pos(x - 0.32, y + 0.026, z - 0.11), pos(x + 0.32, y + 0.026, z - 0.11), pos(x + 0.32, y + 0.026, z + 0.11), pos(x - 0.32, y + 0.026, z + 0.11), 'grate');
          }
        } else {
          for (let x = x0 + 2 + r() * 5; x < x1 - 1; x += 9 + r() * 3) {
            const z = s * (h - 0.25);
            kerbQuad(pos(x - 0.28, y + 0.022, z - 0.15), pos(x + 0.28, y + 0.022, z - 0.15), pos(x + 0.28, y + 0.022, z + 0.15), pos(x - 0.28, y + 0.022, z + 0.15), 'grate');
          }
        }
      }
    });
  }
  edgeExtras(s, true);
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
  // Bollards either side of the zebra crossing that road() paints.
  if (k >= 3 && len > 24)
    for (const s of [-1, 1])
      for (const x of [-len / 2 + 4.15, -len / 2 + 7.85]) {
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
// Registers footprints (city layer) and draws the extras of a sector's
// roads: tall ones in the city layer, small ones in the detail layer.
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
      pole(0, 0, 0, 0.075, 0.82, 0x9ea3a7, 8, 0.07, 'iron');
      pole(0, 0.82, 0, 0.07, 0.05, 0x6f7377, 8, 0.03, 'iron');
      pole(0, 0.6, 0, 0.078, 0.08, 0xf2f1ea, 8);
      pole(0, -0.02, 0, 0.12, 0.04, 0x6f7377, 8, 0.09);
      return;
    case 'transformer': {
      if (detail) return;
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
      if (detail) return;
      // Seat and back slats on two cast legs, facing the road (local +z).
      for (const x of [-0.7, 0.7]) {
        box(x, 0, 0, 0.07, 0.42, 0.48, 0x4a4c4f, 'iron');
        box(x, 0.42, -0.2, 0.07, 0.45, 0.06, 0x4a4c4f, 'iron');
      }
      for (let i = 0; i < 3; i++) box(0, 0.42, -0.16 + i * 0.15, 1.7, 0.035, 0.11, 0x8a6a4a);
      for (let i = 0; i < 2; i++) box(0, 0.58 + i * 0.14, -0.23, 1.7, 0.1, 0.03, 0x8a6a4a);
      return;
  }
}
