// Pixel bounds inside the existing 512 px wares2 tile, with original
// shelf cards and shaded counter liners in the two strips below.
const senbeiKinds = [
  [130, 37, 216, 121, '胡麻'],
  [228, 29, 294, 121, '海苔'],
  [303, 35, 365, 121, '醤油'],
  [15, 24, 112, 121, '塩'],
  [292, 154, 361, 234, '梅'],
  [370, 160, 433, 234, '抹茶'],
];
function senbeiSheet() {
  return paint(512, 768, (c) => {
    c.drawImage(materials.wares2.map.image, 0, 0);
    c.fillStyle = '#fff1cf';
    c.fillRect(0, 512, 512, 128);
    const shade = c.createRadialGradient(64, 704, 20, 64, 704, 58);
    shade.addColorStop(0, '#301810');
    shade.addColorStop(0.52, '#946337');
    shade.addColorStop(1, '#d4a66f');
    c.fillStyle = shade;
    c.fillRect(0, 640, 128, 128);
    c.font = 'bold 40px serif';
    c.textAlign = 'center';
    c.strokeStyle = '#96301b';
    c.lineWidth = 2;
    senbeiKinds.forEach((kind, i) => {
      const x = 170 * (i % 3), y = 512 + 64 * Math.floor(i / 3);
      c.strokeRect(x + 8, y + 6, 154, 52);
      c.fillStyle = '#362016';
      c.fillText(kind[4], x + 85, y + 46);
    });
  });
}

function senbeiDisplay(k) {
  const rnd = random(13106 + k * 1531), g = buf('packet');
  // Fold the print around a filled pouch, gathering the shoulders into
  // a tied neck. Mirror the art at the side folds to avoid visible seams.
  function packet(y, kind) {
    const [left, top, right, bottom] = senbeiKinds[kind];
    const w = 0.086 + rnd() * 0.01, h = 0.255 + rnd() * 0.055;
    const lean = (rnd() - 0.5) * 0.028, start = g.p.length / 3;
    function ring(height, width, depth, v, shade) {
      const base = g.p.length / 3;
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4, x = Math.sin(a), z = Math.cos(a);
        const fold = i % 2 ? 1.17 : 1;
        g.p.push(...pos(x * w * width * fold + lean * height, y + h * height, z * depth * fold));
        g.u.push((left + (right - left) * (0.5 + 0.5 * x)) / 512, 1 - (bottom + (top - bottom) * v) / 768);
        g.c.push(shade, shade, shade);
        if (base !== start) {
          const p = base + i, q = base + (i + 1) % 8;
          g.i.push(p - 8, q - 8, q, p - 8, q, p);
        }
      }
    }
    ring(0, 0.79, 0.056, 0, 0.36);
    ring(0.14, 1, 0.074, 0.13, 0.92);
    ring(0.61, 0.96, 0.067, 0.63, 1);
    ring(0.78, 0.8, 0.05, 0.8, 0.96);
    ring(0.91, 0.12, 0.009, 1, 0.65);
    ring(1, 0.41, 0, 0.88, 1);
    box(lean * 0.91, y + h * 0.89, 0, 0.039, 0.012, 0.025, gold);
  }

  for (const s of [-1, 1]) {
    const x = s * 1.62, offset = Math.floor(rnd() * 6);
    for (const sign of [-1, 1]) {
      box(x + sign * 0.323, 0.09, -0.031, 0.63, 0.72, 0.028, wood);
      box(x + sign * 0.07, 0.51, -0.007, 0.032, 0.095, 0.027, gold);
    }
    for (let row = 0; row < 2; row++) {
      const z = -0.25 - row * 0.425, y = 0.99 + row * 0.23;
      box(x, 0.94, z, 1.36, y - 0.94, 0.4, wood);
      box(x, y, z + 0.187, 1.36, 0.043, 0.026, wood);
      for (let j = 0; j < 3; j++) {
        const cx = x + (j - 1) * 0.44, kind = (offset + j + 3 * row) % 6;
        for (const d of [-1, 1]) {
          const px = cx + d * 0.11, pz = z + 0.03;
          quad(pos(px - 0.11, y + 0.002, pz + 0.12), pos(px + 0.11, y + 0.002, pz + 0.12),
            pos(px + 0.11, y + 0.002, pz - 0.12), pos(px - 0.11, y + 0.002, pz - 0.12),
            white, 'packet', 120 / 512, 120 / 768, 4 / 512, 4 / 768);
          at(px, pz, (rnd() - 0.5) * 0.35, () => packet(y + 0.002, kind));
        }
        const u = 170 * (kind % 3), v = 64 * Math.floor(kind / 3);
        quad(pos(cx - 0.09, y, z + 0.203), pos(cx + 0.09, y, z + 0.203),
          pos(cx + 0.09, y + 0.073, z + 0.203), pos(cx - 0.09, y + 0.073, z + 0.203),
          white, 'packet', 166 / 512, 60 / 768, (u + 2) / 512, (194 - v) / 768);
      }
    }
  }

  // Match the shelf edges to the printed rows, with the shallow side
  // units stopping short of the counter and the deeper rear cabinets.
  function shelves(width, depth, reverse) {
    const w = width / 2;
    const cuts = [490, 361, 245, 131, 6];
    for (let i = 0; i < 4; i++) {
      const j = reverse ? 3 - i : i, y = 0.48 + i * 0.61;
      quad(pos(-w, y, 0), pos(w, y, 0), pos(w, y + 0.61, 0), pos(-w, y + 0.61, 0),
        0xeac5a2, 'packet', 1, (cuts[j] - cuts[j + 1]) / 768, 0, 1 - cuts[j] / 768);
    }
    for (const s of [-1, 1]) box(s * (w - 0.022), 0.48, depth / 2, 0.044, 2.44, depth, wood);
    for (let i = 0; i <= 4; i++) box(0, 0.45 + i * 0.61, depth / 2, width, 0.06, depth, wood);
  }
  for (const s of [-1, 1]) {
    at(s * 1.2, -3.76, 0, () => shelves(2.4, 0.59, s < 0));
    at(s * 2.38, -2.06, (s * PI) / 2, () => shelves(2.12, 0.14, s > 0));
  }
}
