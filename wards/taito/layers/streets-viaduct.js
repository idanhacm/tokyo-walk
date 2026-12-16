// The elevated railway: a reinforced-concrete rigid-frame viaduct under every
// mapped track, in place of the plain boxes updateCity used to draw. Tracks
// that run within 7.6 m of a parallel track share one deck: the slab reaches
// the midline between them, and only outer edges carry the edge girder,
// cornice, parapet and catenary masts. Bents stand every 12 m of distance
// projected on each track's direction, so parallel tracks line their columns
// and masts up in rows across the deck. Columns keep off roads, pavements,
// buildings, water and shorelines, the Ameyoko market and the map stops;
// where one is left out the deck spans on.
// City layer (railViaduct): deck, girders, parapets, bents, masts, bay infill.
// Detail layer (viaductDetail): wires, ballast, rails, scuppers, drain pipes
// and parapet joints. Plans depend only on map data and the fixed footprint
// snapshot, so they come out the same whatever order sectors load in.
const viaduct = { cells: null, plans: new Map() };
// Tints of their own, so the viaduct's concrete gets the cast finish below
// rather than the shared blotchy 'stone'.
const viaductBay = 12,
  viaductEdge = 2.0,
  viaductConcrete = 0x8a8882,
  viaductPier = 0x898783,
  viaductLight = 0xc9c1b5,
  viaductBlock = 0xc2bbb2,
  viaductSteel = 0x8e9499,
  viaductWire = 0x29282b;
// Cast concrete for the viaduct: smooth faces with faint mottling, the joints
// of 1.8 m × 0.9 m form panels, tie holes and soft rain streaks, painted once
// as one 3.6 m repeat. Called from detailMaterials with the other hooks.
function viaductMaterials() {
  const r = random(0x51ab7e),
    S = 512;
  const map = paint(S, S, (c) => {
    c.fillStyle = '#bdbab3';
    c.fillRect(0, 0, S, S);
    // Broad, low-contrast clouds of the pour, wrapped so the repeat tiles.
    for (let i = 0; i < 70; i++) {
      const x = r() * S,
        y = r() * S,
        rad = 30 + r() * 110,
        dark = r() < 0.55,
        a = 0.025 + r() * 0.045;
      for (const dx of [-S, 0, S])
        for (const dy of [-S, 0, S]) {
          const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
          g.addColorStop(0, dark ? `rgba(70,66,60,${a})` : `rgba(255,252,244,${a})`);
          g.addColorStop(1, 'rgba(128,128,128,0)');
          c.fillStyle = g;
          c.fillRect(x + dx - rad, y + dy - rad, 2 * rad, 2 * rad);
        }
    }
    // Fine pores and grit.
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() < 0.6 ? `rgba(60,58,54,${0.06 + r() * 0.1})` : `rgba(255,255,250,${0.05 + r() * 0.08})`;
      c.fillRect(r() * S, r() * S, 1 + r(), 1 + r());
    }
    // Rain streaks running down from the panel joints.
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(r() * 4) * 128 + (r() - 0.5) * 30,
        top = Math.floor(r() * 4) * 128,
        len = 40 + r() * 150,
        w = 2 + r() * 7,
        g = c.createLinearGradient(0, top, 0, top + len);
      g.addColorStop(0, `rgba(72,70,64,${0.05 + r() * 0.06})`);
      g.addColorStop(1, 'rgba(72,70,64,0)');
      c.fillStyle = g;
      c.fillRect(((x % S) + S) % S, top, w, len);
    }
    // Form panel joints (texture v runs up the face) and tie holes.
    c.fillStyle = 'rgba(70,68,62,.34)';
    for (let x = 0; x < S; x += 256) c.fillRect(x, 0, 2, S);
    for (let y = 0; y < S; y += 128) c.fillRect(0, y, S, 2);
    c.fillStyle = 'rgba(255,255,250,.18)';
    for (let x = 0; x < S; x += 256) c.fillRect(x + 2, 0, 1, S);
    for (let y = 0; y < S; y += 128) c.fillRect(0, y + 2, S, 1);
    for (let x = 64; x < S; x += 128)
      for (let y = 64; y < S; y += 128) {
        c.fillStyle = 'rgba(58,56,52,.5)';
        c.beginPath();
        c.arc(x, y, 3.2, 0, 2 * PI);
        c.fill();
        c.fillStyle = 'rgba(255,255,250,.2)';
        c.fillRect(x - 3, y + 3, 6, 1);
      }
  });
  surface('formwork', map, 0.84, {
    normalMap: textures.concrete_floor_worn_02_nor_gl_1k,
    normalScale: new T.Vector2(0.3, 0.3),
  });
  finishes.set(viaductConcrete, ['formwork', 0xd7d4cd, 3.6]);
  finishes.set(viaductPier, ['formwork', 0xcdcac2, 3.6]);
  finishes.set(viaductLight, ['formwork', 0xe4e1da, 3.6]);
  finishes.set(viaductBlock, ['formwork', 0xd9d1c3, 3.6]);
}
function viaductIndex() {
  if (viaduct.cells) return viaduct.cells;
  const cells = (viaduct.cells = new Map());
  for (const p of data.rail)
    edges(p, (a, b, c, d) => {
      for (let x = Math.floor((Math.min(a, c) - 8) / 16); x <= Math.floor((Math.max(a, c) + 8) / 16); x++)
        for (let z = Math.floor((Math.min(b, d) - 8) / 16); z <= Math.floor((Math.max(b, d) + 8) / 16); z++) {
          const id = x * 10000 + z;
          if (!cells.has(id)) cells.set(id, []);
          cells.get(id).push([a, b, c, d]);
        }
    });
  return cells;
}
// The nearest parallel track on each side of a segment (local -z, +z), or 0.
function viaductSides(a, b, c, d, len) {
  const dx = (c - a) / len,
    dz = (d - b) / len,
    gaps = [0, 0],
    cells = viaductIndex();
  for (const t of [0.15, 0.5, 0.85]) {
    const mx = a + (c - a) * t,
      mz = b + (d - b) * t;
    for (const [A, B, C, D] of cells.get(hash(mx, mz)) || []) {
      if (A === a && B === b && C === c && D === d) continue;
      const l = Math.hypot(C - A, D - B);
      if (l < 0.3) continue;
      const ex = (C - A) / l,
        ez = (D - B) / l;
      if (Math.abs(ex * dx + ez * dz) < 0.93) continue;
      const f = clamp((mx - A) * ex + (mz - B) * ez, 0, l),
        px = A + ex * f - mx,
        pz = B + ez * f - mz,
        across = pz * dx - px * dz,
        g = Math.abs(across);
      if (Math.abs(px * dx + pz * dz) > 2 || g < 1.3 || g > 7.6) continue;
      const k = across > 0 ? 1 : 0;
      if (!gaps[k] || g < gaps[k]) gaps[k] = g;
    }
  }
  return gaps;
}
// Roads with their pavements, plus a margin.
function viaductOnRoad(u, v, margin) {
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const [a, b, c, d, k] of kerb.roads.get(hash(u + i * 16, v + j * 16)) || []) {
        const t = clamp(((u - a) * (c - a) + (v - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1);
        if (Math.hypot(a + t * (c - a) - u, b + t * (d - b) - v) < widths[k] / 2 + (k >= 2 ? 1.68 : 0) + margin) return true;
      }
  return false;
}
// Ground a column or a bay wall may stand on.
function viaductGround(u, v, road = 0.8, stop = 10) {
  return (
    inside(u, v, data.border) &&
    !stops.some(([, , x, z]) => Math.hypot(u - x, v - z) < stop) &&
    !kerbWet(u, v) &&
    !kerbNearShore(u, v) &&
    !kerbBuilt(u, v, 0.7) &&
    !(typeof marketStreet === 'function' && marketStreet(u, v, marketStreets.ameyoko, 12)) &&
    !viaductOnRoad(u, v, road)
  );
}
function viaductPlan(a, b, c, d) {
  const key = a + ',' + b + ',' + c + ',' + d;
  if (viaduct.plans.has(key)) return viaduct.plans.get(key);
  kerbPlan();
  const len = Math.hypot(c - a, d - b),
    plan = { len, L: viaductEdge, R: viaductEdge, outer: [], bents: [], infill: [], seed: Math.abs(Math.floor(a * 13 + b * 7)) % 1000 };
  viaduct.plans.set(key, plan);
  if (len < 0.3) return plan;
  const dx = (c - a) / len,
    dz = (d - b) / len,
    [gl, gr] = viaductSides(a, b, c, d, len);
  if (gl) plan.L = gl / 2;
  else plan.outer.push(-1);
  if (gr) plan.R = gr / 2;
  else plan.outer.push(1);
  const sA = a * dx + b * dz,
    spot = (x, z) => [a + dx * (x + len / 2) - dz * z, b + dz * (x + len / 2) + dx * z];
  for (let s = Math.ceil((sA + 1.5) / viaductBay) * viaductBay; s < sA + len - 0.5; s += viaductBay) {
    const x = s - sA - len / 2,
      n = Math.round(s / viaductBay);
    plan.bents.push({ x, n, column: viaductGround(...spot(x, 0)), mast: n % 2 === 0 });
  }
  // Bays between two columns on an outer side may be walled in: a fence, a
  // store behind roller shutters or a small shop, set in the column line.
  const rnd = random(plan.seed * 31 + 7);
  for (const s of plan.outer)
    for (let i = 1; i < plan.bents.length; i++) {
      const A = plan.bents[i - 1],
        B = plan.bents[i],
        roll = rnd();
      if (!A.column || !B.column || roll < 0.38) continue;
      const free = [0.2, 0.5, 0.8].every((f) => {
        const [u, v] = spot(A.x + (B.x - A.x) * f, 0),
          [U, V] = spot(A.x + (B.x - A.x) * f, s * 2.6);
        return viaductGround(u, v, 1.6, 16) && viaductGround(U, V, 0.6, 16);
      });
      if (!free) continue;
      plan.infill.push({ s, x0: A.x, x1: B.x, type: roll < 0.62 ? 'fence' : roll < 0.84 ? 'store' : 'shop', seed: Math.floor(rnd() * 1e6) });
    }
  return plan;
}
// City layer: one call per rail segment of a sector (see updateCity).
function railViaduct(a, b, c, d) {
  const plan = viaductPlan(a, b, c, d);
  if (plan.len < 0.3) return;
  segment(a, b, c, d, (len) => {
    const { L, R, outer, bents } = plan,
      y0 = 5.52 + (plan.seed % 3) * 0.012,
      left = outer.includes(-1),
      right = outer.includes(1),
      zl = left ? -(L - 0.5) : -L,
      zr = right ? R - 0.5 : R;
    // The slab between the edge girders, and the girders with a cornice,
    // parapet and coping along the outer edges.
    box(0, y0, (zl + zr) / 2, len + 0.06, 6.02 - y0, zr - zl, viaductConcrete);
    for (const s of outer) {
      const e = s < 0 ? L : R;
      box(0, 4.85, s * (e - 0.25), len + 0.06, 1.17, 0.5, viaductConcrete);
      box(0, 5.86, s * (e + 0.05), len + 0.1, 0.22, 0.1, viaductLight);
      box(0, 6.02, s * (e - 0.09), len + 0.06, 1.1, 0.18, viaductConcrete);
      box(0, 7.12, s * (e - 0.09), len + 0.1, 0.07, 0.27, viaductLight);
    }
    for (const bent of bents) {
      const x = bent.x;
      // Cap beam under the slab, then the column with a haunch and plinth.
      box(x, 4.95, (zl + zr) / 2, 0.8, y0 - 4.95, zr - zl - 0.02, viaductPier);
      if (bent.column) {
        if (registering) obstacle(x, 0, 0.9, 0.9);
        box(x, -0.05, 0, 1.05, 0.13, 1.05, 0x777876);
        box(x, 0, 0, 0.85, 4.95, 0.85, viaductPier);
        box(x, 4.45, 0, 1.08, 0.5, 1.08, viaductPier);
      }
      if (!bent.mast) continue;
      // A steel beam across the deck on masts at the outer edges, with a
      // hanger over the track for the catenary.
      const ml = left ? -(L - 0.42) : -L,
        mr = right ? R - 0.42 : R;
      box(x, 12.36, (ml + mr) / 2, 0.24, 0.28, mr - ml, viaductSteel, 'iron');
      box(x, 11.42, 0, 0.08, 0.95, 0.08, viaductSteel, 'iron');
      box(x, 11.36, 0.32, 0.05, 0.05, 0.7, viaductSteel, 'iron');
      for (const s of outer) {
        const z = s * ((s < 0 ? L : R) - 0.42);
        box(x, 6.02, z, 0.3, 6.62, 0.24, viaductSteel, 'iron');
        box(x, 6.02, z, 0.55, 0.12, 0.48, 0x6c7074, 'iron');
        box(x, 11.2, z - s * 0.35, 0.08, 0.08, 0.7, viaductSteel, 'iron');
      }
    }
    for (const bay of plan.infill) viaductInfill(bay, y0);
  });
}
// A walled bay under the outer half of the deck, facing out from the column line.
function viaductInfill({ s, x0, x1, type, seed }, y0) {
  const w = x1 - x0 - 0.85,
    r = random(seed);
  at((x0 + x1) / 2, 0, s > 0 ? 0 : PI, () => {
    if (registering) obstacle(0, 0, w, 0.3);
    if (type === 'fence') {
      const n = Math.max(1, Math.round(w / 2.4)),
        p = w / n;
      for (let i = 0; i <= n; i++) box(-w / 2 + i * p, 0, 0.1, 0.06, 1.86, 0.06, 0x8a9094, 'iron');
      box(0, 1.8, 0.1, w, 0.05, 0.05, 0x8a9094, 'iron');
      box(0, 0.06, 0.1, w, 0.04, 0.04, 0x8a9094, 'iron');
      for (let i = 0; i < n; i++) {
        const xa = -w / 2 + i * p + 0.03,
          xb = xa + p - 0.06;
        kerbQuad(pos(xa, 0.08, 0.1), pos(xb, 0.08, 0.1), pos(xb, 1.8, 0.1), pos(xa, 1.8, 0.1), 'fence');
      }
      // Stored crates and a covered stack behind the mesh.
      for (let i = 0; i < 3; i++)
        if (r() < 0.6) box(-w / 2 + 1 + r() * (w - 2), 0, -0.8 - r() * 0.8, 0.9, 0.45 + r() * 0.5, 0.7, [0x5d7f9a, 0x9a6b3e, 0x7b8a5c][i]);
      return;
    }
    // Block infill up to the soffit, with a lit opening.
    box(0, 0, -0.11, w, y0, 0.22, viaductBlock);
    const lamp = () => {
      box(0, 3.06, 0.08, 0.5, 0.06, 0.16, 0xd9dadb);
      box(0, 3.05, 0.08, 0.42, 0.015, 0.12, cream, 'glow');
      luminaire(0, 0.8, 0.45, 3.0);
    };
    if (type === 'store') {
      const doors = w > 8 ? [-w / 4, w / 4] : [0];
      for (const x of doors) {
        kerbQuad(pos(x - 1.55, 0.01, 0.012), pos(x + 1.55, 0.01, 0.012), pos(x + 1.55, 2.6, 0.012), pos(x - 1.55, 2.6, 0.012), 'shutter');
        box(x, 2.6, 0.1, 3.3, 0.36, 0.2, 0xb7babc, 'iron');
        for (const e of [-1, 1]) box(x + e * 1.6, 0, 0.03, 0.08, 2.62, 0.06, 0x9a9ea2, 'iron');
      }
      at(doors[0], 0, 0, lamp);
      return;
    }
    // A small shop: painted front, fascia and an awning.
    const fw = Math.min(w - 1.2, 7.2),
      k = seed % 9;
    wall(0, -0.02, 0.012, fw, 3.0, white, 'shop' + k);
    box(0, 2.98, 0.05, fw + 0.3, 0.5, 0.12, [dark, 0x3d4a52, 0x5a3a2a][seed % 3]);
    box(0, 2.72, 0.55, fw + 0.2, 0.06, 1.0, [0xc8301e, 0x2f5d8c, 0x3f7a4a, 0xd9792b][seed % 4]);
    at(0, 0, 0, lamp);
  });
}
// Detail layer: overhead wires, ballast and rails, scuppers, drain pipes and
// the joints between parapet panels.
function viaductDetail(s) {
  for (const [a, b, c, d] of s.rail) {
    const plan = viaductPlan(a, b, c, d);
    if (plan.len < 0.3) continue;
    segment(a, b, c, d, (len) => {
      const { L, R, outer, bents } = plan;
      box(0, 6.02, 0, len + 0.04, 0.18, 2.9, 0x5e5953);
      for (const z of [-0.535, 0.535]) box(0, 6.2, z, len + 0.04, 0.15, 0.07, 0x6b6763, 'iron');
      box(0, 11.3, 0, len + 0.04, 0.02, 0.02, viaductWire);
      box(0, 12.12, 0, len + 0.04, 0.026, 0.026, viaductWire);
      for (let x = -len / 2 + 2.4; x < len / 2; x += 4.8) box(x, 11.31, 0, 0.012, 0.81, 0.012, viaductWire);
      for (const side of outer) {
        const e = side < 0 ? L : R;
        box(0, 12.56, side * (e - 0.42), len + 0.04, 0.035, 0.035, viaductWire);
        // Panel joints every 3 m on the parapet and girder faces.
        for (let x = -len / 2 + 1.5; x < len / 2; x += 3)
          quad(pos(x - 0.008, 6.1, side * (e + 0.004)), pos(x + 0.008, 6.1, side * (e + 0.004)), pos(x + 0.008, 7.11, side * (e + 0.004)), pos(x - 0.008, 7.11, side * (e + 0.004)), 0x4f4d4a);
        for (const bent of bents) {
          const x = bent.x;
          // A scupper and spout mid-bay, and the downpipe on the column.
          const m = x + viaductBay / 2;
          if (m < len / 2 - 0.5) {
            quad(pos(m - 0.09, 5.38, side * (e + 0.004)), pos(m + 0.09, 5.38, side * (e + 0.004)), pos(m + 0.09, 5.56, side * (e + 0.004)), pos(m - 0.09, 5.56, side * (e + 0.004)), 0x1e1d1d);
            box(m, 5.36, side * (e + 0.09), 0.12, 0.1, 0.18, 0x5c5f62);
          }
          if (!bent.column || bent.n % 2) continue;
          pole(x + 0.5, 0.06, side * 0.3, 0.06, 5.3, 0x8d9195, 6);
          box(x + 0.5, 5.3, side * (e / 2 + 0.02), 0.12, 0.12, e - 0.6, 0x8d9195);
          box(x + 0.5, 0, side * 0.3, 0.2, 0.06, 0.2, 0x6f7376);
        }
      }
    });
  }
}
