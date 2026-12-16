// Sky, aerial perspective and the far city.
//
// One shader paints the sky for each light. The clear sky deepens from the
// pale, hazy horizon of the city air to a soft blue zenith as the view crosses
// less air, with a glow and an aureole round the sun or moon; at night the
// haze is the orange-grey glow of the city lights, which hides all but a
// handful of stars. Over it lie the clouds of src/clouds.js: cumulus marched
// as a volume at half resolution and settled over several frames, altocumulus
// in patches and a veil of cirrus 9 km up. The same sky, prefiltered once per
// light, lights metal and water, so reflections agree with it. Fog becomes
// aerial perspective: the haze thins with height, so towers keep their tops,
// and takes the sky's colour in the direction of view, warmer toward a low
// sun. Every ward building beyond the streamed sectors stands as plain massing
// with a window pattern, and a generated city goes on past the border, so the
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
// tight aureole (colour, sharpness) round it. Then the clouds: the sunlight on
// them, the light of the sky from above and of the ground (the city at night)
// from below, their haze as a share of the street's, the cover of cumulus and
// the amount of altocumulus; the cirrus colour and amount; stars and the
// strength of the sky's light on metal and water.
const skyModes = [
  {
    sun: [-60, 62, 85], zenith: [0.12, 0.19, 0.33], away: [0.6, 0.65, 0.71], toward: [0.92, 0.88, 0.8],
    density: 0.0007, height: 340, forward: 5, disc: [60, 55, 46, 0.99996],
    glow: [0.42, 0.38, 0.3, 14], aureole: [0.0026, 0.0023, 0.0018, 0.93],
    lit: [0.95, 0.92, 0.86], shade: [0.3, 0.36, 0.46], below: [0.1, 0.095, 0.09], haze: 0.4, cover: 1, mid: 0.45,
    cirrus: [1.15, 1.15, 1.18, 0.55], stars: 0, env: 0.4,
  },
  {
    sun: [82, 25, 46], zenith: [0.07, 0.1, 0.22], away: [0.5, 0.42, 0.44], toward: [1.6, 0.9, 0.45],
    density: 0.0009, height: 300, forward: 4, disc: [46, 22, 7, 0.99995],
    glow: [1.1, 0.55, 0.2, 9], aureole: [0.006, 0.0035, 0.0014, 0.9],
    lit: [2.0, 1.15, 0.66], shade: [0.2, 0.19, 0.28], below: [0.11, 0.075, 0.055], haze: 0.45, cover: 1, mid: 0.7,
    cirrus: [1.9, 1.0, 0.62, 0.6], stars: 0, env: 0.3,
  },
  {
    sun: [-60, 38, 86], zenith: [0.005, 0.0055, 0.008], away: [0.085, 0.058, 0.037], toward: [0.09, 0.062, 0.041],
    density: 0.0008, height: 300, forward: 10, disc: [2.4, 2.35, 2.15, 0.99993],
    glow: [0.012, 0.014, 0.018, 60], aureole: [0.00012, 0.00013, 0.00016, 0.95],
    lit: [0.018, 0.02, 0.026], shade: [0.005, 0.005, 0.007], below: [0.032, 0.023, 0.016], haze: 0.5, cover: 1, mid: 0.5,
    cirrus: [0.05, 0.04, 0.035, 0.25], stars: 1, env: 0.75,
  },
];
// The air mass toward the horizon: 1 / (sin(elevation) + SKY_AIR).
const SKY_AIR = 0.035;
const skyUniforms = {
  skyAway: { value: new T.Color() },
  skyDepth: { value: new T.Vector3() },
  skyDepthNorm: { value: new T.Vector3() },
  hazeToward: { value: skyHaze.toward },
  hazeSun: { value: skyHaze.sun },
  hazeDome: { value: skyHaze.dome },
  skyDisc: { value: new T.Vector4() },
  skyGlow: { value: new T.Vector4() },
  skyAureole: { value: new T.Vector4() },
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
  // The sky material that lays the settled clouds over the clear sky, and the
  // one that marches them itself (reflections and the environment).
  skyComposite = null,
  skyDirect = null,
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
// GLSL for the clear sky toward d, shared by the sky shader and the cloud
// march, which hazes distant clouds toward it: the horizon colour of the haze,
// deeper overhead where the view crosses less air, with a broad glow and an
// aureole round the sun.
const skyClearGlsl = `
// Henyey-Greenstein phase without its constant.
float skyPhase(float mu, float g) {
  float k = 1. + g * g - 2. * g * mu;
  return (1. - g * g) / (k * sqrt(k));
}
vec3 skyClear(vec3 d) {
  float up = max(d.y, 0.), mu = dot(d, hazeSun.xyz);
  vec3 horizon = mix(skyAway, hazeToward.rgb, pow(max(mu, 0.), max(hazeSun.w, 1.) * (1. + 4. * up)));
  vec3 sky = horizon * (1. - exp(-skyDepth / (up + ${SKY_AIR}))) * skyDepthNorm;
  sky += skyGlow.rgb * pow(max(mu, 0.), skyGlow.w) * (.35 + .65 * exp(-4. * up)) + skyAureole.rgb * skyPhase(mu, skyAureole.w);
  if (d.y < 0.) sky = mix(horizon, horizon * .82, smoothstep(0., -.3, d.y));
  return sky;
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

// The sky shader. The main view's (direct false) lays the clouds settled by
// cloudPass() over the clear sky; the direct one marches them itself, in
// cloudSteps steps, for the views that keep no history.
function skyMaterial(direct) {
  return new T.ShaderMaterial({
    name: direct ? 'SkyDirect' : 'Sky',
    uniforms: { ...skyUniforms, ...cloudUniforms },
    defines: direct ? { SKY_DIRECT: '' } : {},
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
    fragmentShader: `uniform vec3 skyAway, skyDepth, skyDepthNorm;
uniform vec4 hazeToward, hazeSun, hazeDome, skyDisc, skyGlow, skyAureole, skyCirrus, skyNight;
varying vec3 vSkyDir;
${skyClearGlsl}
${cloudGlsl}
uniform sampler2D cloudImage;
#ifdef SKY_DIRECT
uniform vec4 cloudSteps;
// The main view's settled clouds, for a capture that looks where the main
// view looked: its rotation-only view-projection, and whether it may be used
// with one over the stored light's scale.
uniform mat4 cloudReuseView;
uniform vec4 cloudReuse;
#else
uniform vec4 cloudScreen;
// The settled clouds, enlarged from half resolution with a cubic B-spline in
// four bilinear taps, which rounds off the steps a plain bilinear lookup
// leaves along a sharp cloud edge.
vec4 skyClouds(vec2 uv) {
  vec2 size = vec2(textureSize(cloudImage, 0)), st = uv * size - .5, i = floor(st), f = st - i, e = 1. - f;
  vec2 w0 = e * e * e / 6., w3 = f * f * f / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - .5 + w1 / g0) / size, h1 = (i + 1.5 + w3 / g1) / size;
  return g0.y * (g0.x * texture2D(cloudImage, h0) + g1.x * texture2D(cloudImage, vec2(h1.x, h0.y))) +
    g1.y * (g0.x * texture2D(cloudImage, vec2(h0.x, h1.y)) + g1.x * texture2D(cloudImage, h1));
}
#endif
// The cirrus, 9 km up, in tiles of the weather map per unit of horizontal
// offset over height.
#define SKY_HIGH .225
float skyHash(vec3 p) {
  p = fract(p * vec3(.1031, .103, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
void main() {
  vec3 d = normalize(vSkyDir);
  float mu = dot(d, hazeSun.xyz);
  vec3 sky = skyClear(d);
  // A handful of the brightest stars: the city's glow hides the rest, and all
  // of them low down.
  if (skyNight.x > 0.) {
    vec3 g = d * 210.;
    vec3 cell = floor(g);
    float pick = skyHash(cell);
    vec3 at = cell + .2 + .6 * vec3(skyHash(cell + 7.1), skyHash(cell + 3.7), skyHash(cell + 1.3));
    float px = length(fwidth(g));
    float star = (1. - smoothstep(.25 * px, 1.1 * px, length(g - at))) * step(.99986, pick);
    sky += skyNight.x * star * (.25 + .6 * fract(pick * 173.)) * smoothstep(.25, .6, d.y)
      * mix(vec3(1., .88, .78), vec3(.82, .88, 1.), fract(pick * 71.));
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
    vec2 high = d.xz / max(d.y, .015) * SKY_HIGH + vec2(.31, .67), fw = fwidth(high);
    float veil = textureLod(cloudWeather, high, log2(max(max(fw.x, fw.y) * 512., 1e-3))).a * skyCirrus.w * smoothstep(.02, .3, d.y);
    sky = mix(sky, skyCirrus.rgb * (.55 + .45 * skyPhase(mu, .6)), veil);
  }
  #ifdef SKY_DIRECT
  // The water mirrors mostly sky the main view sees too: take the clouds
  // from its settled image where the direction falls inside it (the eye is
  // a few metres away, nothing to clouds kilometres off), and march them
  // only beyond its edges.
  vec4 seen = cloudReuseView * vec4(d, 0.);
  vec2 ruv = seen.xy / max(seen.w, 1e-6) * .5 + .5;
  vec4 clouds;
  if (cloudReuse.x > 0. && seen.w > 0. && all(greaterThan(ruv, vec2(.003))) && all(lessThan(ruv, vec2(.997))))
    clouds = texture2D(cloudImage, ruv) * vec4(vec3(cloudReuse.y), 1.);
  else {
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    clouds = cloudTrace(cameraPosition, d, j, cloudSteps.x, cloudSteps.y);
  }
  #else
  vec4 clouds = skyClouds(gl_FragCoord.xy * cloudScreen.xy) * vec4(vec3(cloudScreen.z), 1.);
  #endif
  sky = sky * clouds.a + clouds.rgb;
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
  cloudSetup();
  const cover = new T.BufferGeometry();
  cover.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  skyComposite = skyMaterial(false);
  skyDirect = skyMaterial(true);
  skyDome = new T.Mesh(cover, skyComposite);
  skyDome.frustumCulled = false;
  // Last of the opaque scene: the depth test leaves out what stands in front.
  skyDome.renderOrder = 1e9;
  skyDome.layers.enable(1);
  scene.add(skyDome);
  // Prefilter the sky once per light for reflections and image lighting,
  // with the clouds marched in more steps than a reflection takes.
  const env = new T.Scene(),
    pmrem = new T.PMREMGenerator(renderer);
  env.add(new T.Mesh(skyDome.geometry, skyDirect));
  const tone = renderer.toneMapping;
  cloudUniforms.cloudSteps.value.set(20, 3, 0, 0);
  for (let n = 0; n < skyModes.length; n++) {
    skyUniformsFor(n, true);
    skyEnv[n] = pmrem.fromScene(env, 0, 0.1, 100, { size: 128 }).texture;
  }
  renderer.toneMapping = tone;
  pmrem.dispose();
  // Before every render: keep the far massing in step with the streamed
  // sectors, and settle the clouds ahead of the main view.
  scene.onBeforeRender = (r, s, view, target) => {
    farSync(r, s, view);
    cloudBeforeRender(r, view, target);
  };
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
  u.skyCirrus.value.set(...s.cirrus);
  u.skyNight.value.set(s.stars, n === 2 ? 1 : 0, 0, 0);
  // The clouds' light, and their haze: a share of the street's, with its
  // height scale.
  const c = cloudUniforms;
  c.cloudSun.value.set(...s.lit, s.density * s.haze);
  c.cloudSky.value.set(...s.shade, s.height);
  c.cloudGround.value.set(...s.below, s.mid);
  c.cloudLook.value.y = s.cover;
}
// Called by setLight() after the ward has set its own lighting.
function skyLight(n) {
  if (!skyDome) return;
  const s = skyModes[n];
  skyUniformsFor(n);
  cloudReset();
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
