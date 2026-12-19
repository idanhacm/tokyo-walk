// Open water. Wind waves in four octaves from 6 m down to a few centimetres,
// each a tile of a slope field drawn at load that runs downwind at the speed
// of its waves on life time (the breeze and gusts of wind.js), so a still
// view stays still while life sleeps. The tiles carry their slopes and the
// square of their slopes, so the GPU's mipmaps average both over a pixel's
// footprint: the waves a pixel cannot hold drop out of its normal and go
// into its roughness instead (LEAN mapping), and the far water turns to a
// soft sheen and a wide glitter path rather than shimmering. Gusts darken
// streaks and patches that ride the wind, slicks lie smooth along it, and the
// water is calm in the lee of a bank or an island, where the wind has had no
// run to raise waves. Below the surface the Sumida is a turbid green-brown
// and Shinobazu a darker olive; the reflection (reflections.js) and the sky
// lie over it by Fresnel's law. Lotus beds lie in the southern basin of
// Shinobazu Pond, concrete walls along the Taitō bank of the Sumida and the
// Kanda, and the far half of each river, beyond the ward's border, is water
// too, out to a far bank as wide again.
const shoreFrame = [3080, 2300, 4300];
const waterLane = {
  slopes: { value: null },
  noise: { value: null },
  // Boats' wakes (boats-sumida.js): the stern (x, z) and heading (cos, sin),
  // and the speed, the length of water run since the boat set out (at most
  // the wake's reach) and the wake's size (1 a water bus); only the wakes in
  // view, the first wakeCount.
  wakes: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)) },
  wakeRuns: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)) },
  wakeCount: { value: 0 },
  farHalf: null,
  near: { x: Infinity, z: Infinity, on: false },
};
// A tileable field of wind waves on a 256 texel tile: wave numbers from 3 to
// 26 a tile, spread about the +u axis (downwind), with the same slope in each
// band of wave number (a saturated wind sea) and a Stokes second harmonic
// that sharpens the crests. R and G: the slope along u and v (0.5 is flat,
// one unit 3 RMS slopes), B: the squared slope over 12, A: the height.
function waveSlopeTexture() {
  const S = 256,
    rnd = random(5150),
    waves = [];
  for (let i = 0; i < 64; i++) {
    const k = 3 * Math.pow(26 / 3, rnd()),
      a = (rnd() - 0.5) * (rnd() < 0.25 ? 3.2 : 1.6),
      kx = Math.round(Math.cos(a) * k),
      ky = Math.round(Math.sin(a) * k);
    if (kx || ky) waves.push([kx, ky, 1 / Math.hypot(kx, ky), rnd() * 2 * PI]);
  }
  // Whole wave numbers: each wave's profile repeats across the tile, so it
  // is read from a table of S phases rather than computed per texel.
  const n = waves.length,
    slope = new Float32Array(n * S),
    lift = new Float32Array(n * S),
    kxs = new Int32Array(n),
    kys = new Int32Array(n);
  waves.forEach(([kx, ky, amp, ph], w) => {
    kxs[w] = kx;
    kys[w] = ky;
    for (let j = 0; j < S; j++) {
      const f = (2 * PI * j) / S + ph;
      slope[w * S + j] = (Math.sin(f) + 0.28 * Math.sin(2 * f)) * amp;
      lift[w * S + j] = (Math.cos(f) + 0.14 * Math.cos(2 * f)) * amp;
    }
  });
  const sx = new Float32Array(S * S),
    sy = new Float32Array(S * S),
    h = new Float32Array(S * S);
  let sum = 0,
    top = 0;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let dx = 0,
        dy = 0,
        z = 0;
      for (let w = 0; w < n; w++) {
        const kx = kxs[w],
          ky = kys[w],
          j = w * S + ((kx * x + ky * y) & (S - 1)),
          s = slope[j];
        dx -= s * kx;
        dy -= s * ky;
        z += lift[j];
      }
      const i = y * S + x;
      sx[i] = dx;
      sy[i] = dy;
      h[i] = z;
      sum += dx * dx + dy * dy;
      top = Math.max(top, Math.abs(z));
    }
  const k = 1 / Math.sqrt(sum / (S * S)),
    bytes = new Uint8Array(S * S * 4),
    byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < S * S; i++) {
    const a = sx[i] * k,
      b = sy[i] * k;
    bytes[i * 4] = byte(0.5 + a / 6);
    bytes[i * 4 + 1] = byte(0.5 + b / 6);
    bytes[i * 4 + 2] = byte((a * a + b * b) / 12);
    bytes[i * 4 + 3] = byte(0.5 + (0.5 * h[i]) / top);
  }
  const tex = dataTexture(bytes, S);
  tex.colorSpace = T.NoColorSpace;
  // Sharper far waves where the GPU filters cheaply; a software renderer
  // pays for each extra tap on the CPU.
  tex.anisotropy = softwareRendered() ? 1 : 4;
  return tex;
}
// Smooth tileable noise, 128 texels: three independent fields of four
// octaves (R, G, B) and a finer one (A), each from 0 to 1 about 0.5.
function waterNoiseTexture() {
  const S = 128,
    bytes = new Uint8Array(S * S * 4);
  for (let c = 0; c < 4; c++) {
    const rnd = random(7301 + c * 97),
      field = new Float32Array(S * S);
    for (let o = c === 3 ? 2 : 0; o < (c === 3 ? 6 : 4); o++) {
      const n = 4 << o,
        grid = Array.from({ length: n * n }, () => rnd()),
        w = 0.5 ** (o - (c === 3 ? 2 : 0));
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const u = (x / S) * n,
            v = (y / S) * n,
            i = Math.floor(u),
            j = Math.floor(v),
            fu = (u - i) * (u - i) * (3 - 2 * (u - i)),
            fv = (v - j) * (v - j) * (3 - 2 * (v - j)),
            g = (a, b) => grid[(a % n) + (b % n) * n];
          field[y * S + x] += w * ((g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv);
        }
    }
    let lo = Infinity,
      hi = -Infinity;
    for (const v of field) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
    for (let i = 0; i < S * S; i++) bytes[i * 4 + c] = Math.round((255 * (field[i] - lo)) / (hi - lo));
  }
  const tex = dataTexture(bytes, S);
  tex.colorSpace = T.NoColorSpace;
  tex.anisotropy = 1;
  return tex;
}
// The far half of each river: the ward's border runs down the middle of the
// Sumida and the Kanda, and beyond it the far city keeps the water clear but
// the ground lay bare. Each border segment with water inside it gets the
// width of water it has inside, mirrored outward, so the river is as wide
// again to a far bank. Returns the border's wet run as [x, z, ox, oz] at
// each of its points, (ox, oz) the far bank there.
function riverFarHalf() {
  if (waterLane.farHalf) return waterLane.farHalf;
  const B = data.border,
    n = B.length / 2,
    wetAt = (x, z) => data.water.some(([o, ...holes]) => inside(x, z, o) && !holes.some((h) => inside(x, z, h)));
  const seg = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      a = B[2 * i],
      b = B[2 * i + 1],
      c = B[2 * j],
      d = B[2 * j + 1],
      l = Math.hypot(c - a, d - b) || 1;
    let nx = (d - b) / l,
      nz = (a - c) / l;
    const mx = (a + c) / 2,
      mz = (b + d) / 2;
    if (inside(mx + nx * 2, mz + nz * 2, B)) (nx = -nx), (nz = -nz);
    let w = 0;
    if (wetAt(mx - nx * 4, mz - nz * 4)) while (w < 120 && wetAt(mx - nx * (w + 2), mz - nz * (w + 2))) w += 2;
    seg.push(w >= 10 ? [nx, nz, w] : null);
  }
  const runs = [];
  for (let i = 0; i < n; i++) {
    const s = seg[i],
      p = seg[(i + n - 1) % n];
    if (!s && !p) continue;
    // At each point the mean of the wet segments that meet there.
    let nx = 0,
      nz = 0,
      w = 0,
      k = 0;
    for (const q of [s, p])
      if (q) {
        nx += q[0];
        nz += q[1];
        w += q[2];
        k++;
      }
    const l = Math.hypot(nx, nz) || 1;
    runs.push([i, B[2 * i], B[2 * i + 1], B[2 * i] + (nx / l) * (w / k), B[2 * i + 1] + (nz / l) * (w / k), !!s]);
  }
  waterLane.farHalf = { runs, n };
  return waterLane.farHalf;
}
// Quads of the far half: [x0, z0, x1, z1, ox1, oz1, ox0, oz0] per wet segment.
function riverFarQuads() {
  const { runs, n } = riverFarHalf(),
    at = new Map(runs.map((r) => [r[0], r])),
    quads = [];
  for (const r of runs) {
    if (!r[5]) continue;
    const q = at.get((r[0] + 1) % n);
    if (q) quads.push([r[1], r[2], q[1], q[2], q[3], q[4], r[3], r[4]]);
  }
  return quads;
}
// Open water over the whole ward at 4.2 m a texel, blurred so the value falls
// from 1 in open water to 0.5 at the bank.
function shoreTexture() {
  const S = 1024,
    [ox, oz, span] = shoreFrame,
    k = S / span;
  const canvas = paint(S, S, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, S, S);
    c.fillStyle = '#fff';
    c.beginPath();
    for (const rings of data.water)
      for (const r of rings) {
        c.moveTo((r[0] + ox) * k, (r[1] + oz) * k);
        for (let i = 2; i < r.length; i += 2) c.lineTo((r[i] + ox) * k, (r[i + 1] + oz) * k);
        c.closePath();
      }
    c.fill('evenodd');
    // The far half of the rivers, past the border.
    c.beginPath();
    for (const q of riverFarQuads()) {
      c.moveTo((q[0] + ox) * k, (q[1] + oz) * k);
      for (let i = 2; i < 8; i += 2) c.lineTo((q[i] + ox) * k, (q[i + 1] + oz) * k);
      c.closePath();
    }
    c.fill('nonzero');
  }).image;
  const px = canvas.getContext('2d').getImageData(0, 0, S, S).data;
  let a = new Float32Array(S * S),
    b = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) a[i] = px[i * 4] / 255;
  // Two passes of a separable box blur, radius 3 texels.
  const R = 3;
  for (let pass = 0; pass < 4; pass++) {
    const across = pass % 2 === 0;
    for (let line = 0; line < S; line++) {
      let acc = 0;
      const at = (j) => (across ? line * S + clamp(j, 0, S - 1) : clamp(j, 0, S - 1) * S + line);
      for (let j = -R; j <= R; j++) acc += a[at(j)];
      for (let j = 0; j < S; j++) {
        b[at(j)] = acc / (2 * R + 1);
        acc += a[at(j + R + 1)] - a[at(j - R)];
      }
    }
    [a, b] = [b, a];
  }
  const bytes = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) bytes[i] = 255 * a[i];
  const tex = dataTexture(bytes, S, T.RedFormat);
  tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
  tex.anisotropy = 1;
  return tex;
}
function prepareWater() {
  surfaceTextures.shore = shoreTexture();
  waterLane.slopes.value = waveSlopeTexture();
  waterLane.noise.value = waterNoiseTexture();
  const water = materials.water;
  // The shader draws the surface from the slope tiles; no picture or normal map.
  water.map = null;
  water.normalMap = null;
  water.metalness = 0;
  water.roughness = 0.12;
  // River walls and the pond's kerb: the stone's concrete, weathered by the
  // water in the shader (embankmentShader).
  const stone = materials.stone;
  surface('embankment', stone.map, 0.86, { normalMap: stone.normalMap, normalScale: stone.normalScale.clone() });
  material('lotus', lotusSheet(), { alphaTest: 0.5 });
  materials.lotus.shadowSide = T.DoubleSide;
}
// The octaves: tile size (m), turn from the wind, wave speed (m/s), and the
// distance beyond which a pixel holds none of its waves (only their roughness).
const waterOctaves = [
  [23, 0.0, 2.1, 1e5],
  [6.7, 0.38, 1.15, 900],
  [1.9, -0.31, 0.62, 160],
  [0.53, 0.17, 0.34, 45],
];
const waterGlsl = `
uniform sampler2D waveSlopes, waterNoise;
uniform float waterTime;
const vec2 waterWind = vec2(-.342, -.94), waterAcross = vec2(.94, -.342);
vec2 waterSlope, waterDx, waterDy;
float waterVar;
// The gust fronts of wind.js, so a gust that bends the trees roughens the water.
float waterTri(float x) {
  x = abs(fract(x * .159155 + .75) * 2. - 1.);
  return x * x * (6. - 4. * x) - 1.;
}
float waterGustFront(vec2 p, float t) {
  float s = dot(p, waterWind) - 5.2 * t, c = dot(p, waterAcross);
  float g = waterTri(s * .11 + c * .021) + .7 * waterTri(s * .043 - c * .029 + 2.1) + .45 * waterTri(c * .083 + s * .019 - t * .13);
  return smoothstep(-.6, 1.9, g);
}
// One octave: its slope (mean over the pixel) into waterSlope, what the pixel
// averages away into waterVar.
void waterOctave(vec2 p, float L, vec2 d, float c, float amp) {
  vec2 e = vec2(-d.y, d.x);
  // Explicit gradients: an octave is skipped by distance, a branch that
  // pixels of one quad may take differently.
  vec4 s = textureGrad(waveSlopes, vec2(dot(p, d) - c * waterTime, dot(p, e)) / L, vec2(dot(waterDx, d), dot(waterDx, e)) / L, vec2(dot(waterDy, d), dot(waterDy, e)) / L);
  vec2 m = (s.rg * 2. - 1.) * 3.;
  waterVar += max(0., s.b * 12. - dot(m, m)) * amp * amp;
  waterSlope += (m.x * d + m.y * e) * amp;
}
// Wakes. Behind a boat at speed U the Kelvin pattern stands still with it:
// at tan a = y / x off its track, x metres astern, two systems of waves meet
// the stationary phase, transverse ones across the track (13 m long behind a
// water bus) and divergent ones that crowd into the cusp line at 19.5
// degrees; each tilts the surface along its own wave vector. Waves shorter
// than a pixel give their slope to the roughness. Behind the hull the screw
// churns a trail of foam and silt that smooths the ripples.
uniform vec4 wakeBoats[6], wakeRuns[6];
uniform int wakeCount;
float wakeFoam, wakeCalm;
void waterWakes(vec2 p, float foot) {
  wakeFoam = 0.;
  wakeCalm = 0.;
  for (int i = 0; i < 6; i++) {
    if (i >= wakeCount) break;
    vec4 b = wakeBoats[i], r = wakeRuns[i];
    vec2 d = p - b.xy, side = vec2(-b.w, b.z);
    float x = -dot(d, b.zw), y = dot(d, side), ay = abs(y);
    if (x < -1. || x > r.y || ay > x * .42 + 5.) continue;
    float xs = max(x, .5), a = ay / (xs + 4. * r.z), g = 9.81 / (r.x * r.x);
    float amp = .42 * r.z * (1. - smoothstep(r.y * .55, r.y, x)) * inversesqrt(1. + x / 18.) * (1. - smoothstep(.33, .37, a)), cusp = exp(-pow((a - .345) / .03, 2.));
    if (amp > 0.) {
      float q = sqrt(max(0., 1. - 8. * a * a)), aa = max(a, .002);
      float tt = (1. - q) / (4. * aa), td = (1. + q) / (4. * aa);
      float pt = g * xs * (1. + aa * tt) * sqrt(1. + tt * tt), pd = g * xs * (1. + aa * td) * sqrt(1. + td * td);
      float kt = g * (1. + tt * tt), kd = g * (1. + td * td);
      float wt = amp * .55, wd = amp * (1. + 1.8 * cusp) * smoothstep(3.6, 1.6, td);
      float ft = smoothstep(.45, .12, foot * kt * .159), fd = smoothstep(.45, .12, foot * kd * .159);
      vec2 s = -sin(pt) * wt * kt * ft * vec2(1., tt) * inversesqrt(1. + tt * tt) - sin(pd) * wd * kd * fd * vec2(1., td) * inversesqrt(1. + td * td);
      waterSlope += -s.x * b.zw + s.y * sign(y) * side;
      waterVar += .5 * (wt * kt * wt * kt * (1. - ft * ft) + wd * kd * wd * kd * (1. - fd * fd));
    }
    float trail = exp(-ay * ay / (2.5 * r.z + .012 * x * x)) * (1. - smoothstep(r.y * .45, r.y, x)) * step(0., x);
    // The arms break into a line of foam close astern.
    wakeFoam = max(wakeFoam, max(trail * exp(-x / (26. * r.z)), amp * cusp * exp(-x / 22.) * 1.2));
    wakeCalm = max(wakeCalm, trail);
  }
}
`;
function waterShader(shader, head) {
  shader.uniforms.shoreMask = { value: surfaceTextures.shore };
  shader.uniforms.waveSlopes = waterLane.slopes;
  shader.uniforms.waterNoise = waterLane.noise;
  shader.uniforms.waterTime = lifeTime;
  shader.uniforms.wakeBoats = waterLane.wakes;
  shader.uniforms.wakeRuns = waterLane.wakeRuns;
  shader.uniforms.wakeCount = waterLane.wakeCount;
  const shoreAt = (p) => `texture2D(shoreMask, (${p} + vec2(${shoreFrame[0]}., ${shoreFrame[1]}.)) / ${shoreFrame[2]}.).r`;
  // Past this many tiles per pixel an octave is all variance: half a tile
  // where filtering is plain (software), two where it is anisotropic.
  const footCut = softwareRendered() ? 0.5 : 2;
  const octaves = waterOctaves
    .map(([L, turn, c, far], i) => {
      const dx = -0.342 * Math.cos(turn) + 0.94 * Math.sin(turn),
        dz = -0.94 * Math.cos(turn) - 0.342 * Math.sin(turn);
      return `if (waterFar < ${far.toFixed(1)} && waterFoot < ${(L * footCut).toFixed(2)}) waterOctave(site.xz, ${L.toFixed(2)}, vec2(${dx.toFixed(4)}, ${dz.toFixed(4)}), ${c.toFixed(2)}, waterAmp.${'xyzw'[i]});
    else waterVar += waterAmp.${'xyzw'[i]} * waterAmp.${'xyzw'[i]};`;
    })
    .join('\n    ');
  shader.fragmentShader = 'uniform sampler2D shoreMask;\n' + waterGlsl + shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
    // The body of the water: Shinobazu a dark olive brown, the rivers a turbid
    // green-brown, in broad patches of silt.
    bool waterPond = site.x < -1500.;
    vec4 waterPatch = texture(waterNoise, site.xz / 530.);
    diffuseColor.rgb = (waterPond ? vec3(.026, .03, .018) : vec3(.042, .048, .03)) * (.82 + .36 * waterPatch.g);`,
    )
    .replace(
      '#include <color_fragment>',
      `${head}
    float waterShore = smoothstep(.5, .93, ${shoreAt('site.xz')});
    diffuseColor.rgb *= mix(.7, 1., waterShore);`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `
    // Wind waves. Fetch: how much open water lies upwind; the ripples need
    // a few metres of it, the longer waves a few tens.
    float waterFar = length(vViewPosition);
    waterDx = dFdx(site.xz);
    waterDy = dFdy(site.xz);
    float waterFoot = max(length(waterDx), length(waterDy));
    float waterUp = ${shoreAt('site.xz - waterWind * 24.')};
    float waterFetch = smoothstep(.36, .8, waterUp), waterFetchL = smoothstep(.55, .95, waterUp);
    // Gusts and cat's paws ride downwind; slicks lie in streaks along it.
    vec2 waterDrift = site.xz - waterWind * 3.6 * waterTime;
    float waterGust = waterGustFront(site.xz, waterTime) * .4 + texture(waterNoise, waterDrift / 190.).r * .75 + texture(waterNoise, waterDrift / 57. + .31).b * .55 - .62;
    float waterSlick = smoothstep(.6, .7, texture(waterNoise, vec2(dot(site.xz, waterAcross) / 16., dot(waterDrift, waterWind) / 260.) + .53).g);
    vec4 waterAmp;
    if (waterPond) {
      float paw = smoothstep(.08, .42, waterGust);
      waterAmp = vec4(.006, .012 + .022 * paw, .014 + .05 * paw, .012 + .055 * paw) * vec4(waterFetchL, waterFetchL, waterFetch, waterFetch);
    } else {
      float g = clamp(waterGust + .1, 0., 1.);
      waterAmp = vec4(.05 * waterFetchL * (.8 + .4 * g), .055 * sqrt(waterFetchL) * (.6 + .8 * g) * (1. - .3 * waterSlick),
        .06 * waterFetch * (.3 + 1.2 * g) * (1. - .7 * waterSlick), .056 * waterFetch * (.2 + 1.4 * g) * (1. - .8 * waterSlick));
    }
    waterSlope = vec2(0.);
    waterVar = 0.;
    if (!waterPond) {
      waterWakes(site.xz, waterFoot);
      waterAmp.zw *= 1. - .75 * wakeCalm;
      // Foam and churned silt in the trail, bubbly where it is fresh.
      float foam = wakeFoam * smoothstep(.25, .75, textureGrad(waterNoise, site.xz / 3.1 + waterTime * .02, waterDx / 3.1, waterDy / 3.1).a + .35 * wakeFoam);
      diffuseColor.rgb = mix(diffuseColor.rgb * (1. + 1.2 * wakeCalm), vec3(.55, .58, .56), foam * .8);
      waterAmp.zw += foam * .05;
    }
    ${octaves}
    // Rain (rain.js): rings and splashes near the eye, and the roughness of
    // the rings too fine to see farther off.
    float rainSplash = 0.;
    #ifdef RAIN_GROUND
    if (rainGround > 0.) {
      float rainNear = 1. - smoothstep(18., 30., waterFar);
      if (rainNear > 0.) {
        vec3 rainHit = rainRipple(site.xz, waterFoot);
        waterSlope += rainHit.xy * .06 * rainNear;
        rainSplash = rainHit.z * rainNear;
      }
      waterVar += .0004 * (1. - rainNear);
    }
    #endif
    // The resolved slope tilts the normal; what the pixel cannot hold widens
    // the highlight (alpha squared grows by the slope variance).
    vec3 waterN = normalize(vec3(-waterSlope.x, 1., -waterSlope.y));
    normal = normalize((viewMatrix * vec4(waterN, 0.)).xyz);
    vec3 waterNx = dFdx(waterN), waterNy = dFdy(waterN);
    float waterA2 = .00022 + waterVar + min(.5 * (dot(waterNx, waterNx) + dot(waterNy, waterNy)), .04);
    roughnessFactor = sqrt(sqrt(waterA2));`,
    )
    .replace(
      '#include <aomap_fragment>',
      `
    // The surface's own reflection is drawn after the lighting (reflections.js):
    // the sun's glint and the sky (or the captured scene) over the body by
    // Fresnel's law. Hold them out of the lit body here.
    vec3 waterSun = reflectedLight.directSpecular + vec3(.03, .029, .027) * rainSplash;
    reflectedLight.directSpecular = vec3(0.);
    reflectedLight.indirectSpecular = vec3(0.);
    float waterCos = max(dot(geometryViewDir, normal), 0.);
    float waterF = .02 + .98 * pow(1. - waterCos, 5.);
    #include <aomap_fragment>`,
    );
}
// Atlas: two floating pad clusters (top), one raised leaf and one flower
// (bottom). The lotus follows the season (seasonLotus in trees-season.js):
// green from June, browning from September; from late autumn to spring the
// cells hold the dead field instead: rotting pads (top left), a clump of
// broken stalks (top right), a stalk bent over under its dry, folded leaf
// (bottom left) and a seed pod on its stalk (bottom right).
function lotusSeason() {
  return typeof seasonLotus === 'object' ? seasonLotus : { grow: 1, leaf: 1, bloom: 0, brown: 0, dead: 0 };
}
function lotusSheet() {
  const rnd = random(3301),
    season = lotusSeason(),
    // Green turns olive, then tan, as the leaves die back.
    shift = season.brown,
    hueOf = (h) => h + (34 - h) * shift,
    lightOf = (l) => l - 4 * shift;
  const leaf = (c, x, y, r, hue, light, notch) => {
    const n = 40,
      wob = rnd() * 6;
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 * PI,
        rr = r * (1 + 0.04 * Math.sin(a * 5 + wob) + 0.03 * Math.sin(a * 9 + wob * 2)) * (1 - shift * 0.25 * Math.max(0, Math.sin(a * 7 + wob)));
      if (notch && Math.abs(((a - notch + PI) % (2 * PI)) - PI) < 0.09) c.lineTo(x, y);
      else c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `hsl(${hue} 42% ${light + 12}%)`);
    g.addColorStop(0.7, `hsl(${hue} 46% ${light}%)`);
    g.addColorStop(1, `hsl(${hue - 8} 40% ${light - 9}%)`);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = `hsla(${hue} 30% ${light + 22}% / 0.5)`;
    c.lineWidth = 1.2;
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * 2 * PI + 0.2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
      c.stroke();
    }
    c.fillStyle = `hsl(${hue} 30% ${light + 25}%)`;
    c.beginPath();
    c.arc(x, y, r * 0.07, 0, 2 * PI);
    c.fill();
  };
  if (season.dead >= 0.5) return paint(512, 512, (c) => lotusDead(c, rnd));
  return paint(512, 512, (c) => {
    for (const cx of [0, 256]) {
      for (let j = 0; j < 9; j++) {
        const r = 26 + rnd() * 36,
          x = cx + r + rnd() * (256 - 2 * r),
          y = r + rnd() * (256 - 2 * r);
        leaf(c, x, y, r, hueOf(88 + rnd() * 18), lightOf(24 + rnd() * 10), rnd() * 2 * PI);
      }
    }
    // A raised leaf: waxy, blue-green and slightly cupped.
    leaf(c, 128, 384, 120, hueOf(100), lightOf(34), 0);
    const sheen = c.createRadialGradient(108, 364, 4, 128, 384, 120);
    sheen.addColorStop(0, '#e8f2df55');
    sheen.addColorStop(1, '#e8f2df00');
    c.fillStyle = sheen;
    c.fillRect(8, 264, 240, 240);
    // A flower on its stalk, seen from the side; once the petals drop, a seed pod.
    c.fillStyle = shift > 0.5 ? '#5a4a2e' : '#4b5a2b';
    c.fillRect(381, 330, 6, 182);
    if (shift > 0.5) {
      lotusPod(c, 384, 336, 1.1);
      return;
    }
    for (let i = 0; i < 7; i++) {
      const a = ((i - 3) / 3) * 0.95,
        g = c.createLinearGradient(384, 340, 384 + Math.sin(a) * 70, 340 - Math.cos(a) * 90);
      g.addColorStop(0, '#fff4f2');
      g.addColorStop(0.6, '#f6b8c6');
      g.addColorStop(1, '#e0638a');
      c.fillStyle = g;
      c.save();
      c.translate(384, 340);
      c.rotate(a);
      c.beginPath();
      c.ellipse(0, -46, 24 - Math.abs(i - 3) * 2, 50, 0, 0, 2 * PI);
      c.fill();
      c.restore();
    }
  });
}
// A seed pod: an inverted cone with a flat, holed top, dark brown, its
// stalk's top at (x, y).
function lotusPod(c, x, y, k) {
  c.fillStyle = '#3e3022';
  c.beginPath();
  c.moveTo(x - 4 * k, y + 6 * k);
  c.lineTo(x - 30 * k, y - 26 * k);
  c.quadraticCurveTo(x, y - 36 * k, x + 30 * k, y - 26 * k);
  c.lineTo(x + 4 * k, y + 6 * k);
  c.closePath();
  c.fill();
  c.fillStyle = '#5c4a34';
  c.beginPath();
  c.ellipse(x, y - 27 * k, 29 * k, 7 * k, 0, 0, 2 * PI);
  c.fill();
  c.fillStyle = '#1e1812';
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    c.beginPath();
    c.ellipse(x + Math.cos(a) * 17 * k * ((i % 3) / 2 + 0.2), y - 27 * k + Math.sin(a) * 3.6 * k, 3 * k, 1.6 * k, 0, 0, 2 * PI);
    c.fill();
  }
}
// The dead field's cells, drawn tan to dark brown, standing ones rising from
// the foot of their cell (the water line).
function lotusDead(c, rnd) {
  const stalk = (points, w, tone) => {
    c.strokeStyle = tone;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.stroke();
    // Light down one side of each stalk.
    c.strokeStyle = 'rgba(214,190,150,0.35)';
    c.lineWidth = w * 0.35;
    c.beginPath();
    c.moveTo(points[0][0] - w * 0.2, points[0][1]);
    for (const p of points.slice(1)) c.lineTo(p[0] - w * 0.2, p[1]);
    c.stroke();
  };
  // A dry leaf folded down like a shut umbrella, crumpled, hanging from (x, y).
  const folded = (x, y, len, wide, lean) => {
    const tip = [x + lean * len, y + len];
    for (let k = 0; k < 5; k++) {
      const f = (k - 2) / 2,
        tone = ['#6f5a40', '#8a7252', '#a08660', '#7d664a', '#5e4c36'][k];
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + f * wide * 0.7 + lean * len * 0.4, y + len * 0.45, tip[0] + f * wide * 0.5 + (rnd() - 0.5) * 6, tip[1] - rnd() * 10);
      c.lineTo(tip[0] + (f + 0.5) * wide * 0.45, tip[1] - 4 - rnd() * 12);
      c.closePath();
      c.fill();
    }
    c.strokeStyle = 'rgba(40,30,20,0.5)';
    c.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(tip[0] + ((k - 2.5) / 2.5) * wide * 0.5, tip[1] - 6 - rnd() * 8);
      c.stroke();
    }
  };
  // Top left: rotting pads, flat on the water, dark and broken.
  for (let j = 0; j < 12; j++) {
    const r = 16 + rnd() * 30,
      x = r + rnd() * (256 - 2 * r),
      y = r + rnd() * (256 - 2 * r);
    c.fillStyle = `hsl(${26 + rnd() * 12} ${22 + rnd() * 14}% ${10 + rnd() * 9}%)`;
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * 2 * PI,
        rr = r * (0.55 + 0.45 * Math.abs(Math.sin(a * 3 + j))) * (0.8 + 0.25 * rnd());
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.fill();
  }
  // Top right: a clump of broken stalks, several snapped and folded over.
  for (let j = 0; j < 6; j++) {
    const x = 300 + rnd() * 168,
      h = 120 + rnd() * 120,
      kink = 252 - h * (0.55 + 0.35 * rnd()),
      fall = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 1.6),
      l = 30 + rnd() * 60;
    stalk([[x, 254], [x + (rnd() - 0.5) * 8, kink], [x + Math.sin(fall) * l, kink - Math.cos(fall) * l]], 3.2, ['#6e5c46', '#8a7558', '#5a4a38'][j % 3]);
  }
  // Thin stalks, standing, leaning or snapped, behind what each cell shows.
  const stalks = (x0, x1, n) => {
    for (let j = 0; j < n; j++) {
      const x = x0 + rnd() * (x1 - x0),
        h = 70 + rnd() * 170,
        kink = 510 - h,
        fall = (rnd() - 0.5) * (rnd() < 0.5 ? 4 : 0.8),
        l = 20 + rnd() * 50;
      stalk([[x, 512], [x + (rnd() - 0.5) * 14, kink], [x + Math.sin(fall) * l, kink - Math.cos(fall) * l]], 2.2 + rnd() * 1.4, ['#6e5c46', '#8a7558', '#5a4a38', '#77664e'][j % 4]);
    }
  };
  stalks(12, 244, 7);
  stalks(268, 500, 6);
  // Bottom left: stalks bent over at the top, their dead leaves hanging.
  stalk([[132, 510], [128, 360], [116, 336]], 4.2, '#6a563e');
  folded(114, 334, 92, 52, -0.22);
  stalk([[60, 510], [64, 420], [44, 398]], 3.4, '#7a6448');
  folded(42, 396, 64, 36, 0.15);
  stalk([[196, 510], [190, 300], [214, 286]], 3.4, '#665240');
  folded(214, 286, 70, 40, 0.3);
  // Bottom right: a seed pod held up on its stalk, and a bare one leaning.
  stalk([[384, 510], [382, 400], [386, 338]], 4.6, '#5e4c36');
  lotusPod(c, 386, 340, 0.8);
  stalk([[440, 510], [452, 420], [470, 360]], 3, '#7c6648');
  stalk([[310, 510], [306, 380], [300, 326]], 3.6, '#5e4c36');
  lotusPod(c, 300, 328, 0.6);
}
function lotusBeds() {
  const pond = data.water.find(([outer]) => inside(-2300, 0, outer));
  if (!pond) return;
  const [outer, ...holes] = pond,
    rnd = random(1907),
    season = lotusSeason(),
    open = (x, z) => inside(x, z, outer) && !holes.some((h) => inside(x, z, h));
  const tints = [0xffffff, 0xe9f2da, 0xf6ffe8, 0xd8e6c6, 0xfff6dc];
  // The dead field thins towards spring as the stalks rot and fall.
  const dead = season.dead >= 0.5,
    keep = dead ? (typeof seasonDate === 'object' && seasonDate.doy < 180 ? 0.55 : 1) : 1,
    flowers = 0.04 + 0.07 * season.bloom;
  for (let n = 0; n < 15000; n++) {
    const x = -2470 + rnd() * 290,
      z = -112 + rnd() * 222,
      edge = -92 + 14 * Math.sin(x * 0.05) + 8 * Math.sin(x * 0.13 + 1);
    if (z < edge + rnd() * 10 || !open(x, z) || !open(x + 3, z + 1) || !open(x - 3, z - 1)) continue;
    const kind = rnd(),
      tint = tints[Math.floor(rnd() * tints.length)];
    if (dead) {
      if (rnd() > keep) continue;
      at(x, z, rnd() * 2 * PI, () => {
        if (kind < 0.24) {
          const s = 0.9 + rnd() * 1.3;
          quad(pos(-s / 2, 0.015, s / 2), pos(s / 2, 0.015, s / 2), pos(s / 2, 0.015, -s / 2), pos(-s / 2, 0.015, -s / 2), tint, 'lotus', 0.5, 0.5, 0, 0.5);
          return;
        }
        // Standing remains: a crossed pair, a cell each.
        const [ox, oy, h] = kind < 0.62 ? [0, 0, 0.8 + rnd() * 0.9] : kind < 0.86 ? [0.5, 0.5, 0.7 + rnd() * 0.8] : [0.5, 0, 0.9 + rnd() * 0.7],
          w = h * (0.8 + 0.3 * rnd()),
          flip = rnd() < 0.5;
        for (const a of [0, PI / 2])
          at(0, 0, a, () =>
            flip
              ? quad(pos(w / 2, -0.04, 0), pos(-w / 2, -0.04, 0), pos(-w / 2, h, 0), pos(w / 2, h, 0), tint, 'lotus', 0.5, 0.5, ox, oy)
              : quad(pos(-w / 2, -0.04, 0), pos(w / 2, -0.04, 0), pos(w / 2, h, 0), pos(-w / 2, h, 0), tint, 'lotus', 0.5, 0.5, ox, oy),
          );
      });
      continue;
    }
    // Young pads first float; the raised leaves stand up as summer comes.
    at(x, z, rnd() * 2 * PI, () => {
      if (kind < 0.5 + 0.46 * (1 - season.grow)) {
        const s = 1.5 + rnd() * 1.7,
          y = 0.02 + rnd() * 0.05,
          ox = rnd() < 0.5 ? 0 : 0.5;
        quad(pos(-s / 2, y, s / 2), pos(s / 2, y, s / 2), pos(s / 2, y, -s / 2), pos(-s / 2, y, -s / 2), tint, 'lotus', 0.5, 0.5, ox, 0.5);
      } else if (kind < 1 - flowers) {
        const s = 0.55 + rnd() * 0.75,
          h = 0.3 + rnd() * 1.05,
          tilt = (rnd() - 0.5) * 0.9,
          t = (Math.sin(tilt) * s) / 2,
          q = (Math.cos(tilt) * s) / 2;
        quad(pos(-s / 2, h - t, q), pos(s / 2, h - t, q), pos(s / 2, h + t, -q), pos(-s / 2, h + t, -q), tint, 'lotus', 0.5, 0.5, 0, 0);
        wall(0, 0, 0, 0.035, h, season.brown > 0.5 ? 0x6a5a3a : 0x55663a);
      } else {
        const h = 0.9 + rnd() * 0.6;
        for (const a of [0, PI / 2])
          at(0, 0, a, () => quad(pos(-0.3, 0, 0), pos(0.3, 0, 0), pos(0.3, h, 0), pos(-0.3, h, 0), white, 'lotus', 0.5, 0.5, 0.5, 0));
      }
    });
  }
}
// A concrete river wall with a stone coping and a dark tide line, wherever the
// bank of a large river borders the ward, and a paved apron behind it.
function riverWall() {
  for (const [outer] of data.water) {
    const xs = outer.filter((_, i) => !(i % 2));
    if (Math.max(...xs) - Math.min(...xs) < 1500) continue;
    edges(
      outer,
      (a, b, c, d) => {
        const len = Math.hypot(c - a, d - b);
        if (len < 0.5) return;
        const nx = -(d - b) / len,
          nz = (c - a) / len,
          mx = (a + c) / 2,
          mz = (b + d) / 2,
          side = inside(mx + nx * 2, mz + nz * 2, outer) ? -1 : 1;
        if (!inside(mx + side * nx * 4, mz + side * nz * 4, data.border)) return;
        segment(a, b, c, d, (l) => {
          box(0, -0.6, side * 0.32, l + 0.64, 1.32, 0.64, 0xbebcbb, 'embankment');
          box(0, 0.72, side * 0.35, l + 0.7, 0.1, 0.78, 0xbeb8ac);
          floor(0, -0.03, side * 2.5, l, 3.6, 0xc7c1b9, 'paving', 4.9);
        });
      },
      true,
    );
  }
}
// The far half of the rivers as water, and a wall along the far bank.
function riverFarWater() {
  const g = buf('water');
  for (const q of riverFarQuads()) {
    const n = g.p.length / 3;
    for (let i = 0; i < 8; i += 2) {
      g.p.push(q[i], 0.003, q[i + 1]);
      g.c.push(1, 1, 1);
      g.u.push(q[i] / 9, -q[i + 1] / 9);
    }
    g.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
    // The far bank faces back across the river.
    segment(q[6], q[7], q[4], q[5], (l) => {
      box(0, -0.6, -0.45, l + 0.9, 1.75, 0.9, 0xbebcbb, 'embankment');
      box(0, 1.15, -0.45, l + 0.95, 0.12, 1.0, 0xbeb8ac);
    });
  }
}
// A kerb of stone round Shinobazu's basins and islands: its face goes down
// into the water and its top stands a hand above the path.
function pondKerb() {
  for (const rings of data.water) {
    const xs = rings[0].filter((_, i) => !(i % 2));
    if (Math.max(...xs) > -1500 || Math.max(...xs) - Math.min(...xs) < 60) continue;
    for (const ring of rings)
      edges(
        ring,
        (a, b, c, d) => {
          const len = Math.hypot(c - a, d - b);
          if (len < 0.3) return;
          const nx = -(d - b) / len,
            nz = (c - a) / len,
            side = rings.some(([], k) => k === 0) && inside((a + c) / 2 + nx * 0.6, (b + d) / 2 + nz * 0.6, rings[0]) && !rings.slice(1).some((h) => inside((a + c) / 2 + nx * 0.6, (b + d) / 2 + nz * 0.6, h)) ? -1 : 1;
          segment(a, b, c, d, (l) => box(0, -0.55, side * 0.22, l + 0.44, 0.88, 0.44, 0xb3aea4, 'embankment'));
        },
        true,
      );
  }
}
// The walls by the water: dark and glossy where the water has wet them, a
// band of algae and silt at the waterline, rust-brown streaks run down from
// the coping, and the wet edge rises and falls as the waves lap at it.
function embankmentShader(shader) {
  shader.uniforms.waterTime = lifeTime;
  shader.uniforms.waterNoise = waterLane.noise;
  shader.fragmentShader = 'uniform float waterTime;uniform sampler2D waterNoise;\n' + shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
    // The concrete in true size, from where the point is.
    float embAlong = dot(site.xz, vec2(.707, .707)) + dot(site.xz, vec2(-.707, .707)) * .37;
    vec4 sampledDiffuseColor = texture2D(map, vec2(embAlong, site.y) / 3.2);
    diffuseColor *= sampledDiffuseColor;`,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
    vec4 embN = texture(waterNoise, vec2(embAlong / 9., site.y / 3.));
    vec4 embS = texture(waterNoise, vec2(embAlong / 2.3, .5));
    // The lap: the wet edge rides up and down with the waves.
    float lap = .2 + .07 * sin(waterTime * 1.7 + embAlong * .9) + .05 * sin(waterTime * 2.9 - embAlong * 2.3) + .12 * embN.r;
    float wet = 1. - smoothstep(lap, lap + .05 + .25 * embN.g, site.y);
    float algae = (1. - smoothstep(.04, .2 + .1 * embN.b, site.y)) * smoothstep(-.35, -.05, site.y);
    float streak = smoothstep(.55, .8, embS.r) * smoothstep(.1, .7, site.y) * (.4 + .6 * embN.a);
    diffuseColor.rgb *= 1. - .35 * streak;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.95, .82, .62), streak * .5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .085, .04) * (.7 + .6 * embN.r), algae * .85);
    diffuseColor.rgb *= mix(1., .42, wet);
    diffuseColor.rgb *= site.y < -.02 ? .55 : 1.;
    roughnessFactor = mix(roughnessFactor, .22, wet);`,
    );
}
function waterEdges() {
  const m = materials.embankment;
  if (m && !m.userData.embankment) {
    m.userData.embankment = true;
    const before = m.onBeforeCompile;
    m.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);
      embankmentShader(shader);
    };
    m.customProgramCacheKey = () => 'embankment';
  }
  combine(() => {
    lotusBeds();
    riverWall();
    riverFarWater();
    pondKerb();
  });
}
// The waves run on life time: while open water is near and in view, life
// has something moving to draw.
lifeMovers.push({
  water: true,
  move() {
    const n = waterLane.near;
    if (Math.hypot(player.x - n.x, player.z - n.z) > 4) {
      n.x = player.x;
      n.z = player.z;
      n.on = typeof nearWater === 'function' && nearWater(player.x, player.z);
    }
    return n.on && typeof reflectionWaterInView === 'function' && reflectionWaterInView();
  },
});
