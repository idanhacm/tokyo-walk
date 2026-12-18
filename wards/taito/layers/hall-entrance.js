// Sensō-ji south porch, in hall coordinates. The closed doors sit behind the
// column line at z=20.1. Only the four middle bays share the deep soffit.
function hallEntrance() {
  for (const side of [-1, 1]) {
    box(side * 14.75, 1, 17, 13.5, 12.6, 4, wood);
    for (const z of [15.7, 17.4, 19.1]) box(side * 7.85, 1, z, 0.42, 7, 0.38, red);
    for (let j = 0; j < 3; j++) box(side * 13, 1 + j * 0.44, 20.5, 18, 0.125, 0.15, scarlet);
    for (const x of [side * 4, side * 8]) {
      pole(x, 1, 20.1, 0.65, 0.31, 0x898782, 16);
      templePole(x, 1.31, 20.1, 0.56, 0.35, dark, 20);
      for (const y of [1.62, 7.01]) pole(x, y, 20.1, 0.575, 0.09, gold, 20);
      box(x, 7.1, 20.1, 1.34, 0.35, 1.29, wood);
      box(x, 7.45, 20.1, 2.14, 0.26, 1.22, scarlet);
      wall(x, 7.14, 20.76, 0.27, 0.27, white, 'medallion');
    }
  }

  // Paired leaves, with the transom set back behind the head of each frame.
  wall(0, 6.87, 15.23, 15.8, 1.26, 0x241810);
  box(0, 7.55, 15.49, 15.8, 0.58, 0.58, wood);
  for (const x of [-5.2, 0, 5.2]) {
    wall(x, 1.12, 15.24, 5.2, 5.62, 0xdcc3ab, 'door');
    box(x, 1, 15.45, 5.2, 0.17, 0.56, wood);
    box(x, 1.16, 15.29, 0.094, 5.57, 0.12, wood);
    box(x, 6.65, 15.46, 5.2, 0.32, 0.58, red);
    for (let i = -7; i <= 7; i++) box(x + i * 0.32, 6.97, 15.34, 0.11, 1.21, 0.19, wood);
  }
  for (const x of [-7.8, -2.6, 2.6, 7.8]) {
    box(x, 1, 15.49, 0.42, 6.6, 0.53, red);
    box(x, 1, 15.5, 0.49, 0.53, 0.6, dark);
    box(x, 1.53, 15.5, 0.5, 0.06, 0.62, gold);
  }

  box(0, 8.12, 17.75, 16, 4.61, 5, wood);
  for (let i = -6; i <= 6; i++) box(i * 1.2, 7.85, 17.58, 0.22, 0.33, 4.84, red);
  box(0, 7.68, 20.1, 16.6, 0.69, 0.94, red);
  box(0, 8.36, 20.1, 16.6, 0.14, 1.05, wood);
  box(0, 7.28, 20.43, 2.97, 5.55, 0.44, dark);
  for (const x of [-6, -2, 2, 6]) {
    box(x, 8.49, 20.31, 3.74, 1.71, 0.17, cream);
    for (let i = -5; i <= 5; i++) box(x + i * 0.32, 8.49, 20.45, 0.15, 1.71, 0.14, red);
    box(x, 10.2, 20, 4, 0.34, 1.13, red);
    box(x, 10.54, 20.31, 3.72, 2.13, 0.16, cream);
  }

  offertoryBox();
  at(0, 18.23, 0, () => {
    hallLanternPaper();
    lantern(3.51, 1.94, 3.42, 'Blessing');
    floor(0, 3.04, 0, 1.77, 1.77, 0xffc775, 'medallion', 1.77);
    pole(0, 6.99, 0, 0.18, 0.9, dark, 16);
    pole(0, 7.02, 0, 0.41, 0.16, gold, 16, 0.21);
    box(0, 7.76, 0, 0.78, 0.36, 0.68, wood);
    luminaire(0, 0, 1.48, 5.22);
  });
}

// The offertory box (saisen-bako) on the porch floor (1 m up) under the
// great lantern, at the top of the steps: a long chest of dark timber on an
// iron-shod foot, bound at the corners in brass, its top a row of sloping
// boards that coins slide between, the temple's crest on its front.
// Visitors stand to pray between it and the porch's edge (z 19.2 to 20.5),
// which is world (6.4, -433.3) at the middle, facing north.
function offertoryBox() {
  const y = 1,
    z = 18.55,
    w = 4.4,
    d = 1.15,
    h = 0.9,
    top = y + h,
    front = z + d / 2;
  box(0, y, z, w + 0.06, 0.08, d + 0.06, dark);
  box(0, y + 0.08, z, w, h - 0.08, d, 0x663321);
  // Stiles and a rail divide the front into panels; brass binds the corners.
  for (let i = -2; i <= 2; i++) box(i * 1.08, y + 0.08, front + 0.012, 0.1, h - 0.12, 0.03, wood);
  box(0, y + h - 0.12, front + 0.012, w, 0.08, 0.035, wood);
  box(0, y + 0.08, front + 0.012, w, 0.07, 0.035, wood);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      box(sx * (w / 2 - 0.02), y + 0.08, z + sz * (d / 2 - 0.02), 0.065, h - 0.06, 0.065, gold);
      box(sx * (w / 2 - 0.12), y + h - 0.1, z + sz * (d / 2 + 0.006), 0.22, 0.08, 0.012, gold);
    }
  wall(0, y + 0.24, front + 0.03, 0.46, 0.46, white, 'medallion');
  // The rim round the top, then the boards: each pair slopes down to a slot.
  for (const s of [-1, 1]) {
    box(0, top, z + s * (d / 2 - 0.05), w + 0.04, 0.07, 0.1, wood);
    box(s * (w / 2 - 0.05), top, z, 0.1, 0.07, d - 0.02, wood);
  }
  const boards = 6,
    span = (d - 0.2) / boards;
  for (let k = 0; k < boards; k++) {
    const z0 = z - d / 2 + 0.1 + k * span,
      ridge = (dz, dy) => [pos(-w / 2 + 0.1, top + dy, z0 + dz), pos(w / 2 - 0.1, top + dy, z0 + dz)];
    const [a, b] = ridge(0.012, 0.055),
      [c, e] = ridge(span / 2 - 0.012, -0.045),
      [f, g] = ridge(span - 0.012, 0.055);
    quad(a, b, e, c, wood);
    quad(c, e, g, f, wood);
    box(0, top - 0.07, z0 + span / 2, w - 0.2, 0.02, 0.02, dark);
  }
}

function hallLanternPaper() {
  const paper = paint(1024, 512, (c, w, h) => {
    c.drawImage(materials.lanternPaper.map.image, 0, 0, w, h);
    c.globalCompositeOperation = 'multiply';
    const dye = c.createLinearGradient(0, 0, 0, h);
    for (const [t, shade] of [[0, '#691515'], [0.5, '#f33118'], [1, '#691515']])
      dye.addColorStop(t, shade);
    c.fillStyle = dye;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    c.font = '900 348px "Hiragino Mincho ProN", serif';
    c.textAlign = 'center';
    c.strokeStyle = '#ffde99';
    c.lineWidth = 12;
    c.fillStyle = '#160e0b';
    c.save();
    c.scale(0.8, 1);
    for (const x of [320, 960]) {
      c.strokeText('福', x, 382);
      c.fillText('福', x, 382);
    }
    c.restore();
    c.fillStyle = '#270e0a55';
    for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 1.6);
  });
  // Match the ward's daylight setting on initial load, before the first switch.
  material('lanternBlessing', paper, { emissiveMap: paper, emissive: 0xffd6a3, emissiveIntensity: 0.34 });
}
