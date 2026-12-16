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
// R: tone, G: cracks and seams (dark), B: repairs (dark), A: puddles and stains.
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
    // Utility cuts and resurfaced rectangles with dark seams.
    for (let n = 0; n < 34; n++) {
      const x = rnd() * S,
        y = rnd() * S,
        w = 24 + rnd() * 120,
        h = 16 + rnd() * 70,
        a = rnd() < 0.6 ? Math.round(rnd() * 4) * (PI / 2) + (rnd() - 0.5) * 0.1 : rnd() * PI,
        v = rnd() < 0.62 ? 70 + rnd() * 60 : 150 + rnd() * 60;
      tiled(() => {
        c.translate(x, y);
        c.rotate(a);
        c.fillStyle = `rgb(255,255,${v | 0})`;
        c.fillRect(-w / 2, -h / 2, w, h);
        c.strokeStyle = 'rgb(255,110,255)';
        c.lineWidth = 1.3;
        c.strokeRect(-w / 2, -h / 2, w, h);
      });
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
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    ${head}float trackMask = 0., coverMask = 0., sealMask = 0., freshFlat = 0.;
    {
    ${groundSamples}
    // road() stores the width rank in whole multiples of 16 across the road.
    float rank = floor(vMapUv.y / 16. + .5);
    float across = (vMapUv.y - 16. * rank) * 6.;
    float halfW = rank < .5 ? 1.225 : rank < 1.5 ? 2.275 : rank < 2.5 ? 3.825 : rank < 3.5 ? 6.4 : 9.5;
    float laneW = rank < 1.5 ? 2. * halfW : halfW / max(1., rank - 1.);
    float lx = rank < 1.5 ? across : mod(abs(across), laneW) - .5 * laneW;
    trackMask = exp(-pow((abs(lx) - .78) / .21, 2.));
    float drip = exp(-lx * lx * 9.);
    float kerb = smoothstep(halfW - 1.2, halfW - .1, abs(across));
    float crack = 1. - gFine.g;
    float repair = 1. - gFine.b;
    // Each 38 m stretch of a road was resurfaced at its own time: fresh
    // stretches are blacker and smoother with few cracks, old ones grey and
    // crazed. A sealed transverse joint marks where two stretches meet.
    float alongM = vMapUv.x * 6.;
    float stretch = floor(alongM / 38.);
    float ageR = fract(sin(stretch * 91.17 + rank * 7.31) * 43758.5453);
    float fresh = 1. - smoothstep(.22, .34, ageR), aged = smoothstep(.66, .8, ageR);
    float jointD = abs(alongM - stretch * 38.);
    float joint = (1. - smoothstep(.03, .08, jointD)) * step(1., stretch);
    crack *= mix(1., .25, fresh) * mix(1., 1.35, aged);
    repair *= 1. - .7 * fresh;
    freshFlat = fresh * .45;
    sealMask = max(smoothstep(.25, .6, crack), joint);
    vec3 c = diffuseColor.rgb * (1. + .2 * macroTone + .16 * (gFine.r - .5));
    c *= mix(1., .7, fresh) * mix(1., 1.1, aged);
    c = mix(c, vec3(dot(c, vec3(.3333))), .35 * aged);
    c *= 1. - .55 * joint;
    c *= 1. - .13 * trackMask * (.6 + .8 * gWide.a);
    c = mix(c, c * vec3(.5, .52, .56), smoothstep(.04, .14, repair) * (1. - smoothstep(.4, .48, repair)));
    c = mix(c, c * 1.3 + .008, smoothstep(.46, .56, repair));
    float stain = smoothstep(.58, .82, gFine.a * .55 + gFine.r * .7 - .12) * max(drip * (1. - kerb), kerb * .7);
    c *= (1. - .5 * stain) * (1. - .62 * crack) * (1. - .2 * kerb);
    wetAmount = wetness;
    float field = gFine.a + .3 * (gWide.a - .5) + .24 * kerb + .1 * trackMask - .08 * crack;
    float level = mix(1.5, .73, wetAmount);
    puddleMask = smoothstep(level, level + .035, field);
    // Generic manhole covers in the lane centres: a frame, a gap, a plain rim
    // and a field of diamond studs (no emblem).
    float coverCell = floor(alongM / 23.);
    float coverH = fract(sin(coverCell * 12.9898 + rank * 78.233) * 43758.5453);
    float coverAcross = rank < 1.5 ? (coverH - .5) * .6 : sign(coverH - .5) * min(halfW * .5, laneW * .5);
    vec2 coverD = vec2(alongM - (coverCell + .25 + .5 * fract(coverH * 7.7)) * 23., across - coverAcross);
    float coverR = length(coverD);
    coverMask = step(coverH, .55) * (1. - smoothstep(.335, .345, coverR));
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
    roughnessFactor *= (1. - .07 * trackMask) * mix(1., .5, wetAmount) * (1. - .4 * sealMask);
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
// Worn paint: chips show the asphalt beneath and wheels polish whole patches thin.
function laneShader(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    {
    vec4 gFine = texture2D(groundDetail, site.xz * .0208333);
    vec4 gChip = texture2D(groundDetail, site.xz * .17 + .31);
    float wear = gFine.r * .55 + gChip.a * .75 - .18;
    if (wear > .74 || gChip.g < .6) discard;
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
// Lawns: dry and lush patches, faint mowing stripes and trodden earth.
function grassShader(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    {
    ${groundSamples}
    vec3 c = diffuseColor.rgb;
    float dry = clamp(.5 + .9 * macroTone + .5 * (gFine.r - .5), 0., 1.);
    c *= mix(vec3(.82, 1.03, .9), vec3(1.2, 1.04, .62), dry);
    float stripe = sin(dot(site.xz, vec2(.8, .6)) * 1.2566);
    c *= 1. + .12 * smoothstep(-.12, .12, stripe) - .06;
    float trodden = smoothstep(.8, .88, gFine.a * .75 + gWide.a * .45) * step(site.y, .1);
    c = mix(c, vec3(.2, .15, .1) * (.8 + .4 * gFine.r), trodden * .85);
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
