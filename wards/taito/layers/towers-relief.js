// Near-field relief on the tower cells (towers-cells.js), streamed with the
// detail layer from reliefWindows (buildings-relief.js): slab edges and
// balustrade rails that stand proud of the painted balconies and corridors,
// mullion fins on curtain walls, sills and heads along ribbon windows,
// precast bands, and the string course over a clad base. Everything sits
// exactly on the painted lines of its cell and is plain vertex-coloured
// geometry, so no new draw calls. Returns false for cells it does not know.
// Rows are bay heights (0 at the floor line, 1 at the next), as painted.
function towerRelief(w, h, first, floors, cell, clear, from, top, storey, lo, hi, seed = 0) {
  const yAt = (j, by) => first + (j + by) * storey,
    ledge = (y0, y1, depth, tint, skip = '') => {
      if (clear(lo, hi, y0 - 0.02, y1 + 0.02)) reliefLedge(lo, hi, y0, y1, 0, depth, tint, skip);
    };
  if (cell === facadeCell.balcony || cell === facadeCell.railing || cell === facadeCell.corridor) {
    towerDeep(w, h, first, cell, clear, from, top, storey, lo, hi, seed);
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
// The balcony design of one building, chosen once from its seed so that no
// two neighbours share one: the kind of balustrade (frosted glass, steel bars
// on an upstand, ribbed or punched steel panels, or a concrete parapet), its
// colours, the slab's paint and how much the tenants keep out there. The far
// version (towerDeepFar) draws the same kinds in the same colours.
function towerBalconyLook(cell, seed) {
  const r = random((seed ^ 0x51ed270b) >>> 0),
    k = r(),
    pick = (list) => list[Math.floor(r() * list.length)],
    kind =
      cell === facadeCell.corridor
        ? 'corridor'
        : cell === facadeCell.balcony
          ? k < 0.5 ? 'frost' : k < 0.68 ? 'punched' : k < 0.86 ? 'parapet' : 'ribbed'
          : k < 0.42 ? 'bars' : k < 0.62 ? 'ribbed' : k < 0.84 ? 'parapet' : 'punched',
    slab = pick([0xd9d6ce, 0xd2cdc2, 0xcbc6bc, 0xdedad1, 0xc6c1b6, 0xd5cfc1]);
  return {
    kind,
    slab,
    // The upstand or parapet wears the slab's paint, or a tile or stone facing.
    wall: r() < 0.55 ? slab : pick([0xb9ab97, 0xa39a8c, 0xc4b9a6, 0x8f8a82, 0xd0c7b6, 0x9a8f86]),
    rail: pick([0x3d3a37, 0x9ea3a5, 0x4b4037, 0xcfcfc9, 0x37413b, 0x6b675f]),
    glass: pick([0xbcc7cb, 0xaabcc4, 0x9ba6ab, 0xc5c2b6, 0xb3c3bc]),
    // Multiplies the painted steel of the homes atlas (homes.js).
    panel: pick([0xffffff, 0xf3e6cf, 0xd9cdb6, 0xc2c6c6, 0xa38f7a, 0xe8e2d6]),
    part: pick([0xe6e2d8, 0xd8d4c8, 0xcfd3d2, 0xd9cfbd]),
    busy: 0.55 + r() * 0.75,
  };
}
function towerTint(tint, k) {
  const c = (s) => Math.min(255, Math.round(((tint >> s) & 255) * k));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}
// The balustrade of one storey of balconies from a to b, standing on the
// slab's outer edge at depth.
function towerBalustrade(d, a, b, y, depth) {
  const z = depth - 0.05;
  if (d.kind === 'corridor') {
    reliefLedge(a, b, y, y + 1.04, depth - 0.15, depth, d.wall);
    reliefLedge(a, b, y + 1.08, y + 1.13, depth - 0.11, depth - 0.03, d.rail);
    return;
  }
  if (d.kind === 'parapet') {
    // A solid waist wall with its coping and an aluminium handrail on top.
    reliefLedge(a, b, y, y + 0.98, depth - 0.14, depth, d.wall, 'bottom');
    reliefLedge(a, b, y + 0.98, y + 1.04, depth - 0.16, depth + 0.012, towerTint(d.wall, 0.86));
    reliefLedge(a, b, y + 1.07, y + 1.11, depth - 0.12, depth - 0.06, d.rail);
    return;
  }
  if (d.kind === 'bars') {
    // Steel bars on a concrete upstand.
    reliefLedge(a, b, y, y + 0.24, depth - 0.13, depth, d.wall);
    wall((a + b) / 2, y + 0.24, depth - 0.07, b - a, 0.8, d.rail, 'rails', Math.max(1, Math.round((b - a) / 0.65)), 1);
    reliefLedge(a, b, y + 1.03, y + 1.08, depth - 0.11, depth - 0.02, d.rail);
    return;
  }
  // Frosted panes, or ribbed or punched steel sheet, between posts.
  const n = Math.max(1, Math.round((b - a) / 1.15)),
    pw = (b - a) / n;
  for (let i = 0; i <= n; i++) {
    const x = clamp(a + i * pw, a + 0.025, b - 0.025);
    reliefLedge(x - 0.025, x + 0.025, y, y + 1.0, depth - 0.08, depth - 0.02, d.rail, 'top bottom');
  }
  if (d.kind === 'frost')
    for (let i = 0; i < n; i++) {
      const x0 = a + i * pw,
        x1 = x0 + pw;
      quad(pos(x0, y + 0.07, z), pos(x1, y + 0.07, z), pos(x1, y + 1.0, z), pos(x0, y + 1.0, z), towerTint(d.glass, 0.97 + ((i * 7) % 5) * 0.015));
    }
  else homeTiled(a, y + 0.09, b, y + 1.0, z, d.kind, d.kind === 'ribbed' ? 1.2 : 0.9, 0.91, d.panel);
  reliefLedge(a, b, y + 1.0, y + 1.06, depth - 0.09, depth, d.rail);
}
// What the tenants keep on one storey of balconies from a to b: laundry on
// poles hung from the slab above, a futon over the rail, outdoor units (on
// the floor where bars show them, hung from the slab above where a solid
// front would hide them), plants, the odd bicycle and a dish.
function towerBalconyLife(d, r, a, b, y, storey, depth, w, bays) {
  const see = d.kind === 'bars',
    bw = w / bays,
    soffit = y + storey - 0.2,
    z = depth - 0.42;
  for (let i = 0; i < bays; i++) {
    const x0 = Math.max(a + 0.15, -w / 2 + i * bw + 0.2),
      x1 = Math.min(b - 0.15, -w / 2 + (i + 1) * bw - 0.2);
    if (x1 - x0 < 1.2) continue;
    const roll = r();
    if (roll < 0.4 * d.busy) {
      // A laundry pole on two hangers from the slab above, with clothes.
      const span = Math.min(x1 - x0 - 0.1, 1.5 + r() * 1.3),
        p0 = x0 + r() * (x1 - x0 - span),
        p1 = p0 + span,
        py = y + 1.78 + r() * 0.17;
      for (const x of [p0 + 0.12, p1 - 0.12]) strut([x, soffit, z], [x, py, z], 0.02, 0xa9acae);
      strut([p0, py, z], [p1, py, z], 0.034, 0xc2c5c6);
      for (let x = p0 + 0.14; x < p1 - 0.3; x += 0.3 + r() * 0.24) {
        const cw = 0.24 + r() * 0.28,
          ch = 0.34 + r() * 0.5,
          tint = laundryColors[Math.floor(r() * laundryColors.length)];
        if (typeof windLinen === 'function') windLinen(x + cw / 2, py - 0.05 - ch, z, cw, ch, tint, windPhase(x, y));
        else wall(x + cw / 2, py - 0.05 - ch, z, cw, ch, tint);
      }
      if (typeof windSpot === 'function') windSpot(...pos((p0 + p1) / 2, py - 0.4, z), span / 2 + 0.3, 40);
    } else if (roll < 0.47 * d.busy) {
      // A futon airing over the rail.
      const fw = Math.min(x1 - x0 - 0.2, 1 + r() * 0.4),
        x = x0 + 0.1 + r() * (x1 - x0 - 0.2 - fw) + fw / 2,
        tint = [0xf1eee6, 0xe7c9c4, 0xc9d6e6, 0xe9dfc2, 0xd5c3d9][Math.floor(r() * 5)],
        t = y + 1.1;
      wall(x, t - 0.58, depth + 0.04, fw, 0.58, tint);
      quad(pos(x - fw / 2, t, depth + 0.04), pos(x + fw / 2, t, depth + 0.04), pos(x + fw / 2, t, depth - 0.2), pos(x - fw / 2, t, depth - 0.2), tint);
      wall(x, t - 0.5, depth - 0.2, fw, 0.5, tint);
    }
    if (r() < 0.32 * d.busy) {
      const x = x0 + 0.42 + r() * Math.max(0, x1 - x0 - 0.84);
      if (see) {
        // An outdoor unit on the floor, seen through the bars.
        box(x, y + 0.02, 0.36, 0.78, 0.56, 0.28, 0xdedbd2);
        wall(x - 0.1, y + 0.05, 0.505, 0.5, 0.48, white, 'compressor');
      } else if (r() < 0.55) {
        // Hung from the slab above, clear of the solid front.
        const yy = soffit - 0.66;
        box(x, yy, 0.3, 0.78, 0.56, 0.28, 0xdedbd2);
        wall(x - 0.1, yy + 0.03, 0.445, 0.5, 0.48, white, 'compressor');
        for (const s of [-0.3, 0.3]) strut([x + s, soffit, 0.3], [x + s, yy + 0.56, 0.3], 0.03, 0x8d9093);
      }
    }
    if (r() < 0.24 * d.busy) {
      // Pots by the rail: low ones behind bars, tall ones over a solid front.
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++)
        reliefPot(x0 + 0.3 + r() * (x1 - x0 - 0.6), y, depth - 0.36, see ? 0.6 + r() * 0.6 : 1.55 + r() * 0.4, Math.floor(r() * 4));
    }
    if (see && r() < 0.05) homeFace(x0 + 0.1, y, Math.min(x1, x0 + 1.9), y + 1.14, depth - 0.55, 'bike', [0x9a4a3c, 0x3f5c7a, 0xd8d6d0, 0x3b3b3d][Math.floor(r() * 4)]);
    if (r() < 0.035) {
      // A satellite dish on an arm over the rail, turned to the sky.
      const x = x0 + 0.3 + r() * (x1 - x0 - 0.6),
        cy = y + 1.32,
        cz = depth + 0.1,
        R = 0.22,
        rim = [];
      for (let k = 0; k < 8; k++) {
        const t = (k * PI) / 4;
        rim.push(pos(x + Math.cos(t) * R, cy + Math.sin(t) * R * 0.8, cz + Math.sin(t) * R * 0.45));
      }
      const c = pos(x, cy, cz - 0.07);
      for (let k = 0; k < 8; k += 2) quad(c, rim[k], rim[k + 1], rim[(k + 2) % 8], 0xe6e4dc);
      strut([x, y + 1.06, depth - 0.05], [x, cy, cz - 0.05], 0.03, 0x9a9d9f);
    }
  }
}
// Balconies and open corridors that stand out from the wall as they do on a
// real mansion, a metre and more: a slab at every floor with a drip at its
// edge, its balustrade (towerBalconyLook), boards between the dwellings,
// solid fins at the wall ends, a drain pipe down through the slabs, and what
// the tenants keep out there. Seen from the street the slabs hide the
// balustrades painted on the wall behind them and throw their shade on it.
function towerDeep(w, h, first, cell, clear, from, top, storey, lo, hi, seed = 0) {
  const corridor = cell === facadeCell.corridor,
    d = towerBalconyLook(cell, seed),
    depth = corridor ? 1.3 : 1.05 + (Math.round(w * 13) % 4) * 0.07,
    slab = d.slab,
    drip = towerTint(slab, 0.78),
    bays = Math.max(1, Math.round(w / 3.6)),
    bw = w / bays,
    r = random((seed ^ Math.round(w * 977) ^ 0x3c6ef372) >>> 0),
    // A drain pipe on one board line (or near one end), down through the slabs.
    drain = corridor ? null : bays >= 3 ? -w / 2 + 2 * bw - 0.12 : w / 2 - 0.45;
  let low = Infinity,
    high = -Infinity;
  for (let j = from; j <= top; j++) {
    const y = first + j * storey,
      roof = j === top,
      t = roof ? 0.28 : 0.2;
    for (const [a, b] of towerSpans(lo, hi, y - 0.25, roof ? y : y + 1.15, clear, depth + 0.1)) {
      // The slab, and under the roof only the roof slab's edge; a drip
      // stands down along the outer edge, darker where the rain runs off.
      reliefLedge(a, b, y - t, y, 0, depth, slab);
      reliefLedge(a, b, y - t - 0.045, y - t, depth - 0.05, depth, drip, 'top');
      if (drain !== null && drain > a + 0.2 && drain < b - 0.2) (low = Math.min(low, y - t)), (high = Math.max(high, y));
      if (roof) continue;
      towerBalustrade(d, a, b, y, depth);
      if (corridor) continue;
      // Boards between the dwellings, on every second bay line.
      for (let i = 2; i < bays; i += 2) {
        const x = -w / 2 + i * bw;
        if (x > a + 0.3 && x < b - 0.3)
          quad(pos(x, y, 0.04), pos(x, y, depth - 0.08), pos(x, y + storey - 0.28, depth - 0.08), pos(x, y + storey - 0.28, 0.04), d.part);
      }
      towerBalconyLife(d, r, a, b, y, storey, depth, w, bays);
    }
  }
  if (corridor) return;
  if (high > low && clear(drain - 0.08, drain + 0.08, low - 0.3, high, depth)) pole(drain, low - 0.3, depth - 0.24, 0.045, high - low + 0.3, 0x9a9890, 6);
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
    d = towerBalconyLook(cell, look.seed),
    depth = corridor ? 1.3 : 1.05 + (Math.round(w * 13) % 4) * 0.07,
    storey = (h - first) / (floors - 1),
    top = floors - 1,
    oy = look.sector * 4,
    lo = -w / 2 + 0.32,
    hi = w / 2 - 0.12,
    slab = d.slab,
    // The steel sheets as the homes atlas paints them, seen from afar.
    sheet = d.kind === 'ribbed' ? 0xd2d2ce : 0x908f8c,
    panel = (s) => ((((sheet >> s) & 255) * ((d.panel >> s) & 255)) / 255) << s,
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
      if (d.kind === 'bars') {
        face(a, b, y, y + 0.24, depth, d.wall);
        face(a, b, y + 0.24, y + 1.08, depth - 0.07, d.rail, b - a, 0);
      } else if (d.kind === 'corridor' || d.kind === 'parapet') face(a, b, y, y + (corridor ? 1.13 : 1.1), depth - 0.03, d.wall);
      else face(a, b, y, y + 1.06, depth - 0.05, d.kind === 'frost' ? d.glass : panel(16) | panel(8) | panel(0));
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
// every wall of the older balconied cell ('beige'): slab, and the building's
// balustrade (towerBalconyLook), at every floor.
function beigeDeepFar(w, h, first, floors, look) {
  if (floors < 2 || typeof roofFarMaterial !== 'function') return;
  roofFarMaterial();
  const storey = (h - first) / (floors - 1),
    oy = look.sector * 4,
    d = towerBalconyLook(facadeCell.railing, look.seed),
    sheet = d.kind === 'ribbed' ? 0xd2d2ce : 0x908f8c,
    panel = (s) => ((((sheet >> s) & 255) * ((d.panel >> s) & 255)) / 255) << s,
    face = (y0, y1, z, tint, u = 0) => quad(pos(-w / 2, y0, z), pos(w / 2, y0, z), pos(w / 2, y1, z), pos(-w / 2, y1, z), tint, 'roofFar', u, u ? 1 : 0, u ? 0 : -1, oy);
  for (let i = 1; i < floors; i++) {
    const y = first + (i - 1) * storey;
    face(y - 0.09, y + 0.08, 0.47, towerTint(d.slab, 0.93));
    quad(pos(-w / 2, y - 0.09, 0), pos(w / 2, y - 0.09, 0), pos(w / 2, y - 0.09, 0.47), pos(-w / 2, y - 0.09, 0.47), 0xb9b2a6, 'roofFar', 0, 0, -1, oy);
    if (d.kind === 'parapet') face(y + 0.08, y + 1.0, 0.465, d.wall);
    else if (d.kind === 'bars') face(y, y + 0.93, 0.47, 0x6a6c6c, w);
    else face(y + 0.1, y + 0.97, 0.465, panel(16) | panel(8) | panel(0));
  }
}
