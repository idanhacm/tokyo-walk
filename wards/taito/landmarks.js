const tile = 0x464854,
  ridge = 0x666773,
  jade = 0x467558;

// Two ranks of exposed rafters follow the sweep of each Hōzōmon eave.
function gateRafters(x, y, z) {
  wall(x, y - 0.139, z + 0.022, 0.218, 0.218, white, 'medallion');
  for (let row = 0; row < 2; row++) {
    const tip = z - 0.09 - row * 0.44,
      base = y - 0.37 - row * 0.18;
    box(x, base, tip - 0.52, 0.154, 0.19, 1.04, row ? red : wood);
    wall(x, base + 0.023, tip + 0.006, 0.127, 0.14, cream);
  }
}

function gateBrackets(y, w, h, upper) {
  // The lower stacks straddle the central plaque. The upper ones align
  // with the divisions between the nine doors on the gallery.
  for (const side of [-1, 1])
    for (const offset of upper ? [1.125, 3.375, 5.625, 7.875, 10.125] : [2.05, 4.1, 7.3, 10.5]) {
      const x = side * offset,
        rise = h * 0.22 * ((2 * x) / w) ** 6;
      for (let step = 0; step < 3; step++) {
        const z = 3.33 + step * 0.34,
          base = y - 1.46 + step * (0.31 + rise / 2);
        box(x, base, z - 0.63, 0.34, 0.24 + rise / 2, 1.26, red);
        box(x, base + 0.18, z - 0.35, 0.67 + step * 0.32, 0.15 + rise / 2, 0.46, wood);
        wall(x, base + 0.026, z + 0.009, 0.27, 0.183, wood);
        wall(x, base + 0.052, z + 0.018, 0.096, 0.13, gold);
      }
    }
}

function roof(y, w, d, h, style = '') {
  // Each course rises at the hips and flattens towards the eave.
  const hozomon = style === 'lower' || style === 'upper',
    count = hozomon ? 90 : style === 'kaminarimon' ? 64 : 24;
  function point(i, j, dy = 0, across = 1) {
    const u = (i / count) * 2 - 1,
      v = j / 6;
    return pos(
      u * (w - d * v * 0.72) * 0.5,
      y + h * (0.48 * v + 0.52 * v * v + 0.22 * u ** 6 * (1 - 0.56 * v)) + dy,
      (1 - v) * d * 0.5 * across,
    );
  }
  for (let angle of [0, PI])
    at(0, 0, angle, () => {
      if (hozomon) gateBrackets(y, w, h, style === 'upper');
      for (let i = 0; i < count; i++) {
        for (let j = 0; j < 6; j++) {
          // Fold each column of the nine-wide sheet around its raised cap.
          const strips = hozomon ? 2 : 1;
          for (let k = 0; k < strips; k++) {
            const left = i + k / strips, right = i + (k + 1) / strips,
              a = k ? 0.066 : 0, b = right < i + 1 ? 0.066 : 0;
            quad(
              point(left, j, a), point(right, j, b),
              point(right, j + 1, b), point(left, j + 1, a),
              white, 'kawara', 1 / (9 * strips), 1 / 6, left / 9, j / 6,
            );
          }
          quad(
            point(i, j, -0.19),
            point(i + 1, j, -0.19),
            point(i + 1, j + 1, -0.19),
            point(i, j + 1, -0.19),
            wood,
          );
          if (style === 'kaminarimon') {
            quad(
              point(i, j),
              point(i + 0.21, j, 0.098),
              point(i + 0.21, j + 1, 0.098),
              point(i, j + 1),
              ridge,
            );
            quad(
              point(i + 0.21, j, 0.098),
              point(i + 0.42, j),
              point(i + 0.42, j + 1),
              point(i + 0.21, j + 1, 0.098),
              tile,
            );
          }
        }
        quad(point(i, 0, -0.22), point(i + 1, 0, -0.22), point(i + 1, 0), point(i, 0), ridge);
        if (hozomon) {
          const u = ((i + 0.5) / count) * 2 - 1;
          gateRafters(u * w * 0.5, y + h * 0.22 * u ** 6, d / 2);
          // Continuous timber beneath the second rank, including the lifted corners.
          const beam = (k, dy, z) => {
            const t = (k / count) * 2 - 1;
            return pos(t * w * 0.5, y + h * 0.22 * t ** 6 + dy, d / 2 - z);
          };
          quad(beam(i, -0.49, 0.94), beam(i + 1, -0.49, 0.94),
            beam(i + 1, -0.16, 0.94), beam(i, -0.16, 0.94), wood);
          quad(beam(i, -0.68, 0.94), beam(i + 1, -0.68, 0.94),
            beam(i + 1, -0.49, 0.94), beam(i, -0.49, 0.94), red);
          quad(beam(i, -0.68, 1.26), beam(i + 1, -0.68, 1.26),
            beam(i + 1, -0.68, 0.94), beam(i, -0.68, 0.94), wood);
        } else if (style === 'kaminarimon') {
          const u = (i / count) * 2 - 1;
          const level = y + h * 0.22 * u ** 6;
          const x = (u + 0.007) * w * 0.5;
          box(x, level - 0.41, d / 2 - 0.32, 0.165, 0.185, 0.63, wood);
          box(x, level - 0.405, d / 2, 0.142, 0.158, 0.038, cream);
          wall(x, level - 0.158, d / 2 + 0.025, 0.254, 0.254, white, 'medallion');
          box(x, level - 0.565, d / 2 - 0.43, 0.124, 0.14, 0.55, red);
          box(x, level - 0.556, d / 2 - 0.148, 0.101, 0.12, 0.034, gold);
        }
      }
      for (let i of [0, count])
        for (let j = 0; j < 6; j++) {
          const a = point(i, j),
            b = point(i, j + 1);
          if (hozomon) {
            // Close the hip back to the centre plane on both sides of the ridge.
            const mid = (k, dy = 0) => point(i, k, dy - h * 0.16 * (1 - k / 6), 0);
            quad(a, mid(j), mid(j + 1), b, white, 'kawara', 1.7, 1 / 6, 0, j / 6);
            quad(point(i, j, -0.19), mid(j, -0.19), mid(j + 1, -0.19), point(i, j + 1, -0.19), wood);
            if (!j) quad(a, mid(0), mid(0, -0.19), point(i, 0, -0.19), ridge);
          } else quad(a, b, [b[0], y - 0.17, b[2]], [a[0], y - 0.17, a[2]], tile);
        }
    });
  box(0, y + h, 0, w - d * 0.65, 0.42, 0.57, ridge);
  box(0, y + h + 0.38, 0, w - d * 0.61, 0.11, 0.66, tile);
  // Ridge-end tiles on the gates; the halls keep their gilt end caps.
  for (let s of [-1, 1])
    if (style === 'kaminarimon' || style === 'upper')
      onigawara(s * (w - d * 0.65) * 0.5, y + h + 0.3, 0, -s * PI / 2, style === 'upper' ? 1.7 : 1.35, style === 'upper' ? 1.15 : 0.95);
    else box(s * (w - d * 0.65) * 0.48, y + h, 0, 0.27, 0.63, 0.68, gold);
}
function lantern(...args) {
  return cityPart('Lantern', () => drawLantern(...args));
}
function drawLantern(y, r, h, label, carved = false) {
  const profile = [0.62, 0.76, 0.88, 0.95, 0.98, 1, 1, 1, 0.98, 0.95, 0.88, 0.76, 0.62],
    n = 48;
  // The paper sags a little under its own weight: the rings crowd toward
  // the foot and the body is fullest below its middle.
  function vertex(i, j) {
    const a = (i / n - 0.25) * 2 * PI,
      t = j / 12,
      bulge = Math.sin(PI * t),
      R = r * profile[j] * (1 + 0.03 * bulge * (1 - t)) / 1.012;
    return pos(Math.sin(a) * R, y + h * (t - 0.04 * bulge * (1 - t)), Math.cos(a) * R);
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 12; j++)
      quad(
        vertex(i, j),
        vertex(i + 1, j),
        vertex(i + 1, j + 1),
        vertex(i, j + 1),
        white,
        'lantern' + label,
        1 / n,
        1 / 12,
        i / n,
        j / 12,
      );
  for (let b of [y - 0.08, y + h - 0.08]) pole(0, b, 0, r * 0.66, 0.17, dark, 32);
  pole(0, y + h - 0.102, 0, r * 0.677, 0.038, gold, 36);
  if (carved) return gateLanternBase(y, r);
  pole(0, y - 0.44, 0, r * 0.42, 0.39, gold, 24);
  pole(0, y - 0.46, 0, r * 0.46, 0.07, 0xb47024, 24);
  for (let dy of [-0.39, -0.29, -0.14, -0.058])
    pole(0, y + dy, 0, r * (dy < -0.11 ? 0.445 : 0.677), 0.038, gold, 36);
  for (let j = 0; j < 16; j++)
    at(0, 0, (j * PI) / 8, () => box(0, y - 0.41, r * 0.42, 0.05, 0.29, 0.04, wood));
}
// Hōzōmon's two metal lanterns, with eight bowed panels and a turned foot.
// The paired mouldings meet the body at its narrow shoulders.
function bronzeLantern(...args) {
  return cityPart('Lamp', () => drawBronzeLantern(...args));
}
function drawBronzeLantern() {
  const profile = [0.49, 0.72, 0.85, 0.94, 0.99, 1.02, 1.03, 1.02, 0.99, 0.94, 0.85, 0.72, 0.49];
  for (let panel = 0; panel < 8; panel++) {
    const angle = (panel - 0.5) * PI / 4;
    function edge(u, j, lift = 0) {
      const a = angle + u * PI / 4, r = profile[j] + lift;
      return pos(Math.sin(a) * r, 5.18 + j * 0.17, Math.cos(a) * r);
    }
    for (let j = 0; j < 12; j++) {
      for (let i = 0; i < 5; i++) {
        const u = i / 5, v = (i + 1) / 5;
        quad(edge(u, j), edge(v, j), edge(v, j + 1), edge(u, j + 1),
          white, 'giltPanel', 1 / 20, 1 / 12, (panel + u) / 4, j / 12);
      }
      quad(edge(-0.025, j, 0.01), edge(0.025, j, 0.01),
        edge(0.025, j + 1, 0.01), edge(-0.025, j + 1, 0.01), gold);
    }
    at(0, 0, panel * PI / 4, () => {
      for (const y of [4.85, 7.28]) {
        wall(0, y, 0.505, 0.32, 0.22, gold);
        wall(0, y + 0.025, 0.513, 0.27, 0.17, dark);
        for (let i = -2; i <= 2; i++) wall(i * 0.052, y + 0.04, 0.521, 0.024, 0.14, gold);
      }
      pole(0, 4.55, 0.39, 0, 0.21, gold, 6, 0.074);
    });
  }
  for (const y of [4.78, 7.21]) {
    at(0, 0, PI / 8, () => pole(0, y, 0, 0.54, 0.42, dark, 8));
    for (const dy of [0, 0.35]) pole(0, y + dy, 0, 0.58, 0.055, gold, 16);
  }
  pole(0, 7.61, 0, 0.52, 0.18, dark, 16, 0.2);
  pole(0, 7.76, 0, 0.13, 0.42, gold, 12);
  pole(0, 4.64, 0, 0.27, 0.16, dark, 16, 0.56);
  pole(0, 4.6, 0, 0.29, 0.055, gold, 16);
  pole(0, 4.59, 0, 0, 0.035, dark, 16, 0.26);
  pole(0, 4.42, 0, 0, 0.19, gold, 12, 0.11);
  luminaire(0, 0, 0.85, 5.7);
}
// The guardian bays are solid all the way between the corner posts. In this
// frame z = 0 is the edge of the plinth, with the screen recessed behind it.
function gateScreen(h) {
  const head = h - 2.44;
  box(0, 0.35, -0.22, 4, h - 1.65, 0.18, 0x887366, 'joinery');
  // Continue the green skirting and through rails around the corner.
  for (let i = -8; i <= 8; i++) box(i * 0.2, 0.4, -0.09, 0.116, 1.12, 0.12, jade);
  for (const y of [0.35, 1.44, head, h - 1.55]) box(0, y, -0.1, 4, 0.23, 0.2, red);
  for (const s of [-1, 1]) box(s * 1.56, 0.58, -0.1, 0.2, h - 2.13, 0.16, scarlet);

  // Chamfered lacquer edge over darker timber sides.
  const profile = [
    [-0.026, -0.14], [-0.026, -0.05], [-0.018, -0.042],
    [0.018, -0.042], [0.026, -0.05], [0.026, -0.14],
  ];
  // Three lattice panels. Seat the crossbars into the battens and leave
  // the dark backing visible through the openings at oblique angles.
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.98;
    for (let j = -3; j <= 3; j++) {
      const u = x + j * 0.122;
      const point = (k, y) => pos(u + profile[k][0], y, profile[k][1]);
      for (let k = 0; k < 5; k++)
        quad(point(k, 1.67), point(k + 1, 1.67), point(k + 1, head), point(k, head),
          k === 0 || k === 4 ? wood : k === 2 ? red : scarlet);
    }
  }
  box(0, 1.67, -0.07, 2.94, 0.075, 0.112, scarlet);
  for (const y of [1.84, head - 0.22]) box(0, y, -0.094, 2.94, 0.077, 0.082, red);
  for (const x of [-0.49, 0.49]) box(x, 1.67, -0.08, 0.116, head - 1.67, 0.144, scarlet);
  const span = head - 0.22 - 1.84, rows = Math.round(span / 0.32);
  for (let i = 1; i < rows; i++)
    box(0, 1.84 + i * span / rows, -0.104, 2.94, 0.044, 0.062, wood);
  for (let i = -8; i <= 8; i++) box(i * 0.18, head + 0.23, -0.09, 0.089, 0.66, 0.11, jade);

  // Iron straps with brass pins at the ends of the sill and lintel.
  for (const s of [-1, 1])
    for (const y of [1.44, head]) {
      box(s * 1.45, y + 0.035, 0, 0.43, 0.16, 0.026, dark);
      for (const x of [1.31, 1.54]) {
        const rim = (i) =>
          pos(s * x + 0.032 * Math.cos(i * PI / 4), y + 0.115 + 0.032 * Math.sin(i * PI / 4), 0.012);
        const tip = pos(s * x, y + 0.115, 0.037);
        for (let i = 0; i < 8; i++) quad(rim(i), rim(i + 1), tip, tip, gold);
      }
    }
}

function gate(...args) {
  return cityPart('Gate', () => drawGate(...args));
}
function drawGate(large) {
  const w = large ? 21 : 14,
    h = large ? 9.5 : 6.7,
    bay = large ? 4.1 : 2.8;
  for (let side of [-1, 1]) {
    const x = (side * (w / 2 + bay)) / 2,
      span = w / 2 - bay;
    obstacle(x, 0, span, 4.3);
    box(x, 0, 0, span, 0.35, 4.52, 0xbeb8ac);
    box(x, 0.35, 0, span - 0.3, h - 0.4, 1.8, 0x452c24);
    at(side * bay, 0, side * PI / 2, () => gateScreen(h));
    at(side * w / 2, 0, -side * PI / 2, () => gateScreen(h));
    for (let a of [0, PI])
      at(x, 0, a, () => {
        if (large && a === PI) return warajiBay(span, side);
        box(0, 0.35, 1.55, span - 0.2, 1.18, 0.95, 0x20453a);
        for (let j = 0; j < 19; j++) {
          const dx = ((j - 9) * (span - 0.45)) / 19;
          box(dx, 0.35, 2.04, 0.105, 1.18, 0.1, jade);
          box(dx, h - 1.98, 1.97, 0.09, 0.92, 0.12, jade);
        }
        for (let yy of [0.22, 1.44, h - 2.44, h - 1.37]) box(0, yy, 2, span, 0.23, 0.34, red);
        box(0, h - 1.1, 1.82, span, 1.34, 0.27, cream);
        guardianBay(span, h, side);
        for (let j = 0; j < 7; j++) {
          const dx = ((j - 3) * span) / 8;
          box(dx, 1.46, 2.19, 0.065, 0.071, 0.046, gold);
          box(dx, h - 1.21, 2.25, 0.075, 0.075, 0.057, gold);
        }
      });
    for (let u of [bay, w / 2])
      for (let v of [-2, 2]) {
        const cx = side * u;
        pole(cx, 0, v, 0.49, 0.24, 0xc2bbb1, 12);
        templePole(cx, 0.22, v, 0.37, h - 0.17, scarlet, 24);
        templePole(cx, 0.23, v, 0.39, 0.69, dark, 24);
        pole(cx, 0.91, v, 0.396, 0.039, gold, 24);
        for (const level of [0.29, 0.84, h - 1.36]) {
          templePole(cx, level, v, 0.397, 0.062, dark, 24);
          for (let j = 0; j < 12; j++)
            at(cx, v, (j * PI) / 6, () => box(0, level + 0.012, 0.395, 0.037, 0.037, 0.016, gold));
        }
        for (let k of [-1, 1]) {
          box(cx + 0.59 * k, h - 0.67, v, 0.36, 0.29, 1.1, wood);
          box(cx + 0.59 * k, h - 0.644, v, 0.29, 0.24, 1.155, scarlet);
          box(cx + 0.59 * k, h - 0.61, v, 0.21, 0.167, 1.175, gold);
        }
        box(cx, h - 0.54, v, 1.19, 0.21, 1.12, red);
        for (let j = 0; j < 3; j++) {
          box(cx, h - 0.36 + j * 0.28, v, 1.17 + j * 0.48, 0.25, 1.36 + j * 0.53, red);
          box(cx, h - 0.37 + j * 0.28, v, 1.32 + j * 0.48, 0.19, 0.28, scarlet);
        }
        box(cx, h - 1.55, v, 0.24, 0.24, 1.4, gold);
      }
  }
  box(0, h - 1.33, 0, w + 0.44, 0.43, 4.46, red);
  box(0, h - 0.9, 0, w, 0.91, 3.95, cream);
  for (let s of [-1, 1])
    at(0, 0, s === 1 ? 0 : PI, () => {
      for (let j = -3; j <= 3; j++) box((j * w) / 8, h - 1, 2.1, 0.19, 1.22, 0.22, red);
      box(0, h - 1.01, 2.45, 3.52, 1.3, 0.2, gold);
      wall(0, h - 0.97, 2.56, 3.44, 1.22, white, 'signgate');
    });
  for (let i = 0; i < 3; i++)
    box(0, h + 0.23 * i, 0, w + 1 + i * 0.85, 0.21, 5.4 + i * 0.6, i === 1 ? scarlet : red);
  if (large) {
    box(0, h + 0.67, 0, w - 1.3, 4.9, 5.4, red);
    for (let j = -4; j <= 4; j++) box(j * 2.25, h + 1, 0, 1.78, 3.97, 5.52, cream);
    for (const sign of [-1, 1])
      at(0, 0, sign < 0 ? PI : 0, () => {
        for (let j = -4; j <= 4; j++) {
          wall(j * 2.25, h + 1.72, 2.79, 1.68, 3.02, white, 'door');
          box(j * 2.25, h + 4.8, 2.99, 2.19, 0.33, 0.92, red);
        }
        for (let j = -24; j <= 24; j++) box(j * 0.415, h + 2.13, 3.69, 0.081, 1.25, 0.098, red);
        for (let l of [2.43, 2.88, 3.34]) box(0, h + l, 3.69, w, 0.116, 0.13, scarlet);
        box(0, h + 2.12, 3.37, w + 0.32, 0.22, 1.36, wood);
      });
    roof(h + 0.98, w + 5, 10, 2.7, 'lower');
    roof(h + 5.75, w + 4.5, 10, 4.5, 'upper');
  } else roof(h + 0.94, 19, 7.7, 3.22, 'kaminarimon');
  // Keep the top fixed and leave two metres of clearance under the low gate.
  lantern(large ? 4.35 : 2.4, large ? 1.35 : 1.59, large ? 3.58 : 2.9, large ? '小舟町' : '雷門', true);
  if (large) {
    pole(0, 7.99, 0, 0.27, 0.19, dark, 16);
    for (const side of [-1, 1]) at(side * 2.67, 0, 0, bronzeLantern);
  } else {
    for (const side of [-1, 1]) luminaire(side * 1.69, 0.5, 0.85, 3.72);
  }
}
function paperLight(...args) {
  return cityPart('Lamp', () => drawPaperLight(...args));
}
function drawPaperLight(x, y, z, k, r) {
  const count = 12,
    profile = [0.59, 0.86, 0.97, 1, 1, 0.97, 0.86, 0.59];
  function p(i, j) {
    const a = (2 * PI * i) / count;
    return pos(
      x + Math.sin(a) * r * profile[j],
      y + (j - 3.5) * r * 0.36,
      z + Math.cos(a) * r * profile[j],
    );
  }
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < count; i++)
      quad(
        p(i, j),
        p(i + 1, j),
        p(i + 1, j + 1),
        p(i, j + 1),
        k % 3 === 0 ? cream : 0xfd522c,
        k % 3 === 0 ? 'lanternPaper' : 'lanternCrimson',
        1 / count,
        1 / 7,
        i / count,
        j / 7,
      );
  for (let s of [-1, 1]) pole(x, y + (s * 1.27 - 0.096) * r, z, 0.64 * r, 0.195 * r, dark, 12);
}
function stall(k, nakamise = false, acceptsTea = false) {
  const bowls = nakamise && k % 6 === 0,
    fans = nakamise && k % 6 === 1,
    senbei = nakamise && k % 6 === 2,
    sweets = nakamise && k % 6 === 3,
    textiles = nakamise && k % 6 === 4,
    tea = nakamise && k % 6 === 5;
  const timber = k % 2 ? wood : 0x663321,
    wares = 'wares' + (k % 6);
  const category = stallCategories[k % 6];
  const rnd = random(k * 93 + 14);
  if (k % 4 === 2 || k === 0 || k === 5) slidingFront();
  luminaire(-1.88, 0.84, 0.64, 2.67);
  luminaire(0.51, -1.44, 0.59, 2.85);
  box(0, 0, -3.87, 5, 3.8, 0.18, timber);
  obstacle(0, -3.87, 5, 0.22);
  for (let s of [-1, 1]) {
    box(s * 2.46, 0, -2, 0.09, 3.4, 4, 0xb68b65, 'weathered_brown_planks');
    if (!nakamise) at(s * 2.39, -2.06, s * PI / 2, () => {
      at(-1.04,0,0,()=>retailShelves(2.08,.23,2.43,6,['tins','bagged','teaBoxes'],timber,wood,gold,random(k+47)));
    });
    obstacle(s * 2.46, -2, 0.13, 4);
    box(s * 2.35, 0, 0, 0.17, 3.55, 0.2, red);
    box(s * 1.62, 0, -0.49, 1.38, 0.87, 0.89, timber);
    obstacle(s * 1.62, -0.49, 1.38, 0.89);
    box(s * 1.62, 0.87, -0.49, 1.43, 0.07, 0.96, textiles || tea ? 0x8a4931 : 0xdfaa70);
    if (nakamise) continue;
    wall(s * 1.62, 0.13, -0.032, 1.27, 0.65, white, wares);
    for (let row = 0; row < 2; row++) {
      const y = 0.95 + row * 0.215,
        z = -0.25 - row * 0.425;
      box(s * 1.62, y - 0.025, z, 1.36, 0.061, 0.414, wood);
      if (row) box(s * 1.62, 0.955, z, 0.86, 0.18, 0.38, timber);
      for (let n = 0; n < 4; n++) {
        const x = s * (1.136 + n * 0.321);
        const tint = [0x9e4c23, 0xc98139, 0xd8ac69, 0xf0c997, 0xbb4327, 0x415560][Math.floor(rnd() * 6)];
        if (k % 3 === 0) pole(x, y + 0.037, z, 0.111, 0.075 + rnd() * 0.088, tint, 9, 0.146);
        else {
          const height = 0.16 + rnd() * 0.18;
          box(x, y + 0.037, z, 0.235, height, 0.19, tint);
          box(x, y + 0.078, z, 0.24, height * 0.35, 0.196, cream);
        }
      }
      box(s * 1.62, y + 0.048, z + 0.196, 1.36, 0.03, 0.024, gold);
    }
    obstacle(s * 2.275,-2.06,.23,2.08);
  }
  // Fan displays join the block's batches: about 3k triangles each, cheaper
  // drawn with the block than as four draw calls of their own.
  // The east fan merchant keeps the delivery tray outside the display.
  // The sample is outside the sliding track, clear of the central aisle.
  sampleStand(1.56, .361);
  obstacle(1.56, .361, .35, .29);
  sampleAt(1.56, .361, k, nakamise && k>=6 && k<=8);
  if (fans && acceptsTea) {
    printStand();
    birdExhibit();
    for(const x of [-1.81,-1.43]) pole(x,2.10,.26,.006,.7,timber,5);
    box(-1.46,.05,.16,.41,.88,.32,timber);
    obstacle(-1.46,.16,.41,.32);
    teaTray('destination',-1.46,.16,.93,0);
    box(-1.83,.89,.16,.36,.04,.30,timber);
    teaTrip.fan=combine(()=>displayFan(-1.835,.93,.195,.184,0,1));
    teaTrip.fan.visible=teaTrip.job.stage==='shared';
    wall(-1.46,.63,.325,.32,.21,white,'signteaTag');
  }
  if (fans) fanDisplay(k);
  else if (bowls) bowlDisplay(k);
  else if (senbei) senbeiDisplay(k);
  else if (sweets) sweetDisplay(k);
  else if (textiles) textileDisplay(k);
  else if (tea) teaDisplay(k);
  else {
    const goods=[['tins','teaBoxes'],['mags','bagged'],['snacks','breads'],['cakes','bagged'],['sundries','teaBoxes'],['tins','bottles']][k%6];
    at(-2.32,-3.75,0,()=>retailShelves(4.64,.46,2.54,7,goods,timber,wood,gold,random(k+135)));
    for(let i=-6;i<=6;i++) {
      const x=i*.33, h=.11+random(115+k+i)()*.18;
      pole(x,2.54,-3.51,.105,h,i%2?0xf6e6bd:0x355262,8,.078);
      pole(x,2.54+h,-3.51,.08,.025,gold,8);
    }
  }
  obstacle(0, -3.45, 4.85, 0.59);
  box(0, 3.14, -1.58, 5, 0.24, 5.85, timber);
  for (let j = -3; j <= 3; j++) box(j * 0.68, 3.02, 0.53, 0.08, 0.14, 1.61, 0x8a4931);
  if (nakamise) nakamiseRoof();
  else for (let j = 0; j < 4; j++) box(0, 3.59 + j * 0.29, -1.7, 5, 0.14, 5.8 - 0.63 * j, 0x485463);
  box(0, 2.97, -1.55, 2.3, 0.09, 0.22, cream, 'glow');
  box(0, 3.39, -1.55, 5, 0.22, 6.08, jade);
  if (nakamise) hangNoren(k);
  else {
    const lift = 0.06 * (k % 3);
    for (let j = -3; j <= 3; j++)
      wall(j * 0.69, 2.36 + lift, 0.17, 0.658, 0.77 - lift, white, 'noren' + (k % 4));
  }
  for (let sign of [-1, 1]) box(sign * 2.29, 3.61, 1.31, 0.049, 1.18, 0.059, gold);
  wall(0, 3.68, 1.27, 4.54, 1.06, white, 'sign' + category);
  box(0, 3.58, 1.12, 4.78, 1.27, 0.27, wood);
  paperLight(-1.88, 2.69, 0.84, k, 0.255);
  for (let j = 0; j < 2; j++) {
    const x = j ? 1.48 : -1.48;
    box(x, 3.045, -1.39, 0.092, 0.095, 3.68, dark);
    for (let z of [-2.68, -1.4, -0.32]) {
      pole(x, 2.866, z, 0.101, 0.18, dark, 8);
      pole(x, 2.843, z, 0.084, 0.031, cream, 8, 0.084, 'glow');
    }
  }
  at(1.78, 0.87, PI / 2, () => {
    box(0, 3.53, 0, 0.72, 2.12, 0.14, wood);
    for (let j of [0, PI]) at(0, 0, j, () => wall(0, 3.56, 0.08, 0.66, 2.03, white, 'signv' + category));
  });
  pole(-1.88, 3.025, 0.84, 0.022, 0.16, dark);
}
function hall(...args) {
  return cityPart('Hall', () => drawHall(...args));
}
function drawHall(x, z, a, w, d, h, label) {
  at(x, z, a, () => {
    box(0, 0, 0, w, 1, d, 0xb6ada1);
    obstacle(0, 0, w, d);
    // Shorten the main hall from the front only. The rear stays on its old line.
    const temple = label === 'temple', recess = temple ? 4 : 0;
    box(0, 1, -recess / 2, w - 1, h - 1, d - 3 - recess, wood);
    if (temple) hallEntrance();
    for (let i = -5; i <= 5; i++) {
      const inset = Math.abs(i) <= 2 ? recess : 0;
      box((i * w) / 11, 1, -inset / 2, 0.082 * w, h - 1.5, d - 2.65 - inset, i % 2 ? cream : 0x3d2927);
      if (temple && i === 0) continue;
      templePole((i * w) / 11, 0.94, d * 0.5 - 0.4, w * 0.012, h, red, 20);
    }
    for (let i = -5; i < 5; i++) {
      const dx = ((i + 0.5) * w) / 11;
      if (temple && Math.abs(dx) < 8) continue;
      wall(dx, 1.01, d * 0.5 - 1.29, w / 11, h * 0.66, white, 'door');
      box(dx, h * 0.66 + 1, d * 0.5 - 0.86, w / 11, 0.28, 1.34, red);
      if (!temple)
        for (let n of [-1, 0, 1]) box(dx + (n * w) / 33, h - 0.97, d * 0.5, 0.18, 0.58, 1.73, wood);
      if (!temple && i % 2 === 0) luminaire(dx, d * 0.5 - 0.6, 0.74, 3.79);
    }
    box(0, h - 0.4, 0, w + 0.85, 0.77, d + 1, red);
    if (temple) mainHallRoof();
    else {
      box(0, h, 0, w * 0.86, h * 0.72, d * 0.81, wood);
      for (let i = -4; i <= 4; i++) box(i * w * 0.095, h + 0.5, 0, w * 0.079, h * 0.57, d * 0.825, cream);
      roof(h + 0.48, w * 1.38, d * 1.27, h * 0.62);
      roof(h * 1.5, w * 1.18, d * 1.12, h * 0.8);
    }
    if (!temple)
      for (let j = 0; j < 3; j++) box(0, 1 + j * 0.44, d * 0.5, w, 0.125, 0.15, scarlet);
    for (let j = -16; j <= 16; j++)
      if (!temple || Math.abs(j) >= 3) box((j * w) / 33, 1, d * 0.5, 0.11, 1.28, 0.11, red);
    const plaque = temple ? 5.55 : h * 0.52;
    wall(0, h * 0.52, d * 0.5 + 0.18, temple ? 2.85 : w * 0.085, plaque, white, 'sign' + label);
    for (let j = 0; j < 6; j++)
      box(0, 0, d * 0.5 + 0.25 + j * 0.48, w * 0.68, 0.96 - j * 0.15, 0.5, 0xc9c1b4);
    obstacle(0, d * 0.5 + 1.4, w * 0.68, 2.8);
  });
}
function pagoda(...args) {
  return cityPart('Pagoda', () => drawPagoda(...args));
}
function drawPagoda(x, z) {
  at(x, z, 0.08, () => {
    obstacle(0, 0, 13, 13);
    for (let j = 0; j < 5; j++) {
      const w = 13 - j * 1.13,
        y = 6.7 * j;
      box(0, y, 0, w, 6.8, w, red);
      for (let a = 0; a < 4; a++)
        at(0, 0, (a * PI) / 2, () => {
          for (let i = -2; i <= 2; i++) box((w * i) / 5, y + 0.84, w / 2, w * 0.167, 4, 0.09, cream);
          wall(0, y + 0.45, w * 0.5 + 0.06, w * 0.31, 3.86, white, 'door');
          for (let i = -6; i <= 6; i++) box(w * i * 0.075, y + 4.65, w * 0.559, 0.15, 0.35, w * 0.28, wood);
          box(0, y + 0.3, w * 0.58, w * 1.2, 0.17, 0.2, scarlet);
          for (let i = -10; i <= 10; i++) box(w * i * 0.057, y, w * 0.58, 0.09, 1, 0.09, red);
        });
      tier(y + 5.5, w + 8, j === 4);
    }
    pole(0, 35, 0, 0.45, 12, gold, 12, 0.11);
    for (let i = 0; i < 10; i++) pole(0, 36 + i * 0.77, 0, 1.25 - i * 0.069, 0.28, gold);
  });
}
function arch(...args) {
  return cityPart('Arch', () => drawArch(...args));
}
function drawArch(x, z, a, w, label) {
  at(x, z, a, () => {
    const color = label === 'ame' ? red : 0x33454a;
    if (label !== 'ame' && label !== 'yanaka') {
      at(-w * 0.5 - 0.39, 0, 0, () => {
        pole(0, 0, 0, 0.097, 5.58, 0x777876, 10);
        pole(0, 0, 0, 0.143, 0.4, dark, 10);
        box(1.77, 5.21, 0, 3.52, 0.092, 0.1, dark);
        box(1.77, 4.11, 0, 3.42, 1.04, 0.099, 0xbcbdbb);
        wall(1.77, 4.143, 0.062, 3.33, 0.97, white, 'sign' + label);
        for (const x of [0.31, 3.21]) box(x, 4.18, -0.08, 0.086, 1.08, 0.095, dark);
        obstacle(0, 0, 0.26, 0.26);
      });
      return;
    }
    for (let s of [-1, 1]) {
      pole((s * w) / 2, 0, 0, 0.18, 5.6, color);
      obstacle((s * w) / 2, 0, 0.4, 0.4);
    }
    box(0, 4.2, 0, w + 0.7, 1.58, 0.38, color);
    for (let b of [0, PI])
      at(0, 0, b, () => wall(0, 4.3, 0.2, Math.min(w, 6), 1.36, white, 'sign' + label));
  });
}
// The loader awaits this; pauses between the larger pieces let the loading
// card repaint.
async function landmarks() {
  for(let i=0;i<3;i++) sampleStyle(i);
  inspectGateSigns();
  templeMaterials();
  templeLanterns();
  plazaMachines();
  combine(waterfront);
  combine(liftLanterns);
  await loadPause();
  combine(plazaGardens);
  if (typeof waterEdges === 'function') waterEdges();
  streetBatch(templeFinish(combine(() =>
    at(-24.3, -52, 0.076, () => {
      gate(false);
      floor(0, 0.024, -180, 16, 392, 0xfff7ed, 'paving', 5.2);
      floor(0, 0.033, 7.6, 28, 21, white, 'paving', 5.2);
      for (let s of [-1, 1]) {
        tree(s * 10.36, 7.85, 8.9);
        tree(s * 10.1, -5.4, 7.8);
        lamp(s * 7.43, 5.53, true);
        obstacle(s * 10.36, 7.85, 0.63, 0.63);
        obstacle(s * 7.43, 5.53, 0.4, 0.4);
        box(s * 8.82, 2.48, 0.32, 1.08, 3.53, 0.32, dark);
        wall(s * 8.82, 2.56, 0.5, 0.97, 3.37, white, s < 0 ? 'signmarket' : 'signroad');
        pole(s * 8.82, 0, 0.33, 0.088, 2.55, dark);
        for (let j = 0; j < 4; j++)
          at(s * 11.52, 9 - j * 5, (s * PI) / 2, () => cityPart('Shop', () => stall(j + (s > 0 ? 5 : 0))));
        for (let j = 0; j < 4; j++) {
          cityPart('Bollard', () => {
          pole(s * (2.36 + j * 1.42), 0, 3.8, 0.12, 0.72, 0xbdb4a5);
          obstacle(s * (2.36 + j * 1.42), 3.8, 0.21, 0.21);
          });
        }
      }
    }),
  )));
  buildFreight();
  const gap = (i) => i < 0 || i >= 50 || [12, 13, 25, 26, 34, 35, 39, 40].includes(i);
  // The whole street is one batch per material: the street is seen whole from
  // either end, and five 50 m batches cost some 180 more draws a frame there.
  streetBatch(templeFinish(combine(() =>
    at(-24.3, -52, 0.076, () => {
      teaStreet();
      for (let i = 0; i < 50; i++) {
        const z = -16 - 5 * i;
        if (i % 6 === 1) marketSpan(z, i);
        if (gap(i)) continue;
        for (const s of [-1, 1]) {
          const k = i + (s > 0 ? 6 : 1);
          cityPart('Shop', () => {
          at(s * 3.86, z, (s * PI) / 2, () => {
            if (s < 0 && i === 9) teaStall();
            else stall(k, true, s > 0 && i === 19);
            if(s===1 && i===10) {
              teaPaperStand();
              at(-1.58,.35,0,chimeStand);
            }
            nakamiseHardware(s,i);
            if(s===1 && i===8) at(-1.55,.4,0,grillStand);
            if(typeof luckyShelf==="function") luckyShelf(s,i);
            residentPost(s,i);
          });
          for (const end of [-1, 1])
            if (gap(i - end))
              at(s * 5.86, z + end * 2.5, end > 0 ? 0 : PI, () => nakamiseEnd(s * end, k % 6, i === 0));
          });
        }
      }
    }),
  )));
  await loadPause();
  hozomon(axis(-341), -341, 0.076);
  mainHall(8, -453, 0.08);
  templeLanterns();
  templeFinish(combine(() => at(24, -401, 0.076, omizuya)));
  templeFinish(combine(() => {
    pagoda(-56, -373);
    floor(3, 0.012, -386, 76, 94, white, 'paving', 7);
    for (let i = 0; i < 9; i++) {
      const z = -354 - i * 8;
      for (const s of [-1, 1]) at(axis(z) + s * 11, z, 0.076, courtLantern);
    }
    if (typeof templeGrounds === 'function') templeGrounds();
  }));
  templeFinish(combine(() => {
    hall(-2310, -170, -2.06, 16, 15, 7, 'benten');
    for (const args of [
      [-1982, 145, -0.13, 5.8, 'ame'],
      [-754, -28, 0.085, 16, 'kappa'],
      [-2302, -1487, 0.03, 6, 'yanaka'],
      [-1086, 1465, 0.04, 7, 'station'],
      [-490, -2086, 0.69, 13, 'minowa'],
      [-1092, -1118, 0.16, 13, 'iriya'],
      [-261, 723, 0.49, 6, 'kuramae'],
    ])
      arch(...args);
  }));
  combine(() => {
    // Bell-shaped paper lanterns over the market street.
    for (let j = 0; j < 7; j++)
      at(-1983 - j * 1.36, 135 - j * 9.2, -0.144, () => {
        box(0, 4.47, 0, 8.5, 0.036, 0.044, dark);
        for (let k = -3; k <= 3; k++) {
          paperLight(k, 4.18, 0, k + j, 0.18);
          if (k === 0) luminaire(k, 0, 1, 4.13);
          pole(k, 4.4, 0, 0.13, 0.085, dark);
        }
      });
  });
  combine(() => {
    // Memorial stones along the paths in Yanaka.
    const r = random(49);
    for (let j = 0; j < 520; j++) {
      const x = -2305 + r() * 130 - 65,
        z = -1484 - r() * 155;
      if (!clear(x, z, 1) || nearRoad(x, z)) continue;
      const c = j % 2 ? 0x777876 : 0x505655;
      cityPart('Stone', () => {
      box(x, 0, z, 1.21, 0.35, 0.98, c);
      box(x, 0.35, z, 0.73, 0.28, 0.76, c);
      box(x, 0.63, z, 0.43, 0.63 + r() * 0.52, 0.44, c);
      obstacle(x, z, 1.21, 0.98);
      });
    }
    for (let i = 0; i < 9; i++) for (let s of [-1, 1]) tree(-2302 + s * 5, -1497 - i * 8, 7);
  });
  combine(() => {
    // The museum and its forecourt (layers/park-museum.js).
    parkMuseum();
    // The sand, the granite basin and its jets, and benches at the fountain
    // square (layers/park-square.js).
    parkSquare();
    for (let i = 0; i < 8; i++)
      for (let s of [-1, 1])
        at(-1973 + i * 4 + s * 19, -655 - i * 6.95 + s * 11, 0.51, () => {
          if (i % 2 === 0) {
            lamp(0, 0, true);
            benchSeat(0, 2.6, 2.1, .45, true);
            parkBench(0, 2.6);
            if (i % 4 === 2) parkBin(0.1, 4.35);
          } else tree(0, 0, 8);
        });
    for (let i = 0; i < 7; i++)
      for (let s of [-1, 1]) {
        tree(-2039 + i * 5.4 + 18 * s, -578 - i * 9.4 + 10 * s, 8);
        if (i % 2 === 0) lamp(-2039 + i * 5.4 + 13 * s, -578 - i * 9.4 + 7 * s, true);
      }
  });
  combine(() => {
    // A silver commuter train on the elevated tracks above the market.
    for (let i = 0; i < 5; i++)
      at(-1974 + i * 2.81, 63 + i * 18.5, -0.15, () => {
        box(0, 6.56, 0, 2.88, 3.31, 18.06, 0xb6b8b4);
        box(0, 9.87, 0, 1.88, 0.37, 9.79, 0x757677);
        for (let s of [-1, 1]) {
          box(0, 7.26, s * 9.05, 2.63, 2.16, 0.09, 0x253436);
          box(s * 1.46, 7.68, 0, 0.066, 0.36, 18.06, 0x75b937);
          for (let j = -5; j <= 5; j++)
            box(s * 1.47, 8.15, j * 1.59, 0.07, 1.14, j % 3 ? 1.32 : 0.89, 0x344857);
        }
      });
    for (let i = 0; i < 10; i++)
      at(-1974.6 - i * 0.76, 149 - i * 5.14, PI / 2 - 0.145, () =>
        typeof ameyokoStall === 'function' ? ameyokoStall(i) : stall(3 + i),
      );
  });
  combine(() => {
    for (let i = 0; i < 48; i++)
      at(187 + i * 3.5, -22 - i * 5, 0.61, () => {
        box(3.3, 0, 0, 0.13, 1.23, 0.12, dark);
        obstacle(3.3, 0, 0.14, 6.14);
        for (let j of [0.39, 0.79, 1.16]) box(3.3, j, 0, 0.085, 0.07, 6.18, dark);
        if (i % 3 === 0) {
          tree(-4, 0, 6);
          lamp(-2, 0, true);
          if (i % 12 === 0) parkBin(-1.88,-3.72);
          cityPart('Bench', () => {
          benchSeat(-1.88, -1.9, 2.25, .60);
          box(-1.88, 0.44, -1.9, 0.62, 0.16, 2.25, wood);
          box(-1.88, 0, -1.9, 0.32, 0.46, 1.89, dark);
          });
        }
      });
  });
}

// A four-sided pagoda tier rises from a swept eave to the next storey.
function tier(y, d, crown) {
  // Only the highest tier has no storey filling its inner tile ring.
  if (crown) floor(0, y + 3.44, 0, d * 0.47, d * 0.47, white, 'kawara', 3.2);
  for (let n = 0; n < 4; n++)
    at(0, 0, (n * PI) / 2, () => {
      function p(i, j, dy = 0) {
        const u = i / 16 - 1,
          v = j / 5,
          r = d * (0.5 - 0.265 * v);
        return pos(r * u, y + 3.44 * (0.54 * v + 0.46 * v * v) + 0.88 * u ** 6 * (1 - v) + dy, r);
      }
      // Split each straight segment of the fascia at the rafter edges.
      // Use those same points on the lining so even the steep hips meet.
      function strip(a, b) {
        const atWidth = (t) => a.map((v, k) => v + (b[k] - v) * t);
        return [a, atWidth(0.38), atWidth(0.62), b];
      }
      const lower = ([x, h, z]) => [x, h - 0.19, z];
      function rank(front, back) {
        const [l, a, b, r] = front, [L, e, c, R] = back;
        quad(l, L, e, a, wood);
        quad(b, c, R, r, wood);
        quad(lower(a), a, e, lower(e), red);
        quad(lower(b), lower(c), c, b, red);
        quad(lower(a), lower(e), lower(c), lower(b), red);
        quad(lower(a), lower(b), b, a, cream);
      }
      // Step down at the second row, then run into the wall four metres
      // inside the lip. The four faces share matching diagonal edges.
      const shoulder = (k) => {
        const u = k / 16 - 1, r = d / 2 - 1.04;
        return pos(r * u, y - 0.31 + 0.5 * u ** 6, r);
      };
      const wallTop = (k) => pos((d / 2 - 4.04) * (k / 16 - 1), y - 0.32, d / 2 - 4.04);
      for (let i = 0; i < 32; i++) {
        for (let j = 0; j < 5; j++) {
          quad(
            p(i, j),
            p(i + 1, j),
            p(i + 1, j + 1),
            p(i, j + 1),
            white,
            'kawara',
            0.18,
            0.2,
            i * 0.18,
            j * 0.2,
          );
        }
        const lip = strip(p(i, 0, -0.23), p(i + 1, 0, -0.23)),
          step = strip(shoulder(i), shoulder(i + 1)),
          sill = step.map(lower);
        quad(lip[0], lip[3], p(i + 1, 0), p(i, 0), ridge);
        rank(lip, step);
        for (const k of [0, 2]) quad(sill[k], sill[k + 1], step[k + 1], step[k], wood);
        rank(sill, strip(wallTop(i), wallTop(i + 1)));
      }
    });
}
function marketSpan(...args) {
  return cityPart('Sign', () => drawMarketSpan(...args));
}
function drawMarketSpan(z, k) {
  at(0, z, 0, () => {
    for (let j = 0; j < 12; j++) {
      const x = (j - 6) * 0.6;
      const h = (x) => 4.45 + x * x * 0.061;
      quad(
        pos(x, h(x), 0),
        pos(x + 0.6, h(x + 0.6), 0),
        pos(x + 0.6, h(x + 0.6) + 0.031, 0),
        pos(x, h(x) + 0.031, 0),
        dark,
      );
    }
    for (let j = -3; j <= 3; j++) {
      const x = j * 0.77,
        top = 4.45 + x * x * 0.061;
      pole(x, top - 0.166, 0, 0.012, 0.172, dark, 4);
      paperLight(x, top - 0.4, 0, k + j, 0.19);
    }
    luminaire(0, 0, 0.89, 4.06);
  });
}
