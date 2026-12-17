// Ground detail painted at load: world-space tone, cracks, repairs, stains and a
// puddle field shared by the roads, pavements, lawns and bare ground. Night
// streets are wet after rain; daylight stays dry and golden hour slightly damp.
const surfaceTextures = {};
const surfaceWet = {
  get value() {
    return [0, 0.3, 1][mode];
  },
};
// Keys whose shaders differ from the shared street program.
const surfaceKeys = new Set(['worn_asphalt', 'paving', 'water', 'lane', 'grass_ground', 'dirty_concrete', 'tactile']);
function surfaceKey(key) {
  return surfaceKeys.has(key);
}
// Tileable value noise with smooth steps, summed over octaves, in 0..1.
function surfaceNoise(size, seed, octaves = 5, base = 4) {
  const rnd = random(seed),
    out = new Float32Array(size * size);
  let amp = 1,
    total = 0;
  for (let o = 0, cells = base; o < octaves; o++, cells *= 2, amp *= 0.55) {
    const lat = new Float32Array(cells * cells);
    for (let i = 0; i < lat.length; i++) lat[i] = rnd();
    const step = cells / size;
    for (let y = 0; y < size; y++) {
      const fy = y * step,
        y0 = Math.floor(fy),
        ty = fy - y0,
        sy = ty * ty * (3 - 2 * ty),
        r0 = (y0 % cells) * cells,
        r1 = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const fx = x * step,
          x0 = Math.floor(fx),
          tx = fx - x0,
          sx = tx * tx * (3 - 2 * tx),
          c0 = x0 % cells,
          c1 = (x0 + 1) % cells,
          a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx,
          b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
        out[y * size + x] += amp * (a + (b - a) * sy);
      }
    }
    total += amp;
  }
  // Stretch the contrast so thresholds in the shaders have room.
  for (let i = 0; i < out.length; i++) out[i] = clamp(0.5 + (out[i] / total - 0.5) * 2.3, 0, 1);
  return out;
}
function dataTexture(bytes, size, format = T.RGBAFormat) {
  const tex = new T.DataTexture(bytes, size, size, format);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
// Asphalt aggregate, painted at load and repeated every 1.5 m (1.5 mm a
// texel): the crushed chips of a dense-graded wearing course, 7 to 13 mm,
// with finer stone in the matrix of bitumen and sand they leave. R: the
// brightness of exposed stone (nothing on the matrix), G: stone cover, B:
// the warmth of the stone times its cover, A: sand. The asphalt shader mixes
// these linearly, so far off the mipmaps settle on the true average tone
// rather than showing the repeat. The normal map comes from the same heights,
// so chips catch the light where they show.
function asphaltGrain() {
  const S = 1024,
    N = S * S,
    rnd = random(5501),
    cover = new Float32Array(N),
    light = new Float32Array(N),
    warm = new Float32Array(N),
    height = new Float32Array(N),
    best = new Float32Array(N),
    layer = new Float32Array(N * 4);
  // Chips on jittered grids, larger first; each pixel shows the chip it lies
  // deepest inside, so touching chips meet along a line, as packed stone does.
  for (const [cell, r0, r1, lift] of [[8, 0.3, 0.56, 1], [4, 0.28, 0.5, 0.55]]) {
    best.fill(1);
    layer.fill(0);
    const n = S / cell;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const cx = (i + 0.15 + 0.7 * rnd()) * cell,
          cy = (j + 0.15 + 0.7 * rnd()) * cell,
          r = (r0 + (r1 - r0) * rnd()) * cell,
          a = rnd() * PI,
          ca = Math.cos(a) / r,
          sa = Math.sin(a) / r,
          squash = 1 / (0.6 + 0.4 * rnd()),
          pick = rnd(),
          // Mostly grey chips, some pale (granite, quartz), some dark
          // (basalt, slag), a few warm sandstone.
          b = pick < 0.2 ? 0.16 + 0.16 * rnd() : pick < 0.75 ? 0.4 + 0.2 * rnd() : 0.65 + 0.3 * rnd(),
          w = rnd() < 0.15 ? 0.75 + 0.2 * rnd() : 0.35 + 0.3 * rnd(),
          top = lift * (0.7 + 0.3 * rnd()),
          R = Math.ceil(r * squash) + 1;
        for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
          const row = ((y + S) % S) * S,
            dy = y + 0.5 - cy;
          for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
            const dx = x + 0.5 - cx,
              // Rotated, flattened and squared off: crushed, not rounded.
              u = Math.abs(dx * ca + dy * sa),
              v = Math.abs(dy * ca - dx * sa) * squash,
              d = 0.55 * Math.max(u, v) + 0.45 * Math.sqrt(u * u + v * v);
            const k = row + ((x + S) % S);
            if (d >= best[k]) continue;
            best[k] = d;
            layer[k * 4] = Math.min(1, (1 - d) / 0.18);
            layer[k * 4 + 1] = b;
            layer[k * 4 + 2] = w;
            layer[k * 4 + 3] = top * Math.min(1, 1.6 * Math.sqrt(1 - d * d));
          }
        }
      }
    // Finer stone shows only in the matrix the chips above leave.
    for (let k = 0; k < N; k++) {
      const own = layer[k * 4],
        c = own * (1 - cover[k]);
      light[k] += c * layer[k * 4 + 1];
      warm[k] += c * layer[k * 4 + 2];
      cover[k] += c;
      height[k] = Math.max(height[k], layer[k * 4 + 3] * own);
    }
  }
  const sand = random(5502),
    bytes = new Uint8Array(N * 4),
    normal = new Uint8Array(N * 4);
  for (let k = 0; k < N; k++) {
    const s = sand();
    height[k] = Math.max(height[k], 0.12 * s);
    bytes[k * 4] = 255 * light[k];
    bytes[k * 4 + 1] = 255 * cover[k];
    bytes[k * 4 + 2] = 255 * warm[k];
    bytes[k * 4 + 3] = 255 * s;
  }
  // Slopes from the heights, about 2 mm of relief over a chip.
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x,
        dx = (height[y * S + ((x + 1) % S)] - height[y * S + ((x + S - 1) % S)]) * 0.9,
        dy = (height[((y + 1) % S) * S + x] - height[((y + S - 1) % S) * S + x]) * 0.9,
        l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      normal[k * 4] = 127.5 - dx * l;
      normal[k * 4 + 1] = 127.5 - dy * l;
      normal[k * 4 + 2] = 127.5 + l;
      normal[k * 4 + 3] = 255;
    }
  const map = dataTexture(bytes, S),
    bumps = dataTexture(normal, S);
  // Software GL pays for every extra tap down a long street: the stone
  // keeps a little sharpness at a glance, the relief need not.
  map.anisotropy = 4;
  bumps.anisotropy = 2;
  // The road's texture coordinates run in 6 m; the shader samples the sheet
  // at four times that, and the normal map follows by its own transform.
  bumps.repeat.set(4, 4);
  return { map, bumps };
}
// R: tone, G: cracks and seams (dark), B: oil drops (dark), A: puddles and stains.
// One texel is 4.7 cm when the sheet spans 48 m.
function groundDetailTexture() {
  const S = 1024,
    small = 256,
    rnd = random(8821),
    tone = surfaceNoise(small, 77, 5, 4),
    pools = surfaceNoise(small, 4243, 5, 4);
  const marks = paint(S, S, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, S, S);
    c.globalCompositeOperation = 'multiply';
    c.lineCap = c.lineJoin = 'round';
    const tiled = (draw) => {
      for (const dx of [-S, 0, S])
        for (const dy of [-S, 0, S]) {
          c.save();
          c.translate(dx, dy);
          draw();
          c.restore();
        }
    };
    // The draws of the world-space repair patches these sheets once had,
    // so the cracks below (which façades sample too) stay where they were.
    for (let n = 0; n < 34; n++) {
      rnd(), rnd(), rnd(), rnd();
      if (rnd() < 0.6) rnd(), rnd();
      else rnd();
      rnd(), rnd();
    }
    // Oil drops in loose clusters, 4 to 30 cm across (blue). The asphalt
    // shader shows them in the lane centres, densest where cars queue.
    const oil = random(8822),
      drop = (x, y, r, v) => {
        c.fillStyle = `rgb(255,255,${v | 0})`;
        for (const dx of x < r ? [0, S] : x > S - r ? [0, -S] : [0])
          for (const dy of y < r ? [0, S] : y > S - r ? [0, -S] : [0]) {
            c.beginPath();
            c.ellipse(x + dx, y + dy, r, r * (0.6 + 0.4 * oil()), oil() * PI, 0, 2 * PI);
            c.fill();
          }
      };
    for (let n = 0; n < 1100; n++) {
      const x = oil() * S,
        y = oil() * S,
        count = 1 + Math.floor(oil() * 6);
      // A faint old stain under some clusters.
      if (oil() < 0.3) drop(x, y, 3 + oil() * 4, 185 + oil() * 40);
      for (let i = 0; i < count; i++) drop(x + (oil() - 0.5) * 14, y + (oil() - 0.5) * 9, 0.6 + oil() * oil() * 2.6, 40 + oil() * 110);
    }
    // Long branching cracks and small crazed clusters.
    const crack = (x, y, a, steps, width, alpha) => {
      const pts = [[x, y]];
      for (let i = 0; i < steps; i++) {
        a += (rnd() - 0.5) * 0.9;
        const s = 3 + rnd() * 6;
        x += Math.cos(a) * s;
        y += Math.sin(a) * s;
        pts.push([x, y]);
        if (rnd() < 0.04) crack(x, y, a + (rnd() < 0.5 ? 1 : -1) * (0.8 + rnd()), steps * 0.3, width * 0.7, alpha);
      }
      const g = 255 - 255 * alpha;
      tiled(() => {
        c.strokeStyle = `rgb(255,${g | 0},255)`;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(...pts[0]);
        for (const p of pts) c.lineTo(...p);
        c.stroke();
      });
    };
    for (let n = 0; n < 120; n++) crack(rnd() * S, rnd() * S, rnd() * 2 * PI, 6 + rnd() * 40, 0.7 + rnd() * 1.1, 0.4 + rnd() * 0.45);
    for (let n = 0; n < 14; n++) {
      const x = rnd() * S,
        y = rnd() * S;
      for (let k = 0; k < 26; k++)
        crack(x + (rnd() - 0.5) * 70, y + (rnd() - 0.5) * 50, rnd() * 2 * PI, 2 + rnd() * 4, 0.7, 0.5);
    }
  }).image;
  const pixels = marks.getContext('2d').getImageData(0, 0, S, S).data,
    bytes = new Uint8Array(S * S * 4),
    up = (field, x, y) => {
      // Bilinear, wrapping, from the coarse noise grid.
      const fx = (x * small) / S,
        fy = (y * small) / S,
        x0 = Math.floor(fx),
        y0 = Math.floor(fy),
        tx = fx - x0,
        ty = fy - y0,
        x1 = (x0 + 1) % small,
        y1 = (y0 + 1) % small,
        a = field[y0 * small + x0] + (field[y0 * small + x1] - field[y0 * small + x0]) * tx,
        b = field[y1 * small + x0] + (field[y1 * small + x1] - field[y1 * small + x0]) * tx;
      return a + (b - a) * ty;
    };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      bytes[i] = 255 * up(tone, x, y);
      bytes[i + 1] = pixels[i + 1];
      bytes[i + 2] = pixels[i + 2];
      bytes[i + 3] = 255 * up(pools, x, y);
    }
  return dataTexture(bytes, S);
}
function prepareSurfaces() {
  surfaceTextures.detail = groundDetailTexture();
  // The asphalt draws its own aggregate: the photographed sheet it was made
  // with is brown and strewn with leaves.
  const grain = asphaltGrain();
  Object.assign(materials.worn_asphalt, { map: grain.map, normalMap: grain.bumps });
  materials.worn_asphalt.normalScale.set(1, 1);
  surfaceTextures.grain = grain.map;
  // Its relief stays, in 6 m repeats, as the coarser texture of the surface.
  surfaceTextures.relief = textures.worn_asphalt_nor_gl_1k;
  surfaceTextures.relief.wrapS = surfaceTextures.relief.wrapT = T.RepeatWrapping;
  if (typeof prepareWater === 'function') prepareWater();
  // Road paint lies a few millimetres above the asphalt; pull it forward in
  // depth too, so wide markings do not flicker with it far down the street.
  Object.assign(materials.lane, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
}
// GLSL shared by the ground shaders: two samples of the detail sheet, one at
// 48 m and one at 397 m on a rotated grid, so neither repeat lines up.
const groundSamples = `
    vec4 gFine = texture2D(groundDetail, site.xz * .0208333);
    vec4 gWide = texture2D(groundDetail, mat2(.8, .6, -.6, .8) * site.xz * .00252);
    float macroTone = gWide.r * 2. - 1.;`;
function surfaceShader(shader, key) {
  if (!surfaceKeys.has(key)) return;
  shader.uniforms.groundDetail = { value: surfaceTextures.detail };
  shader.uniforms.wetness = surfaceWet;
  shader.fragmentShader = 'uniform sampler2D groundDetail;uniform float wetness;\n' + shader.fragmentShader;
  // Every street, pavement and water shader can read these after the colour pass.
  const head = 'float wetAmount = 0., puddleMask = 0.;\n';
  if (key === 'worn_asphalt') asphaltShader(shader, head);
  else if (key === 'paving')
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    ${head}${groundSamples}
    wetAmount = wetness * .8;`,
    );
  else if (key === 'water' && typeof waterShader === 'function') waterShader(shader, head);
  else if (key === 'lane') laneShader(shader);
  else if (key === 'grass_ground') grassShader(shader);
  else if (key === 'dirty_concrete') bareGroundShader(shader);
  else if (key === 'tactile') tactileShader(shader);
}
function asphaltShader(shader, head) {
  shader.uniforms.asphaltRelief = { value: surfaceTextures.relief };
  shader.fragmentShader = 'uniform sampler2D asphaltRelief;\n' + shader.fragmentShader
    // The aggregate sheet (asphaltGrain) repeats every 1.5 m; the road's
    // texture coordinates run in 6 m and carry its lanes (road(), below).
    .replace('#include <map_fragment>', 'vec4 grain = texture2D(map, vMapUv * 4.);')
    .replace(
      '#include <color_fragment>',
      `${head}float trackMask = 0., coverMask = 0., tar = 0., freshFlat = 0., drip = 0., patchFresh = 0., mainRoad = 0., ageC = 0., waitTrack = 0.;
    {
    ${groundSamples}
    // road() stores the width rank in whole multiples of 16 across the road.
    float rank = floor(vMapUv.y / 16. + .5);
    float across = (vMapUv.y - 16. * rank) * 6.;
    float halfW = rank < .5 ? 1.225 : rank < 1.5 ? 2.275 : rank < 2.5 ? 3.825 : rank < 3.5 ? 6.4 : 9.5;
    float laneW = rank < 1.5 ? 2. * halfW : halfW / max(1., rank - 1.);
    float lx = rank < 1.5 ? across : mod(abs(across), laneW) - .5 * laneW;
    float kerb = smoothstep(halfW - 1.2, halfW - .1, abs(across));
    // Main roads are newer and darker; lanes greyer, older and patched.
    mainRoad = step(2.5, rank);
    float lane = 1. - step(1.5, rank);
    // Whole numbers: the hashes below would turn interpolation error into noise.
    float seed = floor(vColor.b + .5);
    // Metres behind the stop line, for traffic heading to the nearer end.
    float queue = across < 0. ? vColor.r : vColor.g;
    float waiting = smoothstep(.2, 1.5, queue) * (1. - smoothstep(9., 22., queue));
    trackMask = exp(-pow((abs(lx) - .78) / .2, 2.)) * (1. - kerb);
    waitTrack = waiting;
    float centre = exp(-lx * lx * 7.) * (1. - kerb);
    float crack = 1. - gFine.g;
    // Each 38 m stretch of a road was resurfaced at its own time: fresh
    // stretches are black, their chips still coated; old ones grey, the
    // binder worn back from pale stone, and crazed. A sealed transverse
    // joint marks where two stretches meet.
    float alongM = vMapUv.x * 6.;
    float stretch = floor(alongM / 38.);
    float ageR = clamp(fract(sin(stretch * 91.17 + rank * 7.31 + seed * 1.93) * 43758.5453) + .3 * lane - .2 * mainRoad, 0., 1.);
    float fresh = 1. - smoothstep(.08, .16, ageR), aged = smoothstep(.66, .8, ageR);
    float jointD = abs(alongM - stretch * 38.);
    float joint = (1. - smoothstep(.03, .08, jointD)) * step(1., stretch);
    crack *= mix(1., .25, fresh) * mix(1., 1.35, aged) * (1. + .3 * lane - .45 * mainRoad);
    freshFlat = fresh * .25;
    // Generic manhole covers in the lane centres: a frame, a gap, a plain rim
    // and a field of diamond studs (no emblem).
    float coverCell = floor(alongM / 23.);
    float coverH = fract(sin(coverCell * 12.9898 + rank * 78.233 + seed * 3.71) * 43758.5453);
    float coverAcross = rank < 1.5 ? (coverH - .5) * .6 : sign(coverH - .5) * min(halfW * .5, laneW * .5);
    vec2 coverD = vec2(alongM - (coverCell + .25 + .5 * fract(coverH * 7.7)) * 23., across - coverAcross);
    float coverR = length(coverD);
    float hasCover = step(coverH, .55);
    // Utility cuts, saw-cut straight and sealed, slightly wavy at the seams:
    // trenches across the road or along a lane, small squares, and squares
    // round some of the covers.
    float pCell = floor(alongM / 14.);
    vec3 ph = fract(sin(vec3(pCell * 1.731 + seed * .917, pCell * 2.393 + rank * 5.1 + seed * .37, pCell * .617 + seed * 1.21)) * vec3(43758.55, 22578.15, 19642.35));
    float often = mix(1., .45, mainRoad) + .35 * lane;
    vec4 box = vec4(1e3, 0., 0., 0.);
    if (ph.x < .2 * often) box = fract(ph.z * 7.) < .45 ? vec4((pCell + .2 + .6 * ph.y) * 14., 0., .28 + .3 * ph.z, halfW + .3)
      : vec4((pCell + .2 + .6 * ph.y) * 14., sign(ph.z - .5) * halfW * .5, .28 + .3 * ph.z, halfW * .5 + .15);
    else if (ph.x < .36 * often) box = vec4((pCell + .5) * 14., (ph.z * 2. - 1.) * max(halfW - .9, .2), 3.5 + 3. * ph.y, .24 + .2 * fract(ph.y * 11.));
    else if (ph.x < .5 * often) box = vec4((pCell + .2 + .6 * ph.y) * 14., (ph.z * 2. - 1.) * max(halfW - 1., .2), .45 + .5 * fract(ph.z * 13.), .4 + .45 * fract(ph.y * 5.));
    vec2 pq = abs(vec2(alongM - box.x, across - box.y)) - box.zw;
    float wavy = (gFine.r - .5) * .05;
    float pd = max(pq.x, pq.y) + wavy;
    float coverSq = max(abs(coverD.x), abs(coverD.y)) - .6 - .25 * fract(coverH * 31.);
    if (hasCover > 0. && fract(coverH * 17.) < .65) pd = min(pd, coverSq + wavy * .6);
    float fw = max(fwidth(alongM), fwidth(across)) + 1e-4;
    float inPatch = 1. - smoothstep(-fw, fw, pd);
    // The seam is sealed with a band of tar a few centimetres wide.
    float seam = (1. - smoothstep(.045, .045 + fw, abs(pd))) * min(1., .09 / fw);
    float newer = step(.35, fract(ph.y * 3.7 + coverH * step(coverSq, 0.)));
    patchFresh = inPatch * newer;
    crack *= 1. - inPatch * mix(.45, .9, newer);
    freshFlat = max(freshFlat, .3 * patchFresh);
    // Most stretches had their cracks filled with hot tar, which leaves
    // glossy black snakes; on the rest they stay open and dusty.
    float sealed = step(.35, fract(stretch * .618 + seed * .137 + rank * .29));
    tar = max(max(smoothstep(.22, .55, crack) * sealed, joint), seam);
    // Albedo: dark bitumen and sand round the chips, which show more as the
    // binder wears; a patch has the age of its own repair.
    float age = mix(mix(.3 + .7 * ageR, .03, fresh), mix(min(1., ageR + .45), .04, newer), inPatch);
    ageC = smoothstep(0., 1., age);
    float expose = mix(.12, .8, ageC) * (1. - .4 * trackMask);
    vec3 c = vec3(mix(.045, .125, ageC) * (1. - expose * grain.g) * (.86 + .28 * grain.a))
      + .34 * expose * (vec3(grain.r) + vec3(.06, 0., -.07) * (grain.b - .5 * grain.g));
    // Blotches a few metres across where the mix laid richer or leaner.
    float blot = texture2D(groundDetail, mat2(.6, -.8, .8, .6) * site.xz * .085 + .37).a;
    c *= vec3(1., .975, .94) * (1. + .2 * macroTone + .16 * (gFine.r - .5) + .16 * (blot - .5)) * (1. + .05 * lane - .04 * mainRoad);
    c *= 1. + .08 * (gWide.a - .5) * inPatch;
    // Tyres polish the wheel paths and leave rubber on them, most on busy
    // roads and where cars wait at the lights; between them the surface is
    // lighter, but cars drip oil down the middle of each lane.
    c *= 1. - (.13 + .1 * mainRoad + .12 * waiting) * trackMask * (.6 + .8 * gWide.a);
    c *= 1. + .07 * smoothstep(.2, .45, abs(lx)) * (1. - smoothstep(.5, .62, abs(lx))) * (1. - kerb);
    drip = (1. - smoothstep(.3, .8, gFine.b)) * centre * (.2 + .8 * waiting);
    float oily = centre * (.3 + .7 * waiting) * smoothstep(.35, .8, gFine.a * .7 + gWide.a * .5);
    float stain = smoothstep(.58, .82, gFine.a * .55 + gFine.r * .7 - .12) * max(centre * (.35 + .65 * waiting), kerb * .7);
    c *= (1. - .28 * oily) * (1. - .4 * stain) * (1. - .55 * drip);
    // Grit and dust gather in the gutter by the kerb.
    c = mix(c, c * vec3(1.12, 1.08, 1.) + vec3(.012, .011, .009), .6 * kerb * (1. - stain));
    c *= 1. - .5 * crack * (1. - sealed);
    c = mix(c, vec3(.022, .021, .02), tar * .9);
    wetAmount = wetness;
    float field = gFine.a + .3 * (gWide.a - .5) + .24 * kerb + .1 * trackMask - .08 * crack + .05 * inPatch * (1. - newer);
    float level = mix(1.5, .73, wetAmount);
    puddleMask = smoothstep(level, level + .035, field);
    coverMask = hasCover * (1. - smoothstep(.335, .345, coverR));
    if (coverMask > 0.) {
      vec2 g = mat2(.7071, .7071, -.7071, .7071) * coverD * 18.;
      vec2 gf = abs(fract(g) - .5);
      float fineC = 1. - smoothstep(.2, .45, max(fwidth(g.x), fwidth(g.y)));
      float stud = mix(.3, step(max(gf.x, gf.y), .3), fineC) * step(coverR, .24);
      float rim = smoothstep(.252, .258, coverR) * (1. - smoothstep(.282, .288, coverR));
      float gap = smoothstep(.288, .294, coverR) * (1. - smoothstep(.302, .308, coverR));
      vec3 iron = vec3(.055, .052, .05) * (1. + 1.1 * stud + .7 * rim) * (1. - .75 * gap) * (.85 + .3 * gFine.r);
      c = mix(c, iron, coverMask);
      puddleMask = 0.;
    }
    // Rain soaks into the open texture and darkens it.
    c = mix(c, c * .36, wetAmount * .95);
    diffuseColor.rgb = mix(c, c * .35, puddleMask * (1. - coverMask));
    }`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
    // Old open-textured surfaces are rough, fresh binder less so; tyres
    // polish the wheel paths, and the tar fills are glossy.
    roughnessFactor = mix(.76, .93, ageC) * (1. - (.17 + .07 * mainRoad + .08 * waitTrack) * trackMask) * mix(1., .5, wetAmount) * (1. - .35 * drip) * (1. - .1 * patchFresh);
    roughnessFactor = mix(roughnessFactor, mix(.34, .12, wetAmount), tar);
    roughnessFactor = mix(roughnessFactor, .04, puddleMask);
    roughnessFactor = mix(roughnessFactor, mix(.42, .16, wetAmount), coverMask);`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
    // The coarser relief of the photographed sheet: wet, it breaks the
    // reflections into the glitter of a real rainy street, while water
    // fills the finer texture between the chips.
    vec3 relief = texture2D(asphaltRelief, vMapUv).xyz * 2. - 1.;
    mapN = vec3(mapN.xy * mix(1., .35, wetAmount) + relief.xy * mix(.3, .8, wetAmount), mapN.z);
    normal = normalize(tbn * mapN);
    normal = normalize(mix(normal, nonPerturbedNormal, max(max(puddleMask * .9, coverMask), max(freshFlat, tar * .7))));
    // Specular anti-aliasing for wet grain, as on open water.
    vec3 grainDx = dFdx(normal), grainDy = dFdy(normal);
    roughnessFactor = sqrt(roughnessFactor * roughnessFactor + min(2. * (dot(grainDx, grainDx) + dot(grainDy, grainDy)), .3));`,
    );
}
// Thermoplastic paint, beaded and grainy, a little soft and ragged at its
// edges where grime collects, worn through in chunks and polished thin by
// wheels. Markings laid by roads-paint.js carry in their texture coordinates
// their wear (roadsLevel: 0 for crisp to 1 for worn through) and where each
// point lies between their edges; others are midway and have no edges here.
function laneShader(shader) {
  shader.uniforms.laneGrain = { value: surfaceTextures.grain };
  shader.vertexShader = 'varying float laneWear;varying vec2 laneEdge;\n' + shader.vertexShader.replace(
    '#include <uv_vertex>',
    `#include <uv_vertex>
    float laneCode = uv.y - 100., laneLevel = floor(laneCode * .5);
    laneWear = uv.y > 50. ? laneLevel / 32. : .5;
    laneEdge = uv.y > 50. ? vec2(uv.x, laneCode - 2. * laneLevel) : vec2(.5);`,
  );
  shader.fragmentShader = 'varying float laneWear;varying vec2 laneEdge;uniform sampler2D laneGrain;\n' + shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    vec2 laneSlope = vec2(0.);
    vec3 laneDx = dFdx(-vViewPosition), laneDy = dFdy(-vViewPosition);
    {
    vec4 gFine = texture2D(groundDetail, site.xz * .0208333);
    vec4 gChip = texture2D(groundDetail, site.xz * .17 + .31);
    vec4 grain = texture2D(laneGrain, site.xz * .6667);
    // Worn chunks, from two sheets on unrelated grids so long lines do not
    // wear through in step every 6 m.
    float loose = texture2D(groundDetail, mat2(.8, .6, -.6, .8) * site.xz * .067 + .17).a;
    // Metres to the nearest edge of the mark: how fast its edge fractions
    // change across the ground gives its width and length.
    vec2 ex = dFdx(site.xz), ey = dFdy(site.xz), sx = dFdx(laneEdge), sy = dFdy(laneEdge);
    float det = ex.x * ey.y - ex.y * ey.x;
    det = abs(det) < 1e-12 ? 1e-12 : det;
    vec2 gS = vec2(sx.x * ey.y - sy.x * ex.y, sy.x * ex.x - sx.x * ey.x) / det;
    vec2 gT = vec2(sx.y * ey.y - sy.y * ex.y, sy.y * ex.x - sx.y * ey.x) / det;
    vec2 room = min(laneEdge, 1. - laneEdge) / max(vec2(length(gS), length(gT)), 1e-3);
    float edge = min(room.x, room.y);
    // The paint lies over the chips of the asphalt and takes their relief,
    // a millimetre or so (laneSlope tilts the normal below).
    float relief = .0012 * grain.g + .0003 * grain.a;
    laneSlope = vec2(dFdx(relief), dFdy(relief));
    // Edges wear first and lose a centimetre or two raggedly, chip by chip.
    float wear = gFine.r * .55 + (gChip.a * .6 + loose * .4) * .75 - .18 + (laneWear - .5) * .75 + .22 * (1. - smoothstep(0., .05, edge));
    if (edge < .002 + .013 * grain.g + .008 * gChip.r || wear > .74 || gChip.g < .6 + .3 * (laneWear - .5)) discard;
    float thin = smoothstep(.32, .74, wear);
    // Thermoplastic, sandy with glass beads, and dirt that settles along
    // the raised edges and darkens older paint.
    vec3 paint = diffuseColor.rgb * (.55 + .2 * grain.a + .2 * grain.g);
    float grime = clamp(.1 + .4 * laneWear + .3 * (loose - .5) + .5 * (1. - smoothstep(.005, .03, edge)), 0., .85);
    paint = mix(paint, paint * vec3(.6, .58, .54) + vec3(.012, .011, .01), grime);
    // Cracks in the asphalt run on through the paint.
    paint *= .7 + .3 * gFine.g;
    diffuseColor.rgb = mix(paint, vec3(.1, .097, .092), thin * .75);
    diffuseColor.rgb *= 1. - .35 * wetness;
    }`,
  ).replace(
    '#include <roughnessmap_fragment>',
    `#include <roughnessmap_fragment>
    // Glass beads in the paint: a sheen in lamplight, glossier when wet.
    roughnessFactor = mix(roughnessFactor, .2, wetness * .8);`,
  ).replace(
    '#include <normal_fragment_maps>',
    `#include <normal_fragment_maps>
    {
    // Bump from the relief's change across the pixel, in metres.
    vec3 r1 = cross(laneDy, normal), r2 = cross(normal, laneDx);
    float d = dot(laneDx, r1);
    normal = normalize(abs(d) * normal - sign(d) * (laneSlope.x * r1 + laneSlope.y * r2));
    }`,
  );
}
// Lawns: lush and dry patches at three scales (397, 48 and 12 m), clover
// flecks, faint mowing stripes, grass thinning to trodden earth, and close by
// a second, finer look at the lawn photo on a turned grid, so the 9 m tile
// breaks up into blades.
// The mean colour of the lawn sheet in linear light, measured once, so the
// shader need not read the sheet's last mipmap for it.
let grassMean = null;
function grassShader(shader) {
  if (!grassMean) {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }),
      im = materials.grass_ground.map?.image;
    c.canvas.width = c.canvas.height = 8;
    let m = [0.25, 0.3, 0.15];
    if (im) {
      c.drawImage(im, 0, 0, 8, 8);
      const d = c.getImageData(0, 0, 8, 8).data;
      m = [0, 1, 2].map((k) => {
        let sum = 0;
        for (let i = k; i < d.length; i += 4) sum += (d[i] / 255) ** 2.2;
        return sum / 64;
      });
    }
    grassMean = { value: new T.Vector3(...m) };
  }
  shader.uniforms.grassMean = grassMean;
  // How green the zoysia is today (seasonLawn in trees-season.js).
  shader.uniforms.lawnGreen = { value: typeof seasonLawn === 'number' ? seasonLawn : 1 };
  shader.fragmentShader = 'uniform vec3 grassMean;uniform float lawnGreen;\n' + shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    {
    ${groundSamples}
    vec3 c = diffuseColor.rgb;
    float close = 1. - smoothstep(3., 15., length(vViewPosition));
    if (close > 0.) {
      vec3 fine = texture2D(map, mat2(.6, -.8, .8, .6) * site.xz * .71).rgb;
      c *= mix(vec3(1.), clamp(fine / max(grassMean, vec3(.01)), .45, 1.7), close * .6);
    }
    // One read of the detail sheet at 12 m: its tone dries the grass, its
    // pools channel marks the clover.
    vec4 midSample = texture2D(groundDetail, mat2(.6, .8, -.8, .6) * site.xz * .083 + .37);
    float mid = midSample.r;
    float dry = clamp(.45 + .75 * macroTone + .5 * (gFine.r - .5) + .55 * (mid - .5), 0., 1.);
    c *= mix(vec3(.8, 1.04, .84), vec3(1.24, 1.05, .62), smoothstep(.1, .9, dry));
    // Clover and low weeds: small darker, bluer flecks in the lusher grass.
    float clover = smoothstep(.6, .72, midSample.a) * (1. - dry);
    c *= mix(vec3(1.), vec3(.82, .95, .9), clover * .6);
    float stripe = sin(dot(site.xz, vec2(.8, .6)) * 1.2566);
    c *= 1. + .1 * smoothstep(-.12, .12, stripe) - .05;
    // Where feet wear the lawn it thins and yellows before the earth shows.
    float wear = gFine.a * .75 + gWide.a * .45;
    float thin = smoothstep(.68, .84, wear) * step(site.y, .1), bare = smoothstep(.8, .9, wear) * step(site.y, .1);
    c = mix(c, c * vec3(1.12, .98, .66) * .92, thin * .7);
    // Zoysia sleeps from late November to April, the colour of straw, paler
    // where it is dry and greyer where it is trodden; in spring it greens
    // first in the lusher hollows.
    float green = clamp(lawnGreen * 1.7 - .35 + .5 * (.5 - dry), 0., 1.);
    if (green < 1.) {
      float blade = dot(c, vec3(.3, .59, .11));
      vec3 straw = blade * vec3(2.45, 1.95, 1.08) * (.86 + .3 * dry + .12 * (gFine.r - .5));
      c = mix(mix(straw, straw * vec3(.86, .87, .9), thin), c, green);
    }
    c = mix(c, vec3(.2, .15, .1) * (.8 + .4 * gFine.r), bare * .85);
    diffuseColor.rgb = c * (1. - .25 * wetness);
    }`,
  );
}
// Bare ground between lots and in yards: mostly crushed stone laid over
// earth, grey and loose, with packed earth, old slab (the photographed
// concrete) and damp stains where it shows, and a green cast of weeds.
function bareGroundShader(shader) {
  shader.uniforms.bareGrain = { value: surfaceTextures.grain };
  // The stone sheet stands in for the photographed concrete and its relief,
  // which would cost two more lookups over the widest surface in the ward.
  shader.fragmentShader = 'uniform sampler2D bareGrain;\n' + shader.fragmentShader
    .replace('#include <map_fragment>', '')
    .replace('#include <normal_fragment_maps>', '')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    {
    ${groundSamples}
    // Stone of 30 to 50 mm: the aggregate sheet at four times its scale.
    vec4 grain = texture2D(bareGrain, site.xz * .16);
    vec3 gravel = vec3(.12, .112, .1) * (1. - grain.g) + .44 * (vec3(grain.r) + vec3(.05, .015, -.04) * (grain.b - .3 * grain.g));
    vec3 slab = diffuseColor.rgb * vec3(.3, .3, .31) * (.9 + .25 * gFine.r + .1 * grain.a);
    vec3 earth = vec3(.16, .13, .1) * (.8 + .4 * gFine.r);
    float packed = smoothstep(.7, .9, gWide.a * .7 + gFine.a * .5 + .15 * macroTone);
    float old = smoothstep(.74, .86, gWide.r * .8 + gFine.r * .35);
    vec3 c = mix(mix(gravel, earth, packed * .8), slab, old);
    // Dust from the earth below keeps it from reading cold in the shade.
    c *= (1. + .18 * macroTone + .12 * (gFine.r - .5)) * (1. - .3 * (1. - gFine.g)) * vec3(1.04, 1., .9);
    // Weeds take hold in the damper hollows.
    float weeds = smoothstep(.66, .88, gFine.a * .5 + (1. - gWide.r) * .6) * (1. - old);
    c = mix(c, c * vec3(.84, .9, .62), weeds * .5);
    diffuseColor.rgb = c * (1. - .4 * wetness);
    }`,
    );
}

// Tactile warning strips (streets.js paints them ochre): the strong yellow of
// the real blocks, scuffed and grimy, and darker in the wet.
function tactileShader(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    {
    vec4 gFine = texture2D(groundDetail, site.xz * .0208333);
    vec3 c = min(diffuseColor.rgb * vec3(1.18, 1.42, .55), vec3(1.));
    c *= (1. - .25 * (1. - gFine.r) * gFine.a) * (.75 + .25 * gFine.g);
    diffuseColor.rgb = c * (1. - .3 * wetness);
    }`,
  );
}
