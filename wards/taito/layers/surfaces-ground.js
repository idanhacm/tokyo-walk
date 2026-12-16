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
const surfaceKeys = new Set(['worn_asphalt', 'paving', 'water', 'lane', 'grass_ground', 'dirty_concrete']);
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
}
function asphaltShader(shader, head) {
  // roadsAsphalt() puts data in the vertex colours, so the tint is constant.
  const tint = color(0xe1edf7),
    rgb = [tint.r, tint.g, tint.b].map((v) => v.toFixed(4)).join(', ');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <color_fragment>',
      `diffuseColor.rgb *= vec3(${rgb});
    ${head}float trackMask = 0., coverMask = 0., sealMask = 0., freshFlat = 0., drip = 0., patchFresh = 0., mainRoad = 0.;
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
    float centre = exp(-lx * lx * 7.) * (1. - kerb);
    float crack = 1. - gFine.g;
    // Each 38 m stretch of a road was resurfaced at its own time: fresh
    // stretches are blacker and smoother with few cracks, old ones grey and
    // crazed. A sealed transverse joint marks where two stretches meet.
    float alongM = vMapUv.x * 6.;
    float stretch = floor(alongM / 38.);
    float ageR = clamp(fract(sin(stretch * 91.17 + rank * 7.31 + seed * 1.93) * 43758.5453) + .3 * lane - .2 * mainRoad, 0., 1.);
    float fresh = 1. - smoothstep(.22, .34, ageR), aged = smoothstep(.66, .8, ageR);
    float jointD = abs(alongM - stretch * 38.);
    float joint = (1. - smoothstep(.03, .08, jointD)) * step(1., stretch);
    crack *= mix(1., .25, fresh) * mix(1., 1.35, aged) * (1. + .3 * lane - .45 * mainRoad);
    freshFlat = fresh * .45;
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
    float seam = (1. - smoothstep(.035, .035 + fw, abs(pd))) * min(1., .07 / fw);
    float newer = step(.35, fract(ph.y * 3.7 + coverH * step(coverSq, 0.)));
    patchFresh = inPatch * newer;
    crack *= 1. - inPatch * mix(.45, .9, newer);
    freshFlat = max(freshFlat, .55 * patchFresh);
    sealMask = max(max(smoothstep(.25, .6, crack), joint), seam);
    vec3 c = diffuseColor.rgb * (1. + .2 * macroTone + .16 * (gFine.r - .5));
    c *= mix(1., .7, fresh) * mix(1., 1.05, aged) * (1. - .1 * mainRoad + .04 * lane);
    // Old surfaces fade to a warm grey (the lighting adds a cool cast).
    c = mix(c, vec3(dot(c, vec3(.3333))), .35 * aged + .2 * lane) * mix(vec3(1.), vec3(1.07, 1., .9), .5 * aged + .4 * lane);
    // Patches: blacker and finer when new, bleached and greyer when old.
    c = mix(c, mix(vec3(dot(c, vec3(.3333))) * 1.12, c * (.72 + .1 * gFine.a), newer) * (1. + .06 * (gWide.a - .5)), inPatch);
    c *= (1. - .55 * joint) * (1. - .6 * seam);
    // Tyres polish the wheel tracks darker, most on busy roads and where cars
    // wait at the lights; they drip oil in the lane centres.
    c *= 1. - (.1 + .1 * mainRoad + .1 * waiting) * trackMask * (.6 + .8 * gWide.a);
    drip = (1. - smoothstep(.3, .8, gFine.b)) * centre * (.2 + .8 * waiting);
    float stain = smoothstep(.58, .82, gFine.a * .55 + gFine.r * .7 - .12) * max(centre * (.35 + .65 * waiting), kerb * .7);
    c *= (1. - .45 * stain) * (1. - .62 * crack) * (1. - .2 * kerb) * (1. - .6 * drip);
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
    c = mix(c, c * .5, wetAmount * .9);
    diffuseColor.rgb = mix(c, c * .35, puddleMask * (1. - coverMask));
    }`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
    roughnessFactor *= (1. - (.07 + .13 * mainRoad) * trackMask) * mix(1., .5, wetAmount) * (1. - .25 * sealMask) * (1. - .35 * drip) * (1. - .1 * patchFresh);
    roughnessFactor = mix(roughnessFactor, .04, puddleMask);
    roughnessFactor = mix(roughnessFactor, mix(.42, .16, wetAmount), coverMask);`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
    normal = normalize(mix(normal, nonPerturbedNormal, max(max(puddleMask * .9, coverMask), freshFlat)));
    // Specular anti-aliasing for wet grain, as on open water.
    vec3 grainDx = dFdx(normal), grainDy = dFdy(normal);
    roughnessFactor = sqrt(roughnessFactor * roughnessFactor + min(2. * (dot(grainDx, grainDx) + dot(grainDy, grainDy)), .3));`,
    );
}
// Worn paint: chips show the asphalt beneath and wheels polish whole patches
// thin. Markings laid by roads-paint.js carry their wear in the texture
// coordinates (100 plus 0 for crisp to 1 for worn through); others are midway.
function laneShader(shader) {
  shader.vertexShader = 'varying float laneWear;\n' + shader.vertexShader.replace(
    '#include <uv_vertex>',
    `#include <uv_vertex>
    laneWear = uv.y > 50. ? uv.y - 100. : .5;`,
  );
  shader.fragmentShader = 'varying float laneWear;\n' + shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    {
    vec4 gFine = texture2D(groundDetail, site.xz * .0208333);
    vec4 gChip = texture2D(groundDetail, site.xz * .17 + .31);
    // Worn chunks, from two sheets on unrelated grids so long lines do not
    // wear through in step every 6 m.
    float loose = texture2D(groundDetail, mat2(.8, .6, -.6, .8) * site.xz * .067 + .17).a;
    float wear = gFine.r * .55 + (gChip.a * .6 + loose * .4) * .75 - .18 + (laneWear - .5) * .75;
    if (wear > .74 || gChip.g < .6 + .3 * (laneWear - .5)) discard;
    float thin = smoothstep(.32, .74, wear);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.06, .062, .07), thin * .75) * (.86 + .14 * gFine.g);
    diffuseColor.rgb *= 1. - .35 * wetness;
    }`,
  ).replace(
    '#include <roughnessmap_fragment>',
    `#include <roughnessmap_fragment>
    // Glass beads in the paint: a sheen in lamplight, glossier when wet.
    roughnessFactor = mix(roughnessFactor, .2, wetness * .8);`,
  );
}
// Lawns: lush and dry patches at three scales (397, 48 and 12 m), clover
// flecks, faint mowing stripes, grass thinning to trodden earth, and close by
// a second, finer look at the lawn photo on a turned grid, so the 9 m tile
// breaks up into blades.
function grassShader(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    {
    ${groundSamples}
    vec3 c = diffuseColor.rgb;
    float close = 1. - smoothstep(3., 15., length(vViewPosition));
    if (close > 0.) {
      vec3 fine = texture2D(map, mat2(.6, -.8, .8, .6) * site.xz * .71).rgb;
      vec3 mean = texture2D(map, vMapUv, 10.).rgb;
      c *= mix(vec3(1.), clamp(fine / max(mean, vec3(.01)), .45, 1.7), close * .6);
    }
    float mid = texture2D(groundDetail, mat2(.6, .8, -.8, .6) * site.xz * .083 + .37).r;
    float dry = clamp(.45 + .75 * macroTone + .5 * (gFine.r - .5) + .55 * (mid - .5), 0., 1.);
    c *= mix(vec3(.8, 1.04, .84), vec3(1.24, 1.05, .62), smoothstep(.1, .9, dry));
    // Clover and low weeds: small darker, bluer flecks in the lusher grass.
    float clover = smoothstep(.55, .7, texture2D(groundDetail, site.xz * .31 + .11).r) * (1. - dry);
    c *= mix(vec3(1.), vec3(.82, .95, .9), clover * .6);
    float stripe = sin(dot(site.xz, vec2(.8, .6)) * 1.2566);
    c *= 1. + .1 * smoothstep(-.12, .12, stripe) - .05;
    // Where feet wear the lawn it thins and yellows before the earth shows.
    float wear = gFine.a * .75 + gWide.a * .45;
    float thin = smoothstep(.68, .84, wear) * step(site.y, .1), bare = smoothstep(.8, .9, wear) * step(site.y, .1);
    c = mix(c, c * vec3(1.12, .98, .66) * .92, thin * .7);
    c = mix(c, vec3(.2, .15, .1) * (.8 + .4 * gFine.r), bare * .85);
    diffuseColor.rgb = c * (1. - .25 * wetness);
    }`,
  );
}
// Bare ground between lots: break the 7 m repeat with broad tone and grime.
function bareGroundShader(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    {
    ${groundSamples}
    diffuseColor.rgb *= (1. + .26 * macroTone + .14 * (gFine.r - .5)) * (1. - .3 * (1. - gFine.g)) * (1. - .3 * wetness);
    }`,
  );
}
