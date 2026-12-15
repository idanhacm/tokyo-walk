// A turned brass collar around a recessed wood carving, seen from below.
function gateLanternBase(y, r) {
  const ring = (i, radius, drop) => {
    const a = i * PI / 32;
    return pos(r * radius * Math.sin(a), y - drop, r * radius * Math.cos(a));
  };
  const profile = [
    [0.678, 0.02], [0.678, 0.067, gold], [0.635, 0.099, dark],
    [0.595, 0.11, gold], [0.589, 0.27, wood], [0.615, 0.286, gold],
    [0.615, 0.333, gold], [0.593, 0.355, 0xab6426], [0.539, 0.355, gold],
    [0.53, 0.33, dark], [0.53, 0.177, wood], [0, 0.177, 0x321b16],
  ];
  for (let j = 1; j < profile.length; j++) {
    const a = profile[j - 1], b = profile[j];
    for (let i = 0; i < 64; i++)
      quad(ring(i, ...a), ring(i + 1, ...a), ring(i + 1, ...b), ring(i, ...b), b[2]);
  }
  for (let i = 0; i < 32; i++)
    at(0, 0, i * PI / 16, () => {
      const z = r * 0.59;
      box(0, y - 0.269, z, r * 0.1, 0.153, 0.022, gold);
      wall(0, y - 0.25, z + 0.013, r * 0.082, 0.115, dark);
      for (const s of [-1, 1])
        quad(pos(0, y - 0.246, z + 0.016), pos(s * 0.049, y - 0.192, z + 0.016),
          pos(0, y - 0.138, z + 0.016), pos(0, y - 0.192, z + 0.037), gold);
      pole(0, y - 0.363, r * 0.566, 0, 0.011, dark, 8, 0.016);
    });
  dragonRelief(y - 0.176, r * 0.53);
}

function dragonRelief(y, radius) {
  // Face arriving walkers. Looking up from the south puts north at the bottom of the view.
  // Sweep rounded cuts through the wood. Paths give x, z and half-width
  // in disc radii. Darken the deep grooves where the ridges meet.
  function carve(points, depth, height, tint, mirror = 1, material = 'joinery') {
    const g = buf(material);
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    const path = curve.getPoints(4 * (points.length - 1)), col = color(tint);
    for (const [i, p] of path.entries()) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(i + 1, path.length - 1)];
      const dx = b.x - a.x, dz = b.y - a.y, len = Math.hypot(dx, dz);
      const end = Math.min(1, i / 2, (path.length - 1 - i) / 2);
      for (let j = 0; j <= 6; j++) {
        const angle = (j - 3) * PI / 6, crown = Math.cos(angle);
        const t = Math.sin(angle) * Math.max(0.001, p.z) * radius / len;
        const x = mirror * (p.x * radius - dz * t), z = p.y * radius + dx * t;
        const relief = (depth * Math.min(1, crown * 2) + height * crown) * end;
        const shade = 0.12 + crown ** 2 * (material === 'joinery' ? 2.48 : 1.1);
        const n = g.p.length / 3;
        g.p.push(...pos(x, y - relief, -z));
        g.c.push(col.r * shade, col.g * shade, col.b * shade);
        // Oblique grain keeps the steep edges of the cuts textured.
        g.u.push(x * 0.72 + relief * 0.24, z * 0.72 - relief * 0.43);
        if (i && j) {
          const left = mirror < 0 ? n - 1 : n - 7, right = mirror < 0 ? n - 7 : n - 1;
          g.i.push(n - 8, left, n, n - 8, n, right);
        }
      }
    }
  }

  // A wreath of cloud scrolls behind the horns.
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6, c = Math.cos(a), s = Math.sin(a);
    const curl = [];
    for (let j = 0; j <= 10; j++) {
      const t = j / 10, angle = 7.7 * t, r = 0.225 - 0.21 * t;
      const x = 0.756 - r * Math.cos(angle), z = r * Math.sin(angle);
      curl.push([x * c - z * s, x * s + z * c, 0.074 - 0.065 * t ** 4]);
    }
    carve(curl, 0, 0.047, 0xe7ba8a);
  }
  carve([[0, -0.53, 0], [0, -0.23, 0.39], [0, 0.11, 0.36], [0, 0.41, 0.25], [0, 0.54, 0]], 0.015, 0.083, 0xf3c193);
  for (const s of [-1, 1]) {
    const cut = (path, depth, height, tint = 0xffd19a, key) => carve(path, depth, height, tint, s, key);
    cut([[0.12, -0.2, 0], [0.29, -0.43, 0.077], [0.29, -0.64, 0.052], [0.44, -0.8, 0]], 0.039, 0.044);
    cut([[0.28, -0.47, 0], [0.47, -0.53, 0.04], [0.58, -0.65, 0]], 0.043, 0.035);
    for (let j = 0; j < 5; j++) {
      const v = j * 0.13;
      cut([[0.21, v - 0.25, 0], [0.4, v - 0.16, 0.092], [0.58 - v*0.29, v - 0.22, 0.064],
        [0.71 - v*0.32, v - 0.32, 0]], 0.045, 0.044, j % 2 ? 0xe59464 : 0xf6bf8a);
    }
    // Eyes, arched brows, nostrils and long curling whiskers.
    cut([[0.072, 0.044, 0], [0.194, 0.014, 0.061], [0.31, -0.067, 0]], 0.092, 0.024, 0xfac45c, 'brass');
    cut([[0.19, -0.049, 0], [0.19, 0.016, 0.018], [0.19, 0.063, 0]], 0.115, 0.008, 0x26150e, 'plain');
    cut([[0.02, 0.075, 0], [0.17, -0.055, 0.061], [0.31, -0.12, 0.058], [0.44, -0.33, 0]], 0.103, 0.049);
    cut([[0.07, 0.21, 0], [0.127, 0.197, 0.038], [0.178, 0.23, 0]], 0.153, 0.014, 0x412015, 'plain');
    cut([[0.14, 0.31, 0], [0.38, 0.24, 0.032], [0.62, 0.35, 0.026], [0.79, 0.28, 0.016],
      [0.8, 0.15, 0]], 0.085, 0.022, 0xcf5b35, 'lacquer');
    cut([[0.184, 0.273, 0], [0.166, 0.34, 0.032], [0.15, 0.437, 0]], 0.094, 0.033, 0xc49257, 'plain');
    for (let j = 0; j < 3; j++) {
      const u = j * 0.092;
      cut([[u, 0.37, 0], [u + 0.033, 0.53, 0.055], [u + 0.13, 0.64, 0.036], [u + 0.09, 0.81 - u, 0]], 0.05, 0.049);
    }
  }
  carve([[0, -0.12, 0], [0, 0.09, 0.102], [0, 0.242, 0.224], [0, 0.36, 0]], 0.098, 0.063, 0xffcf99);
  carve([[-0.21, 0.28, 0], [0, 0.357, 0.048], [0.21, 0.28, 0]], 0.079, 0.032, 0x502119);
  carve([[-0.23, 0.31, 0], [0, 0.415, 0.042], [0.23, 0.31, 0]], 0.089, 0.034, 0xf5ae7b);
}
