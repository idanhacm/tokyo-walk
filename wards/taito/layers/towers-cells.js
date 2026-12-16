// Façade systems of Taitō's mid- and high-rise blocks, painted as extra cells
// of the façade atlas (facadeCells in buildings-facades.js): mansion fronts
// with continuous balconies behind frosted glass or steel bars, the open
// corridor side of a mansion with its doors and waist walls, an office
// curtain wall with spandrel glass, ribbon windows between metal spandrel
// panels, punched windows in tile between precast bands, and the clad,
// glazed base of a tower on a main road. Each painter draws one 512 px cell
// (two storeys of two 3.6 m bays) on the colour sheet c and its material on
// the mask m: black glass, grey trim (kept as painted), white wall (takes the
// building's colour). The façade shader reads that mask instead of window
// rectangles, so balustrades, slabs and doors can have any shape.
const towerTones = ['#000000', '#808080', '#ffffff'];
// A rectangle on the colour sheet (fill may be null) and on the mask
// (level 0 glass, 1 trim, 2 wall; undefined leaves the mask alone).
function towerRect(c, m, x, y, w, h, fill, level) {
  if (fill) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  }
  if (level !== undefined) {
    m.fillStyle = towerTones[level];
    m.fillRect(x, y, w, h);
  }
}
// Canvas row of bay height by (0 at the floor line, 1 at the next) in the
// storey whose top row is top.
const towerY = (top, by) => top + 256 - by * 256;
// A two-pane sliding door or window with its frame, on colour and mask.
function towerSliding(c, m, x0, y0, x1, y1, frame, rnd, styles = facadeStyles) {
  const w = x1 - x0,
    h = y1 - y0,
    style = styles[Math.floor(rnd() * styles.length)];
  towerRect(c, m, x0 - 7, y0 - 7, w + 14, h + 9, '#00000038', 1);
  towerRect(c, m, x0 - 4, y0 - 4, w + 8, h + 6, frame, 1);
  for (let i = 0; i < 2; i++) {
    const px = x0 + 2 + (i * w) / 2,
      pw = w / 2 - 4;
    facadeGlass(c, px, y0 + 2, pw, h - 4, i && rnd() < 0.35 ? 'dark' : style, rnd);
    towerRect(null, m, px, y0 + 2, pw, h - 4, null, 0);
  }
  towerRect(c, m, x0 + w / 2 - 3, y0, 6, h, frame, 1);
  // The head of the reveal shades the glass.
  const shade = c.createLinearGradient(0, y0, 0, y0 + 18);
  shade.addColorStop(0, '#00000060');
  shade.addColorStop(1, '#00000000');
  c.fillStyle = shade;
  c.fillRect(x0, y0, w, 18);
}
// The underside shadow a balcony slab or corridor roof casts on the wall below.
function towerShade(c, y, depth, alpha) {
  const g = c.createLinearGradient(0, y, 0, y + depth);
  g.addColorStop(0, 'rgba(0,0,0,' + alpha + ')');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, y, 512, depth);
}
// A slab edge across the cell: painted concrete over a drip groove.
function towerSlab(c, m, top, h, tone) {
  towerRect(c, m, 0, top, 512, h, tone, 1);
  towerRect(c, m, 0, top, 512, 2, '#ffffff40', 1);
  towerRect(c, m, 0, top + h, 512, 3, '#3f3c3a', 1);
}
// An outdoor unit standing on a balcony floor (fan grille, side vents).
function towerCondenser(c, x, y, w, h) {
  c.fillStyle = '#d9d7d0';
  c.fillRect(x, y, w, h);
  c.fillStyle = '#00000030';
  c.fillRect(x + w - 6, y, 6, h);
  c.fillStyle = '#6d7174';
  c.beginPath();
  c.arc(x + w * 0.38, y + h * 0.52, h * 0.36, 0, 2 * PI);
  c.fill();
  c.strokeStyle = '#b9bab5';
  c.lineWidth = 1.5;
  for (let r = h * 0.12; r < h * 0.36; r += h * 0.08) {
    c.beginPath();
    c.arc(x + w * 0.38, y + h * 0.52, r, 0, 2 * PI);
    c.stroke();
  }
  c.fillStyle = '#9a9b97';
  for (let j = y + 6; j < y + h - 4; j += 5) c.fillRect(x + w * 0.76, j, w * 0.18, 2);
}
// Leaves of a potted plant or two behind a balustrade.
function towerPlants(c, x, y, rnd) {
  for (let k = 0; k < 3; k++) {
    const px = x + k * 22 + rnd() * 8,
      ph = 22 + rnd() * 26;
    c.fillStyle = ['#9a5a3a', '#7d4a33', '#b9b3a7'][k % 3];
    c.fillRect(px - 7, y - 14, 14, 14);
    c.fillStyle = ['#3f5f33', '#56763f', '#2f4a2a'][Math.floor(rnd() * 3)];
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.ellipse(px + (rnd() - 0.5) * 18, y - 14 - rnd() * ph, 4 + rnd() * 5, 3 + rnd() * 4, rnd() * PI, 0, 2 * PI);
      c.fill();
    }
  }
}
// What stands on each of the four balconies of a cell: dealt from a
// shuffled hand, so a cell shows one of each and no column repeats a unit.
let towerHand = [];
function towerStuff(rnd) {
  if (!towerHand.length) {
    towerHand = ['unit', 'plants', 'unit', 'none'];
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [towerHand[i], towerHand[j]] = [towerHand[j], towerHand[i]];
    }
  }
  return towerHand.pop();
}
// Mansion front: sliding doors onto continuous balconies, frosted glass
// balustrades on aluminium posts, slab edges, partitions between dwellings
// at the cell edges and fine mosaic tile on the recessed wall.
function towerBalcony(c, rect, rnd, m) {
  facadeTiles(c, 12, 12, (r) => 'hsl(' + (32 + r() * 10) + ' ' + (8 + r() * 10) + '% ' + (76 + r() * 9) + '%)', '#a49e94', rnd, false);
  facadeGrain(c, rnd, 5000);
  for (const top of [0, 256]) {
    const y0 = towerY(top, rect[3]),
      y1 = top + 246,
      b0 = top + 164,
      b1 = top + 250;
    for (const bay of [0, 256]) towerSliding(c, m, bay + rect[0] * 256, y0, bay + rect[2] * 256, y1, '#b4b7b7', rnd);
    towerShade(c, top + 20, 76, 0.5);
    // What stands on the balcony floor shows through the frosted glass.
    for (const bay of [0, 256]) {
      const what = towerStuff(rnd);
      if (what === 'unit') towerCondenser(c, bay + 18 + rnd() * 140, top + 192, 74, 56);
      else if (what === 'plants') towerPlants(c, bay + 40 + rnd() * 120, b1, rnd);
    }
    c.fillStyle = 'rgba(214,224,229,0.8)';
    c.fillRect(0, b0, 512, b1 - b0);
    const sheen = c.createLinearGradient(0, b0, 0, b1);
    sheen.addColorStop(0, '#ffffff38');
    sheen.addColorStop(0.5, '#ffffff00');
    sheen.addColorStop(1, '#0000001c');
    c.fillStyle = sheen;
    c.fillRect(0, b0, 512, b1 - b0);
    towerRect(null, m, 0, b0 - 7, 512, top + 256 - b0 + 7, null, 1);
    c.fillStyle = '#a5a9aa';
    for (let x = 0; x <= 512; x += 128) c.fillRect(x - 2, b0, 4, b1 - b0);
    c.fillStyle = '#00000030';
    c.fillRect(0, b0 + 1, 512, 4);
    c.fillStyle = '#c3c7c8';
    c.fillRect(0, b0 - 7, 512, 7);
    c.fillStyle = '#eff1f1';
    c.fillRect(0, b0 - 7, 512, 2);
    c.fillStyle = '#d2cfc7';
    c.fillRect(0, b1, 512, top + 256 - b1);
    towerSlab(c, m, top, 18, '#dfdcd4');
    // Partition boards between dwellings, seen edge on.
    for (const x of [0, 505]) towerRect(c, m, x, top + 21, 7, b0 - top - 28, '#e7e5df', 1);
  }
  facadeStains(c, rnd, 8, 0.06);
}
// Mansion front with steel bar balustrades on a low concrete upstand:
// condensers, plants and the foot of the doors show between the bars.
function towerRailing(c, rect, rnd, m) {
  facadeTiles(c, 22, 8, (r) => 'hsl(' + (22 + r() * 10) + ' ' + (20 + r() * 12) + '% ' + (58 + r() * 10) + '%)', '#7d7268', rnd);
  for (const top of [0, 256]) {
    const y0 = towerY(top, rect[3]),
      y1 = towerY(top, rect[1]),
      r0 = top + 166,
      r1 = y1;
    for (const bay of [0, 256]) towerSliding(c, m, bay + rect[0] * 256, y0, bay + rect[2] * 256, y1, '#aeb1b1', rnd);
    towerShade(c, top + 22, 70, 0.48);
    for (const bay of [0, 256]) {
      const what = towerStuff(rnd);
      if (what === 'unit') {
        const x = bay + 16 + rnd() * 150;
        towerCondenser(c, x, r1 - 52, 72, 52);
        towerRect(null, m, x, r1 - 52, 72, 52, null, 1);
      } else if (what === 'plants') towerPlants(c, bay + 50 + rnd() * 110, r1, rnd);
    }
    // Upstand, rails and bars.
    towerRect(c, m, 0, r1, 512, top + 256 - r1, '#cbc7be', 1);
    towerRect(c, m, 0, r1, 512, 2, '#00000040', 1);
    towerRect(c, m, 0, r0, 512, 7, '#3b3835', 1);
    towerRect(c, m, 0, r0, 512, 2, '#77726d', 1);
    towerRect(c, m, 0, r1 - 5, 512, 4, '#3b3835', 1);
    for (let x = 4; x < 512; x += 11) towerRect(c, m, x, r0 + 7, 3, r1 - r0 - 12, '#3d3a37', 1);
    for (let x = 0; x <= 512; x += 128) towerRect(c, m, x - 3, r0, 6, r1 - r0, '#34312e', 1);
    towerSlab(c, m, top, 20, '#d8d4cb');
    for (const x of [0, 505]) towerRect(c, m, x, top + 23, 7, r0 - top - 23, '#e4e1da', 1);
  }
  facadeStains(c, rnd, 10, 0.08);
}
// The open corridor side of a mansion: waist walls with a handrail, and in
// the shade behind them steel front doors, meter cupboards, small barred
// windows and ceiling lamps.
function towerCorridor(c, rect, rnd, m) {
  c.fillStyle = '#d8d4ca';
  c.fillRect(0, 0, 512, 512);
  facadeGrain(c, rnd, 16000, '#ffffff18', '#00000014');
  const leaves = ['#6b5a4c', '#5a5e62', '#857865', '#4f4a46'];
  for (const top of [0, 256]) {
    const w0 = top + 170;
    // The back wall of the corridor in the shade of the slab above.
    c.fillStyle = '#b9b4aa';
    c.fillRect(0, top + 20, 512, w0 - top - 20);
    towerShade(c, top + 20, 150, 0.42);
    for (const bay of [0, 256]) {
      // Steel door in its frame (its foot is behind the waist wall).
      const dx = bay + 26,
        dw = 70,
        dy = top + 66;
      towerRect(c, m, dx - 5, dy - 5, dw + 10, w0 - dy + 5, '#77736d', 1);
      towerRect(c, m, dx, dy, dw, w0 - dy, leaves[Math.floor(rnd() * leaves.length)], 1);
      towerRect(c, m, dx + dw - 13, dy + 62, 5, 14, '#c9c6bd', 1);
      towerRect(c, m, dx, dy, dw, 3, '#00000040', 1);
      // Meter cupboard beside the door.
      towerRect(c, m, bay + 106, top + 92, 30, 60, '#a9a69f', 1);
      towerRect(c, m, bay + 106, top + 92, 30, 2, '#d7d4cc', 1);
      // Barred window of the kitchen or bathroom.
      const x0 = bay + rect[0] * 256,
        x1 = bay + rect[2] * 256,
        y0 = towerY(top, rect[3]),
        y1 = towerY(top, rect[1]);
      towerRect(c, m, x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 10, '#8d8f8e', 1);
      facadeGlass(c, x0, y0, x1 - x0, y1 - y0, rnd() < 0.5 ? 'lace' : null, rnd);
      c.fillStyle = '#c7ccce99';
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      towerRect(null, m, x0, y0, x1 - x0, y1 - y0, null, 0);
      for (let x = x0 + 5; x < x1 - 2; x += 9) towerRect(c, m, x, y0 - 3, 3, y1 - y0 + 6, '#9a9d9c', 1);
      towerRect(c, m, x0 - 7, y1 + 4, x1 - x0 + 14, 5, '#cfccc4', 1);
      // Ceiling lamp.
      towerRect(c, m, bay + 150, top + 22, 34, 8, '#f6f3e8', 1);
    }
    // Waist wall with its coping, a handrail on brackets, and the slab edge.
    c.fillStyle = '#e1ddd3';
    c.fillRect(0, w0, 512, top + 256 - w0);
    facadeGrain(c, rnd, 2500, '#ffffff14', '#00000010');
    towerRect(c, m, 0, w0, 512, 3, '#f3f0e9', 2);
    towerRect(c, m, 0, w0 + 3, 512, 4, '#0000002a', 2);
    towerRect(c, m, 0, w0 - 9, 512, 5, '#b9bdbe', 1);
    for (let x = 64; x < 512; x += 128) towerRect(c, m, x, w0 - 5, 4, 6, '#8e9293', 1);
    towerSlab(c, m, top, 18, '#dcd8cf');
    // Rain stains running down from the coping.
    for (let i = 0; i < 6; i++) {
      const x = rnd() * 512,
        g = c.createLinearGradient(0, w0 + 6, 0, w0 + 70);
      g.addColorStop(0, '#3a332a26');
      g.addColorStop(1, '#3a332a00');
      c.fillStyle = g;
      c.fillRect(x, w0 + 6, 4 + rnd() * 6, 64);
    }
  }
  // A drain pipe through the waist walls at the cell edge.
  towerRect(c, m, 500, 0, 9, 512, '#cfcdc5', 1);
  towerRect(c, m, 506, 0, 3, 512, '#00000030', 1);
}
// Office curtain wall: a 1.8 m mullion grid, dark spandrel glass at the
// floors, vision glass that mirrors the sky and the street, ceiling lights
// and a few blinds inside.
function towerOffice(c, rect, rnd, m) {
  const spandrel = c.createLinearGradient(0, 0, 0, 512);
  spandrel.addColorStop(0, '#2f3d45');
  spandrel.addColorStop(1, '#3b4a52');
  c.fillStyle = spandrel;
  c.fillRect(0, 0, 512, 512);
  m.fillStyle = towerTones[1];
  m.fillRect(0, 0, 512, 512);
  for (const top of [0, 256]) {
    const y0 = towerY(top, rect[3]),
      y1 = towerY(top, rect[1]);
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#93b3c5');
    g.addColorStop(0.45, '#6a8a9c');
    g.addColorStop(1, '#43596a');
    c.fillStyle = g;
    c.fillRect(0, y0, 512, y1 - y0);
    towerRect(null, m, 0, y0, 512, y1 - y0, null, 0);
    // Reflected neighbours along the foot of the glass.
    for (let i = 0; i < 7; i++) {
      const bx = rnd() * 512,
        bh = 30 + rnd() * 90;
      c.fillStyle = 'rgba(32,44,54,' + (0.18 + rnd() * 0.22) + ')';
      c.fillRect(bx, y1 - bh, 26 + rnd() * 70, bh);
    }
    // Ceiling light strips inside and a few blinds part way down.
    for (let x = 12; x < 512; x += 64) {
      c.fillStyle = '#eaf6ff2e';
      c.fillRect(x, y0 + 8, 40, 3);
    }
    for (let x = 0; x < 512; x += 128)
      if (rnd() < 0.4) {
        const down = (y1 - y0) * (0.2 + rnd() * 0.6);
        for (let j = y0; j < y0 + down; j += 4) {
          c.fillStyle = '#c9cbc6d0';
          c.fillRect(x + 6, j, 116, 3);
        }
      }
    // Spandrel sheen line and the transoms.
    c.fillStyle = '#ffffff14';
    c.fillRect(0, y1 + 12, 512, 2);
    towerRect(c, m, 0, y0 - 5, 512, 6, '#b5bbbf', 2);
    towerRect(c, m, 0, y1 - 1, 512, 7, '#aab0b4', 2);
    towerRect(c, m, 0, y1 + 6, 512, 2, '#00000040', 1);
    towerRect(c, m, 0, top + 254, 512, 5, '#9ea4a8', 2);
  }
  // Diagonal sky glints across the glass.
  c.fillStyle = '#ffffff10';
  for (let i = 0; i < 3; i++) {
    const x = rnd() * 512;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + 80, 0);
    c.lineTo(x - 70, 512);
    c.lineTo(x - 150, 512);
    c.fill();
  }
  for (let x = 0; x <= 512; x += 128) {
    towerRect(c, m, x - 5, 0, 10, 512, '#bcc2c6', 2);
    towerRect(c, m, x - 5, 0, 2, 512, '#e4e8ea', 2);
    towerRect(c, m, x + 3, 0, 3, 512, '#00000038', 2);
  }
}
// Ribbon windows between bands of aluminium spandrel panels.
function towerRibbon(c, rect, rnd, m) {
  c.fillStyle = '#d3d6d6';
  c.fillRect(0, 0, 512, 512);
  facadeGrain(c, rnd, 6000, '#ffffff12', '#0000000e');
  for (let x = 0; x < 512; x += 128) {
    c.fillStyle = '#8b9092';
    c.fillRect(x, 0, 2, 512);
    c.fillStyle = '#f1f3f3';
    c.fillRect(x + 2, 0, 1, 512);
  }
  for (const top of [0, 256]) {
    const y0 = towerY(top, rect[3]),
      y1 = towerY(top, rect[1]);
    // Panel joints and a soft shade on each spandrel band.
    for (const y of [top + (y0 - top) / 2, y1 + (top + 256 - y1) / 2]) {
      c.fillStyle = '#8b9092';
      c.fillRect(0, y, 512, 2);
      c.fillStyle = '#f1f3f3';
      c.fillRect(0, y + 2, 512, 1);
    }
    towerRect(c, m, 0, y0 - 7, 512, y1 - y0 + 14, '#45494c', 1);
    for (let x = 0; x < 512; x += 64) {
      const style = ['blind', 'blind', 'dark', null, 'blind'][Math.floor(rnd() * 5)];
      facadeGlass(c, x + 3, y0, 58, y1 - y0, style, rnd);
      towerRect(null, m, x + 3, y0, 58, y1 - y0, null, 0);
    }
    const head = c.createLinearGradient(0, y0, 0, y0 + 16);
    head.addColorStop(0, '#00000066');
    head.addColorStop(1, '#00000000');
    c.fillStyle = head;
    c.fillRect(0, y0, 512, 16);
    towerRect(c, m, 0, y1 + 7, 512, 4, '#f2f3f2', 1);
    towerShade(c, y1 + 11, 22, 0.22);
  }
  facadeStains(c, rnd, 10, 0.06);
}
// Punched windows in tile between precast concrete bands at every floor.
function towerBanded(c, rect, rnd, m) {
  facadeTiles(c, 22, 8, (r) => 'hsl(' + (28 + r() * 10) + ' ' + (12 + r() * 10) + '% ' + (64 + r() * 9) + '%)', '#877e73', rnd);
  for (const top of [0, 256]) {
    const band = towerY(top, 0.2);
    towerRect(c, m, 0, band, 512, top + 256 - band, '#d9d6cf', 1);
    towerRect(c, m, 0, top, 512, 14, '#d9d6cf', 1);
    facadeGrain(c, rnd, 1200, '#ffffff1a', '#00000014');
    towerRect(c, m, 0, band, 512, 2, '#f4f2ec', 1);
    towerRect(c, m, 0, top + 14, 512, 3, '#4a4642', 1);
    towerShade(c, top + 17, 14, 0.3);
    for (const bay of [0, 256]) {
      const x0 = bay + rect[0] * 256,
        x1 = bay + rect[2] * 256,
        y0 = towerY(top, rect[3]),
        y1 = towerY(top, rect[1]);
      facadeSash(c, [x0, y0, x1 - x0, y1 - y0], '#a9acac', rnd, { sill: '#d3d0c8', panes: 3 });
      towerRect(null, m, x0 - 10, y0 - 6, x1 - x0 + 20, y1 - y0 + 19, null, 1);
      for (let i = 0; i < 3; i++) towerRect(null, m, x0 + 3 + (i * (x1 - x0)) / 3, y0 + 3, (x1 - x0) / 3 - 6, y1 - y0 - 6, null, 0);
    }
  }
  facadeStains(c, rnd, 12, 0.08);
}
// The clad base of a tower: polished stone piers and bands, tall glazing in
// dark aluminium; door mullions and a transom in the lower storey (lobby or
// shop), blinds in the upper one.
function towerLobby(c, rect, rnd, m) {
  c.fillStyle = '#8d8882';
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26000; i++) {
    c.fillStyle = ['#ffffff20', '#00000024', '#d8d0c440', '#2a262230'][Math.floor(rnd() * 4)];
    c.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  for (let y = 0; y < 512; y += 85) {
    c.fillStyle = '#5e5a55';
    c.fillRect(0, y, 512, 2);
  }
  for (let x = 0; x < 512; x += 128) {
    c.fillStyle = '#5e5a55';
    c.fillRect(x, 0, 2, 512);
  }
  for (const top of [0, 256]) {
    const y0 = towerY(top, rect[3]),
      y1 = towerY(top, rect[1]),
      lower = top === 256;
    for (const bay of [0, 256]) {
      const x0 = bay + rect[0] * 256,
        x1 = bay + rect[2] * 256;
      towerRect(c, m, x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 12, '#00000050', 1);
      towerRect(c, m, x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 8, '#2f3235', 1);
      const g = c.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, '#5d7382');
      g.addColorStop(0.5, '#3a4a55');
      g.addColorStop(1, '#2a343c');
      c.fillStyle = g;
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      towerRect(null, m, x0, y0, x1 - x0, y1 - y0, null, 0);
      // Lights and a counter or shelves inside, faint behind the reflections.
      c.fillStyle = '#f3ead533';
      for (let x = x0 + 14; x < x1 - 20; x += 46) c.fillRect(x, y0 + 10, 22, 3);
      if (lower) {
        c.fillStyle = '#c9b79a22';
        c.fillRect(x0 + 10, y1 - 60, x1 - x0 - 20, 40);
      } else
        for (let j = y0; j < y0 + (y1 - y0) * (0.25 + rnd() * 0.5); j += 5) {
          c.fillStyle = '#cfd0cab0';
          c.fillRect(x0 + 2, j, x1 - x0 - 4, 3);
        }
      c.fillStyle = '#ffffff14';
      c.beginPath();
      c.moveTo(x0 + (x1 - x0) * 0.2, y0);
      c.lineTo(x0 + (x1 - x0) * 0.55, y0);
      c.lineTo(x0 + (x1 - x0) * 0.25, y1);
      c.lineTo(x0 - (x1 - x0) * 0.1, y1);
      c.fill();
      // Mullions, and in the lower storey a transom at door height.
      const n = lower ? 3 : 2;
      for (let i = 1; i < n; i++) towerRect(c, m, x0 + (i * (x1 - x0)) / n - 3, y0, 6, y1 - y0, '#2f3235', 1);
      if (lower) towerRect(c, m, x0, towerY(top, 0.74), x1 - x0, 6, '#2f3235', 1);
    }
    // A polished band at the floor line and the soffit shade above the glass.
    towerRect(c, m, 0, top + 250, 512, 6, '#00000030', 2);
    towerShade(c, y0 - 8, 12, 0.25);
  }
}
// The painters of the tower cells, by cell name (buildingSurfaces reads them).
const towerPainters = {
  balcony: towerBalcony,
  railing: towerRailing,
  corridor: towerCorridor,
  office: towerOffice,
  ribbon: towerRibbon,
  banded: towerBanded,
  lobby: towerLobby,
};
