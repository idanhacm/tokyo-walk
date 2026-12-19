// Painted façades. Sixteen cells on one 4 × 4 sheet share a single material
// ('facadeMix'), so new wall types add one draw per sector. Like the photo
// façades, each cell spans two storeys and two 3.6 m window bays, so house()
// keeps its UV scale. A façade quad stores its cell in whole multiples of 64
// on U and a per-building offset in whole multiples of 4 on V; the shader
// wraps inside the cell and the night glow hashes those offsets per window.
// Window openings are given in bay space (x0, y0, x1, y1, from the bay's
// lower left); the sheet's alpha holds each texel's material (glass, trim or
// wall), painted with the cell or drawn from those openings. Cells from 9
// on are the tower systems of towers-cells.js.
// The fourth value is the number of panes across one window, for the glass
// shader to tilt each pane on its own.
const facadeCells = [
  ['mosaic', [0.14, 0.3, 0.86, 0.8], 0, 2],
  ['alc', [0.27, 0.34, 0.73, 0.78], 0, 2],
  ['beige', [0.1, 0.06, 0.9, 0.84], 0, 2],
  ['grey', [0.16, 0.3, 0.84, 0.78], 0, 2],
  ['curtain', [0.0, 0.25, 1.0, 0.96], 1, 4],
  ['stained', [0.2, 0.32, 0.8, 0.78], 0, 2],
  ['brown', [0.03, 0.36, 0.97, 0.8], 1, 4],
  ['mortar', [0.26, 0.38, 0.74, 0.76], 0, 2],
  ['utility', [0, 0, 0, 0], 0, 1],
  ['balcony', [0.1, 0.37, 0.9, 0.8], 0, 2],
  ['railing', [0.1, 0.1, 0.9, 0.8], 0, 2],
  ['corridor', [0.6, 0.5, 0.88, 0.78], 0, 1],
  ['office', [0.0, 0.3, 1.0, 0.92], 1, 2],
  ['ribbon', [0.0, 0.34, 1.0, 0.8], 1, 4],
  ['banded', [0.12, 0.3, 0.88, 0.8], 0, 3],
  ['lobby', [0.06, 0.1, 0.94, 0.9], 1, 2],
];
const facadeCell = Object.fromEntries(facadeCells.map(([name], i) => [name, i]));
function facadeWindows(rect) {
  // Canvas rectangles of the four openings in a 512 px cell, upper storey first.
  const out = [];
  for (const top of [0, 256])
    for (const bay of [0, 256])
      out.push([bay + rect[0] * 256, top + 256 - rect[3] * 256, (rect[2] - rect[0]) * 256, (rect[3] - rect[1]) * 256]);
  return out;
}
// Bare glass: the dark of a room seen from the street, a little lighter at
// the foot where the sill catches the light. What hangs behind each pane and
// what it reflects are the shader's, per window (facadeMixGlsl and
// facadeWindowGlsl), so the sheet repeating every two storeys cannot show.
function facadeGlass(c, x, y, w, h) {
  const g = c.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#283036');
  g.addColorStop(1, '#39434a');
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
}
// While the atlas paints an older cell, the mask under it: painters mark
// frames and bars that cross a window as trim, so the glass shader keeps
// them (null for the tower cells, which paint their own mask).
let facadeMaskPen = null;
function facadeTrim(x, y, w, h) {
  if (!facadeMaskPen) return;
  facadeMaskPen.fillStyle = '#808080';
  facadeMaskPen.fillRect(x, y, w, h);
}
// An aluminium sash window: reveal shadow, frame, two sliding panes, sill.
function facadeSash(c, [x, y, w, h], frame, rnd, { grille = false, sill = '#d6d3cb', panes = 2 } = {}) {
  c.fillStyle = '#00000052';
  c.fillRect(x - 6, y - 6, w + 12, h + 10);
  c.fillStyle = frame;
  c.fillRect(x - 3, y - 3, w + 6, h + 6);
  for (let i = 0; i < panes; i++) facadeGlass(c, x + 2 + (i * w) / panes, y + 2, w / panes - 4, h - 4);
  c.fillStyle = frame;
  for (let i = 1; i < panes; i++) {
    c.fillRect(x + (i * w) / panes - 3, y, 6, h);
    facadeTrim(x + (i * w) / panes - 3, y, 6, h);
  }
  // Depth: the head and one jamb of the reveal shade the glass.
  const shade = c.createLinearGradient(0, y, 0, y + 20);
  shade.addColorStop(0, '#00000070');
  shade.addColorStop(1, '#00000000');
  c.fillStyle = shade;
  c.fillRect(x, y, w, 20);
  c.fillStyle = '#00000038';
  c.fillRect(x, y, 6, h);
  if (grille) {
    c.fillStyle = '#9a9d9c';
    for (let i = x + 6; i < x + w - 3; i += 13) {
      c.fillRect(i, y - 4, 4, h + 8);
      facadeTrim(i, y - 4, 4, h + 8);
    }
    c.fillRect(x - 4, y - 6, w + 8, 5);
    c.fillRect(x - 4, y + h + 1, w + 8, 5);
  }
  c.fillStyle = sill;
  c.fillRect(x - 10, y + h + 3, w + 20, 7);
  c.fillStyle = '#00000045';
  c.fillRect(x - 10, y + h + 10, w + 20, 3);
  // Rain leaves pale streaks under each sill end.
  const streak = c.createLinearGradient(0, y + h + 12, 0, y + h + 70);
  streak.addColorStop(0, '#2a241c30');
  streak.addColorStop(1, '#2a241c00');
  c.fillStyle = streak;
  c.fillRect(x - 6, y + h + 12, 9, 58);
  c.fillRect(x + w - 3, y + h + 12, 9, 58);
}
// Tiles of tw by th px in grout. Where the shader lays each building's own
// finish at its true size (facadeFinishAt in surfaces-facades.js), the sheet
// keeps only the wall's colour, a flat field of the tiles' mean that leaves
// the frames, sills, shades and stains painted over it to the sheet; the
// random stream is drawn as before.
let facadeFlat = false;
function facadeTiles(c, tw, th, color, grout, rnd, stagger = true) {
  c.fillStyle = grout;
  c.fillRect(0, 0, 512, 512);
  const sum = [0, 0, 0];
  let n = 0;
  for (let row = 0, y = 0; y < 512; row++, y += th)
    for (let x = stagger && row % 2 ? -tw / 2 : 0; x < 512; x += tw) {
      const tile = color(rnd);
      if (!facadeFlat) {
        c.fillStyle = tile;
        c.fillRect(x + 1, y + 1, tw - 1, th - 1);
      } else {
        // The painters' tiles are hsl(h s% l%).
        const [h, sat, l] = tile.match(/[\d.]+/g).map(Number),
          a = (sat / 100) * Math.min(l / 100, 1 - l / 100);
        for (let i = 0; i < 3; i++) {
          const k = ([0, 8, 4][i] + h / 30) % 12;
          sum[i] += 255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
        }
        n++;
      }
    }
  if (facadeFlat) {
    c.fillStyle = `rgb(${sum[0] / n},${sum[1] / n},${sum[2] / n})`;
    c.fillRect(0, 0, 512, 512);
  }
}
function facadeGrain(c, rnd, n, light = '#ffffff16', dark = '#00000014') {
  for (let i = 0; i < n; i++) {
    c.fillStyle = rnd() < 0.5 ? light : dark;
    c.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}
function facadeStains(c, rnd, n, alpha = 0.16) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * 512,
      y = rnd() * 512,
      len = 40 + rnd() * 160,
      g = c.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, 'rgba(46,40,32,' + alpha + ')');
    g.addColorStop(1, 'rgba(46,40,32,0)');
    c.fillStyle = g;
    c.fillRect(x, y, 3 + rnd() * 9, len);
  }
}
const facadePainters = {
  mosaic(c, rect, rnd) {
    facadeTiles(c, 11, 11, (r) => 'hsl(' + (36 + r() * 10) + ' ' + (12 + r() * 12) + '% ' + (80 + r() * 9) + '%)', '#a8a197', rnd, false);
    for (let y = 0; y < 512; y += 256) {
      c.fillStyle = '#7d766c33';
      c.fillRect(0, y, 512, 5);
    }
    facadeWindows(rect).forEach((r) => facadeSash(c, r, '#a3a6a5', rnd));
    facadeStains(c, rnd, 10, 0.08);
  },
  alc(c, rect, rnd) {
    c.fillStyle = '#d9d5cc';
    c.fillRect(0, 0, 512, 512);
    facadeGrain(c, rnd, 9000);
    if (!facadeFlat) {
      for (let y = 0; y < 512; y += 51.2) {
        c.fillStyle = '#9a968d';
        c.fillRect(0, y, 512, 2);
        c.fillStyle = '#f2efe8';
        c.fillRect(0, y + 2, 512, 1);
      }
      c.fillStyle = '#a5a197';
      c.fillRect(0, 0, 3, 512);
      c.fillRect(255, 0, 3, 512);
    }
    facadeWindows(rect).forEach((r, i) => facadeSash(c, r, '#5d544b', rnd, { grille: i % 3 === 1 }));
    for (const [x, y] of [[226, 44], [482, 300]]) {
      c.fillStyle = '#00000030';
      c.beginPath();
      c.arc(x + 2, y + 3, 11, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#c4c1b9';
      c.beginPath();
      c.arc(x, y, 10, 0, 2 * PI);
      c.fill();
    }
    facadeStains(c, rnd, 8, 0.07);
  },
  beige(c, rect, rnd) {
    facadeTiles(c, 22, 8, (r) => 'hsl(' + (28 + r() * 8) + ' ' + (24 + r() * 10) + '% ' + (60 + r() * 9) + '%)', '#8e8375', rnd);
    facadeWindows(rect).forEach((r) => facadeSash(c, r, '#b2b4b3', rnd, { sill: '#cfc8bb' }));
    // The balcony slab above shades the top of each storey.
    for (const y of [0, 256]) {
      const g = c.createLinearGradient(0, y, 0, y + 34);
      g.addColorStop(0, '#00000055');
      g.addColorStop(1, '#00000000');
      c.fillStyle = g;
      c.fillRect(0, y, 512, 34);
    }
  },
  grey(c, rect, rnd) {
    facadeTiles(c, 22, 8, (r) => 'hsl(' + (200 + r() * 30) + ' ' + (3 + r() * 4) + '% ' + (62 + r() * 9) + '%)', '#727375', rnd);
    facadeWindows(rect).forEach(([x, y, w, h]) => {
      facadeSash(c, [x, y, w, h], '#a9abab', rnd);
      // Shutter box over the window.
      c.fillStyle = '#00000040';
      c.fillRect(x - 8, y - 24, w + 16, 20);
      c.fillStyle = '#8f9192';
      c.fillRect(x - 8, y - 26, w + 16, 17);
      c.fillStyle = '#b6b8b8';
      c.fillRect(x - 8, y - 26, w + 16, 3);
    });
  },
  curtain(c, rect, rnd) {
    for (const top of [0, 256]) {
      const glassTop = top + 256 - rect[3] * 256,
        glassBottom = top + 256 - rect[1] * 256;
      c.fillStyle = '#3b4550';
      c.fillRect(0, top, 512, 256);
      facadeGlass(c, 0, glassTop, 512, glassBottom - glassTop);
      c.fillStyle = '#56616c';
      c.fillRect(0, glassBottom, 512, 6);
      c.fillStyle = '#25303a';
      c.fillRect(0, glassBottom + 6, 512, 4);
    }
    for (let x = 0; x < 512; x += 64) {
      c.fillStyle = '#c0c6c9';
      c.fillRect(x, 0, 5, 512);
      c.fillStyle = '#00000040';
      c.fillRect(x + 5, 0, 2, 512);
      facadeTrim(x - 1, 0, 8, 512);
    }
  },
  stained(c, rect, rnd) {
    c.fillStyle = '#a7a49b';
    c.fillRect(0, 0, 512, 512);
    facadeGrain(c, rnd, 22000, '#ffffff14', '#0000001c');
    for (let x = 0; x < 512; x += 64)
      for (let y = 0; y < 512; y += 128) {
        const tone = 'hsl(45 4% ' + (58 + rnd() * 8) + '% / .35)';
        if (facadeFlat) continue;
        c.fillStyle = tone;
        c.fillRect(x + 1, y + 1, 62, 126);
        c.fillStyle = '#00000030';
        for (const [u, v] of [[14, 20], [50, 20], [14, 106], [50, 106]]) c.fillRect(x + u, y + v, 3, 3);
      }
    c.fillStyle = '#8d8a8133';
    for (const y of [0, 256]) c.fillRect(0, y, 512, 22);
    facadeWindows(rect).forEach((r) => facadeSash(c, r, '#45423d', rnd, { sill: '#b8b5ad' }));
    facadeStains(c, rnd, 40, 0.2);
  },
  brown(c, rect, rnd) {
    facadeTiles(c, 22, 8, (r) => 'hsl(' + (12 + r() * 10) + ' ' + (30 + r() * 12) + '% ' + (30 + r() * 9) + '%)', '#4e4038', rnd);
    for (const top of [0, 256]) {
      const y = top + 256 - rect[3] * 256,
        h = (rect[3] - rect[1]) * 256;
      c.fillStyle = '#00000059';
      c.fillRect(0, y - 6, 512, h + 12);
      for (let x = 8; x < 512; x += 64) {
        c.fillStyle = '#b6b9b9';
        c.fillRect(x - 3, y - 3, 63, h + 6);
        facadeGlass(c, x + 2, y + 2, 55, h - 4);
        facadeTrim(x - 3, y - 3, 5, h + 6);
        facadeTrim(x + 57, y - 3, 4, h + 6);
      }
      const shade = c.createLinearGradient(0, y, 0, y + 16);
      shade.addColorStop(0, '#00000066');
      shade.addColorStop(1, '#00000000');
      c.fillStyle = shade;
      c.fillRect(0, y, 512, 16);
      c.fillStyle = '#c4c0b8';
      c.fillRect(0, y + h + 3, 512, 6);
    }
  },
  mortar(c, rect, rnd) {
    c.fillStyle = '#ebe8e1';
    c.fillRect(0, 0, 512, 512);
    facadeGrain(c, rnd, 26000, '#ffffff22', '#00000012');
    facadeWindows(rect).forEach(([x, y, w, h], i) => {
      facadeSash(c, [x, y, w, h], '#b7b9b8', rnd, { grille: i !== 1 });
      // A small rain hood over each window.
      c.fillStyle = '#00000038';
      c.fillRect(x - 14, y - 12, w + 28, 9);
      c.fillStyle = '#8e9192';
      c.fillRect(x - 14, y - 16, w + 28, 7);
    });
    facadeStains(c, rnd, 14, 0.1);
  },
  utility(c, rect, rnd) {
    // Upper half: roller shutter. Lower half: mailboxes and meters.
    for (let y = 0; y < 256; y += 9) {
      c.fillStyle = '#b4b8b9';
      c.fillRect(0, y, 512, 7);
      c.fillStyle = '#7c8183';
      c.fillRect(0, y + 7, 512, 2);
    }
    const dirt = c.createLinearGradient(0, 120, 0, 256);
    dirt.addColorStop(0, '#3a332a00');
    dirt.addColorStop(1, '#3a332a40');
    c.fillStyle = dirt;
    c.fillRect(0, 120, 512, 136);
    c.fillStyle = '#5f6465';
    c.fillRect(0, 244, 512, 12);
    c.fillStyle = '#6f7476';
    c.fillRect(0, 256, 256, 256);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 5; j++) {
        const x = 8 + i * 61,
          y = 264 + j * 49;
        c.fillStyle = '#b9bdbf';
        c.fillRect(x, y, 56, 44);
        c.fillStyle = '#2b2e30';
        c.fillRect(x + 10, y + 9, 36, 4);
        c.fillStyle = '#eceae2';
        c.fillRect(x + 20, y + 26, 16, 7);
      }
    c.fillStyle = '#c9c6bd';
    c.fillRect(256, 256, 256, 256);
    for (const [x, y] of [[300, 300], [420, 300], [360, 420]]) {
      c.fillStyle = '#8d8f8c';
      c.fillRect(x - 40, y - 46, 80, 92);
      c.fillStyle = '#ecefee';
      c.fillRect(x - 32, y - 38, 64, 76);
      c.fillStyle = '#2a2c2d';
      c.beginPath();
      c.arc(x, y - 6, 20, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#dfe6e4';
      c.beginPath();
      c.arc(x, y - 6, 15, 0, 2 * PI);
      c.fill();
    }
  },
};
// The atlas: every cell painted on a colour sheet and on a mask sheet,
// joined into one RGBA texture whose alpha is the material (0 glass, 0.5
// trim, 1 wall). Cells without a painter of their own mask (the older ones)
// get it from their window rectangle, as the shader used to work it out.
const facadeColumns = 4,
  facadeSize = 512 * facadeColumns;
function facadeAtlas() {
  const rnd = random(7151),
    S = facadeSize,
    make = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = S;
      return canvas.getContext('2d', { willReadFrequently: true });
    },
    c = make(),
    m = make();
  facadeFlat = typeof facadeFinishFunctions === 'string';
  facadeCells.forEach(([name, rect], i) => {
    const own = typeof towerPainters === 'object' && towerPainters[name],
      painter = facadePainters[name] || own;
    for (const k of [c, m]) {
      k.save();
      k.translate((i % facadeColumns) * 512, (facadeColumns - 1 - Math.floor(i / facadeColumns)) * 512);
      k.beginPath();
      k.rect(0, 0, 512, 512);
      k.clip();
    }
    m.fillStyle = '#ffffff';
    m.fillRect(0, 0, 512, 512);
    if (!own && rect[2] > rect[0])
      for (const [x, y, w, h] of facadeWindows(rect)) {
        // Wall stops 5 % of a bay out from the opening (8 % below, 6.5 %
        // above); glass starts 1.4 % in.
        m.fillStyle = '#808080';
        m.fillRect(x - 12.8, y - 16.6, w + 25.6, h + 37.1);
        m.fillStyle = '#000000';
        m.fillRect(x + 3.6, y + 3.6, w - 7.2, h - 7.2);
      }
    // Older painters then mark the bars and frames across their windows.
    facadeMaskPen = own ? null : m;
    if (painter) painter(c, rect, rnd, m);
    else {
      c.fillStyle = '#d6d2ca';
      c.fillRect(0, 0, 512, 512);
    }
    facadeMaskPen = null;
    c.restore();
    m.restore();
  });
  const px = c.getImageData(0, 0, S, S).data,
    mk = m.getImageData(0, 0, S, S).data,
    out = new Uint8Array(S * S * 4);
  // Rows bottom-up, as a canvas texture is flipped on upload.
  for (let row = 0; row < S; row++) {
    const from = (S - 1 - row) * S * 4,
      to = row * S * 4;
    for (let i = 0; i < S * 4; i += 4) {
      out[to + i] = px[from + i];
      out[to + i + 1] = px[from + i + 1];
      out[to + i + 2] = px[from + i + 2];
      out[to + i + 3] = mk[from + i];
    }
  }
  c.canvas.width = m.canvas.width = 1;
  const tex = new T.DataTexture(out, S, S, T.RGBAFormat);
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
function buildingSurfaces() {
  const sheet = facadeAtlas();
  // Relief, per-cell wall colours and glass (surfaces-facades.js).
  const relief = typeof facadeRelief === 'function' ? facadeRelief(sheet.image.data, facadeSize) : null;
  surface('facadeMix', sheet, 0.8, relief ? { metalness: 0.02, normalMap: relief, normalScale: new T.Vector2(1, 1) } : { metalness: 0.02 });
  // Grazing views down a street need few taps on walls of windows.
  sheet.anisotropy = 4;
  signboardSurface();
}
// Façade quads for one wall, in the wall frame of house(). A tower may
// take another cell on its back and side walls (towerFaceCell), and on a
// main road a clad two-storey base (look.base) under the floors above.
// Flags ride in u as whole multiples of 16 inside the cell's 64, which the
// shader's wrap ignores: 1 marks the top storey (soot and streaks from the
// parapet), 2 a building clad in corrugated steel (look.siding). A wall too
// long to leave room for them goes without.
function facadeFace(w, h, first, floors, shop, look) {
  const { key, tint } = look,
    [u, v] = world(0, 0),
    oy = look.oy + (Math.abs(Math.round(u * 3 + v * 7)) % 7) * 4,
    across = Math.max(0.5, Math.round(w / 3.6) / 2),
    ground = Math.max(1, Math.round(w / 5)),
    tower = key === 'facadeMix' && look.tower && typeof towerFaceCell === 'function',
    front = tower && towerFront(shop),
    cell = tower ? towerFaceCell(look, w, front) : look.cell,
    ox = key === 'facadeMix' ? cell * 64 : 0,
    base = tower && front && look.base && floors > 3,
    flagged = key === 'facadeMix' && across <= 15.5 && ground <= 15.5,
    side = flagged && look.siding ? 32 : 0,
    // A setback (buildings-massing.js): the wall stops at the terrace and
    // the floors above stand back on the recessed ring.
    cut = look.cut,
    edge = cut ? massingEdge(cut) : -1,
    top = edge >= 0 ? cut.hs : h,
    below = edge >= 0 ? cut.floors : floors;
  // A blank side wall (facadeBlankWall): one quad from the pavement to the
  // coping in its own cell and tint. Its u runs in metres / 7.2 from the end
  // nearer the road; its v starts at 8192 at the coping and runs down, which
  // tells the shader to draw no windows (surfaces-facades.js). Flag 1 there
  // marks the outline of a house pulled down next door.
  const blank = look.blank && facadeBlankWall(look, w, h, floors, shop);
  if (blank) {
    const s = look.blank,
      bu = w / 7.2,
      vh = (h + 0.08) / 6.4,
      bx = s.cell * 64 + (look.siding ? 32 : 0) + (blank.ghost ? 16 : 0) + (blank.dir > 0 ? 0 : bu);
    closing(() => quad(pos(-w / 2, -0.08, 0), pos(w / 2, -0.08, 0), pos(w / 2, h, 0), pos(-w / 2, h, 0), s.tint, 'facadeMix', blank.dir > 0 ? bu : -bu, -vh, bx, 8192 + vh));
    return;
  }
  // n storeys of the cell from y0 up to y1 over the wall from x0 to x1 at
  // depth z, from V v0, with the U of the whole wall so windows line up.
  // The wall itself closes the building (closing() in src/engine.js); the
  // relief in front of it does not.
  const span = (x0, x1, y0, y1, n, z, v0) =>
    closing(() => {
      const u0 = ((x0 + w / 2) / w) * across,
        uw = ((x1 - x0) / w) * across;
      if (!flagged) {
        quad(pos(x0, y0, z), pos(x1, y0, z), pos(x1, y1, z), pos(x0, y1, z), tint, key, uw, n / 2, ox + u0, v0);
        return;
      }
      const ym = y1 - (y1 - y0) / n;
      if (n > 1) quad(pos(x0, y0, z), pos(x1, y0, z), pos(x1, ym, z), pos(x0, ym, z), tint, key, uw, (n - 1) / 2, ox + side + u0, v0);
      quad(pos(x0, ym, z), pos(x1, ym, z), pos(x1, y1, z), pos(x0, y1, z), tint, key, uw, 0.5, ox + side + 16 + u0, v0 + (n - 1) / 2);
    });
  // n storeys of the cell from y0 up to the parapet (or the terrace).
  const upper = (y0, n) => span(-w / 2, w / 2, y0, top, n, 0, oy);
  // Mansion balconies and open corridors as seen from afar (towers-relief.js).
  const deep = () => {
    if (!(look.sector >= 0) || w <= 3 || typeof towerDeepFar !== 'function') return;
    if (key === 'facadeMix' && cell === facadeCell.beige && w > 5) return beigeDeepFar(w, top, first, below, look);
    if (!tower) return;
    if (front ? cell === facadeCell.balcony || cell === facadeCell.railing : cell === facadeCell.corridor)
      towerDeepFar(w, top, first, below, cell, base ? 1 : 0, look);
  };
  // The recessed floors above the terrace, from V v0.
  const recessed = (v0) => {
    if (edge < 0) return;
    const [x0, x1, z] = massingSpan(cut, edge);
    if (x1 - x0 > 0.3) span(x0, x1, top, h, floors - below, z, v0);
  };
  if (base) {
    // Lobby glazing and stone over the shop or lobby storey, then the tower.
    const storey = (h - first) / (floors - 1),
      lobby = facadeCell.lobby * 64;
    upper(first + storey, below - 2);
    recessed(oy + (below - 2) / 2);
    deep();
    closing(() => {
      quad(pos(-w / 2, first, 0), pos(w / 2, first, 0), pos(w / 2, first + storey, 0), pos(-w / 2, first + storey, 0), look.base, key, ground, 0.5, lobby, oy + 0.5);
      if (!shop) quad(pos(-w / 2, -0.08, 0), pos(w / 2, -0.08, 0), pos(w / 2, first, 0), pos(-w / 2, first, 0), look.base, key, ground, 0.5, lobby, oy + 2);
    });
    return;
  }
  if (below > 1) upper(first, below - 1);
  recessed(oy + (below - 1) / 2);
  deep();
  // A tower's street storey in stone and glass (look.foot), else its cell.
  const foot = tower && front && look.foot;
  if (!shop)
    closing(() =>
      quad(pos(-w / 2, -0.08, 0), pos(w / 2, -0.08, 0), pos(w / 2, first, 0), pos(-w / 2, first, 0), foot || tint, key, ground, 0.5, foot ? facadeCell.lobby * 64 : ox + side, oy + 2),
    );
  if (tower && !front && look.core && cell === look.back && typeof towerCore === 'function') towerCore(look, w, h, first, floors);
}
// The road nearest a world point within 40 m: its unit direction and the
// point on it nearest, or null.
function facadeNearestRoad(x, z) {
  let best = 1600,
    out = null;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const [a, b, c, d] of sectors.get(hash(x + i * size, z + j * size, size))?.roads || []) {
        const dx = c - a,
          dz = d - b,
          l2 = dx * dx + dz * dz || 1,
          t = clamp(((x - a) * dx + (z - b) * dz) / l2, 0, 1),
          ex = a + t * dx - x,
          ez = b + t * dz - z,
          d2 = ex * ex + ez * ez;
        if (d2 < best) {
          best = d2;
          const l = Math.sqrt(l2);
          out = [dx / l, dz / l, a + t * dx, b + t * dz];
        }
      }
  return out;
}
// Whether the wall of the current frame stands blank. Tokyo buildings stand
// to their lot lines, so a wall that faces no street and runs back from one
// (its normal along the nearest road) is a party wall: most are blank, and
// show above lower neighbours with the stains of the years. Back walls keep
// their windows. Returns null, or the end nearer the road (dir 1 the left,
// -1 the right) and whether it keeps the outline of a house pulled down
// beside it (ghost). Decided from the frame and the roads only, so the city
// layer (facadeFace) and the detail layer (wallClutter) agree.
function facadeBlankWall(look, w, h, floors, shop) {
  const s = look && look.blank;
  if (!s || shop || floors < 2 || w < 2 || w > (look.tower ? 30 : 60) || look.cut) return null;
  // The cheaper test first: whether the wall runs back from the road.
  const [u, v] = world(0, 0),
    [nu, nv] = world(0, 1),
    road = facadeNearestRoad(u, v);
  if (!road || Math.abs((nu - u) * road[0] + (nv - v) * road[1]) < 0.6) return null;
  if (typeof streetFacing === 'function' && streetFacing()) return null;
  const r = random((Math.imul(Math.round(u * 5), 73856093) ^ Math.imul(Math.round(v * 5), 19349663) ^ s.seed) >>> 0);
  if (r() > s.share) return null;
  const [lu, lv] = world(-w / 2, 0),
    [ru, rv] = world(w / 2, 0),
    dir = Math.hypot(lu - road[2], lv - road[3]) < Math.hypot(ru - road[2], rv - road[3]) ? 1 : -1;
  // A lower neighbour hides the lower part of the outline, a taller one all of it.
  let ghost = floors >= 3 && h > 9.5 && w > 5 && r() < 0.14;
  if (ghost)
    for (const x of [-w / 3, 0, w / 3]) if (nearRoad(...world(x, 2))) ghost = false;
  return { dir, ghost };
}
// The side walls of a building: the share of them left blank and the cell
// and tint they wear. A tiled or photo front often turns the corner into
// ALC panels or concrete, bare or painted; corrugated steel wraps round.
// Photo fronts with balconies on every wall (buildingDetail) keep windows.
// Mansions show windows on more of their gable ends than offices do.
function facadeSideLook(b, kind, photo, tint, siding, tower) {
  const r = random((b.seed ^ 0x3c6ef372) >>> 0),
    seed = (r() * 1e9) | 0;
  if ((photo && (kind === 1 || kind === 3)) || r() < 0.15) return null;
  const plain = ['alc', 'stained', 'mortar', 'alc'],
    walls = ['mosaic', 'alc', 'grey', 'stained', 'mortar', 'brown', 'banded'],
    share = tower && !tower.office ? 0.55 : 0.9;
  if (siding || (!photo && walls.includes(kind) && r() < 0.55)) return { share, seed, cell: facadeCell[kind], tint };
  let k = photo ? ['mosaic', 'brown', 'grey', 'stained'][kind] : walls.includes(kind) ? kind : tower ? ['alc', 'grey', 'mosaic', 'stained'][Math.floor(r() * 4)] : plain[Math.floor(r() * 4)];
  if (r() < 0.6) k = plain[Math.floor(r() * 4)];
  const tones = facadeTones[k];
  return { share, seed, cell: facadeCell[k], tint: facadeJitter(tones[Math.floor(r() * tones.length)], b) };
}
// Paints of corrugated steel cladding (sRGB): faded grey-green, oxide brown,
// blue-grey, cream, oxide red, green, galvanised grey and slate.
const facadeSiding = [0x8f948a, 0x9a6f55, 0x6f8190, 0xcfc6ac, 0x84503f, 0x66755f, 0xa9aaa5, 0x5f6b75];
// The first choice of wall type for a building, from its height, footprint
// and street, with the stream its look goes on drawing from. Kept on the
// building, as its neighbours look at it too (facadeLook).
function facadeBase(b) {
  if (b.base) return b.base;
  const r = random(b.seed ^ 0x5bd1e995),
    pick = (list) => list[Math.floor(r() * list.length)];
  let area = 0;
  for (let i = 0, j = b.p.length - 2; i < b.p.length; j = i, i += 2)
    area += b.p[j] * b.p[i + 1] - b.p[i] * b.p[j + 1];
  area = Math.abs(area) / 2;
  const shopping = shoppingArea(b.x, b.z),
    road = nearMainRoad(b.x, b.z, 16),
    busy = shopping || !!road,
    n = b.floors;
  // Photo walls keep their indices 0 to 3; painted cells follow from 6.
  let list = null,
    tower = null;
  if (n >= 6 && typeof towerSystem === 'function') {
    r();
    tower = towerSystem(b, area, road, busy);
  } else if (n >= 8)
    list = busy || area > 450 ? ['curtain', 'brown', 'curtain', 2, 'mosaic', 'brown'] : ['beige', 'grey', 'beige', 0, 1, 3, 'mosaic'];
  else if (n >= 5)
    list = busy
      ? ['mosaic', 'brown', area > 250 ? 'curtain' : 'stained', 2, 0, 'stained', 'mosaic']
      : ['beige', 'grey', 0, 1, 3, 'mosaic', 'stained', 'beige'];
  else if (n >= 3)
    list = busy ? ['mosaic', 'alc', 'stained', 0, 3, 'brown', 'mosaic'] : ['alc', 'mortar', 0, 3, 'grey', 'mosaic', 'stained', 'alc'];
  else list = ['mortar', 'alc', 'mortar', 0, 3, 'stained', 'alc'];
  return (b.base = { r, pick, area, shopping, road, busy, list, tower, kind: tower ? tower.kind : pick(list) });
}
// Buildings that stand against this one (outlines within 1.2 m) and come
// before it in a fixed order (by seed), so the choice cannot depend on which
// sector loads first.
let facadeOwners = null;
// The bounding box of an outline, kept on its building.
function facadeBox(b) {
  if (b.box) return b.box;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < b.p.length; i += 2) {
    box[0] = Math.min(box[0], b.p[i]);
    box[1] = Math.min(box[1], b.p[i + 1]);
    box[2] = Math.max(box[2], b.p[i]);
    box[3] = Math.max(box[3], b.p[i + 1]);
  }
  return (b.box = box);
}
function facadeNeighbours(b) {
  if (b.nb) return b.nb;
  if (!facadeOwners) {
    facadeOwners = new Map();
    for (const s of sectors.values()) for (const o of s.buildings) facadeOwners.set(o.p, o);
  }
  const p = b.p,
    [x0, z0, x1, z1] = facadeBox(b),
    seen = new Set(),
    out = [];
  // True when a corner of a comes within 1.2 m of an edge of c.
  const near = (a, c) => {
    for (let i = 0; i < a.length; i += 2)
      for (let j = 0, k = c.length - 2; j < c.length; k = j, j += 2) {
        const dx = c[j] - c[k],
          dz = c[j + 1] - c[k + 1],
          t = clamp(((a[i] - c[k]) * dx + (a[i + 1] - c[k + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1),
          ex = c[k] + t * dx - a[i],
          ez = c[k + 1] + t * dz - a[i + 1];
        if (ex * ex + ez * ez < 1.44) return true;
      }
    return false;
  };
  for (let x = Math.floor((x0 - 1.2) / 16); x <= Math.floor((x1 + 1.2) / 16); x++)
    for (let z = Math.floor((z0 - 1.2) / 16); z <= Math.floor((z1 + 1.2) / 16); z++)
      for (const path of solids.get(x * 10000 + z) || []) {
        if (path === p || seen.has(path)) continue;
        seen.add(path);
        const o = facadeOwners.get(path);
        if (!o || o.seed >= b.seed) continue;
        const [u0, v0, u1, v1] = facadeBox(o);
        if (u0 > x1 + 1.2 || u1 < x0 - 1.2 || v0 > z1 + 1.2 || v1 < z0 - 1.2) continue;
        if (near(p, path) || near(path, p)) out.push(o);
      }
  return (b.nb = out);
}
// Choose a wall type per building. Where a neighbour standing against it
// starts from the same type, it takes another from the same choices (a
// mansion stays a mansion, an office an office), so a street does not show
// the same façade twice side by side.
function facadeLook(b, f) {
  if (b.look) return b.look;
  const base = facadeBase(b),
    { r, pick, area, shopping, road, busy, tower } = base,
    n = b.floors;
  let kind = base.kind;
  const taken = new Set(facadeNeighbours(b).map((o) => facadeBase(o).kind));
  if (taken.has(kind)) {
    const v = random((b.seed ^ 0x2545f491) >>> 0),
      mansion = ['balcony', 'railing', 'beige'],
      choices = tower
        ? mansion.includes(kind)
          ? mansion
          : tower.office
            ? ['office', 'ribbon', 'curtain', 'brown', 'banded', 'alc']
            : ['banded', 'mosaic', 'grey', 'stained']
        : base.list,
      free = [...new Set(choices)].filter((k) => !taken.has(k));
    if (free.length) kind = free[Math.floor(v() * free.length)];
    if (tower) tower.kind = kind;
  }
  const photo = typeof kind === 'number',
    cell = photo ? -1 : facadeCell[kind];
  let tint = photo
    ? [0xece4db, 0xfff6eb, 0xe6d9ca, 0xf4e8d1, 0xe5eaf0][b.seed % 5]
    : kind === 'mortar'
      ? pick([0xfff3e2, 0xeef3e8, 0xfbe8e0, 0xe8eef6, 0xf7f0d8, 0xffffff])
      : pick([0xffffff, 0xf6f3ee, 0xeeeae4, 0xfffaf2]);
  // A wall colour per building (surfaces-facades.js), from its own stream.
  const colour = typeof facadeColour === 'function' && materials.facadeMix?.normalMap ? facadeColour(b, kind, photo) : null;
  if (colour) tint = colour.tint;
  // Parapet colours pick up the wall finish.
  let wall = colour?.wall ?? (photo
    ? [0xd5cec2, 0x8e5c48, 0xb4b6b8, 0xcfcac0][kind]
    : {
        mosaic: 0xd9d2c4,
        alc: 0xd0ccc3,
        beige: 0xbfa98d,
        grey: 0xa3a4a3,
        curtain: 0x8e969c,
        stained: 0x9e9b93,
        brown: 0x6e4b3f,
        mortar: 0xe2ddd3,
      }[kind]);
  // Some small old buildings off the main roads are clad in corrugated steel,
  // painted and rusting (the ribs are the shader's, flag 2 of facadeFace).
  // Their own stream keeps the other picks as they were.
  const clad = random((b.seed ^ 0x13579bdf) >>> 0),
    siding = !!(kind === 'mortar' && n <= 3 && !road && materials.facadeMix?.normalMap && clad() < (n <= 2 ? 0.45 : 0.25));
  if (siding) {
    tint = facadeSiding[Math.floor(clad() * facadeSiding.length)];
    const shade = (v) => Math.round(((tint >> v) & 255) * 0.86) << v;
    wall = shade(16) | shade(8) | shade(0);
  }
  const pitched = b.k === 0 && n <= 3 && b.p.length === 8 && area < 260 && r() < 0.75,
    blank = typeof facadeTones === 'object' && materials.facadeMix?.normalMap ? facadeSideLook(b, kind, photo, tint, siding, tower) : null;
  return (b.look = {
    key: photo ? 'facade' + kind : 'facadeMix',
    // The house and street layers know the first nine cells: a tower system
    // shows them the older cell it stands in for (towerProxy).
    f: photo ? kind : 6 + (tower ? facadeCell[towerProxy[kind] || kind] : cell),
    cell,
    kind,
    ...(tower ? tower.extra : {}),
    tint,
    wall,
    ox: photo ? 0 : cell * 64,
    oy: (b.seed % 47) * 32,
    area,
    road,
    busy,
    pitched,
    siding,
    blank,
    parapet: pitched ? 0 : n <= 2 ? 0.28 + r() * 0.3 : 0.55 + r() * 0.55,
    coping: pick([0xb3b5b3, 0x9d9a93, 0xc4c2bc, 0x8d8f91]),
    roof: pick([0x8b8882, 0x7d8a80, 0x9b9a94, 0x6f7a76, 0x87817a]),
    signs: busy && n >= 2 && ![1, 3, 'beige', 'balcony', 'railing', 'office'].includes(kind) && r() < 0.7,
    billboard: busy && n >= 5 && area > 120 && r() < 0.32 && !tower?.extra.crown,
  });
}
// GLSL for the atlas lookup and for lit windows at dusk and night.
const glslFloat = (n) => n.toFixed(3);
function facadeShader(shader, key) {
  shader.uniforms.facadeOffice = { value: key === 'facade2' ? 1 : 0 };
  let head = 'uniform float facadeOffice;\n';
  const surfaced = typeof facadeSurfaceShader === 'function' && materials.facadeMix?.normalMap;
  if (key === 'facadeMix') {
    const n = facadeCells.length;
    head +=
      `const float facadeOffices[${n}]=float[${n}](` +
      facadeCells.map(([, , o]) => glslFloat(o)).join(',') +
      ');\n' +
      (surfaced ? facadeMixHead() : '');
    if (surfaced) shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', facadeMixGlsl());
    else shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `float facadeCellId=floor(vMapUv.x/64.);
    vec2 facadeLocal=vec2(vMapUv.x-facadeCellId*64.,vMapUv.y);
    vec2 facadeOrigin=vec2(mod(facadeCellId,${glslFloat(facadeColumns)}),floor(facadeCellId*${glslFloat(1 / facadeColumns)}));
    vec2 facadeTexel=fract(facadeLocal)*(1.-8./512.)+4./512.;
    vec4 facadeTex=textureGrad(map,(facadeOrigin+facadeTexel)*${glslFloat(1 / facadeColumns)},dFdx(facadeLocal)*${glslFloat(1 / facadeColumns)},dFdy(facadeLocal)*${glslFloat(1 / facadeColumns)});
    float facadeGlass=1.-smoothstep(.15,.35,facadeTex.a);
    diffuseColor.rgb*=facadeTex.rgb;`,
    );
  }
  if (surfaced) facadeSurfaceShader(shader, key);
  shader.fragmentShader = head + shader.fragmentShader;
}
// Lit windows. Each building (its V offset) has its own share of lit homes,
// of lit office floors and of cool LED light, so neighbours differ at night
// and some offices stand dark. The atlas takes its glass from the mask.
function windowLight(key) {
  const mix = key === 'facadeMix';
  if (mix && typeof roomInterior === 'function' && materials.facadeMix?.normalMap) return facadeWindowGlsl();
  let room = typeof roomWindow === 'function' ? roomWindow(key) : '';
  // The rooms behind bare panes follow the same choice of lit windows.
  room = room.replace('step(.64, roomA)', 'occupied');
  return `{
    vec2 tileUV=${mix ? 'facadeLocal' : 'vMapUv'};
    float office=${mix ? 'facadeOffices[int(facadeCellId)]' : 'facadeOffice'};
    vec2 bay=fract(tileUV*2.);
    ${mix
      ? 'vec2 pane=vec2(facadeGlass,1.);'
      : 'vec4 rect=vec4(.12,.23,.87,.75);\n    vec2 pane=smoothstep(rect.xy,rect.xy+.02,bay)*(1.-smoothstep(rect.zw-.02,rect.zw,bay));'}
    vec2 id=floor(vMapUv*2.);
    float roomA=fract(sin(dot(id,vec2(53.27,17.63)))*4587.41);
    float roomB=fract(sin(dot(id,vec2(12.99,78.23)))*43758.55);
    float tenancy=fract(sin(floor(vMapUv.y*.03125)*12.9898+floor(vMapUv.x*.015625)*4.37)*43758.55);
    float storey=step(mix(.12,.92,tenancy),fract(sin(id.y*31.71+floor(vMapUv.x*.125)*7.3)*917.3))*step(.1,roomA);
    float occupied=step(mix(.4,.86,fract(tenancy*7.31)),roomA);
    vec3 home=roomB>mix(.97,.55,fract(tenancy*3.13))?vec3(.55,.7,1.):mix(vec3(1.,.48,.18),vec3(1.,.74,.44),roomB*1.25);
    vec3 room=mix(occupied*home*(.03+diffuseColor.r*.66),
      storey*vec3(.74,.9,1.)*(.08+diffuseColor.g*.4)*(.65+.5*roomA),office);
    outgoingLight+=lampPower*pane.x*pane.y*room;
    ${room}
  }`;
}
// The glass of the atlas, after the lights (windowLight). A pane shows the
// room behind it (rooms-interiors.js) or what hangs there (facadeMixGlsl),
// seen through faintly green, grey, bronze or blue glass, under the
// reflection the lights worked out for its tilted surface (the sky, and with
// rich effects the street: facadeStreetGlsl): Fresnel weighs one against
// the other, so a pane seen square on shows its room and one seen along the
// street mirrors the buildings opposite. Dust along the frames scatters a
// little daylight. At night lit rooms shine through lace, drapes and blinds,
// each letting through its own share.
function facadeWindowGlsl() {
  return `{
    float office=facadeOffices[facadeI];
    vec2 id=floor(vMapUv*2.);
    float roomA=fract(sin(dot(id,vec2(53.27,17.63)))*4587.41);
    float roomB=fract(sin(dot(id,vec2(12.99,78.23)))*43758.55);
    float tenancy=fract(sin(floor(vMapUv.y*.03125)*12.9898+floor(vMapUv.x*.015625)*4.37)*43758.55);
    float storey=step(mix(.12,.92,tenancy),fract(sin(id.y*31.71+floor(vMapUv.x*.125)*7.3)*917.3))*step(.1,roomA);
    float occupied=step(mix(.4,.86,fract(tenancy*7.31)),roomA);
    vec3 home=roomB>mix(.97,.55,fract(tenancy*3.13))?vec3(.55,.7,1.):mix(vec3(1.,.48,.18),vec3(1.,.74,.44),roomB*1.25);
    float lit=mix(occupied,storey,office);
    vec3 tone=mix(home,vec3(.74,.9,1.),office);
    // A plain room where the room shader is off or out of reach.
    vec3 inside=vec3(.3,.27,.24)*(roomHome.x+lit*roomHome.y*tone*.8);
    ${roomInterior()}
    if(facadeGlass>.002){
      float NdV=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      // The open half of a slid sash has no glass; the other half has two panes.
      vec3 F=(facadeF0+(1.-facadeF0)*pow(1.-NdV,5.))*(1.-facadeOpen);
      float shade=mix(.26,1.,ao);
      vec3 glow=lit*roomHome.y*tone*facadeShine*.8;
      // Cloth hung against the glass is lit by the daylight through it, a
      // little less than the wall outside, so lace and blinds read pale from
      // afar as they do in a photograph, and the room behind stays dark.
      vec3 behind=mix(inside,totalDiffuse*shade*.78+glow*facadeCloth,facadeCover)*mix(facadeTrans,vec3(1.),facadeOpen)*(1.-facadeDirt*.35);
      vec3 glass=behind*(1.-F)+totalSpecular*shade*(1.-facadeDirt*.3)*(1.-facadeOpen);
      glass+=facadeDirt*vec3(.36,.34,.3)*(irradiance+iblIrradiance)*RECIPROCAL_PI*.45;
      // An insect screen: a fine grey mesh that takes a third of the room and
      // of the reflection and scatters a little daylight back.
      glass=mix(glass,(irradiance+iblIrradiance)*RECIPROCAL_PI*vec3(.11,.11,.105)*shade+glow*.25,facadeScreen*.4);
      outgoingLight=mix(outgoingLight,glass,facadeGlass);
    }
  }`;
}
