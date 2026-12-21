// Market streets: Ameyoko's open stalls along the elevated line and the
// kitchenware wholesalers of Kappabashi. Each market bay has one seeded plan
// (marketPlan). marketBay draws it in the detail layer and marketBlocks
// registers its solid parts in the city layer, so both always agree.
//
// Printed and painted surfaces share one canvas atlas, 'marketAtlas', laid out
// in 64 px units: [column, row, width, height].
const marketCells = {
  oranges: [0, 0, 2, 2], apples: [2, 0, 2, 2], greens: [4, 0, 2, 2], bananas: [6, 0, 2, 2],
  potatoes: [8, 0, 2, 2], melons: [10, 0, 2, 2], berries: [12, 0, 2, 2], peaches: [14, 0, 2, 2],
  fish: [0, 2, 2, 2], salmon: [2, 2, 2, 2], tuna: [4, 2, 2, 2], crab: [6, 2, 2, 2],
  shrimp: [8, 2, 2, 2], clams: [10, 2, 2, 2], octopus: [12, 2, 2, 2], roe: [14, 2, 2, 2],
  nuts: [0, 4, 2, 2], beans: [2, 4, 2, 2], chili: [4, 4, 2, 2], squid: [6, 4, 2, 2],
  seaweed: [8, 4, 2, 2], shiitake: [10, 4, 2, 2], tea: [12, 4, 2, 2], curry: [14, 4, 2, 2],
  candy: [0, 6, 2, 2], choco: [2, 6, 2, 2], crackers: [4, 6, 2, 2], gummy: [6, 6, 2, 2],
  packs: [8, 6, 2, 2], bottles: [10, 6, 2, 2], boxes: [12, 6, 2, 2], snacks: [14, 6, 2, 2],
  cardboard: [0, 12, 2, 2], styro: [2, 12, 2, 2], crate: [4, 12, 2, 2], clothes: [6, 12, 4, 2],
  shoes: [10, 12, 2, 2], bags: [12, 12, 2, 2], whites: [14, 12, 2, 2],
  bowls: [0, 14, 2, 2], plate: [2, 14, 2, 2], lacquer: [4, 14, 2, 2], chopsticks: [6, 14, 2, 2],
  samples: [8, 14, 4, 2], knives: [12, 14, 2, 2], chochin: [14, 14, 2, 2],
};
// Handwritten price cards (row 8) and shop-category boards (rows 9-11).
const marketPrices = ['¥100', '¥200', '¥300', '¥380', '¥500', '¥580', '¥980', '¥1000',
  '3コ500', '¥250', '1盛300', '¥1500', '¥2000', '¥680', '¥150', '5本1000'];
const marketSigns = ['鮮魚', '青果', '乾物', '菓子', '大特価', '衣料', '珍味', '激安',
  '業務用', '食器', '包丁', '提灯', '厨房用品', '食品サンプル', '漆器'];
function marketRect(name) {
  if (name.startsWith('price')) return [+name.slice(5), 8, 1, 1];
  if (name.startsWith('sign')) {
    const i = +name.slice(4);
    return [(i % 5) * 3, 9 + Math.floor(i / 5), 3, 1];
  }
  return marketCells[name];
}
const marketSteelTint = 0xa9afb4;

function marketAtlasPaint(c) {
  const rnd = random(5501),
    U = 64;
  const cell = (name, draw) => {
    const [x, y, w, h] = marketRect(name);
    c.save();
    c.beginPath();
    c.rect(x * U, y * U, w * U, h * U);
    c.clip();
    c.translate(x * U, y * U);
    draw(w * U, h * U);
    c.restore();
  };
  const ball = (x, y, r, col, shine = 0.5, sy = 1) => {
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4 * sy, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(255,255,240,${shine})`);
    g.addColorStop(0.25, col);
    g.addColorStop(1, '#00000050');
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, r, r * sy, 0, 0, PI * 2);
    c.fill();
    c.fillStyle = g;
    c.fill();
  };
  // Heaps: many shaded items packed over a dark base, front items last.
  const heap = (name, base, n, rmin, rmax, cols, extra) =>
    cell(name, (w, h) => {
      c.fillStyle = base;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        const x = rnd() * w,
          y = (i / n) * (h + rmax) - rmax / 2 + rnd() * 6,
          r = rmin + rnd() * (rmax - rmin),
          col = cols[Math.floor(rnd() * cols.length)];
        ball(x, y, r, col);
        if (extra) extra(x, y, r);
      }
    });
  const grains = (name, base, cols, n, s0, s1) =>
    cell(name, (w, h) => {
      c.fillStyle = base;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        c.fillStyle = cols[Math.floor(rnd() * cols.length)];
        const s = s0 + rnd() * (s1 - s0);
        c.beginPath();
        c.ellipse(rnd() * w, rnd() * h, s, s * (0.55 + rnd() * 0.4), rnd() * PI, 0, PI * 2);
        c.fill();
      }
    });
  const ice = (w, h) => {
    c.fillStyle = '#c9dbe3';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = rnd() < 0.6 ? '#f4fbff' : '#9fb8c6';
      c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 2 + rnd() * 3);
    }
  };
  heap('oranges', '#5a3a14', 46, 11, 15, ['#f39a1e', '#f7a92a', '#ec8a16']);
  heap('apples', '#4a1c12', 40, 12, 16, ['#c4232a', '#b31d22', '#d63a2c', '#c9452a'], (x, y) => {
    c.fillStyle = '#5b3a1c';
    c.fillRect(x - 1, y - 2, 2, 4);
  });
  heap('greens', '#2f4a1c', 14, 22, 30, ['#9cc25a', '#b4d46e', '#86b04a'], (x, y, r) => {
    c.strokeStyle = '#e8f4c466';
    c.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.arc(x, y, r * (0.3 + k * 0.17), 0.2 * k, 2.2 + 0.3 * k);
      c.stroke();
    }
  });
  cell('bananas', (w, h) => {
    c.fillStyle = '#4b3a12';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const x = rnd() * w,
        y = (i / 16) * h + 4;
      c.save();
      c.translate(x, y);
      c.rotate(rnd() * 0.6 - 0.3);
      for (let k = 0; k < 5; k++) {
        c.strokeStyle = k % 2 ? '#f0d040' : '#e8c22c';
        c.lineWidth = 7;
        c.beginPath();
        c.arc(0, 26, 30, PI * 1.2 + k * 0.08, PI * 1.8 + k * 0.08);
        c.stroke();
      }
      c.fillStyle = '#4a3c1a';
      c.fillRect(-3, -8, 6, 6);
      c.restore();
    }
  });
  heap('potatoes', '#3b2a1a', 44, 10, 15, ['#b48a55', '#a37a48', '#c29a62', '#d8b0a0']);
  heap('melons', '#33461f', 9, 26, 32, ['#a7c26a', '#b6c97a'], (x, y, r) => {
    c.strokeStyle = '#f2f4d888';
    c.lineWidth = 1;
    for (let k = -3; k <= 3; k++) {
      c.beginPath();
      c.moveTo(x - r, y + k * 7);
      c.lineTo(x + r, y + k * 7 + 9);
      c.moveTo(x + k * 7, y - r);
      c.lineTo(x + k * 7 - 9, y + r);
      c.stroke();
    }
  });
  cell('berries', (w, h) => {
    c.fillStyle = '#2a2a2a';
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 3; i++) {
        c.fillStyle = '#f4f2ec';
        c.fillRect(i * 43 + 2, j * 32 + 2, 39, 28);
        for (let k = 0; k < 9; k++) ball(i * 43 + 7 + rnd() * 29, j * 32 + 7 + rnd() * 18, 5, '#d11f2c', 0.7);
      }
  });
  heap('peaches', '#4a2a22', 30, 14, 18, ['#f4a68a', '#f2b590', '#e98a7a']);
  cell('fish', (w, h) => {
    ice(w, h);
    for (let i = 0; i < 9; i++) {
      const y = 8 + i * 14,
        x = 64 + (i % 2) * 8;
      const g = c.createLinearGradient(0, y - 6, 0, y + 6);
      g.addColorStop(0, '#2c3d4c');
      g.addColorStop(0.45, '#9fb0bb');
      g.addColorStop(1, '#eef3f4');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(x, y, 56, 6.5, 0, 0, PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(x + 52, y);
      c.lineTo(x + 64, y - 7);
      c.lineTo(x + 64, y + 7);
      c.fill();
      c.fillStyle = '#111';
      c.fillRect(x - 46, y - 2, 3, 3);
    }
  });
  cell('salmon', (w, h) => {
    ice(w, h);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#f07a46';
      c.fillRect(8 + (i % 2) * 58, 8 + Math.floor(i / 2) * 60, 52, 52);
      c.strokeStyle = '#ffd8be';
      c.lineWidth = 2;
      for (let k = 0; k < 6; k++) {
        c.beginPath();
        c.moveTo(8 + (i % 2) * 58, 14 + Math.floor(i / 2) * 60 + k * 8);
        c.lineTo(60 + (i % 2) * 58, 20 + Math.floor(i / 2) * 60 + k * 8);
        c.stroke();
      }
    }
  });
  cell('tuna', (w, h) => {
    ice(w, h);
    for (let i = 0; i < 6; i++) {
      const g = c.createLinearGradient(0, 0, 50, 30);
      g.addColorStop(0, '#9e1424');
      g.addColorStop(1, '#d23a44');
      c.fillStyle = g;
      c.fillRect(6 + (i % 2) * 60, 6 + Math.floor(i / 2) * 41, 54, 34);
      c.fillStyle = '#ffffff30';
      c.fillRect(6 + (i % 2) * 60, 6 + Math.floor(i / 2) * 41, 54, 6);
    }
  });
  cell('crab', (w, h) => {
    ice(w, h);
    c.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = rnd() < 0.5 ? '#d8442a' : '#e8603a';
      c.lineWidth = 6 + rnd() * 3;
      const x = rnd() * w,
        y = rnd() * h,
        a = rnd() * PI;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30);
      c.stroke();
    }
  });
  heap('shrimp', '#c9dbe3', 40, 8, 11, ['#f08050', '#ef6f45', '#f49a6a'], (x, y, r) => {
    c.strokeStyle = '#fff0e0aa';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(x, y, r * 0.6, 0, PI * 1.3);
    c.stroke();
  });
  heap('clams', '#bfd2db', 36, 9, 13, ['#c8b494', '#a99070', '#d8c8a8', '#8e7a62'], (x, y, r) => {
    c.strokeStyle = '#00000040';
    c.lineWidth = 1;
    for (let k = -2; k <= 2; k++) {
      c.beginPath();
      c.moveTo(x, y + r);
      c.lineTo(x + k * r * 0.4, y - r * 0.8);
      c.stroke();
    }
  });
  heap('octopus', '#c9dbe3', 10, 18, 26, ['#8e2a3a', '#a33445', '#7d2433'], (x, y, r) => {
    c.strokeStyle = '#7d2433';
    c.lineWidth = 5;
    for (let k = 0; k < 5; k++) {
      c.beginPath();
      c.arc(x + Math.cos(k) * r, y + Math.sin(k) * r, r * 0.5, k, k + 3);
      c.stroke();
    }
  });
  cell('roe', (w, h) => {
    c.fillStyle = '#e8eef0';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#3a3a3a';
      c.fillRect(4 + (i % 2) * 62, 4 + Math.floor(i / 2) * 62, 58, 58);
      for (let k = 0; k < 5; k++) ball(16 + (i % 2) * 62 + k * 8, 33 + Math.floor(i / 2) * 62, 9, '#e8707a', 0.6, 2.3);
    }
  });
  heap('nuts', '#4a3018', 70, 6, 9, ['#b07a3c', '#c89458', '#8e5a2a', '#d8b07a']);
  grains('beans', '#3c2416', ['#6e2a22', '#e8dcc0', '#2a1c18', '#8a5a2a', '#c8a060'], 900, 3, 5);
  grains('chili', '#7a140c', ['#b82214', '#d8361c', '#8a1a10', '#e85a2a'], 2600, 1, 3);
  cell('squid', (w, h) => {
    c.fillStyle = '#c8a878';
    c.fillRect(0, 0, w, h);
    c.lineCap = 'round';
    for (let i = 0; i < 160; i++) {
      c.strokeStyle = rnd() < 0.5 ? '#f2dcae' : '#d8b886';
      c.lineWidth = 2 + rnd() * 2;
      const x = rnd() * w,
        y = rnd() * h,
        a = rnd() * PI;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 10, y + 6, x + Math.cos(a) * 26, y + Math.sin(a) * 26);
      c.stroke();
    }
  });
  cell('seaweed', (w, h) => {
    c.fillStyle = '#12160f';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? '#1f2a1a' : '#2a3622';
      c.fillRect(4 + (i % 3) * 40, 4 + Math.floor(i / 3) * 31, 38, 28);
      c.fillStyle = '#e8e2d088';
      c.fillRect(4 + (i % 3) * 40, 14 + Math.floor(i / 3) * 31, 38, 6);
    }
  });
  heap('shiitake', '#3a2a1e', 34, 10, 14, ['#6e4a2e', '#7e5634', '#5e3c24'], (x, y, r) => {
    c.strokeStyle = '#e8d8b866';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x - r * 0.6, y - r * 0.2);
    c.lineTo(x + r * 0.5, y + r * 0.3);
    c.stroke();
  });
  grains('tea', '#1e2c14', ['#3e5a22', '#2e4618', '#567a2e', '#24381a'], 2200, 1.5, 3.5);
  grains('curry', '#a8641a', ['#e8a020', '#d88a1a', '#f2b838', '#c4701c'], 2600, 1, 3);
  cell('candy', (w, h) => {
    c.fillStyle = '#e8e2d8';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * w,
        y = rnd() * h,
        col = ['#e8343c', '#f2c82a', '#3a8ad8', '#3ab85a', '#f27ab8', '#f28a2a', '#9a5ad8'][i % 7];
      c.save();
      c.translate(x, y);
      c.rotate(rnd() * PI);
      c.fillStyle = col;
      c.fillRect(-7, -5, 14, 10);
      c.beginPath();
      c.moveTo(-7, 0);
      c.lineTo(-13, -5);
      c.lineTo(-13, 5);
      c.moveTo(7, 0);
      c.lineTo(13, -5);
      c.lineTo(13, 5);
      c.fill();
      c.fillStyle = '#ffffff70';
      c.fillRect(-6, -4, 12, 3);
      c.restore();
    }
  });
  cell('choco', (w, h) => {
    c.fillStyle = '#2a1810';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 24; i++) {
      const x = (i % 4) * 32,
        y = Math.floor(i / 4) * 21 + (i % 2) * 3;
      c.fillStyle = ['#c8a030', '#b82a2a', '#5a2a18', '#f2e8d0', '#2a4a8a'][Math.floor(rnd() * 5)];
      c.fillRect(x + 2, y + 2, 28, 17);
      c.fillStyle = '#ffffff55';
      c.fillRect(x + 4, y + 4, 24, 3);
      c.fillStyle = '#3a1a10';
      c.fillRect(x + 10, y + 8, 12, 6);
    }
  });
  heap('crackers', '#5a3a1e', 28, 13, 17, ['#d8a860', '#c89048', '#e8c080'], (x, y, r) => {
    c.fillStyle = '#ffffff2a';
    c.fillRect(x - r, y - r * 0.4, r * 2, 3);
  });
  grains('gummy', '#3a2a3a', ['#ff4a6a', '#ffd02a', '#4ad86a', '#ff8a2a', '#c86aff', '#ffffff'], 520, 4, 7);
  const shelfFace = (name, draw) =>
    cell(name, (w, h) => {
      c.fillStyle = '#2a2420';
      c.fillRect(0, 0, w, h);
      for (let row = 0; row < 3; row++) {
        let x = 2;
        while (x < w) {
          const bw = draw(x, row * 42 + 2, rnd());
          x += bw + 2;
        }
        c.fillStyle = '#1a1410';
        c.fillRect(0, row * 42 + 40, w, 3);
      }
    });
  const bright = ['#e8343c', '#f2c82a', '#3a8ad8', '#3ab85a', '#f27ab8', '#f28a2a', '#f4f0e6', '#8a4ad8'];
  shelfFace('packs', (x, y, t) => {
    const bw = 12 + t * 10;
    c.fillStyle = bright[Math.floor(t * 8)];
    c.fillRect(x, y + 6, bw, 32);
    c.fillStyle = '#ffffffaa';
    c.fillRect(x + 2, y + 14, bw - 4, 6);
    c.fillStyle = '#00000044';
    c.fillRect(x, y + 30, bw, 8);
    return bw;
  });
  shelfFace('bottles', (x, y, t) => {
    c.fillStyle = ['#6a3a1a', '#2a5a2a', '#c8b890', '#8a1a1a', '#e8d8a0'][Math.floor(t * 5)];
    c.fillRect(x + 2, y + 14, 10, 24);
    c.fillRect(x + 5, y + 6, 4, 9);
    c.fillStyle = '#f4f0e0';
    c.fillRect(x + 2, y + 22, 10, 8);
    return 13;
  });
  shelfFace('boxes', (x, y, t) => {
    const bw = 20 + t * 16;
    c.fillStyle = bright[Math.floor(t * 7 + 1) % 8];
    c.fillRect(x, y + 4, bw, 34);
    c.fillStyle = '#ffffffbb';
    c.fillRect(x + 3, y + 10, bw - 6, 10);
    c.fillStyle = '#00000060';
    c.fillRect(x + 3, y + 24, bw * 0.6, 4);
    return bw;
  });
  heap('snacks', '#3a3028', 22, 14, 20, ['#e8343c', '#f2c82a', '#3a8ad8', '#3ab85a', '#f28a2a'], (x, y, r) => {
    c.fillStyle = '#ffffffcc';
    c.fillRect(x - r * 0.5, y - 3, r, 6);
  });
  for (let i = 0; i < 16; i++)
    cell('price' + i, (w, h) => {
      const paper = ['#fffdf2', '#ffe94a', '#ff9ec8', '#ffffff', '#ffb43a', '#c8ff6a'][i % 6];
      c.fillStyle = paper;
      c.fillRect(2, 2, w - 4, h - 4);
      c.strokeStyle = i % 3 ? '#d4201a' : '#1a1a1a';
      c.lineWidth = 2;
      c.strokeRect(5, 5, w - 10, h - 10);
      c.translate(w / 2, h / 2);
      c.rotate(rnd() * 0.16 - 0.08);
      c.fillStyle = i % 2 ? '#d4201a' : '#141414';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const label = marketPrices[i];
      c.font = '900 30px ' + font;
      const fit = Math.min(1, (w - 12) / c.measureText(label).width);
      c.scale(fit, 1 + (1 - fit) * 0.6);
      c.fillText(label, 0, 2);
    });
  for (let i = 0; i < 15; i++)
    cell('sign' + i, (w, h) => {
      const [bg, fg] = [
        ['#d8261c', '#ffe23a'],
        ['#ffd82a', '#c81e16'],
        ['#fffbea', '#c81e16'],
        ['#1e3c6a', '#ffffff'],
        ['#e8361c', '#ffffff'],
        ['#2a5a3a', '#fff4d0'],
      ][i < 8 ? i % 5 : 3 + (i % 3)];
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = fg;
      c.lineWidth = 3;
      c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = fg;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const label = marketSigns[i];
      c.font = '900 46px ' + font;
      c.translate(w / 2, h / 2 + 2);
      c.scale(Math.min(1, (w - 24) / c.measureText(label).width), 1);
      c.fillText(label, 0, 0);
    });
  cell('cardboard', (w, h) => {
    c.fillStyle = '#c49a64';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      c.fillStyle = rnd() < 0.5 ? '#00000010' : '#ffffff12';
      c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1);
    }
    c.fillStyle = '#d8b480';
    c.fillRect(0, h / 2 - 7, w, 14);
    c.fillStyle = ['#2a4a8a', '#b8281e'][0];
    c.font = '900 20px ' + font;
    c.textAlign = 'center';
    c.fillText('産地直送', w / 2, 34);
    c.fillStyle = '#b8281e';
    c.fillRect(w / 2 - 30, 84, 60, 22);
    c.fillStyle = '#ffe8c0';
    c.font = '900 16px ' + font;
    c.fillText('特選', w / 2, 101);
  });
  cell('styro', (w, h) => {
    c.fillStyle = '#eef0ec';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) {
      c.fillStyle = rnd() < 0.5 ? '#d8dcd6' : '#ffffff';
      c.beginPath();
      c.arc(rnd() * w, rnd() * h, 1.5 + rnd() * 2, 0, PI * 2);
      c.fill();
    }
    c.fillStyle = '#2a5ab0';
    c.font = '900 18px ' + font;
    c.textAlign = 'center';
    c.fillText('鮮魚', w / 2, h / 2 + 6);
  });
  cell('crate', (w, h) => {
    c.fillStyle = '#e8e8e8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#5a5a5a';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) c.fillRect(8 + i * 24, 12 + j * 28, 16, 16);
  });
  cell('clothes', (w, h) => {
    c.fillStyle = '#26221e';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#9a9a9a';
    c.fillRect(0, 6, w, 3);
    let x = 0;
    while (x < w) {
      const sw = 26 + rnd() * 16,
        col = ['#2a3a5a', '#b8b0a0', '#8a2a2a', '#3a5a3a', '#e8e4dc', '#5a4a6a', '#c88a3a', '#1a1a1a'][Math.floor(rnd() * 8)];
      c.strokeStyle = '#9a9a9a';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x + sw / 2, 8);
      c.lineTo(x + sw / 2, 14);
      c.stroke();
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x + sw * 0.2, 16);
      c.lineTo(x + sw * 0.8, 16);
      c.lineTo(x + sw, 30);
      c.lineTo(x + sw * 0.85, 34);
      c.lineTo(x + sw * 0.82, h - 6 - rnd() * 30);
      c.lineTo(x + sw * 0.18, h - 6 - rnd() * 30);
      c.lineTo(x + sw * 0.15, 34);
      c.lineTo(x, 30);
      c.fill();
      c.fillStyle = '#00000033';
      c.fillRect(x + sw * 0.47, 18, 2, h - 40);
      x += sw * 0.72;
    }
  });
  cell('shoes', (w, h) => {
    c.fillStyle = '#3a3632';
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 3; i++) {
        const col = ['#f4f4f0', '#1a1a1a', '#c82a2a', '#2a4a8a', '#8a6a4a'][Math.floor(rnd() * 5)];
        for (const s of [0, 1]) {
          c.fillStyle = col;
          c.beginPath();
          c.ellipse(i * 43 + 13 + s * 17, j * 32 + 16, 7, 13, 0, 0, PI * 2);
          c.fill();
          c.fillStyle = '#ffffffaa';
          c.fillRect(i * 43 + 9 + s * 17, j * 32 + 25, 8, 3);
        }
      }
  });
  cell('bags', (w, h) => {
    c.fillStyle = '#3a3a3e';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      const x = (i % 3) * 43 + 4,
        y = Math.floor(i / 3) * 64 + 14,
        col = ['#6a3a1e', '#1a1a1a', '#b8a080', '#8a1a2a', '#2a3a5a', '#c8783a'][i];
      c.strokeStyle = col;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x + 17, y + 6, 10, PI, 0);
      c.stroke();
      c.fillStyle = col;
      c.fillRect(x, y + 6, 35, 38);
      c.fillStyle = '#d8c89a';
      c.fillRect(x + 15, y + 12, 5, 4);
    }
  });
  cell('whites', (w, h) => {
    c.fillStyle = '#4a4640';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = i * 32;
      c.fillStyle = i % 3 === 2 ? '#1a1a1e' : '#f6f6f2';
      c.beginPath();
      c.moveTo(x + 6, 10);
      c.lineTo(x + 26, 10);
      c.lineTo(x + 31, 22);
      c.lineTo(x + 28, h - 8);
      c.lineTo(x + 4, h - 8);
      c.lineTo(x + 1, 22);
      c.fill();
      c.fillStyle = '#9a9a9a';
      for (let k = 0; k < 4; k++) c.fillRect(x + 19, 30 + k * 20, 3, 3);
    }
  });
  cell('bowls', (w, h) => {
    c.fillStyle = '#5a4a3a';
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        const x = 22 + i * 42,
          y = 22 + j * 42;
        c.fillStyle = '#f2efe6';
        c.beginPath();
        c.arc(x, y, 19, 0, PI * 2);
        c.fill();
        c.strokeStyle = '#2a4a8a';
        c.lineWidth = 3;
        c.stroke();
        c.fillStyle = '#d8d4c8';
        c.beginPath();
        c.arc(x + 2, y + 2, 9, 0, PI * 2);
        c.fill();
      }
  });
  cell('plate', (w, h) => {
    c.fillStyle = '#f4f1e8';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#2a4a8a';
    for (const [r, lw] of [[60, 5], [50, 2], [30, 2]]) {
      c.lineWidth = lw;
      c.beginPath();
      c.arc(64, 64, r, 0, PI * 2);
      c.stroke();
    }
    c.fillStyle = '#2a4a8a';
    for (let k = 0; k < 12; k++) {
      const a = (k * PI) / 6;
      c.beginPath();
      c.arc(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40, 4, 0, PI * 2);
      c.fill();
    }
  });
  cell('lacquer', (w, h) => {
    c.fillStyle = '#1a1010';
    c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#8a1a14');
    g.addColorStop(0.5, '#c0281c');
    g.addColorStop(1, '#7a140e');
    c.fillStyle = g;
    c.fillRect(10, 10, w - 20, h - 20);
    c.strokeStyle = '#d8a040';
    c.lineWidth = 2;
    c.strokeRect(14, 14, w - 28, h - 28);
    c.fillStyle = '#ffffff22';
    c.fillRect(10, 10, w - 20, 10);
  });
  cell('chopsticks', (w, h) => {
    c.fillStyle = '#3a2a1a';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = ['#c8241c', '#1a1a1a', '#d8b07a', '#8a5a2a', '#2a4a3a'][Math.floor(i / 12)];
      c.beginPath();
      c.arc(6 + (i % 12) * 10.2, 12 + Math.floor(i / 12) * 24 + (i % 2) * 4, 3.5, 0, PI * 2);
      c.fill();
    }
  });
  cell('samples', (w, h) => {
    c.fillStyle = '#2e2a28';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#e8e4da';
    c.fillRect(0, h - 22, w, 22);
    for (let i = 0; i < 5; i++) {
      const x = 26 + i * 51,
        y = h - 52;
      if (i % 5 === 0) {
        c.fillStyle = '#c8241c';
        c.beginPath();
        c.ellipse(x, y + 12, 22, 14, 0, 0, PI);
        c.fill();
        c.fillStyle = '#e8c070';
        c.beginPath();
        c.ellipse(x, y + 10, 21, 7, 0, 0, PI * 2);
        c.fill();
        c.fillStyle = '#f4e8c0';
        c.fillRect(x - 6, y - 10, 3, 20);
        c.fillRect(x + 2, y - 12, 3, 22);
      } else if (i % 5 === 1) {
        c.fillStyle = '#1a1a1a';
        c.fillRect(x - 22, y + 10, 44, 8);
        for (let k = 0; k < 4; k++) {
          c.fillStyle = '#f8f6ee';
          c.fillRect(x - 20 + k * 11, y, 9, 10);
          c.fillStyle = ['#e8402a', '#f2a03a', '#e8e0c8', '#c81a2a'][k];
          c.fillRect(x - 20 + k * 11, y - 4, 9, 5);
        }
      } else if (i % 5 === 2) {
        c.fillStyle = '#f2f2ea';
        c.beginPath();
        c.ellipse(x, y + 14, 24, 7, 0, 0, PI * 2);
        c.fill();
        c.fillStyle = '#f2c83a';
        c.beginPath();
        c.ellipse(x, y + 6, 18, 10, 0, PI, 0);
        c.fill();
        c.strokeStyle = '#c8241c';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x - 10, y);
        c.lineTo(x + 10, y - 2);
        c.stroke();
      } else if (i % 5 === 3) {
        c.fillStyle = '#e8eef0aa';
        c.fillRect(x - 9, y - 22, 18, 38);
        c.fillStyle = '#f4f0e8';
        c.fillRect(x - 8, y - 26, 16, 10);
        c.fillStyle = '#c8241c';
        c.beginPath();
        c.arc(x, y - 28, 4, 0, PI * 2);
        c.fill();
        c.fillStyle = '#6a3a1e';
        c.fillRect(x - 8, y - 4, 16, 8);
      } else {
        c.fillStyle = '#2a2a2a';
        c.fillRect(x - 22, y + 10, 44, 6);
        for (let k = 0; k < 3; k++) {
          c.fillStyle = '#e8b050';
          c.beginPath();
          c.ellipse(x - 12 + k * 12, y + 4, 5, 10, 0.5, 0, PI * 2);
          c.fill();
        }
      }
    }
    c.fillStyle = '#fff6dc';
    c.font = '700 13px ' + font;
    c.textAlign = 'center';
    for (let i = 0; i < 5; i++) c.fillText(['¥980', '¥1200', '¥850', '¥600', '¥1100'][i], 26 + i * 51, h - 6);
  });
  cell('knives', (w, h) => {
    c.fillStyle = '#1e2436';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) {
      const y = 10 + i * 17,
        len = 60 + rnd() * 30;
      const g = c.createLinearGradient(0, y, 0, y + 9);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(1, '#8a929a');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(8, y + 9);
      c.lineTo(8 + len, y + 9);
      c.lineTo(8 + len, y);
      c.quadraticCurveTo(20, y, 8, y + 9);
      c.fill();
      c.fillStyle = '#6a4a2a';
      c.fillRect(10 + len, y + 1, 30, 7);
      c.fillStyle = '#fff6dc';
      c.font = '700 8px ' + font;
      c.fillText('¥' + (4 + i * 2) + '800', 92, y + 16);
    }
  });
  cell('chochin', (w, h) => {
    c.fillStyle = '#f6efdc';
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 9) {
      c.fillStyle = '#8a6a4a44';
      c.fillRect(0, y, w, 2);
    }
    c.fillStyle = '#141010';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 40px ' + font;
    for (const x of [w * 0.25, w * 0.75]) c.fillText(['祭', '酒'][x > w / 2 ? 1 : 0], x, h / 2);
    c.fillStyle = '#141010';
    c.fillRect(0, 0, w, 8);
    c.fillRect(0, h - 8, w, 8);
  });
}
function marketMaterials() {
  const atlas = paint(1024, 1024, marketAtlasPaint);
  surface('marketAtlas', atlas, 0.8, { emissiveMap: atlas, emissive: 0xffe4c0, emissiveIntensity: 0 });
  surface('marketSteel', null, 0.36, { metalness: 0.86 });
}
function marketLights(n) {
  if (materials.marketAtlas) materials.marketAtlas.emissiveIntensity = [0.03, 0.12, 0.26][n];
}

// Atlas geometry. UVs are inset half a texel from each cell edge.
function marketUV(name) {
  const [x, y, w, h] = marketRect(name),
    g = 1.5 / 1024;
  return [x / 16 + g, 1 - (y + h) / 16 + g, w / 16 - 2 * g, h / 16 - 2 * g];
}
function marketFace(a, b, c, d, name, tint = white) {
  const [ox, oy, u, v] = marketUV(name);
  quad(a, b, c, d, tint, 'marketAtlas', u, v, ox, oy);
}
// An upright card facing +z, bottom edge at y.
function marketCard(x, y, z, w, h, name, tint) {
  marketFace(pos(x - w / 2, y, z), pos(x + w / 2, y, z), pos(x + w / 2, y + h, z), pos(x - w / 2, y + h, z), name, tint);
}
// A row of cards across a shelf, each about unit wide, so printed goods keep
// their proportions on long shelves.
function marketStrip(x, y, z, w, h, name, unit = 0.5) {
  const n = Math.max(1, Math.round(w / unit));
  for (let i = 0; i < n; i++) marketCard(x - w / 2 + ((i + 0.5) * w) / n, y, z, w / n, h, name);
}
// A mounded top over a w × d footprint: corners at y, the middle h higher.
// lean raises the back edge, so heaps on a sloped stand face the street.
function marketHeap(x, y, z, w, d, h, name, lean = 0, tint = white) {
  const [ox, oy, u, v] = marketUV(name);
  const p = (i, j) => pos(x + ((i - 1) * w) / 2, y + lean * (j / 2) + [0, 0.55, 1][(i === 1) + (j === 1)] * h, z + ((1 - j) * d) / 2);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++)
      quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), tint, 'marketAtlas', u / 2, v / 2, ox + (i * u) / 2, oy + (j * v) / 2);
}
// A flat disc of atlas cell name at height y, for plates and bowls.
function marketDisc(x, y, z, r, name, n = 8) {
  const [ox, oy, u, v] = marketUV(name),
    g = buf('marketAtlas'),
    col = color(white),
    k = g.p.length / 3;
  g.p.push(...pos(x, y, z));
  g.u.push(ox + u / 2, oy + v / 2);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * PI;
    g.p.push(...pos(x + Math.cos(a) * r, y, z + Math.sin(a) * r));
    g.u.push(ox + (u / 2) * (1 + Math.cos(a)), oy + (v / 2) * (1 - Math.sin(a)));
  }
  for (let i = 0; i <= n + 1; i++) g.c.push(col.r, col.g, col.b);
  for (let i = 1; i <= n; i++) g.i.push(k, k + i + 1, k + i);
}
// A smooth-shaded cylinder or frustum (radius r at the foot, top at the
// head) with a flat cap: the sides share vertices so metal shows soft
// highlights instead of flat facets.
function marketDrum(x, y, z, r, h, tint, n = 10, top = r, key = 'marketSteel') {
  const g = buf(key),
    col = color(tint),
    k = g.p.length / 3;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * PI,
      s = Math.sin(a),
      c = Math.cos(a);
    g.p.push(...pos(x + s * r, y, z + c * r), ...pos(x + s * top, y + h, z + c * top));
    g.u.push(i / n, 0, i / n, 1);
    g.c.push(col.r, col.g, col.b, col.r, col.g, col.b);
  }
  for (let i = 0; i < n; i++) g.i.push(k + 2 * i, k + 2 * i + 2, k + 2 * i + 3, k + 2 * i, k + 2 * i + 3, k + 2 * i + 1);
  const m = g.p.length / 3;
  g.p.push(...pos(x, y + h, z));
  g.u.push(0.5, 0.5);
  g.c.push(col.r, col.g, col.b);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * PI;
    g.p.push(...pos(x + Math.sin(a) * top, y + h, z + Math.cos(a) * top));
    g.u.push(0.5, 0.5);
    g.c.push(col.r, col.g, col.b);
  }
  for (let i = 0; i < n; i++) g.i.push(m, m + 1 + i, m + 1 + ((i + 1) % n));
}
// The top of a pot: a lid with a knob, or the dark inside of an open one.
function marketRim(x, y, z, r, lid) {
  if (lid) {
    marketDrum(x, y, z, r * 1.02, 0.03, 0xc4c9cd, 10, r * 0.3);
    pole(x, y + 0.025, z, 0.02, 0.025, 0x2a2826, 5);
  } else marketDrum(x, y, z, r * 0.94, 0.004, 0x2c2e30, 8, r * 0.94, 'plain');
}
// A crate or bin with goods heaped in it.
function marketCrate(...args) {
  return cityPart('Crate', () => drawMarketCrate(...args));
}
function drawMarketCrate(x, y, z, w, d, h, goods, tint, lean = 0) {
  box(x, y, z, w, h, d, tint);
  marketHeap(x, y + h - 0.03, z, w - 0.03, d - 0.03, Math.min(w, d) * 0.22, goods, lean);
}
function marketPriceCard(x, y, z, k, size = 0.13) {
  pole(x, y - 0.12, z - 0.01, 0.005, 0.13, 0xd8c8a0, 3);
  marketCard(x, y, z, size, size * 0.8, 'price' + (k % 16));
}
function marketBulb(x, y, z, drop = 0.3) {
  box(x, y - drop, z, 0.008, drop, 0.008, 0x1d1b1b);
  pole(x, y - drop - 0.085, z, 0.032, 0.085, cream, 5, 0.022, 'glow');
}
function marketBoxes(x, z, w, d, n, rnd) {
  for (let i = 0; i < n; i++) {
    const s = 0.04 * (rnd() - 0.5);
    box(x + s, i * 0.3, z, w, 0.3, d, i % 2 ? 0xb8905c : 0xc49a64);
    marketCard(x + s, i * 0.3 + 0.02, z + d / 2 + 0.003, w * 0.96, 0.26, 'cardboard');
  }
}

const marketAmeGoods = {
  produce: ['oranges', 'apples', 'greens', 'bananas', 'potatoes', 'melons', 'berries', 'peaches'],
  fish: ['fish', 'salmon', 'tuna', 'crab', 'shrimp', 'clams', 'octopus', 'roe'],
  dried: ['nuts', 'beans', 'chili', 'squid', 'seaweed', 'shiitake', 'tea', 'curry'],
  sweets: ['candy', 'choco', 'crackers', 'gummy', 'snacks', 'choco', 'candy', 'nuts'],
};
const marketKinds = {
  ameyoko: ['produce', 'fish', 'dried', 'sweets', 'clothes', 'produce', 'fish', 'dried'],
  kitchen: ['pots', 'tableware', 'samples', 'knives', 'lanterns', 'pots', 'tableware', 'tableware'],
};
const marketSignOf = {
  produce: 1, fish: 0, dried: 2, sweets: 3, clothes: 5,
  pots: 12, tableware: 9, samples: 13, knives: 10, lanterns: 11,
};

// True when the point lies on a mapped road surface, from the sector road lists.
function marketOnRoad(u, v) {
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const [a, b, c, d, k] of sectors.get(hash(u + i * size, v + j * size, size))?.roads || []) {
        const t = clamp(((u - a) * (c - a) + (v - b) * (d - b)) / ((a - c) ** 2 + (b - d) ** 2 || 1), 0, 1);
        if (Math.hypot(a + t * (c - a) - u, b + t * (d - b) - v) < widths[k] * 0.5) return true;
      }
  return false;
}
// A footprint in the bay frame is free when no lamp, pole or kerb prop
// planned by the street layers stands on it.
function marketFree(x, z, w, d) {
  if (typeof kerbTaken !== 'function' || !kerb.ready) return true;
  for (const [a, b] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]])
    if (kerbTaken(...world(x + a * w, z + b * d), 0.12)) return false;
  return true;
}
// One plan per bay, used by marketBay to draw and by marketBlocks to block.
function marketPlan(bw, first, bay, market, vend) {
  const rnd = random(bay * 7919 + 101);
  rnd();
  const ame = market === 'ameyoko',
    list = marketKinds[market],
    kind = list[Math.floor(rnd() * list.length)];
  const door = shopDoor(bw),
    x0 = door[1] + 0.06,
    x1 = vend ? bw / 2 - 1.26 : bw / 2 - 0.1;
  let reach = 1.9;
  for (let z = 0.3; z < 1.9; z += 0.1)
    if (marketOnRoad(...world((x0 + x1) / 2, z))) {
      reach = z;
      break;
    }
  const depth = clamp(reach + (ame ? 0.3 : 0.15), 0.5, ame ? 1.45 : 1.25),
    top = Math.max(1.2, Math.min(ame ? 2.05 : 2.15, first - 0.6));
  const plan = { kind, ame, x0, x1, depth, top, back: null, fronts: [], stack: null, rnd };
  if (x1 - x0 < 0.8) return plan;
  const back = 0.44;
  if (marketFree((x0 + x1) / 2, 0.24, x1 - x0, back)) plan.back = [(x0 + x1) / 2, 0.24, x1 - x0, back];
  // A stack of cartons at the door side of the front, then one to three stands.
  let a = x0;
  if (rnd() < 0.55 && x1 - x0 > 2) {
    const sw = 0.42 + rnd() * 0.12;
    if (marketFree(a + sw / 2, back + 0.32, sw, 0.5)) plan.stack = [a + sw / 2, back + 0.32, sw, 0.5, 1 + Math.floor(rnd() * 3)];
    a += sw + 0.08;
  }
  const z0 = back + 0.06;
  if (depth - z0 >= 0.4) {
    const n = Math.max(1, Math.min(3, Math.round((x1 - a) / 1.5)));
    const sw = (x1 - a) / n;
    for (let i = 0; i < n; i++) {
      const w = sw - 0.08,
        x = a + sw * (i + 0.5),
        d = depth - z0,
        z = z0 + d / 2;
      if (w > 0.5 && marketFree(x, z, w, d)) plan.fronts.push([x, z, w, d]);
    }
  }
  return plan;
}
function marketBlocks(bw, first, picture, bay, market, vend) {
  const plan = marketPlan(bw, first, bay, market, vend);
  if (plan.back) obstacle(...plan.back);
  if (plan.stack && plan.stack[4] > 1) obstacle(...plan.stack.slice(0, 4));
  for (const f of plan.fronts) obstacle(...f);
}
function marketBay(bw, first, picture, bay, market, vend) {
  if (typeof shopFrontBay === 'function') shopFrontBay(bw, first, picture, bay, true, vend);
  const plan = marketPlan(bw, first, bay, market, vend),
    { kind, ame, x0, x1, depth, top, rnd } = plan;
  if (x1 - x0 < 0.8) return;
  const draw = random(bay * 131 + 7);
  if (plan.back) marketBack(kind, ...plan.back, top, draw, bay);
  if (plan.stack) marketBoxes(plan.stack[0], plan.stack[1], plan.stack[2], plan.stack[3], plan.stack[4], draw);
  for (const [x, z, w, d] of plan.fronts) marketFront(kind, x, z, w, d, draw, bay, Math.min(first - 0.3, 3.2));
  // Overhead: a tarp with bare bulbs at Ameyoko, a strip light and a hanging
  // rail at Kappabashi. A board names the trade above the back shelves.
  const cx = (x0 + x1) / 2,
    span = x1 - x0 + 0.3,
    // Tarps and lights hang from under the open front's shutter case.
    roof = typeof frontOpenHead === 'function' ? frontOpenHead(first) : Math.min(first - 0.3, 3.05);
  if (ame && roof > 2.1) {
    const tarp = [0x2f5d8c, 0x3f7a4a, 0xd9792b, 0xe9e6dc, 0xb83a2e, 0xe0b52c][Math.floor(draw() * 6)],
      out = depth + 0.25,
      low = roof - 0.22;
    quad(pos(cx - span / 2, low, out), pos(cx + span / 2, low, out), pos(cx + span / 2, roof, 0.24), pos(cx - span / 2, roof, 0.24), tarp);
    // The valance along the tarp's edge ripples in the wind (wind.js).
    if (typeof windValance === 'function') {
      windValance(cx, low - 0.2, out, span, 0.2, tarp, windPhase(cx, out));
      windSpot(...pos(cx, low - 0.1, out), span / 2, 40);
    } else wall(cx, low - 0.2, out, span, 0.2, tarp);
    for (const s of [-1, 1]) box(cx + (s * span) / 2, low - 0.02, out / 2, 0.025, 0.025, out, 0x2a2826);
    const bulbs = Math.max(2, Math.round(span / 0.9));
    for (let i = 0; i < bulbs; i++) marketBulb(cx - span / 2 + ((i + 0.5) * span) / bulbs, low - 0.04, out - 0.1, 0.08 + draw() * 0.12);
    // Price cards hang on strings from the tarp's edge.
    for (let i = 0; i < bulbs * 2; i++) {
      if (draw() < 0.35) continue;
      const x = cx - span / 2 + ((i + 0.5) * span) / (bulbs * 2),
        y = low - 0.42 - draw() * 0.25;
      box(x, y + 0.16, out - 0.04, 0.004, low - y - 0.16, 0.004, 0x403a34);
      marketCard(x, y, out - 0.04, 0.2, 0.16, 'price' + Math.floor(draw() * 16));
    }
    if (draw() < 0.4) marketCard(cx, low - 0.16, out + 0.01, Math.min(span * 0.4, 1.1), 0.3, 'sign' + [4, 7][Math.floor(draw() * 2)]);
    luminaire(cx, out - 0.2, 0.72, low - 0.3);
  } else {
    box(cx, roof - 0.035, 0.12, Math.min(span, 1.8), 0.035, 0.07, cream, 'glow');
    luminaire(cx, 0.8, 0.6, roof - 0.2);
  }
  if (top + 0.62 < first - 0.3)
    marketCard(cx + (draw() - 0.5) * 0.4, top + 0.14, 0.03, Math.min(span * 0.55, 1.6), 0.4, 'sign' + marketSignOf[kind]);
}

// The shelving against the shop front: x and z centre, width w, depth d.
function marketBack(kind, x, z, w, d, top, rnd, seed) {
  const L = x - w / 2,
    R = x + w / 2,
    steel = kind === 'pots' || kind === 'tableware' || kind === 'knives' || kind === 'samples';
  const frame = steel ? 0xb9bec2 : [0x5a3a26, 0x3e3a38, 0x7a5a3a][seed % 3];
  for (const u of [L + 0.02, R - 0.02]) box(u, 0, z, 0.035, top, d, frame, steel ? 'marketSteel' : 'plain');
  const levels = kind === 'clothes' ? 0 : 3,
    gap = top / (levels + 0.4);
  for (let j = 0; j < levels; j++) {
    const y = 0.3 + j * gap;
    box(x, y - 0.03, z, w, 0.03, d, frame, steel ? 'marketSteel' : 'plain');
    if (kind === 'produce' || kind === 'dried')
      // Stepped trays lean out towards the street.
      for (let i = 0, n = Math.max(1, Math.round(w / 0.5)); i < n; i++)
        marketCrate(L + ((i + 0.5) * w) / n, y, z + 0.02, w / n - 0.04, d - 0.08, 0.1, marketAmeGoods[kind][Math.floor(rnd() * 8)], [0x3c5c9c, 0xd8b04a, 0x2c7a4a, 0xa83a2a, 0x8a6a4a][(i + j + seed) % 5], 0.1);
    else if (kind === 'fish') {
      if (j === 0) box(x, 0, z, w - 0.08, y - 0.03, d - 0.04, 0xeef0ee);
      marketStrip(x, y, z + d / 2 - 0.02, w - 0.08, gap - 0.08, j % 2 ? 'bottles' : 'packs');
    } else if (kind === 'sweets') marketStrip(x, y, z + d / 2 - 0.02, w - 0.08, gap - 0.06, j % 2 ? 'boxes' : 'packs');
    else if (kind === 'pots')
      for (let u = L + 0.2; u < R - 0.15; u += 0.36) {
        const r = 0.11 + rnd() * 0.06;
        const hh = Math.min(gap - 0.12, r * (1.1 + rnd()));
        marketDrum(u, y, z, r, hh, marketSteelTint);
        marketRim(u, y + hh, z, r, rnd() < 0.5);
        box(u, y + hh * 0.7, z + r + 0.01, 0.06, 0.02, 0.04, 0x2a2a2a);
      }
    else if (kind === 'tableware')
      for (let u = L + 0.16; u < R - 0.12; u += 0.28) {
        const r = 0.08 + rnd() * 0.05,
          n = 2 + Math.floor(rnd() * 4),
          h = n * 0.035,
          tint = [0xf2efe6, 0x2f3d5c, 0x8a4a2a, 0xdcd4c0, 0x6f8f7a, 0x1e1c1c, 0xf2efe6][Math.floor(rnd() * 7)];
        marketDrum(u, y, z, r * 0.6, h, tint, 9, r, 'plain');
        marketDisc(u, y + h + 0.002, z, r * 0.92, rnd() < 0.5 ? 'plate' : 'bowls');
      }
    else if (kind === 'samples') marketStrip(x, y, z + d / 2 - 0.02, w - 0.08, gap - 0.08, 'samples', 0.9);
    else if (kind === 'knives') marketStrip(x, y, z + d / 2 - 0.02, w - 0.08, gap - 0.08, ['boxes', 'knives', 'whites'][j], 0.45);
    else if (kind === 'lanterns') {
      if (j === 0) marketStrip(x, y, z + d / 2 - 0.02, w - 0.08, gap - 0.08, 'boxes');
      else for (let u = L + 0.25; u < R - 0.2; u += 0.42) marketLantern(u, y + 0.02, z, 0.12, Math.min(0.3, gap - 0.14), (j + Math.floor(u * 7)) % 3 === 0);
    }
  }
  if (kind === 'clothes') {
    box(x, top - 0.08, z + 0.05, w, 0.025, 0.025, 0x9a9a9a, 'marketSteel');
    box(x, top * 0.5 - 0.02, z + 0.12, w, 0.025, 0.025, 0x9a9a9a, 'marketSteel');
    for (const [y, h, dz] of [[top * 0.5 + 0.02, top * 0.5 - 0.12, 0.08], [0.1, top * 0.5 - 0.14, 0.16]])
      for (let k = 0; k < 2; k++) marketStrip(x + k * 0.07, y, z + dz + k * 0.05, w - 0.12, h, k ? 'clothes' : 'bags', k ? 1.5 : 0.5);
  }
}
// A stand on the pavement in front of the shelving.
function marketFront(kind, x, z, w, d, rnd, seed, ceil = 3) {
  const h = 0.62 + rnd() * 0.2;
  const legs = (top, tint, key) => {
    for (const s of [-1, 1]) for (const t of [-1, 1]) box(x + s * (w / 2 - 0.04), 0, z + t * (d / 2 - 0.04), 0.035, top, 0.035, tint, key);
  };
  if (kind === 'produce' || kind === 'dried' || kind === 'sweets') {
    // A stepped stand: the front row lower, crates lean towards the street.
    const tint = [0x7a5a3a, 0x4a4a52, 0x9a7a50][seed % 3];
    box(x, 0, z, w, h - 0.2, d, tint);
    const rows = d > 0.6 ? 2 : 1,
      goods = marketAmeGoods[kind];
    for (let r = 0; r < rows; r++) {
      const dz = d / rows,
        zc = z + d / 2 - dz * (r + 0.5),
        y = h - 0.2 + r * 0.16;
      if (r) box(x, h - 0.2, zc, w, r * 0.16, dz, tint);
      const n = Math.max(1, Math.round(w / (kind === 'sweets' ? 0.45 : 0.38)));
      for (let i = 0; i < n; i++) {
        const cx = x - w / 2 + ((i + 0.5) * w) / n,
          crate = kind === 'dried' ? [0xb89a6a, 0x8a6a42, 0xd8c8a0][i % 3] : kind === 'sweets' ? [0xe8e2d8, 0xc8241c, 0xf2c82a][(i + r) % 3] : [0x3c5c9c, 0xd8b04a, 0x2c7a4a, 0xa83a2a][(i + r + seed) % 4];
        marketCrate(cx, y, zc, w / n - 0.03, dz - 0.04, 0.12, goods[Math.floor(rnd() * 8)], crate, 0.06);
        if (rnd() < 0.7) marketPriceCard(cx + (rnd() - 0.5) * 0.1, y + 0.3, zc + 0.05, Math.floor(rnd() * 16));
      }
    }
    if (kind === 'sweets' && rnd() < 0.6) marketCard(x, h - 0.18, z + d / 2 + 0.002, Math.min(w * 0.8, 0.9), 0.15, 'sign' + [4, 7][Math.floor(rnd() * 2)]);
  } else if (kind === 'fish') {
    // A table tilted towards the street with polystyrene boxes on ice.
    box(x, 0, z, w, h - 0.05, d, 0x8a9098);
    const n = Math.max(1, Math.round(w / 0.5)),
      rows = d > 0.6 ? 2 : 1;
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < n; i++) {
        const cx = x - w / 2 + ((i + 0.5) * w) / n,
          zc = z + d / 2 - (d / rows) * (r + 0.5),
          y = h - 0.05 + r * 0.06;
        box(cx, y, zc, w / n - 0.04, 0.1, d / rows - 0.05, 0xf2f2ee);
        marketHeap(cx, y + 0.09, zc, w / n - 0.07, d / rows - 0.08, 0.05, marketAmeGoods.fish[Math.floor(rnd() * 8)], 0.04);
        if (rnd() < 0.6) marketPriceCard(cx, y + 0.3, zc + 0.08, Math.floor(rnd() * 16));
      }
    marketCard(x, 0.12, z + d / 2 + 0.003, w * 0.9, h - 0.3, 'styro');
  } else if (kind === 'clothes') {
    // A pipe rack of hung clothes and a sloped shoe stand.
    for (const s of [-1, 1]) box(x + s * (w / 2 - 0.03), 0, z, 0.03, 1.55, 0.03, 0x9a9a9a, 'marketSteel');
    box(x, 1.52, z, w, 0.03, 0.03, 0x9a9a9a, 'marketSteel');
    box(x, 0.04, z, w, 0.03, d * 0.8, 0x9a9a9a, 'marketSteel');
    for (let k = 0; k < 3; k++) marketStrip(x, 0.45, z - 0.08 + k * 0.08, w - 0.08, 1.05, k !== 1 && rnd() < 0.4 ? 'bags' : 'clothes', 1.5);
    if (d > 0.6) {
      const y0 = 0.25,
        zf = z + d / 2;
      marketFace(pos(x - w / 2 + 0.05, y0, zf), pos(x + w / 2 - 0.05, y0, zf), pos(x + w / 2 - 0.05, y0 + 0.3, zf - 0.3), pos(x - w / 2 + 0.05, y0 + 0.3, zf - 0.3), 'shoes');
      box(x, 0, zf - 0.15, w - 0.1, y0, 0.3, 0x5a5048);
    }
  } else if (kind === 'pots') {
    // A low steel stand with stockpots and pans, utensils on a rail above.
    box(x, 0.18, z, w, 0.03, d, 0xb9bec2, 'marketSteel');
    legs(0.18, 0xb9bec2, 'marketSteel');
    for (let u = x - w / 2 + 0.22; u < x + w / 2 - 0.15; u += 0.42)
      for (let t = -1; t <= 1; t += 2) {
        if (d < 0.6 && t < 0) continue;
        const r = 0.13 + rnd() * 0.08,
          zz = z + t * Math.min(0.2, d / 4),
          hh = r * (0.9 + rnd() * 0.9);
        marketDrum(u, 0.21, zz, r, hh, marketSteelTint, 12);
        marketRim(u, 0.21 + hh, zz, r, rnd() < 0.5);
        for (const s of [-1, 1]) box(u + s * r, 0.21 + hh * 0.75, zz, 0.06, 0.025, 0.035, 0x8a8e92, 'marketSteel');
      }
    const y = 2.05 + rnd() * 0.15;
    box(x, y, z + d / 2 - 0.08, w, 0.02, 0.02, 0x9a9ea2, 'marketSteel');
    for (const s of [-1, 1]) box(x + s * (w / 2 - 0.02), y, z + d / 2 - 0.08, 0.006, ceil - y, 0.006, 0x2a2826);
    for (let u = x - w / 2 + 0.1; u < x + w / 2 - 0.05; u += 0.16) {
      const t = Math.floor(rnd() * 3),
        zz = z + d / 2 - 0.08;
      box(u, y - 0.36, zz, 0.012, 0.36, 0.012, 0xc8ccd0, 'marketSteel');
      if (t === 0) marketDrum(u, y - 0.42, zz, 0.035, 0.06, 0xc8ccd0, 7, 0.05);
      else if (t === 1) marketDrum(u, y - 0.44, zz, 0.07, 0.05, 0xa8acb0, 8, 0.08);
      else marketDrum(u, y - 0.5, zz, 0.012, 0.16, 0xd8dcdf, 6, 0.035);
    }
  } else if (kind === 'tableware') {
    // A folding table of crated bowls, plate stacks and lacquer trays.
    box(x, h - 0.03, z, w, 0.03, d, 0xd8d0c0);
    legs(h - 0.03, 0x8a8a8a, 'marketSteel');
    const n = Math.max(1, Math.round(w / 0.42));
    for (let i = 0; i < n; i++) {
      const u = x - w / 2 + ((i + 0.5) * w) / n,
        t = (i + seed) % 4;
      if (t === 0) marketCrate(u, h, z, w / n - 0.04, d - 0.06, 0.12, 'bowls', 0x4a7a5a);
      else if (t === 1) {
        for (const s of [-1, 1]) {
          const hh = 0.04 + rnd() * 0.12;
          marketDrum(u, h, z + s * d * 0.22, 0.13, hh, 0xf2efe6, 10, 0.14, 'plain');
          marketDisc(u, h + hh + 0.002, z + s * d * 0.22, 0.13, 'plate', 9);
        }
      } else if (t === 2) {
        box(u, h, z, w / n - 0.05, 0.08, d - 0.1, 0x3a1410);
        marketFace(pos(u - w / n / 2 + 0.04, h + 0.081, z + d / 2 - 0.06), pos(u + w / n / 2 - 0.04, h + 0.081, z + d / 2 - 0.06), pos(u + w / n / 2 - 0.04, h + 0.081, z - d / 2 + 0.06), pos(u - w / n / 2 + 0.04, h + 0.081, z - d / 2 + 0.06), 'lacquer');
      } else marketCrate(u, h, z, w / n - 0.04, d - 0.06, 0.1, 'chopsticks', 0x8a6a42);
      if (rnd() < 0.5) marketPriceCard(u, h + 0.3, z + d / 2 - 0.05, Math.floor(rnd() * 16));
    }
    marketBoxes(x - w / 2 + 0.22, z, 0.36, Math.min(0.36, d - 0.05), 1, rnd);
  } else if (kind === 'samples') {
    // A lit display case of plastic food samples.
    const H = 1.35;
    box(x, 0, z, w, 0.55, d, 0x3a3230);
    for (const s of [-1, 1]) box(x + s * (w / 2 - 0.02), 0.55, z, 0.04, H - 0.55, d, 0xc8ccd0, 'marketSteel');
    box(x, H, z, w, 0.06, d, 0x3a3230);
    box(x, H - 0.03, z + d / 2 - 0.06, w - 0.1, 0.02, 0.03, cream, 'glow');
    for (let j = 0; j < 2; j++) {
      const y = 0.58 + j * 0.38;
      box(x, y - 0.02, z, w - 0.08, 0.02, d - 0.04, 0xe8e8e2);
      marketStrip(x, y, z - 0.05 + j * 0.02, w - 0.1, 0.34, 'samples', 0.75);
    }
    box(x, 0.55, z + d / 2 - 0.01, w, 0.025, 0.02, 0xc8ccd0, 'marketSteel');
  } else if (kind === 'knives') {
    // A glass-topped knife case, a crate of whetstones beside it.
    const H = 0.9;
    box(x, 0, z, w, H - 0.12, d, 0x2a2a30);
    const zf = z + d / 2 - 0.02,
      zb = z - d / 2 + 0.02;
    const n = Math.max(1, Math.round((w - 0.06) / 0.45)),
      step = (w - 0.06) / n;
    for (let i = 0; i < n; i++) {
      const a = x - w / 2 + 0.03 + i * step;
      marketFace(pos(a, H - 0.11, zf), pos(a + step, H - 0.11, zf), pos(a + step, H, zb), pos(a, H, zb), 'knives');
    }
    for (const s of [-1, 1]) box(x + s * (w / 2 - 0.015), H - 0.12, z, 0.03, 0.12, d, 0xc8ccd0, 'marketSteel');
    box(x, H - 0.12, zf + 0.01, w, 0.03, 0.02, 0xc8ccd0, 'marketSteel');
    box(x, H - 0.02, zb, w, 0.03, 0.03, 0xc8ccd0, 'marketSteel');
  } else if (kind === 'lanterns') {
    // Folded lanterns on a stand and a row of lit ones hanging in front.
    box(x, 0, z, w, h - 0.1, d, 0x6a4a2e);
    const n = Math.max(1, Math.round(w / 0.4));
    for (let i = 0; i < n; i++) {
      const u = x - w / 2 + ((i + 0.5) * w) / n;
      marketLantern(u, h - 0.1, z, 0.13, 0.3, (i + seed) % 3 === 0);
      marketLantern(u, 1.55 + (i % 2) * 0.12, z + d / 2 - 0.05, 0.16, 0.42, (i + seed) % 2 === 1);
      box(u, 1.97 + (i % 2) * 0.12, z + d / 2 - 0.05, 0.008, 0.3, 0.008, 0x2a2826);
    }
    box(x, 2.27, z + d / 2 - 0.05, w, 0.025, 0.025, 0x2a2826);
    for (const s of [-1, 1]) box(x + s * (w / 2 - 0.02), 2.27, z + d / 2 - 0.05, 0.006, ceil - 2.27, 0.006, 0x2a2826);
    marketCard(x, 0.1, z + d / 2 + 0.003, w * 0.9, h - 0.3, 'sign' + [8, 11, 14][seed % 3]);
  }
}
// A paper lantern: a red or white chōchin with black rims.
function marketLantern(...args) {
  return cityPart('Lamp', () => drawMarketLantern(...args));
}
function drawMarketLantern(x, y, z, r, h, red) {
  const n = 8,
    prof = [0.62, 0.92, 1, 0.92, 0.62],
    [ox, oy, u, v] = marketUV('chochin'),
    tint = red ? 0xf0563a : white;
  const p = (i, j) => pos(x + Math.sin((i / n) * 2 * PI) * r * prof[j], y + (j / 4) * h, z + Math.cos((i / n) * 2 * PI) * r * prof[j]);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < n; i++) quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), tint, 'marketAtlas', u / n, v / 4, ox + (i * u) / n, oy + (j * v) / 4);
  for (const t of [0, 1]) pole(x, y - 0.02 + t * h, z, r * 0.62, 0.04, 0x1d1b1b, 8);
}

// Under-track stalls by the Ameyoko gate, in the old stalls' footprint: the
// counters, side walls and back shelves keep their obstacles.
function ameyokoStall(...args) {
  return cityPart('Shop', () => drawAmeyokoStall(...args));
}
function drawAmeyokoStall(i) {
  const kinds = ['fish', 'produce', 'sweets', 'dried', 'clothes', 'produce', 'fish', 'sweets', 'dried', 'produce'],
    kind = kinds[i % 10],
    rnd = random(i * 313 + 29),
    timber = [0x5a3a2a, 0x3e3a38, 0x6a4a32][i % 3];
  luminaire(-1.6, 0.6, 0.72, 2.6);
  luminaire(1.2, -1.6, 0.6, 2.7);
  box(0, 0, -3.87, 5, 3.8, 0.18, timber);
  obstacle(0, -3.87, 5, 0.22);
  for (const s of [-1, 1]) {
    box(s * 2.46, 0, -2, 0.09, 3.4, 4, timber);
    obstacle(s * 2.46, -2, 0.13, 4);
    box(s * 2.42, 0, 0.02, 0.1, 3.15, 0.12, 0x9a9690);
    obstacle(s * 1.62, -0.49, 1.38, 0.89);
    // Goods hang on the side walls inside.
    at(s * 2.38, -2.1, (s * PI) / 2, () => {
      if (kind === 'clothes') {
        marketStrip(0, 1.05, 0.05, 3.2, 1.3, 'clothes', 1.6);
        marketStrip(0, 0.15, 0.05, 3.2, 0.85, 'bags', 0.6);
      } else {
        for (let j = 0; j < 3; j++) {
          box(0, 0.5 + j * 0.62, 0.15, 3.3, 0.03, 0.3, 0x6a5a48);
          marketStrip(0, 0.53 + j * 0.62, 0.12, 3.2, 0.5, ['packs', 'boxes', 'bottles'][(j + i) % 3]);
        }
      }
    });
  }
  // Counters on either side of the way in.
  for (const s of [-1, 1]) marketFront(kind === 'clothes' && s > 0 ? 'sweets' : kind, s * 1.62, -0.49, 1.36, 0.88, rnd, i + (s > 0 ? 1 : 0), 3.14);
  // Back shelves.
  obstacle(0, -3.45, 4.85, 0.59);
  marketBack(kind === 'clothes' ? 'clothes' : kind, 0, -3.45, 4.85, 0.56, 2.3, rnd, i);
  marketBoxes(-1.72, -2.6, 0.5, 0.42, 2 + (i % 3), rnd);
  obstacle(-1.72, -2.6, 0.5, 0.42);
  // Roof, a tarp out over the lane, bulbs and the trade board.
  box(0, 3.14, -1.58, 5, 0.24, 5.85, timber);
  box(0, 3.38, -1.58, 5.04, 0.1, 5.9, 0x485463);
  const tarp = [0xc8301e, 0x2f5d8c, 0xe0b52c, 0x3f7a4a, 0xd9792b][i % 5];
  quad(pos(-2.55, 2.55, 2.1), pos(2.55, 2.55, 2.1), pos(2.55, 3.1, 1.3), pos(-2.55, 3.1, 1.3), tarp);
  if (typeof windValance === 'function') {
    windValance(0, 2.35, 2.1, 5.1, 0.2, tarp, windPhase(0, 2.1));
    windSpot(...pos(0, 2.45, 2.1), 2.6, 40);
  } else wall(0, 2.35, 2.1, 5.1, 0.2, tarp);
  wall(0, 3.14, 1.356, 5, 0.24, 0x2a2420);
  marketCard(0, 3.15, 1.37, 3.2, 0.22, 'sign' + marketSignOf[kind]);
  marketCard(0, 2.62, -3.76, 2.4, 0.55, 'sign' + marketSignOf[kind]);
  for (let k = 0; k < 6; k++) marketBulb(-2.1 + k * 0.84, 3.12, 1.0 + (k % 2) * 0.35, 0.3 + rnd() * 0.25);
  for (let k = 0; k < 3; k++) box(-1.5 + k * 1.5, 3.08, -1.6, 0.9, 0.04, 0.06, cream, 'glow');
  for (let k = 0; k < 9; k++) {
    if (rnd() < 0.3) continue;
    const x = -2.2 + k * 0.55,
      y = 2.05 + rnd() * 0.2;
    box(x, y + 0.16, 2.06, 0.004, 2.55 - y - 0.16, 0.004, 0x403a34);
    marketCard(x, y, 2.07, 0.22, 0.17, 'price' + Math.floor(rnd() * 16));
  }
}
