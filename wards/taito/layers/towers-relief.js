// Near-field relief on the tower cells (towers-cells.js), streamed with the
// detail layer from reliefWindows (buildings-relief.js): slab edges and
// balustrade rails that stand proud of the painted balconies and corridors,
// mullion fins on curtain walls, sills and heads along ribbon windows,
// precast bands, and the string course over a clad base. Everything sits
// exactly on the painted lines of its cell and is plain vertex-coloured
// geometry, so no new draw calls. Returns false for cells it does not know.
// Rows are bay heights (0 at the floor line, 1 at the next), as painted.
function towerRelief(w, h, first, floors, cell, clear, from, top, storey, lo, hi) {
  const yAt = (j, by) => first + (j + by) * storey,
    ledge = (y0, y1, depth, tint, skip = '') => {
      if (clear(lo, hi, y0 - 0.02, y1 + 0.02)) reliefLedge(lo, hi, y0, y1, 0, depth, tint, skip);
    };
  if (cell === facadeCell.balcony || cell === facadeCell.railing || cell === facadeCell.corridor) {
    towerDeep(w, h, first, cell, clear, from, top, storey, lo, hi);
    return true;
  }
  if (cell === facadeCell.office) {
    const bays = Math.max(1, Math.round(w / 3.6)),
      bw = w / bays,
      y0 = yAt(from, 0) + 0.05,
      y1 = h - 0.1;
    // Aluminium fins on the mullion lines and a ledge at every glass foot.
    for (let x = -w / 2 + bw / 2; x < w / 2 - 0.2; x += bw / 2)
      if (clear(x - 0.06, x + 0.06, y0, y1)) reliefLedge(x - 0.04, x + 0.04, y0, y1, 0, 0.2, 0xb9bfc2, 'bottom');
    for (let j = from; j < top; j++) ledge(yAt(j, 0.3) - 0.04, yAt(j, 0.3) + 0.02, 0.07, 0xa8aeb2, 'ends');
    return true;
  }
  if (cell === facadeCell.ribbon) {
    for (let j = from; j < top; j++) {
      ledge(yAt(j, 0.34) - 0.1, yAt(j, 0.34) - 0.03, 0.11, 0xe9eae9);
      ledge(yAt(j, 0.8) + 0.02, yAt(j, 0.8) + 0.07, 0.06, 0x8d9294, 'top');
    }
    return true;
  }
  if (cell === facadeCell.banded) {
    for (let j = from; j < top; j++) {
      // The precast band at the floor line and a sill under each window row.
      ledge(yAt(j, -0.055), yAt(j, 0.2), 0.07, 0xd9d6cf);
      const bays = Math.max(1, Math.round(w / 3.6)),
        bw = w / bays,
        rect = facadeCells[cell][1];
      for (let i = 0; i < bays; i++) {
        const x0 = Math.max(lo, -w / 2 + (i + rect[0]) * bw - 0.1),
          x1 = Math.min(hi, -w / 2 + (i + rect[2]) * bw + 0.1),
          y = yAt(j, rect[1]);
        if (x1 - x0 > 0.5 && clear(x0, x1, y - 0.14, y)) reliefLedge(x0, x1, y - 0.12, y - 0.04, 0, 0.1, 0xd3d0c8);
      }
    }
    return true;
  }
  return cell === facadeCell.lobby;
}
// The string course over a tower's clad base, where the floors above begin.
function towerBaseCourse(w, y, clear) {
  if (clear(-w / 2 + 0.1, w / 2 - 0.1, y - 0.2, y + 0.06)) reliefLedge(-w / 2 + 0.03, w / 2 - 0.03, y - 0.18, y, 0, 0.14, 0xb9b3a9);
}
// The spans of the wall from lo to hi that clear() leaves free between y0
// and y1 out to depth z, found in steps of half a metre.
function towerSpans(lo, hi, y0, y1, clear, z) {
  const out = [];
  let start = null;
  for (let x = lo; x < hi - 1e-6; x += 0.5) {
    const ok = clear(x, Math.min(hi, x + 0.5), y0, y1, z);
    if (ok && start === null) start = x;
    if (!ok && start !== null) out.push([start, x]), (start = null);
  }
  if (start !== null) out.push([start, hi]);
  return out.filter(([a, b]) => b - a > 0.7);
}
// Balconies and open corridors that stand out from the wall as they do on a
// real mansion, a metre and more: a slab at every floor, its balustrade at the
// edge (frosted glass on aluminium, steel bars on a concrete upstand, or the
// solid waist wall and handrail of a corridor), panels between the dwellings
// and solid fins at the wall ends. Seen from the street the slabs hide the
// balustrades painted on the wall behind them and throw their shade on it.
function towerDeep(w, h, first, cell, clear, from, top, storey, lo, hi) {
  const corridor = cell === facadeCell.corridor,
    glass = cell === facadeCell.balcony,
    depth = corridor ? 1.3 : 1.05 + (Math.round(w * 13) % 4) * 0.07,
    slab = 0xd9d6ce,
    bays = Math.max(1, Math.round(w / 3.6)),
    bw = w / bays;
  for (let j = from; j <= top; j++) {
    const y = first + j * storey,
      roof = j === top;
    for (const [a, b] of towerSpans(lo, hi, y - 0.25, roof ? y : y + 1.15, clear, depth + 0.1)) {
      // The slab, and under the roof only the roof slab's edge.
      reliefLedge(a, b, y - (roof ? 0.28 : 0.2), y, 0, depth, slab);
      if (roof) continue;
      if (corridor) {
        reliefLedge(a, b, y, y + 1.04, depth - 0.15, depth, 0xe0dcd3);
        reliefLedge(a, b, y + 1.08, y + 1.13, depth - 0.11, depth - 0.03, 0xb6babb);
        continue;
      }
      if (glass) {
        // Frosted glass panes between aluminium posts, and the top rail.
        quad(pos(a, y + 0.06, depth - 0.05), pos(b, y + 0.06, depth - 0.05), pos(b, y + 1.0, depth - 0.05), pos(a, y + 1.0, depth - 0.05), 0xb3c0c5);
        for (let x = a + 0.05; x < b; x += Math.max(0.9, (b - a) / Math.round((b - a) / 1.2)))
          reliefLedge(x - 0.025, x + 0.025, y, y + 1.0, depth - 0.08, depth - 0.02, 0x9aa0a3, 'top bottom');
        reliefLedge(a, b, y + 1.0, y + 1.06, depth - 0.09, depth, 0xc6caca);
      } else {
        // Steel bars on a concrete upstand.
        reliefLedge(a, b, y, y + 0.24, depth - 0.13, depth, 0xcfcbc2);
        wall((a + b) / 2, y + 0.24, depth - 0.07, b - a, 0.8, 0x3d3a37, 'rails', Math.max(1, Math.round((b - a) / 0.65)), 1);
        reliefLedge(a, b, y + 1.03, y + 1.08, depth - 0.11, depth - 0.02, 0x3d3a37);
      }
      // Fire-break panels between the dwellings, on every second bay line.
      for (let i = 2; i < bays; i += 2) {
        const x = -w / 2 + i * bw;
        if (x > a + 0.3 && x < b - 0.3)
          quad(pos(x, y, 0.04), pos(x, y, depth - 0.08), pos(x, y + storey - 0.28, depth - 0.08), pos(x, y + storey - 0.28, 0.04), 0xd3d0c8);
      }
    }
  }
  if (corridor) return;
  // Solid fins at both ends of the front, floor to roof.
  const y0 = first + from * storey - 0.2;
  for (const [a, b] of [[-w / 2 + 0.02, -w / 2 + 0.24], [w / 2 - 0.24, w / 2 - 0.02]])
    if (clear(a, b, y0, h, depth + 0.1)) reliefLedge(a, b, y0, h - 0.02, 0, depth + 0.02, slab);
}
// The same balconies and corridors seen from beyond the detail layer, in the
// city layer: slab faces, balustrades (steel bars as the far railing's veil)
// and end fins in the far roof material (roofFarMaterial, buildings-roofs.js),
// which folds them away once the building's sector is drawn in detail. Spans
// stop where a taller neighbour stands in the way.
function towerDeepFar(w, h, first, floors, cell, from, look) {
  if (floors < 3 || typeof roofFarMaterial !== 'function') return;
  roofFarMaterial();
  const corridor = cell === facadeCell.corridor,
    glass = cell === facadeCell.balcony,
    depth = corridor ? 1.3 : 1.05 + (Math.round(w * 13) % 4) * 0.07,
    storey = (h - first) / (floors - 1),
    top = floors - 1,
    oy = look.sector * 4,
    lo = -w / 2 + 0.32,
    hi = w / 2 - 0.12,
    slab = 0xd9d6ce,
    face = (x0, x1, y0, y1, z, tint, u = 0, ox = -1) =>
      quad(pos(x0, y0, z), pos(x1, y0, z), pos(x1, y1, z), pos(x0, y1, z), tint, 'roofFar', u, u ? 1 : 0, ox, oy),
    spans = (y) => {
      const out = [];
      let start = null;
      for (let x = lo; x < hi - 1e-6; x += 1.5) {
        const x1 = Math.min(hi, x + 1.5),
          ok = typeof reliefTaller !== 'function' || !reliefTaller(...world((x + x1) / 2, depth + 0.1), y, look.outline);
        if (ok && start === null) start = x;
        if (!ok && start !== null) out.push([start, x]), (start = null);
      }
      if (start !== null) out.push([start, hi]);
      return out.filter(([a, b]) => b - a > 0.7);
    };
  for (let j = from; j <= top; j++) {
    const y = first + j * storey,
      roof = j === top,
      t = roof ? 0.28 : 0.2;
    for (const [a, b] of spans(y)) {
      face(a, b, y - t, y, depth, slab);
      quad(pos(a, y - t, 0), pos(b, y - t, 0), pos(b, y - t, depth), pos(a, y - t, depth), 0xc9c6be, 'roofFar', 0, 0, -1, oy);
      if (roof) continue;
      if (corridor || glass) face(a, b, y, y + (corridor ? 1.13 : 1.06), depth - 0.05, corridor ? 0xe0dcd3 : 0xb3c0c5);
      else {
        face(a, b, y, y + 0.24, depth, 0xcfcbc2);
        face(a, b, y + 0.24, y + 1.08, depth - 0.07, 0x3d3a37, b - a, 0);
      }
    }
  }
  if (corridor) return;
  const y0 = first + from * storey - 0.2;
  for (const [a, b] of [[-w / 2 + 0.02, -w / 2 + 0.24], [w / 2 - 0.24, w / 2 - 0.02]])
    if (typeof reliefTaller !== 'function' || !reliefTaller(...world((a + b) / 2, depth + 0.1), y0, look.outline)) {
      face(a, b, y0, h - 0.02, depth + 0.02, slab);
      for (const x of [a, b]) quad(pos(x, y0, 0), pos(x, y0, depth + 0.02), pos(x, h - 0.02, depth + 0.02), pos(x, h - 0.02, 0), slab, 'roofFar', 0, 0, -1, oy);
    }
}
// The far version of the balconies wallClutter (buildings-clutter.js) puts on
// every wall of the older balconied cell ('beige'): slab, and a solid or
// barred balustrade, at every floor.
function beigeDeepFar(w, h, first, floors, look) {
  if (floors < 2 || typeof roofFarMaterial !== 'function') return;
  roofFarMaterial();
  const storey = (h - first) / (floors - 1),
    oy = look.sector * 4,
    solid = (look.seed >> 3) % 2,
    face = (y0, y1, z, tint, u = 0) => quad(pos(-w / 2, y0, z), pos(w / 2, y0, z), pos(w / 2, y1, z), pos(-w / 2, y1, z), tint, 'roofFar', u, u ? 1 : 0, u ? 0 : -1, oy);
  for (let i = 1; i < floors; i++) {
    const y = first + (i - 1) * storey;
    face(y - 0.09, y + 0.08, 0.47, 0xc9c2b6);
    quad(pos(-w / 2, y - 0.09, 0), pos(w / 2, y - 0.09, 0), pos(w / 2, y - 0.09, 0.47), pos(-w / 2, y - 0.09, 0.47), 0xb9b2a6, 'roofFar', 0, 0, -1, oy);
    if (solid) face(y + 0.08, y + 1.0, 0.465, 0xd8d0c2);
    else face(y, y + 0.93, 0.47, 0x6a6c6c, w);
  }
}
