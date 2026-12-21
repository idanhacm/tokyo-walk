// The fountain square of Ueno Park: a floor of pale decomposed-granite sand
// (masa-do) round a long granite basin, with jets of white water that rise,
// break into spray and fall back into the pool.
//
// The square has its own frame: across the pool (x) and along it (z, south-
// south-west), centred on the pool. parkSquare() builds the floor, the kerb
// and what lies on the sand in the batch of the landmarks; parkFountain()
// adds the jets, one mesh drawn and moved on the GPU on life time.
const parkFrame = { x: -1951, z: -692, a: 0.51 },
  // The basin: water inside |x| < 11.5, |z| < 23.5, a kerb 0.75 m wide round it.
  parkBasin = { w: 11.5, d: 23.5, kerb: 0.75, top: 0.445 },
  parkState = { noise: null, frustum: new T.Frustum(), matrix: new T.Matrix4() };
// The map draws the pool with rounded ends that stand out past the kerb:
// the pool is the kerb's rectangle, so the water, the walk, the crowd and the
// birds keep to the basin (it runs before anything reads the map).
(function parkBasinOutline() {
  const { x, z, a } = parkFrame,
    c = Math.cos(a),
    s = Math.sin(a),
    pool = data.water.find(([outer]) => inside(x, z, outer));
  if (!pool) return;
  const W = parkBasin.w + parkBasin.kerb - 0.05,
    D = parkBasin.d + parkBasin.kerb - 0.05;
  pool[0] = [[-W, -D], [W, -D], [W, D], [-W, D]].flatMap(([u, v]) => [x + c * u - s * v, z + s * u + c * v]);
})();
// Tileable noise for the sand and the spray, in four channels: R grains a
// texel each, G a mottle of a few texels to a tenth of the tile, B broad
// patches, A pebbles (their height).
function parkNoiseTexture() {
  if (parkState.noise) return parkState.noise;
  const N = 256,
    rnd = random(8813),
    px = new Uint8Array(N * N * 4);
  const lattice = (cells) => {
    const lat = new Float32Array(cells * cells);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    return (x, y) => {
      const fx = (x / N) * cells,
        fy = (y / N) * cells,
        ix = Math.floor(fx),
        iy = Math.floor(fy);
      let tx = fx - ix,
        ty = fy - iy;
      tx = tx * tx * (3 - 2 * tx);
      ty = ty * ty * (3 - 2 * ty);
      const i0 = (iy % cells) * cells,
        i1 = ((iy + 1) % cells) * cells,
        j0 = ix % cells,
        j1 = (ix + 1) % cells,
        p = lat[i0 + j0],
        q = lat[i0 + j1],
        r = lat[i1 + j0],
        t = lat[i1 + j1];
      return p + (q - p) * tx + (r - p) * ty + (p - q - r + t) * tx * ty;
    };
  };
  const fbm = (list) => {
    const ls = list.map(([cells, amp]) => [lattice(cells), amp]),
      sum = list.reduce((s, [, amp]) => s + amp, 0);
    return (x, y) => ls.reduce((s, [f, amp]) => s + f(x, y) * amp, 0) / sum;
  };
  const grain = fbm([[256, 0.6], [128, 0.4]]),
    mottle = fbm([[8, 0.35], [16, 0.3], [32, 0.2], [64, 0.15]]),
    broad = fbm([[2, 0.45], [4, 0.35], [8, 0.2]]),
    stretch = (v, k) => Math.min(1, Math.max(0, 0.5 + (v - 0.5) * k));
  const pebbles = new Float32Array(N * N);
  for (let j = 0; j < 210; j++) {
    const cx = rnd() * N,
      cy = rnd() * N,
      r = 1.3 + rnd() * rnd() * 3.6,
      ar = 0.6 + rnd() * 0.4,
      an = rnd() * PI;
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++)
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        const dx = x + 0.5 - cx,
          dy = y + 0.5 - cy,
          u = (dx * Math.cos(an) + dy * Math.sin(an)) / r,
          v = (-dx * Math.sin(an) + dy * Math.cos(an)) / (r * ar),
          d = u * u + v * v;
        if (d >= 1) continue;
        const k = ((y + N) % N) * N + ((x + N) % N);
        pebbles[k] = Math.max(pebbles[k], Math.sqrt(1 - d));
      }
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      px[o] = 255 * stretch(grain(x, y), 1.7);
      px[o + 1] = 255 * stretch(mottle(x, y), 2.2);
      px[o + 2] = 255 * stretch(broad(x, y), 2);
      px[o + 3] = 255 * pebbles[y * N + x];
    }
  const tex = new T.DataTexture(px, N, N, T.RGBAFormat);
  Object.assign(tex, {
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    magFilter: T.LinearFilter,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    anisotropy: 8,
    needsUpdate: true,
  });
  return (parkState.noise = tex);
}
// The sand's own material: a lit ground of the ward (lightShader), with the
// sand drawn in its shader from where each point is.
function parkSandMaterial() {
  if (materials.parkSand) return materials.parkSand;
  surface('parkSand', null, 0.95, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const m = materials.parkSand;
  m.userData.drawLate = true;
  m.userData.noShadow = true;
  lightShader(m, 'parkSand');
  const before = m.onBeforeCompile;
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    parkSandShader(shader);
  };
  m.customProgramCacheKey = () => 'parkSand';
  return m;
}
function parkSandShader(shader) {
  shader.uniforms.parkNoise = { value: parkNoiseTexture() };
  shader.uniforms.parkWet = typeof surfaceWet === 'object' ? surfaceWet : { value: 0 };
  const { x, z, a } = parkFrame,
    c = Math.cos(a).toFixed(5),
    s = Math.sin(a).toFixed(5),
    W = (parkBasin.w + parkBasin.kerb).toFixed(2),
    D = (parkBasin.d + parkBasin.kerb).toFixed(2);
  shader.fragmentShader =
    `uniform sampler2D parkNoise;uniform float parkWet;
vec4 parkHash(vec2 p) {
  vec4 q = fract(p.xyxy * vec4(.1031, .1030, .0973, .1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
// One shoe print in each cell that holds one: the sole and the heel, their
// tread, and the loose sand pushed up round them (rim).
float parkPrint(vec2 p, float cell, float seed, float turn, out float rim) {
  vec2 g = p / cell + seed;
  vec2 id = floor(g), f = fract(g) - .5;
  vec4 h = parkHash(id + seed * 17.);
  rim = 0.;
  if (h.w > .58) return 0.;
  float a = turn + (h.z < .5 ? 0. : 3.1416) + (h.x - .5) * 1.1 + (h.w > .5 ? 1.57 : 0.);
  vec2 q = f * cell - (h.xy - .5) * (cell - .3);
  q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  // Left and right feet mirror their arch.
  q.x *= h.y < .5 ? 1. : -1.;
  float sole = length(vec2((q.x + .008 * smoothstep(-.02, .1, q.y)) / .047, (q.y - .045) / .095));
  float heel = length(vec2(q.x / .04, (q.y + .092) / .044));
  float d = min(sole, heel);
  rim = smoothstep(.92, 1.06, d) * (1. - smoothstep(1.06, 1.45, d));
  float tread = .72 + .28 * smoothstep(-.3, .3, sin(q.y * 210. + (sole < heel ? 0. : 1.6)));
  return (1. - smoothstep(.82, 1., d)) * tread * (.35 + .65 * h.z);
}
` +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
    vec2 sp = site.xz;
    vec2 sd = sp - vec2(${x.toFixed(1)}, ${z.toFixed(1)});
    vec2 sq = vec2(dot(sd, vec2(${c}, ${s})), dot(sd, vec2(-${s}, ${c})));
    float sfw = max(length(fwidth(sp)), 1e-4);
    vec4 sGrain = texture2D(parkNoise, sp * 1.9);
    vec4 sPeb = texture2D(parkNoise, sp * .62 + .37);
    vec4 sMid = texture2D(parkNoise, sp * .11 + .21);
    vec4 sWide = texture2D(parkNoise, sp * .017 + .53);
    float sNear = 1. - smoothstep(.008, .045, sfw);
    // Pale granite sand, a little warmer and darker in broad patches and
    // where it lies thicker; mica and quartz grains in it.
    vec3 sand = mix(vec3(.5, .45, .37), vec3(.41, .36, .29), smoothstep(.25, .8, sWide.b * .65 + sMid.g * .35));
    sand *= .92 + .16 * sMid.b;
    float grit = sGrain.r;
    sand *= mix(1., .8 + .4 * grit, .4 + .6 * sNear);
    sand *= 1. - .35 * smoothstep(.13, .03, grit) * sNear;
    sand *= 1. + .25 * smoothstep(.88, .98, grit) * sNear;
    // Pebbles of grey and white granite and the odd dark one.
    float peb = smoothstep(.05, .45, sPeb.a);
    vec3 pebTone = sand * mix(vec3(1.16, 1.17, 1.2), vec3(.7, .71, .74), smoothstep(.64, .76, sPeb.g));
    pebTone = mix(pebTone, sand * vec3(1.3, 1.3, 1.32), smoothstep(.78, .88, sPeb.b));
    sand = mix(sand, pebTone * (.85 + .2 * sPeb.a), peb * (.4 + .6 * sNear));
    // Shoe prints, three layers of them, more where people walk round the
    // basin; packed smoother and a little darker, loose sand at their rims.
    float sRim = 0., sPrint = 0., sR;
    float busy = .6 + .4 * smoothstep(.3, .7, sMid.g) ;
    if (sNear > 0.) {
      float turn = ${(-a).toFixed(3)};
      sPrint = max(sPrint, parkPrint(sp, .62, .0, turn, sR)); sRim = max(sRim, sR);
      sPrint = max(sPrint, parkPrint(sp, .71, .37, turn + .5, sR)); sRim = max(sRim, sR);
      sPrint = max(sPrint, parkPrint(sp, .83, .71, turn - .4, sR)); sRim = max(sRim, sR);
      sPrint *= busy * sNear;
      sRim *= busy * sNear * (1. - sPrint);
    }
    sand *= (1. - .13 * sPrint) * (1. + .07 * sRim);
    // Seen from afar the prints and pebbles average out to a duller tone.
    sand *= mix(.94, 1., sNear);
    // Gratings over the drains that cross the square north and south of
    // the basin: steel bars in a concrete frame.
    float sDrain = 0., sBars = 0.;
    {
      float dz = abs(abs(sq.y) - 33.5);
      if (dz < .32 && abs(sq.x) < 27.) {
        float frame = smoothstep(.17, .19, dz);
        float bars = smoothstep(.35, .5, abs(fract(sq.x / .033) - .5) * 2.);
        bars = mix(bars, .6, 1. - sNear);
        float rung = 1. - smoothstep(.003, .007, abs(fract(sq.y / .1) - .5) * .1);
        vec3 steel = vec3(.23, .225, .21) * (.8 + .4 * sMid.g);
        vec3 grate = mix(vec3(.03, .028, .026), steel, max(bars, rung));
        vec3 conc = vec3(.4, .39, .37) * (.85 + .2 * sGrain.r);
        sand = mix(grate, conc, frame);
        sDrain = 1. - frame;
        sBars = (1. - frame) * (max(bars, rung) - .5);
      }
    }
    // Damp where the basin splashes its kerb, and in shady patches along
    // the hedges.
    vec2 sk = abs(sq) - vec2(${W}, ${D});
    float kerbDist = length(max(sk, 0.)) + min(max(sk.x, sk.y), 0.);
    float sDamp = (1. - smoothstep(.0, .35 + .5 * sMid.g, kerbDist)) * .8;
    float hedge = (1. - smoothstep(.0, 1.8, abs(abs(sq.x) - 15.7) - .7)) * (1. - smoothstep(24., 27., abs(sq.y)));
    sDamp = max(sDamp, hedge * smoothstep(.45, .7, sMid.g * .6 + sWide.b * .5));
    sDamp *= 1. - sDrain;
    float sWet = max(parkWet, sDamp * .55);
    sand *= mix(1., .62, sWet);
    float sPuddle = parkWet * smoothstep(.7, .8, sWide.b * .7 + sMid.g * .4 - sPrint * .2) * (1. - sDrain);
    sand *= 1. - .45 * sPuddle;
    // Sky occlusion fades away from the lip and machine plinths.
    vec2 foot = vec2(abs(sq.x)-12.9,sq.y-30.);
    float baseDist = length(max(abs(foot)-vec2(.54,.36),0.));
    float binDist = length(foot-vec2(.98,0.))-.24;
    sand *= .66 + .34 * smoothstep(0.,.27,min(kerbDist,min(baseDist,binDist)));
    diffuseColor.rgb *= sand;
    float sHeight = (grit - .5) * .0016 * sNear + sPeb.a * .004 * sNear - sPrint * .007 + sRim * .002 + sBars * .006;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
    roughnessFactor = mix(.97 - .06 * sPrint, .75, sWet * .6);
    roughnessFactor = mix(roughnessFactor, .55, sDrain);
    roughnessFactor = mix(roughnessFactor, .16, sPuddle);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
    {
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
      vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
      float det = dot(sx, r1) * faceDirection;
      vec3 grad = sign(det) * (dFdx(sHeight) * r1 + dFdy(sHeight) * r2);
      normal = normalize(mix(abs(det) * normal - grad, normal * abs(det), sPuddle));
    }`,
      );
}
// The square's furniture of stone and sand, in the batch of the landmarks:
// the sand floor round the basin, the granite kerb with its coping, the
// nozzles in the water, and leaves blown against the kerb.
function parkSquare() {
  parkSandMaterial();
  const { x, z, a } = parkFrame,
    B = parkBasin,
    W = B.w + B.kerb,
    D = B.d + B.kerb,
    r = random(5170);
  at(x, z, a, () => {
    // The floor: a rounded oblong of sand from hedge line to hedge line,
    // with the basin cut out.
    const ring = [],
      X0 = 31,
      Z0 = -50,
      Z1 = 74,
      R = 12;
    const corner = (cx, cz, from) => {
      for (let i = 0; i <= 8; i++) {
        const t = from + (i / 8) * (PI / 2);
        ring.push([cx + R * Math.cos(t), cz + R * Math.sin(t)]);
      }
    };
    corner(X0 - R, Z1 - R, 0);
    corner(-X0 + R, Z1 - R, PI / 2);
    corner(-X0 + R, Z0 + R, PI);
    corner(X0 - R, Z0 + R, (3 * PI) / 2);
    const hole = [[-W, -D], [-W, D], [W, D], [W, -D]];
    horizontal([ring.flatMap(([u, v]) => world(u, v)), hole.flatMap(([u, v]) => world(u, v))], 0, white, 'parkSand', 4);
    // Low granite edging where the sand meets the lawn, open where a path
    // runs on.
    ring.forEach(([u, v], i) => {
      const [U, V] = ring[(i + 1) % ring.length];
      if (Math.hypot(U - u, V - v) < 0.05 || parkOnPath(...world((u + U) / 2, (v + V) / 2))) return;
      segment(u, v, U, V, (len) => box(0, -0.02, 0, len + 0.04, 0.075, 0.12, i % 2 ? 0x898782 : 0x8a8881));
    });
    parkEasel();
    // A pair of blue machines face the south approach, outside the
    // central riding line. The sand shader uses these same footprints.
    for(const side of [-1,1]) at(side*12.9,30,0,()=>{
      obstacle(0,0,1.08,.72);
      drinksMachine(2);
      registerMachine(0,.36).park=true;
      glassFront(1.02,1.86,.348);
      luminaire(0,.72,.4,1.18);
      parkBin(side*.98,0);
    });
    // The kerb: a body of granite blocks under a coping of slabs that
    // overhangs it a little on both sides.
    const body = 0xc9c1b4,
      top = B.top - 0.055;
    for (const s of [-1, 1]) {
      box(s * (B.w + B.kerb / 2), 0, 0, B.kerb, top, 2 * D, body);
      box(0, 0, s * (B.d + B.kerb / 2), 2 * B.w, top, B.kerb, body);
      const slab = (u, v, w, d, k) => box(u, top, v, w, 0.055, d, k % 3 ? 0xbeb8ac : 0xbdb4a5);
      const n = Math.round((2 * D + 0.16) / 1.2),
        l = (2 * D + 0.16) / n;
      for (let k = 0; k < n; k++) slab(s * (B.w + B.kerb / 2), -D - 0.08 + (k + 0.5) * l, B.kerb + 0.16, l - 0.008, k);
      const m = Math.round((2 * B.w - 0.08) / 1.2),
        e = (2 * B.w - 0.08) / m;
      for (let k = 0; k < m; k++) slab(-B.w + 0.04 + (k + 0.5) * e, s * (B.d + B.kerb / 2), e - 0.008, B.kerb + 0.16, k);
      // Dark and slick where the water laps the inner face.
      at(s * (B.w - 0.004), 0, s * PI / 2, () => wall(0, 0.003, 0, 2 * B.d, 0.075, 0x505655));
      at(0, s * (B.d - 0.004), s > 0 ? PI : 0, () => wall(0, 0.003, 0, 2 * B.w, 0.075, 0x505655));
    }
    // Low hoops keep the walkers off the hedge rows either side of the
    // basin.
    for (const s of [-1, 1]) {
      parkHoops(s * 14.72, -24.2, s * 14.72, -0.6);
      parkHoops(s * 14.72, 0.6, s * 14.72, 24.2);
    }
    // Nozzles in the water: a ring of bronze round each jet.
    for (const [u, v, h] of parkJets()) {
      const big = h > 3.5;
      pole(u, -0.03, v, big ? 0.11 : 0.06, big ? 0.07 : 0.05, dark, 8, big ? 0.08 : 0.045);
    }
    // Leaves blown against the kerb and into the corners.
    const leaves = buf('foliage');
    if (!leaves.n) leaves.n = [];
    const tint = color(0xf0e6d8);
    let lift = 0.012;
    const lay = (u, v, size) => {
      const [px, pz] = world(u, v),
        t = r() * 2 * PI,
        cs = (Math.cos(t) * size) / 2,
        sn = (Math.sin(t) * size) / 2,
        n0 = leaves.p.length / 3,
        cx = (twigCells.brownFallen % 4) + 4,
        u0 = cx / 4 + 0.003,
        u1 = (cx + 1) / 4 - 0.003,
        lit = 0.75 + 0.35 * r();
      lift = lift > 0.02 ? 0.012 : lift + 0.0006;
      leaves.p.push(px - cs + sn, lift, pz - sn - cs, px + cs + sn, lift, pz + sn - cs, px + cs - sn, lift, pz + sn + cs, px - cs - sn, lift, pz - sn + cs);
      for (let k = 0; k < 4; k++) {
        leaves.n.push(0, 1, 0);
        leaves.c.push(tint.r * lit, tint.g * lit, tint.b * lit);
      }
      leaves.u.push(u0, 0.997, u1, 0.997, u1, 0.503, u0, 0.503);
      leaves.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
    };
    if (typeof twigCells === 'object') {
      // The breeze is from the south-south-east: more on the kerb's lee.
      for (let k = 0; k < 32; k++) {
        const side = r() < 0.6 ? 1 : -1,
          along = r() < 0.65;
        const u = along ? side * (W + 0.05 + r() * r() * 0.5) : (r() * 2 - 1) * W,
          v = along ? (r() * 2 - 1) * D : -side * (D + 0.05 + r() * r() * 0.5);
        lay(u, v, 0.55 + 0.4 * r());
      }
      for (let k = 0; k < 90; k++) {
        const s = r() < 0.5 ? 1 : -1;
        lay(s * (15.7 + (r() < 0.5 ? -1 : 1) * (0.75 + r() * r() * 0.6)), (r() * 2 - 1) * 24, 0.5 + 0.45 * r());
      }
    }
  });
  const c = Math.cos(a),
    s = Math.sin(a);
  parkFountain(parkJets().map(([u, v, h]) => [x + c * u - s * v, z + s * u + c * v, h]), [x, z, 27], [-s, c]);
}
// A park bench along z at (x, z): wooden slats on two granite legs, its seat
// at the height the crowd sits it (people-places.js), split in two by an
// armrest.
function parkBench(...args) {
  return cityPart('Bench', () => drawParkBench(...args));
}
function drawParkBench(x, z) {
  for (const e of [-0.78, 0.78]) {
    box(x, 0, z + e, 0.56, 0.28, 0.2, 0x8a8881);
    box(x, 0.28, z + e, 0.64, 0.05, 0.12, dark);
  }
  for (let k = -2; k <= 2; k++) box(x + k * 0.128, 0.33, z, 0.108, 0.12, 2.1, wood);
  box(x, 0.45, z, 0.4, 0.17, 0.045, dark);
  box(x, 0.60, z, 0.44, 0.035, 0.07, dark);
}
// A litter bin of green-grey steel with its lid.
function parkBin(...args) {
  return cityPart('Bin', () => drawParkBin(...args));
}
function drawParkBin(x, z) {
  streetObjects.bins.push(streetObject(x,z));
  pole(x,.59,z,.243,.064,0x3b8697,10);
  pole(x, 0, z, 0.24, 0.76, 0x34403a, 10);
  pole(x, 0.76, z, 0.265, 0.07, 0x4c5852, 10, 0.2);
  pole(x,.83,z,.113,.012,0x9daea9,20);
  pole(x,.842,z,.089,.002,0x13191c,20);
  obstacle(x, z, 0.5, 0.5);
}
// A low fence of steel hoops overlapping by half, as round Tokyo's lawns and
// beds, from (x0, z0) to (x1, z1) in the frame.
function parkHoops(x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0),
    n = Math.max(1, Math.round((len - 0.9) / 0.45)),
    step = (len - 0.9) / n,
    tint = 0x3c4a44;
  segment(x0, z0, x1, z1, () => {
    for (let k = 0; k <= n; k++) {
      const c = -len / 2 + 0.45 + k * step,
        pts = [];
      for (let j = 0; j <= 8; j++) {
        const t = (j / 8) * PI;
        pts.push([c - 0.45 * Math.cos(t), 0.38 * Math.sin(t) + 0.01]);
      }
      for (let j = 0; j < 8; j++) {
        const [a, ay] = pts[j],
          [b, by] = pts[j + 1],
          l = Math.hypot(b - a, by - ay),
          nx = (-(by - ay) / l) * 0.012,
          ny = ((b - a) / l) * 0.012;
        quad(pos(a, ay, -0.012), pos(b, by, -0.012), pos(b, by, 0.012), pos(a, ay, 0.012), tint);
        quad(pos(a - nx, ay - ny, 0), pos(b - nx, by - ny, 0), pos(b + nx, by + ny, 0), pos(a + nx, ay + ny, 0), tint);
      }
    }
  });
}
// Whether a point of the square lies on one of the park's paths, as they are
// drawn (1.6 times their width, src/city.js road()).
function parkOnPath(x, z) {
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const [p, q, u, v, k] of sectors.get(hash(x + i * size, z + j * size, size))?.roads || []) {
        if (!pavedPath(p, q)) continue;
        const t = clamp(((x - p) * (u - p) + (z - q) * (v - q)) / ((p - u) ** 2 + (q - v) ** 2), 0, 1);
        if (Math.hypot(p + t * (u - p) - x, q + t * (v - q) - z) < widths[k] * 0.8 + 0.4) return true;
      }
  return false;
}
// The jets in the square's frame: [x, z, height]. A row of five tall ones
// down the middle, rows of nine lower ones either side.
function parkJets() {
  const jets = [];
  for (let j = -2; j <= 2; j++) jets.push([0, 4 * j, 4.4 - j * j * 0.46]);
  for (const s of [-1, 1]) for (let i = -4; i <= 4; i++) jets.push([s * 5, 4 * i, 1.9 + 0.9 * Math.cos(i)]);
  return jets;
}
// Jets of a pool ([x, z, height] on the map): per jet a rising column, the
// bell of water falling back round it, the spray at its crown, the ring
// where it lands, a veil of mist and thrown drops, all camera-facing cards
// placed on the GPU on life time. round: [x, z, radius] holding them all;
// front: the way the pool is mostly seen from, so that the nearer jets draw
// over the farther.
function parkFountain(list, round, front) {
  const drops = 6,
    perJet = 5 + drops,
    jets = list.slice().sort((p, q) => (p[0] - q[0]) * front[0] + (p[1] - q[1]) * front[1]),
    count = jets.length * perJet,
    position = new Float32Array(count * 12),
    corner = new Float32Array(count * 8),
    seed = new Float32Array(count * 16),
    spot = new Float32Array(count * 16),
    shape = new Float32Array(count * 8),
    index = new Uint16Array(count * 6),
    rnd = random(733);
  let k = 0;
  // Mist and landing rings of every jet first, then the water of each.
  const order = [];
  for (const kind of [4, 3]) jets.forEach((j, n) => order.push([j, n, kind]));
  jets.forEach((j, n) => {
    for (const kind of [1, 0, 2]) order.push([j, n, kind]);
    for (let d = 0; d < drops; d++) order.push([j, n, 5]);
  });
  for (const [[jx, jz, h], n, kind] of order) {
    const sd = [rnd(), rnd(), rnd(), n / jets.length],
      big = h > 3.5;
    for (let q = 0; q < 4; q++) {
      const v = k * 4 + q;
      position.set([jx, 0, jz], v * 3);
      corner.set([[-1, -1], [1, -1], [1, 1], [-1, 1]][q], v * 2);
      seed.set(sd, v * 4);
      spot.set([jx, 0.003, jz, kind], v * 4);
      shape.set([h, big ? 0.1 : 0.045], v * 2);
    }
    index.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
    k++;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(position, 3));
  g.setAttribute('corner', new T.BufferAttribute(corner, 2));
  g.setAttribute('seed', new T.BufferAttribute(seed, 4));
  g.setAttribute('spot', new T.BufferAttribute(spot, 4));
  g.setAttribute('jet', new T.BufferAttribute(shape, 2));
  g.setIndex(new T.BufferAttribute(index, 1));
  g.boundingSphere = new T.Sphere(new T.Vector3(round[0], 2.5, round[1]), round[2]);
  const uniforms = {
    jetTime: lifeTime,
    windTime: lifeTime,
    parkNoise: { value: parkNoiseTexture() },
    sunLight: { value: new T.Color() },
    skyLight: { value: new T.Color() },
    groundLight: { value: new T.Color() },
    lampPower: localLighting.amount,
    streetCenter: localLighting.center,
    streetField: localLighting.field,
    hazeToward: { value: skyHaze.toward },
    hazeSun: { value: skyHaze.sun },
    hazeDome: { value: skyHaze.dome },
    fogColor: { value: scene.fog.color },
    fogDensity: { value: 0 },
  };
  const m = new T.ShaderMaterial({
    name: 'FountainJets',
    uniforms,
    vertexShader: parkJetsVertex(),
    fragmentShader: parkJetsFragment,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    side: T.DoubleSide,
    fog: false,
  });
  const mesh = new T.Mesh(g, m);
  mesh.name = 'fountain jets';
  mesh.onBeforeRender = () => {
    uniforms.sunLight.value.copy(sun.color).multiplyScalar(sun.intensity);
    uniforms.skyLight.value.copy(ambient.color).multiplyScalar(ambient.intensity);
    uniforms.groundLight.value.copy(ambient.groundColor).multiplyScalar(ambient.intensity);
    uniforms.fogDensity.value = scene.fog.density;
  };
  // In the pool's reflection too.
  mesh.layers.enable(1);
  scene.add(mesh);
  lifeMovers.push({ move: () => parkJetsSeen(mesh) });
}
// Whether the jets are near enough and in view to show their motion.
function parkJetsSeen(m) {
  if (!m.visible) return false;
  const sphere = m.geometry.boundingSphere;
  if (sphere.distanceToPoint(camera.position) > 240) return false;
  parkState.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  parkState.frustum.setFromProjectionMatrix(parkState.matrix);
  return parkState.frustum.intersectsSphere(sphere);
}
// Built with the jets (wind.js comes later in the build).
function parkJetsVertex() {
  return `
uniform float jetTime;
uniform vec3 sunLight, skyLight, groundLight;
uniform float lampPower;
uniform vec2 streetCenter;
uniform sampler2D streetField;
uniform vec4 hazeToward, hazeSun, hazeDome;
uniform vec3 fogColor;
uniform float fogDensity;
attribute vec2 corner, jet;
attribute vec4 seed, spot;
varying vec2 vUv;
varying vec4 vKind, vLit, vHaze;
varying vec3 vAmb, vSunIn;
${windGlsl}
${skyHazeColor}
void main() {
  float t = jetTime, kind = spot.w, H = jet.x, r0 = jet.y;
  vec3 eye = cameraPosition, B = spot.xyz, W;
  vec3 toEye = eye - B;
  // Cards that stand upright face the camera round the vertical.
  vec3 side = normalize(vec3(toEye.z, 0., -toEye.x) + 1e-5);
  vec3 up = vec3(0., 1., 0.);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  // Each jet surges a little at its own pace; the breeze leans the spray.
  float phase = seed.w * 37.;
  float h = H * (1. + .05 * sin(t * .83 + phase) + .025 * sin(t * 2.9 + phase * 1.7));
  float R = .16 + .2 * sqrt(h) + r0 * 2.;
  float gust = windGust(B.xz, t) * min(1., t * .4);
  vec2 drift = windDir * (.12 + .3 * gust);
  float alpha = 1., spec = 0.;
  vec2 uv = corner;
  if (kind < .5) {
    // The column, from the nozzle to the top, widening as it slows.
    float v = corner.y * .5 + .5;
    float y = v * h * 1.03;
    float w = r0 * (1. + 3. * v * v * v) + .012;
    W = B + side * corner.x * w + up * y;
    W.xz += drift * v * v * h * .05;
    uv = vec2(corner.x, v);
  } else if (kind < 1.5) {
    // The bell of falling water: narrow at the crown, wide at the pool.
    float v = corner.y * .5 + .5;
    float y = v * h * .98;
    float w = mix(R, r0 * 3. + .06, pow(v, 1.6));
    W = B + side * corner.x * w + up * y;
    W.xz += drift * (1. - v) * h * .12;
    uv = vec2(corner.x, v);
  } else if (kind < 2.5) {
    // The crown, where the column breaks into spray.
    float size = .16 + .14 * sqrt(h) + r0 * 2.;
    W = B + up * (h * .98) + (right * corner.x + camUp * corner.y * .8) * size;
    W.xz += drift * h * .05;
    uv = corner;
  } else if (kind < 3.5) {
    // The ring where the water lands, lying on the pool.
    float size = R + .5;
    W = B + vec3(corner.x * size, .015, corner.y * size);
    uv = corner * size;
    alpha = size;
  } else if (kind < 4.5) {
    // A veil of mist over the landing, drifting downwind.
    float size = R * 1.3 + .45;
    W = B + side * corner.x * size + up * (corner.y * .5 + .5) * (.35 + .22 * h);
    W.xz += drift * (corner.y * .5 + .5) * 1.2;
    uv = corner;
  } else {
    // A drop thrown from the crown, out and down to the pool.
    float fall = sqrt(2. * h / 9.8) * 1.15;
    float age = fract(t / fall + seed.x);
    float a = seed.y * 6.2832;
    vec2 dir = vec2(cos(a), sin(a));
    float reach = R * (.7 + .7 * seed.z);
    float y = h * .95 * (1. - age * age) + .05;
    W = B + vec3(dir.x, 0., dir.y) * reach * age + up * y;
    W.xz += drift * age * age * h * .15;
    float size = .022 + .02 * seed.z;
    W += side * corner.x * size + up * corner.y * size * (1. + 3. * age);
    alpha = smoothstep(0., .08, age) * (1. - smoothstep(.85, 1., age));
    uv = corner;
  }
  vUv = uv;
  vKind = vec4(kind, seed.x, seed.y, h);
  // Light: the sun scattered on toward the eye, strongly forward in water
  // spray; the sky above and the ground below; the lamps of the square.
  vec3 toward = normalize(eye - W);
  vec3 L = hazeSun.xyz;
  vSunIn = vec3(dot(L, side), L.y, dot(L, toward));
  float mu = dot(-toward, L);
  float forward = .5 + 2.8 * pow(max(mu, 0.), 8.) + .5 * pow(max(mu, 0.), 2.);
  vec3 albedo = vec3(.86, .89, .92);
  vLit = vec4(albedo * sunLight * forward / 3.14159, alpha);
  vAmb = albedo * (skyLight * .85 + groundLight * .4) * 1.2 / 3.14159;
  // Submerged lights scatter through the jets and mist. The same
  // vertex colours reach the mirrored camera beneath the pool.
  float uplight = smoothstep(.4, 1.5, lampPower) / (1. + .29 * max(W.y, 0.));
  vAmb += mix(vec3(.18,.83,1.52), vec3(1.38,.6,.22), smoothstep(2.8,4.,H)) * uplight;
  vec2 fuv = (W.xz - streetCenter) / 96. + .5;
  float nearField = 1. - smoothstep(24., 35., distance(W.xz, eye.xz));
  if (lampPower > 0. && nearField > 0.) vAmb += albedo * vec3(1., .49, .18) * lampPower * .88 * nearField * textureLod(streetField, clamp(fuv, 0., 1.), 0.).g * exp(-abs(W.y - 2.5) * .38);
  vec3 rel = W - eye;
  float dist = length(rel), scale = max(hazeToward.w, 1.), k = rel.y / scale;
  float shape = abs(k) > 1e-3 ? (1. - exp(-k)) / k : 1. - .5 * k;
  float fade = 1. - exp(-fogDensity * dist * shape * exp(-max(eye.y, 0.) / scale));
  vHaze = vec4(hazeSky(rel / max(dist, 1e-4), fogColor), fade);
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.);
  if (distance(eye, B) > 420.) gl_Position = vec4(0., 0., 2., 1.);
}`;
}
const parkJetsFragment = `
uniform float jetTime;
uniform sampler2D parkNoise;
varying vec2 vUv;
varying vec4 vKind, vLit, vHaze;
varying vec3 vAmb, vSunIn;
void main() {
  float t = jetTime, kind = vKind.x, h = vKind.w;
  vec2 q = vUv;
  float dens, lit = 1.;
  vec2 o = vec2(vKind.y, vKind.z) * 7.;
  if (kind < .5) {
    // A rope of white water: dense in the core, torn at its edges, rising.
    float across = abs(q.x);
    float n = texture2D(parkNoise, vec2(q.x * .09, q.y * h * .11 - t * .55) + o).g;
    float f = texture2D(parkNoise, vec2(q.x * .21, q.y * h * .37 - t * 1.6) + o).r;
    float edge = 1. - smoothstep(.45 + .35 * n, 1., across);
    dens = edge * (.75 + .45 * f);
    // It breaks up towards the top.
    dens *= 1. - smoothstep(.62, 1., q.y + (n - .5) * .5);
    dens *= smoothstep(0., .04, q.y);
    // Rounded: the side towards the sun brighter.
    lit = .55 + .45 * clamp(q.x * vSunIn.x * 1.5 + .5 + vSunIn.y * .3, 0., 1.);
  } else if (kind < 1.5) {
    // Falling drops drawn out into streaks, thickest at the bell's edges.
    float across = abs(q.x);
    float shell = mix(.22, 1., pow(across, 2.5)) * (1. - smoothstep(.86, 1., across));
    float s1 = texture2D(parkNoise, vec2(q.x * .19, q.y * h * .05 + t * .38) + o).r;
    float s2 = texture2D(parkNoise, vec2(q.x * .37 + .5, q.y * h * .09 + t * .61) + o).r;
    float streak = smoothstep(.42, .8, s1) + .7 * smoothstep(.5, .88, s2);
    dens = shell * streak * .8;
    dens *= 1. - smoothstep(.8, 1., q.y);
    dens *= .4 + .6 * smoothstep(0., .25, q.y);
    lit = .75 + .25 * (vSunIn.y * .5 + .5);
  } else if (kind < 2.5) {
    // Spray at the crown, billowing.
    float r2 = dot(q, q);
    float n = texture2D(parkNoise, q * .08 + o + vec2(0., t * .07)).g;
    float f = texture2D(parkNoise, q * .2 + o - vec2(t * .05, t * .11)).r;
    dens = max(0., 1. - r2) * smoothstep(.25, .75, n * .8 + f * .4 + (1. - r2) * .3 - .2) * .85;
    lit = .8 + .2 * clamp(dot(normalize(vec3(q, .6)), vec3(vSunIn.x, vSunIn.y, .3)), 0., 1.);
  } else if (kind < 3.5) {
    // Foam where the bell lands, a boil round the nozzle, ripples running out.
    float size = vLit.a;
    float r = length(q);
    float R = size - .5;
    float ang = atan(q.y, q.x);
    float n = texture2D(parkNoise, vec2(ang * .16, r * .2 - t * .09) + o).g;
    float f = texture2D(parkNoise, q * .35 + o + t * .05).r;
    float ring = exp(-pow((r - R * (.85 + .25 * n)) / (.16 + .16 * n), 2.));
    float boil = exp(-pow(r / (.22 + .04 * h), 2.));
    float rip = (.5 + .5 * sin((r - t * .7) * 26. + n * 4.)) * smoothstep(R * .4, R, r) * (1. - smoothstep(R, size, r));
    float foam = smoothstep(.35, .75, f * .7 + n * .5);
    dens = (ring * (.25 + .75 * foam) + boil * (.55 + .45 * foam) + rip * .07) * (1. - smoothstep(size - .25, size, r)) * .85;
    lit = .9;
  } else if (kind < 4.5) {
    // Fine mist, thin and soft.
    float r2 = dot(q * vec2(1., 1.4), q * vec2(1., 1.4));
    float n = texture2D(parkNoise, q * .1 + o + vec2(t * .03, 0.)).g;
    dens = max(0., 1. - r2) * (.5 + .5 * n) * .22 * (1. - smoothstep(.2, 1., q.y));
    lit = .85;
  } else {
    // A drop, a bright point.
    dens = max(0., 1. - dot(q, q)) * .9;
    lit = 1.15;
  }
  vec4 col = vec4((vLit.rgb * lit + vAmb * (.75 + .25 * lit)) * 1.15, clamp(dens, 0., 1.) * (kind > 2.5 && kind < 3.5 ? 1. : vLit.a));
  col.rgb = mix(col.rgb, vHaze.rgb, vHaze.a);
  gl_FragColor = col;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
}`;
