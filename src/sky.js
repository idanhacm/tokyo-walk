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
// sun. Every ward building beyond the streamed sectors stands as massing in
// the façade and colour of its streamed look, and a generated city of houses,
// mansions, offices and towers goes on past the border, so the horizon reads
// as a city in every direction, lit window by window at night under blinking
// aviation lights.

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
    cirrus: [1.15, 1.15, 1.18, 1], stars: 0, env: 0.4,
  },
  {
    sun: [82, 25, 46], zenith: [0.07, 0.1, 0.22], away: [0.5, 0.42, 0.44], toward: [1.6, 0.9, 0.45],
    density: 0.0009, height: 300, forward: 4, disc: [46, 22, 7, 0.99995],
    glow: [1.1, 0.55, 0.2, 9], aureole: [0.006, 0.0035, 0.0014, 0.9],
    lit: [2.0, 1.15, 0.66], shade: [0.2, 0.19, 0.28], below: [0.11, 0.075, 0.055], haze: 0.45, cover: 1, mid: 0.7,
    cirrus: [1.75, 1.1, 0.74, 1], stars: 0, env: 0.3,
  },
  {
    sun: [-60, 38, 86], zenith: [0.005, 0.0055, 0.008], away: [0.085, 0.058, 0.037], toward: [0.09, 0.062, 0.041],
    density: 0.0008, height: 300, forward: 10, disc: [2.4, 2.35, 2.15, 0.99993],
    glow: [0.012, 0.014, 0.018, 60], aureole: [0.00012, 0.00013, 0.00016, 0.95],
    lit: [0.018, 0.02, 0.026], shade: [0.005, 0.005, 0.007], below: [0.032, 0.023, 0.016], haze: 0.5, cover: 1, mid: 0.5,
    cirrus: [0.05, 0.04, 0.035, 0.6], stars: 1, env: 0.75,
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
const skyEnv = [], skyTargets = [], skyForecast = [];
function skyWeatherKey(n) {
  if (typeof weatherAt!=='function') return '';
  const w=weatherAt(n);
  return [w.cover,w.rain,w.fine,w.mist].join('/');
}
// Refresh only the current light at the end of a weather change. Keep
// the old filtered probe through the fade. Other lights update on demand.
function skyRefreshProbe(n) {
  if(!skyDome || !skyTargets[n] || skyForecast[n]===skyWeatherKey(n)) return;
  const env=new T.Scene(), pmrem=new T.PMREMGenerator(renderer);
  env.add(new T.Mesh(skyDome.geometry,skyDirect));
  const tone=renderer.toneMapping, steps=cloudUniforms.cloudSteps.value.clone();
  try {
    skyUniformsFor(n,true);
    cloudUniforms.cloudSteps.value.set(20,3,0,0);
    const target=pmrem.fromScene(env,0,.1,100,{size:128});
    skyTargets[n].dispose();
    skyTargets[n]=target;
    scene.environment=skyEnv[n]=target.texture;
    skyForecast[n]=skyWeatherKey(n);
  } finally {
    renderer.toneMapping=tone;
    cloudUniforms.cloudSteps.value.copy(steps);
    pmrem.dispose();
    skyUniformsFor(n);
  }
}
const farUniforms = {
  // The share of rooms lit, the strength of their light, the sky in the glass
  // and night (0 to 1).
  farWindows: { value: new T.Vector4() },
  farSectors: { value: null },
  // Aviation lights (strength, haze density).
  farBeacon: { value: new T.Vector4() },
  // The city's light on the low haze (0 by day).
  farGlow: { value: 0 },
};
// Lowest sector column and row, the origin of the sector map.
const farOrigin = [0, 0];
let skyDome = null,
  // The sky material that lays the settled clouds over the clear sky, and the
  // one that marches them itself (reflections and the environment).
  skyComposite = null,
  skyDirect = null,
  farMaterial = null,
  farLoadedSig = '',
  farLoadedQuick = [0, 0, -1];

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
  // The world-space offset from the eye, turned out of the view per vertex
  // rather than per pixel: it is linear across a triangle, so each pixel gets
  // the same offset as before (the view rotation is orthonormal).
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vHazeRel;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\nvHazeRel = mvPosition.xyz * mat3(viewMatrix);\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor;
varying vec3 vHazeRel;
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
  // World-space offset from the eye.
  vec3 rel = vHazeRel;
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
// The cirrus, 9 km up, in tiles of their map (cloudCirrusMap) per unit of
// horizontal offset over height, drifting east-northeast with the wind
// aloft, five times as fast as the cumulus below but slower across the sky.
#define SKY_HIGH ${9000 / CIRRUS_TILE}
#define SKY_HIGH_DRIFT vec2(${(-5 * Math.cos(-0.3)) / CIRRUS_TILE}, ${(-5 * Math.sin(-0.3)) / CIRRUS_TILE})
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
  // Cirrus: thin ice, faint overhead and thicker toward the horizon, where
  // the view crosses more of the layer, until the haze below hides them.
  // They scatter the sun forward strongly, so they shine round the sun and
  // stay brighter than the sky elsewhere; dense parts toward the sun dim
  // what they pass on. The map's finer levels show only where they fit,
  // and far off the strokes blur into a soft veil along the horizon.
  // Low down, seen through a hundred kilometres of air, they soften further
  // and fade.
  vec2 high = d.xz / max(d.y, .015) * SKY_HIGH + cloudOffset.x * SKY_HIGH_DRIFT + vec2(.31, .67), fw = fwidth(high);
  float soft = 1. + 2.5 * (1. - smoothstep(.05, .35, d.y));
  if (d.y > .015) {
    float tau = textureLod(cloudCirrus, high, log2(max(max(fw.x, fw.y) * soft * ${CIRRUS_RES}., 1e-3))).r;
    tau *= tau * 4. * skyCirrus.w;
    float hide = (1. - exp(-tau / max(d.y, .2))) * exp(-.2 / d.y) * smoothstep(.015, .05, d.y);
    sky = mix(sky, skyCirrus.rgb * (.5 + .5 * skyPhase(mu, .7) * exp(-.6 * tau)), hide);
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
    skyTargets[n] = pmrem.fromScene(env, 0, 0.1, 100, { size: 128 });
    skyEnv[n] = skyTargets[n].texture;
    skyForecast[n] = skyWeatherKey(n);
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
  // The day's weather greys the sky and thickens the haze (weather.js).
  const s = typeof weatherSky === 'function' ? weatherSky(n, skyModes[n]) : skyModes[n],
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
  if (typeof weatherAt==='function')
    c.cloudForm.value.z=weatherAt(n).cover-(cloudDay.weather?.overcast ? 1 : 0);
}
// Called by setLight() after the ward has set its own lighting.
function skyLight(n) {
  if (!skyDome) return;
  const s = typeof weatherSky === 'function' ? weatherSky(n, skyModes[n]) : skyModes[n];
  skyUniformsFor(n);
  cloudReset();
  scene.background = null;
  scene.environment = skyEnv[n];
  scene.environmentIntensity = s.env;
  scene.fog.color.setRGB(...s.away);
  scene.fog.density = s.density;
  farUniforms.farWindows.value.set([0, 0.55, 1][n], [0, 0.55, 1][n], 1, [0, 0.3, 1][n]);
  farUniforms.farBeacon.value.set([0, 0.5, 1][n], s.density, 0, 0);
  farUniforms.farGlow.value = [0, 0.12, 1][n];
  // The weather's light, rain and wet ground (weather.js).
  if (typeof weatherLight === 'function') {
    weatherLight(n);
    if (!weather.change) skyRefreshProbe(n);
  }
}

// ---------------------------------------------------------------------------
// The far city. Walls only: from the street no roof is ever seen. Buildings
// share vertices around each footprint; the shader takes flat normals from
// screen derivatives. A building whose sector is streamed in detail is folded
// away in the vertex shader, so nothing is drawn twice. Every volume carries
// a façade kind (FAR), its roof height, its colour and the way its front
// faces, and the shader paints the wall from them: punched windows, the
// balconies and open corridors of a mansion, ribbon windows, curtain walls
// that mirror the sky, louvred plant rooms and blank sign boards. At night
// homes light window by window in warm light, offices floor by floor in
// cooler light, corridors with a lamp at every door, shops along the foot.
// Ward buildings keep the kind and colour of their streamed look, so a block
// does not change when its sector streams in.
const FAR = { punched: 0, slab: 1, ribbon: 2, glass: 3, tower: 4, house: 5, plant: 6, board: 7 };
// Chunk sizes per tier: low buildings (drawn only near the eye), the rest of
// the ward, and the rest of the generated city outside it.
const farChunks = [240, 1050, 2850],
  farNear = [],
  // Sync groups of the flashing aviation lights: a bounding sphere and the
  // quarter of the period each flashes in. The period is in life seconds.
  farGroups = [],
  farGroupKeys = new Map(),
  FAR_BLINK = 2;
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
  // Per sector: red when its blocks are streamed, green when its near detail
  // is (roof furniture far versions fold away then, buildings-roofs.js).
  const map = new T.DataTexture(new Uint8Array(cols * rows * 2), cols, rows, T.RGFormat, T.UnsignedByteType);
  map.needsUpdate = true;
  farUniforms.farSectors.value = map;
  const chunk = (x, z, tier) => {
    const key = tier * 1e6 + Math.floor(x / farChunks[tier]) * 1000 + Math.floor(z / farChunks[tier]);
    if (!chunks.has(key)) chunks.set(key, { p: [], a: [], l: [], i: [], tier });
    return chunks.get(key);
  };
  // One footprint ring as walls from y0 to y1. o: floor height, seed (tone
  // and lit windows), sector (or -1), tier, façade kind, colour (sRGB), the
  // roof of the volume and the bearing its front faces (9: none).
  const walls = (ring, y0, y1, o) => {
    const { fh = 3.3, seed = 0, sector = -1, tier = 1, kind = FAR.punched, colour = 0xb9b3a9, top = y1, front = 9 } = o,
      n = ring.length / 2,
      // The kind in the integer part, the seed in the fraction, clear of both ends.
      k0 = kind + 0.0005 + Math.min(Math.max(seed, 0), 1) * 0.998;
    let area = 0,
      cx = 0,
      cz = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area += ring[2 * i] * ring[2 * j + 1] - ring[2 * j] * ring[2 * i + 1];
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
      c.a.push(u, fh, k0, sector, u, fh, k0, sector);
      c.l.push(top, colour, front, top, colour, front);
      if (k) {
        const v = base + 2 * k;
        c.i.push(v - 2, v, v + 1, v - 2, v + 1, v - 1);
      }
    }
  };
  for (const s of sectors.values()) {
    const sector = Math.floor(s.x / size) - sx0 + (Math.floor(s.z / size) - sz0) * cols;
    for (const b of s.buildings) farWardBuilding(b, sector, walls, beacons);
  }
  farOuterCity(walls, beacons);
  farMaterial = new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  farMaterial.onBeforeCompile = farShader;
  farMaterial.customProgramCacheKey = () => 'farCity';
  for (const c of chunks.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(c.p, 3));
    g.setAttribute('farInfo', new T.Float32BufferAttribute(c.a, 4));
    g.setAttribute('farLook', new T.Float32BufferAttribute(c.l, 3));
    g.setIndex(c.i);
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, farMaterial);
    mesh.matrixAutoUpdate = false;
    // After the near scene, so the walls it hides are never shaded.
    mesh.renderOrder = 1;
    if (!c.tier) farNear.push(mesh);
    scene.add(mesh);
  }
  farGround();
  if (typeof wardSkyline === 'function') wardSkyline(beacons);
  farLights(beacons);
  farGlow(typeof wardDistricts === 'function' ? wardDistricts() : []);
}
// The glow of a lit district on the low haze at night: a soft sheet of light
// standing over it, turned to face the eye, brightest at the horizon and
// fading upward and toward its sides. It is the haze itself, so no haze dims
// it; nearer than a couple of kilometres it fades out, as the glow is then
// all around. Near buildings hide it; the far city behind it takes its light.
function farGlow(districts) {
  const site = [],
    corner = [],
    extent = [],
    index = [];
  for (const [x, z, radius, count] of districts) {
    const n = site.length / 3;
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      site.push(x, z, clamp(count / 12, 0.45, 1.6));
      corner.push(a, b);
      // Only the low, brighter part of the glow is drawn: it fades out well
      // below the top and sides of the sheet.
      extent.push((radius * 1.6 + 500) * 0.8, (700 + radius * 0.4) * 0.45);
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  if (!index.length) return;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(site.length), 3));
  g.setAttribute('glowSite', new T.Float32BufferAttribute(site, 3));
  g.setAttribute('glowCorner', new T.Float32BufferAttribute(corner, 2));
  g.setAttribute('glowSize', new T.Float32BufferAttribute(extent, 2));
  g.setIndex(index);
  const glow = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { farGlow: farUniforms.farGlow },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `uniform float farGlow;
attribute vec3 glowSite;
attribute vec2 glowCorner, glowSize;
varying vec2 vGlow;
varying float vStrength;
void main() {
  vec3 centre = vec3(glowSite.x, 0., glowSite.y), to = centre - cameraPosition;
  to.y = 0.;
  float dist = length(to);
  vec3 side = vec3(-to.z, 0., to.x) / max(dist, 1.);
  vec3 p = centre + side * glowCorner.x * glowSize.x + vec3(0., glowCorner.y * glowSize.y, 0.);
  vGlow = glowCorner;
  vStrength = farGlow * glowSite.z * smoothstep(1200., 2600., dist);
  gl_Position = vStrength > 0. ? projectionMatrix * viewMatrix * vec4(p, 1.) : vec4(0., 0., 2., 1.);
}`,
      fragmentShader: `varying vec2 vGlow;
varying float vStrength;
void main() {
  float across = 1. - .64 * vGlow.x * vGlow.x;
  float g = across * across * (1. - vGlow.x * vGlow.x) * exp(-vGlow.y * 2.25) * (1. - vGlow.y * vGlow.y) * vStrength;
  gl_FragColor = vec4(vec3(1., .6, .34) * g * .055, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }),
  );
  glow.frustumCulled = false;
  glow.renderOrder = 1e9 + 1;
  scene.add(glow);
}
// The far massing of one ward building: its walls up to the parapet in the
// kind and colour of its streamed look (facadeLook, buildings-facades.js) for
// blocks of four storeys or 12 m and up, the recessed top floor of a tower,
// and the stair house that most taller flat roofs carry (buildingTop).
function farWardBuilding(b, sector, walls, beacons) {
  const tall = b.height >= 12 && b.floors >= 4,
    look = tall && typeof facadeLook === 'function' ? facadeLook(b) : null,
    fh = b.height / b.floors,
    seed = (b.seed % 9973) / 9973,
    tier = b.height < 12 ? 0 : 1;
  if (!look) {
    const tones = typeof facadeTones === 'object' ? facadeTones.mortar : null;
    walls(b.p, 0, b.height + 0.4, { fh, seed, sector, tier, kind: b.floors <= 3 ? FAR.house : FAR.punched, colour: tones ? tones[b.seed % tones.length] : 0xd9d3c6, top: b.height + 0.4 });
    return;
  }
  const kind = farLookKind(look, b.floors),
    colour = farLookColour(look),
    top = b.height + look.parapet,
    // Mansions turn their balconies to the south, corridors to the north.
    front = kind === FAR.slab ? PI / 2 : 9;
  walls(b.p, 0, top, { fh, seed, sector, tier, kind, colour, top, front });
  let roof = b.height,
    ring = b.p;
  if (look.crown?.ring) {
    const storey = clamp((b.height - 3.4) / Math.max(1, b.floors - 1), 2.7, 3.4);
    roof = b.height + storey;
    ring = look.crown.ring;
    walls(ring, b.height, roof + look.parapet, { fh, seed, sector, tier, kind, colour, top: roof + look.parapet, front });
  }
  if (b.floors >= 6 && look.area >= 150) {
    // The stair and lift house, as buildingTop sizes it, on the longest wall's axis.
    let angle = 0,
      longest = 0;
    edges(ring, (a, c, d, e) => {
      const len = Math.hypot(d - a, e - c);
      if (len > longest) (longest = len), (angle = Math.atan2(e - c, d - a));
    }, true);
    const side = Math.sqrt(look.area),
      pw = clamp(side * 0.32, 2.4, 5.5),
      pd = clamp(side * 0.24, 2.2, 4),
      box = farBox(b.x, b.z, pw, pd, angle);
    let fits = true;
    for (let i = 0; i < 8; i += 2) fits = fits && inside(box[i], box[i + 1], ring);
    if (fits) walls(box, roof, roof + 2.9, { fh: 2.9, seed, sector, tier, kind: FAR.plant, colour: look.wall, top: roof + 2.9 });
  }
  if (b.height > 44) farBeacons(beacons, b.p, top, b.height >= 60 ? farGroup(b.x, b.z) : -1);
}
// The far kind of a streamed look's façade cell (or photo wall).
function farLookKind(look, floors) {
  const k = look.kind;
  if (typeof k === 'number') return k === 2 ? FAR.ribbon : FAR.punched;
  return (
    {
      beige: FAR.slab,
      balcony: FAR.slab,
      railing: FAR.slab,
      curtain: FAR.glass,
      office: FAR.glass,
      brown: FAR.ribbon,
      ribbon: FAR.ribbon,
      mortar: floors <= 3 ? FAR.house : FAR.punched,
    }[k] ?? FAR.punched
  );
}
// The wall colour a look shows from afar: its tint over a painted cell, or a
// photo wall's own colour under its mild tint.
function farLookColour(look) {
  if (typeof look.kind !== 'number') return look.tint;
  const photo = [0xcfc4b4, 0x9c6e58, 0xb3b8bc, 0xc6c1b7][look.kind] ?? 0xc0bab0,
    t = look.tint;
  let out = 0;
  for (const v of [16, 8, 0]) out |= Math.round((((photo >> v) & 255) * ((t >> v) & 255)) / 255) << v;
  return out;
}
// A rectangle of width w along angle and depth d across it, centred on (x, z).
function farBox(x, z, w, d, angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    ring = [];
  for (const [a, b] of [[-w, -d], [w, -d], [w, d], [-w, d]]) ring.push(x + (a * c - b * s) / 2, z + (a * s + b * c) / 2);
  return ring;
}
// The sync group of a flashing light at (x, z): one per 700 m square, unless
// a district names its own.
function farGroup(x, z, key = Math.floor(x / 700) + ',' + Math.floor(z / 700)) {
  if (!farGroupKeys.has(key)) {
    farGroupKeys.set(key, farGroups.length);
    farGroups.push({ slot: farGroups.length % 4, box: new T.Box3(), sphere: new T.Sphere() });
  }
  return farGroupKeys.get(key);
}
// Red aviation lights on the corners of a tall roof: flashing in a sync
// group, or steady (group -1). Very tall roofs carry steady ones part way up.
function farBeacons(list, ring, height, group = -1) {
  const n = ring.length / 2,
    step = Math.max(1, Math.floor(n / 4));
  for (let i = 0; i < n && list.length < 24000; i += step) {
    list.push(ring[2 * i], height + 0.6, ring[2 * i + 1], group);
    for (let y = height - 52; group >= 0 && y > 50; y -= 52) list.push(ring[2 * i], y, ring[2 * i + 1], -1);
  }
}
function farShader(shader) {
  shader.uniforms.farWindows = farUniforms.farWindows;
  shader.uniforms.farSectors = farUniforms.farSectors;
  shader.vertexShader =
    'attribute vec4 farInfo;\nattribute vec3 farLook;\nuniform sampler2D farSectors;\nvarying vec4 vFarInfo;\nvarying vec2 vFarSite;\nvarying vec3 vFarColour;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  vFarInfo = vec4(farInfo.xyz, farLook.z);
  vFarSite = vec2(position.y, farLook.x);
  vFarColour = vec3(floor(farLook.y / 65536.), mod(floor(farLook.y / 256.), 256.), mod(farLook.y, 256.)) / 255.;
  // sRGB to linear, near enough.
  vFarColour *= vFarColour * (vFarColour * .3053 + .6822) + .0125;
  if (farInfo.w >= 0.) {
    int id = int(farInfo.w + .5), cols = textureSize(farSectors, 0).x;
    if (texelFetch(farSectors, ivec2(id % cols, id / cols), 0).r > .5) gl_Position = vec4(0., 0., 2., 1.);
  }`,
    );
  shader.fragmentShader =
    'uniform vec4 farWindows;\nvarying vec4 vFarInfo;\nvarying vec2 vFarSite;\nvarying vec3 vFarColour;\n' +
    `float farHash(vec2 p) {
  vec3 q = fract(p.xyx * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// 1 inside [a, b] of t, ramping over w at each edge: a pixel's share of it.
float farIn(float t, float a, float b, float w) { return clamp(min(t - a, b - t) / max(w, 1e-4) + .5, 0., 1.); }
// A pattern p across a wall that fades to its average m as it grows finer
// than a pixel (r is how well it resolves).
float farFade(float m, float p, float r) { return mix(m, p, r); }
// The lamp of a home: one random per window or dwelling picks it lit or not
// (share), warm or in cool LED light, dimmer behind thicker curtains.
vec3 farLamp(float bay, float storey, float seed, float share, float r) {
  vec3 home = fract(seed * 13.7) < .2 ? vec3(.8, .86, 1.) : mix(vec3(1., .5, .22), vec3(1., .72, .45), fract(seed * 3.7));
  // Windows too fine to tell apart give their average.
  if (r <= 0.) return mix(home, vec3(.82, .88, 1.), .15) * share * .72;
  float room = farHash(vec2(bay, storey) + seed * 113.);
  float on = farFade(share * .72, step(1. - share, room) * (.45 + .55 * fract(room * 7.3)), r);
  return mix(home, vec3(.82, .88, 1.), farFade(.15, step(.85, fract(room * 3.1)), r)) * on;
}
// Offices light floor by floor and tenancy by tenancy (about 13 m), in cool
// white or warmer light.
vec3 farOffice(float storey, float u, float seed, float share, float r) {
  vec3 light = mix(vec3(.74, .87, 1.), vec3(1., .88, .7), step(.75, fract(seed * 5.9)));
  if (r <= 0.) return light * share;
  return light * farFade(share, step(1. - share, farHash(vec2(storey, floor(u / 13.)) + seed * 71.)), r);
}\n` +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  float farKind = floor(vFarInfo.z), farSeed = fract(vFarInfo.z), farFh = max(vFarInfo.y, 2.);
  vec3 farN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  float farY = vFarSite.x, farTop = vFarSite.y;
  float farS = farY / farFh, farStorey = floor(farS), farF = farS - farStorey, farWS = fwidth(farS);
  // Bays: windows of homes, dwellings of mansions, mullions of offices.
  float farBw = farKind == 5. ? 2.8 : farKind == 1. || farKind == 4. ? 6.4 : farKind == 2. ? 1.8 : farKind == 3. ? 1.5 : 3.4;
  float farB = vFarInfo.x / farBw, farBay = floor(farB), farFx = farB - farBay, farWB = fwidth(farB);
  float farRy = clamp(1.6 - 2.4 * farWS, 0., 1.), farRx = clamp(1.6 - 2.4 * farWB, 0., 1.), farRr = farRx * farRy;
  // The share of rooms lit in this building.
  float farShare = farWindows.x * (.14 + .4 * fract(farSeed * 7.13));
  float farWall = 1., farGlass = 0.;
  vec3 farLit = vec3(0.);
  // How square this wall stands to the front of a mansion (its homes).
  float farFront = 1.;
  if (farKind == 1. && vFarInfo.w < 8.) farFront = dot((vec4(farN, 0.) * viewMatrix).xz, vec2(cos(vFarInfo.w), sin(vFarInfo.w)));
  if (farKind == 0. || farKind == 5.) {
    // Punched windows in a tiled or rendered wall, a sill under each.
    float gx = farFade(.6, farIn(farFx, .2, .8, farWB), farRx);
    float gy = farFade(.48, farIn(farF, .3, .78, farWS), farRy);
    farGlass = gx * gy;
    farWall = 1. + .14 * farFade(.05, farIn(farF, .25, .3, farWS), farRy);
    farLit = farLamp(farBay, farStorey, farSeed, farShare, farRr) * farGlass * .8;
  } else if (farKind == 1. && farFront < -.4) {
    // The open corridor side of a mansion: slab edge, waist wall, the shaded
    // corridor with a steel door per dwelling and a lamp over each, lit all night.
    float slab = farFade(.08, farIn(farF, -.2, .07, farWS), farRy);
    float waist = farFade(.31, farIn(farF, .07, .38, farWS), farRy);
    float recess = 1. - slab - waist;
    float door = farFade(.14, farIn(farFx, .12, .26, farWB), farRx) * farFade(.54, farIn(farF, .38, .92, farWS), farRy);
    farWall = slab * 1.1 + waist * 1.02 + recess * .4 - door * .12;
    float lamp = farFade(.06, farIn(farFx, .3, .36, farWB), farRx) * farFade(.07, farIn(farF, .86, .93, farWS), farRy);
    vec3 tube = fract(farSeed * 9.1) < .6 ? vec3(.86, .93, 1.) : vec3(1., .8, .58);
    farLit = tube * (lamp * 2.2 + recess * .04);
  } else if (farKind == 1. || farKind == 4.) {
    // Balconies: a slab edge, frosted glass or steel bars (glass on tower
    // mansions), and the shaded recess with its sliding doors; partitions
    // between dwellings.
    float tower = step(3.5, farKind);
    float edge = mix(.08, .1, tower), rail = mix(.4, .38, tower);
    float slab = farFade(edge, farIn(farF, -.2, edge, farWS), farRy);
    float guard = farFade(rail - edge, farIn(farF, edge, rail, farWS), farRy);
    float recess = 1. - slab - guard;
    float part = 1. - farFade(.94, farIn(farFx, .03, .97, farWB), farRx);
    float frosted = step(.45, fract(farSeed * 11.3)) * (1. - tower);
    float doors = farFade(.53, farIn(farF, .42, .95, farWS), farRy) * (1. - part);
    farWall = slab * mix(1.12, 1.3, tower) + guard * mix(mix(.55, .95, frosted), .62, tower) + recess * mix(mix(.3, .38, tower), .85, part);
    farGlass = doors + guard * tower * .7;
    // The balustrade hides the foot of the doors; curtains soften the rest.
    farLit = farLamp(farBay, farStorey, farSeed, farShare, farRr) * (doors * .62 + guard * frosted * .2);
  } else if (farKind == 2.) {
    // Ribbon windows between metal or concrete spandrels, fine mullions.
    float gy = farFade(.46, farIn(farF, .4, .86, farWS), farRy);
    float mull = farFade(.92, farIn(farFx, .04, 1., farWB), farRx);
    farGlass = gy * mull;
    farLit = farOffice(farStorey, vFarInfo.x, farSeed, farShare * 1.1, farRy) * .95 * farGlass;
  } else if (farKind == 3.) {
    // A curtain wall: vision glass over a spandrel of opaque glass at each
    // floor, on a mullion grid in the frame colour.
    float spandrel = farFade(.2, farIn(farF, -.2, .2, farWS), farRy);
    float mull = farFade(.9, farIn(farFx, .05, 1., farWB), farRx);
    farGlass = mull;
    farLit = farOffice(farStorey, vFarInfo.x, farSeed, farShare * 1.2, farRy) * 1.05 * mull * (1. - spandrel);
  } else if (farKind == 6.) {
    // Louvres round rooftop plant, or a stair house's plain wall.
    float louvre = farFade(.82, .65 + .35 * step(.45, fract(farY * 3.5)), clamp(1.6 - 2.4 * fwidth(farY * 3.5), 0., 1.));
    farWall = mix(louvre, 1., step(.5, fract(farSeed * 3.3)));
  } else {
    // A rooftop sign board in two fields of colour, lit from above at night.
    float split = farFade(.5, step(.42 + .2 * fract(farSeed * 5.1), fract(farB * .5)), farRx);
    farWall = mix(1., .55 + .5 * fract(farSeed * 17.3), split);
    farLit = vFarColour * farWall * 1.4;
  }
  // The shop or lobby storey of blocks that stand on the street.
  if (farY < farFh * .97 && farTop > 7. && (farKind == 0. || farKind == 2. || farKind == 3.)) {
    float shopfront = farFade(.62, farIn(farF, .1, .72, farWS), farRy);
    float shopRx = clamp(1.6 - 2.4 * fwidth(vFarInfo.x / 7.), 0., 1.);
    float shopLot = farHash(vec2(floor(vFarInfo.x / 7.), farSeed * 37.));
    float shopOn = step(.5, shopLot) * (.5 + .5 * fract(shopLot * 9.7));
    farGlass = max(farGlass, shopfront);
    farLit = farLit * (1. - shopfront) + shopfront * vec3(1., .84, .64) * farFade(.37, shopOn, shopRx) * .85;
  }
  // The coping along the roof and a louvred crown on the tallest.
  float farCope = farIn(farTop - farY, -1., .32, fwidth(farY));
  farWall *= 1. + .16 * farCope * step(farKind, 5.5);
  // The rooms behind clear glass, or tinted coated glass on a curtain wall.
  vec3 farPane = farKind == 3. ? mix(vec3(.04, .06, .065), vec3(.06, .052, .042), step(.7, fract(farSeed * 6.1))) : vec3(.04, .05, .06);
  diffuseColor.rgb = mix(vFarColour * farWall, farPane, farGlass);
  // Streets between blocks stay in shade.
  diffuseColor.rgb *= mix(.5, 1., smoothstep(-2., 16., farY));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  totalEmissiveRadiance += farLit * farWindows.y;
  // At night the walls catch a little of the street's light from below and
  // of the glowing haze, so their outlines stay apart from the sky.
  totalEmissiveRadiance += diffuseColor.rgb * farWindows.w * (.006 + .03 * (1. - smoothstep(0., 22., farY)));
  #ifdef USE_FOG
  if (farGlass * farWindows.z > .01) {
    // Glass mirrors the hazy sky it faces; coated curtain walls more.
    vec3 farTo = normalize(vViewPosition);
    vec3 farR = (vec4(reflect(-farTo, farN), 0.) * viewMatrix).xyz;
    farR.y = abs(farR.y);
    float farM = 1. - clamp(dot(farN, farTo), 0., 1.), farM2 = farM * farM;
    float farF0 = farKind == 3. ? .12 + .16 * fract(farSeed * 4.3) : .05;
    totalEmissiveRadiance += hazeSky(farR, fogColor) * farGlass * farWindows.z * (farF0 + (1. - farF0) * farM2 * farM2 * farM);
  }
  #endif`,
      );
}
// Small consecutive parts of a long batch are usually neighbours in the
// street (e.g. one counter after another in Nakamise). Skip whole prefixes
// and suffixes without splitting a single material into more draw calls.
// The range is conservative: include every vertex of every indexed triangle.
const streetFrustum = new T.Frustum(), streetClip = new T.Matrix4();
function streetBatch(group) {
  // Only static groups built in world coordinates, never a moving vehicle,
  // a sliding sash or foliage with shader-displaced vertices.
  for (const mesh of group.children) {
    const g=mesh.geometry;
    if(!g.index || g.index.count<4608 || g.attributes.wind) continue;
    g.userData.streetParts=streetBounds(g);
  }
  return group;
}
function streetBounds(g) {
  const p=g.attributes.position, index=g.index.array, parts=[];
  const point=new T.Vector3();
  for(let start=0;start<index.length;start+=1536) {
    const end=Math.min(index.length,start+1536), bounds=new T.Box3();
    for(let k=start;k<end;k++) bounds.expandByPoint(point.fromBufferAttribute(p,index[k]));
    parts.push({start,end,bounds:bounds.expandByScalar(.18)});
  }
  return parts;
}
function streetRange(g, shadows) {
  if (shadows) {
    g.setDrawRange(0,Infinity);
    return true;
  }
  const parts=g.userData.streetParts;
  let a=0,b=parts.length-1;
  while(a<=b && !streetFrustum.intersectsBox(parts[a].bounds)) a++;
  if(a>b) return false;
  while(b>a && !streetFrustum.intersectsBox(parts[b].bounds)) b--;
  g.setDrawRange(parts[a].start,parts[b].end-parts[a].start);
  return true;
}
// Before each render: leave out batches beyond 640 m, as the old far plane
// did, and low far buildings away from the eye; then fold away the far
// massing of every sector the city has streamed in detail.
function farSync(renderer, scene, camera) {
  const eye = camera.position;
  streetFrustum.setFromProjectionMatrix(streetClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const shadows = renderer.shadowMap.enabled && (renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate);
  for (const child of scene.children) {
    // Only static batches from combine(): moving figures keep their own state.
    if (!child.isGroup || child.position.lengthSq()) continue;
    const list = child.children;
    let batches = true;
    for (let i = 0; i < list.length && batches; i++) batches = list[i].isMesh;
    if (!batches) continue;
    for (const m of list) {
      const sphere = m.geometry.boundingSphere;
      // A batch its owner has set aside (a park's distant trees once its
      // near ones are built) stays hidden.
      if (sphere && !m.userData.setAside) {
        m.visible = sphere.distanceToPoint(eye) < 640;
        const g=m.geometry;
        if(m.visible && g.userData.streetParts)
          m.visible=streetRange(g,shadows && m.castShadow);
      }
    }
  }
  for (const m of farNear) m.visible = m.geometry.boundingSphere.distanceToPoint(eye) < 380;
  const map = farUniforms.farSectors.value;
  if (!map) return;
  // The streamed sectors and which have their detail, as two running hashes
  // and a count: every render asks, so no string is built until they change.
  let h1 = 0,
    h2 = 0,
    n = 0;
  for (const s of loaded) {
    const k = (s.x * 73856093) ^ (s.z * 19349663) ^ (s.detailGroup ? 83492791 : 0);
    h1 = (h1 + k) | 0;
    h2 = (h2 + Math.imul(k, 2654435761) + (k >>> 7)) | 0;
    n++;
  }
  const q = farLoadedQuick;
  if (h1 === q[0] && h2 === q[1] && n === q[2]) return;
  q[0] = h1;
  q[1] = h2;
  q[2] = n;
  let sig = '';
  for (const s of loaded) sig += s.x + ',' + s.z + (s.detailGroup ? 'd;' : ';');
  if (sig === farLoadedSig) return;
  farLoadedSig = sig;
  const data8 = map.image.data,
    cols = map.image.width;
  data8.fill(0);
  for (const s of loaded) {
    const i = 2 * (Math.floor(s.x / size) - farOrigin[0] + (Math.floor(s.z / size) - farOrigin[1]) * cols);
    data8[i] = 255;
    if (s.detailGroup) data8[i + 1] = 255;
  }
  map.needsUpdate = true;
}
// The sector index of a point, as the far massing and its map count them.
function farSector(x, z) {
  const map = farUniforms.farSectors.value;
  return map ? Math.floor(x / size) - farOrigin[0] + (Math.floor(z / size) - farOrigin[1]) * map.image.width : -1;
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
// Generated city outside the ward. Near the border a dense mix of houses,
// pencil blocks, offices and mansion slabs; further out larger blocks; tower
// mansions scattered through it, most along the rivers; clusters of office
// towers on podiums, with setbacks and louvred crowns, where a ward names a
// district. Flat roofs carry stair houses and plant rooms, raised water tanks
// near the border, and here and there a sign board.
function farOuterCity(walls, beacons) {
  const B = data.border,
    rand = random(90417),
    districts = typeof wardDistricts === 'function' ? wardDistricts() : [],
    tones = typeof facadeTones === 'object' ? facadeTones : {},
    tone = (name, fallback) => (tones[name] ? tones[name][Math.floor(rand() * tones[name].length)] : fallback),
    shade = (c, k) => [16, 8, 0].reduce((out, v) => out | (Math.round(((c >> v) & 255) * k) << v), 0);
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
  // The bearing from (x, z) towards the border: on a river bank, the view.
  const toBorder = (x, z) => Math.atan2(sample(x, z - 30)[0] - sample(x, z + 30)[0], sample(x - 30, z)[0] - sample(x + 30, z)[0]);
  const clearOf = (ring, margin, h = 0) => {
    for (let i = 0; i < ring.length; i += 2) {
      const [dist, wetBank] = sample(ring[i], ring[i + 1]);
      if (dist < margin || (wetBank && dist < 105) || inside(ring[i], ring[i + 1], B)) return false;
      if (typeof wardSkylineClear === 'function' && wardSkylineClear(ring[i], ring[i + 1], h)) return false;
    }
    return true;
  };
  const street = (x, z) => 0.35 * Math.sin(x / 1900 + 1.3) + 0.3 * Math.cos(z / 1500 - 0.4) + 0.12;
  // A point d along angle a and e across it from (x, z).
  const off = (x, z, a, d, e) => [x + Math.cos(a) * d - Math.sin(a) * e, z + Math.sin(a) * d + Math.cos(a) * e];
  // What stands on a flat roof of w by d at height h.
  const roofTop = (x, z, w, d, angle, h, colour, tier, near, seed) => {
    if (rand() < 0.7) {
      const pw = Math.min(w * 0.6, 3 + rand() * w * 0.3),
        pd = Math.min(d * 0.6, 2.6 + rand() * d * 0.25),
        [px, pz] = off(x, z, angle, (rand() - 0.5) * (w - pw) * 0.7, (rand() - 0.5) * (d - pd) * 0.7),
        ph = 2.8 + rand() * 2.2;
      walls(farBox(px, pz, pw, pd, angle), h, h + ph, { fh: ph, seed, tier, kind: FAR.plant, colour: shade(colour, 0.9), top: h + ph });
    }
    // A panel water tank raised on a steel stand: its legs are too thin to see from here.
    if (near && rand() < 0.4) {
      const s = 2 + rand() * 1.4,
        [tx, tz] = off(x, z, angle, (rand() - 0.5) * (w - s - 2), (rand() - 0.5) * (d - s - 2)),
        legs = 1.2 + rand() * 1.6;
      walls(farBox(tx, tz, s, s * (0.7 + rand() * 0.3), angle), h + legs, h + legs + 1.8, { fh: 1.8, seed, tier, kind: FAR.plant, colour: [0xc7d0d2, 0xd9d3c3, 0xb5c2c4, 0xa7b9c3][Math.floor(rand() * 4)], top: h + legs + 1.8 });
    }
    // A sign board facing the street on its frame (too thin to see).
    if (near && w > 10 && rand() < 0.07) {
      const bw = Math.min(w * 0.85, 8 + rand() * 6),
        bh = 3.5 + rand() * 2.5,
        side = rand() < 0.5 ? -1 : 1,
        [sx, sz] = off(x, z, angle, 0, side * (d / 2 - 0.6)),
        y0 = h + 1 + rand() * 1.5;
      walls(farBox(sx, sz, bw, 0.35, angle), y0, y0 + bh, { fh: bh, seed: rand(), tier, kind: FAR.board, colour: [0xf2f0ea, 0xe8d23a, 0xd8402e, 0x2f5fa8, 0x3c9a5a, 0xf4f4f4, 0x1d2a3a][Math.floor(rand() * 7)], top: y0 + bh });
    }
  };
  // A tower mansion: balconies all round, sometimes on a low podium, a
  // crown of louvres round the plant, aviation lights from 60 m.
  const towerMansion = (x, z, h, w, d, angle, tier) => {
    const seed = rand(),
      colour = [0xe8e4dc, 0xddd3c3, 0xd6cbbb, 0xcfd3d4, 0xc9c2b4, 0xe3ded3, 0xb9b4aa][Math.floor(rand() * 7)],
      ring = farBox(x, z, w, d, angle);
    if (!clearOf(ring, 20, h)) return;
    if (rand() < 0.4) {
      const ph = 6 + Math.floor(rand() * 2) * 4.2;
      walls(farBox(x, z, w * 1.5, d * 1.35, angle), -0.3, ph, { fh: 4.2, seed, tier, kind: FAR.ribbon, colour: tone('lobby', 0x8b8681), top: ph });
    }
    walls(ring, -0.3, h, { fh: 3.15, seed, tier, kind: FAR.tower, colour, top: h });
    const ch = 4 + rand() * 4;
    walls(farBox(x, z, w * 0.82, d * 0.82, angle), h, h + ch, { fh: ch, seed, tier, kind: FAR.plant, colour: shade(colour, 0.92), top: h + ch });
    if (h >= 44) farBeacons(beacons, ring, h + ch, h >= 60 ? farGroup(x, z) : -1);
  };
  const base = 30;
  for (let gz = gz0; gz < gz0 + gh * cell; gz += base)
    for (let gx = gx0; gx < gx0 + gw * cell; gx += base) {
      const [dist, wetBank] = sample(gx, gz);
      if (dist < 12) continue;
      const spacing = dist < 450 ? 30 : dist < 1500 ? 60 : 130;
      if (rand() > (base / spacing) ** 2) continue;
      const x = gx + (rand() - 0.5) * base,
        z = gz + (rand() - 0.5) * base,
        near = dist < 700,
        // Along a river the banks are lined with taller mansions.
        bank = wetBank && dist < 420,
        roll = rand();
      if (roll < (bank ? 0.012 : dist < 1500 ? 0.004 : 0.012)) {
        // Mansions on a river bank stay moderate; the tallest stand further back.
        const floors = bank ? 14 + Math.floor(rand() * 14) : 18 + Math.floor(rand() ** 1.4 * 26),
          s = 24 + rand() * 14;
        towerMansion(x, z, floors * 3.15 + 1, s, s * (0.75 + rand() * 0.3), street(x, z), 2);
        continue;
      }
      let kind, floors, w, d, angle = street(x, z), fh = 3.2, colour, front = 9;
      const type = rand(),
        houses = dist < 450 ? (bank ? 0.2 : 0.42) : dist < 1500 ? 0.3 : 0.12;
      if (type < houses) {
        // Houses and their small neighbours, two and three storeys.
        kind = FAR.house;
        floors = 2 + Math.floor(rand() * 2);
        fh = 3;
        w = spacing * (0.5 + rand() * 0.38);
        d = spacing * (0.45 + rand() * 0.4);
        colour = tone('mortar', 0xe2d9cc);
      } else if (type < houses + (bank ? 0.32 : 0.2)) {
        // A mansion slab, balconies to the south or to the river view.
        kind = FAR.slab;
        floors = 7 + Math.floor(rand() ** 1.3 * (bank ? 9 : 7));
        fh = 3.05;
        w = Math.min(spacing * 1.6, 26 + rand() * 30);
        d = 10 + rand() * 3.5;
        front = bank ? toBorder(x, z) : PI / 2 + (rand() - 0.5) * 0.5;
        angle = front - PI / 2;
        colour = tone(rand() < 0.6 ? 'balcony' : 'railing', 0xd9cfc2);
      } else {
        // Pencil blocks, older tiled blocks and offices of four to eleven storeys.
        const office = rand() < (dist < 1500 ? 0.35 : 0.45);
        kind = office ? (rand() < 0.6 ? FAR.ribbon : FAR.glass) : FAR.punched;
        floors = 4 + Math.floor(rand() ** 1.6 * (dist < 450 ? 7 : 9));
        fh = office ? 3.7 : 3.15;
        w = spacing * (0.35 + rand() * 0.45);
        d = spacing * (0.4 + rand() * 0.45);
        colour = office ? tone(kind === FAR.glass ? 'office' : 'ribbon', 0xb8bcbf) : tone(['mosaic', 'alc', 'grey', 'stained', 'banded'][Math.floor(rand() * 5)], 0xcfc9be);
      }
      // Far out, a block stands for a whole street of them.
      if (dist >= 1500) floors += Math.floor(rand() * 3);
      const h = floors * fh + 0.6,
        seed = rand(),
        ring = farBox(x, z, w, d, angle),
        tier = h < 12 && dist < 1500 ? 0 : 2;
      if (!clearOf(ring, 8, h)) continue;
      walls(ring, -0.3, h, { fh, seed, tier, kind, colour, top: h, front });
      if (kind !== FAR.house && (dist < 1500 || h > 30)) roofTop(x, z, w, d, angle, h, colour, tier, near, seed);
    }
  // Office districts: towers on podiums, with setbacks and crowns.
  for (const [index, [cx, cz, radius, count, low, high]] of districts.entries())
    for (let k = 0; k < count; k++) {
      const a = rand() * 2 * PI,
        r = radius * Math.sqrt(rand()),
        x = cx + Math.cos(a) * r,
        z = cz + Math.sin(a) * r,
        h = low + (high - low) * rand() ** 1.5,
        w = 26 + rand() * 26,
        d = 22 + rand() * 22,
        angle = street(x, z) + (rand() < 0.3 ? 0.5 : 0),
        ring = farBox(x, z, w, d, angle),
        seed = rand(),
        style = rand(),
        homes = rand() < 0.25,
        kind = homes ? FAR.tower : rand() < 0.72 ? FAR.glass : FAR.ribbon,
        colour = homes ? tone('balcony', 0xddd3c3) : kind === FAR.glass ? [0xb9c1c6, 0xd8dcdc, 0x9aa3a8, 0xc9c2b4, 0x7d868c][Math.floor(rand() * 5)] : tone('ribbon', 0xcacdcb),
        fh = homes ? 3.15 : 4.1,
        group = farGroup(0, 0, 'district' + index);
      if (!clearOf(ring, 30, h)) continue;
      if (style < 0.5) {
        // A podium of shops and lobbies, wider than the tower.
        const ph = 9 + Math.floor(rand() * 3) * 4.5;
        walls(farBox(x, z, w * (1.3 + rand() * 0.4), d * (1.3 + rand() * 0.4), angle), -0.3, ph, { fh: 4.5, seed, tier: 2, kind: FAR.ribbon, colour: tone('lobby', 0x8b8681), top: ph });
      }
      let topRing = ring,
        roof = h;
      if (style > 0.3 && style < 0.75) {
        // A setback: the upper floors stand in from the shaft.
        const at = Math.round((h * (0.55 + rand() * 0.2)) / fh) * fh,
          inset = 0.72 + rand() * 0.14;
        walls(ring, -0.3, at, { fh, seed, tier: 2, kind, colour, top: at });
        topRing = farBox(x, z, w * inset, d * inset, angle);
        walls(topRing, at, h, { fh, seed, tier: 2, kind, colour, top: h });
        farBeacons(beacons, ring, at, -1);
      } else walls(ring, -0.3, h, { fh, seed, tier: 2, kind, colour, top: h });
      // The crown: louvres round the plant, under the heliport deck.
      const ch = 6 + rand() * 8,
        crown = farBox(x, z, w * (style > 0.3 && style < 0.75 ? 0.6 : 0.8), d * (style > 0.3 && style < 0.75 ? 0.6 : 0.8), angle);
      walls(crown, roof, roof + ch, { fh: ch, seed, tier: 2, kind: FAR.plant, colour: shade(colour, 0.85), top: roof + ch });
      farBeacons(beacons, topRing, roof + (rand() < 0.5 ? ch : 0), group);
    }
  // Tower mansions along the rivers and on the far bank of the Sumida.
  for (let k = 0; k < 16; k++) {
    const x = gx0 + rand() * gw * cell,
      z = gz0 + rand() * gh * cell,
      [dist, wetBank] = sample(x, z);
    if (dist < 600 || dist > 2600 || (!wetBank && rand() < 0.6)) continue;
    const floors = 20 + Math.floor(rand() * 22),
      s = 26 + rand() * 12;
    towerMansion(x, z, floors * 3.15 + 1, s, s * (0.75 + rand() * 0.3), street(x, z), 2);
  }
}
// Aviation lights as points a few pixels wide, dimmed by the haze. Those of a
// sync group flash for a quarter of the period, each group a quarter after
// the last, so the sky changes at most four times a period; the blink runs on
// life time, and its mover asks for a frame only when a group that changes is
// in view.
function farLights(list) {
  const g = new T.BufferGeometry(),
    p = [],
    phase = [];
  // Each sync group's lights are bounded for the view test of the mover.
  const at = new T.Vector3();
  for (let i = 0; i < list.length; i += 4) {
    const group = farGroups[list[i + 3]];
    p.push(list[i], list[i + 1], list[i + 2]);
    phase.push(group ? group.slot : -1);
    if (group) group.box.expandByPoint(at.set(list[i], list[i + 1], list[i + 2]));
  }
  for (const group of farGroups) if (!group.box.isEmpty()) group.box.getBoundingSphere(group.sphere);
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('farPhase', new T.Float32BufferAttribute(phase, 1));
  const lights = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: { farBeacon: farUniforms.farBeacon, farLife: lifeTime },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `uniform vec4 farBeacon;
uniform float farLife;
attribute float farPhase;
varying float vSeen;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mv;
  float dist = length(mv.xyz);
  float on = farPhase < 0. ? .6 : step(fract(farLife / ${FAR_BLINK.toFixed(1)} - farPhase * .25), .25);
  vSeen = farBeacon.x * on * exp(-dist * farBeacon.y * .55) * step(150., dist);
  gl_PointSize = vSeen > .01 ? clamp(2800. / dist, 2.5, 6.) : 0.;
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
  // The blink mover: true only in the step where a quarter of the period
  // ends and a group that flashes on or off then has lights in view.
  const view = new T.Frustum(),
    matrix = new T.Matrix4();
  let last = NaN;
  lifeMovers.push({
    move(dt, time) {
      if (farUniforms.farBeacon.value.x <= 0) return false;
      const slot = Math.floor((time / FAR_BLINK) * 4);
      if (slot === last) return false;
      const first = Number.isNaN(last);
      last = slot;
      if (first) return false;
      view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const on = slot % 4,
        off = (slot + 3) % 4;
      return farGroups.some((group) => (group.slot === on || group.slot === off) && !group.box.isEmpty() && view.intersectsSphere(group.sphere));
    },
  });
}
