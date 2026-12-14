const tile = 0x464854,
  ridge = 0x666773,
  jade = 0x467558;
function roof(y, w, d, h, detail = false) {
  // Each course rises at the hips and flattens towards the eave.
  const count = detail ? 64 : 24;
  function point(i, j, dy = 0) {
    const u = (i / count) * 2 - 1,
      v = j / 6;
    return pos(
      u * (w - d * v * 0.72) * 0.5,
      y + h * (0.48 * v + 0.52 * v * v + 0.22 * u ** 6 * (1 - 0.56 * v)) + dy,
      (1 - v) * d * 0.5,
    );
  }
  for (let angle of [0, PI])
    at(0, 0, angle, () => {
      for (let i = 0; i < count; i++) {
        for (let j = 0; j < 6; j++) {
          quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), j % 2 ? tile : 0x50505a);
          quad(
            point(i, j, -0.19),
            point(i + 1, j, -0.19),
            point(i + 1, j + 1, -0.19),
            point(i, j + 1, -0.19),
            wood,
          );
          if (detail) {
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
        if (detail) {
          const u = (i / count) * 2 - 1;
          box(u * w * 0.5, y + h * 0.22 * u ** 6 - 0.4, d / 2 - 0.25, 0.15, 0.19, 0.6, cream);
        }
      }
      for (let i of [0, count])
        for (let j = 0; j < 6; j++) {
          const a = point(i, j),
            b = point(i, j + 1);
          quad(a, b, [b[0], y - 0.17, b[2]], [a[0], y - 0.17, a[2]], tile);
        }
    });
  box(0, y + h, 0, w - d * 0.65, 0.42, 0.57, ridge);
  box(0, y + h + 0.38, 0, w - d * 0.61, 0.11, 0.66, tile);
  for (let s of [-1, 1]) box(s * (w - d * 0.65) * 0.48, y + h, 0, 0.27, 0.63, 0.68, gold);
}
function lantern(y, r, h, label) {
  const profile = [0.62, 0.76, 0.88, 0.95, 0.98, 1, 1, 1, 0.98, 0.95, 0.88, 0.76, 0.62],
    n = 48;
  function vertex(i, j) {
    const a = (i / n - 0.25) * 2 * PI;
    return pos(Math.sin(a) * r * profile[j], y + (h * j) / 12, Math.cos(a) * r * profile[j]);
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
  pole(0, y - 0.44, 0, r * 0.42, 0.39, gold, 24);
  pole(0, y - 0.46, 0, r * 0.46, 0.07, 0xb47024, 24);
  for (let j = 0; j < 16; j++)
    at(0, 0, (j * PI) / 8, () => box(0, y - 0.41, r * 0.42, 0.05, 0.29, 0.04, wood));
}
function gate(large) {
  const w = large ? 21 : 14,
    h = large ? 9.5 : 6.7,
    bay = large ? 4.1 : 2.8;
  for (let side of [-1, 1]) {
    const x = (side * (w / 2 + bay)) / 2,
      span = w / 2 - bay;
    obstacle(x, 0, span, 4.3);
    box(x, 0, 0, span, 0.35, 4.52, 0xbeb8ac);
    box(x, 0.35, 0, span - 0.3, h - 0.4, 1.8, 0x452c24);
    for (let a of [0, PI])
      at(x, 0, a, () => {
        box(0, 0.35, 1.55, span - 0.2, 1.18, 0.95, 0x20453a);
        for (let j = 0; j < 19; j++) {
          const dx = ((j - 9) * (span - 0.45)) / 19;
          box(dx, 0.35, 2.04, 0.105, 1.72, 0.1, jade);
          box(dx, h - 1.98, 1.97, 0.09, 0.92, 0.12, jade);
        }
        for (let yy of [0.22, 1.44, h - 2.44, h - 1.37]) box(0, yy, 2, span, 0.23, 0.34, red);
        box(0, h - 1.1, 1.82, span, 1.34, 0.27, cream);
        // Bronze figures behind the fine protective lattice.
        const bronze = 0x896041;
        for (let k of [-1, 1]) {
          pole(k * 0.36, 1.65, 1.43, 0.24, 0.86, bronze, 8, 0.32);
          pole(k * 0.68, 2.62, 1.52, 0.19, 0.81, bronze, 8, 0.27);
          pole(k * 0.68, 3.37, 1.52, 0.16, 0.21, 0xb58753);
        }
        pole(0, 2.16, 1.43, 0.86, 0.63, bronze, 10, 0.54);
        pole(0, 2.79, 1.43, 0.48, 0.68, bronze, 10, 0.67);
        pole(0, 3.43, 1.43, 0.35, 0.54, 0xab7a4c, 10, 0.38);
        pole(0, 3.9, 1.43, 0.46, 0.35, bronze, 10, 0.18);
        for (let i = 0; i < 32; i++)
          box(((i - 15.5) * (span - 0.4)) / 32, 1.7, 2.01, 0.019, h - 4.1, 0.019, 0x362320);
        for (let j = 1.8; j < h - 2.4; j += 0.155) box(0, j, 2, span - 0.45, 0.014, 0.023, 0x33211a);
      });
    for (let u of [bay, w / 2])
      for (let v of [-2, 2]) {
        const cx = side * u;
        pole(cx, 0, v, 0.49, 0.24, 0xc2bbb1, 12);
        pole(cx, 0.22, v, 0.37, h - 0.17, scarlet, 20);
        pole(cx, 0.23, v, 0.39, 0.69, dark, 20);
        pole(cx, 0.91, v, 0.396, 0.07, gold, 20);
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
    roof(h + 0.98, w + 5, 10, 2.7);
    roof(h + 5.75, w + 4.5, 10, 4.5);
  } else roof(h + 0.94, 19, 7.7, 3.22, true);
  lantern(large ? 4.7 : 2.24, large ? 1.35 : 1.64, large ? 3.75 : 3.91, large ? '小舟町' : '雷門');
  if (large)
    for (let s of [-1, 1])
      at(s * 2.93, 0, 0, () => {
        pole(0, 4.77, 0, 0.62, 3.12, 0x59463b, 12, 0.62);
        for (let j = 0; j < 9; j++) pole(0, 4.71 + j * 0.4, 0, 0.7, 0.09, gold, 12);
      });
}
function stall(k) {
  const timber = k % 2 ? wood : 0x663321;
  box(0, 0, -3.87, 5, 3.8, 0.18, timber);
  obstacle(0, -3.87, 5, 0.22);
  for (let s of [-1, 1]) {
    box(s * 2.46, 0, -2, 0.09, 3.4, 4, 0xb68b65, 'weathered_brown_planks');
    at(s * 2.38, -2, (-s * PI) / 2, () => wall(0, 0.38, 0, 3.48, 2.39, white, 'shop' + ((k + 6) % 16)));
    obstacle(s * 2.46, -2, 0.13, 4);
    box(s * 2.35, 0, 0, 0.17, 3.55, 0.2, red);
    box(s * 1.62, 0, -0.49, 1.38, 0.87, 0.89, timber);
    obstacle(s * 1.62, -0.49, 1.38, 0.89);
    box(s * 1.62, 0.87, -0.49, 1.43, 0.07, 0.96, 0xdfaa70);
    for (let j = 0; j < 5; j++)
      pole(
        s * (1.08 + j * 0.25),
        0.94,
        -0.24,
        0.104,
        0.18 + (j % 2) * 0.18,
        [cream, gold, red, jade][(k + j) % 4],
        6,
        0.075,
      );
  }
  wall(0, 0.16, -3.76, 4.92, 2.99, white, 'shop' + (k % 16));
  for (let j = 0; j < 3; j++) box(0, 0.55 + j * 0.65, -3.47, 4.85, 0.09, 0.55, timber);
  obstacle(0, -3.45, 4.85, 0.59);
  box(0, 3.14, -1.58, 5, 0.24, 5.85, timber);
  for (let j = -3; j <= 3; j++) box(j * 0.68, 3.02, 0.53, 0.08, 0.14, 1.61, 0x8a4931);
  for (let j = 0; j < 4; j++) box(0, 3.59 + j * 0.29, -1.7, 5, 0.14, 5.8 - 0.63 * j, 0x485463);
  box(0, 2.97, -1.55, 2.3, 0.09, 0.22, cream, 'glow');
  box(0, 3.39, -1.55, 5, 0.22, 6.08, jade);
  for (let j = 0; j < 7; j++)
    box((j - 3) * 0.69, 2.51, 0.16, 0.66, 0.64, 0.04, [red, 0x25354b, jade][k % 3]);
  wall(0, 3.68, 1.27, 4.54, 1.06, white, 'sign' + (k % 16));
  box(0, 3.58, 1.12, 4.78, 1.27, 0.27, wood);
  pole(-1.88, 2.37, 0.84, 0.25, 0.64, k % 2 ? scarlet : cream, 10, 0.25, 'glow');
  at(1.78, 0.87, PI / 2, () => {
    box(0, 3.53, 0, 0.72, 2.12, 0.14, wood);
    for (let j of [0, PI]) at(0, 0, j, () => wall(0, 3.56, 0.08, 0.66, 2.03, white, 'signv' + (k % 16)));
  });
  for (let b of [2.31, 3.01]) pole(-1.88, b, 0.84, 0.2, 0.08, dark);
}
function hall(x, z, a, w, d, h, label) {
  at(x, z, a, () => {
    box(0, 0, 0, w, 1, d, 0xb6ada1);
    obstacle(0, 0, w, d);
    box(0, 1, 0, w - 1, h - 1, d - 3, wood);
    for (let i = -5; i <= 5; i++) {
      box((i * w) / 11, 1, 0, 0.082 * w, h - 1.5, d - 2.65, i % 2 ? cream : 0x3d2927);
      pole((i * w) / 11, 0.94, d * 0.5 - 0.4, w * 0.012, h, red, 12);
    }
    box(0, h - 0.4, 0, w + 0.85, 0.77, d + 1, red);
    box(0, h, 0, w * 0.86, h * 0.72, d * 0.81, wood);
    for (let i = -4; i <= 4; i++) box(i * w * 0.095, h + 0.5, 0, w * 0.079, h * 0.57, d * 0.825, cream);
    roof(h + 0.48, w * 1.38, d * 1.27, h * 0.62);
    roof(h * 1.5, w * 1.18, d * 1.12, h * 0.8);
    for (let j = 0; j < 3; j++) box(0, 1 + j * 0.44, d * 0.5, w, 0.125, 0.15, scarlet);
    for (let j = -16; j <= 16; j++) box((j * w) / 33, 1, d * 0.5, 0.11, 1.28, 0.11, red);
    wall(0, h * 0.52, d * 0.5 + 0.18, w * 0.085, h * 0.52, white, 'sign' + label);
    for (let j = 0; j < 6; j++)
      box(0, 0, d * 0.5 + 0.25 + j * 0.48, w * 0.68, 0.96 - j * 0.15, 0.5, 0xc9c1b4);
    obstacle(0, d * 0.5 + 1.4, w * 0.68, 2.8);
  });
}
function pagoda(x, z) {
  at(x, z, 0.08, () => {
    obstacle(0, 0, 13, 13);
    for (let j = 0; j < 5; j++) {
      const w = 13 - j * 1.13,
        y = 6.7 * j;
      box(0, y, 0, w, 6.8, w, red);
      for (let a = 0; a < 4; a++)
        at(0, 0, (a * PI) / 2, () => {
          for (let i = -2; i <= 2; i++) box((w * i) / 5, y + 0.84, w / 2, w * 0.167, 4, 0.09, cream);
          box(0, y + 0.3, w * 0.58, w * 1.2, 0.17, 0.2, scarlet);
          for (let i = -10; i <= 10; i++) box(w * i * 0.057, y, w * 0.58, 0.09, 1, 0.09, red);
        });
      roof(y + 5.5, w + 8, w + 8, 3.44);
    }
    pole(0, 35, 0, 0.45, 12, gold, 12, 0.11);
    for (let i = 0; i < 10; i++) pole(0, 36 + i * 0.77, 0, 1.25 - i * 0.069, 0.28, gold);
  });
}
function arch(x, z, a, w, label) {
  at(x, z, a, () => {
    const color = label === 'ame' ? red : 0x33454a;
    for (let s of [-1, 1]) {
      pole((s * w) / 2, 0, 0, 0.18, 5.6, color);
      obstacle((s * w) / 2, 0, 0.4, 0.4);
    }
    box(0, 4.2, 0, w + 0.7, 1.58, 0.38, color);
    for (let b of [0, PI])
      at(0, 0, b, () => wall(0, 4.3, 0.2, Math.min(w, 6), 1.36, white, 'sign' + label));
  });
}
function landmarks() {
  combine(() =>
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
          at(s * 11.52, 9 - j * 5, (s * PI) / 2, () => stall(j + (s > 0 ? 5 : 0)));
        for (let j = 0; j < 4; j++) {
          pole(s * (2.36 + j * 1.42), 0, 3.8, 0.12, 0.72, 0xbdb4a5);
          obstacle(s * (2.36 + j * 1.42), 3.8, 0.21, 0.21);
        }
      }
    }),
  );
  for (let n = 0; n < 5; n++)
    combine(() =>
      at(-24.3, -52, 0.076, () => {
        for (let i = n * 10; i < (n + 1) * 10; i++) {
          const z = -16 - 5 * i;
          if ([12, 13, 25, 26, 34, 35, 39, 40].includes(i)) continue;
          for (let s of [-1, 1]) at(s * 3.86, z, (s * PI) / 2, () => stall(i + (s > 0 ? 6 : 1)));
        }
      }),
    );
  combine(() => {
    at(axis(-341), -341, 0.076, () => gate(true));
    hall(8, -453, 0.08, 44, 41, 14, 'temple');
    pagoda(-56, -373);
    floor(3, 0.012, -386, 76, 94, white, 'paving', 7);
    for (let i = 0; i < 9; i++)
      for (let s of [-1, 1]) lamp(axis(-354 - i * 8) + s * 11, -354 - i * 8, true);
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
    // Bell-shaped paper lanterns over the market street.
    for (let j = 0; j < 7; j++)
      at(-1983 - j * 1.36, 135 - j * 9.2, -0.144, () => {
        box(0, 4.47, 0, 8.5, 0.036, 0.044, dark);
        for (let k = -3; k <= 3; k++) {
          pole(k, 3.95, 0, 0.18, 0.46, (k + j) % 2 ? red : cream, 8, 0.18, 'glow');
          pole(k, 4.4, 0, 0.13, 0.085, dark);
        }
      });
    // Memorial stones along the paths in Yanaka.
    const r = random(49);
    for (let j = 0; j < 520; j++) {
      const x = -2305 + r() * 130 - 65,
        z = -1484 - r() * 155;
      if (!clear(x, z, 1) || nearRoad(x, z)) continue;
      const c = j % 2 ? 0x777876 : 0x505655;
      box(x, 0, z, 1.21, 0.35, 0.98, c);
      box(x, 0.35, z, 0.73, 0.28, 0.76, c);
      box(x, 0.63, z, 0.43, 0.63 + r() * 0.52, 0.44, c);
      obstacle(x, z, 1.21, 0.98);
    }
    for (let i = 0; i < 9; i++) for (let s of [-1, 1]) tree(-2302 + s * 5, -1497 - i * 8, 7);
  });
  combine(() => {
    at(-1821, -931, 0.52, () => {
      box(0, 0, 0, 118, 16, 40, 0xcdb99d);
      obstacle(0, 0, 118, 40);
      for (let j = -16; j <= 16; j++) box(j * 3.36, 2, 20.1, 1.85, 11, 0.26, 0x3e4344);
      roof(16, 122, 49, 7);
      box(0, 0, 22, 25, 18, 8, 0xc2ac90);
      for (let j = -2; j <= 2; j++) box(j * 4, 0, 26.2, 2.7, 11, 0.39, 0x37373b);
      roof(18, 34, 26, 7);
      wall(0, 12, 26.3, 17, 3.6, white, 'signmuseum');
    });
    // Stone rim, water jets and benches at the fountain square.
    at(-1951, -692, 0.51, () => {
      for (let s of [-1, 1]) {
        box(s * 12, 0.03, 0, 0.57, 0.42, 49, 0xbfb29e);
        box(0, 0.03, s * 24, 24, 0.42, 0.57, 0xbfb29e);
        for (let i = -4; i <= 4; i++) {
          pole(s * 5, 0.01, 4 * i, 0.23, 1.9 + 0.9 * Math.cos(i), 0xc2e7fa, 8, 0.049);
          pole(s * 5, 0, 4 * i, 0.84, 0.09, 0xa1ddfa, 10, 0.5);
        }
      }
      for (let j = -2; j <= 2; j++) pole(0, 0, 4 * j, 0.32, 4.4 - j * j * 0.46, 0xe0f6ff, 10, 0.025);
    });
    for (let i = 0; i < 8; i++)
      for (let s of [-1, 1])
        at(-1973 + i * 4 + s * 19, -655 - i * 6.95 + s * 11, 0.51, () => {
          if (i % 2 === 0) {
            lamp(0, 0, true);
            box(0, 0.48, 2.6, 0.68, 0.16, 2.1, wood);
            box(0, 0, 2.6, 0.42, 0.5, 1.67, dark);
          } else tree(0, 0, 8);
        });
    for (let i = 0; i < 7; i++)
      for (let s of [-1, 1]) {
        tree(-2039 + i * 5.4 + 18 * s, -578 - i * 9.4 + 10 * s, 8);
        if (i % 2 === 0) lamp(-2039 + i * 5.4 + 13 * s, -578 - i * 9.4 + 7 * s, true);
      }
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
    for (let i = 0; i < 10; i++) at(-1974.6 - i * 0.76, 149 - i * 5.14, PI / 2 - 0.145, () => stall(3 + i));
    for (let i = 0; i < 48; i++)
      at(187 + i * 3.5, -22 - i * 5, 0.61, () => {
        box(3.3, 0, 0, 0.13, 1.23, 0.12, dark);
        for (let j of [0.39, 0.79, 1.16]) box(3.3, j, 0, 0.085, 0.07, 6.18, dark);
        if (i % 3 === 0) {
          tree(-4, 0, 6);
          lamp(-2, 0, true);
          box(-1.88, 0.44, -1.9, 0.62, 0.16, 2.25, wood);
          box(-1.88, 0, -1.9, 0.32, 0.46, 1.89, dark);
        }
      });
  });
}
