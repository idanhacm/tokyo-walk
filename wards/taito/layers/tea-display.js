// Generic tea shops only. The tasting counter in west bay 9 has its own layout.
// Each column holds a paper wrap, loose leaves, a sample card and a pressed lid.
function teaSheet() {
  const rnd = random(826);
  return paint(1024, 512, (c) => {
    for (const [i, name] of ['煎茶', '玉露', '玄米茶', '焙茶'].entries()) {
      c.save();
      c.translate(i * 256, 0);
      c.fillStyle = ['#426543', '#224464', '#b97926', '#97352a'][i];
      c.fillRect(0, 0, 256, 256);
      c.strokeStyle = '#ffe09d88';
      for (let j = 0; j < 8; j++) {
        for (let x = 0; x < 256; x += 32) {
          c.beginPath();
          for (let r = 4; r <= 16; r += 4) {
            c.moveTo(x + 16 - r, 32 * j + 26);
            c.ellipse(x + 16, 32 * j + 26, r, r, 0, PI, 2 * PI);
          }
          c.stroke();
        }
      }
      // Narrow gilt seams, a slip lid and a vertical paper label.
      const band = c.createLinearGradient(0, 0, 256, 0);
      for (const [n, color] of ['#86572a', '#ffe4a0', '#93652e', '#ffe8b3', '#86572a'].entries())
        band.addColorStop(n / 4, color);
      c.fillStyle = band;
      c.fillRect(0, 0, 256, 36);
      c.fillRect(0, 244, 256, 12);
      c.fillRect(111, 54, 34, 172);
      c.fillStyle = '#341909';
      c.fillRect(0, 36, 256, 4);
      c.fillRect(0, 240, 256, 4);
      c.fillStyle = '#fff0cc';
      c.fillRect(113, 58, 30, 164);
      c.fillRect(0, 384, 256, 64);
      c.fillStyle = '#241d14';
      c.textAlign = 'center';
      c.font = 'bold 37px serif';
      [...name].forEach((ch, j) => c.fillText(ch, 128, 154 + 45 * (j - (name.length - 1) / 2), 25));
      c.fillText(name, 128, 430);

      c.fillStyle = '#1b1810';
      c.fillRect(0, 256, 256, 128);
      for (let j = 0; j < 2800; j++) {
        const rice = i === 2 && rnd() < 0.22;
        c.fillStyle = rice ? '#edc388' : ['#85a044', '#5e8139', '#7b853b', '#bd7032'][i];
        c.globalAlpha = 0.15 + rnd() * 0.8;
        c.beginPath();
        c.ellipse(7 + rnd() * 242, 263 + rnd() * 114, rice ? 3 : 2 + rnd() * 7,
          rice ? 2 : 0.9, rnd() * PI, 0, 2 * PI);
        c.fill();
      }
      c.globalAlpha = 1;
      const lid = c.createRadialGradient(32, 480, 0, 32, 480, 32);
      for (const [r, color] of [[0, '#ffdf98'], [0.76, '#c59353'], [0.84, '#72471e'], [0.9, '#ffe9b3'], [1, '#bc863e']])
        lid.addColorStop(r, color);
      c.fillStyle = lid;
      c.fillRect(0, 448, 64, 64);
      // Felt mats with a soft contact shadow under each tin.
      const felt = c.createRadialGradient(96, 480, 0, 96, 480, 32);
      felt.addColorStop(0.76, '#100c0b');
      felt.addColorStop(0.99, '#86462e');
      c.fillStyle = felt;
      c.fillRect(64, 448, 64, 64);
      c.restore();
    }
  });
}

function teaDisplay(k) {
  const rnd = random(k * 391), g = buf('teaTin');
  function tin(x, y, z, r, h, kind, sides) {
    const w = r * 1.12;
    quad(pos(x - w, y + 0.002, z + w), pos(x + w, y + 0.002, z + w),
      pos(x + w, y + 0.002, z - w), pos(x - w, y + 0.002, z - w),
      white, 'teaTin', 62 / 1024, 62 / 512, 65 / 1024, 1 / 512);
    const base = g.p.length / 3, turn = (rnd() - 0.5) * 0.46;
    // Share the wall normals around the wrap. Split the rim for the flat lid.
    for (let j = 0; j <= sides; j++) {
      const a = 2 * PI * (j / sides - 0.5) + turn, dx = Math.sin(a), dz = Math.cos(a);
      const foot = pos(x + r * dx, y, z + r * dz);
      const top = pos(x + r * dx, y + h, z + r * dz);
      const u = (256 * kind + 2 + 252 * j / sides) / 1024;
      g.p.push(...foot, ...top, ...top);
      g.u.push(u, 260 / 512, u, 508 / 512, (32 + 30 * dx) / 1024, (32 + 30 * dz) / 512);
      g.c.push(0.46, 0.46, 0.46, 1, 1, 1, 1, 1, 1);
      const p = base + j * 3;
      if (j) g.i.push(p - 3, p, p + 1, p - 3, p + 1, p - 2);
      if (j > 1 && j < sides) g.i.push(base + 2, p - 1, p + 2);
    }
  }

  const offset = Math.floor(rnd() * 4);
  for (const s of [-1, 1]) {
    const x = s * 1.62, start = offset + s + 1;
    box(x, 0.94, -0.48, 1.34, 0.06, 0.84, wood);
    box(x, 1, -0.69, 1.34, 0.15, 0.42, wood);
    for (let j = 0; j < 4; j++) {
      const u = x + (j - 1.5) * 0.32, kind = (start + j) % 4;
      // Recess each tea sample below the dividers. Tilt the card toward the lane.
      box(u, 1, -0.31, 0.32, 0.048, 0.27, 0x291a14);
      quad(pos(u - 0.15, 1.049, -0.19), pos(u + 0.15, 1.049, -0.19),
        pos(u + 0.15, 1.049, -0.43), pos(u - 0.15, 1.049, -0.43),
        white, 'teaTin', 248 / 1024, 120 / 512, (kind * 256 + 4) / 1024, 132 / 512);
      quad(pos(u - 0.106, 1, -0.083), pos(u + 0.106, 1, -0.083),
        pos(u + 0.106, 1.07, -0.14), pos(u - 0.106, 1.07, -0.14),
        white, 'teaTin', 196 / 1024, 56 / 512, (kind * 256 + 30) / 1024, 68 / 512);
      quad(pos(u + 0.106, 1, -0.172), pos(u - 0.106, 1, -0.172),
        pos(u - 0.106, 1.07, -0.14), pos(u + 0.106, 1.07, -0.14), cream);
      for (const side of [-1, 1])
        tin(u + side * 0.078, 1.15, -0.617, 0.069, 0.19 + 0.021 * kind, kind, 14);
      tin(u, 1.15, -0.796, 0.086, 0.32, kind, 14);
    }
    for (let j = -2; j <= 2; j++) box(x + j * 0.32, 1, -0.31, 0.016, 0.074, 0.27, wood);
    for (const side of [-1, 1]) {
      box(x + side * 0.32, 0.09, -0.034, 0.61, 0.71, 0.04, wood);
      box(x + side * 0.064, 0.48, -0.004, 0.03, 0.09, 0.025, gold);
    }

    // Keep the printed bags and bottles in their own bays, away from the
    // middle shelves. Leave room for parallax between the large storage tins.
    at(s * 1.2, -3.76, 0, () => {
      box(0, 0, 0.29, 2.4, 0.49, 0.58, wood);
      for (const side of [-1, 1]) box(side * 1.17, 0.49, 0.29, 0.06, 2.4, 0.58, wood);
      for (let row = 0; row < 5; row++) {
        const y = 0.49 + row * 0.6;
        box(0, y, 0.29, 2.28, 0.06, 0.58, wood);
        if (row === 0 || row === 3) {
          const cut = row ? 0.75 : 0.06;
          quad(pos(-1.14, y, 0), pos(1.14, y, 0), pos(1.14, y + 0.6, 0), pos(-1.14, y + 0.6, 0),
            white, 'teaStock', 1, 0.25, 0, cut);
        } else if (row < 3) {
          for (let j = 0; j < 8; j++)
            tin((j - 3.5) * 0.28, y + 0.06, 0.32, 0.124, 0.35 + rnd() * 0.08, (start + row + (j >> 1)) % 4, 10);
        }
      }
    });
    at(s * 2.38, -2.06, s * PI / 2, () => {
      box(0, 0, 0.075, 2.14, 0.49, 0.15, wood);
      wall(0, 0.49, 0, 2.14, 2.4, white, 'teaStock');
      for (const y of [0.49, 1.16, 1.73, 2.18, 2.89]) box(0, y, 0.075, 2.14, 0.05, 0.15, wood);
    });
  }
}
