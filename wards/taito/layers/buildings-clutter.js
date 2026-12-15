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
    cell = f >= 6 ? f - 6 : -1,
    storey = floors > 1 ? (h - first) / (floors - 1) : h,
    balconies = ([1, 3, 5].includes(f) || cell === facadeCell.beige) && w > 5,
    homes = cell < 0 ? f !== 2 : ![facadeCell.curtain, facadeCell.brown].includes(cell),
    bays = Math.max(1, Math.round(w / 3.6));
  if (cell === facadeCell.beige && w > 5)
    for (let i = 1; i < floors; i++) {
      const y = first + (i - 1) * storey,
        solid = (seed >> 3) % 2;
      box(0, y - 0.09, 0.07, w, 0.17, 0.8, 0xc9c2b6);
      if (solid) wall(0, y + 0.08, 0.465, w, 0.92, 0xd8d0c2);
      else {
        wall(0, y, 0.47, w, 0.88, 0xbbbdba, 'rails', Math.round(w / 0.65), 1);
        box(0, y + 0.88, 0.47, w, 0.055, 0.055, dark);
      }
    }
  let units = 0;
  for (let i = 1; i < floors && i < 14; i++) {
    const y = first + (i - 1) * storey;
    if (balconies) {
      if (r() < 0.32) {
        // Laundry pole across part of the balcony, with clothes on hangers.
        const span = Math.min(w - 1, 1.8 + r() * 1.4),
          x0 = -w / 2 + 0.5 + r() * (w - 1 - span);
        strut([x0, y + 1.78, 0.28], [x0 + span, y + 1.78, 0.28], 0.035, 0x9fa3a6);
        for (let x = x0 + 0.15; x < x0 + span - 0.3; x += 0.32 + r() * 0.22) {
          const cw = 0.26 + r() * 0.26,
            ch = 0.38 + r() * 0.45;
          wall(x + cw / 2, y + 1.74 - ch, 0.28, cw, ch, laundryColors[Math.floor(r() * 8)]);
        }
      } else if (r() < 0.16) {
        // A futon airing over the balcony rail.
        const fw = 1 + r() * 0.5,
          x = -w / 2 + 0.6 + fw / 2 + r() * (w - 1.2 - fw),
          tint = [0xf1eee6, 0xe7c9c4, 0xc9d6e6, 0xe9dfc2][Math.floor(r() * 4)];
        wall(x, y + 0.32, 0.52, fw, 0.62, tint);
        quad(pos(x - fw / 2, y + 0.94, 0.52), pos(x + fw / 2, y + 0.94, 0.52), pos(x + fw / 2, y + 0.94, 0.4), pos(x - fw / 2, y + 0.94, 0.4), tint);
        wall(x, y + 0.5, 0.4, fw, 0.44, tint);
      }
      if (r() < 0.45 && units < 8) {
        units++;
        const x = -w / 2 + 0.8 + r() * (w - 1.6);
        box(x, y + 0.02, 0.2, 0.78, 0.56, 0.28, 0xdedbd2);
        wall(x - 0.1, y + 0.05, 0.345, 0.5, 0.48, white, 'compressor');
      }
    } else if (homes)
      for (let j = 0; j < bays && units < 8; j++)
        if (r() < 0.2) {
          // Outdoor unit on a wall bracket beside a window.
          units++;
          const x = clamp(((j + 0.5) * w) / bays - w / 2 + (r() < 0.5 ? -1 : 1) * 1.08, -w / 2 + 0.5, w / 2 - 0.5),
            yy = y + 0.12;
          box(x, yy, 0.21, 0.78, 0.55, 0.28, 0xe2dfd7);
          wall(x - 0.1, yy + 0.04, 0.355, 0.5, 0.47, white, 'compressor');
          strut([x - 0.3, yy - 0.02, 0.06], [x - 0.3, yy - 0.02, 0.36], 0.04, 0x8d9093);
          strut([x + 0.3, yy - 0.02, 0.06], [x + 0.3, yy - 0.02, 0.36], 0.04, 0x8d9093);
        }
  }
  if (shop) return;
  // Street walls get their entrance, meters and letterboxes from houseFront
  // (homes.js); on other walls it keeps clear of what is placed here.
  const home = typeof homePlan === 'function';
  if (home && homePlan(w, h, first, floors, f, seed).front) return;
  const right = w / 2 - 0.5;
  if (w > 4.2 && r() < 0.3) {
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
  const flat = cell === facadeCell.alc || cell === facadeCell.mortar || f === 0,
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
