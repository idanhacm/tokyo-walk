// Sky, aerial perspective and the far city.
//
// One shader paints the sky for each light. The clear sky deepens from the
// pale horizon of the haze to a blue zenith as the air along the view thins,
// with a glow and an aureole round the sun or moon; at night the haze is the
// glow of the city and a few stars show through. Clouds are generated once at
// load into one small map: fair-weather cumulus as heights above a flat base
// 1.5 km up, met by the view in a few steps, so they keep shaded bases, sunlit
// turrets and perspective toward the horizon, where the haze swallows them,
// and a veil of cirrus 9 km up. The same sky, prefiltered once per light,
// lights metal and water, so reflections agree with it. Fog becomes aerial
// perspective: the haze thins with height, so towers keep their tops, and
// takes the sky's colour in the direction of view, warmer toward a low sun.
// Every ward building beyond the streamed sectors stands as plain massing with
// a window pattern, and a generated city goes on past the border, so the
// horizon reads as a city in every direction.

const skyHaze = {
  // Shared by reference with every built-in material (see configureSky): the
  // horizon colour toward the sun with the haze height scale in metres, the
  // direction to the sun or moon with the forward-scattering exponent, and the
  // sky above the horizon band with the band's sharpness.
  toward: { x: 1, y: 1, z: 1, w: 320 },
  sun: { x: 0, y: 1, z: 0, w: 8 },
  dome: { x: 0, y: 0, z: 0, w: 6 },
};
// Per light: the sun or moon offset used by shadow(); colours in linear light
// for the zenith and the horizon away from and toward the sun; haze density
// per metre and height scale; the disc, a broad glow (colour, exponent) and a
// tight aureole (colour, sharpness) round it; the clouds' sunlit, shaded and
// from-below light, their haze per kilometre and cover; the cirrus colour and
// amount; stars and the strength of the sky's light on metal and water.
const skyModes = [
  {
    sun: [-60, 62, 85], zenith: [0.075, 0.15, 0.34], away: [0.5, 0.56, 0.64], toward: [0.8, 0.78, 0.74],
    density: 0.0007, height: 340, forward: 5, disc: [60, 55, 46, 0.99996],
    glow: [0.42, 0.38, 0.3, 14], aureole: [0.0026, 0.0023, 0.0018, 0.93],
    lit: [1.25, 1.21, 1.13], shade: [0.34, 0.38, 0.47], below: [0.1, 0.095, 0.09], haze: 0.05, cover: 1,
    cirrus: [1.15, 1.15, 1.18, 0.55], stars: 0, env: 0.4,
  },
  {
    sun: [82, 25, 46], zenith: [0.08, 0.085, 0.19], away: [0.52, 0.36, 0.38], toward: [1.7, 0.8, 0.34],
    density: 0.0009, height: 300, forward: 4, disc: [46, 22, 7, 0.99995],
    glow: [1.1, 0.5, 0.16, 9], aureole: [0.006, 0.0032, 0.0012, 0.9],
    lit: [2.0, 1.12, 0.78], shade: [0.17, 0.15, 0.25], below: [0.16, 0.11, 0.1], haze: 0.055, cover: 1,
    cirrus: [1.9, 1.0, 0.62, 0.6], stars: 0, env: 0.3,
  },
  {
    sun: [-60, 38, 86], zenith: [0.0024, 0.0038, 0.011], away: [0.085, 0.055, 0.052], toward: [0.08, 0.06, 0.07],
    density: 0.0008, height: 300, forward: 10, disc: [2.4, 2.35, 2.15, 0.99993],
    glow: [0.02, 0.024, 0.03, 60], aureole: [0.00012, 0.00013, 0.00016, 0.95],
    lit: [0.014, 0.016, 0.022], shade: [0.008, 0.009, 0.013], below: [0.034, 0.034, 0.038], haze: 0.07, cover: 1,
    cirrus: [0.05, 0.04, 0.04, 0.3], stars: 1, env: 0.75,
  },
];
// The air mass toward the horizon: 1 / (sin(elevation) + SKY_AIR).
const SKY_AIR = 0.035;
// Heights (share of the 1.6 km range) of the cloud map's distance fields.
const SKY_LEVELS = [0, 0.12, 0.26, 0.42];
const skyUniforms = {
  skyClouds: { value: null },
  skyDetail: { value: null },
  skyField: { value: null },
  skyAway: { value: new T.Color() },
  skyDepth: { value: new T.Vector3() },
  skyDepthNorm: { value: new T.Vector3() },
  hazeToward: { value: skyHaze.toward },
  hazeSun: { value: skyHaze.sun },
  hazeDome: { value: skyHaze.dome },
  skyDisc: { value: new T.Vector4() },
  skyGlow: { value: new T.Vector4() },
  skyAureole: { value: new T.Vector4() },
  skyLit: { value: new T.Vector4() },
  skyShade: { value: new T.Vector4() },
  skyBelow: { value: new T.Vector4() },
  skyCirrus: { value: new T.Vector4() },
  // Stars (reflections.js turns them off for its capture), moon, unused.
  skyNight: { value: new T.Vector4() },
};
const skyEnv = [];
const farUniforms = {
  farWindows: { value: new T.Vector4() },
  farSectors: { value: null },
  farBeacon: { value: new T.Vector4() },
};
// Lowest sector column and row, the origin of the sector map.
const farOrigin = [0, 0];
let skyDome = null,
  farMaterial = null,
  farLoadedSig = '';

// GLSL shared by the haze and the sky: the colour of the horizon seen in
// direction d (away from the sun it is the fog colour), and the plain sky
// behind a distant object, so a fully hazed tower melts into the sky.
const skyHazeColor = `
vec3 hazeHorizon(vec3 d, vec3 away) {
  float forward = pow(max(dot(d, hazeSun.xyz), 0.), max(hazeSun.w, 1.));
  return mix(away, hazeToward.rgb, forward);
}
vec3 hazeSky(vec3 d, vec3 away) {
  return mix(hazeDome.rgb, hazeHorizon(d, away), exp(-max(d.y, 0.) * max(hazeDome.w, .5)));
}`;

// Replace three's fog with aerial perspective, before any material compiles.
// The haze is applied to the lit colour, before tone mapping, so a fully hazed
// tower matches the horizon of the sky shader, which is tone mapped the same
// way. Shaders that skip opaque_fragment fall back to the fog chunk.
function skyChunks() {
  const C = T.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vHazeView;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\nvHazeView = mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor;
varying vec3 vHazeView;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear;
uniform float fogFar;
#endif
uniform vec4 hazeToward;
uniform vec4 hazeSun;
uniform vec4 hazeDome;
${skyHazeColor}
vec3 hazeMix(vec3 color) {
  // World-space offset from the eye: the view rotation is orthonormal.
  vec3 rel = vHazeView * mat3(viewMatrix);
  float dist = length(rel);
  #ifdef FOG_EXP2
  float scale = max(hazeToward.w, 1.);
  // Optical depth of exponential haze along the ray, thinner with height.
  float k = rel.y / scale;
  float shape = abs(k) > 1e-3 ? (1. - exp(-k)) / k : 1. - .5 * k;
  float fade = 1. - exp(-fogDensity * dist * shape * exp(-max(cameraPosition.y, 0.) / scale));
  #else
  float fade = smoothstep(fogNear, fogFar, dist);
  #endif
  return mix(color, hazeSky(rel / max(dist, 1e-4), fogColor), fade);
}
#endif`;
  C.opaque_fragment =
    C.opaque_fragment + '\n#ifdef USE_FOG\ngl_FragColor.rgb = hazeMix(gl_FragColor.rgb);\n#define HAZE_DONE\n#endif';
  C.fog_fragment = '#if defined(USE_FOG) && !defined(HAZE_DONE)\ngl_FragColor.rgb = hazeMix(gl_FragColor.rgb);\n#endif';
  // Built-in materials clone these uniforms when they compile. A plain object
  // is kept by reference, so one update reaches every material.
  for (const lib of Object.values(T.ShaderLib))
    if (lib.uniforms && 'fogDensity' in lib.uniforms) {
      lib.uniforms.hazeToward = { value: skyHaze.toward };
      lib.uniforms.hazeSun = { value: skyHaze.sun };
      lib.uniforms.hazeDome = { value: skyHaze.dome };
    }
}

// The cloud map, made once at load: one tile of 512 texels, 16 km on a side,
// repeated across the sky. Red is the height of the cumulus above their flat
// base (the whole range is 1.6 km), green the cirrus, which the shader lays
// out on a larger tile, and blue and alpha the slope of the cumulus.
function skyCloudMap(N = 512) {
  const rand = random(61423),
    L = 256,
    lattice = new Float32Array(L * L);
  for (let i = 0; i < L * L; i++) lattice[i] = rand();
  // Value noise over a tile of px by py cells (powers of two); o picks a
  // different part of the lattice.
  const noise = (x, y, px, py, o) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      fx = x - xi,
      fy = y - yi,
      x0 = xi & (px - 1),
      y0 = yi & (py - 1),
      x1 = (x0 + 1) & (px - 1),
      y1 = (y0 + 1) & (py - 1),
      ux = fx * fx * (3 - 2 * fx),
      uy = fy * fy * (3 - 2 * fy),
      r0 = ((y0 + o) & 255) * L,
      r1 = ((y1 + o) & 255) * L,
      ox = (o * 37) & 255,
      a = lattice[r0 + ((x0 + ox) & 255)],
      b = lattice[r0 + ((x1 + ox) & 255)],
      c = lattice[r1 + ((x0 + ox) & 255)],
      e = lattice[r1 + ((x1 + ox) & 255)];
    return a + (b - a) * ux + (c - a + (a - b - c + e) * ux) * uy;
  };
  const fbm = (u, v, fx, fy, octaves, o) => {
    let sum = 0,
      amp = 0.5,
      total = 0;
    for (let k = 0; k < octaves; k++) {
      sum += amp * noise(u * fx, v * fy, fx, fy, o + k * 23);
      total += amp;
      amp *= 0.5;
      fx *= 2;
      fy *= 2;
    }
    return sum / total;
  };
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // Heights in texels (31 m), kept as the tallest of flattened spheres.
  const h = new Float32Array(N * N),
    full = N / 10;
  const sphere = (cx, cy, cz, r, tall) => {
    const foot = cz < 0 ? Math.sqrt(Math.max(r * r - cz * cz, 0)) : r;
    for (let y = Math.floor(cy - foot); y <= Math.ceil(cy + foot); y++) {
      const row = (y & (N - 1)) * N,
        dy = y - cy;
      for (let x = Math.floor(cx - foot); x <= Math.ceil(cx + foot); x++) {
        const dx = x - cx,
          q = r * r - dx * dx - dy * dy;
        if (q <= 0) continue;
        const top = cz + tall * Math.sqrt(q),
          i = row + (x & (N - 1));
        if (top > h[i]) h[i] = top;
      }
    }
  };
  // A bulge with smaller bulges on its crown, down to a texel or two: the
  // cauliflower of a growing cumulus.
  const bulge = (x, y, z, r, depth) => {
    sphere(x, y, z, r, 0.92);
    if (depth <= 0 || r < 1.6) return;
    for (let k = 2 + Math.floor(rand() * (depth > 1 ? 4 : 3)); k > 0; k--) {
      const a = rand() * 2 * PI,
        // Up the crown rather than round its waist.
        e = 0.3 + 0.65 * rand(),
        s = r * (0.36 + 0.22 * rand()),
        reach = r - 0.45 * s,
        flat = Math.cos(e * PI * 0.5) * reach;
      bulge(x + Math.cos(a) * flat, y + Math.sin(a) * flat, z + 0.92 * Math.sin(e * PI * 0.5) * reach, s, depth - 1);
    }
  };
  // Where cumulus gather: broad patches drawn out east to west into loose
  // streets, bent by a slow warp, with open sky between.
  const crowd = (u, v) => {
    const w = fbm(u, v, 2, 2, 2, 7) - 0.5;
    return 0.6 * fbm(u + 0.1 * w, v + 0.3 * w, 2, 8, 3, 13) + 0.4 * fbm(u, v, 4, 4, 2, 19);
  };
  // Sizes from a power law: many small cumulus, fewer middling ones and a
  // few large; the large ones keep apart, the small ones fall anywhere
  // their crowd allows, fragments included.
  const R0 = 3.6,
    R1 = 40,
    slope = 1.05,
    clouds = [];
  let cover = 0;
  for (let k = 0; k < 5000 && cover < 0.2 * N * N; k++) {
    const x = rand() * N,
      y = rand() * N,
      R = R0 * Math.pow(1 - rand() * (1 - Math.pow(R0 / R1, slope)), -1 / slope),
      big = (R - R0) / (R1 - R0),
      c = crowd(x / N, y / N);
    if (rand() > smooth(0.42 + 0.1 * big, 0.58 + 0.1 * big, c)) continue;
    let near = false;
    if (R > 6)
      for (const o of clouds) {
        if (o.R < 6) continue;
        const dx = ((x - o.x + 1.5 * N) % N) - 0.5 * N,
          dy = ((y - o.y + 1.5 * N) % N) - 0.5 * N;
        if (dx * dx + dy * dy < (0.85 * (R + o.R)) ** 2) {
          near = true;
          break;
        }
      }
    if (near) continue;
    clouds.push({ x, y, R, big });
    cover += 2.4 * R * R;
  }
  for (const { x: cx, y: cy, R, big } of clouds) {
    // Height: low heaps when small; the large ones grow as tall as wide.
    const top = Math.min(R * (0.6 + 0.6 * rand()) * (0.75 + 2.2 * Math.sqrt(big)), 0.72 * full),
      stretch = 1 + 0.35 * rand();
    // The body: a broad, low dome cut by the base, with a lobe or two to
    // the side on the larger clouds, so no two outlines match.
    sphere(cx, cy, -0.5 * R, R, (0.3 * top + 0.5 * R) / R);
    for (let j = R > 7 ? 1 + Math.floor(rand() * 2.5) : 0; j > 0; j--) {
      const a = rand() * 2 * PI,
        r = R * (0.5 + 0.25 * rand());
      sphere(cx + Math.cos(a) * 0.6 * R * stretch, cy + Math.sin(a) * 0.6 * R, -0.5 * r, r, (0.22 * top + 0.5 * r) / r);
    }
    // Turrets heaped into a dome: tallest in the middle, low rounded
    // shoulders outside, each crowned with smaller bulges; a tall one is
    // broad as well, so no tower stands up like a spike.
    const turrets = Math.min(14, 2 + Math.round(R / 2.4));
    for (let j = 0; j < turrets; j++) {
      const a = rand() * 2 * PI,
        out = Math.sqrt(rand()) * 0.85,
        narrow = R * (0.2 + 0.2 * rand()) * (1.15 - 0.4 * (1 - out)),
        crest = top * Math.pow(1 - out * out, 0.7) * (0.6 + 0.4 * rand()),
        r = Math.max(narrow, 0.45 * (crest - 0.3 * top));
      bulge(cx + Math.cos(a) * out * R * stretch, cy + Math.sin(a) * out * R, Math.max(crest, 0.6 * r) - 0.92 * r, r, R > 12 ? 3 : 2);
    }
    // Fragments round the larger clouds, low on the base.
    if (R > 8)
      for (let j = 1 + Math.floor(rand() * (2 + R / 6)); j > 0; j--) {
        const a = rand() * 2 * PI,
          out = R * (1.05 + 0.6 * rand()),
          r = 1 + 2.2 * rand();
        bulge(cx + Math.cos(a) * out * stretch, cy + Math.sin(a) * out, -0.25 * r, r, 1);
      }
  }
  // Billows for the faces and edges of the cumulus, on a tile of their own:
  // round puffs on two scales, the larger of overlapping ones kept, so they
  // meet in creases. Green and blue hold the slope, for the light.
  const D = 256,
    puffs = new Float32Array(D * D),
    detail = new Uint8Array(D * D * 4);
  for (const [cells, weight, seed] of [
    [12, 0.62, 3],
    [28, 0.38, 5],
  ]) {
    const pick = random(seed * 7919),
      size = D / cells,
      best = new Float32Array(D * D);
    for (let k = 0; k < cells * cells; k++) {
      const cx = ((k % cells) + pick()) * size,
        cy = (Math.floor(k / cells) + pick()) * size,
        r = (0.55 + 0.45 * pick()) * size;
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
        const row = (y & (D - 1)) * D,
          dy = (y - cy) / r;
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
          const dx = (x - cx) / r,
            q = 1 - dx * dx - dy * dy;
          if (q > 0) {
            const i = row + (x & (D - 1)),
              dome = Math.sqrt(q);
            if (dome > best[i]) best[i] = dome;
          }
        }
      }
    }
    for (let i = 0; i < D * D; i++) puffs[i] += weight * best[i];
  }
  // Lumpy tops and ragged, broken edges: a fine noise eats into the thin
  // margins of every cloud, and a broad one swells some and shrinks others.
  for (let i = 0; i < N * N; i++)
    if (h[i] > 0) {
      const u = (i % N) / N,
        v = Math.floor(i / N) / N,
        thin = 1 - smooth(0, 10, h[i]);
      h[i] = Math.max(0, h[i] * (0.8 + 0.4 * fbm(u, v, 8, 8, 2, 17)) - (1 + 4 * thin) * (fbm(u, v, 64, 64, 2, 11) - 0.32));
    }
  // Bend the whole field by a slow warp, so no outline stays a circle and
  // no turret a ball: offsets on a coarse grid, eased between.
  const G = N / 8,
    warp = new Float32Array(2 * G * G),
    soft = new Float32Array(N * N);
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      warp[2 * (y * G + x)] = 7 * (fbm(x / G, y / G, 16, 16, 2, 31) - 0.5);
      warp[2 * (y * G + x) + 1] = 7 * (fbm(x / G, y / G, 16, 16, 2, 37) - 0.5);
    }
  const sample = (a, sx, sy, size, stride, c) => {
    const x0 = Math.floor(sx),
      y0 = Math.floor(sy),
      fx = sx - x0,
      fy = sy - y0,
      m = size - 1,
      r0 = (y0 & m) * size,
      r1 = ((y0 + 1) & m) * size,
      p = a[stride * (r0 + (x0 & m)) + c],
      q = a[stride * (r0 + ((x0 + 1) & m)) + c],
      u = a[stride * (r1 + (x0 & m)) + c],
      w = a[stride * (r1 + ((x0 + 1) & m)) + c];
    return (p + (q - p) * fx) * (1 - fy) + (u + (w - u) * fx) * fy;
  };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      soft[y * N + x] = sample(h, x + sample(warp, x / 8, y / 8, G, 2, 0), y + sample(warp, x / 8, y / 8, G, 2, 1), N, 1, 0);
  h.set(soft);
  // Soften each outline over a texel or two, so the base's edge does not
  // follow the texel grid when seen from close below.
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      soft[y * N + x] = 0.25 * h[y * N + ((x - 1) & (N - 1))] + 0.5 * h[y * N + x] + 0.25 * h[y * N + ((x + 1) & (N - 1))];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      h[y * N + x] = 0.25 * soft[((y - 1) & (N - 1)) * N + x] + 0.5 * soft[y * N + x] + 0.25 * soft[((y + 1) & (N - 1)) * N + x];
  // Cirrus at half resolution: long fibres bent by a slow warp, over part of
  // the sky.
  const M = N / 2,
    veil = new Float32Array(M * M);
  for (let y = 0; y < M; y++)
    for (let x = 0; x < M; x++) {
      const u = x / M,
        v = y / M,
        w = fbm(u, v, 4, 4, 2, 29) - 0.5,
        fibre = fbm(u + 0.08 * w, v + 0.35 * w, 4, 16, 4, 41),
        spread = fbm(u, v, 2, 2, 2, 53);
      veil[y * M + x] = clamp((fibre - 0.5) * 4, 0, 1) * clamp((spread - 0.42) * 5, 0, 1);
    }
  const out = new Uint8Array(N * N * 4),
    at = (x, y) => h[(y & (N - 1)) * N + (x & (N - 1))],
    cirrus = (x, y) => veil[(y % M) * M + (x % M)];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        cx = x >> 1,
        cy = y >> 1,
        f = (x & 1) * 0.5,
        g = (y & 1) * 0.5,
        c =
          (cirrus(cx, cy) * (1 - f) + cirrus(cx + 1, cy) * f) * (1 - g) +
          (cirrus(cx, cy + 1) * (1 - f) + cirrus(cx + 1, cy + 1) * f) * g;
      out[4 * i] = Math.min(255, Math.round((h[i] / full) * 255));
      out[4 * i + 1] = Math.round(c * 255);
      // The slope over two texels each way, smooth enough not to facet.
      out[4 * i + 2] = Math.round(127.5 + 21.25 * clamp((at(x + 2, y) + at(x + 1, y) - at(x - 1, y) - at(x - 2, y)) / 6, -6, 6));
      out[4 * i + 3] = Math.round(127.5 + 21.25 * clamp((at(x, y + 2) + at(x, y + 1) - at(x, y - 1) - at(x, y - 2)) / 6, -6, 6));
    }
  // Distance to where the cumulus stand taller than each of four heights,
  // for the shader to step through the clouds without stepping over one: an
  // exact distance transform (Felzenszwalb) at half resolution, rows then
  // columns, each padded with the wrapped tile; a cell counts as cloud if any
  // of its four texels does, so the steps stay short of every cloud.
  const H = N / 2,
    P = 24,
    n = H + 2 * P,
    field = new Uint8Array(H * H * 4),
    line = new Float64Array(n),
    dist = new Float64Array(n),
    v = new Int32Array(n),
    z = new Float64Array(n + 1),
    grid2 = new Float64Array(H * H),
    tallest = new Float32Array(H * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < H; x++)
      tallest[y * H + x] = Math.max(h[2 * y * N + 2 * x], h[2 * y * N + 2 * x + 1], h[(2 * y + 1) * N + 2 * x], h[(2 * y + 1) * N + 2 * x + 1]);
  const pass = () => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let s;
      while ((s = (line[q] + q * q - line[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])) <= z[k]) k--;
      v[++k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      dist[q] = (q - v[k]) ** 2 + line[v[k]];
    }
  };
  SKY_LEVELS.forEach((level, c) => {
    for (let y = 0; y < H; y++) {
      for (let q = 0; q < n; q++) line[q] = tallest[y * H + ((q - P) & (H - 1))] > level * full ? 0 : 1e9;
      pass();
      for (let x = 0; x < H; x++) grid2[y * H + x] = dist[x + P];
    }
    for (let x = 0; x < H; x++) {
      for (let q = 0; q < n; q++) line[q] = grid2[((q - P) & (H - 1)) * H + x];
      pass();
      for (let y = 0; y < H; y++) field[4 * (y * H + x) + c] = Math.round((Math.min(Math.sqrt(dist[y + P]), P) / P) * 255);
    }
  });
  const pf = (x, y) => puffs[(y & (D - 1)) * D + (x & (D - 1))];
  for (let y = 0; y < D; y++)
    for (let x = 0; x < D; x++) {
      const i = y * D + x;
      detail[4 * i] = Math.round(255 * clamp(pf(x, y), 0, 1));
      detail[4 * i + 1] = Math.round(127.5 + 127.5 * clamp((pf(x + 1, y) - pf(x - 1, y)) * 2, -1, 1));
      detail[4 * i + 2] = Math.round(127.5 + 127.5 * clamp((pf(x, y + 1) - pf(x, y - 1)) * 2, -1, 1));
      detail[4 * i + 3] = Math.round(255 * fbm(x / D, y / D, 8, 8, 3, 71));
    }
  const texture = (data, size, format) => {
    const map = new T.DataTexture(data, size, size, format, T.UnsignedByteType);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  };
  skyUniforms.skyDetail.value = texture(detail, D, T.RGBAFormat);
  const steps = texture(field, H, T.RGBAFormat);
  steps.minFilter = T.LinearFilter;
  steps.generateMipmaps = false;
  skyUniforms.skyField.value = steps;
  return texture(out, N, T.RGBAFormat);
}

function skyMaterial() {
  return new T.ShaderMaterial({
    name: 'Sky',
    uniforms: skyUniforms,
    side: T.DoubleSide,
    // Drawn after the opaque scene, at the far plane, so only the pixels
    // where the sky shows run its shader.
    depthWrite: false,
    fog: false,
    // One triangle over the whole view, each corner's direction from the
    // camera's inverse projection: no corner can fall in the camera's own
    // plane, as a box's could at headings like 45 degrees.
    vertexShader: `varying vec3 vSkyDir;
void main() {
  vec4 far = inverse(projectionMatrix) * vec4(position.xy, 1., 1.);
  vSkyDir = transpose(mat3(viewMatrix)) * (far.xyz / far.w);
  gl_Position = vec4(position.xy, .999999, 1.);
}`,
    fragmentShader: `uniform sampler2D skyClouds, skyDetail, skyField;
uniform vec3 skyAway, skyDepth, skyDepthNorm;
uniform vec4 hazeToward, hazeSun, hazeDome, skyDisc, skyGlow, skyAureole, skyLit, skyShade, skyBelow, skyCirrus, skyNight;
varying vec3 vSkyDir;
${skyHazeColor}
// Cloud layers in tiles of the cloud map per unit of horizontal offset over
// height: the cumulus base (1.5 km), the top of their range (3.1 km) and the
// cirrus (9 km on a tile two and a half times as large).
#define SKY_BASE .09375
#define SKY_TOP .19375
#define SKY_HIGH .225
#define SKY_STEPS 10
// The underside: flat where the cloud stands taller than SKY_FLAT, rising
// SKY_LIFT times as fast as the top falls below it, so the outline seen from
// below is where the top stands SKY_WAIST high.
#define SKY_FLAT .07
#define SKY_LIFT 1.4
#define SKY_WAIST ${(0.07 * 1.4) / 2.4}
// The least height of cloud that reaches a view at height t: its top, or
// near the base its floating underside.
float skyFloor(float t) {
  return max(t, SKY_FLAT - t / SKY_LIFT);
}
float skyHash(vec3 p) {
  p = fract(p * vec3(.1031, .103, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
// Henyey-Greenstein phase without its constant.
float skyPhase(float mu, float g) {
  float k = 1. + g * g - 2. * g * mu;
  return (1. - g * g) / (k * sqrt(k));
}
void main() {
  vec3 d = normalize(vSkyDir);
  float up = max(d.y, 0.), mu = dot(d, hazeSun.xyz);
  // Where the view meets the cumulus base, and the mip level of the cloud map
  // that a pixel's footprint there needs, found before any branch.
  vec2 dir = d.xz / max(d.y, .015), base = dir * SKY_BASE, fw = fwidth(base);
  float lod = log2(max(max(fw.x, fw.y) * 512., 1e-3));
  // The cumulus over that point. Thin cloud floats: its underside rises
  // from the flat base toward the outline (SKY_LIFT), so small clouds and
  // the margins of large ones have round bottoms.
  vec4 c = textureLod(skyClouds, base, lod), bill;
  // The clear sky: the horizon colour of the haze, deeper overhead where the
  // view crosses less air, with a broad glow and an aureole round the sun.
  vec3 horizon = mix(skyAway, hazeToward.rgb, pow(max(mu, 0.), max(hazeSun.w, 1.) * (1. + 4. * up)));
  vec3 sky = horizon * (1. - exp(-skyDepth / (up + ${SKY_AIR}))) * skyDepthNorm;
  sky += skyGlow.rgb * pow(max(mu, 0.), skyGlow.w) * (.35 + .65 * exp(-4. * up)) + skyAureole.rgb * skyPhase(mu, skyAureole.w);
  if (d.y < 0.) sky = mix(horizon, horizon * .82, smoothstep(0., -.3, d.y));
  vec3 clear = sky;
  // Sparse stars, washed out low over the city.
  if (skyNight.x > 0.) {
    vec3 g = d * 210.;
    vec3 cell = floor(g);
    float pick = skyHash(cell);
    vec3 at = cell + .2 + .6 * vec3(skyHash(cell + 7.1), skyHash(cell + 3.7), skyHash(cell + 1.3));
    float px = length(fwidth(g));
    float star = (1. - smoothstep(.25 * px, 1.1 * px, length(g - at))) * step(.9972, pick);
    sky += skyNight.x * star * (.2 + 1.3 * fract(pick * 173.)) * smoothstep(.12, .5, d.y)
      * mix(vec3(1., .86, .74), vec3(.78, .86, 1.), fract(pick * 71.));
  }
  // The disc of the sun or moon.
  float edge = max(fwidth(mu), 1e-6);
  float disc = smoothstep(skyDisc.w - edge, skyDisc.w + edge, mu);
  vec3 face = skyDisc.rgb;
  if (skyNight.y > 0.) {
    // Faint seas on the moon.
    vec3 q = normalize(d - hazeSun.xyz * mu) * acos(clamp(mu, -1., 1.)) * 9000.;
    float seas = smoothstep(.4, .9, skyHash(floor(q / 18.) + 4.)) * .25 + .2 * smoothstep(30., 0., length(q - vec3(20., 25., 0.)));
    face *= 1. - seas;
  }
  sky = mix(sky, face, disc);
  if (d.y > .02) {
    // Cirrus, bright toward the sun, fading into the haze low down.
    float veil = textureLod(skyClouds, dir * SKY_HIGH + vec2(.31, .67), lod + 1.263).g * skyCirrus.w * smoothstep(.02, .3, d.y);
    sky = mix(sky, skyCirrus.rgb * (.55 + .45 * skyPhase(mu, .6)), veil);
    // Cumulus: under a flat base, the view stops there. Otherwise step along
    // the view by the distance to the nearest cloud at least as tall as the
    // view is high there, so no cloud is stepped over, until the view closes
    // in on the side or the underside of one.
    vec2 ahead = normalize(dir + 1e-6), q = base, qo = base;
    float rise = 1. / (.1 * max(length(dir), 1e-3)), t = 0., to = 0., f0 = c.r - SKY_FLAT, fp = -1.;
    if (f0 <= 0.) {
      for (int i = 0; i < SKY_STEPS; i++) {
        vec4 f = textureLod(skyField, q, 0.);
        vec3 w = clamp((t - vec3(${SKY_LEVELS[0]}, ${SKY_LEVELS[1]}, ${SKY_LEVELS[2]})) / vec3(${SKY_LEVELS[1] - SKY_LEVELS[0]}, ${SKY_LEVELS[2] - SKY_LEVELS[1]}, ${SKY_LEVELS[3] - SKY_LEVELS[2]}), 0., 1.);
        // Leaning to the lower level's distance, which never overshoots: in
        // half-resolution cells, less one for the cell's own extent.
        w *= w * w;
        float gap = max(mix(mix(mix(f.r, f.g, w.x), f.b, w.y), f.a, w.z) * ${24 / 256} - ${0.9 / 256}, 0.);
        if (gap < .002) {
          // At the outline of a cloud tall enough: inside it, or creep on.
          c = textureLod(skyClouds, q, lod);
          f0 = c.r - skyFloor(t);
          if (f0 > 0.) break;
          fp = f0;
        } else fp = -max(gap * rise, .001);
        // Short steps in height near the base, where undersides float.
        gap = t < SKY_FLAT ? min(max(gap, .003), max(.012 / rise, .0003)) : max(gap, .005);
        qo = q;
        to = t;
        q += ahead * gap;
        t += gap * rise;
        if (t > .8) break;
      }
      // Close in on the surface between the last point outside and the
      // first inside: halve the interval three times, then interpolate.
      if (f0 > 0.) {
        for (int k = 0; k < 3; k++) {
          vec2 qm = .5 * (qo + q);
          float tm = .5 * (to + t);
          vec4 cm = textureLod(skyClouds, qm, lod);
          if (cm.r > skyFloor(tm)) {
            q = qm;
            t = tm;
            f0 = cm.r - skyFloor(tm);
            c = cm;
          } else {
            qo = qm;
            to = tm;
            fp = cm.r - skyFloor(tm);
          }
        }
        float a = clamp(f0 / (f0 - min(fp, -.001)), 0., 1.);
        q = mix(q, qo, a);
        t = mix(t, to, a);
        c = textureLod(skyClouds, q, lod);
      }
    }
    if (f0 > 0.) {
      // Billows on the face, moving up a side with the height so that it
      // does not streak from its foot to its crown.
      vec2 bq = q * 4.2 + t * vec2(1.2, .8) + vec2(.13, .71);
      float blod = lod + .6 + log2(1. + t);
      bill = textureLod(skyDetail, bq, blod);
      vec4 fine = textureLod(skyDetail, bq * 2.5 + vec2(.37, .19), blod + 1.32);
      bill = mix(bill, fine, .45);
      // The face: the top's slope a little blurred, bent by the billows; an
      // underside faces down, turning out toward its rounded margin.
      vec2 slope = (textureLod(skyClouds, q, lod + 1.).ba - .5) * 12., g = (bill.gb - .5) * 2.;
      float under = 1. - smoothstep(SKY_WAIST - .01, SKY_WAIST + .02, t),
        lift = SKY_LIFT * (1. - smoothstep(SKY_FLAT, SKY_FLAT + .05, c.r));
      vec3 n = normalize(mix(vec3(-slope.x - 4.5 * g.x, 1., -slope.y - 4.5 * g.y), vec3(-lift * slope.x - 2. * g.x, -1., -lift * slope.y - 2. * g.y), under));
      // How much cloud the view crosses past where it enters: look 60 m,
      // 160 m and 450 m on along it. A view that grazes a crown or a thin
      // margin soon leaves the cloud and sees through.
      float in1 = textureLod(skyClouds, q + d.xz * .00375, lod).r - skyFloor(t + d.y * .0375),
        in2 = textureLod(skyClouds, q + d.xz * .01, lod).r - skyFloor(t + d.y * .1),
        in3 = textureLod(skyClouds, q + d.xz * .028, lod + .5).r - skyFloor(t + d.y * .28),
        deep = max(28. * max(in1, 0.) + 22. * max(in2, 0.) + 12. * max(in3, 0.) + 2.2 * (bill.r - .6), 0.);
      float hit = 1. - exp(-deep - 3. * max(-dot(n, d) - .1, 0.) * deep);
      hit *= skyLit.w;
      // Sunlight wrapped round the billowed face, dimmed by the cloud
      // between the face and the sun: looks 50 m, 160 m and 480 m up toward
      // it. What it loses comes through as a diffuse glow, dimmer through
      // thick cloud.
      vec2 toSun = hazeSun.xz / max(hazeSun.y, .12) * .1;
      float s1 = textureLod(skyClouds, q + toSun * .03, lod).r - t - .03,
        s2 = textureLod(skyClouds, q + toSun * .1, lod + .5).r - t - .1,
        s3 = textureLod(skyClouds, q + toSun * .3, lod + 1.5).r - t - .3,
        sunPath = 30. * max(s1, 0.) + 10. * max(s2, 0.) + 4. * max(s3, 0.),
        direct = clamp(dot(n, hazeSun.xyz) * mix(.6, .8, under) + mix(.4, .2, under), 0., 1.) * exp(-sunPath),
        glow = (.12 + .3 * exp(-.3 * sunPath)) * (1. - direct);
      // The sky reaches less into folds between bulges and under a tall
      // cloud's bulk.
      float around = textureLod(skyClouds, q, lod + 2.5).r,
        fold = 1. - .5 * smoothstep(0., .12, around - max(t, c.r) + .02),
        hidden = 1. - .45 * smoothstep(0., .2, around - t),
        // The lowest hundred metres or so of every cloud are greyer.
        bottom = mix(.5, 1., smoothstep(0., .1, t - .5 * SKY_WAIST));
      // Billows: brighter crowns, darker creases; mottled undersides.
      float crown = mix(.5 + bill.r, .7 + .6 * bill.a, under);
      vec3 cloud = skyLit.rgb * ((direct + glow) * crown * mix(1., fold, .6) * bottom
          // Light through the thin margins: a silver lining toward the sun.
          + (.05 + .15 * skyPhase(mu, .75)) * exp(-.6 * deep))
        + skyShade.rgb * (.55 + .45 * n.y) * fold * hidden * mix(1., bottom, .5) * (.8 + .4 * bill.r)
        + skyBelow.rgb * (.5 - .5 * n.y) * mix(1., 1.4 * exp(-5. * d.y), skyBelow.w);
      // Haze between the eye and the cloud.
      cloud = mix(clear, cloud, exp(-(1.5 + 1.6 * t) / max(d.y, .02) * skyShade.w));
      sky = mix(sky, cloud, hit);
    }
  }
  gl_FragColor = vec4(sky, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

// Runs after the ward's materials exist and before the first frame.
function configureSky() {
  skyChunks();
  // The photo no longer paints the sky, but rooms still reflect it
  // (rooms-interiors.js): keep it sampled as before.
  const photo = textures.sky;
  photo.wrapS = T.RepeatWrapping;
  photo.generateMipmaps = false;
  photo.minFilter = T.LinearFilter;
  photo.needsUpdate = true;
  skyUniforms.skyClouds.value = skyCloudMap();
  const cover = new T.BufferGeometry();
  cover.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  skyDome = new T.Mesh(cover, skyMaterial());
  skyDome.frustumCulled = false;
  // Last of the opaque scene: the depth test leaves out what stands in front.
  skyDome.renderOrder = 1e9;
  skyDome.layers.enable(1);
  scene.add(skyDome);
  // Prefilter the sky once per light for reflections and image lighting.
  const env = new T.Scene(),
    pmrem = new T.PMREMGenerator(renderer);
  env.add(new T.Mesh(skyDome.geometry, skyDome.material));
  const tone = renderer.toneMapping;
  for (let n = 0; n < skyModes.length; n++) {
    skyUniformsFor(n, true);
    skyEnv[n] = pmrem.fromScene(env, 0, 0.1, 100, { size: 128 }).texture;
  }
  renderer.toneMapping = tone;
  pmrem.dispose();
  // Keep the far massing in step with the streamed sectors on every render.
  scene.onBeforeRender = farSync;
}
// The clear sky's fall from the horizon to the zenith, per colour channel:
// the share of the horizon's light at sine of elevation `up` for optical
// depth `tau` (1 at the horizon).
function skyProfile(tau, up) {
  return (1 - Math.exp(-tau / (up + SKY_AIR))) / (1 - Math.exp(-tau / SKY_AIR));
}
function skyUniformsFor(n, forEnvironment = false) {
  const s = skyModes[n],
    u = skyUniforms,
    d = new T.Vector3(...s.sun).normalize();
  Object.assign(skyHaze.sun, { x: d.x, y: d.y, z: d.z, w: s.forward });
  Object.assign(skyHaze.toward, { x: s.toward[0], y: s.toward[1], z: s.toward[2], w: s.height });
  u.skyAway.value.setRGB(...s.away);
  // Optical depth per channel that takes the overhead horizon colour (the
  // haze straight up) to the zenith colour.
  const overhead = s.away.map((a, i) => a + (s.toward[i] - a) * Math.max(d.y, 0) ** s.forward),
    tau = s.zenith.map((z, i) => {
      const want = clamp(z / overhead[i], SKY_AIR * 1.1, 0.98);
      let lo = 1e-4,
        hi = 20;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        if (skyProfile(mid, 1) < want) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    });
  u.skyDepth.value.set(...tau);
  u.skyDepthNorm.value.set(...tau.map((t) => 1 / (1 - Math.exp(-t / SKY_AIR))));
  // The haze on far objects is the cheaper mix of a dome colour and the
  // horizon (skyHazeColor): fit it to the clear sky over the lowest 17
  // degrees, where buildings stand against it.
  let best = Infinity;
  for (let band = 1; band <= 40; band += 0.5) {
    const dome = [0, 0, 0];
    let error = 0;
    for (let c = 0; c < 3; c++) {
      let num = 0,
        den = 0;
      const samples = [];
      for (let k = 0; k <= 20; k++) {
        const up = (k / 20) ** 2 * 0.3,
          e = Math.exp(-up * band),
          w = 1 / (1 + 20 * up);
        samples.push([up, e, w]);
        num += w * (1 - e) * s.away[c] * (skyProfile(tau[c], up) - e);
        den += w * (1 - e) ** 2;
      }
      dome[c] = Math.max(0, num / Math.max(den, 1e-9));
      for (const [up, e, w] of samples) error += w * (dome[c] * (1 - e) + s.away[c] * (e - skyProfile(tau[c], up))) ** 2;
    }
    if (error < best) {
      best = error;
      Object.assign(skyHaze.dome, { x: dome[0], y: dome[1], z: dome[2], w: band });
    }
  }
  // Clamp the disc in the prefiltered map, so glossy surfaces do not sparkle.
  const disc = forEnvironment ? Math.min(1, 8 / s.disc[0]) : 1;
  u.skyDisc.value.set(s.disc[0] * disc, s.disc[1] * disc, s.disc[2] * disc, s.disc[3]);
  u.skyGlow.value.set(...s.glow);
  u.skyAureole.value.set(...s.aureole);
  u.skyLit.value.set(...s.lit, s.cover);
  u.skyShade.value.set(...s.shade, s.haze);
  u.skyBelow.value.set(...s.below, n === 2 ? 1 : 0);
  u.skyCirrus.value.set(...s.cirrus);
  u.skyNight.value.set(s.stars, n === 2 ? 1 : 0, 0, 0);
}
// Called by setLight() after the ward has set its own lighting.
function skyLight(n) {
  if (!skyDome) return;
  const s = skyModes[n];
  skyUniformsFor(n);
  scene.background = null;
  scene.environment = skyEnv[n];
  scene.environmentIntensity = s.env;
  scene.fog.color.setRGB(...s.away);
  scene.fog.density = s.density;
  farUniforms.farWindows.value.set([0, 0.1, 0.3][n], [0, 0.7, 0.95][n], [0.6, 0.45, 0.3][n], [0, 1, 3.2][n]);
  farUniforms.farBeacon.value.set([0, 0.5, 1][n], s.density, 0, 0);
}

// ---------------------------------------------------------------------------
// The far city. Walls only: from the street no roof is ever seen. Buildings
// share vertices around each footprint; the shader takes flat normals from
// screen derivatives. A building whose sector is streamed in detail is folded
// away in the vertex shader, so nothing is drawn twice.
// Chunk sizes per tier: low buildings (drawn only near the eye), the rest of
// the ward, and the rest of the generated city outside it.
const farChunks = [660, 1760, 3520],
  farNear = [];
function farCity() {
  const chunks = new Map(),
    beacons = [];
  let sx0 = Infinity,
    sz0 = Infinity,
    sx1 = -Infinity,
    sz1 = -Infinity;
  for (const s of sectors.values()) {
    const ix = Math.floor(s.x / size),
      iz = Math.floor(s.z / size);
    sx0 = Math.min(sx0, ix);
    sz0 = Math.min(sz0, iz);
    sx1 = Math.max(sx1, ix);
    sz1 = Math.max(sz1, iz);
  }
  const cols = sx1 - sx0 + 1,
    rows = sz1 - sz0 + 1;
  farOrigin[0] = sx0;
  farOrigin[1] = sz0;
  const map = new T.DataTexture(new Uint8Array(cols * rows), cols, rows, T.RedFormat, T.UnsignedByteType);
  map.needsUpdate = true;
  farUniforms.farSectors.value = map;
  const chunk = (x, z, tier) => {
    const key = tier * 1e6 + Math.floor(x / farChunks[tier]) * 1000 + Math.floor(z / farChunks[tier]);
    if (!chunks.has(key)) chunks.set(key, { p: [], a: [], i: [], tier });
    return chunks.get(key);
  };
  // One footprint ring as walls from y0 to y1. Seeds pick tone and lit windows.
  const walls = (ring, y0, y1, floorHeight, seed, sector, tier = 1) => {
    const n = ring.length / 2;
    let area = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area += ring[2 * i] * ring[2 * j + 1] - ring[2 * j] * ring[2 * i + 1];
    }
    let cx = 0,
      cz = 0;
    for (let i = 0; i < n; i++) {
      cx += ring[2 * i] / n;
      cz += ring[2 * i + 1] / n;
    }
    const c = chunk(cx, cz, tier),
      base = c.p.length / 3;
    let u = 0;
    for (let k = 0; k <= n; k++) {
      // Walk the ring so that every wall faces outwards.
      const i = (area > 0 ? n - (k % n) : k) % n,
        x = ring[2 * i],
        z = ring[2 * i + 1];
      if (k) {
        const prev = c.p.length - 6;
        u += Math.hypot(x - c.p[prev], z - c.p[prev + 2]);
      }
      c.p.push(x, y0, z, x, y1, z);
      c.a.push(u, floorHeight, seed, sector, u, floorHeight, seed, sector);
      if (k) {
        const v = base + 2 * k;
        c.i.push(v - 2, v, v + 1, v - 2, v + 1, v - 1);
      }
    }
  };
  for (const s of sectors.values()) {
    const sector = Math.floor(s.x / size) - sx0 + (Math.floor(s.z / size) - sz0) * cols;
    for (const b of s.buildings) {
      walls(b.p, 0, b.height, b.height / b.floors, (b.seed % 9973) / 9973, sector, b.height < 12 ? 0 : 1);
      if (b.height > 44) farBeacons(beacons, b.p, b.height);
    }
  }
  farOuterCity(walls, beacons);
  farMaterial = new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  farMaterial.onBeforeCompile = farShader;
  farMaterial.customProgramCacheKey = () => 'farCity';
  for (const c of chunks.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(c.p, 3));
    g.setAttribute('farInfo', new T.Float32BufferAttribute(c.a, 4));
    g.setIndex(c.i);
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, farMaterial);
    mesh.matrixAutoUpdate = false;
    if (!c.tier) farNear.push(mesh);
    scene.add(mesh);
  }
  farGround();
  if (typeof wardSkyline === 'function') wardSkyline(beacons);
  farLights(beacons);
}
// Red aviation lights on the corners of a tall roof.
function farBeacons(list, ring, height) {
  const n = ring.length / 2,
    step = Math.max(1, Math.floor(n / 4));
  for (let i = 0; i < n && list.length < 4000; i += step) list.push(ring[2 * i], height + 0.6, ring[2 * i + 1]);
}
function farShader(shader) {
  shader.uniforms.farWindows = farUniforms.farWindows;
  shader.uniforms.farSectors = farUniforms.farSectors;
  shader.vertexShader =
    'attribute vec4 farInfo;\nuniform sampler2D farSectors;\nvarying vec3 vFarInfo;\nvarying float vFarY;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  vFarInfo = farInfo.xyz;
  vFarY = position.y;
  if (farInfo.w >= 0.) {
    int id = int(farInfo.w + .5), cols = textureSize(farSectors, 0).x;
    if (texelFetch(farSectors, ivec2(id % cols, id / cols), 0).r > .5) gl_Position = vec4(0., 0., 2., 1.);
  }`,
    );
  shader.fragmentShader =
    'uniform vec4 farWindows;\nvarying vec3 vFarInfo;\nvarying float vFarY;\n' +
    `float farHash(vec2 p) { return fract(sin(dot(p, vec2(41.37, 289.13))) * 43758.55); }
vec3 farTone(float s) {
  float k = fract(s * 5.31);
  vec3 c = k < .28 ? vec3(.5, .47, .42) : k < .48 ? vec3(.41, .41, .4) : k < .62 ? vec3(.45, .39, .33)
    : k < .8 ? vec3(.56, .55, .52) : k < .9 ? vec3(.3, .27, .25) : vec3(.38, .41, .45);
  return c * (.42 + .36 * fract(s * 17.9));
}\n` +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  diffuseColor.rgb *= farTone(vFarInfo.z);
  vec2 cellUV = vec2(vFarInfo.x / 3.5, vFarY / max(vFarInfo.y, 2.));
  vec2 cellW = fwidth(cellUV);
  float sharp = clamp(1.7 - 2.2 * max(cellW.x, cellW.y), 0., 1.);
  vec2 f = fract(cellUV);
  vec2 lo = smoothstep(vec2(.16, .3) - cellW, vec2(.16, .3) + cellW, f);
  vec2 hi = 1. - smoothstep(vec2(.84, .8) - cellW, vec2(.84, .8) + cellW, f);
  float pane = mix(.24, lo.x * lo.y * hi.x * hi.y, sharp) * step(.8, cellUV.y);
  float lot = farHash(floor(cellUV) + vFarInfo.z * 113.);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .09, .12), pane * farWindows.z);
  // Streets between blocks stay in shade.
  diffuseColor.rgb *= mix(.5, 1., smoothstep(-2., 16., vFarY));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  float share = farWindows.x * (.1 + 1.3 * fract(vFarInfo.z * 7.13) * fract(vFarInfo.z * 3.71));
  // Unresolved windows glow at less than their average: most of a far
  // facade is dark wall and frame.
  float lit = mix(share * .4, step(1. - share, lot), sharp);
  vec3 lamp = mix(vec3(1., .6, .3), vec3(.62, .7, .82), step(.75, fract(lot * 9.7)));
  totalEmissiveRadiance += lamp * pane * lit * farWindows.y;`,
      );
}
// Before each render: leave out batches beyond 640 m, as the old far plane
// did, and low far buildings away from the eye; then fold away the far
// massing of every sector the city has streamed in detail.
function farSync(renderer, scene, camera) {
  const eye = camera.position;
  for (const child of scene.children) {
    // Only static batches from combine(): moving figures keep their own state.
    if (!child.isGroup || child.position.lengthSq() || !child.children.every((m) => m.isMesh)) continue;
    for (const m of child.children) {
      const sphere = m.geometry.boundingSphere;
      if (sphere) m.visible = sphere.distanceToPoint(eye) < 640;
    }
  }
  for (const m of farNear) m.visible = m.geometry.boundingSphere.distanceToPoint(eye) < 380;
  const map = farUniforms.farSectors.value;
  if (!map) return;
  let sig = '';
  for (const s of loaded) sig += s.x + ',' + s.z + ';';
  if (sig === farLoadedSig) return;
  farLoadedSig = sig;
  const data8 = map.image.data,
    cols = map.image.width;
  data8.fill(0);
  for (const s of loaded)
    data8[Math.floor(s.x / size) - farOrigin[0] + (Math.floor(s.z / size) - farOrigin[1]) * cols] = 255;
  map.needsUpdate = true;
}
// A plain ground ring past the streamed ground, so the far city stands on land.
function farGround() {
  const x0 = -mapFrame[0] - 640 + 150,
    z0 = -mapFrame[1] - 640 + 150,
    x1 = 1200 * mapFrame[2] - mapFrame[0] + 640 - 150,
    z1 = 1200 * mapFrame[2] - mapFrame[1] + 640 - 150,
    R = 12000,
    y = -0.45;
  const p = [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1, -R, y, -R, R, y, -R, R, y, R, -R, y, R];
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setIndex([4, 0, 5, 0, 1, 5, 5, 1, 6, 1, 2, 6, 6, 2, 7, 2, 3, 7, 7, 3, 4, 3, 0, 4]);
  const ground = new T.Mesh(g, new T.MeshLambertMaterial({ color: 0x8e8a84 }));
  ground.frustumCulled = false;
  scene.add(ground);
}
// Generated city outside the ward: dense low blocks near the border, larger
// blocks further out, and clusters of towers where a ward names a district.
function farOuterCity(walls, beacons) {
  const B = data.border,
    rand = random(90417),
    districts = typeof wardDistricts === 'function' ? wardDistricts() : [];
  let bx0 = Infinity,
    bz0 = Infinity,
    bx1 = -Infinity,
    bz1 = -Infinity;
  for (let i = 0; i < B.length; i += 2) {
    bx0 = Math.min(bx0, B[i]);
    bx1 = Math.max(bx1, B[i]);
    bz0 = Math.min(bz0, B[i + 1]);
    bz1 = Math.max(bz1, B[i + 1]);
  }
  // Border segments along water keep a river's far half clear of buildings.
  const wet = [];
  edges(
    B,
    (a, b, c, d) => {
      const mx = (a + c) / 2,
        mz = (b + d) / 2,
        l = Math.hypot(c - a, d - b) || 1,
        nx = (d - b) / l,
        nz = (a - c) / l;
      wet.push(data.water.some(([r]) => inside(mx + nx * 4, mz + nz * 4, r) || inside(mx - nx * 4, mz - nz * 4, r)));
    },
    true,
  );
  const reach = 4600,
    cell = 120,
    gx0 = bx0 - reach,
    gz0 = bz0 - reach,
    gw = Math.ceil((bx1 - bx0 + 2 * reach) / cell) + 1,
    gh = Math.ceil((bz1 - bz0 + 2 * reach) / cell) + 1;
  // Coarse distance to the border, and whether that border is a river bank.
  const field = new Float32Array(gw * gh),
    river = new Uint8Array(gw * gh);
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      const x = gx0 + i * cell,
        z = gz0 + j * cell;
      let best = Infinity,
        k = 0,
        hit = 0;
      edges(
        B,
        (a, b, c, d) => {
          const t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1),
            dist = Math.hypot(a + t * (c - a) - x, b + t * (d - b) - z);
          if (dist < best) {
            best = dist;
            hit = wet[k];
          }
          k++;
        },
        true,
      );
      field[i + j * gw] = inside(x, z, B) ? -best : best;
      river[i + j * gw] = hit;
    }
  const sample = (x, z) => {
    const u = clamp((x - gx0) / cell, 0, gw - 1.001),
      v = clamp((z - gz0) / cell, 0, gh - 1.001),
      i = Math.floor(u),
      j = Math.floor(v),
      fu = u - i,
      fv = v - j,
      f = (a, b) => field[a + b * gw];
    return [
      (f(i, j) * (1 - fu) + f(i + 1, j) * fu) * (1 - fv) + (f(i, j + 1) * (1 - fu) + f(i + 1, j + 1) * fu) * fv,
      river[Math.round(u) + Math.round(v) * gw],
    ];
  };
  const box = (x, z, w, d, angle, h, seed) => {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      ring = [];
    for (const [a, b] of [[-w, -d], [w, -d], [w, d], [-w, d]]) ring.push(x + (a * c - b * s) / 2, z + (a * s + b * c) / 2);
    return ring;
  };
  const clearOf = (ring, margin) => {
    for (let i = 0; i < ring.length; i += 2) {
      const [dist, wetBank] = sample(ring[i], ring[i + 1]);
      if (dist < margin || (wetBank && dist < 105) || inside(ring[i], ring[i + 1], B)) return false;
      if (typeof wardSkylineClear === 'function' && wardSkylineClear(ring[i], ring[i + 1])) return false;
    }
    return true;
  };
  const street = (x, z) => 0.35 * Math.sin(x / 1900 + 1.3) + 0.3 * Math.cos(z / 1500 - 0.4) + 0.12;
  const base = 30;
  for (let gz = gz0; gz < gz0 + gh * cell; gz += base)
    for (let gx = gx0; gx < gx0 + gw * cell; gx += base) {
      const [dist] = sample(gx, gz);
      if (dist < 12) continue;
      const spacing = dist < 450 ? 30 : dist < 1500 ? 60 : 130;
      if (rand() > (base / spacing) ** 2) continue;
      const x = gx + (rand() - 0.5) * base,
        z = gz + (rand() - 0.5) * base,
        w = spacing * (0.5 + rand() * 0.38),
        d = spacing * (0.45 + rand() * 0.4),
        h = clamp((dist < 450 ? 10.5 : dist < 1500 ? 14 : 17) * Math.exp(0.5 * (rand() + rand() + rand() - 1.5)), 4, 58),
        ring = box(x, z, w, d, street(x, z), h);
      if (!clearOf(ring, 8)) continue;
      walls(ring, -0.3, h, 3.3, rand(), -1, h < 12 && dist < 1500 ? 0 : 2);
    }
  for (const [cx, cz, radius, count, low, high] of districts)
    for (let k = 0; k < count; k++) {
      const a = rand() * 2 * PI,
        r = radius * Math.sqrt(rand()),
        x = cx + Math.cos(a) * r,
        z = cz + Math.sin(a) * r,
        h = low + (high - low) * rand() ** 1.5,
        w = 26 + rand() * 26,
        d = 22 + rand() * 22,
        angle = street(x, z) + (rand() < 0.3 ? 0.5 : 0),
        ring = box(x, z, w, d, angle, h),
        seed = rand();
      if (!clearOf(ring, 30)) continue;
      walls(ring, -0.3, h, 3.6, seed, -1, 2);
      if (rand() < 0.55) walls(box(x, z, w * 0.62, d * 0.62, angle, h), h, h + 6 + rand() * 14, 3.6, seed, -1, 2);
      farBeacons(beacons, ring, h);
    }
}
// Aviation lights as points of fixed size, dimmed by the haze.
function farLights(list) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(list, 3));
  const lights = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: { farBeacon: farUniforms.farBeacon },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `uniform vec4 farBeacon;
varying float vSeen;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mv;
  float dist = length(mv.xyz);
  vSeen = farBeacon.x * exp(-dist * farBeacon.y * .55) * step(150., dist);
  gl_PointSize = vSeen > .01 ? 4. : 0.;
}`,
      fragmentShader: `varying float vSeen;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vec3(1., .1, .05) * vSeen * smoothstep(1., .2, r) * 3., 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }),
  );
  lights.frustumCulled = false;
  scene.add(lights);
}
