// Light that bounces in the street canyons. A street lit only by the sky and
// a hemisphere of ground light reads as flat CG: in a real street the foot of
// a narrow street sees less sky than its top, the shaded side is lit warm by
// the sunlit wall and pavement across it, and a sunlit pavement lights the
// undersides of awnings and balconies from below.
//
// When the local lighting field recentres (every 12 m walked, a travel or a
// change of light: lightNeighborhood in materials.js), the footprints around
// the walker are drawn into a height map with each building's height, and
// two passes on the GPU turn it into a canyon map:
//   1. the height of the sun's shadow over every metre of ground, marched
//      toward the sun over the height map (a 2.5D shadow: buildings only);
//   2. for every metre of a 160 m square and four heights up to 27 m, the
//      horizon in eight directions (how much sky a point sees) and the first
//      wall in each, with the part of that wall and of the ground before it
//      that the sun lights: one bounce of sunlight, coloured by the wall and
//      the ground it comes off.
// Every lit material (lightShader) reads the two 3D textures once each: it
// dims its sky and ground light by what the canyon hides and adds the
// bounced sun, before the occlusion of the effects. Nothing runs per frame.
const canyon = {
  // The canyon map: CANYON_RES texels over CANYON_SIZE metres, CANYON_LEVELS
  // heights from 0 to CANYON_TOP m, spaced as the square of their index.
  res: 160,
  size: 160,
  levels: 4,
  top: 27,
  // The height map: 0.5 m texels over 256 m; the shadow heights at 1 m.
  mapRes: 512,
  mapSize: 256,
  shadeRes: 256,
  // Shared by reference with every lit material.
  frame: { value: new T.Vector3(0, 0, 1 / 160) },
  // Strength (0 until the first map), the ground light of shaded floors and
  // the bounce's gain.
  look: { value: new T.Vector3(0, 0.55, 1) },
  // The colour of light off a warm wall (beige, brick) and off the floor;
  // by night the shops' light (rgb) and 1.
  wallTint: { value: new T.Color(1.15, 0.99, 0.8) },
  floorTint: { value: new T.Color(1, 0.98, 0.95) },
  night: { value: new T.Vector4() },
  sky: { value: null },
  sun: { value: null },
  heights: null,
  canvas: null,
  map: null,
  shade: null,
  target: null,
  passes: null,
  failed: false,
};
// The building heights by outline, from the sectors (city.js).
function canyonHeights() {
  if (canyon.heights) return canyon.heights;
  const heights = (canyon.heights = new Map());
  for (const s of sectors.values()) for (const b of s.buildings) heights.set(b.p, b);
  return heights;
}
const canyonVertex = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }';
// Pass 1: the height of the sun's shadow above each metre (shadow at points
// below it), from the roofs between it and the sun. R: the roof here, G: the
// shadow, both over 64 m; B and A: the walls' albedo (by night the glow of
// their ground floor) and warmth, from the height map's green and blue.
const canyonShadeShader = `
uniform sampler2D heights;
uniform vec4 sunDir;
uniform vec2 texel;
void main() {
  vec2 uv = gl_FragCoord.xy * texel;
  float H = texture2D(heights, uv).r * 64., S = H;
  vec2 toward = sunDir.xy / CANYON_MAP;
  float s = .5;
  for (int k = 0; k < 36; k++) {
    vec2 at = uv + toward * s;
    if (any(lessThan(at, vec2(0.))) || any(greaterThan(at, vec2(1.)))) break;
    S = max(S, texture2D(heights, at).r * 64. - s * sunDir.z);
    s += max(.6, s * .13);
  }
  gl_FragColor = vec4(H / 64., S / 64., texture2D(heights, uv).gb);
}`;
// Pass 2, one height (level) at a time into both 3D textures: the sky that a
// point sees, relative to open ground, and the sunlight bounced onto it,
// over the sun's light at normal incidence.
//   sky: R up-facing, G side-facing (toward the street: away from the
//        nearest wall), B the sunlit share of the floor around, A the warmth
//        of the walls that light it
//   sun: R side-facing / 2, G up-facing, B down-facing, A the share of the
//        side light that comes off walls (the rest off the floor)
// By night the walls give the light of their lit ground floors (shops and
// entrances) in place of bounced sunlight, and the floor gives none.
const canyonMarchShader = `
uniform sampler2D shade;
uniform vec4 frame, map, sunDir;
uniform vec2 albedo;
uniform float night;
layout(location = 0) out highp vec4 canyonSkyOut;
layout(location = 1) out highp vec4 canyonSunOut;
const float PI = 3.14159265;
vec4 shadeAt(vec2 p) { vec4 v = texture(shade, (p - map.xy) * map.z + .5); return vec4(v.xy * 64., v.zw); }
// Projected solid angles of an elevation band [a, b] for a receiver facing
// the band's direction, facing up and facing down.
float sideBand(float a, float b) { return .5 * (b - a) + .25 * (sin(2. * b) - sin(2. * a)); }
float upBand(float a, float b) { a = sin(max(a, 0.)); b = sin(max(b, 0.)); return .5 * (b * b - a * a); }
float downBand(float a, float b) { a = sin(min(a, 0.)); b = sin(min(b, 0.)); return .5 * (a * a - b * b); }
void main() {
  vec2 P = frame.xy + gl_FragCoord.xy * frame.z;
  float y = frame.w, ground = max(y, 0.);
  float sunUp = max(sunDir.w, 0.), sunFlat = sqrt(max(1. - sunDir.w * sunDir.w, 0.));
  vec3 sunL = vec3(sunDir.x * sunFlat, sunDir.w, sunDir.y * sunFlat);
  float horizon[8], side[8], wallShare[8], warmth[8];
  float vUp = 0., near = 1e9, bUp = 0., bDown = 0., litSum = 0., litW = 0.;
  vec2 face = vec2(1., 0.);
  // The eight directions turn from texel to texel, so their seams blur into
  // the filtering instead of drawing rays.
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * PI * .25;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * PI * .25 + spin;
    vec2 d = vec2(cos(a), sin(a));
    float t = 0., s = .6, hitD = 0., hitH = 0., hitS = 0., prevS = 0., lit = 0., litN = 0., hitA = 0., hitW = 0.;
    bool hit = false;
    for (int k = 0; k < CANYON_STEPS; k++) {
      vec4 v = shadeAt(P + d * s);
      t = max(t, (v.x - y) / s);
      if (!hit) {
        if (v.x > ground + 1.) {
          hit = true;
          hitD = s;
          hitH = v.x;
          hitS = prevS;
          // The wall's own colour, a little inside its outline.
          vec4 w = shadeAt(P + d * (s + .8));
          hitA = w.z;
          hitW = w.w;
        } else {
          // The floor (or a low roof) before the first wall: lit where the
          // shadow lies below it. Nearer floor counts more.
          float w = 1. / (1. + s);
          lit += w * step(v.y, v.x + .25);
          litN += w;
          prevS = v.y;
        }
      }
      s += max(.6, s * .15);
    }
    float e = atan(t);
    horizon[i] = e;
    vUp += cos(e) * cos(e);
    float floorLit = litN > 0. ? lit / litN : 1.;
    // The floor spans the view below the foot of the first wall.
    float foot = hit ? -atan(ground / max(hitD, .1)) : 0.;
    float floorR = albedo.y * sunUp * floorLit * (1. - night);
    float wallR = 0., wa = 0., wb = 0.;
    float cosW = max(dot(vec3(-d.x, 0., -d.y), sunL), 0.);
    if (hit && night > .5) {
      // The lit ground floor, up to the fascia.
      wa = atan(-y / hitD);
      wb = atan((min(hitH, 3.6) - y) / hitD);
      wallR = hitA;
    } else if (hit && cosW > 0.) {
      float lo = clamp(hitS, 0., hitH);
      wa = atan((lo - y) / hitD);
      wb = atan((hitH - y) / hitD);
      wallR = hitA * cosW;
    }
    float fromWall = wallR * sideBand(wa, wb), fromFloor = floorR * sideBand(-.5 * PI, foot);
    side[i] = fromWall + fromFloor;
    wallShare[i] = fromWall;
    warmth[i] = hitW;
    bUp += wallR * upBand(wa, wb);
    bDown += floorR * downBand(-.5 * PI, foot) + wallR * downBand(wa, wb);
    float down = downBand(-.5 * PI, foot);
    litSum += floorLit * down;
    litW += down;
    if (hit && hitD < near) {
      near = hitD;
      face = -d;
    }
  }
  // A side-facing receiver here faces the street: away from the nearest wall.
  float vSide = 0., wSum = 0., bSide = 0., bWall = 0., warm = 0.;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * PI * .25 + spin;
    float w = max(dot(vec2(cos(a), sin(a)), face), 0.);
    vSide += w * sideBand(horizon[i], .5 * PI);
    wSum += w;
    bSide += w * side[i];
    bWall += w * wallShare[i];
    warm += w * wallShare[i] * warmth[i];
  }
  vSide /= max(wSum * PI * .25, 1e-4);
  warm /= max(bWall, 1e-6);
  bSide *= .25;
  canyonSkyOut = vec4(vUp / 8., vSide, litW > 0. ? litSum / litW : 1., warm);
  canyonSunOut = vec4(bSide * .5, bUp * .25, bDown * .25, bSide > 1e-5 ? bWall * .25 / bSide : 0.);
}`;
// GLSL for lightShader: after the lights, before the occlusion of aomap.
const canyonGlsl = `
#if NUM_DIR_LIGHTS > 0
if (canyonLook.x > 0.) {
  vec3 cN = inverseTransformDirection(normal, viewMatrix);
  // A wall reads the street in front of it.
  vec2 cUv = (site.xz + cN.xz * 1.2 - canyonFrame.xy) * canyonFrame.z + .5;
  vec2 cRim = abs(cUv - .5) * 2.;
  float cFade = canyonLook.x * (1. - smoothstep(.78, .96, max(cRim.x, cRim.y)));
  if (cFade > 0.) {
    float cLevel = sqrt(clamp(site.y / ${canyon.top.toFixed(1)}, 0., 1.)) * ${(canyon.levels - 1).toFixed(1)};
    vec3 cAt = vec3(cUv, (cLevel + .5) / ${canyon.levels.toFixed(1)});
    vec4 cSky = texture(canyonSky, cAt);
    float cY = cN.y * cN.y, cUp = cN.y > 0. ? cY : 0., cDown = cY - cUp, cSide = 1. - cY;
    // The sky's share of the ambient (the hemisphere's sky half and the
    // image light) dims by the sky the canyon hides; the ground's share by
    // how much of the floor around lies in shade.
    // A face turned down sees the floor where the image light has its
    // ground: its light goes with the floor's.
    float cGround = mix(canyonLook.y, 1., cSky.b);
    float cVsky = cUp * cSky.r + cSide * cSky.g + cDown * cGround;
    vec3 cSkyLight = iblIrradiance, cGroundLight = vec3(0.);
    #if NUM_HEMI_LIGHTS > 0
    float cW = .5 * dot(normal, hemisphereLights[0].direction) + .5;
    cSkyLight += hemisphereLights[0].skyColor * cW;
    cGroundLight = hemisphereLights[0].groundColor * (1. - cW);
    #endif
    reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse
      - (cSkyLight * (1. - cVsky) + cGroundLight * (1. - cGround)) * cFade * BRDF_Lambert(material.diffuseColor), 0.);
    // The bounce within 60 m of the eye; beyond, a pixel holds too little
    // of a wall to show it.
    float cNear = cFade * (1. - smoothstep(42., 60., length(vViewPosition)));
    if (cNear > 0.) {
      vec4 cSun = texture(canyonSun, cAt);
      vec3 cLight = mix(directionalLights[0].color, canyonNight.rgb, canyonNight.w);
      vec3 cTint = mix(canyonFloorTint, mix(vec3(1.), canyonWallTint, cSky.a), cSun.a);
      reflectedLight.indirectDiffuse += cLight * cTint * (cSide * cSun.r * 2. + cUp * cSun.g + cDown * cSun.b)
        * (canyonLook.z * cNear) * BRDF_Lambert(material.diffuseColor);
    }
  }
}
#endif
`;
function canyonShader(shader) {
  const f = shader.fragmentShader;
  if (!f.includes('#include <lights_fragment_end>') || !f.includes('#include <aomap_fragment>') || !/varying vec3 site;/.test(f)) return;
  Object.assign(shader.uniforms, {
    canyonFrame: canyon.frame,
    canyonLook: canyon.look,
    canyonWallTint: canyon.wallTint,
    canyonFloorTint: canyon.floorTint,
    canyonSky: canyon.sky,
    canyonSun: canyon.sun,
    canyonNight: canyon.night,
  });
  shader.fragmentShader =
    'uniform vec3 canyonFrame, canyonLook, canyonWallTint, canyonFloorTint;\nuniform vec4 canyonNight;\nuniform highp sampler3D canyonSky, canyonSun;\n' +
    shader.fragmentShader.replace('#include <aomap_fragment>', canyonGlsl + '#include <aomap_fragment>');
}
// Builds the targets and passes on first use; false where they cannot be.
function canyonSetup() {
  if (canyon.passes) return true;
  if (canyon.failed || !renderer) return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = canyon.mapRes;
    canyon.canvas = canvas;
    const map = new T.CanvasTexture(canvas);
    map.flipY = false;
    map.generateMipmaps = false;
    map.minFilter = map.magFilter = T.LinearFilter;
    map.colorSpace = T.NoColorSpace;
    canyon.map = map;
    canyon.shade = new T.WebGLRenderTarget(canyon.shadeRes, canyon.shadeRes, {
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    });
    const { res, levels } = canyon,
      target = new T.WebGL3DRenderTarget(res, res, levels, {
        depthBuffer: false,
        generateMipmaps: false,
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
        count: 2,
      });
    // The second texture as a 3D texture too (the target makes only the first).
    const second = new T.Data3DTexture(null, res, res, levels);
    for (const t of [target.textures[0], second]) {
      t.minFilter = t.magFilter = T.LinearFilter;
      t.wrapS = t.wrapT = t.wrapR = T.ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.isRenderTargetTexture = true;
      t.renderTarget = target;
    }
    target.textures[1] = second;
    canyon.target = target;
    canyon.sky.value = target.textures[0];
    canyon.sun.value = second;
    const pass = (fragmentShader, uniforms, defines, glsl3) =>
      new T.ShaderMaterial({
        vertexShader: canyonVertex,
        fragmentShader,
        uniforms,
        defines,
        glslVersion: glsl3 ? T.GLSL3 : null,
        depthTest: false,
        depthWrite: false,
        blending: T.NoBlending,
        toneMapped: false,
      });
    const shadePass = pass(
      canyonShadeShader,
      { heights: { value: map }, sunDir: { value: new T.Vector4() }, texel: { value: new T.Vector2(1 / canyon.shadeRes, 1 / canyon.shadeRes) } },
      { CANYON_MAP: canyon.mapSize.toFixed(1) },
    );
    const marchPass = pass(
      canyonMarchShader,
      {
        shade: { value: canyon.shade.texture },
        frame: { value: new T.Vector4() },
        map: { value: new T.Vector4() },
        sunDir: shadePass.uniforms.sunDir,
        albedo: { value: new T.Vector2(0.45, 0.2) },
        night: { value: 0 },
      },
      { CANYON_STEPS: 22 },
      true,
    );
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const quad = new T.Mesh(shape, shadePass);
    quad.frustumCulled = false;
    const view = new T.Scene();
    view.add(quad);
    canyon.passes = { shadePass, marchPass, quad, view, eye: new T.OrthographicCamera() };
    return true;
  } catch (e) {
    canyon.failed = true;
    canyon.look.value.x = 0;
    return false;
  }
}
// Redraws the height map around (x, z) and the canyon map from it. Called by
// lightNeighborhood() when the local field recentres.
function canyonField(x, z) {
  if (!canyonSetup()) return;
  const { canvas, mapRes, mapSize, res, size, levels, top, passes } = canyon,
    c = canvas.getContext('2d'),
    px = mapRes / mapSize,
    heights = canyonHeights();
  // Whole metres, so the map's texels stay put as it moves.
  x = Math.round(x);
  z = Math.round(z);
  c.resetTransform();
  c.fillStyle = '#000';
  c.fillRect(0, 0, mapRes, mapRes);
  c.scale(px, px);
  c.translate(mapSize / 2 - x, mapSize / 2 - z);
  const reach = mapSize / 2 + 16,
    seen = new Set();
  for (let i = Math.floor((x - reach) / 16); i <= Math.floor((x + reach) / 16); i++)
    for (let j = Math.floor((z - reach) / 16); j <= Math.floor((z + reach) / 16); j++)
      for (const ring of solids.get(i * 10000 + j) || []) {
        if (seen.has(ring)) continue;
        seen.add(ring);
        const b = heights.get(ring);
        if (!b) continue;
        c.fillStyle = canyonPaint(b);
        c.beginPath();
        c.moveTo(ring[0], ring[1]);
        for (let k = 2; k < ring.length; k += 2) c.lineTo(ring[k], ring[k + 1]);
        c.closePath();
        c.fill();
      }
  canyon.map.needsUpdate = true;
  // The sun: toward it across the ground (x, z), the rise per metre across
  // the ground, and the sine of its elevation.
  const [a, b, d] = shadowAim(),
    n = Math.hypot(a, b, d),
    k = Math.hypot(a, d);
  passes.shadePass.uniforms.sunDir.value.set(a / k, d / k, b / k, b / n);
  const m = passes.marchPass.uniforms;
  m.map.value.set(x, z, 1 / mapSize, 0);
  m.night.value = mode === 2 ? 1 : 0;
  canyonLight(mode);
  const prev = renderer.getRenderTarget(),
    face = renderer.getActiveCubeFace(),
    level = renderer.getActiveMipmapLevel(),
    clear = renderer.autoClear;
  renderer.autoClear = false;
  passes.quad.material = passes.shadePass;
  renderer.setRenderTarget(canyon.shade);
  renderer.render(passes.view, passes.eye);
  passes.quad.material = passes.marchPass;
  const step = size / res;
  for (let l = 0; l < levels; l++) {
    m.frame.value.set(x - size / 2, z - size / 2, step, top * (l / (levels - 1)) ** 2);
    renderer.setRenderTarget(canyon.target, l);
    renderer.render(passes.view, passes.eye);
  }
  renderer.setRenderTarget(prev, face, level);
  renderer.autoClear = clear;
  canyon.frame.value.set(x, z, 1 / size);
  canyon.look.value.x = 1;
}
// The height map's colour for a building: its height (red), the albedo of
// its walls or by night the glow of its ground floor (green) and how warm
// its walls are (blue). Walls not yet built take a light beige.
const canyonLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function canyonPaint(b) {
  const look = b.look,
    hex = look && Number.isFinite(look.wall) ? look.wall : 0xcfc4b2,
    r = ((hex >> 16) & 255) / 255,
    g = ((hex >> 8) & 255) / 255,
    bl = (hex & 255) / 255,
    albedo = clamp(0.2126 * canyonLinear(r) + 0.7152 * canyonLinear(g) + 0.0722 * canyonLinear(bl), 0.06, 0.75),
    warmth = clamp(((r - bl) / Math.max(r, 0.05)) * 3, 0, 1),
    busy = shoppingArea(b.x, b.z) ? 1 : look?.busy ? 0.7 : look?.road ? 0.45 : 0.16,
    glow = busy * (0.75 + 0.5 * ((b.seed % 97) / 97));
  const byte = (v) => Math.round(clamp(v, 0, 1) * 255);
  return 'rgb(' + byte(b.height / 64) + ',' + byte(mode === 2 ? glow / 1.25 : albedo) + ',' + byte(warmth) + ')';
}
// Per light: the ground light of a shaded floor against a sunlit one, the
// bounce's gain, and by night the shops' light.
function canyonLight(n) {
  canyon.look.value.y = [0.55, 0.6, 1][n];
  canyon.look.value.z = [2.6, 3, 1][n];
  if (n === 2) canyon.night.value.set(1, 0.6, 0.3, 1).multiplyScalar(1).setW(1);
  else canyon.night.value.set(0, 0, 0, 0);
  canyon.night.value.x *= n === 2 ? 9 : 0;
  canyon.night.value.y *= n === 2 ? 9 : 0;
  canyon.night.value.z *= n === 2 ? 9 : 0;
}
