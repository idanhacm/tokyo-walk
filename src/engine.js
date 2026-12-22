const $ = (id) => document.getElementById(id),
  PI = Math.PI,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(58, 1, 0.063, 9000);
const sun = new T.DirectionalLight(0xffebca, 2.2),
  // The far shadow cascade: a light that adds nothing itself, whose coarse map
  // shades the sun's light beyond the reach of the sun's own map.
  sunFar = new T.DirectionalLight(0xffffff, 0),
  ambient = new T.HemisphereLight(0xe4f1ff, 0xffdfc6, 1.7);
const player = { x: 0, z: 0, yaw: 0, pitch: 0 };
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer,
  mode = 0,
  dirty = true,
  shadowX = Infinity,
  shadowZ = 0,
  shadowFarX = Infinity,
  shadowFarZ = 0,
  shadowFarDue = false;
// Living things, such as people, traffic and trees in the wind, move on life
// time: seconds that run only while life is awake (lifeStep in src/walk.js).
// A shader reads lifeTime.value as a uniform. A layer that moves things on
// the CPU adds a mover to lifeMovers: move(dt, time) advances it and returns
// true when something in view moved, so that the frame is drawn.
const lifeTime = { value: 0 },
  lifeMovers = [];
const textures = {},
  materials = {},
  colors = new Map(),
  // Keys whose pictures are layers of one texture array: key → [the array
  // material's key, the picture's index]. Their batches draw as one
  // (combineShared()).
  layerKeys = new Map();
function color(c) {
  if (!colors.has(c)) colors.set(c, new T.Color(c));
  return colors.get(c);
}
function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function paint(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  draw(c, w, h);
  return new T.CanvasTexture(canvas);
}
function material(key, map, extra = {}) {
  if (map) {
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
  }
  materials[key] = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    ...(map ? { map } : {}),
    ...extra,
  });
}
function fit() {
  camera.aspect = innerWidth / innerHeight;
  const offset = typeof look === 'object' ? look.fov || 0 : 0;
  camera.fov = clamp(52 / Math.sqrt(camera.aspect / 1.6), 51, 88) + offset;
  const output = $('fieldViewOut');
  if (output) output.textContent = Math.round(camera.fov) + '°';
  camera.updateProjectionMatrix();
  // Bound both retina scaling and total shaded pixels across all passes.
  const quality = typeof look === 'object' && look.quality;
  const [pixels, ratio] = quality === 'high' ? [2400000, 2] :
    quality === 'speed' ? [720000, .9] : [1400000, 1.25];
  // A desktop-sized software framebuffer can stall pointer events for
  // seconds. Limit only the 3D canvas, never the HUD, map or hit areas.
  // High is still available for full-size stills on the same device.
  const software=softwareRendered();
  const budget=software && quality!=='high' ?
    Math.min(pixels,quality==='speed'?331776:518400) : pixels;
  renderer.setPixelRatio(Math.min(software ? 1 : ratio, devicePixelRatio,
    Math.sqrt(budget / innerWidth / innerHeight)));
  renderer.setSize(innerWidth, innerHeight, false);
  dirty = true;
}
// Whether WebGL runs on a software renderer (SwiftShader, as on headless test
// runners and machines whose GPU is blocked, or Mesa's llvmpipe) rather than
// a GPU. Asked once, of the given context or the renderer's.
let softwareGl;
function softwareRendered(gl = renderer.getContext()) {
  if (softwareGl === undefined) {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    softwareGl = /swiftshader|llvmpipe|softpipe/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
  }
  return softwareGl;
}
// Asked before the renderer exists, of a throwaway context: a software
// renderer draws the canvas without multisampling. There each pixel's
// samples are rasterized and resolved on the CPU, which costs about a
// quarter of a direct frame (Rich effects off) at Shinobazu Pond; a GPU's
// canvas keeps its multisampling.
function softwareProbe() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const software = softwareRendered(gl);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return software;
  } catch {
    softwareGl = undefined;
    return false;
  }
}
// The loading card names each step and fills its bar by the step's share of
// the whole load. Shares are the time each step took in a headless,
// software-rendered load of Taitō at 1280 × 720, in tenths of a second; a
// step that a ward does not have is skipped along with its share. A real GPU
// makes the last steps much quicker, so the bar then ends early instead of
// waiting near the end.
const loadSteps = {
  open: ['Opening Tokyo', 3],
  paint: ['Painting streets', 17],
  sky: ['Painting the sky', 2],
  blocks: ['Laying out blocks', 2],
  skyline: ['Raising the skyline', 3],
  landmarks: ['Building landmarks', 10],
  map: ['Drawing the map', 5],
  furniture: ['Placing street furniture', 19],
  buildings: ['Raising buildings', 9],
  shaders: ['Preparing shaders', 3],
  textures: ['Unpacking textures', 11],
  light: ['Lighting the ward', 53],
};
const loadTotal = Object.values(loadSteps).reduce((sum, step) => sum + step[1], 0),
  loading = { start: 0, share: 0, began: 0, shown: 0, rested: 0 };
// Starts a step: shows its name, moves the bar to where the step begins and
// lets the page paint before the step's work runs.
function loadStep(key) {
  let start = 0;
  for (const k in loadSteps) {
    if (k === key) break;
    start += loadSteps[k][1];
  }
  Object.assign(loading, { start, share: loadSteps[key][1], began: performance.now() });
  $('loadText').textContent = loadSteps[key][0] + '…';
  loadShow(0);
  return loadRest(true);
}
// Fills the bar to a fraction of the current step, in whole percent, so the
// page repaints only when the bar visibly moves. It never moves back.
function loadShow(done) {
  const value = Math.floor((100 * (loading.start + loading.share * clamp(done, 0, 1))) / loadTotal),
    bar = $('loadBar');
  if (value <= loading.shown || !bar) return;
  loading.shown = value;
  bar.style.setProperty('--done', value / 100);
  bar.setAttribute('aria-valuenow', value);
}
// The part of the current step that its time so far would fill.
const loadElapsed = () => Math.min(0.95, (performance.now() - loading.began) / (100 * loading.share));
// Called between pieces of a long step. Fills the bar to the given fraction
// of the step, or by time, and lets the browser in once the step has kept
// the page busy for 50 ms.
function loadPause(done = loadElapsed()) {
  loadShow(done);
  return performance.now() - loading.rested > 50 ? loadRest(false) : null;
}
// Hands the main thread to the browser for input, painting and anything else
// waiting, then resumes through a posted message. With paint set, as a step
// begins, it first waits for the next frame so the step's name shows, but no
// more than 50 ms: a hidden tab runs no frames, and a busy GPU can hold them.
function loadRest(paint) {
  return new Promise((resume) => {
    const channel = new MessageChannel(),
      go = () => {
        clearTimeout(timer);
        channel.port2.postMessage(0);
      },
      timer = paint && setTimeout(go, 50);
    channel.port1.onmessage = () => {
      channel.port1.close();
      loading.rested = performance.now();
      resume();
    };
    if (paint && !document.hidden) requestAnimationFrame(go);
    else go();
  });
}
// Waits until the GPU has finished all the work sent to it so far (shader
// programs, uploads and draws) without blocking the page. A WebGL 2 fence
// reports through the event loop, so it is checked every 40 ms while the bar
// moves on by time. A GPU that never reports is given up on after 30 s. In a
// hidden tab nobody sees the card and timers run late, so it stops waiting.
async function loadGpu() {
  const gl = renderer.getContext(),
    fence = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return;
  gl.flush();
  const given = performance.now();
  while (!gl.isContextLost() && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) {
    if (document.hidden || performance.now() - given > 30000) break;
    loadShow(loadElapsed());
    await new Promise((wake) => setTimeout(wake, 40));
  }
  gl.deleteSync(fence);
}
async function setup() {
  await loadStep('open');
  renderer = new T.WebGLRenderer({
    canvas: $('view'),
    antialias: !softwareProbe() && look.quality === 'high',
    powerPreference: 'high-performance',
  });
  // Opaque meshes draw grouped by material in the order the materials were
  // made, as three.js draws them, except that a material standing for several
  // (layered() in a ward's materials) draws where the first of them did
  // (userData.drawOrder). Where two faces nearly coincide, such as a sign a
  // few millimetres off its board seen from afar, the same face wins as before.
  // The ground's finishes draw after everything else that is opaque, in
  // their own order, so the ground behind buildings, people and furniture is
  // hidden before it is shaded rather than shaded and then covered.
  const groundLate = { has: (m) => groundKeys.some((k) => materials[k] === m) };
  const order = (m) => (m.userData.drawLate ??= groundLate.has(m)) * 1e9 + (m.userData.drawOrder ?? m.id);
  renderer.setOpaqueSort(
    (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || order(a.material) - order(b.material) || a.z - b.z || a.id - b.id,
  );
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  shadowCascadeChunks();
  // Count every pass of a drawn frame (shadow map, reflection and main view)
  // together: shadow() resets the totals once at the start of each drawn tick.
  renderer.info.autoReset = false;
  fit();
  // Keep the view sized to the window while the ward loads. bind() adds the
  // same listener again, which the browser keeps only once.
  addEventListener('resize', fit);
  const loader = new T.TextureLoader();
  await Promise.all(
    Object.entries(images).map(async ([k, v]) => (textures[k] = await loader.loadAsync(v))),
  );
  textures.sky.mapping = T.EquirectangularReflectionMapping;
  textures.sky.colorSpace = T.SRGBColorSpace;
  scene.background = textures.sky;
  scene.backgroundRotation.y = 2.7;
  scene.fog = new T.FogExp2(0xcedeef, 0.0071);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -49, right: 49, bottom: -49, top: 49, near: 0.5, far: 250 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.035;
  // The far cascade covers ±SHADOW_FAR m at a quarter of the near map's
  // density, redrawn only after a longer walk (shadow()).
  sunFar.castShadow = true;
  sunFar.shadow.mapSize.set(2048, 2048);
  Object.assign(sunFar.shadow.camera, {
    left: -SHADOW_FAR, right: SHADOW_FAR, bottom: -SHADOW_FAR, top: SHADOW_FAR, near: 1, far: 1000,
  });
  sunFar.shadow.camera.updateProjectionMatrix();
  sunFar.shadow.bias = -0.00025;
  sunFar.shadow.normalBias = 0.16;
  sunFar.shadow.autoUpdate = false;
  // shadow() says when each map is redrawn.
  sun.shadow.autoUpdate = false;
  // Lit wherever the sun is (the reflection camera sees layer 1), so every
  // material compiles with the same lights in every pass.
  sunFar.layers.enable(1);
  scene.add(sun, sun.target, sunFar, sunFar.target, ambient);
  material('plain');
  material('glow', null, { emissive: 0xffb44c, emissiveIntensity: 0.3 });
  if (typeof wardTree !== 'function') {
    textures.branch = canopy(84);
    textures.spray = canopy(237);
  }
  for (const [k, t] of Object.entries(textures))
    if (k !== 'sky') {
      const foliage = k === 'branch' || k === 'spray';
      material(k, t, foliage ? { alphaTest: 0.46 } : {});
      if (foliage) materials[k].shadowSide = T.DoubleSide;
    }
  await loadStep('paint');
  makeSurfaces();
  // A ward may pause between its own pieces of work (loadPause).
  if (typeof configureWard === 'function') await configureWard();
  await loadStep('sky');
  configureSky();
  setLight(0);
}
function setLight(n) {
  mode = n;
  // Sunlight against the light of the sky and the ground: on a clear day a
  // shaded street gets a third or a quarter of the light of a sunlit one.
  // Shaded walls turn cool toward the blue sky and warm toward the ground,
  // whose bounce off sunlit pavement and the walls across the street is
  // nearly as bright. At night the moon is weak and the street lamps (the
  // ward's own) do the lighting.
  const [sky, fog, light, power, fill, glow] = [
    [1.23, 0xc9ddee, 0xffebd1, 3.8, 1.27, 0.26],
    [0.56, 0xf6b399, 0xffaa60, 3.05, 0.76, 0.68],
    [0.033, 0x172642, 0xaabfe6, 0.4, 0.35, 1.55],
  ][n];
  scene.backgroundIntensity = sky;
  scene.fog.color.setHex(fog);
  sun.color.setHex(light);
  sun.intensity = power;
  ambient.intensity = fill;
  ambient.color.setHex([0xbcd4ff, 0xa9b8e4, 0x8a9ccc][n]);
  ambient.groundColor.setHex([0xd0beaa, 0xd2a47e, 0x8c8078][n]);
  materials.glow.emissiveIntensity = glow;
  for (const [k, m] of Object.entries(materials))
    if (/^(sign|shop|lantern|facade)/.test(k)) {
      m.emissiveMap = m.map;
      m.emissive.setHex(0xffcc8f);
      m.emissiveIntensity = (k.startsWith('facade') ? 0.15 : 0.83) * glow;
    }
  if (typeof illuminateWard === 'function') illuminateWard(n);
  skyLight(n);
  postLights(n);
  shadowX = Infinity;
  dirty = true;
}
// Half the width of the far cascade, in metres.
const SHADOW_FAR = 150;
// Redraws the sun's shadow map after every 12 m walked, and the far cascade
// after every 48 m or a change of light. Each map's camera is moved in whole
// texels across the light's view, so a redrawn map lines up with the last
// one and shadow edges stay put. While walking, a far redraw waits for the
// next drawn frame, so no single frame pays for both maps.
function shadow() {
  renderer.info.reset();
  const { x, z } = player;
  // A walk's recentre of the local light runs a piece a frame (materials.js).
  if (typeof lightNeighborhoodStep === 'function') lightNeighborhoodStep();
  if (shadowFarDue) {
    shadowFarDue = false;
    shadowFar(x, z);
  }
  if (Math.hypot(x - shadowX, z - shadowZ) < 12) return;
  if (typeof lightNeighborhood === 'function') lightNeighborhood(x, z, !Number.isFinite(shadowX));
  const reset = !Number.isFinite(shadowX);
  shadowX = x;
  shadowZ = z;
  shadowPlace(sun, x, z, shadowAim(), 1, (2 * sun.shadow.camera.right) / sun.shadow.mapSize.x);
  sun.shadow.needsUpdate = true;
  renderer.shadowMap.needsUpdate = true;
  // After travel or a change of light both maps are redrawn at once.
  if (reset) shadowFar(x, z);
  else if (Math.hypot(x - shadowFarX, z - shadowFarZ) >= 48) shadowFarDue = true;
}
// Where the sun stands relative to the point it lights, for this light.
function shadowAim() {
  return mode === 1 ? [82, 25, 46] : [-60, 62, 85];
}
function shadowFar(x, z) {
  const offset = shadowAim();
  shadowFarX = x;
  shadowFarZ = z;
  shadowPlace(sunFar, x, z, offset, 480 / Math.hypot(...offset), (2 * SHADOW_FAR) / sunFar.shadow.mapSize.x);
  sunFar.shadow.needsUpdate = true;
  renderer.shadowMap.needsUpdate = true;
}
// Aims a light at (x, 0, z) from offset × reach, with the aim snapped to the
// texel grid of its shadow camera (which looks along -offset with y up).
function shadowPlace(light, x, z, offset, reach, texel) {
  const [a, b, c] = offset,
    n = Math.hypot(a, b, c),
    k = Math.hypot(a, c),
    // Right and up across the light's view.
    right = [c / k, 0, -a / k],
    up = [(-b * a) / (n * k), k / n, (-b * c) / (n * k)],
    u = x * right[0] + z * right[2],
    v = x * up[0] + z * up[2],
    du = Math.round(u / texel) * texel - u,
    dv = Math.round(v / texel) * texel - v,
    px = x + du * right[0] + dv * up[0],
    py = dv * up[1],
    pz = z + du * right[2] + dv * up[2];
  light.target.position.set(px, py, pz);
  light.position.set(px + a * reach, py + b * reach, pz + c * reach);
}
// A point light whose colour is black, as the street's bulbs are by day, or
// that is out of reach of the point it would light, adds nothing to it: the
// lit shaders skip such a light at one test instead of shading with it.
function skipDarkPointLights(C) {
  const begin = C.lights_fragment_begin,
    from = begin.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'),
    to = begin.indexOf('#pragma unroll_loop_end', from),
    info = 'getPointLightInfo( pointLight, geometryPosition, directLight );',
    direct = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
    loop = from < 0 || to < 0 ? '' : begin.slice(from, to);
  if (loop.split(info).length !== 2 || loop.split(direct).length !== 2 || loop.indexOf(info) > loop.indexOf(direct)) return;
  // Without point light shadows the lights are one loop rather than a copy
  // of the lighting per light: the same light in a quarter of the code, so a
  // software renderer builds each lit program faster.
  const open = '#pragma unroll_loop_start',
    close = '#pragma unroll_loop_end',
    unrolled = loop.replace(info, `if ( pointLight.color != vec3( 0.0 ) ) {\n\t\t${info}`).replace(direct, `if ( directLight.visible ) ${direct}\n\t\t}`) + close,
    declared = unrolled.indexOf(open);
  C.lights_fragment_begin =
    begin.slice(0, from) +
    unrolled.slice(0, declared) +
    `#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	${unrolled.slice(declared)}
	#else
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		if ( pointLight.color != vec3( 0.0 ) ) {
			${info}
			if ( directLight.visible ) ${direct}
		}
	}
	#endif` +
    begin.slice(to + close.length);
}
// The sun's own shadow map fades into the far cascade towards its edges, and
// the far cascade's light adds nothing, so its loop pass is skipped. With one
// shadow-casting light (no far cascade) the chunks behave as three.js's own.
function shadowCascadeChunks() {
  const C = T.ShaderChunk;
  if (C.shadowmap_pars_fragment.includes('shadowCascade')) return;
  skipDarkPointLights(C);
  const start = C.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'),
    end = C.lights_fragment_begin.indexOf('#pragma unroll_loop_end', start);
  if (start < 0 || end < 0) return;
  const call =
    'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';
  C.lights_fragment_begin =
    C.lights_fragment_begin.slice(0, start) +
    `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		#if !defined( USE_SHADOWMAP ) || NUM_DIR_LIGHT_SHADOWS < 2 || UNROLLED_LOOP_INDEX != 1
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
		directLight.color *= ( directLight.visible && receiveShadow ) ? shadowCascade( ${call.replace('getShadow', 'shadowNear')}, vDirectionalShadowCoord[ i ] ) : 1.0;
		#else
		directLight.color *= ( directLight.visible && receiveShadow ) ? ${call} : 1.0;
		#endif
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		#endif
	}
	` +
    C.lights_fragment_begin.slice(end);
  // A fragment whose filter footprint is wholly nearer or farther than every
  // depth under it is lit or shadowed without the 16 taps (shadowBounds()).
  const soft = C.shadowmap_pars_fragment.split('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )')[1]?.split('#elif')[0],
    taps = 'shadow = (',
    bounded =
      soft?.includes('uv -= f * texelSize;') && soft.split(taps).length === 2
        ? soft.replace(
            taps,
            `vec2 bound = SHADOW_BOUND( 0, ivec2( floor( uv * shadowMapSize ) ) + 1 );
			if ( shadowCoord.z <= bound.x ) shadow = 1.0;
			else if ( shadowCoord.z > bound.y ) shadow = 0.0;
			else ${taps}`,
          )
        : null;
  C.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
uniform sampler2D shadowBounds[ 2 ];
vec2 shadowBound( vec4 t ) {
	t = floor( t * 255. + .5 );
	return vec2( t.r * 256. + t.g, t.b * 256. + t.a ) / 65535.;
}
#define SHADOW_BOUND( k, n ) shadowBound( texelFetch( shadowBounds[ k ], clamp( ( n ) >> 1, ivec2( 0 ), textureSize( shadowBounds[ k ], 0 ) - 1 ), 0 ) )
float shadowNear( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
#if ${bounded ? 1 : 0} && defined( SHADOWMAP_TYPE_PCF_SOFT ) && !defined( USE_REVERSED_DEPTH_BUFFER )
	float shadow = 1.0;
	shadowCoord.xyz /= shadowCoord.w;
	shadowCoord.z += shadowBias;
	bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
	bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
	if ( frustumTest ) {
	${bounded}
	}
	return mix( 1.0, shadow, shadowIntensity );
#else
	return getShadow( shadowMap, shadowMapSize, shadowIntensity, shadowBias, shadowRadius, shadowCoord );
#endif
}
float shadowCascade( float near, vec4 nearCoord ) {
	vec2 edge = abs( nearCoord.xy / nearCoord.w - .5 ) * 2.;
	float blend = smoothstep( .8, .95, max( edge.x, edge.y ) );
	if ( blend <= 0. ) return near;
	vec4 c = vDirectionalShadowCoord[ 1 ];
	c.xyz /= c.w;
	c.z += directionalLightShadows[ 1 ].shadowBias;
	vec2 rim = abs( c.xy - .5 ) * 2.;
	if ( max( rim.x, rim.y ) >= 1. || c.z >= 1. ) return mix( near, 1., blend );
	vec2 size = directionalLightShadows[ 1 ].shadowMapSize, t = c.xy * size - .5, f = fract( t );
	vec2 uv = ( floor( t ) + .5 ) / size, dx = vec2( 1. / size.x, 0. ), dy = vec2( 0., 1. / size.y );
	float far;
	#ifndef USE_REVERSED_DEPTH_BUFFER
	vec2 bound = SHADOW_BOUND( 1, ivec2( floor( t ) ) );
	if ( c.z <= bound.x ) far = 1.;
	else if ( c.z > bound.y ) far = 0.;
	else
	#endif
	far = mix(
		mix( texture2DCompare( directionalShadowMap[ 1 ], uv, c.z ), texture2DCompare( directionalShadowMap[ 1 ], uv + dx, c.z ), f.x ),
		mix( texture2DCompare( directionalShadowMap[ 1 ], uv + dy, c.z ), texture2DCompare( directionalShadowMap[ 1 ], uv + dx + dy, c.z ), f.x ),
		f.y );
	far = mix( 1., far, directionalLightShadows[ 0 ].shadowIntensity * ( 1. - smoothstep( .85, 1., max( rim.x, rim.y ) ) ) );
	return mix( near, far, blend );
}
#endif
`;
  shadowBounds();
}
// After a shadow map is redrawn, each texel of a half-size map holds the
// nearest and farthest depth (16 bits each, rounded outwards) under the
// lookups that can land on it: the near map's 4 × 4 soft filter and the far
// cascade's 2 × 2. Until a map is first drawn its bounds hold 0 and 1 (one
// texel), which always runs the full filter, as without bounds.
function shadowBounds() {
  const lights = [sun, sunFar],
    targets = lights.map(() => {
      const t = new T.WebGLRenderTarget(1, 1, {
        depthBuffer: false,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
      });
      t.texture.name = 'shadowBounds';
      return t;
    }),
    passes = [-2, 0].map(
      (from, i) =>
        new T.ShaderMaterial({
          defines: { BOUND_FROM: from, BOUND_SPAN: 5 - 2 * i },
          uniforms: { depths: { value: null } },
          vertexShader: 'void main() { gl_Position = vec4( position.xy, 0., 1. ); }',
          fragmentShader: `uniform sampler2D depths;
#include <packing>
void main() {
	ivec2 size = textureSize( depths, 0 ), o = ivec2( gl_FragCoord.xy ) * 2 + BOUND_FROM;
	float lo = 1., hi = 0.;
	for ( int y = 0; y < BOUND_SPAN; y ++ )
		for ( int x = 0; x < BOUND_SPAN; x ++ ) {
			float d = unpackRGBAToDepth( texelFetch( depths, clamp( o + ivec2( x, y ), ivec2( 0 ), size - 1 ), 0 ) );
			lo = min( lo, d );
			hi = max( hi, d );
		}
	float l = clamp( floor( ( lo - 1e-6 ) * 65535. ), 0., 65535. ), h = clamp( ceil( ( hi + 1e-6 ) * 65535. ), 0., 65535. );
	gl_FragColor = vec4( floor( l / 256. ), mod( l, 256. ), floor( h / 256. ), mod( h, 256. ) ) / 255.;
}`,
          depthTest: false,
          depthWrite: false,
          blending: T.NoBlending,
        }),
    ),
    shape = new T.BufferGeometry(),
    quad = new T.Mesh(shape, passes[0]),
    view = new T.Scene(),
    eye = new T.OrthographicCamera(),
    map = renderer.shadowMap,
    draw = map.render.bind(map);
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  quad.frustumCulled = false;
  view.add(quad);
  for (const shader of Object.values(T.ShaderLib))
    if (shader.uniforms?.directionalShadowMap) shader.uniforms.shadowBounds = { value: targets.map((t) => t.texture) };
  const into = (target, fn) => {
    const prev = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      level = renderer.getActiveMipmapLevel(),
      clear = renderer.autoClear;
    renderer.setRenderTarget(target);
    renderer.autoClear = false;
    fn();
    renderer.autoClear = clear;
    renderer.setRenderTarget(prev, face, level);
  };
  const color = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha();
  renderer.setClearColor(0x0000ff, 1);
  for (const t of targets) into(t, () => renderer.clear(true, false, false));
  renderer.setClearColor(color, alpha);
  map.render = (shadows, ...rest) => {
    const due = map.enabled && (map.autoUpdate || map.needsUpdate) ? lights.filter((l) => shadows.includes(l) && (l.shadow.autoUpdate || l.shadow.needsUpdate)) : [];
    draw(shadows, ...rest);
    for (const light of due) {
      const i = lights.indexOf(light);
      const depths = light.shadow.map;
      if (!depths || light.shadow.needsUpdate) continue;
      targets[i].setSize(Math.ceil(depths.width / 2), Math.ceil(depths.height / 2));
      quad.material = passes[i];
      passes[i].uniforms.depths.value = depths.texture;
      into(targets[i], () => renderer.render(view, eye));
    }
  };
}

// The ground's finishes, flat on the ground or on one another: they cast no
// shadows and draw after the rest of what is opaque (setup()).
const groundKeys = ['worn_asphalt', 'paving', 'grass_ground', 'dirty_concrete', 'lane', 'cover', 'drain', 'tactile', 'lotGround'];
// Static geometry is combined by material inside each walkable sector.
// Plan coordinates are east and south in metres, with clockwise bearings from north.
let batch,
  frame = [0, 0, 1, 0],
  // True while box() adds its faces (closedFaces()).
  boxing = false;
function at(x, z, angle, fn) {
  const prev = frame,
    [u, v] = world(x, z),
    c = Math.cos(angle),
    s = Math.sin(angle);
  frame = [u, v, prev[2] * c - prev[3] * s, prev[3] * c + prev[2] * s];
  fn();
  frame = prev;
}
function world(x, z) {
  return [frame[0] + frame[2] * x - frame[3] * z, frame[1] + frame[3] * x + frame[2] * z];
}
// world() with the height between, in one array: every corner of the static
// geometry passes through here.
function pos(x, y, z) {
  const f = frame;
  return [f[0] + f[2] * x - f[3] * z, y, f[1] + f[3] * x + f[2] * z];
}
function combine(build) {
  const old = batch;
  batch = new Map();
  build();
  const made = batch;
  batch = old;
  let group;
  for (const steps = combineMeshes(made); ; ) {
    const r = steps.next();
    if (r.done) {
      group = r.value;
      break;
    }
  }
  scene.add(group);
  return group;
}
// combine() a piece at a time, for the city streaming in while you walk:
// steps is an iterator whose every step adds a piece to the batch (a house,
// a road), and the meshes are made one material at a time after them. The
// batch is current only while a step runs, so other work can go on between
// steps; the group joins the scene, the same as combine() makes it, once
// the last mesh is made.
function* combineSteps(steps) {
  const made = new Map();
  for (;;) {
    const old = batch;
    batch = made;
    let r;
    try {
      r = steps.next();
    } finally {
      batch = old;
    }
    if (r.done) break;
    yield;
  }
  const group = yield* combineMeshes(made);
  scene.add(group);
  return group;
}
// The meshes of a batch (made: key → buffers), one material at a time.
function* combineMeshes(made) {
  const old = batch;
  batch = made;
  let shared;
  try {
    shared = combineShared();
  } finally {
    batch = old;
  }
  const group = new T.Group();
  for (const [key, b] of shared) {
    let g = new T.BufferGeometry();
    if (b instanceof BatchBuffers && !b.a) {
      // Straight from the typed arrays, which then go back for reuse.
      const { f, v, x } = b;
      g.setAttribute('position', new T.BufferAttribute(f.p.slice(0, v * 3), 3));
      g.setAttribute('color', new T.BufferAttribute(f.c.slice(0, v * 3), 3));
      g.setAttribute('uv', new T.BufferAttribute(f.u.slice(0, v * 2), 2));
      g.setIndex(new T.BufferAttribute(v > 65535 ? f.i.slice(0, x) : new Uint16Array(f.i.subarray(0, x)), 1));
      if (b.layers) g.setAttribute('layer', new T.BufferAttribute(f.l.slice(0, v), 1));
      b.done();
    } else {
      for (let [name, a, n] of [
        ['position', b.p, 3],
        ['color', b.c, 3],
        ['uv', b.u, 2],
      ])
        g.setAttribute(name, new T.Float32BufferAttribute(a, n));
      g.setIndex(b.i);
      if (b.l) g.setAttribute('layer', new T.Float32BufferAttribute(b.l, 1));
    }
    // Foliage brings normals bent out of each crown.
    if (b.n) g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3));
    else g.computeVertexNormals();
    // Whatever sways in the wind brings how freely each vertex moves (wind.js).
    if (typeof windAttribute === 'function') windAttribute(g, b, key);
    if (b.k && !b.n) closedFaces(g, b.k);
    g.computeBoundingSphere();
    const m = new T.Mesh(g, materials[key]);
    m.castShadow = combineCasts(key);
    g.cityKey = key;
    if (b.parts) g.cityParts = b.parts;
    if (typeof impactStream === 'function') impactStream(m);
    if (m.castShadow && typeof reflectWard === 'function') m.layers.enable(1);
    m.receiveShadow = true;
    group.add(m);
    yield;
  }
  return group;
}
// Keys that name one opaque material (facade4 is facade0, for instance)
// draw as one mesh: the same picture in one draw call instead of two. Each
// key keeps its own vertices, so the normals come out the same.
// Pictures that differ only in their texture (layerKeys) draw as one batch
// too: each keeps its vertices, and its index goes with them as the
// attribute 'layer', which their material reads as the picture (layered()
// in a ward's materials).
function combineShared() {
  const first = new Map(),
    out = new Map();
  for (const [key, b] of batch) {
    const [into, index] = layerKeys.get(key) || [];
    if (into && materials[into] && !b.n && !b.w) {
      if (!out.has(into)) out.set(into, new BatchBuffers(into));
      out.get(into).add(b, index);
      continue;
    }
    const m = materials[key],
      same = m && !m.transparent && first.get(m);
    if (same && combineCasts(same) === combineCasts(key) && !batch.get(same).n === !b.n) {
      const into = out.get(same);
      if (!b.n) {
        into.add(b);
        continue;
      }
      transferParts(into, b);
      const n = into.p.length / 3;
      for (const k of ['p', 'u', 'c', 'n']) if (b[k]) for (const v of b[k]) into[k].push(v);
      for (const i of b.i) into.i.push(i + n);
      if (b.k) for (const v of b.k) (into.k ||= []).push(v + n);
      continue;
    }
    if (m && !first.has(m)) first.set(m, key);
    out.set(key, b);
  }
  return out;
}
// Whether meshes of this key cast shadows (and so show in reflections).
function combineCasts(key) {
  return !['water', ...groundKeys].includes(key) && !materials[key]?.userData.noShadow;
}
// The faces of a closed solid (box()) that face away from the camera are
// hidden behind its other faces, yet a double-sided material shades them
// wherever they are drawn first. Each such face carries its plane in its
// normal: one unit normal at all four corners, scaled to 8192 plus the
// plane's distance from the origin in metres. Every shader normalizes its
// normals, so the scale changes no shading; the lit materials of a ward drop
// a face whose plane the camera is behind (closedFaceCull in materials.js).
// All four corners read the same numbers, so a face is dropped or kept whole.
// Faces that sway in the wind (wind.js) keep plain normals. starts: the
// first vertex of each such face in the batch.
function closedFaces(g, starts) {
  const n = g.attributes.normal.array,
    p = g.attributes.position.array,
    uv = g.attributes.uv.array,
    wind = g.attributes.wind?.array;
  for (const v of starts) {
    if (uv[2 * v] < -9000 || uv[2 * v + 2] < -9000 || uv[2 * v + 4] < -9000 || uv[2 * v + 6] < -9000) continue;
    if (wind && wind.subarray(4 * v, 4 * v + 16).some((w) => w)) continue;
    const x = n[3 * v],
      y = n[3 * v + 1],
      z = n[3 * v + 2];
    if (Math.abs(x * x + y * y + z * z - 1) > 1e-3) continue;
    const l = 8192 + x * p[3 * v] + y * p[3 * v + 1] + z * p[3 * v + 2];
    if (l < 2048) continue;
    for (let i = 3 * v; i < 3 * v + 12; i += 3) {
      n[i] = x * l;
      n[i + 1] = y * l;
      n[i + 2] = z * l;
    }
  }
}
// A batch's vertices for one material key. quad() writes corners, colours,
// texture coordinates and indices into typed arrays that double as they fill
// and go back, once the mesh is made, to a spare list of that key for the
// next sector: a sector streaming in while you walk leaves no growing arrays
// behind for the garbage collector. Code that reaches into a batch itself
// (g.p.push, g.p.length) gets plain arrays: the first such access copies
// what quad() wrote into them, and that batch goes on in arrays.
const batchSpare = new Map();
// The spare arrays' bytes, kept under a budget (done()).
let batchSpareBytes = 0;
const batchBytes = (f) => f.p.byteLength + f.u.byteLength + f.c.byteLength + f.i.byteLength + (f.l ? f.l.byteLength : 0);
class BatchBuffers {
  constructor(key) {
    this.key = key;
    const spare = batchSpare.get(key)?.pop();
    if (spare) batchSpareBytes -= batchBytes(spare);
    this.f = spare || { p: new Float32Array(192), u: new Float32Array(128), c: new Float32Array(192), i: new Uint32Array(96), l: null };
    // Vertices and indices written, and the arrays once anything reads them.
    this.v = 0;
    this.x = 0;
    this.a = null;
  }
  get vertices() {
    return this.a ? this.a.p.length / 3 : this.v;
  }
  // Room for v more vertices and x more indices.
  room(v, x) {
    const f = this.f;
    if ((this.v + v) * 3 > f.p.length) {
      let n = f.p.length;
      while (n < (this.v + v) * 3) n *= 2;
      const grow = (a, size, used) => {
        const b = new Float32Array(size);
        b.set(a.subarray(0, used));
        return b;
      };
      f.p = grow(f.p, n, this.v * 3);
      f.c = grow(f.c, n, this.v * 3);
      f.u = grow(f.u, (n / 3) * 2, this.v * 2);
      if (f.l) f.l = grow(f.l, n / 3, this.v);
    }
    if (this.x + x > f.i.length) {
      let n = f.i.length;
      while (n < this.x + x) n *= 2;
      const b = new Uint32Array(n);
      b.set(f.i.subarray(0, this.x));
      f.i = b;
    }
  }
  arrays() {
    if (!this.a) {
      const { f, v, x } = this;
      this.a = { p: Array.from(f.p.subarray(0, v * 3)), u: Array.from(f.u.subarray(0, v * 2)), c: Array.from(f.c.subarray(0, v * 3)), i: Array.from(f.i.subarray(0, x)) };
      if (this.layers) this.l = Array.from(f.l.subarray(0, v));
      this.done();
    }
    return this.a;
  }
  get p() {
    return this.arrays().p;
  }
  set p(a) {
    this.arrays().p = a;
  }
  get u() {
    return this.arrays().u;
  }
  set u(a) {
    this.arrays().u = a;
  }
  get c() {
    return this.arrays().c;
  }
  set c(a) {
    this.arrays().c = a;
  }
  get i() {
    return this.arrays().i;
  }
  set i(a) {
    this.arrays().i = a;
  }
  // Adds another batch's vertices after these (combineShared()), with the
  // picture it reads (layer) for every vertex when given. b is spent.
  add(b, layer) {
    transferParts(this, b);
    const n = this.vertices,
      typed = b instanceof BatchBuffers && !b.a,
      count = typed ? b.v : b.p.length / 3;
    if (this.a) {
      const a = this.a;
      for (const k of ['p', 'u', 'c']) for (const v of b[k]) a[k].push(v);
      for (const i of b.i) a.i.push(i + n);
      if (layer !== undefined) for (let j = count; j > 0; j--) (this.l ||= []).push(layer);
    } else {
      const indices = typed ? b.x : b.i.length;
      this.room(count, indices);
      const f = this.f,
        src = typed ? b.f : b;
      f.p.set(typed ? src.p.subarray(0, count * 3) : src.p, n * 3);
      f.u.set(typed ? src.u.subarray(0, count * 2) : src.u, n * 2);
      f.c.set(typed ? src.c.subarray(0, count * 3) : src.c, n * 3);
      for (let j = 0, i = src.i; j < indices; j++) f.i[this.x + j] = i[j] + n;
      if (layer !== undefined) {
        if (!f.l || f.l.length < f.p.length / 3) {
          const l = new Float32Array(f.p.length / 3);
          if (f.l && this.layers) l.set(f.l.subarray(0, n));
          f.l = l;
        }
        f.l.fill(layer, n, n + count);
        this.layers = true;
      }
      this.v += count;
      this.x += indices;
    }
    if (b.k) for (const v of b.k) (this.k ||= []).push(v + n);
    if (typed) b.done();
  }
  // Gives the typed arrays back for the next batch of this key.
  // A batch of over a million floats of corners (a ward-wide one, built
  // once at load) is left to the collector, as are batches past 48 MB of
  // spares in all: a sector's batches are far smaller.
  done() {
    const f = this.f;
    if (!f) return;
    this.f = null;
    const bytes = batchBytes(f);
    if (f.p.length > 1 << 20 || batchSpareBytes + bytes > 48 << 20) return;
    let spare = batchSpare.get(this.key);
    if (!spare) batchSpare.set(this.key, (spare = []));
    spare.push(f);
    batchSpareBytes += bytes;
  }
}
// Keep the material batching intact. An object remembers its index ranges
// in each material, so grabbing one sign does not detach a whole city block.
// The innermost part is recorded first. A building also owns its contents.
let partScope = null;
const partIndexCount = b => b instanceof BatchBuffers && !b.a ? b.x : b.i.length;
function cityPart(name, draw, owner = null) {
  if (!batch) return draw();
  const parent = partScope, starts = new Map();
  const item = owner || { name, parent: parent?.item };
  const scope = partScope = { parent, starts, item };
  try {
    return draw();
  } finally {
    partScope = parent;
    for (const [b, start] of starts) {
      const end = partIndexCount(b);
      if (end <= start) continue;
      if (!item.id) {
        const f = b instanceof BatchBuffers && !b.a ? b.f : b, n = f.i[start] * 3;
        item.id = name + ':' + [f.p[n], f.p[n+1], f.p[n+2]].map(v => Math.round(v * 1000)).join(',');
      }
      (b.parts ||= []).push({ start, end, item });
    }
  }
}
function transferParts(dest, src) {
  if (!src.parts) return;
  const offset = partIndexCount(dest);
  for (const {start, end, item} of src.parts)
    (dest.parts ||= []).push({start: offset + start, end: offset + end, item});
}
function buf(key) {
  if (!batch.has(key)) batch.set(key, new BatchBuffers(key));
  const b = batch.get(key);
  if (partScope && partScope !== b.lastPart) {
    for (let scope = partScope; scope; scope = scope.parent)
      if (!scope.starts.has(b)) scope.starts.set(b, partIndexCount(b));
    b.lastPart = partScope;
  }
  return b;
}
function quad(a, b, c, d, tint, key = 'plain', u = 1, v = 1, ox = 0, oy = 0) {
  if (key === 'plain' && typeof finishSurface === 'function') {
    const finish = finishSurface(tint);
    if (finish) {
      key = finish[0];
      tint = finish[1];
      u = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / finish[2];
      v = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / finish[2];
      ox = (a[0] + a[2]) * 0.17;
      oy = a[1] * 0.35;
    }
  }
  const g = buf(key),
    col = color(tint),
    { r, g: G, b: B } = col;
  // Corners are [x, y, z] arrays, written one by one into the batch's typed
  // arrays (BatchBuffers) while nothing else has reached into it.
  if (!g.a && a.length === 3 && b.length === 3 && c.length === 3 && d.length === 3) {
    const n = g.v;
    if (boxing) (g.k ||= []).push(n);
    g.room(4, 6);
    const { p: P, c: C, u: U, i: I } = g.f,
      o = n * 3,
      t = n * 2,
      x = g.x;
    P[o] = a[0];
    P[o + 1] = a[1];
    P[o + 2] = a[2];
    P[o + 3] = b[0];
    P[o + 4] = b[1];
    P[o + 5] = b[2];
    P[o + 6] = c[0];
    P[o + 7] = c[1];
    P[o + 8] = c[2];
    P[o + 9] = d[0];
    P[o + 10] = d[1];
    P[o + 11] = d[2];
    for (let k = o; k < o + 12; k += 3) {
      C[k] = r;
      C[k + 1] = G;
      C[k + 2] = B;
    }
    U[t] = ox;
    U[t + 1] = oy;
    U[t + 2] = u + ox;
    U[t + 3] = oy;
    U[t + 4] = u + ox;
    U[t + 5] = v + oy;
    U[t + 6] = ox;
    U[t + 7] = v + oy;
    I[x] = n;
    I[x + 1] = n + 1;
    I[x + 2] = n + 2;
    I[x + 3] = n;
    I[x + 4] = n + 2;
    I[x + 5] = n + 3;
    g.v = n + 4;
    g.x = x + 6;
    return;
  }
  const n = g.p.length / 3;
  if (boxing) (g.k ||= []).push(n);
  g.p.push(...a, ...b, ...c, ...d);
  g.c.push(r, G, B, r, G, B, r, G, B, r, G, B);
  g.u.push(ox, oy, u + ox, oy, u + ox, v + oy, ox, v + oy);
  g.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
}
function wall(x, y, z, w, h, tint, key, u, v) {
  quad(
    pos(x - w / 2, y, z),
    pos(x + w / 2, y, z),
    pos(x + w / 2, y + h, z),
    pos(x - w / 2, y + h, z),
    tint,
    key,
    u,
    v,
  );
}
function floor(x, y, z, w, d, tint, key, repeat = 1) {
  quad(
    pos(x - w / 2, y, z + d / 2),
    pos(x + w / 2, y, z + d / 2),
    pos(x + w / 2, y, z - d / 2),
    pos(x - w / 2, y, z - d / 2),
    tint,
    key,
    w / repeat,
    d / repeat,
  );
}
function box(x, y, z, w, h, d, tint, key) {
  let a = x - w / 2,
    b = x + w / 2,
    l = z - d / 2,
    r = z + d / 2,
    t = y + h;
  const p = pos(a, y, r),
    q = pos(b, y, r),
    s = pos(b, y, l),
    u = pos(a, y, l),
    P = pos(a, t, r),
    Q = pos(b, t, r),
    S = pos(b, t, l),
    U = pos(a, t, l);
  // Six faces wound outwards close the box when it has a size along each axis.
  const was = boxing;
  boxing = w > 0 && h > 0 && d > 0;
  quad(p, q, Q, P, tint, key);
  quad(q, s, S, Q, tint, key);
  quad(s, u, U, S, tint, key);
  quad(u, p, P, U, tint, key);
  quad(P, Q, S, U, tint, key);
  quad(u, s, q, p, tint, key);
  boxing = was;
}
// The quads that fn builds close a solid with others, wound outwards: a
// building's walls, which its roof and the ground close from above and
// below. Like a box's faces they carry their plane (closedFaces()) and are
// dropped while the camera stands behind it, where they cannot show.
function closing(fn) {
  const was = boxing;
  boxing = true;
  fn();
  boxing = was;
}
function pole(x, y, z, r, h, tint, n = 10, top = r, key) {
  for (let j = 0; j < n; j++) {
    const ring = (i, R, H) =>
      pos(x + Math.sin((i * 2 * PI) / n) * R, H, z + Math.cos((i * 2 * PI) / n) * R);
    quad(ring(j, r, y), ring(j + 1, r, y), ring(j + 1, top, y + h), ring(j, top, y + h), tint, key);
    quad(ring(j, top, y + h), ring(j + 1, top, y + h), pos(x, y + h, z), pos(x, y + h, z), tint, key);
  }
}
function horizontal(rings, y, tint, key = 'plain', repeat = 4) {
  const paths = rings.map((r) => {
    const list = [];
    for (let i = 0; i < r.length; i += 2) list.push(new T.Vector2(r[i], r[i + 1]));
    return list;
  });
  const tris = T.ShapeUtils.triangulateShape(paths[0], paths.slice(1)),
    g = buf(key),
    col = color(tint);
  if (!g.a) {
    // Into the batch's typed arrays, as quad() writes.
    const points = paths.flat(),
      n = g.v;
    g.room(points.length, tris.length * 3);
    const { p: P, c: C, u: U, i: I } = g.f;
    for (let j = 0; j < points.length; j++) {
      const { x, y: z } = points[j],
        o = (n + j) * 3,
        t = (n + j) * 2;
      P[o] = x;
      P[o + 1] = y;
      P[o + 2] = z;
      C[o] = col.r;
      C[o + 1] = col.g;
      C[o + 2] = col.b;
      U[t] = x / repeat;
      U[t + 1] = -z / repeat;
    }
    let x = g.x;
    for (const [a, b, c] of tris) {
      I[x++] = n + c;
      I[x++] = n + b;
      I[x++] = n + a;
    }
    g.v = n + points.length;
    g.x = x;
    return;
  }
  const n = g.p.length / 3;
  for (const p of paths.flat()) {
    g.p.push(p.x, y, p.y);
    g.c.push(col.r, col.g, col.b);
    g.u.push(p.x / repeat, -p.y / repeat);
  }
  for (const [a, b, c] of tris) g.i.push(n + c, n + b, n + a);
}
function segment(x, z, X, Z, fn) {
  const len = Math.hypot(X - x, Z - z);
  if (len > 0.01) at((x + X) / 2, (z + Z) / 2, Math.atan2(Z - z, X - x), () => fn(len));
}
function edges(path, fn, closed = false) {
  for (let i = closed ? 0 : 2; i < path.length; i += 2) {
    const j = i ? i - 2 : path.length - 2;
    fn(path[j], path[j + 1], path[i], path[i + 1]);
  }
}
function inside(x, z, path) {
  let hit = false;
  for (let i = 0, j = path.length - 2; i < path.length; j = i, i += 2) {
    let a = path[i + 1],
      b = path[j + 1];
    if (a > z !== b > z && x < ((path[j] - path[i]) * (z - a)) / (b - a) + path[i]) hit = !hit;
  }
  return hit;
}
const solids = new Map(),
  // Outlines and landmarks, blocked before any sector is built. A plan that
  // must not depend on which sectors loaded first looks only at these.
  fixedSolids = new Set(),
  hash = (x, z, size = 16) => Math.floor(x / size) * 10000 + Math.floor(z / size);
function block(path) {
  if (partScope) path.part = partScope.item;
  if (!registering) fixedSolids.add(path);
  const xs = path.filter((_, i) => !(i % 2)),
    zs = path.filter((_, i) => i % 2);
  for (let x = Math.floor((Math.min(...xs) - 0.3) / 16); x <= Math.floor((Math.max(...xs) + 0.3) / 16); x++)
    for (
      let z = Math.floor((Math.min(...zs) - 0.3) / 16);
      z <= Math.floor((Math.max(...zs) + 0.3) / 16);
      z++
    ) {
      let id = x * 10000 + z;
      if (!solids.has(id)) solids.set(id, []);
      solids.get(id).push(path);
    }
}
function obstacle(x, z, w, d) {
  const path=[
    ...world(x - w / 2, z - d / 2),
    ...world(x + w / 2, z - d / 2),
    ...world(x + w / 2, z + d / 2),
    ...world(x - w / 2, z + d / 2),
  ];
  block(path);
  return path;
}
// Rooms cut into a solid outline, such as a shop you can walk into: a point
// inside one of the rooms of a path is not blocked by that path.
const openings = new Map();
function opening(path, room) {
  if (!openings.has(path)) openings.set(path, []);
  openings.get(path).push(room);
}
function solidAt(x, z, path) {
  if (!inside(x, z, path)) return false;
  const rooms = openings.get(path);
  return !rooms || !rooms.some((room) => inside(x, z, room));
}
function clear(x, z, r = 0.21, contact = null) {
  if (typeof freightBlocks==='function' && freightBlocks(x,z,r)) return false;
  if (typeof doorBlocks === 'function' && doorBlocks(x, z, r)) return false;
  if (!inside(x, z, data.border)) return false;
  for (const path of solids.get(hash(x, z)) || []) {
    if (typeof impactPass === 'function' && impactPass(path)) continue;
    if (
      solidAt(x, z, path) ||
      solidAt(x - r, z, path) ||
      solidAt(x + r, z, path) ||
      solidAt(x, z + r, path) ||
      solidAt(x, z - r, path)
    ) {
      if (contact) contact.path = path;
      return false;
    }
  }
  return !data.water.some(
    ([outer, ...holes]) => inside(x, z, outer) && !holes.some((h) => inside(x, z, h)),
  );
}
