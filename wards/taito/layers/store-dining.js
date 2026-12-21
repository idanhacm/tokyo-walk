// The dining rooms behind the shop glass: ramen shops, kissaten (coffee
// shops) and izakaya. Each walk-in room of these kinds (storeRoom in
// shop-kinds.js) gets a bar, a counter with stools in front of an open
// kitchen or a back bar, along the back wall or along the right-hand wall;
// the walls left free get tables, a banquette or a raised tatami platform.
// diningPlan lays a room out as seeded boxes in the bay frame (the solid
// ones become obstacles in the city layer), and diningRoom draws them in the
// detail layer.
//
// Everything is painted on one canvas atlas. 'diningAtlas' carries it, and
// 'diningLit' carries the same sheet with a glow for paper lanterns, lamp
// shades, showcases, the ticket machine and the grill, so the dining rooms
// of a sector add two draw calls.

// Cells of the 1024 × 1024 atlas: x, y, w, h in pixels.
const diningCells = {
  wood: [0, 0, 256, 256],
  tatami: [256, 0, 256, 256],
  lanternRed: [512, 0, 128, 256],
  lanternWhite: [640, 0, 128, 256],
  steel: [768, 0, 256, 128],
  plain: [768, 128, 64, 64],
  shade: [832, 128, 64, 64],
  clock: [896, 128, 64, 64],
  cushion: [960, 128, 64, 64],
  fabric: [768, 192, 128, 64],
  coal: [896, 192, 128, 64],
  menuRamen: [0, 256, 512, 192],
  menuIzakaya: [512, 256, 512, 192],
  bottles: [0, 448, 512, 256],
  ticket: [512, 448, 128, 256],
  chair: [640, 448, 64, 128],
  siphon: [704, 448, 64, 128],
  legs: [768, 448, 128, 128],
  door: [896, 448, 128, 256],
  picture: [640, 576, 128, 128],
  chalk: [768, 576, 128, 128],
  cups: [0, 704, 512, 128],
  jars: [512, 704, 256, 128],
  shoji: [768, 704, 128, 256],
  bowls: [896, 704, 128, 128],
  cakes: [0, 832, 256, 96],
  neta: [256, 832, 256, 96],
};
// The [u0, v0, u1, v1] of columns i0 to i1 (of n) of a cell, inset so the
// mipmaps do not bleed much.
function diningUV(name, i0 = 0, i1 = 1, n = 1) {
  const [x, y, w, h] = diningCells[name],
    g = 2,
    a = x + (w * i0) / n,
    b = x + (w * i1) / n;
  return [(a + g) / 1024, 1 - (y + h - g) / 1024, (b - g) / 1024, 1 - (y + g) / 1024];
}
const diningPlainUV = [(768 + 32) / 1024, 1 - (128 + 32) / 1024];
// A quad with a whole cell (or columns i0..i1 of n) on it: a, b along the
// bottom of the picture, c, d along its top.
function diningFace(a, b, c, d, name, tint, key = 'diningAtlas', i0 = 0, i1 = 1, n = 1) {
  if (name === 'plain') return quad(a, b, c, d, tint, key, 0, 0, ...diningPlainUV);
  const [u0, v0, u1, v1] = diningUV(name, i0, i1, n);
  quad(a, b, c, d, tint, key, u1 - u0, v1 - v0, u0, v0);
}
// An upright picture facing +z.
function diningPanel(x, y, z, w, h, name, tint = 0xffffff, key, i0, i1, n) {
  diningFace(pos(x - w / 2, y, z), pos(x + w / 2, y, z), pos(x + w / 2, y + h, z), pos(x - w / 2, y + h, z), name, tint, key, i0, i1, n);
}
// A box from x0..x1, y0..y1, z0..z1 with a cell on each face; the bottom is
// left out where it stands on the floor.
function diningBox(x0, x1, y0, y1, z0, z1, tint, name = 'plain', key) {
  const f = (a, b, c, d) => diningFace(pos(...a), pos(...b), pos(...c), pos(...d), name, tint, key);
  f([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  f([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
  f([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  f([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  f([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
  if (y0 > 0.05) f([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
}
// A flat disc of n sides: real triangles, not quads.
function diningDisc(x, y, z, r, n, tint, key = 'diningAtlas') {
  const g = buf(key),
    k = g.p.length / 3,
    col = color(tint);
  g.p.push(...pos(x, y, z));
  for (let j = 0; j < n; j++) g.p.push(...pos(x + Math.sin((j * 2 * PI) / n) * r, y, z + Math.cos((j * 2 * PI) / n) * r));
  for (let j = 0; j <= n; j++) {
    g.c.push(col.r, col.g, col.b);
    g.u.push(...diningPlainUV);
  }
  for (let j = 0; j < n; j++) g.i.push(k, k + 1 + j, k + 1 + ((j + 1) % n));
}
// A cylinder or cone of n sides wrapped once by a cell, with a plain top.
function diningRound(x, z, y0, y1, r0, r1, n, tint, name = 'plain', top = true, key) {
  const ring = (j, r, y) => pos(x + Math.sin((j * 2 * PI) / n) * r, y, z + Math.cos((j * 2 * PI) / n) * r);
  for (let j = 0; j < n; j++) diningFace(ring(j, r0, y0), ring(j + 1, r0, y0), ring(j + 1, r1, y1), ring(j, r1, y1), name, tint, key, j, j + 1, n);
  if (top && r1 > 0.004) diningDisc(x, y1, z, r1, n, top === true ? tint : top, key);
}
// Two pictures crossed about a vertical axis (siphons, table legs).
function diningCross(x, z, y, w, h, name, tint, turn = 0, key) {
  for (const t of [turn, turn + PI / 2]) at(x, z, t, () => diningPanel(0, y, 0, w, h, name, tint, key));
}
// A paper lantern (chōchin) hanging from the ceiling, its top at y.
function diningLantern(...args) {
  return cityPart('Lamp', () => drawDiningLantern(...args));
}
function drawDiningLantern(x, y, z, radius, height, name, ceiling) {
  const n = 8,
    rings = [[0, 0.62], [0.18, 0.94], [0.5, 1], [0.82, 0.94], [1, 0.62]];
  for (let j = 0; j < 4; j++) {
    const [t0, r0] = rings[j],
      [t1, r1] = rings[j + 1],
      [x0, y0, w, h] = diningCells[name];
    for (let k = 0; k < n; k++) {
      const ring = (a, r, t) => pos(x + Math.sin((a * 2 * PI) / n) * r * radius, y - t * height, z + Math.cos((a * 2 * PI) / n) * r * radius),
        u0 = (x0 + 2 + ((w - 4) * k) / n) / 1024,
        u1 = (x0 + 2 + ((w - 4) * (k + 1)) / n) / 1024,
        v0 = 1 - (y0 + 2 + (h - 4) * t1) / 1024,
        v1 = 1 - (y0 + 2 + (h - 4) * t0) / 1024;
      quad(ring(k, r1, t1), ring(k + 1, r1, t1), ring(k + 1, r0, t0), ring(k, r0, t0), 0xffffff, 'diningLit', u1 - u0, v1 - v0, u0, v0);
    }
  }
  diningRound(x, z, y - 0.035, y + 0.01, radius * 0.66, radius * 0.66, 6, 0x1c1714);
  diningRound(x, z, y - height - 0.03, y - height + 0.012, radius * 0.66, radius * 0.66, 6, 0x1c1714);
  diningBox(x - 0.006, x + 0.006, y, ceiling, z - 0.006, z + 0.006, 0x1c1714);
}

// The atlas, painted once.
function diningAtlas() {
  const rnd = random(80713),
    mincho = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';
  return paint(1024, 1024, (c) => {
    const cell = (name, draw) => {
      const [x, y, w, h] = diningCells[name];
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.translate(x, y);
      draw(w, h);
      c.restore();
    };
    const fill = (col, x, y, w, h) => {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    };
    const disc = (x, y, rx, ry, col) => {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, 2 * PI);
      c.fill();
    };
    const text = (s, x, y, size, col, face = font, weight = 700) => {
      c.font = weight + ' ' + size + 'px ' + face;
      c.fillStyle = col;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(s, x, y);
    };
    // Vertical writing: the long-vowel mark turns upright.
    const column = (s, x, y, size, col, face, weight) =>
      [...s].forEach((ch, i) => {
        const cy = y + i * size * 1.04;
        if (ch !== 'ー') return text(ch, x, cy, size, col, face, weight);
        c.save();
        c.translate(x, cy);
        c.rotate(PI / 2);
        text(ch, 0, 0, size, col, face, weight);
        c.restore();
      });
    const streaks = (w, h, n, rgb, alpha, vertical = false) => {
      for (let i = 0; i < n; i++) {
        c.fillStyle = `rgba(${rgb},${alpha * rnd()})`;
        if (vertical) c.fillRect(rnd() * w, 0, 1 + rnd() * 1.5, h);
        else c.fillRect(0, rnd() * h, w, 1 + rnd() * 1.5);
      }
    };
    // Pale wood with the grain along u, boards every quarter.
    cell('wood', (w, h) => {
      fill('#eadfcd', 0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        const y = rnd() * h;
        c.strokeStyle = `rgba(120,78,40,${0.05 + rnd() * 0.14})`;
        c.lineWidth = 0.6 + rnd() * 2;
        c.beginPath();
        c.moveTo(0, y);
        for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x * 0.018 + i) * 2.2);
        c.stroke();
      }
      for (let y = 64; y < h; y += 64) fill('rgba(70,40,18,0.32)', 0, y - 1, w, 2);
    });
    // Two tatami mats side by side, their bound edges along v.
    cell('tatami', (w, h) => {
      fill('#cdbf8b', 0, 0, w, h);
      for (let y = 0; y < h; y += 3) fill(y % 6 ? 'rgba(90,80,30,0.12)' : 'rgba(255,250,210,0.14)', 0, y, w, 1.5);
      streaks(w, h, 60, '80,70,30', 0.08);
      for (const x of [0, 120, 128, 248]) fill('#2f2c22', x, 0, 8, h);
      for (const x of [2, 122, 130, 250]) fill('rgba(200,190,150,0.35)', x, 0, 1, h);
    });
    // Paper lanterns, the word twice round.
    for (const [name, top, mid, ink, word] of [
      ['lanternRed', '#7a1a12', '#e8341c', '#160c0a', '酒'],
      ['lanternWhite', '#b8a07a', '#fff4dc', '#b0201a', '焼鳥'],
    ])
      cell(name, (w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h);
        for (const [p, col] of [[0, top], [0.25, mid], [0.75, mid], [1, top]]) g.addColorStop(p, col);
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        for (let y = 4; y < h; y += 9) fill('rgba(40,10,5,0.22)', 0, y, w, 2);
        // The cell is stretched about four times across the lantern.
        for (const x of [w * 0.25, w * 0.75]) {
          const size = word.length > 1 ? 92 : 118;
          c.save();
          c.translate(x, 0);
          c.scale(0.3, 1);
          column(word, 0, h / 2 - ((word.length - 1) * size * 1.04) / 2, size, ink, mincho, 900);
          c.restore();
        }
      });
    // Brushed stainless steel.
    cell('steel', (w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#e2e5e7');
      g.addColorStop(1, '#b4b9bd');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      streaks(w, h, 120, '255,255,255', 0.35);
      streaks(w, h, 90, '40,45,50', 0.12);
    });
    cell('plain', (w, h) => fill('#ffffff', 0, 0, w, h));
    // A glass lamp shade, brightest at its rim.
    cell('shade', (w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#fff7e4');
      g.addColorStop(0.5, '#f2c27a');
      g.addColorStop(1, '#a8682c');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    cell('clock', (w, h) => {
      disc(32, 32, 30, 30, '#3a2a1e');
      disc(32, 32, 26, 26, '#f6f0e2');
      for (let k = 0; k < 12; k++) {
        const a = (k * PI) / 6;
        fill('#2a2420', 31 + Math.sin(a) * 21, 31 - Math.cos(a) * 21, 2.5, 2.5);
      }
      c.strokeStyle = '#1e1a18';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(32, 32);
      c.lineTo(32 + 10, 32 - 9);
      c.moveTo(32, 32);
      c.lineTo(32 - 3, 32 + 18);
      c.stroke();
    });
    // A floor cushion: cloth with a stitched border and a tuft.
    cell('cushion', (w, h) => {
      fill('#f2f0ec', 0, 0, w, h);
      streaks(w, h, 40, '0,0,0', 0.08);
      streaks(w, h, 40, '0,0,0', 0.06, true);
      c.strokeStyle = 'rgba(0,0,0,0.25)';
      c.lineWidth = 1.5;
      c.strokeRect(5, 5, w - 10, h - 10);
      fill('rgba(0,0,0,0.3)', 30, 26, 4, 12);
      fill('rgba(0,0,0,0.3)', 26, 30, 12, 4);
    });
    // Buttoned velvet.
    cell('fabric', (w, h) => {
      fill('#eeeeee', 0, 0, w, h);
      for (let y = -16; y < h + 16; y += 16)
        for (let x = ((y / 16) % 2) * 16 - 16; x < w + 16; x += 32) {
          const g = c.createRadialGradient(x, y, 1, x, y, 16);
          g.addColorStop(0, 'rgba(0,0,0,0.35)');
          g.addColorStop(0.25, 'rgba(0,0,0,0.08)');
          g.addColorStop(1, 'rgba(255,255,255,0.08)');
          c.fillStyle = g;
          c.fillRect(x - 16, y - 16, 32, 32);
        }
    });
    // Glowing charcoal under a grill.
    cell('coal', (w, h) => {
      fill('#1a120d', 0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const x = rnd() * w,
          y = rnd() * h,
          r = 4 + rnd() * 7,
          g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rnd() < 0.5 ? '#ffd27a' : '#ff8a2a');
        g.addColorStop(0.6, '#c2340e');
        g.addColorStop(1, 'rgba(40,10,5,0)');
        c.fillStyle = g;
        c.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      for (let x = 3; x < w; x += 9) fill('rgba(30,30,32,0.85)', x, 0, 2.5, h);
    });
    // Wooden menu tags on a dark board.
    cell('menuRamen', (w, h) => {
      fill('#3b2618', 0, 0, w, h);
      const words = ['醤油', '味噌', '塩', '豚骨', 'つけ麺', '餃子', 'ライス', '替玉'],
        prices = ['800', '850', '800', '900', '950', '400', '150', '120'];
      for (let i = 0; i < 8; i++) {
        const x = 6 + i * 63.2,
          red = i === 5;
        fill(red ? '#b3261c' : '#efe1c2', x, 8, 56, h - 16);
        streaks(56, 2, 0, '0,0,0', 0);
        for (let k = 0; k < 8; k++) fill('rgba(120,80,40,0.08)', x + rnd() * 50, 8, 2, h - 16);
        column(words[i], x + 28, 36, words[i].length > 2 ? 30 : 36, red ? '#fff6e6' : '#1c1410', font, 800);
        text(prices[i], x + 28, h - 26, 19, red ? '#ffe9a8' : '#b3261c', font, 700);
      }
    });
    // Paper strips written by hand on a dark board.
    cell('menuIzakaya', (w, h) => {
      fill('#2a1c14', 0, 0, w, h);
      const words = ['焼き鳥', '枝豆', '刺身', '生ビール', '冷奴', '唐揚げ', '焼酎', 'おでん'],
        prices = ['180', '380', '880', '550', '300', '580', '450', '120'];
      for (let i = 0; i < 8; i++) {
        const x = 6 + i * 63.2;
        fill('#f3ead4', x, 6, 56, h - 12);
        for (let k = 0; k < 30; k++) fill('rgba(120,100,60,0.08)', x + rnd() * 54, 6 + rnd() * (h - 14), 2, 2);
        const size = words[i].length > 3 ? 27 : 32;
        column(words[i], x + 28, 30, size, '#141010', mincho, 900);
        text(prices[i], x + 28, h - 22, 17, '#b0201a', mincho, 700);
      }
    });
    // A row of big bottles: sake (1.8 l), shōchū jugs, labels with plain words.
    cell('bottles', (w, h) => {
      const words = ['純米', '吟醸', '芋', '麦', '米', '梅酒', '辛口', '本醸造', '黒', '泡盛'];
      for (let x = 6; x < w - 40; ) {
        const type = rnd(),
          glass = ['#1d3a28', '#4a2a12', '#26323c', '#3a1c14', '#c9d2c4'][Math.floor(rnd() * 5)],
          bw = type < 0.6 ? 40 : 58,
          bh = type < 0.6 ? 200 + rnd() * 30 : 120 + rnd() * 30,
          top = h - bh;
        c.fillStyle = glass;
        if (type < 0.6) {
          c.fillRect(x, top + 70, bw, bh - 70);
          c.beginPath();
          c.moveTo(x, top + 72);
          c.quadraticCurveTo(x + 2, top + 40, x + bw / 2 - 7, top + 30);
          c.lineTo(x + bw / 2 + 7, top + 30);
          c.quadraticCurveTo(x + bw - 2, top + 40, x + bw, top + 72);
          c.fill();
          c.fillRect(x + bw / 2 - 7, top, 14, 32);
          fill('#d8c48a', x + bw / 2 - 8, top, 16, 8);
        } else {
          c.beginPath();
          c.ellipse(x + bw / 2, top + bh * 0.58, bw / 2, bh * 0.42, 0, 0, 2 * PI);
          c.fill();
          c.fillRect(x + bw / 2 - 9, top, 18, 20);
        }
        fill('rgba(255,255,255,0.22)', x + 5, top + (type < 0.6 ? 74 : 26), 4, bh * 0.45);
        const word = words[Math.floor(rnd() * words.length)],
          ly = type < 0.6 ? top + 92 : top + bh * 0.3,
          lh = type < 0.6 ? 88 : bh * 0.5;
        fill(rnd() < 0.7 ? '#f4ecd8' : '#e8d8a0', x + 6, ly, bw - 12, lh);
        const size = Math.min(26, (lh - 10) / word.length);
        column(word, x + bw / 2, ly + 6 + size / 2, size, rnd() < 0.3 ? '#a01c14' : '#141010', mincho, 900);
        x += bw + 4 + rnd() * 6;
      }
    });
    // A meal-ticket machine: rows of plain buttons, slots and a tray.
    cell('ticket', (w, h) => {
      fill('#e4e2dc', 0, 0, w, h);
      fill('#b3261c', 6, 6, w - 12, 30);
      text('食券', w / 2, 21, 20, '#ffffff', font, 800);
      fill('#2b2e33', 6, 42, w - 12, 140);
      const cols = ['#f2c94c', '#f6f4ee', '#f6f4ee', '#e86a50', '#f6f4ee', '#8fc79a', '#f6f4ee', '#9cc0e8'];
      for (let j = 0; j < 7; j++)
        for (let i = 0; i < 3; i++) {
          const bx = 11 + i * 36,
            by = 47 + j * 19;
          fill(j === 0 ? cols[0] : cols[(i * 3 + j) % cols.length], bx, by, 33, 15);
          fill('rgba(0,0,0,0.35)', bx + 4, by + 5, 18 + ((i + j) % 3) * 3, 2);
          fill('rgba(0,0,0,0.25)', bx + 4, by + 9, 12, 2);
        }
      fill('#1a1c1e', 14, 192, 30, 8);
      fill('#9aa0a4', 12, 190, 34, 2);
      fill('#1a1c1e', 60, 190, 54, 10);
      fill('#2a4a2a', 14, 208, 46, 14);
      text('0', 52, 215, 12, '#9cf09a', font, 700);
      fill('#3a3c40', 30, 232, 68, 16);
    });
    // Side views, white so that tints colour them: a chair and a table.
    cell('chair', (w, h) => {
      c.strokeStyle = '#ffffff';
      c.lineCap = 'round';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(12, 4);
      c.quadraticCurveTo(8, 60, 11, 124);
      c.moveTo(50, 62);
      c.lineTo(53, 124);
      c.moveTo(10, 60);
      c.lineTo(56, 60);
      c.moveTo(11, 100);
      c.lineTo(52, 100);
      c.stroke();
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(12, 14);
      c.lineTo(22, 18);
      c.moveTo(12, 34);
      c.lineTo(22, 36);
      c.stroke();
    });
    cell('legs', (w, h) => {
      fill('#ffffff', 0, 0, w, 12);
      fill('#ffffff', 8, 0, 9, h);
      fill('#ffffff', w - 17, 0, 9, h);
      fill('#ffffff', 8, 96, w - 16, 5);
      fill('rgba(255,255,255,1)', 0, 10, w, 2);
    });
    // A coffee siphon on its stand, over a small burner.
    cell('siphon', (w, h) => {
      fill('#3a3634', 10, 118, 44, 8);
      fill('#3a3634', 50, 40, 5, 82);
      fill('#3a3634', 30, 60, 22, 4);
      fill('#bfc8cc', 24, 104, 16, 14);
      disc(32, 84, 17, 18, '#d6e2e6');
      c.fillStyle = '#3a1e12';
      c.beginPath();
      c.ellipse(32, 84, 17, 18, 0, 0.15, PI - 0.15);
      c.fill();
      fill('#d6e2e6', 28, 30, 8, 40);
      c.fillStyle = '#d6e2e6';
      c.beginPath();
      c.moveTo(18, 4);
      c.lineTo(46, 4);
      c.lineTo(38, 34);
      c.lineTo(26, 34);
      c.fill();
      fill('rgba(255,255,255,0.9)', 22, 8, 3, 22);
      fill('rgba(255,255,255,0.8)', 22, 76, 3, 12);
      fill('#8a5a3a', 22, 16, 20, 10);
    });
    // A plain back door with a short curtain across its top.
    cell('door', (w, h) => {
      fill('#3a2c22', 0, 0, w, h);
      fill('#8a6a4c', 8, 8, w - 16, h - 8);
      for (let k = 0; k < 14; k++) fill('rgba(60,40,20,0.18)', 10 + rnd() * (w - 20), 8, 1.5, h - 8);
      fill('#c8b089', 96, 140, 10, 4);
      fill('#26324a', 4, 4, w / 2 - 6, 104);
      fill('#26324a', w / 2 + 2, 4, w / 2 - 6, 104);
      c.strokeStyle = 'rgba(240,235,220,0.85)';
      c.lineWidth = 3;
      for (const x of [w / 4, (w * 3) / 4]) {
        c.beginPath();
        c.arc(x, 56, 18, 0, 2 * PI);
        c.stroke();
      }
      fill('#1a2232', 0, 0, w, 6);
    });
    // A framed painting: hills over water.
    cell('picture', (w, h) => {
      fill('#7a5a2a', 0, 0, w, h);
      fill('#c9a35a', 5, 5, w - 10, h - 10);
      const g = c.createLinearGradient(0, 12, 0, h - 12);
      g.addColorStop(0, '#e8d2a8');
      g.addColorStop(0.55, '#d8a878');
      g.addColorStop(1, '#5a7486');
      c.fillStyle = g;
      c.fillRect(12, 12, w - 24, h - 24);
      c.fillStyle = '#4a5a4a';
      c.beginPath();
      c.moveTo(12, 78);
      c.lineTo(42, 46);
      c.lineTo(64, 66);
      c.lineTo(88, 40);
      c.lineTo(116, 74);
      c.lineTo(116, 84);
      c.lineTo(12, 84);
      c.fill();
      disc(92, 30, 9, 9, '#f6e8c8');
      fill('rgba(255,255,255,0.25)', 20, 92, 80, 2);
    });
    // A chalk board of the day's coffee and cake.
    cell('chalk', (w, h) => {
      fill('#6a4a2c', 0, 0, w, h);
      fill('#22302a', 6, 6, w - 12, h - 12);
      text('珈琲', w / 2, 26, 24, 'rgba(250,250,240,0.92)', font, 700);
      const lines = [['ブレンド', '480'], ['紅茶', '450'], ['ケーキ', '400'], ['ナポリタン', '780']];
      lines.forEach(([s, p], i) => {
        c.font = '600 12px ' + font;
        c.textAlign = 'left';
        c.fillStyle = 'rgba(240,240,230,0.85)';
        c.fillText(s, 14, 56 + i * 17);
        c.textAlign = 'right';
        c.fillStyle = 'rgba(250,220,150,0.9)';
        c.fillText(p, w - 14, 56 + i * 17);
      });
    });
    // Cups and saucers, mugs and jars of beans on a shelf.
    cell('cups', (w, h) => {
      for (let x = 4; x < w - 30; ) {
        const t = rnd(),
          col = ['#f6f2ea', '#f0e6d2', '#3a5a8a', '#8a3a2a', '#e8e0c8', '#4a6a4a'][Math.floor(rnd() * 6)];
        if (t < 0.55) {
          const n = 1 + Math.floor(rnd() * 3);
          for (let k = 0; k < n; k++) {
            const y = h - 8 - k * 26;
            fill('#efe9dc', x, y, 46, 6);
            c.fillStyle = col;
            c.beginPath();
            c.moveTo(x + 7, y - 20);
            c.lineTo(x + 39, y - 20);
            c.lineTo(x + 34, y);
            c.lineTo(x + 12, y);
            c.fill();
            c.strokeStyle = col;
            c.lineWidth = 3;
            c.beginPath();
            c.arc(x + 40, y - 11, 5, -PI / 2, PI / 2);
            c.stroke();
            fill('rgba(0,0,0,0.25)', x + 7, y - 20, 32, 2);
          }
          x += 52;
        } else if (t < 0.8) {
          fill('#d8dcd8', x, h - 74, 36, 70);
          for (let k = 0; k < 60; k++) disc(x + 4 + rnd() * 28, h - 6 - rnd() * 52, 3, 2, rnd() < 0.5 ? '#4a2a16' : '#6a3a1e');
          fill('#3a3634', x - 2, h - 80, 40, 8);
          fill('rgba(255,255,255,0.35)', x + 4, h - 70, 3, 60);
          x += 42;
        } else {
          c.fillStyle = col;
          c.fillRect(x, h - 40, 30, 36);
          c.strokeStyle = col;
          c.lineWidth = 4;
          c.beginPath();
          c.arc(x + 30, h - 22, 8, -PI / 2, PI / 2);
          c.stroke();
          x += 44;
        }
        fill('rgba(0,0,0,0)', 0, 0, 0, 0);
      }
    });
    // A kitchen shelf: stacks of bowls, steel tubs and seasoning pots.
    cell('jars', (w, h) => {
      for (let x = 4; x < w - 30; ) {
        const t = rnd();
        if (t < 0.4) {
          const n = 3 + Math.floor(rnd() * 3);
          for (let k = 0; k < n; k++) {
            const y = h - 4 - k * 13;
            c.fillStyle = '#f4f2ec';
            c.beginPath();
            c.moveTo(x, y - 13);
            c.lineTo(x + 50, y - 13);
            c.lineTo(x + 40, y);
            c.lineTo(x + 10, y);
            c.fill();
            fill('#b3261c', x + 1, y - 13, 48, 3);
          }
          x += 56;
        } else if (t < 0.7) {
          fill('#b8bec2', x, h - 54, 40, 50);
          fill('#d8dde0', x - 2, h - 58, 44, 6);
          fill('rgba(255,255,255,0.5)', x + 5, h - 50, 3, 42);
          x += 48;
        } else {
          fill(['#f2f0ea', '#e8d8b0', '#c83a2a'][Math.floor(rnd() * 3)], x, h - 40, 28, 36);
          fill(['#d83a2a', '#2a6a3a', '#f0c040'][Math.floor(rnd() * 3)], x - 1, h - 46, 30, 8);
          x += 34;
        }
      }
    });
    // Shōji: paper in a wooden lattice over a board.
    cell('shoji', (w, h) => {
      fill('#f4efe2', 0, 0, w, h);
      for (let k = 0; k < 40; k++) fill('rgba(180,160,120,0.06)', rnd() * w, rnd() * h, 6, 6);
      for (let x = 0; x <= w; x += w / 4) fill('#a8865c', x - 2, 0, 4, h);
      for (let y = 0; y < 200; y += 33) fill('#a8865c', 0, y - 2, w, 4);
      fill('#8a6a46', 0, 198, w, h - 198);
      fill('#6a4e32', 0, 196, w, 4);
      c.strokeStyle = '#6a4e32';
      c.lineWidth = 6;
      c.strokeRect(0, 0, w, h);
    });
    // Ramen bowls stacked: white with a red meander band under the rim.
    cell('bowls', (w, h) => {
      for (let k = 0; k < 4; k++) {
        const y = k * 32;
        fill('#f6f4ee', 0, y, w, 32);
        fill('#b3261c', 0, y + 3, w, 10);
        c.strokeStyle = '#f6f4ee';
        c.lineWidth = 1.5;
        c.beginPath();
        for (let x = 0; x < w; x += 12) {
          c.moveTo(x + 2, y + 11);
          c.lineTo(x + 2, y + 5);
          c.lineTo(x + 9, y + 5);
          c.lineTo(x + 9, y + 9);
          c.lineTo(x + 5, y + 9);
        }
        c.stroke();
        fill('rgba(0,0,0,0.25)', 0, y + 30, w, 2);
      }
    });
    // A lit cake showcase seen through its glass.
    cell('cakes', (w, h) => {
      fill('#f8ead2', 0, 0, w, h);
      for (const y of [44, 90]) fill('#b89a76', 0, y, w, 4);
      const cakes = [
        ['#fbf6ee', '#d8283a'],
        ['#5a3220', '#3a1e12'],
        ['#f2d488', '#c88a3a'],
        ['#f6e6c8', '#e8a0b0'],
        ['#e8c060', '#7a3e18'],
      ];
      for (const y of [44, 90])
        for (let x = 8; x < w - 30; x += 40) {
          const [body, topc] = cakes[Math.floor(rnd() * cakes.length)];
          fill(body, x, y - 22, 30, 22);
          fill(topc, x, y - 26, 30, 5);
          if (topc === '#d8283a') disc(x + 15, y - 29, 4, 4, '#d8283a');
          fill('#ffffff', x + 6, y - 6, 18, 5);
        }
      c.fillStyle = 'rgba(255,255,255,0.28)';
      c.beginPath();
      c.moveTo(40, 0);
      c.lineTo(70, 0);
      c.lineTo(20, h);
      c.lineTo(-10, h);
      c.fill();
    });
    // A counter case of skewers and fish on ice.
    cell('neta', (w, h) => {
      fill('#dfe8ec', 0, 0, w, h);
      for (let k = 0; k < 80; k++) fill('rgba(255,255,255,0.6)', rnd() * w, 40 + rnd() * (h - 40), 5, 3);
      for (let x = 6; x < w - 20; x += 22) {
        const t = rnd();
        if (t < 0.5) {
          fill('#c8a878', x + 9, 30, 2, 60);
          for (let k = 0; k < 4; k++) disc(x + 10, 36 + k * 11, 8, 6, rnd() < 0.5 ? '#e8a090' : '#c87a5a');
        } else if (t < 0.8) {
          disc(x + 10, h - 30, 11, 22, ['#f08a5a', '#b8323a', '#f4e8e0'][Math.floor(rnd() * 3)]);
          fill('#4a8a3a', x + 2, h - 14, 18, 6);
        } else disc(x + 10, h - 26, 10, 8, '#f0e0c0');
      }
      fill('rgba(255,255,255,0.35)', 0, 0, w, 8);
    });
  });
}

// One room's layout: the bar (counter, stools and the kitchen or back bar
// behind them) and the seating along the free walls. Everything is placed in
// frames [x, z, yaw] of the room with yaw a multiple of a right angle, so a
// local box turns into an axis-aligned box of the room.
function diningRect([ox, oz, yaw], x0, x1, z0, z1) {
  const c = Math.round(Math.cos(yaw)),
    s = Math.round(Math.sin(yaw)),
    p = (x, z) => [ox + c * x - s * z, oz + s * x + c * z],
    [a, b] = p(x0, z0),
    [e, g] = p(x1, z1);
  return [Math.min(a, e), Math.max(a, e), Math.min(b, g), Math.max(b, g)];
}
function diningPalette(kind, r) {
  const pick = (list) => list[Math.floor(r() * list.length)];
  if (kind === 'ramen')
    return {
      top: pick([0xf3dfbc, 0xe8c99c, 0xefe9de]),
      body: pick([0x8e2b22, 0x2c2826, 0xa77c52, 0x34495e]),
      seat: pick([0xb3261e, 0x1f1f1f, 0xd9a21b, 0x8c1d18]),
      soup: pick([0xe2cfa4, 0x7a4e2a, 0xcf9a54]),
      table: pick([0xd8b88c, 0x9a6a44]),
      stool: 'round',
    };
  if (kind === 'cafe')
    return {
      top: pick([0x8a5a36, 0x6e4528, 0xa87a4e]),
      body: pick([0x4a2e1c, 0x3a2618, 0x5e3c24]),
      seat: pick([0x8e1f26, 0x2f5040, 0x7a4a2a, 0x2c3a5a]),
      table: pick([0x5a3820, 0x3e2616, 0x6e4a2c]),
      shade: pick([0xffffff, 0xffe8c8]),
      stool: 'cafe',
    };
  return {
    top: pick([0xe2c69c, 0xd2b07e, 0xc8a06c]),
    body: pick([0x5e4026, 0x4a3220, 0x7a5432]),
    seat: pick([0xa8281e, 0x6e4a2c, 0x2a2624]),
    table: pick([0x8a6440, 0x6a4a30]),
    stool: r() < 0.5 ? 'round' : 'square',
    lantern: r() < 0.6 ? 'lanternRed' : 'lanternWhite',
    cushion: pick([0x2c3a5e, 0x8a2a24, 0x6a4a2a]),
  };
}
function diningPlan(room) {
  const r = random(room.bay * 7919 + 1201),
    { kind, w, d } = room,
    L = -w / 2,
    R = w / 2,
    ex = room.door[1] + 0.2,
    // The walk in from the door runs straight to the back wall, left of lane.
    lane = L + 0.92,
    items = [],
    cols = [],
    pal = diningPalette(kind, r);
  const block = (f, x0, x1, z0, z1, role) => {
    const [a, b, e, g] = diningRect(f, x0, x1, z0, z1);
    if (b - a > 0.01 && g - e > 0.01) items.push({ t: 'block', role, x: (a + b) / 2, z: (e + g) / 2, w: b - a, d: g - e, solid: true });
  };
  const put = (t, f, extra) => {
    items.push({ t, f, x: f[0], z: f[1], w: 0, d: 0, solid: false, ...extra });
  };
  // The bar: W deep behind the counter, the counter C deep, stools S.
  const C = kind === 'ramen' ? 0.46 : 0.5,
    S = 0.25,
    want = kind === 'ramen' ? 1.25 : kind === 'cafe' ? 1.15 : 1.1,
    backFits = w >= 3.6 && d - (want + C + S) >= 2.45,
    back = backFits && r() < (kind === 'ramen' ? 0.5 : kind === 'cafe' ? 0.6 : 0.7),
    seating = { ramen: ['tables'], cafe: ['bench', 'tables'], izakaya: ['agari', 'tables'] }[kind];
  // A door at the end of the walk in, to the kitchen or the toilet.
  if (d >= 3.4) put('door', [L + 0.47, -d + 0.012, 0], { span: 0.72 });
  if (back) {
    const W = want,
      D = W + C + S,
      zs = -d + D,
      xa = lane - 0.07,
      len = R - xa,
      f = [(xa + R) / 2, -d, 0];
    put('bar', f, { len, W, C, kind, pal, open: -1 });
    block(f, -len / 2, len / 2, 0, W + C, 'bar');
    block(f, -len / 2 + 0.06, len / 2 - 0.06, W + C, D, 'stools');
    // Ramen: the ticket machine just inside, right of the door.
    if (kind === 'ramen') {
      const f2 = [ex + 0.25, -0.58, PI / 2];
      put('machine', f2);
      block(f2, -0.28, 0.28, -0.23, 0.23, 'machine');
    }
    // Seating along the right-hand wall from the glass back to the stools,
    // and a row of tables down the middle when there is room for aisles.
    let edge = R;
    for (const t of seating) {
      const cw = diningWidth(t, w);
      if (R - cw >= ex + 0.05 && -0.2 - (zs + 0.95) >= 1.5) {
        cols.push({ x: R, side: 1, z0: zs + 0.95, z1: -0.2, t, cw });
        edge = R - cw;
        break;
      }
    }
    // (Clear of the glass, so the way round its front stays open.)
    const m0 = Math.max(ex, lane + 0.03),
      z1 = -1.2;
    if (edge - (m0 + 0.72) >= 0.95 && z1 - (zs + 0.95) >= 1.5) cols.push({ x: m0, side: -1, z0: zs + 0.95, z1, t: 'tables', cw: 0.72, middle: true });
    if (-1.5 - zs > 1.2) put('decor', [L, (zs - 1.5) / 2, -PI / 2], { len: -1.5 - zs, kind });
  } else {
    const W = Math.min(want, w - C - S - 0.97),
      D = W + C + S,
      xs = R - D,
      z0 = kind === 'ramen' || xs < ex + 0.05 ? -1.55 : -0.6,
      len = z0 + d,
      f = [R, (z0 - d) / 2, PI / 2];
    put('bar', f, { len, W, C, kind, pal, open: 1 });
    block(f, -len / 2, len / 2, 0, W + C, 'bar');
    block(f, -len / 2 + 0.06, len / 2 - 0.06, W + C, D, 'stools');
    if (kind === 'ramen') {
      const f2 = [R - 0.25, -1.0, PI / 2];
      put('machine', f2);
      block(f2, -0.28, 0.28, -0.23, 0.23, 'machine');
    } else if (kind === 'cafe' && z0 < -1.4 && R - 0.5 > ex + 0.05) {
      const f2 = [R - 0.3, -0.55, 0];
      put('coat', f2);
      block(f2, -0.2, 0.2, -0.2, 0.2, 'coat');
    }
    // Tables down the middle when there are aisles either side.
    // (Clear of the glass and the back wall, so there are ways round.)
    const m0 = Math.max(ex, lane + 0.03);
    if (xs - (m0 + 0.72) >= 0.95 && d - 2.2 >= 1.5) cols.push({ x: m0, side: -1, z0: -d + 1.0, z1: -1.2, t: 'tables', cw: 0.72, middle: true });
    if (d > 3.3) put('decor', [L, (-d - 1.5) / 2, -PI / 2], { len: d - 1.7, kind });
  }
  for (const col of cols) diningColumn(room, col, pal, r, put, block);
  return items;
}
// The depth from the wall of each kind of seating.
function diningWidth(t, avail) {
  return t === 'tables' ? 0.72 : t === 'bench' ? 1.62 : clamp(avail, 1.45, 1.75);
}
// A row of seats along a wall at x (side 1: the room is at -x; side -1: at
// +x), or down the middle of the room with its left edge at x.
function diningColumn(room, { x, side, z0, z1, t, cw, middle }, pal, r, put, block) {
  const zc = (z0 + z1) / 2,
    len = z1 - z0,
    f = [x, zc, (side * PI) / 2],
    units = [];
  if (t === 'tables') {
    const n = Math.floor((len + 0.3) / 1.8);
    for (let i = 0; i < n; i++) units.push(-((n - 1) * 1.8) / 2 + i * 1.8);
    for (const c of units) block(f, c - 0.75, c + 0.75, 0, cw, 'seats');
  } else if (t === 'bench') {
    const n = Math.floor((len - 0.1) / 1.3);
    for (let i = 0; i < n; i++) units.push(-((n - 1) * 1.3) / 2 + i * 1.3);
    block(f, -len / 2, len / 2, 0, 0.52, 'seats');
    for (const c of units) block(f, c - 0.32, c + 0.32, 0.52, cw, 'seats');
  } else {
    const n = Math.max(1, Math.round(len / 1.9));
    for (let i = 0; i < n; i++) units.push(-len / 2 + ((i + 0.5) * len) / n);
    block(f, -len / 2, len / 2, 0, cw, 'seats');
  }
  if (units.length) put('seats', f, { t2: t, len, cw, units, pal, kind: room.kind, middle });
}

// Drawing, in the detail layer.
function diningRoom(room, plan) {
  const r = random(room.bay * 613 + 29);
  for (const it of plan) {
    if (it.t === 'block') continue;
    at(it.f[0], it.f[1], it.f[2], () => {
      if (it.t === 'bar') diningBar(room, it, r);
      else if (it.t === 'seats') diningSeats(room, it, r);
      else if (it.t === 'machine') diningMachine();
      else if (it.t === 'door') diningPanel(0, 0, 0, it.span, 1.95, 'door');
      else if (it.t === 'coat') diningCoat();
      else if (it.t === 'decor') diningDecor(room, it, r);
    });
  }
}
// A round stool: seat, post and foot.
function diningStool(x, z, seatTop, radius, tint, foot = 0x8e9396) {
  diningRound(x, z, seatTop - 0.07, seatTop, radius, radius, 8, tint);
  diningRound(x, z, 0.02, seatTop - 0.07, 0.03, 0.03, 4, foot, 'steel', false);
  diningDisc(x, 0.03, z, radius * 1.05, 6, foot);
}
// A square wooden stool.
function diningBlockStool(x, z, tint) {
  diningBox(x - 0.17, x + 0.17, 0.58, 0.63, z - 0.17, z + 0.17, tint, 'wood');
  diningCross(x, z, 0.012, 0.3, 0.57, 'legs', tint, PI / 4);
}
// A chair facing -x of its frame (its back at +x).
function diningChair(...args) {
  return cityPart('Chair', () => drawDiningChair(...args));
}
function drawDiningChair(x, z, tint, seat) {
  at(x, z, 0, () => {
    diningBox(-0.2, 0.2, 0.42, 0.47, -0.2, 0.2, seat, 'fabric');
    diningBox(0.17, 0.2, 0.56, 0.84, -0.16, 0.16, seat, 'fabric');
    for (const s of [-0.19, 0.19])
      diningFace(pos(0.22, 0.012, s), pos(-0.22, 0.012, s), pos(-0.22, 0.9, s), pos(0.22, 0.9, s), 'chair', tint);
  });
}
// The bar in its frame: the wall at z = 0, the room at +z, x along the wall.
function diningBar(room, it, r) {
  const { len, W, C, kind, pal, open } = it,
    h = room.h,
    X0 = -len / 2,
    X1 = len / 2,
    top = kind === 'ramen' ? 0.97 : kind === 'cafe' ? 1.02 : 1.0,
    front = W + C;
  // The floor behind the counter: a dark rubber mat.
  diningFace(pos(X0, 0.016, W), pos(X1, 0.016, W), pos(X1, 0.016, 0.03), pos(X0, 0.016, 0.03), 'plain', 0x2a2826);
  // The counter: a body, a top over the knees, a raised ledge on the staff side.
  diningBox(X0, X1, 0, top - 0.04, W, front - 0.14, pal.body, kind === 'ramen' ? 'plain' : 'wood');
  diningBox(X0 - 0.01, X1, top - 0.04, top, W - 0.02, front, pal.top, 'wood');
  if (kind !== 'cafe') {
    diningBox(X0, X1, top, top + 0.16, W, W + 0.12, pal.body, kind === 'ramen' ? 'plain' : 'wood');
    diningBox(X0 - 0.01, X1, top + 0.16, top + 0.19, W - 0.03, W + 0.16, pal.top, 'wood');
  }
  diningBox(X0, X1, 0, 0.1, front - 0.14, front - 0.12, 0x2a2420);
  // Stools.
  const pitch = kind === 'cafe' ? 0.68 : 0.58,
    n = Math.max(1, Math.floor((len - 0.5) / pitch) + 1),
    seats = [];
  for (let i = 0; i < n; i++) seats.push(-((n - 1) * pitch) / 2 + i * pitch);
  for (const x of seats) {
    if (pal.stool === 'square') diningBlockStool(x, front + 0.06, pal.top);
    else diningStool(x, front + 0.05, kind === 'cafe' ? 0.7 : 0.66, kind === 'cafe' ? 0.18 : 0.17, pal.seat, kind === 'cafe' ? 0x3a2a1e : 0x8e9396);
  }
  if (kind === 'ramen') diningRamenBar(room, it, r, seats, top);
  else if (kind === 'cafe') diningCafeBar(room, it, r, seats, top);
  else diningIzakayaBar(room, it, r, seats, top);
  // One more light over the counter.
  luminaire(0, front - 0.3, 0.32, h - 0.1);
}
// Wall menus or shelves cut into lengths of at most `most` metres.
function diningRun(x0, x1, most, fn) {
  const n = Math.max(1, Math.ceil((x1 - x0) / most));
  for (let i = 0; i < n; i++) fn(x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n);
}
function diningRamenBar(room, it, r, seats, top) {
  const { len, W, pal, open } = it,
    h = room.h,
    X0 = -len / 2 + 0.02,
    X1 = len / 2 - 0.02,
    rangeLen = clamp(len * 0.38, 0.75, 1.3),
    boilLen = len > 2.4 ? 0.62 : 0,
    // The range at the closed end, or at the open end.
    near = r() < 0.5,
    rA = near ? X1 - rangeLen : X0,
    rB = rA + rangeLen,
    bA = near ? rA - boilLen : rB,
    bB = bA + boilLen,
    wA = near ? X0 : bB,
    wB = near ? bA : X1,
    deep = Math.min(0.62, W - 0.35);
  // Range with stock pots, the big one with a ladle in it.
  diningBox(rA, rB, 0, 0.44, 0.02, deep, 0x7c8186, 'steel');
  const big = Math.min(0.24, rangeLen * 0.2, deep * 0.45),
    px = rA + big + 0.06;
  diningRound(px, deep * 0.5, 0.44, 0.86, big, big, 8, 0xd2d6d8, 'steel', false);
  diningDisc(px, 0.8, deep * 0.5, big * 0.96, 8, pal.soup);
  diningBox(px + big * 0.3, px + big * 0.3 + 0.02, 0.74, 1.12, deep * 0.5 - 0.01, deep * 0.5 + 0.01, 0x9aa0a4, 'steel');
  if (rangeLen > big * 2 + 0.36) {
    const small = Math.min(0.17, (rangeLen - big * 2 - 0.2) / 2),
      sx = rB - small - 0.06;
    diningRound(sx, deep * 0.5, 0.44, 0.74, small, small, 8, 0xc4c8cb, 'steel', 0x3a3430);
  }
  // Noodle boiler with its baskets.
  if (boilLen) {
    diningBox(bA, bB, 0, 0.84, 0.02, deep, 0xb4b9bc, 'steel');
    diningFace(pos(bA + 0.06, 0.845, deep - 0.06), pos(bB - 0.06, 0.845, deep - 0.06), pos(bB - 0.06, 0.845, 0.08), pos(bA + 0.06, 0.845, 0.08), 'plain', 0x5a5e60);
    for (let k = 0; k < 4; k++) {
      const x = bA + 0.13 + (k % 2) * 0.34,
        z = 0.18 + Math.floor(k / 2) * Math.max(0.1, deep - 0.36);
      diningBox(x - 0.008, x + 0.008, 0.8, 1.12, z - 0.008, z + 0.008, 0x9aa0a4);
    }
  }
  // Steel worktop with stacks of bowls and a board.
  if (wB - wA > 0.3) {
    diningBox(wA, wB, 0, 0.86, 0.02, deep, 0xc4c8cb, 'steel');
    const stacks = Math.min(3, Math.floor((wB - wA) / 0.3));
    for (let k = 0; k < stacks; k++) diningRound(wA + 0.15 + k * 0.24, deep * 0.55, 0.86, 1.04, 0.07, 0.09, 6, 0xffffff, 'bowls', 0xf6f4ee);
    if (wB - wA > 1.1) diningBox(wB - 0.5, wB - 0.1, 0.86, 0.885, deep * 0.25, deep * 0.8, 0xe8d8b8, 'wood');
    // A shelf above with stock on it, and the menu above that.
    const sy = 1.45;
    diningBox(wA, wB, sy - 0.03, sy, 0.02, 0.3, 0xc4c8cb, 'steel');
    diningRun(wA, wB, 0.9, (a, b) => diningPanel((a + b) / 2, sy, 0.14, b - a - 0.02, 0.3, 'jars'));
    if (h > 2.4)
      diningRun(wA + 0.04, wB - 0.04, 1.1, (a, b) => {
        const k = clamp(Math.round((b - a) / 0.135), 2, 8),
          i0 = Math.floor(r() * (9 - k));
        diningPanel((a + b) / 2, 1.82, 0.015, b - a, Math.min(0.42, h - 1.95), 'menuRamen', 0xffffff, 'diningAtlas', i0, i0 + k, 8);
      });
  }
  // The hood over the range and the boiler, menu tags on its face, ladles below.
  const hA = Math.min(rA, boilLen ? bA : rA) - 0.04,
    hB = Math.max(rB, boilLen ? bB : rB) + 0.04,
    hy = Math.min(1.9, h - 0.62);
  const hTop = Math.min(h - 0.08, hy + 0.5);
  diningBox(hA, hB, hy, hTop, 0.012, deep + 0.1, 0xc4c8cb, 'steel');
  diningBox((hA + hB) / 2 - 0.16, (hA + hB) / 2 + 0.16, hTop, h, 0.02, 0.34, 0xa4a9ad, 'steel');
  const k = clamp(Math.round((hB - hA) / 0.14), 2, 8);
  diningPanel((hA + hB) / 2, hy + 0.06, deep + 0.102, hB - hA - 0.06, 0.38, 'menuRamen', 0xffffff, 'diningAtlas', 0, k, 8);
  for (let j = 0; j < 3; j++) {
    const x = hA + 0.15 + j * 0.13;
    diningBox(x - 0.006, x + 0.006, hy - 0.36, hy, deep + 0.06, deep + 0.072, 0x9aa0a4);
    diningRound(x, deep + 0.066, hy - 0.42, hy - 0.36, 0.045, 0.05, 5, 0xb4b9bc, 'steel', false);
  }
  // On the customer side: condiment sets, a water jug and cups.
  const z = W + 0.22;
  for (let i = 0; i < seats.length; i += 2) {
    const x = seats[i] + 0.29 * (i + 1 < seats.length ? 1 : 0);
    [0xa82a1a, 0xf0ece4, 0x3a2418].forEach((tint, j) => diningRound(x - 0.07 + j * 0.06, z, top, top + 0.09, 0.024, 0.024, 4, tint));
    diningBox(x + 0.1, x + 0.26, top, top + 0.075, z - 0.04, z + 0.04, 0x7a5232, 'wood');
  }
  const jx = seats[Math.floor(seats.length / 2)] + 0.29 * open;
  diningRound(jx, z + 0.02, top, top + 0.2, 0.055, 0.05, 6, 0xc8dce4);
  for (const dx of [-0.12, 0.12]) diningRound(jx + dx, z + 0.06, top, top + 0.09, 0.034, 0.038, 5, 0xd8c09a);
}
function diningCafeBar(room, it, r, seats, top) {
  const { len, W, C, pal, open } = it,
    h = room.h,
    X0 = -len / 2 + 0.02,
    X1 = len / 2 - 0.02,
    deep = 0.55;
  // Back counter: cabinet, worktop, siphons, an urn and kettles.
  diningBox(X0, X1, 0, 0.86, 0.02, deep, pal.body, 'wood');
  diningBox(X0, X1, 0.86, 0.9, 0.02, deep + 0.02, pal.top, 'wood');
  const nSiphon = clamp(Math.floor(len / 0.7), 2, 4),
    sx = open > 0 ? X1 - 0.3 : X0 + 0.3;
  for (let i = 0; i < nSiphon; i++) diningCross(sx - open * i * 0.24, 0.3, 0.9, 0.17, 0.42, 'siphon', 0xffffff, PI / 4);
  const ux = open > 0 ? X0 + 0.3 : X1 - 0.3;
  diningRound(ux, 0.28, 0.9, 1.28, 0.12, 0.12, 8, 0xc8ccce, 'steel', 0x9a9ea2);
  diningRound(ux - open * 0.36, 0.32, 0.9, 1.03, 0.07, 0.055, 6, 0xc8ccce, 'steel');
  diningBox(ux - open * 0.36 + 0.05, ux - open * 0.36 + 0.16, 0.95, 0.97, 0.31, 0.33, 0xc8ccce);
  if (len > 2.2) {
    diningBox(ux - open * 0.7 - 0.07, ux - open * 0.7 + 0.07, 0.9, 1.12, 0.22, 0.38, 0x2a2624);
    diningRound(ux - open * 0.7, 0.3, 1.12, 1.24, 0.04, 0.075, 6, 0xd6e2e6);
  }
  // Shelves of cups, and a chalk board and a clock above them.
  for (const y of [1.34, 1.74]) {
    diningBox(X0, X1, y - 0.03, y, 0.02, 0.27, pal.top, 'wood');
    diningRun(X0, X1, 1.2, (a, b) => diningPanel((a + b) / 2, y, 0.14, b - a - 0.02, 0.3, 'cups'));
  }
  if (h > 2.5) {
    const s = Math.min(0.5, h - 2.12);
    diningPanel(open > 0 ? X0 + 0.45 : X1 - 0.45, 2.04, 0.015, s, s, 'chalk');
    if (len > 2) diningPanel(0, 2.06, 0.015, 0.28, 0.28, 'clock');
  }
  // The cake case on the counter at its open end, lit.
  const cx = open > 0 ? X1 - 0.45 : X0 + 0.45,
    y0 = top,
    y1 = top + 0.34,
    za = W + 0.06,
    zb = W + C - 0.06;
  diningFace(pos(cx - 0.38, y0, zb), pos(cx + 0.38, y0, zb), pos(cx + 0.38, y1, zb), pos(cx - 0.38, y1, zb), 'cakes', 0xffffff, 'diningLit');
  diningFace(pos(cx + 0.38, y0, za), pos(cx - 0.38, y0, za), pos(cx - 0.38, y1, za), pos(cx + 0.38, y1, za), 'cakes', 0xffffff, 'diningLit');
  diningBox(cx - 0.4, cx + 0.4, y1, y1 + 0.03, za - 0.02, zb + 0.02, pal.body, 'wood');
  for (const s of [-0.39, 0.39]) diningFace(pos(cx + s, y0, za), pos(cx + s, y0, zb), pos(cx + s, y1, zb), pos(cx + s, y1, za), 'plain', 0xd8e4e8);
  // Cups and a sugar pot by the seats.
  const z = W + C - 0.2;
  seats.forEach((x, i) => {
    if (Math.abs(x - cx) < 0.5) return;
    if (i % 2 === 0) {
      diningDisc(x, top + 0.006, z, 0.07, 6, 0xf4f0e8);
      diningRound(x, z, top + 0.006, top + 0.07, 0.035, 0.042, 6, 0xf4f0e8, 'plain', 0x3a1e12);
    } else diningRound(x, z - 0.1, top, top + 0.09, 0.04, 0.04, 6, 0xd8dcd8);
  });
}
function diningIzakayaBar(room, it, r, seats, top) {
  const { len, W, C, pal, open } = it,
    h = room.h,
    X0 = -len / 2 + 0.02,
    X1 = len / 2 - 0.02,
    deep = Math.min(0.48, W - 0.4),
    grill = len > 2.2 ? 0.85 : 0,
    gA = open > 0 ? X0 + 0.1 : X1 - 0.1 - grill,
    gB = gA + grill;
  // Cabinet and worktop, the grill with its hood.
  diningBox(X0, X1, 0, 0.86, 0.02, deep, pal.body, 'wood');
  diningBox(X0, X1, 0.86, 0.9, 0.02, deep + 0.02, 0xc4c8cb, 'steel');
  if (grill) {
    diningBox(gA, gB, 0.9, 0.98, 0.06, deep - 0.04, 0x6e7276, 'steel');
    diningFace(pos(gA + 0.03, 0.985, deep - 0.07), pos(gB - 0.03, 0.985, deep - 0.07), pos(gB - 0.03, 0.985, 0.09), pos(gA + 0.03, 0.985, 0.09), 'coal', 0xffffff, 'diningLit');
    for (let k = 0; k < 5; k++) {
      const x = gA + 0.12 + k * ((grill - 0.24) / 4);
      diningBox(x - 0.012, x + 0.012, 0.99, 1.0, 0.1, deep - 0.08, 0xd8b890);
    }
    const hy = Math.min(1.85, h - 0.55),
      hTop = Math.min(h - 0.08, hy + 0.45);
    diningBox(gA - 0.05, gB + 0.05, hy, hTop, 0.012, deep + 0.08, 0xb4b9bc, 'steel');
    diningBox((gA + gB) / 2 - 0.14, (gA + gB) / 2 + 0.14, hTop, h, 0.02, 0.3, 0x9a9fa3, 'steel');
  }
  // Shelves of big bottles between the grill and the beer server, menu
  // strips above.
  const bx = open > 0 ? X1 - 0.3 : X0 + 0.3,
    sA = open > 0 ? (grill ? gB + 0.1 : X0) : bx + 0.25,
    sB = open > 0 ? bx - 0.25 : grill ? gA - 0.1 : X1;
  if (sB - sA > 0.4) {
    for (const y of [1.22, 1.72]) {
      diningBox(sA, sB, y - 0.03, y, 0.02, 0.3, pal.top, 'wood');
      diningRun(sA, sB, 1.1, (a, b) => diningPanel((a + b) / 2, y, 0.15, b - a - 0.02, 0.46, 'bottles'));
    }
    if (h > 2.6)
      diningRun(sA + 0.04, sB - 0.04, 1.1, (a, b) => {
        const k = clamp(Math.round((b - a) / 0.135), 2, 8),
          i0 = Math.floor(r() * (9 - k));
        diningPanel((a + b) / 2, 2.22, 0.015, b - a, Math.min(0.42, h - 2.3), 'menuIzakaya', 0xffffff, 'diningAtlas', i0, i0 + k, 8);
      });
  }
  // Beer server at the open end of the back counter.
  diningBox(bx - 0.16, bx + 0.16, 0.9, 1.3, 0.08, 0.44, 0xd2d6d8, 'steel');
  diningRound(bx, 0.38, 1.3, 1.52, 0.025, 0.025, 5, 0xd2d6d8, 'steel');
  for (const dx of [-0.05, 0.05]) diningBox(bx + dx - 0.012, bx + dx + 0.012, 1.46, 1.6, 0.4, 0.425, 0x1e1a18);
  // A lit case of skewers and fish on the ledge.
  if (len > 1.6) {
    const cx = open > 0 ? 0.25 : -0.25,
      cw = Math.min(1.1, len * 0.4),
      y0 = top + 0.19,
      y1 = y0 + 0.2,
      za = W - 0.02,
      zb = W + 0.15;
    diningFace(pos(cx - cw / 2, y0, zb), pos(cx + cw / 2, y0, zb), pos(cx + cw / 2, y1, zb - 0.03), pos(cx - cw / 2, y1, zb - 0.03), 'neta', 0xffffff, 'diningLit');
    diningFace(pos(cx - cw / 2, y1, zb - 0.03), pos(cx + cw / 2, y1, zb - 0.03), pos(cx + cw / 2, y1, za), pos(cx - cw / 2, y1, za), 'plain', 0xdce6ea);
    for (const s of [-cw / 2, cw / 2]) diningFace(pos(cx + s, y0, za), pos(cx + s, y0, zb), pos(cx + s, y1, zb - 0.03), pos(cx + s, y1, za), 'plain', 0xb8c4c8);
  }
  // Small plates and cups on the counter.
  const z = W + C - 0.25;
  seats.forEach((x, i) => {
    if (i % 2) return;
    diningDisc(x, top + 0.006, z, 0.08, 6, 0xe8e0d0);
    diningRound(x + 0.14, z + 0.04, top, top + 0.06, 0.028, 0.032, 5, 0xf0ece4);
  });
  // Lanterns over the stools.
  const lanterns = Math.max(1, Math.min(3, Math.floor(len / 1.6)));
  for (let k = 0; k < lanterns; k++)
    diningLantern(-len / 2 + ((k + 0.5) * len) / lanterns, h - 0.3, W + C + 0.05, 0.15, 0.42, k % 2 ? 'lanternWhite' : pal.lantern, h);
}
// Seating along a wall, in the wall's frame (the wall at z = 0, the room at +z).
function diningSeats(room, it, r) {
  const { t2, len, cw, units, pal, kind } = it,
    h = room.h,
    table = pal.table,
    seat = pal.seat;
  if (t2 === 'tables') {
    for (const c of units) {
      // A table against the wall with a seat at either end.
      const ty = kind === 'cafe' ? 0.7 : 0.72;
      diningBox(c - 0.33, c + 0.33, ty - 0.035, ty, 0.02, 0.66, table, 'wood');
      for (const z of [0.08, 0.6]) diningPanel(c, 0.012, z, 0.6, ty - 0.05, 'legs', table);
      if (kind === 'cafe')
        for (const s of [-1, 1]) at(c + s * 0.54, 0.34, s > 0 ? 0 : PI, () => diningChair(0, 0, table, seat));
      else if (pal.stool === 'square') for (const s of [-1, 1]) diningBlockStool(c + s * 0.54, 0.34, pal.top);
      else for (const s of [-1, 1]) diningStool(c + s * 0.54, 0.34, 0.47, 0.17, pal.seat);
      if (kind === 'ramen') {
        diningRound(c - 0.1, 0.12, ty, ty + 0.09, 0.024, 0.024, 4, 0xa82a1a);
        diningRound(c + 0.0, 0.12, ty, ty + 0.09, 0.024, 0.024, 4, 0x3a2418);
        diningBox(c + 0.08, c + 0.24, ty, ty + 0.075, 0.08, 0.16, 0x7a5232, 'wood');
      }
      if (kind === 'cafe') diningPendant(c, 0.35, h, pal.shade);
      if (kind === 'izakaya') {
        diningRound(c - 0.05, 0.14, ty, ty + 0.13, 0.026, 0.018, 5, 0x3a2418);
        at(c + 0.08, 0.13, 0, () => diningPanel(0, ty, 0, 0.1, 0.16, 'menuIzakaya', 0xffffff, 'diningAtlas', 3, 4, 8));
      }
    }
    if (!it.middle && kind === 'ramen' && h > 2.4) diningPanel(0, 1.7, 0.012, Math.min(len - 0.2, 1.05), 0.4, 'menuRamen', 0xffffff, 'diningAtlas', 0, clamp(Math.round(Math.min(len - 0.2, 1.05) / 0.135), 2, 8), 8);
    if (!it.middle && kind === 'izakaya' && h > 2.4) diningPanel(0, 1.75, 0.012, Math.min(len - 0.2, 1.05), 0.4, 'menuIzakaya', 0xffffff, 'diningAtlas', 0, clamp(Math.round(Math.min(len - 0.2, 1.05) / 0.135), 2, 8), 8);
  } else if (t2 === 'bench') {
    // A buttoned banquette along the wall, tables and chairs in front.
    diningBox(-len / 2, len / 2, 0, 0.44, 0.02, 0.52, seat, 'fabric');
    diningBox(-len / 2, len / 2, 0.44, 0.98, 0.02, 0.14, seat, 'fabric');
    diningBox(-len / 2, len / 2, 0.98, 1.02, 0.02, 0.16, pal.body, 'wood');
    diningBox(-len / 2, len / 2, 0, 0.08, 0.5, 0.53, pal.body, 'wood');
    for (const c of units) {
      diningBox(c - 0.3, c + 0.3, 0.67, 0.7, 0.56, 1.14, pal.table, 'wood');
      diningCross(c, 0.85, 0.012, 0.5, 0.65, 'legs', pal.table, PI / 4);
      at(c, 1.38, PI / 2, () => diningChair(0, 0, pal.table, seat));
      diningRound(c + 0.12, 0.72, 0.7, 0.77, 0.035, 0.042, 6, 0xf4f0e8, 'plain', 0x3a1e12);
      diningPendant(c, 0.85, h, pal.shade);
    }
    if (h > 2.45) diningPanel(units.length > 1 ? (units[0] + units[1]) / 2 : 0, 1.35, 0.012, 0.42, 0.42, 'picture');
  } else {
    // A raised tatami platform with low tables and cushions, shōji behind.
    const y = 0.38;
    diningBox(-len / 2, len / 2, 0, y - 0.004, 0.02, cw - 0.06, pal.body, 'wood');
    diningRun(-len / 2, len / 2, 1.8, (a, b) => {
      const [u0, v0, u1, v1] = diningUV('tatami'),
        fu = Math.min(1, cw / 1.8),
        fv = Math.min(1, (b - a) / 1.8);
      quad(pos(a, y, cw - 0.06), pos(a, y, 0.02), pos(b, y, 0.02), pos(b, y, cw - 0.06), 0xffffff, 'diningAtlas', (u1 - u0) * fu, (v1 - v0) * fv, u0, v0);
    });
    diningBox(-len / 2, len / 2, y - 0.1, y + 0.02, cw - 0.08, cw, 0x5a3a22, 'wood');
    diningRun(-len / 2, len / 2, 0.92, (a, b) => diningPanel((a + b) / 2, y + 0.02, 0.014, b - a, Math.min(1.6, h - y - 0.75), 'shoji'));
    if (h > 2.6) diningPanel(0, Math.min(y + 1.66, h - 0.62), 0.016, Math.min(len - 0.3, 1.05), 0.4, 'menuIzakaya', 0xffffff, 'diningAtlas', 0, clamp(Math.round(Math.min(len - 0.3, 1.05) / 0.135), 2, 8), 8);
    for (const c of units) {
      const tz = cw / 2;
      diningBox(c - 0.55, c + 0.55, y + 0.3, y + 0.34, tz - 0.32, tz + 0.32, pal.table, 'wood');
      diningBox(c - 0.45, c + 0.45, y, y + 0.3, tz - 0.24, tz + 0.24, 0x3a2818, 'wood');
      for (const s of [-1, 1])
        for (const dx of [-0.3, 0.3]) diningBox(c + dx - 0.22, c + dx + 0.22, y, y + 0.06, tz + s * 0.58 - 0.21, tz + s * 0.58 + 0.21, pal.cushion, 'cushion');
      diningRound(c - 0.2, tz, y + 0.34, y + 0.38, 0.06, 0.07, 6, 0xe8e0d0);
      diningRound(c + 0.15, tz + 0.1, y + 0.34, y + 0.5, 0.035, 0.03, 5, 0x3a2418);
    }
    diningBox(-0.3, 0.3, 0, 0.12, cw + 0.04, cw + 0.34, 0x8a8682);
    diningLantern(0, h - 0.3, cw * 0.6, 0.15, 0.42, pal.lantern, h);
  }
}
// A glass shade on a cord over a table.
function diningPendant(x, z, h, tint) {
  const y = 1.78;
  diningBox(x - 0.005, x + 0.005, y + 0.2, h, z - 0.005, z + 0.005, 0x1e1a18);
  diningRound(x, z, y, y + 0.2, 0.17, 0.05, 8, tint, 'shade', 0x3a2a1e, 'diningLit');
  diningDisc(x, y + 0.04, z, 0.07, 6, 0xffffff, 'diningLit');
}
// A meal-ticket machine facing +z.
function diningMachine(...args) {
  return cityPart('Machine', () => drawDiningMachine(...args));
}
function drawDiningMachine() {
  diningBox(-0.27, 0.27, 0, 1.66, -0.22, 0.2, 0xe4e2dc);
  diningBox(-0.28, 0.28, 1.66, 1.74, -0.22, 0.23, 0x3a3c40);
  diningFace(pos(-0.24, 0.62, 0.205), pos(0.24, 0.62, 0.205), pos(0.24, 1.6, 0.205), pos(-0.24, 1.6, 0.205), 'ticket', 0xffffff, 'diningLit');
  diningBox(-0.2, 0.2, 0.5, 0.56, 0.2, 0.28, 0x3a3c40);
}
// A bentwood coat stand.
function diningCoat() {
  diningRound(0, 0, 0.012, 1.78, 0.025, 0.02, 5, 0x4a3020, 'wood');
  diningCross(0, 0, 0.012, 0.36, 0.1, 'legs', 0x4a3020, PI / 4);
  for (let k = 0; k < 4; k++) at(0, 0, (k * PI) / 2 + 0.4, () => diningBox(0, 0.16, 1.62, 1.65, -0.012, 0.012, 0x4a3020, 'wood'));
  diningBox(-0.06, 0.1, 1.1, 1.62, 0.05, 0.12, 0x6a5a48, 'fabric');
}
// Things on a wall left without seating, in the wall's frame.
function diningDecor(room, it, r) {
  const { len, kind } = it;
  if (len < 0.6) return;
  if (kind === 'cafe') diningPanel(-len * 0.15, 1.3, 0.012, 0.5, 0.5, 'picture');
  else {
    const w = Math.min(len - 0.2, 1.05),
      k = clamp(Math.round(w / 0.135), 2, 8);
    diningPanel(0, 1.65, 0.012, w, 0.4, kind === 'ramen' ? 'menuRamen' : 'menuIzakaya', 0xffffff, 'diningAtlas', 8 - k, 8, 8);
  }
}
function diningMaterials() {
  const atlas = diningAtlas();
  material('diningAtlas', atlas, { alphaTest: 0.5 });
  material('diningLit', atlas, { alphaTest: 0.5, emissive: 0xffe4bc, emissiveMap: atlas, emissiveIntensity: 0.8 });
  // Under a ceiling the sun hardly reaches them: no shadow pass.
  materials.diningAtlas.userData.noShadow = materials.diningLit.userData.noShadow = true;
}
// Lanterns, shades and showcases are lit whenever the shop is open.
function diningLights(n) {
  materials.diningLit.emissiveIntensity = [0.7, 0.9, 1.25][n];
}
