// East of the lantern walk. Approximate siting and dimensions in local metres.
// Visual references only (Wikimedia Commons): Sergio Tittarini, Tokyo
// 30877718134 (2016, CC BY 2.0), Joe Mabel, Asakusa - Senso-ji 91
// 15783956405 (2014, CC BY-SA 2.0). Original lotus in place of the statue.
function omizuya() {
  surface('patina', textures.dirty_concrete, 0.45, {
    metalness: 0.32, normalMap: materials.stone.normalMap, normalScale: new T.Vector2(0.24, 0.24),
  });
  lightShader(materials.patina, 'patina');
  surface('basinWater', null, 0.17, {
    metalness: 0.34, normalMap: materials.stone.normalMap, normalScale: new T.Vector2(0.38, 0.27),
  });
  lightShader(materials.basinWater, 'basinWater');
  const foot = 3.2;
  box(0, 0.012, 0, 7.8, 0.048, 7.8, 0x8a8881);
  for (let i = 0; i < 4; i++)
    at(0, 0, i * PI / 2, () => {
      // One corner per side. Leave both the aisles and the four entries open.
      at(foot, foot, 0, () => {
        obstacle(0, 0, 0.84, 0.84);
        box(0, 0.06, 0, 0.84, 0.19, 0.84, 0xbeb8ac);
        box(0, 0.25, 0, 0.72, 0.23, 0.72, 0x505655);
        box(0, 0.48, 0, 0.62, 3.57, 0.62, red);
        for (const y of [0.47, 0.7, 3.31]) {
          box(0, y, 0, 0.652, 0.073, 0.652, dark);
          box(0, y + 0.062, 0, 0.658, 0.018, 0.658, gold);
        }
        for (let j = 0; j < 4; j++)
          at(0, 0, j * PI / 2, () => {
            wall(0, 0.78, 0.314, 0.27, 2.53, 0xd6cbb7);
            for (let k = 0; k < 3; k++) {
              box(0, 3.8 + k * 0.23, 0.31 + k * 0.21, 0.34, 0.25, 0.68, red);
              box(0, 4 + k * 0.23, 0.51 + k * 0.21, 0.79 + k * 0.25, 0.12, 0.26, wood);
            }
          });
      });
      box(0, 3.44, foot, 6.26, 0.29, 0.43, red);
      box(0, 3.73, foot, 5.81, 0.61, 0.24, 0xd6cbb7);
      box(0, 4.34, foot, 6.31, 0.46, 0.45, red);
      box(0, 4.47, 4.05, 8.46, 0.2, 0.25, wood);
      for (let j = -3; j <= 3; j++) box(j * 0.76, 3.73, foot, 0.105, 0.61, 0.32, red);
      // Recess a warm paper light into the underside of each lintel.
      box(0, 3.32, foot, 1.76, 0.13, 0.34, dark);
      box(0, 3.3, foot, 1.62, 0.09, 0.36, white, 'courtPaper');
      luminaire(0, foot, 0.6, 3.22);
      omizuyaEave();
    });
  box(0, 4.77, 0, 6.42, 0.18, 6.42, wood);
  for (let j = -3; j <= 3; j++) {
    box(j * 0.86, 4.65, 0, 0.11, 0.13, 6.4, red);
    box(0, 4.63, j * 0.86, 6.4, 0.15, 0.11, red);
  }
  box(0, 6.93, 0, 1.39, 0.52, 1.39, jade);
  box(0, 7.14, 0, 1.41, 0.13, 1.41, gold);
  box(0, 7.42, 0, 1.55, 0.11, 1.55, jade);
  pole(0, 7.53, 0, 0.21, 0.23, jade, 20, 0.41);
  pole(0, 7.76, 0, 0.41, 0.18, jade, 20, 0.37);
  pole(0, 7.94, 0, 0.37, 0.18, jade, 20, 0.035);
  purificationBasin();
}

function omizuyaEave() {
  // Fold the copper sheets up towards a shared hip. Darken the overlaps.
  const point = (u, t, lift = 0) => {
    const r = 5.5 - 4.94 * t;
    return pos(u * r, 4.85 + 0.53 * u ** 6 * (1 - t) + 0.48 * t + 1.78 * t * t + lift, r);
  };
  for (let i = 0; i < 32; i++) {
    const a = i / 16 - 1, b = a + 1 / 16;
    for (let j = 0; j < 20; j++) {
      const t = j / 20, next = t + 0.05;
      quad(point(a, t), point(b, t), point(b, next, -0.012), point(a, next, -0.012),
        (j + i * 3) % 7 ? 0x9bbfa9 : 0x91b79f, 'patina', 0.21, 0.16, i * 0.21, j * 0.16);
      quad(point(a, next, -0.012), point(b, next, -0.012), point(b, next), point(a, next), 0x334839);
    }
    quad(point(a, 0, -0.22), point(b, 0, -0.22), point(b, 0), point(a, 0), jade);
    // Rafter ends follow the upturn. Keep the underside closed along the hips.
    const back = (u) => pos(u * 3.18, 4.9, 3.18);
    quad(point(a, 0, -0.22), point(b, 0, -0.22), back(b), back(a), 0xbeb5a6);
    const u = (a + b) / 2;
    const tip = (x, y) => pos(u * 5.32 + x, 4.44 + 0.48 * u ** 6 + y, 5.32);
    const root = (x, y) => pos(u * 3.1 + x, 4.56 + y, 3.1);
    for (const x of [-0.064, 0.064])
      quad(tip(x, 0), root(x, 0), root(x, 0.36), tip(x, 0.26), red);
    quad(tip(-0.064, 0), tip(0.064, 0), root(0.064, 0), root(-0.064, 0), red);
    quad(tip(-0.064, 0), tip(0.064, 0), tip(0.064, 0.26), tip(-0.064, 0.26), 0xdbcbaa);
  }
}

function purificationBasin() {
  const rim = [];
  const ring = (i, r, y) => pos(r * Math.sin(i * PI / 8), y, r * Math.cos(i * PI / 8));
  for (let i = 1; i < 16; i += 2) {
    const a = ring(i, 2.03, 0);
    rim.push(a[0], a[2]);
    const course = (r, y, R, Y, tint, key) =>
      quad(ring(i, r, y), ring(i + 2, r, y), ring(i + 2, R, Y), ring(i, R, Y), tint, key);
    course(2.03, 0.06, 2.03, 0.21, 0x505655);
    course(2.03, 0.21, 1.86, 0.27, 0x8a8881);
    course(1.86, 0.27, 1.86, 0.67, 0x777876);
    course(1.86, 0.67, 2, 0.73, 0x505655);
    course(2, 0.73, 2, 0.95, 0x8a8881);
    course(2, 0.95, 1.97, 0.98, 0xbeb8ac);
    course(1.97, 0.98, 1.76, 0.98, 0x777876);
    course(1.76, 0.98, 1.76, 0.89, 0x505655);
    // Use environment gloss here. The pond mirror lies at street elevation.
    course(1.76, 0.926, 0, 0.926, 0x365755, 'basinWater');
  }
  block(rim);
  pole(0, 0.91, 0, 0.76, 0.35, 0x505655, 32, 0.68);
  const bronze = 0x80ad9d;
  pole(0, 1.26, 0, 0.68, 0.35, bronze, 32, 0.9, 'patina');
  pole(0, 1.61, 0, 0.9, 0.035, gold, 32);
  pole(0, 1.645, 0, 0.87, 0.05, bronze, 32, 0.8, 'patina');
  pole(0, 1.695, 0, 0.53, 0.59, bronze, 32, 0.39, 'patina');
  pole(0, 2.285, 0, 0.39, 0.59, bronze, 32, 0, 'patina');
  for (let i = 0; i < 16; i++)
    at(0, 0, i * PI / 8, () => {
      // Stagger two ranks of cupped petals around the closed bud.
      const high = i % 2;
      function petal(j, k) {
        const t = j / 8, u = k / 3, bulge = Math.sin(PI * t);
        const z = 0.38 + 0.39 * t + 0.24 * bulge - high * (0.09 + 0.4 * t);
        return pos(0.297 * u * bulge, 1.66 + (0.77 + high * 0.35) * t,
          z - (0.23 * u * u + 0.04 * Math.abs(u)) * bulge);
      }
      for (let j = 0; j < 8; j++)
        for (let k = -3; k < 3; k++)
          quad(petal(j, k), petal(j, k + 1), petal(j + 1, k + 1), petal(j + 1, k),
            k === 0 || k === -1 ? 0xafd2b5 : bronze, 'patina', 0.12, 0.16, k * 0.12, j * 0.16);
      if (high) return;
      // Turn the section from horizontal to vertical through the lip.
      const profile = [
        [0.66, 1.44, 0.16, 0], [0.88, 1.48, 0.12, 0], [0.9, 1.48, 0.136, 0],
        [0.94, 1.48, 0.136, 0], [0.96, 1.48, 0.1, 0], [1.09, 1.48, 0.082, 0],
        [1.16, 1.45, 0.078, PI / 4], [1.19, 1.38, 0.068, PI / 2],
        [1.19, 1.34, 0.085, PI / 2], [1.19, 1.31, 0.085, PI / 2], [1.19, 1.31, 0, PI / 2],
      ];
      const section = (j, [z, y, r, angle]) => {
        const a = j * PI / 6, d = r * Math.cos(a);
        return pos(r * Math.sin(a), y + d * Math.cos(angle), z + d * Math.sin(angle));
      };
      for (let j = 0; j < 12; j++)
        for (let k = 1; k < profile.length; k++) {
          const a = profile[k - 1], b = profile[k], trim = k === 3 || k === 9;
          quad(section(j, a), section(j + 1, a), section(j + 1, b), section(j, b),
            trim ? 0xc5a063 : bronze, trim ? 'brass' : 'patina', 0.1, 0.12, j / 10, k * 0.12);
        }
      pole(0, 0.92, 1.19, 0.012, 0.4, 0x95c8ce, 8, 0.023, 'window');
      for (const r of [0.078, 0.16, 0.26]) {
        const ripple = (j, d) => pos(Math.sin(j * PI / 10) * (r + d), 0.931 - d * 0.25,
          1.19 + Math.cos(j * PI / 10) * (r + d));
        for (let j = 0; j < 20; j++)
          quad(ripple(j, 0), ripple(j + 1, 0), ripple(j + 1, 0.024), ripple(j, 0.024), 0x547e7c, 'window');
      }
    });
}
