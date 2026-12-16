// Tokyo Skytree (634 m) stands across the Sumida at 35.71014 N, 139.81083 E:
// 1,283 m east and 59 m south of the map origin in the ward's Web Mercator
// metres. A generic broadcast tower: a steel lattice of diagonal tubes and
// ring beams that turns from a triangle on three legs at the foot into a
// circle, open enough to show the concrete core column inside; two glazed
// observation decks; a panelled antenna mast and the spire. The lattice is
// cut out per pixel (alpha to coverage), so it thins to a veil where its
// tubes grow finer than a pixel. At night the lattice glows pale blue from
// lamps inside, the core white, the decks warm, and red lights flash on it.
// Clusters of generic towers stand where the real city around Taitō rises.
const skytreeSite = [1283, 59];
function wardDistricts() {
  // East, south, radius, towers, lowest and highest roof in metres.
  return [
    [-2200, 1550, 380, 9, 70, 150],
    [-2350, 2700, 700, 14, 60, 140],
    [-2750, 3500, 650, 22, 120, 210],
    [1650, 1600, 380, 7, 60, 130],
    [100, 2300, 450, 6, 45, 100],
    [1520, 330, 230, 4, 50, 150],
    [350, -2600, 420, 8, 80, 140],
    [800, -4300, 500, 8, 60, 120],
    [-2500, -2150, 300, 6, 90, 170],
    [-4100, 450, 450, 6, 90, 160],
    [-7300, -2000, 700, 10, 80, 220],
    [-7300, 1900, 800, 16, 150, 240],
    [-1750, 5500, 700, 12, 120, 190],
    [250, 5900, 650, 10, 120, 180],
    [3300, -800, 900, 8, 50, 110],
    [-5200, -3800, 900, 6, 60, 120],
  ];
}
// Keep the generated blocks off the tower's foot, and generated towers out of
// the view of it from the Asakusa bank of the Sumida.
function wardSkylineClear(x, z, h = 0) {
  const [X, Z] = skytreeSite;
  if (Math.hypot(x - X, z - Z) < 75) return true;
  if (h < 45) return false;
  const ax = 150,
    az = -40,
    t = clamp(((x - ax) * (X - ax) + (z - az) * (Z - az)) / ((X - ax) ** 2 + (Z - az) ** 2), 0, 1);
  return Math.hypot(ax + t * (X - ax) - x, az + t * (Z - az) - z) < 110;
}
function wardSkyline(beacons) {
  const [X, Z] = skytreeSite,
    p = [],
    info = [],
    index = [];
  // Equilateral triangle of circumradius 1 at the foot, rounding to a circle.
  const shape = (a, round) => {
    const k = ((((a - PI / 2) % ((2 * PI) / 3)) + (2 * PI) / 3) % ((2 * PI) / 3)) - PI / 3;
    return round + (1 - round) * (0.5 / Math.cos(k));
  };
  // A ring band from (y0, r0) to (y1, r1) of one part (0 lattice, 1 deck
  // glass, 2 deck structure, 3 mast, 4 core).
  const band = (y0, r0, y1, r1, part, rows = 1, segs = 48) => {
    for (let j = 0; j <= rows; j++) {
      const t = j / rows,
        y = y0 + (y1 - y0) * t,
        r = r0 + (r1 - r0) * t,
        round = part === 4 ? 1 : Math.min(1, Math.max(0, y / 300)) ** 0.8;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * 2 * PI,
          R = r * shape(a, round);
        p.push(X + Math.cos(a) * R, y, Z + Math.sin(a) * R);
        info.push(a * r, y, part, a);
      }
    }
    const base = p.length / 3 - (rows + 1) * (segs + 1);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < segs; i++) {
        const v = base + j * (segs + 1) + i,
          w = v + segs + 1;
        index.push(v, w, v + 1, v + 1, w, w + 1);
      }
  };
  const shaft = (y) => 14 + 25.3 * (1 - y / 338) ** 1.5;
  for (let j = 0; j < 26; j++) band((j * 338) / 26, shaft((j * 338) / 26), ((j + 1) * 338) / 26, shaft(((j + 1) * 338) / 26), 0);
  // The core column, seen through the lattice.
  band(0, 8.5, 375, 6.5, 4, 6, 24);
  band(375, 6.5, 375, 0, 2, 1, 24);
  // The main deck: three glazed floors under a roof, on a structure ring.
  band(338, 14, 338, 20.5, 2);
  band(338, 20.5, 343, 21.5, 2);
  band(343, 21.5, 353, 22, 1, 3);
  band(353, 22, 356.5, 20.5, 2);
  band(356.5, 20.5, 356.5, 10.5, 2);
  band(356.5, 10.5, 443, 9, 0, 8);
  // The upper deck: a sloping glass gallery.
  band(443, 9, 443, 12.4, 2);
  band(443, 12.4, 451, 13.4, 1, 2);
  band(451, 13.4, 452, 13.4, 2);
  band(452, 13.4, 452, 8.5, 2);
  band(452, 8.5, 497, 6, 0, 4);
  // The antenna mast: panels on a frame, a gallery, then the spire.
  band(497, 6, 497, 4, 2);
  band(497, 4, 560, 3.3, 3, 6, 24);
  band(560, 3.3, 561, 4.1, 2, 1, 24);
  band(561, 4.1, 562, 3.1, 2, 1, 24);
  band(562, 3.1, 625, 2.4, 3, 6, 24);
  band(625, 2.4, 625, 1.3, 3, 1, 24);
  band(625, 1.4, 634, 0.25, 3, 2, 24);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('towerInfo', new T.Float32BufferAttribute(info, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const mat = new T.MeshStandardMaterial({ color: 0xd8e0e6, roughness: 0.52, metalness: 0.3, side: T.DoubleSide, alphaToCoverage: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.farWindows = farUniforms.farWindows;
    shader.vertexShader =
      'attribute vec4 towerInfo;\nvarying vec4 vTower;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTower = towerInfo;');
    shader.fragmentShader =
      'uniform vec4 farWindows;\nvarying vec4 vTower;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  float part = floor(vTower.z + .5);
  // Diagonal tubes and ring beams: a pixel's share of steel. Below 200 m
  // the three legs stand solid at the corners of the triangle.
  vec2 q = vec2(vTower.x + vTower.y * .55, vTower.x - vTower.y * .55) / 13.;
  vec2 qw = fwidth(q);
  vec2 bars = clamp((abs(fract(q) - .5) * 2. - .8) / max(2. * qw, vec2(1e-4)) + .5, 0., 1.);
  float rw = fwidth(vTower.y / 24.);
  float ring = clamp((abs(fract(vTower.y / 24.) - .5) * 2. - .9) / max(2. * rw, 1e-4) + .5, 0., 1.);
  float corner = abs(mod(vTower.w - ${(PI / 2).toFixed(5)} + ${(PI / 3).toFixed(5)}, ${((2 * PI) / 3).toFixed(5)}) - ${(PI / 3).toFixed(5)});
  float leg = (1. - smoothstep(.03, .05, corner)) * (1. - smoothstep(150., 230., vTower.y));
  float tubes = max(max(max(bars.x, bars.y), ring), leg);
  float sharp = clamp(1.6 - 2. * max(qw.x, qw.y), 0., 1.);
  float steel = part < .5 ? mix(.45, tubes, sharp) : 1.;
  diffuseColor.a = steel;
  diffuseColor.rgb *= part < .5 ? mix(.85, 1.05, tubes) : part < 1.5 ? .12 : part < 2.5 ? 1. : part < 3.5 ? mix(.75, 1., step(.5, fract(vTower.y / 3.5))) : .82;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
  // Deck glass mirrors the sky.
  roughnessFactor = part > .5 && part < 1.5 ? .06 : roughnessFactor;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  float night = farWindows.w;
  float rise = .55 + .45 * smoothstep(0., 600., vTower.y);
  // Deck floors and mullions: bands of warm light at night.
  float floors = step(.18, fract((vTower.y - 343.) / 3.33)) * step(.08, fract(vTower.x / 3.));
  totalEmissiveRadiance += night * (part < .5 ? vec3(.28, .52, 1.) * (.05 + .9 * steel * steel) * rise
    : part < 1.5 ? vec3(2.1, 1.85, 1.5) * 1.6 * floors : part < 2.5 ? vec3(.45, .65, 1.) * .5
    : part < 3.5 ? vec3(.75, .9, 1.) * 1. * rise : vec3(.9, .95, 1.) * .45);`,
        );
  };
  mat.customProgramCacheKey = () => 'skytree';
  const tower = new T.Mesh(g, mat);
  tower.matrixAutoUpdate = false;
  scene.add(tower);
  const group = typeof farGroup === 'function' ? farGroup(X, Z, 'tower') : -1;
  for (const [y, r] of [[160, 24], [260, 18], [357, 21], [452, 13.5], [497, 6.5], [560, 4.2], [625, 2.4], [634.5, 0]])
    for (let k = 0; k < (r ? 3 : 1); k++) beacons.push(X + Math.cos((k * 2 * PI) / 3) * r, y, Z + Math.sin((k * 2 * PI) / 3) * r, group);
}
