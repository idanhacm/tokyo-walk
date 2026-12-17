// Near-field relief on façades and roofs, streamed with the detail layer
// (within 121 m) from wallClutter (buildings-clutter.js). Window sills,
// heads, jambs, shutter boxes and rain hoods sit exactly on the painted
// windows of the façade atlas (facadeCells in buildings-facades.js), office
// walls get mullion fins and spandrel ledges, and a few mid-rise side walls
// get a steel fire escape. Roof furniture that only matters up close (roof
// railings, dishes, cooling towers, spare tanks, TV antennas, solar water
// heaters, ridge ends and eave tiles on tiled houses) is drawn once per
// building with its first wall. Everything is plain vertex-coloured geometry
// or cells of the house atlas (homeAtlas), so no new draw calls.
const reliefSteel = 0x474b50,
  reliefPale = 0xd9d5cb;
// Window openings in bay space ([x0, y0, x1, y1] from the bay's lower left)
// for façade index f, as painted: atlas cells from 6, photo wall 0 (tiled
// block with plain windows; its two bays differ a little).
function reliefRect(f, bay) {
  if (f >= 6) return facadeCells[f - 6][1];
  if (f === 0) return bay % 2 ? [0.11, 0.21, 0.86, 0.72] : [0.18, 0.21, 0.92, 0.72];
  return null;
}
// The building of a wall, found by its seed (house() passes it on).
let reliefSeeds = null;
function reliefBuilding(seed) {
  if (!reliefSeeds) {
    reliefSeeds = new Map();
    for (const s of sectors.values()) for (const b of s.buildings) reliefSeeds.set(b.seed, b);
  }
  return reliefSeeds.get(seed);
}
// True when another building taller than y, or a landmark, covers the
// world point (u, v): relief must not poke into a neighbour's wall.
let reliefOwners = null;
function reliefTaller(u, v, y, own) {
  if (!reliefOwners) {
    reliefOwners = new Map();
    for (const s of sectors.values()) for (const b of s.buildings) reliefOwners.set(b.p, b);
  }
  for (const path of solids.get(hash(u, v)) || []) {
    if (path === own || !fixedSolids.has(path)) continue;
    const b = reliefOwners.get(path);
    if ((!b || b.height > y) && inside(u, v, path)) return true;
  }
  return false;
}
// A ledge or trim between two corners, without its back face. Faces whose
// sides are listed in skip ('top', 'bottom', 'ends') are left out as well.
function reliefLedge(x0, x1, y0, y1, z0, z1, tint, skip = '') {
  const a = pos(x0, y0, z1),
    b = pos(x1, y0, z1),
    c = pos(x1, y1, z1),
    d = pos(x0, y1, z1),
    A = pos(x0, y0, z0),
    B = pos(x1, y0, z0),
    C = pos(x1, y1, z0),
    D = pos(x0, y1, z0);
  quad(a, b, c, d, tint);
  if (!skip.includes('top')) quad(d, c, C, D, tint);
  if (!skip.includes('bottom')) quad(A, B, b, a, tint);
  if (!skip.includes('ends')) {
    quad(A, a, d, D, tint);
    quad(b, B, C, c, tint);
  }
}
// Relief on the upper storeys of one wall, in the wall frame of house().
// clear(x0, x1, y0, y1) says whether a span of wall is free of signs.
// Returns true when the wall got columns at its bay lines (reliefColumns).
function reliefWindows(w, h, first, floors, f, front, clear, tint, base = false, seed = 0) {
  if (floors < 2) return false;
  const cell = f >= 6 ? f - 6 : -1,
    bays = Math.max(1, Math.round(w / 3.6)),
    bw = w / bays,
    storey = (h - first) / (floors - 1),
    lo = -w / 2 + 0.32,
    hi = w / 2 - 0.12,
    // Side walls only show above the neighbours, and only with sills. Over a
    // tower's clad base (towers-systems.js) the windows start a storey up.
    from = front ? (base ? 1 : 0) : 2,
    top = Math.min(floors - 1, front ? 12 : 9);
  const columns = !base && reliefColumns(w, h, first, floors, f, front, clear, tint);
  if (base && typeof towerBaseCourse === 'function') towerBaseCourse(w, first + storey, clear);
  if (!front && floors < 5) return columns;
  if (cell >= 9) {
    // Mansion balconies run up the whole front, open corridors along the back.
    const deep = cell === facadeCell.balcony || cell === facadeCell.railing || cell === facadeCell.corridor;
    if ((front || cell === facadeCell.corridor) && typeof towerRelief === 'function')
      towerRelief(w, h, first, floors, cell, clear, front ? from : 0, deep ? floors - 1 : top, storey, lo, hi, seed);
    return columns;
  }
  if (cell === facadeCell.curtain) {
    if (!front) return columns;
    // Aluminium mullion fins at every painted mullion, and a ledge at each glass foot.
    const rect = facadeCells[cell][1];
    for (let j = from; j < top; j++) {
      const y = first + (j + rect[1]) * storey;
      if (clear(lo, hi, y - 0.1, y)) reliefLedge(lo, hi, y - 0.09, y, 0, 0.11, 0x9aa1a6, 'ends');
    }
    const y0 = first + from * storey;
    for (let x = -w / 2 + bw / 4; x < w / 2 - 0.2; x += bw / 4)
      if (x > lo && clear(x - 0.05, x + 0.05, y0, h)) reliefLedge(x - 0.035, x + 0.035, y0 + 0.05, h - 0.1, 0, 0.16, 0xb9bfc2, 'bottom');
    return columns;
  }
  if (cell === facadeCell.brown) {
    // Ribbon windows: one sill and one head band per storey.
    const rect = facadeCells[cell][1];
    for (let j = from; j < top; j++) {
      const y0 = first + (j + rect[1]) * storey,
        y1 = first + (j + rect[3]) * storey;
      if (clear(lo, hi, y0 - 0.12, y0)) reliefLedge(lo, hi, y0 - 0.11, y0 - 0.03, 0, 0.12, 0xc4c0b8, front ? '' : 'top');
      if (front && clear(lo, hi, y1, y1 + 0.1)) reliefLedge(lo, hi, y1 + 0.02, y1 + 0.08, 0, 0.07, 0x6e5a4e, 'top');
    }
    return columns;
  }
  if (cell === facadeCell.beige || cell === facadeCell.utility) return columns;
  if (cell < 0 && f !== 0) return columns;
  // Trim colours follow the painted frames of each cell.
  const frame = cell < 0 ? 0x4a3d33 : [0xa3a6a5, 0x5d544b, 0, 0xa9abab, 0, 0x45423d, 0, 0xb7b9b8][cell],
    sill = cell === facadeCell.stained ? 0xb8b5ad : 0xd6d3cb;
  for (let j = from; j < top; j++)
    for (let i = 0; i < bays; i++) {
      const rect = reliefRect(f, i),
        x0 = -w / 2 + (i + rect[0]) * bw,
        x1 = -w / 2 + (i + rect[2]) * bw,
        y0 = first + (j + rect[1]) * storey,
        y1 = first + (j + rect[3]) * storey,
        e = Math.min(0.14, bw * 0.04),
        s0 = Math.max(lo, x0 - e),
        s1 = Math.min(hi, x1 + e);
      if (s1 - s0 < 0.5 || !clear(s0 - 0.05, s1 + 0.05, y0 - 0.15, y1 + 0.35)) continue;
      // The sill: a projecting stone with a drip under it.
      reliefLedge(s0, s1, y0 - 0.11, y0 - 0.03, 0, 0.1, sill, front ? '' : 'top');
      if (!front) continue;
      if (cell === facadeCell.grey) {
        // Roller shutter box over the window.
        const b0 = y1 + (9 / 256) * storey,
          b1 = y1 + (26 / 256) * storey;
        reliefLedge(Math.max(lo, x0 - 0.1), Math.min(hi, x1 + 0.1), b0, b1, 0, 0.13, 0x8f9192, 'top');
        reliefLedge(Math.max(lo, x0 - 0.1), Math.min(hi, x1 + 0.1), b1 - 0.01, b1 + 0.01, 0, 0.14, 0xb6b8b8, 'bottom');
      } else if (cell === facadeCell.mortar) {
        // A small sloping rain hood.
        const hy = y1 + (12 / 256) * storey,
          h0 = Math.max(lo, x0 - 0.16),
          h1 = Math.min(hi, x1 + 0.16);
        quad(pos(h0, hy, 0.2), pos(h1, hy, 0.2), pos(h1, hy + 0.1, 0), pos(h0, hy + 0.1, 0), 0x8e9192);
        quad(pos(h0, hy - 0.03, 0.2), pos(h1, hy - 0.03, 0.2), pos(h1, hy, 0.2), pos(h0, hy, 0.2), 0x7d8081);
      } else {
        // Head trim and jambs that stand proud of the glass, so the window reads as set in.
        const d = cell === facadeCell.alc ? 0.035 : 0.06;
        reliefLedge(x0 - 0.04, x1 + 0.04, y1, y1 + 0.06, 0, d + 0.01, frame);
        if (cell !== facadeCell.alc)
          for (const x of [x0 - 0.04, x1])
            if (x > lo - 0.05 && x + 0.04 < hi + 0.05) reliefLedge(x, x + 0.04, y0 - 0.03, y1, 0, d, frame, 'top bottom');
      }
    }
  return columns;
}
// The structural frame of taller blocks shown on their street walls: a
// column at every bay line, from the first floor up to the parapet.
function reliefColumns(w, h, first, floors, f, front, clear, tint) {
  const cell = f >= 6 ? f - 6 : -1,
    bays = Math.max(1, Math.round(w / 3.6)),
    bw = w / bays;
  if (!front || floors < 4 || bays < 2 || bw < 3.5) return false;
  if (!(f === 0 || [facadeCell.mosaic, facadeCell.stained, facadeCell.grey, facadeCell.alc].includes(cell))) return false;
  for (let i = 1; i < bays; i++) {
    const x = -w / 2 + i * bw;
    if (clear(x - 0.25, x + 0.25, first, h)) reliefLedge(x - 0.17, x + 0.17, first, h - 0.02, 0, 0.15, tint, 'bottom');
  }
  return true;
}
// A second downpipe at the right end of longer walls, with its brackets.
function reliefPipe(w, h, foot, tint) {
  const x = w / 2 - 0.2;
  pole(x, foot, 0.09, 0.055, h - 0.2 - foot, tint, 6);
  for (let y = foot + 1.1; y < h - 0.3; y += 2.9) box(x, y, 0.06, 0.15, 0.045, 0.16, 0x3a3b3e);
  box(x, h - 0.32, 0.12, 0.2, 0.22, 0.2, tint);
}
// A refrigerant pipe cover from a wall-hung condenser at (x, y) up into the
// wall beside the window: a vertical duct and an elbow back into the wall.
function reliefDuct(x, y, rise) {
  const tint = 0xe4e0d4;
  reliefLedge(x - 0.05, x + 0.05, y, y + rise, 0.03, 0.13, tint, 'bottom');
  reliefLedge(x - 0.07, x + 0.07, y + rise - 0.02, y + rise + 0.12, 0, 0.15, tint);
}
// Balcony fittings for one storey of a balconied wall: dividing panels
// between units, end panels, and plants on balconies left free (busy holds
// the bays with laundry, a futon or a condenser).
function reliefBalcony(w, y, storey, bays, busy, r) {
  const bw = w / bays,
    top = y + Math.min(storey - 0.25, 2.2);
  for (let i = 0; i <= bays; i++) {
    const x = clamp(-w / 2 + i * bw, -w / 2 + 0.03, w / 2 - 0.03);
    // Pale fibre panels between units with a steel edge post.
    quad(pos(x, y + 0.08, 0.02), pos(x, y + 0.08, 0.44), pos(x, top, 0.44), pos(x, top, 0.02), i % bays ? 0xc9c7bf : 0xb3afa5);
    box(x, y + 0.08, 0.44, 0.05, top - y - 0.08, 0.05, 0x8d9093);
  }
  for (let i = 0; i < bays; i++)
    if (r() < 0.3 && !busy.has(i)) {
      // A row of pots along the rail.
      const cx = -w / 2 + (i + 0.5) * bw,
        n = 2 + Math.floor(r() * 3);
      for (let k = 0; k < n && cx - bw * 0.3 + k * 0.42 < cx + bw * 0.4; k++)
        reliefPot(cx - bw * 0.3 + k * 0.42, y + 0.08, 0.32, 0.6 + r() * 0.4, Math.floor(r() * 4));
    }
}
// A potted plant standing at height y (homePot stands on the ground).
function reliefPot(x, y, z, s, kind) {
  const ph = 0.22 * s,
    pw = 0.26 * s,
    size = 0.62 * s;
  box(x, y, z, pw, ph, pw, [0x9a5a3a, 0x7d4a33, 0x3d4a5a, 0xb9b3a7][kind]);
  homeFace(x - size / 2, y + ph * 0.55, x + size / 2, y + ph * 0.55 + size, z, 'plant' + kind);
  at(x, z, PI / 2, () => homeFace(-size / 2, y + ph * 0.55, size / 2, y + ph * 0.55 + size, 0, 'plant' + kind));
}
// Creeper climbing a stretch of wall from the ground.
function reliefIvy(x0, x1, height, k) {
  homeFace(x0, -0.02, x1, height, 0.025, 'ivy' + (k % 2));
}
// A steel fire escape along the wall from x0, in the plan of homePlan():
// landings at every floor at alternate ends, joined by straight flights.
function reliefEscape(esc, h, first, floors) {
  const { x0, len, depth } = esc,
    storey = (h - first) / (floors - 1),
    land = 0.85,
    steel = 0x3e4348,
    levels = [];
  for (let k = 0; k < floors - 1; k++) levels.push(first + k * storey);
  const end = (k) => (k % 2 ? x0 + len - land / 2 : x0 + land / 2);
  const flight = (xa, ya, xb, yb) => {
    // Stringers, treads and an outer handrail from (xa, ya) up to (xb, yb).
    const n = Math.max(4, Math.round((yb - ya) / 0.21));
    for (const z of [0.06, depth - 0.04])
      quad(pos(xa, ya - 0.18, z), pos(xb, yb - 0.18, z), pos(xb, yb + 0.04, z), pos(xa, ya + 0.04, z), steel);
    for (let i = 1; i < n; i++) {
      const t = i / n,
        x = xa + (xb - xa) * t,
        y = ya + (yb - ya) * t;
      quad(pos(x - 0.12, y, 0.07), pos(x + 0.12, y, 0.07), pos(x + 0.12, y, depth - 0.05), pos(x - 0.12, y, depth - 0.05), 0x5b6066);
    }
    strut([xa, ya + 0.95, depth - 0.03], [xb, yb + 0.95, depth - 0.03], 0.045, steel);
    strut([(xa + xb) / 2, (ya + yb) / 2, depth - 0.03], [(xa + xb) / 2, (ya + yb) / 2 + 0.95, depth - 0.03], 0.035, steel);
  };
  // From the ground at the far end up to the first landing.
  flight(x0 + len - 0.2, 0, x0 + land, levels[0]);
  for (let k = 0; k < levels.length; k++) {
    const y = levels[k],
      cx = end(k),
      xa = cx - land / 2,
      xb = cx + land / 2;
    reliefLedge(xa, xb, y - 0.1, y, 0, depth, 0x5b6066);
    // Rails round the open sides of the landing, and its door into the building.
    wall(cx, y, depth, land, 1.0, 0x9a9ea2, 'rails', 1.3, 1);
    const side = k % 2 ? xb : xa;
    at(side, depth / 2, PI / 2, () => wall(0, y, 0, depth, 1.0, 0x9a9ea2, 'rails', 1.4, 1));
    box(cx, y + 1.0, depth, land, 0.045, 0.045, steel);
    box(cx, y, 0.03, 0.82, 2.02, 0.05, 0x8d8a84);
    homeFace(cx - 0.37, y + 0.02, cx + 0.37, y + 1.98, 0.058, 'doorSteel', 0xc9d2d6);
    if (k + 1 < levels.length) flight(k % 2 ? xa : xb, y, k % 2 ? x0 + land : x0 + len - land, levels[k + 1]);
    // Posts down to the ground at the outer corners of the lowest landing.
    if (k === 0) for (const x of [xa + 0.04, xb - 0.04]) box(x, 0, depth - 0.04, 0.07, y - 0.1, 0.07, steel);
  }
}
// The detail layer builds a sector in one combine() pass; this remembers the
// pass each building's roof was drawn in, so each roof is drawn once. Passes
// are numbered through a WeakMap, so no finished batch is kept alive.
const reliefRoofs = new Map(),
  reliefPasses = new WeakMap();
let reliefPassCount = 0;
function reliefRoofOnce(seed) {
  const b = reliefBuilding(seed);
  if (!reliefPasses.has(batch)) reliefPasses.set(batch, ++reliefPassCount);
  const pass = reliefPasses.get(batch);
  if (!b || !b.look || reliefRoofs.get(seed) === pass) return;
  reliefRoofs.set(seed, pass);
  const keep = frame;
  frame = [0, 0, 1, 0];
  try {
    if (b.look.pitched && b.look.roofShape) reliefTiledRoof(b, b.look);
    else reliefFlatRoof(b.look.cut ? roofRing(b, b.look) : b, b.look);
  } finally {
    frame = keep;
  }
}
// A point of the footprint pulled towards its centre by t, if it is inside.
function reliefInside(b, u, v, half) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => inside(u + i * half, v + j * half, b.p));
}
// Where the city layer's roof furniture stands (buildingTop and billboard in
// buildings-roofs.js and buildings-signs.js): a test for a square of half
// size half at (u, v).
function reliefKeepOut(b, look) {
  const tests = [];
  if (look.roofSpot) {
    const [x, z, angle, pw, pd] = look.roofSpot,
      c = Math.cos(angle),
      s = Math.sin(angle);
    // Towers add a lift overrun on the left and may screen the plant on the
    // right (buildingTop in buildings-roofs.js).
    const left = look.tower ? 2.4 : 0,
      wide = look.tower ? 1.1 : 0.6;
    tests.push((u, v, half) => {
      const lx = (u - x) * c + (v - z) * s,
        lz = -(u - x) * s + (v - z) * c;
      return (lx > -pw / 2 - 0.5 - left - half && lx < pw / 2 + 0.5 + half && Math.abs(lz) < pd / 2 + 0.5 + half) || (lx > 0 && lx < pw / 2 + 5.4 + half && Math.abs(lz) < wide + half);
    });
  }
  if (look.roofTank) {
    const [x, z, r] = look.roofTank;
    tests.push((u, v, half) => Math.abs(u - x) < r + half + 0.2 && Math.abs(v - z) < r + half + 0.2);
  }
  if ((look.billboard || look.frame) && look.road) {
    const [a, c, d, e] = look.road,
      angle = Math.atan2(e - c, d - a),
      bw = clamp(Math.sqrt(look.area) * 0.7, 5, 11),
      co = Math.cos(angle),
      si = Math.sin(angle);
    tests.push((u, v, half) => {
      const lx = (u - b.x) * co + (v - b.z) * si,
        lz = -(u - b.x) * si + (v - b.z) * co;
      return Math.abs(lx) < bw / 2 + 0.4 + half && Math.abs(lz) < 1.1 + half;
    });
  }
  return (u, v, half) => tests.some((t) => t(u, v, half));
}
function reliefFlatRoof(b, look) {
  const { x, z, p, height: h, floors, seed } = b,
    r = random(seed ^ 0x1f83d9ab),
    roofTop = h + look.parapet,
    taken = reliefKeepOut(b, look),
    corners = [];
  for (let i = 0; i < p.length; i += 2) corners.push([p[i], p[i + 1]]);
  // Steel safety railing along the parapets of taller blocks.
  if (floors >= 4 && r() < 0.5) {
    const tint = [0x9a9ea2, 0x6f7377, 0xb7b4ac][Math.floor(r() * 3)];
    edges(
      p,
      (a, c, d, e) =>
        segment(d, e, a, c, (w) => {
          if (w < 1.2) return;
          wall(0, roofTop, -0.12, w - 0.2, 1.05, tint, 'rails', Math.max(1, Math.round(w / 1.1)), 1);
          box(0, roofTop + 1.05, -0.12, w - 0.2, 0.045, 0.05, tint);
        }),
      true,
    );
  }
  if (floors <= 3) return reliefLowRoof(b, look);
  // A recessed top floor carries the plant in the city layer; its terrace
  // keeps only the railing.
  const area = b.area ?? look.area;
  if (area < 45 || look.crown) return;
  // Spots near the corners, a third of the way in, that are inside the roof.
  const spots = corners
    .map(([u, v]) => [x + (u - x) * 0.62, z + (v - z) * 0.62])
    .filter(([u, v]) => reliefInside(b, u, v, 0.9) && !taken(u, v, 0.7));
  const take = () => (spots.length ? spots.splice(Math.floor(r() * spots.length), 1)[0] : null);
  if (r() < 0.45) {
    const s = take();
    if (s) reliefDish(s[0], s[1], h, 0.32 + r() * 0.2);
  }
  if (area > 260 && floors >= 6 && r() < 0.55) {
    const s = take();
    if (s && reliefInside(b, s[0], s[1], 1.6) && !taken(s[0], s[1], 1.5)) reliefTower(s[0], s[1], h, r);
  } else if (floors <= 5 && r() < 0.4) {
    const s = take();
    if (s && reliefInside(b, s[0], s[1], 1.1) && !taken(s[0], s[1], 1.1)) reliefTank(s[0], s[1], h, r);
  }
  if (r() < 0.35) {
    const s = take();
    if (s) reliefMast(s[0], s[1], h, 2 + r() * 2.5, r);
  }
}
// Low flat roofs: a laundry deck on posts (monohoshi-dai) on some houses,
// a TV mast on others.
function reliefLowRoof(b, look) {
  const { x, z, height: h, seed } = b,
    r = random(seed ^ 0x0badf00d);
  if (look.area < 28 || look.area > 300) return;
  const taken = reliefKeepOut(b, look);
  if (r() < 0.32 && reliefInside(b, x, z, 1.5) && !taken(x, z, 1.5)) {
    const yaw = r() * PI,
      top = h + 0.7,
      wood = [0x8d8a84, 0x9a7b5c, 0xb7b9b8][Math.floor(r() * 3)];
    at(x, z, yaw, () => {
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(i * 1.1, h, j * 0.8, 0.07, 0.7 + 0.95, 0.07, wood);
      box(0, top - 0.06, 0, 2.3, 0.06, 1.7, wood);
      for (let k = -1; k <= 1; k += 2) {
        wall(0, top, k * 0.85, 2.2, 0.9, wood, 'rails', 3, 1);
        at(k * 1.15, 0, PI / 2, () => wall(0, top, 0, 1.6, 0.9, wood, 'rails', 2, 1));
      }
      box(0, top + 0.9, 0.85, 2.3, 0.04, 0.05, wood);
      box(0, top + 0.9, -0.85, 2.3, 0.04, 0.05, wood);
      // Two poles on T-posts with the day's washing.
      for (const s of [-1, 1]) strut([s * 1.0, top, 0], [s * 1.0, top + 1.75, 0], 0.05, 0x9fa3a6);
      for (const zz of [-0.35, 0.35]) {
        strut([-1.0, top + 1.7, zz], [1.0, top + 1.7, zz], 0.035, 0x9fa3a6);
        for (let u = -0.85; u < 0.75; u += 0.3 + r() * 0.2)
          if (r() < 0.75) {
            const cw = 0.24 + r() * 0.3,
              ch = 0.35 + r() * 0.55;
            wall(u + cw / 2, top + 1.66 - ch, zz, cw, ch, laundryColors[Math.floor(r() * 8)]);
          }
      }
      for (const s of [-1, 1]) strut([s * 1.0, top + 1.7, -0.4], [s * 1.0, top + 1.7, 0.4], 0.04, 0x9fa3a6);
    });
  } else if (r() < 0.45) {
    const p = b.p,
      k = 2 * Math.floor(r() * (p.length / 2)),
      u = x + (p[k] - x) * 0.7,
      v = z + (p[k + 1] - z) * 0.7;
    if (reliefInside(b, u, v, 0.4) && !taken(u, v, 0.4)) reliefMast(u, v, h, 2 + r() * 1.8, r);
  }
}
// A satellite dish on a short stand, turned to the south-west and up.
function reliefDish(x, z, y, rad) {
  const az = (225 * PI) / 180,
    el = (38 * PI) / 180,
    n = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)],
    side = [Math.cos(az), 0, Math.sin(az)],
    up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]],
    c = [x, y + 0.75 + rad, z],
    apex = c.map((v, i) => v - n[i] * rad * 0.35),
    rim = (k) => {
      const a = (k * 2 * PI) / 12;
      return c.map((v, i) => v + (side[i] * Math.cos(a) + up[i] * Math.sin(a)) * rad);
    };
  for (let k = 0; k < 12; k++) quad(rim(k), rim(k + 1), apex, apex, 0xe8e6e0);
  box(x, y, z, 0.3, 0.06, 0.3, 0x55595d);
  strut([x, y + 0.06, z], [apex[0], apex[1], apex[2]], 0.05, 0x77797c);
  const low = rim(9),
    focus = c.map((v, i) => v + n[i] * rad * 0.9);
  strut(low, focus, 0.025, 0x8a8c8e);
  box(focus[0], focus[1] - 0.04, focus[2], 0.07, 0.08, 0.07, 0x3a3b3e);
}
// A cooling tower: louvred casing and a fan shroud on top.
function reliefTower(x, z, y, r) {
  const s = 1.7 + r() * 0.6;
  at(x, z, r() * PI, () => {
    box(0, y, 0, s + 0.2, 0.25, s + 0.2, 0x55595d);
    box(0, y + 0.25, 0, s, 1.5, s, 0xb9bcbc);
    for (let k = 0; k < 5; k++) box(0, y + 0.45 + k * 0.24, 0, s + 0.03, 0.05, s + 0.03, 0x8a8e90);
    pole(0, y + 1.75, 0, s * 0.42, 0.55, 0x9da2a5, 12, s * 0.4);
    pole(0, y + 2.28, 0, s * 0.38, 0.03, 0x2e3134, 12, s * 0.38);
  });
}
// A round water tank on four legs.
function reliefTank(x, z, y, r) {
  const rad = 0.65 + r() * 0.3,
    legs = 0.8 + r() * 0.6,
    tint = [0xd8d3c4, 0x9fb5bd, 0xe6e2d8][Math.floor(r() * 3)];
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
    strut([x + i * rad * 0.62, y, z + j * rad * 0.62], [x + i * rad * 0.62, y + legs, z + j * rad * 0.62], 0.08, reliefSteel);
  box(x, y + legs - 0.06, z, rad * 1.6, 0.06, rad * 1.6, reliefSteel);
  pole(x, y + legs, z, rad, 1.3, tint, 12);
  pole(x, y + legs + 1.3, z, rad, 0.22, tint, 12, 0.14);
}
// A TV mast with a Yagi antenna, and two guy wires on a flat roof.
function reliefMast(x, z, y, mh, r, wires = true) {
  const yaw = r() * PI;
  strut([x, y, z], [x, y + mh, z], 0.05, 0x7a7e82);
  at(x, z, yaw, () => {
    const t = y + mh - 0.2;
    strut([-0.8, t, 0], [0.8, t, 0], 0.03, 0x8e9295);
    for (let k = 0; k < 7; k++) {
      const u = -0.7 + k * 0.23,
        half = 0.32 - k * 0.025;
      strut([u, t, -half], [u, t, half], 0.018, 0x9a9ea1);
    }
  });
  if (wires) for (const s of [-1, 1]) strut([x, y + mh * 0.75, z], [x + s * 1.1, y, z + s * 0.6], 0.012, 0x55585b);
}
// Up close a tiled house roof gets its ridge-end tiles, a capping course,
// round tile ends and a gutter along the eaves, sometimes a solar water
// heater and a TV antenna. roofShape comes from pitchedRoof().
function reliefTiledRoof(b, look) {
  const { A, B, eave, rise, h, hip } = look.roofShape,
    r = random(b.seed ^ 0x51f15e7a),
    ridgeY = h + rise - 0.06,
    dark = 0x3b3d41;
  segment(A[0], A[1], B[0], B[1], (l) => {
    // Capping course and the ridge-end tiles (onigawara).
    box(0, ridgeY + 0.16, 0, l + 0.06, 0.09, 0.16, dark);
    for (const s of [-1, 1]) {
      box(s * (l / 2 + 0.02), ridgeY - 0.04, 0, 0.16, 0.42, 0.36, dark);
      box(s * (l / 2 + 0.04), ridgeY + 0.3, 0, 0.12, 0.1, 0.22, 0x2e3033);
    }
  });
  // The long eaves: a fascia of round tile ends and a half-round gutter.
  for (const [i, j] of [[0, 1], [2, 3]]) {
    const [ax, ay, az] = eave[i],
      [bx, , bz] = eave[j];
    segment(ax, az, bx, bz, (l) => {
      homeFace(-l / 2, ay - 0.14, l / 2, ay + 0.02, 0, 'kawara', 0xd0d0d0);
      reliefLedge(-l / 2 + 0.05, l / 2 - 0.05, ay - 0.26, ay - 0.13, 0.06, -0.06, 0xa9aba9);
    });
  }
  if (hip)
    for (const [i, top] of [[1, B], [2, B], [3, A], [0, A]])
      strut([eave[i][0], eave[i][1] + 0.05, eave[i][2]], [top[0], ridgeY + 0.1, top[1]], 0.14, dark);
  // The heater goes on the long slope that looks south (its eave lies further south).
  if (r() < 0.24) {
    const [i, j, P, Q] = eave[0][2] + eave[1][2] > eave[2][2] + eave[3][2] ? [0, 1, A, B] : [2, 3, B, A];
    reliefHeater(eave[i], eave[j], [Q[0], ridgeY, Q[1]], [P[0], ridgeY, P[1]], r);
  }
  if (r() < 0.42) {
    const t = 0.25 + r() * 0.5,
      mx = A[0] + (B[0] - A[0]) * t,
      mz = A[1] + (B[1] - A[1]) * t;
    reliefMast(mx, mz, ridgeY + 0.1, 1.6 + r() * 1.2, r, false);
  }
}
// A solar water heater lying on a slope given by its eave (e0, e1) and the
// ridge points above them (t1 over e1, t0 over e0): collector and tank.
function reliefHeater(e0, e1, t1, t0, r) {
  const at2 = (s, t) => [0, 1, 2].map((k) => (e0[k] + (e1[k] - e0[k]) * s) * (1 - t) + (t0[k] + (t1[k] - t0[k]) * s) * t),
    a = at2(0.5, 0),
    b = at2(0.6, 0),
    c = at2(0.5, 1),
    u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const ln = Math.hypot(...n) || 1;
  n = n.map((k) => k / ln);
  if (n[1] < 0) n = n.map((k) => -k);
  const along = Math.hypot(e1[0] - e0[0], e1[2] - e0[2]);
  if (along < 3.2) return;
  const half = Math.min(1.1, along * 0.2) / along,
    s0 = 0.5 - half + (r() - 0.5) * 0.2,
    s1 = s0 + 2 * half,
    lift = (p, k) => p.map((q, i) => q + n[i] * k);
  const p00 = lift(at2(s0, 0.3), 0.14),
    p10 = lift(at2(s1, 0.3), 0.14),
    p11 = lift(at2(s1, 0.72), 0.3),
    p01 = lift(at2(s0, 0.72), 0.3);
  homeQuad(p00, p10, p11, p01, 'solar');
  quad(p01, p11, p10, p00, 0x55595d);
  // The tank along the top edge, and legs down to the tiles.
  const q0 = lift(at2(s0, 0.78), 0.42),
    q1 = lift(at2(s1, 0.78), 0.42);
  strut(q0, q1, 0.34, 0xe9e6de);
  for (const p of [p00, p10]) strut(p, lift(p, -0.16), 0.04, 0x8d9093);
  for (const s of [s0, s1]) strut(lift(at2(s, 0.78), 0.28), lift(at2(s, 0.78), 0), 0.05, 0x8d9093);
}
// A quad with a whole atlas cell on four world points.
function homeQuad(a, b, c, d, cell) {
  const [cx, cy, cw, ch] = homeCells[cell],
    u0 = cx / homeSize,
    v0 = 1 - (cy + ch) / homeSize;
  quad(pos(...a), pos(...b), pos(...c), pos(...d), white, 'homeAtlas', cw / homeSize, ch / homeSize, u0, v0);
}
