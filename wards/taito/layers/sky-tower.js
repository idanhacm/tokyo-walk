// Tokyo Skytree (634 m) stands across the Sumida at 35.71014 N, 139.81083 E:
// 1,283 m east and 59 m south of the map origin in the ward's Web Mercator
// metres. A low-poly silhouette: a lattice shaft that turns from a triangle at
// the foot into a circle, two observation decks, the antenna mast and spire.
// At night the lattice glows pale blue and the decks are lit. Clusters of
// generic towers stand where the real city around Taitō rises.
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
    index = [],
    segs = 48;
  // Equilateral triangle of circumradius 1 at the foot, rounding to a circle.
  const shape = (a, round) => {
    const k = ((((a - PI / 2) % ((2 * PI) / 3)) + (2 * PI) / 3) % ((2 * PI) / 3)) - PI / 3;
    return round + (1 - round) * (0.5 / Math.cos(k));
  };
  const band = (y0, r0, y1, r1, part, rows = 1) => {
    for (let j = 0; j <= rows; j++) {
      const t = j / rows,
        y = y0 + (y1 - y0) * t,
        r = r0 + (r1 - r0) * t,
        round = Math.min(1, Math.max(0, y / 300)) ** 0.8;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * 2 * PI,
          R = r * shape(a, round);
        p.push(X + Math.cos(a) * R, y, Z + Math.sin(a) * R);
        info.push(a * r, y, part);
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
  for (let j = 0; j < 13; j++) band((j * 338) / 13, shaft((j * 338) / 13), ((j + 1) * 338) / 13, shaft(((j + 1) * 338) / 13), 0);
  band(338, 14, 338, 20.5, 2);
  band(338, 20.5, 343, 21.5, 2);
  band(343, 21.5, 353, 22, 1);
  band(353, 22, 356.5, 20.5, 2);
  band(356.5, 20.5, 356.5, 10.5, 2);
  band(356.5, 10.5, 443, 9, 0, 4);
  band(443, 9, 443, 13, 2);
  band(443, 13, 451, 13.4, 1);
  band(451, 13.4, 451, 8.5, 2);
  band(451, 8.5, 497, 6, 0, 2);
  band(497, 6, 497, 4, 2);
  band(497, 4, 625, 2.4, 3, 4);
  band(625, 2.4, 625, 1.3, 3);
  band(625, 1.4, 634, 0.25, 3);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('towerInfo', new T.Float32BufferAttribute(info, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const mat = new T.MeshStandardMaterial({ color: 0xd8e0e6, roughness: 0.52, metalness: 0.3 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.farWindows = farUniforms.farWindows;
    shader.vertexShader =
      'attribute vec3 towerInfo;\nvarying vec3 vTower;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTower = towerInfo;');
    shader.fragmentShader =
      'uniform vec4 farWindows;\nvarying vec3 vTower;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  // Diagonal lattice with rings, faded to its average where it is too fine.
  float part = floor(vTower.z + .5);
  vec2 q = vec2(vTower.x + vTower.y * .55, vTower.x - vTower.y * .55) / 13.;
  vec2 qw = fwidth(q);
  vec2 bars = smoothstep(.8 - 2. * qw, .8 + 2. * qw, abs(fract(q) - .5) * 2.);
  float rw = fwidth(vTower.y / 24.);
  float ring = smoothstep(.88 - 2. * rw, .88 + 2. * rw, abs(fract(vTower.y / 24.) - .5) * 2.);
  float steel = part < .5 ? mix(.4, max(max(bars.x, bars.y), ring), clamp(1.6 - 2. * max(qw.x, qw.y), 0., 1.)) : 1.;
  diffuseColor.rgb *= part < .5 ? mix(.5, 1.05, steel) : part < 1.5 ? .16 : 1.;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  float night = farWindows.w;
  float rise = .55 + .45 * smoothstep(0., 600., vTower.y);
  totalEmissiveRadiance += night * (part < .5 ? vec3(.2, .48, 1.) * (.06 + 1.1 * steel * steel) * rise
    : part < 1.5 ? vec3(2.2, 1.95, 1.6) * 2.2 : part < 2.5 ? vec3(.45, .65, 1.) * .7 : vec3(.75, .9, 1.) * 1.1 * rise);`,
        );
  };
  mat.customProgramCacheKey = () => 'skytree';
  const tower = new T.Mesh(g, mat);
  tower.matrixAutoUpdate = false;
  scene.add(tower);
  for (const [y, r] of [[160, 24], [260, 18], [357, 21], [452, 13.5], [497, 6.5], [560, 3.4], [625, 2.4], [634.5, 0]])
    for (let k = 0; k < (r ? 3 : 1); k++) beacons.push(X + Math.cos((k * 2 * PI) / 3) * r, y, Z + Math.sin((k * 2 * PI) / 3) * r, typeof farGroup === 'function' ? farGroup(X, Z, 'tower') : -1);
}
