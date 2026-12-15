// Four crusts, their paper cards and a shaded tray liner share one sheet.
function bakerySheet() {
  const rnd = random(7921);
  return paint(512, 256, (c) => {
    const crust = c.createImageData(512, 128);
    const recipes = [
      ['メロンパン', 255, 224, 156],
      ['抹茶', 181, 193, 96],
      ['あんパン', 218, 119, 47],
      ['ごまパン', 153, 82, 45],
    ];
    for (let i = 0; i < 4; i++) {
      const cx = 128 * i + 64;
      // Score the cookie crust in two directions. Break up the grooves
      // and darken the edge where the dough meets the baking sheet.
      const score = (t, bend) => Math.pow(Math.cos(t * 0.103 + 0.14 * Math.sin(bend / 7) + rnd() * 0.18), 8);
      for (let y = -64; y < 64; y++) {
        for (let x = -64; x < 64; x++) {
          const r = Math.hypot(x, y) / 60;
          const cut = i < 2 ? Math.max(score(x + y, y), score(x - y, x)) : 0;
          const toast = 0.35 * cut + Math.max(0, r - 0.66) * 0.9;
          const grain = (rnd() - 0.5) * 36 + 10 * Math.sin(x / 4) * Math.sin(y / 6);
          const p = 4 * (cx + x + 512 * (y + 64));
          for (let j = 0; j < 3; j++)
            crust.data[p + j] = recipes[i][j + 1] * (1 - toast * (0.48 + j * 0.53)) + grain;
          crust.data[p + 3] = 255;
        }
      }
      c.fillStyle = '#ffedbd';
      c.fillRect(cx - 64, 128, 128, 64);
      c.strokeStyle = '#943823';
      c.strokeRect(cx - 58, 134, 116, 52);
      c.font = 'bold 28px serif';
      c.textAlign = 'center';
      c.fillStyle = '#351d12';
      c.fillText(recipes[i][0], cx, 170, 106);
    }
    c.putImageData(crust, 0, 0);
    for (let i = 0; i < 140; i++) {
      const a = rnd() * 2 * PI, r = Math.sqrt(rnd()) * (i < 36 ? 14 : 54);
      c.fillStyle = i < 36 ? '#261718' : '#ffda93';
      c.beginPath();
      c.ellipse((i < 36 ? 320 : 448) + r * Math.cos(a), 64 + r * Math.sin(a), 2.2, 1, rnd() * PI, 0, 2 * PI);
      c.fill();
    }
    const liner = c.createRadialGradient(32, 224, 10, 32, 224, 30);
    liner.addColorStop(0, '#371f12');
    liner.addColorStop(0.68, '#865539');
    liner.addColorStop(1, '#edd2a2');
    c.fillStyle = liner;
    c.fillRect(0, 192, 64, 64);
  });
}

function sweetDisplay(k) {
  const rnd = random(k * 919), g = buf('bakery');
  function bun(x, y, z, kind) {
    const r = 0.068 + rnd() * 0.009, h = r * (0.9 + rnd() * 0.24);
    const phase = rnd() * PI, tone = 0.77 + rnd() * 0.32, start = g.p.length / 3;
    // Project the crust over the dome, with a wider UV span around
    // the shoulder to carry the pattern down the side of the bun.
    function ring(radius, height, uv, shade) {
      const base = g.p.length / 3;
      for (let j = 0; j < 10; j++) {
        const a = j * PI / 5, w = r * radius * (0.97 + rnd() * 0.06);
        g.p.push(...pos(x + w * Math.sin(a), y + height * h, z + w * Math.cos(a)));
        g.u.push((64 + 128 * kind + uv * Math.sin(a + phase)) / 512, (192 + uv * Math.cos(a + phase)) / 256);
        g.c.push(shade * tone, shade * tone, shade * tone);
        if (base !== start) {
          const p = base + j, q = base + (j + 1) % 10;
          g.i.push(p - 10, q - 10, q, p - 10, q, p);
        }
      }
    }
    ring(0.76, 0, 60, 0.34);
    ring(1, 0.33, 54, 0.71);
    ring(0.84, 0.72, 39, 1);
    ring(0.47, 0.94, 20, 1);
    const center = g.p.length / 3;
    g.p.push(...pos(x, y + h, z));
    g.u.push((kind + 0.5) / 4, 0.75);
    g.c.push(tone, tone, tone);
    for (let j = 0; j < 10; j++) g.i.push(center - 10 + j, center - 10 + (j + 1) % 10, center);
  }

  function tray(x, y, z, kind) {
    box(x, 0.94, z, 0.676, y - 0.94, 0.409, wood);
    for (const s of [-1, 1]) {
      box(x + s * 0.329, y, z, 0.018, 0.04, 0.405, 0x8a4931);
      box(x, y, z + s * 0.191, 0.64, 0.04, 0.022, 0x8a4931);
      for (let j = 0; j < 4; j++) {
        const u = x + (j - 1.5) * 0.16, v = z + s * 0.09;
        quad(pos(u - 0.08, y + 0.002, v + 0.09), pos(u + 0.08, y + 0.002, v + 0.09),
          pos(u + 0.08, y + 0.002, v - 0.09), pos(u - 0.08, y + 0.002, v - 0.09),
          white, 'bakery', 60 / 512, 60 / 256, 2 / 512, 2 / 256);
        bun(u, y + 0.002, v + (rnd() - 0.5) * 0.012, kind);
      }
    }
    quad(pos(x - 0.085, y - 0.038, z + 0.209), pos(x + 0.085, y - 0.038, z + 0.209),
      pos(x + 0.085, y + 0.043, z + 0.203), pos(x - 0.085, y + 0.043, z + 0.203),
      white, 'bakery', 124 / 512, 60 / 256, (128 * kind + 2) / 512, 66 / 256);
  }

  // Align each basket row of the original bakery print with its own shelf.
  function shelves(width, depth, offset) {
    const cuts = [3, 150, 264, 380, 502], w = width / 2;
    for (let i = 0; i < 4; i++) {
      const j = (i + offset) % 4, y = 0.48 + i * 0.61;
      quad(pos(-w, y, 0), pos(w, y, 0), pos(w, y + 0.61, 0), pos(-w, y + 0.61, 0),
        0xfadfc5, 'bakeryShelf', 1, (cuts[j + 1] - cuts[j]) / 512, 0, 1 - cuts[j + 1] / 512);
    }
    box(0, 0, depth / 2, width, 0.45, depth, wood);
    for (const s of [-1, 1]) box(s * (w - 0.021), 0.48, depth / 2, 0.042, 2.44, depth, wood);
    for (let i = 0; i <= 4; i++) box(0, 0.45 + i * 0.61, depth / 2, width, 0.06, depth, wood);
  }
  const offset = Math.floor(rnd() * 4);
  for (const side of [-1, 1]) {
    const x = side * 1.62, first = offset + 1 + side;
    for (const s of [-1, 1]) {
      box(x + s * 0.323, 0.09, -0.031, 0.63, 0.72, 0.028, wood);
      box(x + s * 0.07, 0.51, -0.007, 0.032, 0.095, 0.027, gold);
      const kind = first + (s > 0 ? 1 : 0);
      tray(x + s * 0.345, 1, -0.25, kind % 4);
      tray(x + s * 0.345, 1.17, -0.675, (kind + 2) % 4);
    }
    at(side * 1.2, -3.76, 0, () => shelves(2.4, 0.59, first));
    at(side * 2.38, -2.06, (side * PI) / 2, () => shelves(2.12, 0.14, first + 1));
  }
}
