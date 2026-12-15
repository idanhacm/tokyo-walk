// Sky, aerial perspective and the far city.
//
// One shader paints the sky for each light: a gradient with a hazy horizon,
// the sun or moon with its glow, clouds lifted from the sky photo and, at
// night, sparse stars over a glow of city light. The same sky, prefiltered
// once per light, lights metal and water, so reflections agree with it.
// Fog becomes aerial perspective: the haze thins with height, so towers keep
// their tops, and takes the sky's horizon colour in the direction of view,
// warmer toward a low sun. Every ward building beyond the streamed sectors
// stands as plain massing with a window pattern, and a generated city goes on
// past the border, so the horizon reads as a city in every direction.

const skyHaze = {
  // Shared by reference with every built-in material (see configureSky): the
  // horizon colour toward the sun with the haze height scale in metres, the
  // direction to the sun or moon with the forward-scattering exponent, and the
  // sky above the horizon band with the band's sharpness.
  toward: { x: 1, y: 1, z: 1, w: 320 },
  sun: { x: 0, y: 1, z: 0, w: 8 },
  dome: { x: 0, y: 0, z: 0, w: 6 },
};
// Per light: the sun or moon offset used by shadow(), colours in linear light
// (zenith, mid sky, horizon away from and toward the sun), haze density per
// metre and height scale, the disc and its glow, cloud tints and stars.
const skyModes = [
  {
    sun: [-60, 62, 85], zenith: [0.035, 0.1, 0.34], mid: [0.13, 0.25, 0.56],
    away: [0.42, 0.48, 0.58], toward: [0.7, 0.69, 0.66], density: 0.0007, height: 340, forward: 5,
    disc: [60, 55, 46, 0.99996], glow: [0.9, 0.78, 0.6, 260], band: 7,
    cloud: [1.16, 1.16, 1.16, 1], shade: [0.55, 0.6, 0.72, 0.4], photo: 1, stars: 0, env: 0.4,
  },
  {
    sun: [82, 25, 46], zenith: [0.04, 0.05, 0.17], mid: [0.17, 0.16, 0.32],
    away: [0.5, 0.33, 0.36], toward: [1.7, 0.78, 0.3], density: 0.0009, height: 300, forward: 4,
    disc: [46, 22, 7, 0.99995], glow: [1.6, 0.68, 0.22, 60], band: 5,
    cloud: [1.55, 0.86, 0.6, 1], shade: [0.2, 0.15, 0.24, 1.6], photo: 0, stars: 0, env: 0.3,
  },
  {
    sun: [-60, 38, 86], zenith: [0.0018, 0.0036, 0.013], mid: [0.006, 0.0105, 0.03],
    away: [0.085, 0.052, 0.06], toward: [0.08, 0.06, 0.08], density: 0.0008, height: 300, forward: 10,
    disc: [2.4, 2.35, 2.15, 0.99993], glow: [0.07, 0.08, 0.1, 700], band: 4.5,
    cloud: [0.07, 0.055, 0.065, 0.75], shade: [0.012, 0.013, 0.022, 0.6], photo: 0, stars: 1, env: 0.75,
  },
];
const skyUniforms = {
  skyPhoto: { value: null },
  skyTurn: { value: 0 },
  skyZenith: { value: new T.Color() },
  skyAway: { value: new T.Color() },
  hazeToward: { value: skyHaze.toward },
  hazeSun: { value: skyHaze.sun },
  hazeDome: { value: skyHaze.dome },
  skyDisc: { value: new T.Vector4() },
  skyGlow: { value: new T.Vector4() },
  skyCloud: { value: new T.Vector4() },
  skyShade: { value: new T.Vector4() },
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

function skyMaterial() {
  return new T.ShaderMaterial({
    name: 'Sky',
    uniforms: skyUniforms,
    side: T.BackSide,
    depthTest: false,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 vSkyDir;
void main() {
  vSkyDir = position;
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
}`,
    fragmentShader: `uniform sampler2D skyPhoto;
uniform float skyTurn;
uniform vec3 skyZenith, skyAway;
uniform vec4 hazeToward, hazeSun, hazeDome, skyDisc, skyGlow, skyCloud, skyShade, skyNight;
varying vec3 vSkyDir;
${skyHazeColor}
float skyHash(vec3 p) {
  p = fract(p * vec3(.1031, .103, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
void main() {
  vec3 d = normalize(vSkyDir);
  float up = max(d.y, 0.);
  float mu = dot(d, hazeSun.xyz);
  vec3 horizon = hazeHorizon(d, skyAway);
  vec3 sky = mix(hazeSky(d, skyAway), skyZenith, smoothstep(.1, .95, up));
  float m = max(mu, 0.);
  sky += skyGlow.rgb * (pow(m, skyGlow.w) + .08 * pow(m, 6.) * smoothstep(-.1, .2, d.y));
  // Clouds from the photo, turned so its sun stands where the light comes from.
  vec2 uv = vec2(fract(atan(d.z, d.x) * .1591549 + .5 + skyTurn), asin(clamp(d.y, -1., 1.)) * .3183099 + .5);
  vec3 photo = texture2D(skyPhoto, uv).rgb;
  float blue = (photo.b - photo.r) / max(photo.b, .001);
  float cover = smoothstep(.58, .2, blue) * smoothstep(.0, .07, d.y) * skyCloud.w;
  float lum = dot(photo, vec3(.2126, .7152, .0722));
  vec3 tinted = mix(skyShade.rgb, skyCloud.rgb * lum * 1.5, smoothstep(.12, .75, lum));
  tinted *= 1. + skyShade.w * pow(m, 3.);
  // Cloud bases near the horizon catch the haze.
  tinted = mix(tinted, horizon * 1.1, exp(-up * 7.) * .7);
  vec3 cloud = mix(tinted, photo * skyCloud.rgb, skyNight.z);
  // Sparse stars, faded into the glow near the horizon and behind clouds.
  if (skyNight.x > 0.) {
    vec3 g = d * 210.;
    vec3 cell = floor(g);
    float pick = skyHash(cell);
    vec3 at = cell + .2 + .6 * vec3(skyHash(cell + 7.1), skyHash(cell + 3.7), skyHash(cell + 1.3));
    float px = length(fwidth(g));
    float star = (1. - smoothstep(.25 * px, 1.1 * px, length(g - at))) * step(.9965, pick);
    sky += skyNight.x * star * (.25 + 1.4 * fract(pick * 173.)) * smoothstep(.05, .35, d.y)
      * mix(vec3(1., .86, .74), vec3(.78, .86, 1.), fract(pick * 71.)) * (1. - cover);
  }
  sky = mix(sky, cloud, cover);
  // The disc of the sun or moon, partly hidden by clouds.
  float edge = max(fwidth(mu), 1e-6);
  float disc = smoothstep(skyDisc.w - edge, skyDisc.w + edge, mu);
  vec3 face = skyDisc.rgb;
  if (skyNight.y > 0.) {
    // Faint seas on the moon.
    vec3 q = normalize(d - hazeSun.xyz * mu) * acos(clamp(mu, -1., 1.)) * 9000.;
    float seas = smoothstep(.4, .9, skyHash(floor(q / 18.) + 4.)) * .25 + .2 * smoothstep(30., 0., length(q - vec3(20., 25., 0.)));
    face *= 1. - seas;
  }
  sky = mix(sky, face, disc * (1. - .85 * cover));
  if (d.y < 0.) sky = mix(horizon, horizon * .82, smoothstep(0., -.3, d.y));
  gl_FragColor = vec4(sky, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

// Runs after the ward's materials exist and before the first frame.
function configureSky() {
  skyChunks();
  const photo = textures.sky;
  photo.wrapS = T.RepeatWrapping;
  photo.generateMipmaps = false;
  photo.minFilter = T.LinearFilter;
  photo.needsUpdate = true;
  skyUniforms.skyPhoto.value = photo;
  skyDome = new T.Mesh(new T.BoxGeometry(2, 2, 2), skyMaterial());
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -1e9;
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
function skyUniformsFor(n, forEnvironment = false) {
  const s = skyModes[n],
    u = skyUniforms,
    d = new T.Vector3(...s.sun).normalize();
  Object.assign(skyHaze.sun, { x: d.x, y: d.y, z: d.z, w: s.forward });
  Object.assign(skyHaze.toward, { x: s.toward[0], y: s.toward[1], z: s.toward[2], w: s.height });
  Object.assign(skyHaze.dome, { x: s.mid[0], y: s.mid[1], z: s.mid[2], w: s.band });
  u.skyZenith.value.setRGB(...s.zenith);
  u.skyAway.value.setRGB(...s.away);
  // Clamp the disc in the prefiltered map, so glossy surfaces do not sparkle.
  const disc = forEnvironment ? Math.min(1, 8 / s.disc[0]) : 1;
  u.skyDisc.value.set(s.disc[0] * disc, s.disc[1] * disc, s.disc[2] * disc, s.disc[3]);
  u.skyGlow.value.set(...s.glow);
  u.skyCloud.value.set(...s.cloud);
  u.skyShade.value.set(...s.shade);
  u.skyNight.value.set(s.stars, n === 2 ? 1 : 0, s.photo, 0);
  // Turn the photo so its sun (at u 0.598) lies in the direction of the light.
  u.skyTurn.value = 0.598 - (Math.atan2(d.z, d.x) / (2 * PI) + 0.5);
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
