// Small things on walls, streamed with the nearby detail layer: wall-bracket
// air conditioners, balconies with laundry and futons, roller shutters,
// mailbox rows, meters and gas pipes, and open-corridor stairs on small
// apartment blocks. Runs in the wall frame from buildingDetail(); f is the
// façade index from house(), with painted cells from 6.
const laundryColors = [0xf4f2ec, 0x9fb9d6, 0xe9b7b9, 0x2f3b52, 0xb5b5b0, 0xe8d58a, 0xffffff, 0x7f9a83];
function utilityQuad(x0, y0, x1, y1, z, part) {
  // Parts of the utility cell: 0 shutter (upper half), 1 mailboxes, 2 meters.
  const [ou, ov, u, v] = [[0.004, 0.505, 0.992, 0.49], [0.004, 0.004, 0.49, 0.49], [0.506, 0.004, 0.49, 0.49]][part];
  quad(pos(x0, y0, z), pos(x1, y0, z), pos(x1, y1, z), pos(x0, y1, z), white, 'facadeMix', u, v, 8 * 64 + ou, ov);
}
function wallClutter(w, h, first, floors, f, seed, shop) {
  const r = random(seed ^ Math.round(w * 1013)),
    // The house layer's plan for this wall (street front or side) and the
    // relief layer's extras: a fire escape, a second downpipe.
    plan = !shop && typeof homePlan === 'function' ? homePlan(w, h, first, floors, f, seed) : null,
    front = shop || !!(plan && plan.front),
    // f is what house() passes on (a tower shows the house layer an older
    // cell); fc is the cell this wall really wears (towers-systems.js).
    tower = typeof reliefBuilding === 'function' && typeof towerFaceCell === 'function' ? reliefBuilding(seed)?.look : null,
    fc = tower && tower.tower && tower.cell >= 0 ? 6 + towerFaceCell(tower, w, front) : f,
    cell = fc >= 6 ? fc - 6 : -1,
    storey = floors > 1 ? (h - first) / (floors - 1) : h,
    // A blank side wall (facadeBlankWall) has no windows to dress or balconies
    // to hang things from.
    blankOf = typeof facadeBlankWall === 'function' && typeof reliefBuilding === 'function' && reliefBuilding(seed) ? facadeLook(reliefBuilding(seed)) : null,
    blank = !!(blankOf && blankOf.blank && facadeBlankWall(blankOf, w, h, floors, shop)),
    balconies = ([1, 3, 5].includes(fc) || cell === facadeCell.beige) && w > 5 && !blank,
    homes = cell < 0 ? fc !== 2 : ![facadeCell.curtain, facadeCell.brown, facadeCell.balcony, facadeCell.railing, facadeCell.corridor, facadeCell.office, facadeCell.ribbon, facadeCell.lobby].includes(cell),
    bays = Math.max(1, Math.round(w / 3.6)),
    bw = w / bays,
    esc = plan && plan.escape,
    extra = random(seed ^ Math.round(w * 2477) ^ 0x5f3759df),
    relief = typeof reliefWindows === 'function',
    own = relief ? reliefBuilding(seed)?.p : null,
    // Nothing may reach into a taller neighbour standing against the wall.
    open = (x0, x1, y, z = 0.16) => {
      if (!relief) return true;
      for (let x = x0; ; x += 1.5) {
        const xx = Math.min(x, x1);
        if (reliefTaller(...world(xx, z), y, own)) return false;
        if (xx >= x1) return true;
      }
    },
    pipe = !shop && w > 8 && floors >= 3 && !(plan && plan.fence) && extra() < 0.55 && open(w / 2 - 0.3, w / 2 - 0.1, 0),
    // The wall the tenant signs cover (tenantPlan in buildings-signs.js),
    // planned from the building's own top, as house() drew them.
    signer = shop && relief ? reliefBuilding(seed) : null,
    keep = signer && signer.look && signer.look.signs && w > 4.2 ? tenantPlan(w, signer.height, first, signer.floors, signer.look, seed).keep : null,
    signed = (x0, x1, y0, y1) => !!keep && keep.some(([a, c, d, e]) => x1 > a && x0 < c && y1 > d && y0 < e);
  let columns = false;
  if (relief) {
    // Signs and the fire escape keep the relief off their part of the wall.
    const b = reliefBuilding(seed),
      look = b && b.look,
      signs = !!keep;
    // z: how far out from the wall the relief reaches (deep balconies).
    const clear = (x0, x1, y0, y1, z) => {
      if (shop && x1 > -w * 0.42 - 0.3 && x0 < -w * 0.42 + 0.3 && y1 > 3.3 && y0 < 6.3) return false;
      if (signed(x0, x1, y0, y1)) return false;
      if (esc && x1 > esc.x0 - 0.3 && x0 < esc.x0 + esc.len + 0.3) return false;
      if (pipe && x1 > w / 2 - 0.3) return false;
      return open(x0, x1, y0, z);
    };
    if (!blank) columns = reliefWindows(w, h, first, floors, fc, front, clear, look ? look.wall : 0xd0ccc3, !!(look && look.base && front && look.tower), seed);
    if (signs) tenantGlassSigns(w, b.height, first, b.floors, look, seed, (i) => reliefRect(fc, i));
    if (pipe) reliefPipe(w, h, -0.04, seed % 2 ? 0x918b82 : 0xbab9b1);
    reliefRoofOnce(seed);
  }
  const green = random(seed ^ Math.round(w * 733) ^ 0x2545f491);
  if (cell === facadeCell.beige && w > 5 && !blank) {
    // Each building's own balustrade (towerBalconyLook in towers-relief.js):
    // a solid parapet with its coping, steel bars, or ribbed or punched steel
    // sheet, over a slab with a drip along its edge.
    const d = typeof towerBalconyLook === 'function' ? towerBalconyLook(facadeCell.railing, seed) : null,
      kind = d ? d.kind : (seed >> 3) % 2 ? 'parapet' : 'bars';
    for (let i = 1; i < floors; i++) {
      const y = first + (i - 1) * storey;
      box(0, y - 0.09, 0.07, w, 0.17, 0.8, d ? towerTint(d.slab, 0.93) : 0xc9c2b6);
      if (d) wall(0, y - 0.13, 0.47, w, 0.04, towerTint(d.slab, 0.72));
      if (kind === 'parapet') {
        wall(0, y + 0.08, 0.465, w, 0.92, d ? d.wall : 0xd8d0c2);
        if (d) box(0, y + 0.98, 0.43, w, 0.05, 0.1, towerTint(d.wall, 0.86));
      } else if (kind === 'bars') {
        wall(0, y, 0.47, w, 0.88, d ? towerTint(d.rail, 1.35) : 0xbbbdba, 'rails', Math.round(w / 0.65), 1);
        box(0, y + 0.88, 0.47, w, 0.055, 0.055, d ? d.rail : dark);
      } else {
        homeTiled(-w / 2, y + 0.1, w / 2, y + 0.92, 0.465, kind, kind === 'ribbed' ? 1.2 : 0.9, 0.82, d.panel);
        box(0, y + 0.92, 0.47, w, 0.05, 0.05, d.rail);
      }
    }
  }
  // A place inside one balcony bay for something of width span: the bay
  // and a fraction t across the room left in it.
  const inBay = (t, span) => {
    const k = Math.min(bays - 1, Math.floor(t * bays)),
      f2 = t * bays - k;
    return [k, -w / 2 + k * bw + 0.25 + f2 * Math.max(0, bw - 0.5 - span)];
  };
  let units = 0;
  for (let i = 1; i < floors && i < 14; i++) {
    const y = first + (i - 1) * storey;
    if (balconies) {
      const busy = new Set();
      if (r() < 0.32) {
        // Laundry pole across part of one balcony, with clothes on hangers.
        const span = Math.min(bw - 0.6, 1.8 + r() * 1.4),
          [k, x0] = inBay(r(), span);
        busy.add(k);
        strut([x0, y + 1.78, 0.28], [x0 + span, y + 1.78, 0.28], 0.035, 0x9fa3a6);
        for (let x = x0 + 0.15; x < x0 + span - 0.3; x += 0.32 + r() * 0.22) {
          const cw = 0.26 + r() * 0.26,
            ch = 0.38 + r() * 0.45,
            tint = laundryColors[Math.floor(r() * 8)];
          // Clothes on hangers swing in the wind (wind.js).
          if (typeof windLinen === 'function') windLinen(x + cw / 2, y + 1.74 - ch, 0.28, cw, ch, tint, windPhase(x, y));
          else wall(x + cw / 2, y + 1.74 - ch, 0.28, cw, ch, tint);
        }
        if (typeof windSpot === 'function') windSpot(...pos(x0 + span / 2, y + 1.4, 0.28), span / 2 + 0.3, 40);
      } else if (r() < 0.16) {
        // A futon airing over the balcony rail.
        const fw = Math.min(bw - 0.7, 1 + r() * 0.5),
          [k, x0] = inBay(r(), fw),
          x = x0 + fw / 2,
          tint = [0xf1eee6, 0xe7c9c4, 0xc9d6e6, 0xe9dfc2][Math.floor(r() * 4)];
        busy.add(k);
        wall(x, y + 0.32, 0.52, fw, 0.62, tint);
        quad(pos(x - fw / 2, y + 0.94, 0.52), pos(x + fw / 2, y + 0.94, 0.52), pos(x + fw / 2, y + 0.94, 0.4), pos(x - fw / 2, y + 0.94, 0.4), tint);
        wall(x, y + 0.5, 0.4, fw, 0.44, tint);
      }
      if (r() < 0.45 && units < 8) {
        units++;
        const [k, x0] = inBay(r(), 0.78),
          x = x0 + 0.39;
        busy.add(k);
        box(x, y + 0.02, 0.2, 0.78, 0.56, 0.28, 0xdedbd2);
        wall(x - 0.1, y + 0.05, 0.345, 0.5, 0.48, white, 'compressor');
      }
      if (front && bw > 1.6) reliefBalcony(w, y, storey, bays, busy, green);
    } else if (homes || blank)
      for (let j = 0; j < bays && units < 8; j++)
        if (r() < 0.2) {
          // Outdoor unit on a wall bracket beside a window, its pipe cover
          // running up past the window into the wall.
          const centre = ((j + 0.5) * w) / bays - w / 2,
            out = r() < 0.5 ? -1 : 1,
            x = clamp(centre + out * 1.08, -w / 2 + 0.5, w / 2 - (pipe ? 0.8 : 0.5)),
            yy = y + 0.12;
          if (esc && x + 0.5 > esc.x0 - 0.2 && x - 0.5 < esc.x0 + esc.len + 0.2) continue;
          if (i === 1 && plan && plan.balcony && x + 0.95 > plan.balcony[0] && x - 0.95 < plan.balcony[1]) continue;
          if (!open(x - 0.4, x + 0.4, yy, 0.3) || signed(x - 0.45, x + 0.45, yy, yy + 0.6)) continue;
          units++;
          box(x, yy, 0.21, 0.78, 0.55, 0.28, 0xe2dfd7);
          wall(x - 0.1, yy + 0.04, 0.355, 0.5, 0.47, white, 'compressor');
          strut([x - 0.3, yy - 0.02, 0.06], [x - 0.3, yy - 0.02, 0.36], 0.04, 0x8d9093);
          strut([x + 0.3, yy - 0.02, 0.06], [x + 0.3, yy - 0.02, 0.36], 0.04, 0x8d9093);
          const rect = typeof reliefRect === 'function' ? reliefRect(fc, j) : null,
            side = x >= centre ? 1 : -1,
            dx = x + side * 0.46;
          if (rect && front && Math.abs(dx) < w / 2 - 0.3) {
            const x0 = -w / 2 + (j + rect[0]) * bw - 0.25,
              x1 = -w / 2 + (j + rect[2]) * bw + 0.25;
            // Clear of the window and of a column on the bay line.
            const line = Math.abs(((dx + w / 2) / bw) - Math.round((dx + w / 2) / bw)) * bw;
            if ((dx < x0 || dx > x1) && (!columns || line > 0.3)) reliefDuct(dx, yy + 0.22, Math.min(storey * 0.62, (rect[3] - 0.04) * storey));
          }
        }
  }
  if (shop) return;
  // Street walls get their entrance, meters and letterboxes from houseFront
  // (homes.js); on other walls it keeps clear of what is placed here.
  const home = typeof homePlan === 'function';
  if (home && plan.front) return;
  const right = w / 2 - 0.5;
  if (w > 4.2 && r() < 0.3 && !esc) {
    // Roller shutter over a garage or store room.
    const sw = Math.min(w - 1.6, 2.4 + r() * 0.8),
      x = -w / 2 + 0.8 + sw / 2 + r() * (w - 1.6 - sw),
      top = Math.min(2.5, first - 0.3);
    if (home) homeTaken(x - sw / 2, x + sw / 2);
    utilityQuad(x - sw / 2, 0, x + sw / 2, top, 0.035, 0);
    box(x, top, 0.16, sw + 0.12, 0.34, 0.32, 0x9a9d9e);
    for (const s of [-1, 1]) box(x + (s * (sw + 0.04)) / 2, 0, 0.05, 0.07, top, 0.09, 0x878a8b);
    return;
  }
  if (homes && w > 3.5 && r() < 0.55) {
    // Mailbox row beside the entrance.
    if (home) homeTaken(right - 1.2, right);
    box(right - 0.6, 0.82, 0.17, 1.2, 0.64, 0.3, 0xa9adb0);
    utilityQuad(right - 1.18, 0.85, right - 0.02, 1.43, 0.322, 1);
  }
  if (r() < 0.65) {
    // Electric meters and a yellow gas riser.
    const x = right - (homes ? 1.7 : 0.4);
    if (home) homeTaken(x - 0.25, x + 0.47);
    box(x, 1.25, 0.09, 0.46, 0.56, 0.15, 0xd8d6cd);
    utilityQuad(x - 0.2, 1.28, x + 0.2, 1.78, 0.166, 2);
    box(x + 0.42, 0, 0.07, 0.055, Math.min(first, 2.9), 0.055, 0xd6b443);
    box(x + 0.05, 0.62, 0.07, 0.8, 0.055, 0.055, 0xd6b443);
  }
  // Open corridor and steel stair on small apartment blocks, away from the street.
  const flat = cell === facadeCell.alc || cell === facadeCell.mortar || fc === 0,
    run = first * 1.18;
  if (flat && floors >= 2 && floors <= 3 && w > run + 4 && r() < 0.6) {
    const [u, v] = world(0, 2.4);
    if (nearRoad(u, v)) return;
    const xc = w / 2 - run - 0.3,
      steel = 0x5b6066,
      n = Math.round(first / 0.21);
    for (const zz of [0.1, 1.0])
      quad(pos(xc + run, -0.02, zz), pos(xc, first - 0.12, zz), pos(xc, first + 0.12, zz), pos(xc + run, 0.22, zz), steel);
    for (let i = 1; i < n; i++) {
      const t = i / n,
        x = xc + run * (1 - t),
        y = first * t;
      quad(pos(x - 0.12, y, 0.12), pos(x + 0.12, y, 0.12), pos(x + 0.12, y, 0.98), pos(x - 0.12, y, 0.98), 0x6d7177);
    }
    strut([xc + run, 0.9, 1.0], [xc, first + 0.95, 1.0], 0.05, steel);
    box((xc - w / 2) / 2, first - 0.14, 0.56, xc + w / 2, 0.14, 1.0, 0xa9a69e);
    wall((xc - w / 2) / 2, first, 1.04, xc + w / 2, 1.0, 0xbbbdba, 'rails', Math.round((xc + w / 2) / 0.65), 1);
    box((xc - w / 2) / 2, first + 1.0, 1.04, xc + w / 2, 0.05, 0.06, steel);
    for (let x = -w / 2 + 1.2; x < xc - 0.6; x += 3.1) {
      wall(x, first, 0.014, 0.82, 2.0, 0x6e6457);
      wall(x, 0, 0.014, 0.82, 2.0, 0x6e6457);
    }
  }
}
