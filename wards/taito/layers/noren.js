// Generic categories shared by the street signs and Nakamise split curtains.
const stallCategories = ['漆器', '扇子', '米菓', '菓子', '染物', 'お茶'];

function norenSheet() {
  // One row per dye, with plain cloth and the two centre panels side by side.
  const dyes = ['#9c3f31', '#354b72', '#d8b175', '#843c52', '#283957', '#e8d9b7'];
  const rnd = random(5371);
  return paint(3 * 192, dyes.length * 192, (c, w, h) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 104px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", serif';
    for (const [row, dye] of dyes.entries()) {
      const ink = row === 2 || row === 5 ? '#212f33' : '#f6e7c8';
      c.save();
      c.translate(0, row * 192);
      c.fillStyle = dye;
      c.fillRect(0, 0, w, 192);
      c.fillStyle = ink;
      for (const [i, ch] of [...stallCategories[row]].entries()) c.fillText(ch, 288 + 192 * i, 96);
      c.globalAlpha = 0.71;
      c.fillRect(0, 158, w, 4);
      c.fillRect(0, 165, w, 1);
      // Doubled fabric and stitching just inside the turned edges.
      c.fillStyle = '#170e0a40';
      c.fillRect(0, 0, w, 21);
      c.fillRect(0, 176, w, 16);
      c.strokeStyle = '#ffedca63';
      c.setLineDash([2, 2]);
      for (let i = 0; i < 3; i++) c.strokeRect(192 * i + 8, 21, 176, 157);
      c.restore();
    }
    // Uneven threads in the warp and weft. Mipmaps average them out down the lane.
    for (let i = 0; i < w + h; i++) {
      c.fillStyle = rnd() < 0.5 ? '#28170512' : '#ffefcd0c';
      if (i < w) c.fillRect(i, 0, 1, h);
      else c.fillRect(0, i - w, w, 1);
    }
  });
}

function hangNoren(k) {
  const g = buf('noren'), rnd = random(319 * k + 62), row = k % 6, gust = random(k * 71 + 5);
  box(0, 2.955, 0.16, 4.74, 0.07, 0.176, wood);
  if (typeof windSpot === 'function') windSpot(...pos(0, 2.6, 0.25), 2.5, 40);
  const drop = 0.59 + 0.22 * rnd();
  for (let j = 0; j < 6; j++) {
    const col = j === 2 || j === 3 ? j - 1 : 0, sway = gust();
    const phase = rnd() * 2 * PI, lean = (rnd() - 0.5) * 0.12;
    const length = drop + rnd() * 0.036 - (col ? 0.035 : 0);
    // Keep the header taut. The free edges part and curl around the folds.
    const steps = 10;
    for (let r = 0; r <= 2; r++) {
      const v = r / 2;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps, wave = Math.sin(3 * PI * u + phase + v * 0.6);
        const fold = 0.033 * wave + 0.012 * Math.cos(5 * PI * u + phase);
        const x = (j - 2.5) * 0.75 + (u - 0.5) * (0.744 - v * 0.037);
        const y = 2.969 - v * (length + 0.012 * wave + 0.017 * Math.sin(PI * u));
        const z = 0.25 + v * (lean + fold) + 0.02 * Math.sin(PI * v);
        const shade = (0.55 + 0.38 * v) * (1 + 0.18 * wave);
        const n = g.p.length / 3;
        g.p.push(...pos(x, y, z));
        g.c.push(shade, shade, shade);
        g.u.push((col + 0.017 + 0.966 * u) / 3, 1 - (row + 0.017 + 0.966 * v) / 6);
        // Each panel swings from the rod on its own, its hem the most.
        if (typeof windSet === 'function') windSet(g, n, v ** 1.3, sway, windKind.curtain, length / 2);
        if (i && r) {
          const above = n - steps - 1;
          g.i.push(n - 1, n, above, n - 1, above, above - 1);
        }
      }
    }
  }
}
