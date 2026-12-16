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
  if (cell === facadeCell.balcony || cell === facadeCell.railing) {
    const slab = cell === facadeCell.balcony ? 18 / 256 : 20 / 256,
      rail = cell === facadeCell.balcony ? [92 / 256, 99 / 256] : [83 / 256, 90 / 256];
    for (let j = from; j < top; j++) {
      // The slab edge of the balcony above, and the balustrade's top rail.
      ledge(yAt(j, 1 - slab), yAt(j, 1), 0.24, 0xdcd9d1);
      ledge(yAt(j, rail[0]), yAt(j, rail[1]), 0.08, cell === facadeCell.balcony ? 0xc6caca : 0x3d3a37, 'ends');
    }
    return true;
  }
  if (cell === facadeCell.corridor) {
    for (let j = from; j < top; j++) {
      ledge(yAt(j, 1 - 18 / 256), yAt(j, 1), 0.2, 0xd9d5cc);
      // Coping of the waist wall and the handrail just above it.
      ledge(yAt(j, 83 / 256), yAt(j, 86 / 256), 0.05, 0xf0ede6, 'ends');
      ledge(yAt(j, 90 / 256), yAt(j, 95 / 256), 0.09, 0xb6babb, 'ends');
    }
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
