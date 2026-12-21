// All texture sheets are packed locally. The gutter prevents bleeding at mip boundaries.
function sheet(name, cols, rows, i, gutter = 3) {
  const image = textures[name].image,
    w = image.width / cols,
    h = image.height / rows;
  return paint(Math.round(w), Math.round(h), (ctx, W, H) => {
    ctx.drawImage(
      image,
      (i % cols) * w + gutter,
      Math.floor(i / cols) * h + gutter,
      w - gutter * 2,
      h - gutter * 2,
      0,
      0,
      W,
      H,
    );
  });
}
const finishes = new Map([
  [red, ['lacquer', 0xffd2bb, 2.3]],
  [scarlet, ['lacquer', 0xfff9e4, 1.86]],
  [cream, ['plaster', 0xfff3da, 3.3]],
  [wood, ['joinery', 0xe5b8a0, 2.3]],
  [0x663321, ['joinery', 0xffd0a0, 2.7]],
  [0x8a4931, ['joinery', 0xffcdab, 2.4]],
  [gold, ['brass', 0xfaca70, 1.2]],
  [jade, ['oxide', 0x629175, 1.8]],
  [dark, ['iron', 0x343338, 1.6]],
  [ridge, ['iron', 0x777881, 1.1]],
  [tile, ['iron', 0x5b606c, 1.5]],
  [0xc9c1b4, ['stone', 0xc8c3bb, 3.5]],
  [0xbeb8ac, ['stone', 0xd9d3c9, 3.8]],
  [0x8a8881, ['stone', 0xbebcbb, 5]],
  [0x898782, ['stone', 0xb9b9b3, 3.6]],
  [0xbdb4a5, ['stone', 0xdad8cf, 2.3]],
  [0xc2bbb1, ['stone', 0xeae0cf, 2.4]],
  [0x777876, ['stone', 0x89878a, 1.6]],
  [0x505655, ['stone', 0x686c6c, 1.4]],
  [0x2b3b48, ['window', 0x6e8193, 1]],
]);
function finishSurface(tint) {
  return finishes.get(tint);
}
function surface(key, map, roughness = 0.7, params = {}) {
  if (map) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
  }
  materials[key] = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    map: map || null,
    roughness,
    ...params,
  });
}
const localLighting = {
  center: { value: new T.Vector2() },
  amount: { value: 0 },
  field: { value: null },
};
function lightShader(mat, key) {
  const facade = key.startsWith('facade');
  const asphalt = key === 'worn_asphalt' || key === 'paving' || key === 'water';
  const layers = layerMaps.get(key);
  mat.onBeforeCompile = (shader) => {
    if (layers) layeredShader(shader, layers);
    shader.uniforms.streetCenter = localLighting.center;
    shader.uniforms.lampPower = localLighting.amount;
    shader.uniforms.streetField = localLighting.field;
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n site = (modelMatrix*vec4(transformed,1.)).xyz;',
      );
    shader.fragmentShader =
      'varying vec3 site;uniform vec2 streetCenter;uniform float lampPower;uniform sampler2D streetField;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec2 fieldUV=(site.xz-streetCenter)/96.+.5;
    // Allow for 12 m of travel inside the 48 m half-field.
    float nearField=1.-smoothstep(24.,35.,distance(site.xz,cameraPosition.xz));
    // The field adds nothing beyond 35 m, nor above the foot of the walls
    // while the lamps are out: read only where it counts (the same picture,
    // a texture read less for most pixels by day). Level 0, as the field has
    // no mipmaps.
    vec3 field=vec3(0.);
    if(nearField>0.&&(lampPower>0.||site.y<1.15))field=textureLod(streetField,clamp(fieldUV,0.,1.),0.).rgb;
    float wallAO=1.-.33*exp(-max(site.y,0.)*2.25);
    float ao=mix(wallAO,field.r,(1.-smoothstep(.0,1.15,site.y))*nearField);
    float lamp=lampPower*.88*nearField*field.g*exp(-abs(site.y-2.5)*.38);
    vec3 bounce=vec3(1.,.49,.18)*lamp;
    // Warm bounce beneath the market eaves. Use the same rotated 5 m
    // bays as landmarks.js, skipping the cross streets and back alleys.
    if(nearField>0. && site.y<3.15 && site.z < -64. && site.z > -319.){
      vec2 m=site.xz-vec2(-24.3,-52.);
      float east=dot(m,vec2(.997113,.075927)), north=dot(m,vec2(.075927,-.997113));
      float bay=floor((north-13.5)/5.), d=abs(east)-3.86;
      bool shop=bay>=0. && bay<50. && bay!=12. && bay!=13. && bay!=25. && bay!=26.
             && bay!=34. && bay!=35. && bay!=39. && bay!=40.;
      if(shop && d>-.85 && d<3.95){
        float along=north-16.-bay*5.;
        float soffit=smoothstep(-.85,.62,d)*(1.-smoothstep(3.78,3.95,d))*nearField;
        #if defined(STANDARD) || defined(PHONG) || defined(LAMBERT)
        vec3 nw=inverseTransformDirection(normal,viewMatrix);
        #else
        vec3 nw=vec3(0.,1.,0.);
        #endif
        vec3 lightDir=vec3((1.48-d)*sign(east),2.95-site.y,along-clamp(along,-1.28,1.28));
        float incidence=.25+.75*max(dot(nw,lightDir*inversesqrt(max(.0001,dot(lightDir,lightDir)))),0.);
        float falloff=1./(1.+.17*dot(lightDir,lightDir));
        vec3 fill=vec3(.92,.695,.46)*incidence*falloff*(.61+.16*lampPower);
        // A strip of daylight entering the open side, strongest on
        // merchandise facing into the street. Keep dark contact at the skirting.
        fill+=vec3(.147,.16,.18)*(.55-.45*nw.x*sign(east))*(1.-.43*lampPower);
        float edge=1.-.36*smoothstep(2.21,2.45,abs(along));
        bounce+=fill*soffit*edge*(.48+.52*smoothstep(.02,.44,site.y));
      }
    }
    outgoingLight = outgoingLight * mix(.26,1.,ao) + diffuseColor.rgb*bounce;
    ${
      asphalt
        ? `float glint=pow(1.-max(dot(normalize(vViewPosition),normal),0.),3.);
    outgoingLight+=bounce*glint*.16;`
        : ''
    }
    ${facade ? windowLight(key) : ''}
    #include <opaque_fragment>`,
      );
    if (facade) facadeShader(shader, key);
    if (typeof surfaceShader === 'function') surfaceShader(shader, key);
    if (typeof roomShader === 'function') roomShader(shader, key);
    if (key === 'paving') pavingShader(shader);
    if (asphalt) reflectionShader(shader, key === 'water');
    if (typeof canyonShader === 'function') canyonShader(shader);
    closedFaceCull(shader);
    // The street's programs carry the paper lanterns' ribs, off (0 rings)
    // but on the lanterns (templeLanterns() in temple-finish.js), so a
    // lantern draws with the program of the street finishes like it.
    if (street && typeof templeRibsShader === 'function') templeRibsShader(shader, mat);
  };
  const own = asphalt || (typeof surfaceKey === 'function' && surfaceKey(key)),
    room = typeof roomKey === 'function' && roomKey(key),
    street = !layers && !room && !facade && !own;
  if (street) mat.userData.lit = 'street';
  mat.customProgramCacheKey = () => (layers ? key : room || (facade ? (key === 'facadeMix' ? key : 'apartment') : own ? key : 'street'));
}
// Pictures that differ only in their texture draw as one batch per sector:
// their material reads each picture from its layer of one texture array, the
// same pixels in one draw call instead of one per picture. The vertices of
// the picture keys[i] carry i as their attribute 'layer' (combineShared in
// src/engine.js), and layers[i] is its layer. The array material copies the
// first picture's and keeps its texture as map, so the shader has its uv.
const layerMaps = new Map();
function layered(into, keys, layers = keys.map((_, i) => i)) {
  const maps = [];
  keys.forEach((k, i) => (maps[layers[i]] ||= materials[k].map));
  const { width: w, height: h } = maps[0].image,
    data = new Uint8Array(w * h * 4 * maps.length);
  maps.forEach((map, l) => {
    const px = map.image.getContext('2d').getImageData(0, 0, w, h).data;
    // Rows from the bottom up, as three.js turns a canvas over to send it.
    for (let y = 0; y < h; y++) data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), (l * h + y) * w * 4);
  });
  const array = new T.DataArrayTexture(data, w, h, maps.length);
  Object.assign(array, {
    colorSpace: T.SRGBColorSpace,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    magFilter: T.LinearFilter,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    anisotropy: maps[0].anisotropy,
    needsUpdate: true,
  });
  // Once sent, the pixels live on the GPU, and the canvases keep the pictures.
  array.onUpdate = () => (array.image.data = null);
  const m = materials[keys[0]].clone();
  // Drawn where the first picture's material was (src/engine.js).
  m.userData = { drawOrder: materials[keys[0]].id + 0.5 };
  materials[into] = m;
  layerMaps.set(into, { array: { value: array }, layers: { value: layers.map(Number) }, count: keys.length });
  keys.forEach((k, i) => layerKeys.set(k, [into, i]));
}
// Reads map and emissiveMap from the layer of each vertex's picture: vLayer
// is the picture, vLayerMap its layer.
function layeredShader(shader, { array, layers, count }) {
  shader.uniforms.layerArray = array;
  shader.uniforms.layerOf = layers;
  shader.vertexShader =
    `attribute float layer;\nuniform float layerOf[${count}];\nflat varying float vLayer;\nflat varying float vLayerMap;\n` +
    shader.vertexShader.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\n  vLayer = layer;\n  vLayerMap = layerOf[int(layer + .5)];',
    );
  const read = (uv) => `texture(layerArray, vec3(${uv}, vLayerMap))`;
  shader.fragmentShader =
    'uniform highp sampler2DArray layerArray;\nflat varying float vLayer;\nflat varying float vLayerMap;\n' +
    shader.fragmentShader
      .replace('#include <map_fragment>', `diffuseColor *= ${read('vMapUv')};`)
      .replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP\n  totalEmissiveRadiance *= ${read('vEmissiveMapUv')}.rgb;\n#endif`);
}
// Drops the faces of closed solids that face away from the camera: each
// carries its plane in its normal (closedFaces() in src/engine.js). Only in
// lit materials that shade both sides of opaque faces and cut no holes, where
// such a face can never show; the shadow maps draw every face as before.
function closedFaceCull(shader) {
  if (!shader.doubleSided || !shader.opaque || shader.alphaTest || shader.alphaHash || shader.alphaToCoverage) return;
  if (!['lambert', 'phong', 'physical'].includes(shader.shaderID) || /\bdiscard\b/.test(shader.fragmentShader)) return;
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    `#include <project_vertex>
  if (dot(objectNormal, objectNormal) > 4e6) {
    float closedL = length(objectNormal);
    if (dot(objectNormal / closedL, cameraPosition) < closedL - 8192.) gl_Position = vec4(0., 0., 2., 1.);
  }`,
  );
}
const fixtures = new Map();
function luminaire(x, z, power = 1, height = 3.55) {
  const [u, v] = world(x, z);
  fixtures.set(Math.round(u * 5) + ',' + Math.round(v * 5), [u, v, power, height]);
}
const glows = [],
  nearLights = [];
let skies;
// Pauses between the larger pieces let the loading card repaint.
async function configureWard() {
  streetSurfaces();
  templeSurfaces();
  await loadPause();
  gardenMaterials();
  marketTextiles();
  surface('noren', norenSheet(), 0.92);
  skies = eveningSkies();
  material(
    'shrub',
    paint(512, 256, (c) =>
      c.drawImage(
        textures.zelkova.image,
        130,
        40,
        textures.zelkova.image.width - 260,
        textures.zelkova.image.height * 0.45,
        0,
        0,
        512,
        256,
      ),
    ),
    { alphaTest: 0.41 },
  );
  const env = paint(768, 384, (c, w, h) => c.drawImage(textures.sky.image, 0, 0, w, h));
  env.mapping = T.EquirectangularReflectionMapping;
  env.colorSpace = T.SRGBColorSpace;
  scene.environment = env;
  scene.environmentRotation.y = scene.backgroundRotation.y;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  sun.shadow.normalBias = 0.019;
  sun.shadow.bias = -0.000085;
  const rough = textures.concrete_floor_worn_02_nor_gl_1k,
    street = textures.worn_asphalt_nor_gl_1k;
  for (const normal of [rough, street]) normal.colorSpace = T.NoColorSpace;
  const grain = { normalMap: rough, normalScale: new T.Vector2(0.48, 0.48) };
  surface('paving', sheet('temple', 2, 2, 3, 1), 0.74, grain);
  // Road paint catches lamplight and the wet at night (surfaces-ground.js).
  surface('lane', null, 0.58);
  surface('worn_asphalt', textures.worn_asphalt, 0.73, {
    normalMap: street,
    normalScale: new T.Vector2(0.8, 0.8),
  });
  surface('dirty_concrete', textures.dirty_concrete, 0.87, grain);
  surface('joinery', textures.weathered_brown_planks, 0.56, grain);
  surface('stone', textures.dirty_concrete, 0.88, grain);
  surface('brass', null, 0.35, { metalness: 0.78 });
  surface('window', null, 0.105, { metalness: 0.54 });
  surface('iron', null, 0.51, { metalness: 0.52, ...grain });
  surface('oxide', null, 0.72, grain);
  surface('lacquer', sheet('temple', 2, 2, 2), 0.47, {
    normalMap: rough,
    normalScale: new T.Vector2(0.13, 0.13),
  });
  surface('plaster', null, 0.84, grain);
  surface('door', sheet('temple', 2, 2, 1), 0.46);
  surface('kawara', sheet('temple', 2, 2, 0), 0.48);
  surface('water', materials.water.map, 0.19, {
    metalness: 0.28,
    normalMap: rough,
    normalScale: new T.Vector2(0.26, 0.67),
  });
  gateWire();
  for (let i = 0; i < 2; i++) material('guardian' + i, sheet('guardians', 2, 1, i));
  for (let i = 0; i < 6; i++) material('wares' + i, sheet('stalls', 3, 2, i));
  surface('teaTin', teaSheet(), 0.38, { metalness: 0.16 });
  surface('teaStock', materials.wares5.map, 0.73, {
    emissiveMap: materials.wares5.map, emissive: 0xffdeb6, emissiveIntensity: 0.09,
  });
  surface('bakery', bakerySheet(), 0.68);
  surface('bakeryShelf', materials.wares3.map, 0.78, {
    emissiveMap: materials.wares3.map, emissive: 0xffdeb6, emissiveIntensity: 0.12,
  });
  surface('packet', senbeiSheet(), 0.37);
  surface('urushi', bowlFinish(), 0.24);
  // Share the print sheet, but let folds and rolls respond to the shop lights.
  surface('cloth', materials.wares4.map, 0.89, {
    emissiveMap: materials.wares4.map, emissive: 0xffdeb6, emissiveIntensity: 0.16,
  });
  await loadPause();
  for (let i = 0; i < 9; i++) material('shop' + i, sheet('storefronts', 3, 3, i, 6));
  for (let i = 9; i < 16; i++) materials['shop' + i] = materials['shop' + (i - 9)];
  for (let i = 0; i < 4; i++)
    surface('facade' + i, sheet('facades', 2, 2, i), i === 2 ? 0.32 : 0.78, {
      metalness: i === 2 ? 0.17 : 0.01,
    });
  materials.facade4 = materials.facade0;
  materials.facade5 = materials.facade3;
  buildingSurfaces();
  await loadPause();
  material('leaves', textures.zelkova, { alphaTest: 0.52 });
  materials.leaves.shadowSide = T.DoubleSide;
  if (typeof prepareSurfaces === 'function') prepareSurfaces();
  await loadPause();
  if (typeof detailMaterials === 'function') detailMaterials();
  // Shop pictures 9 to 15 show the storefronts of 0 to 6 with their own room
  // lighting (rooms-interiors.js); the vertical signs are 16 pictures.
  layered('shopLayers', Array.from({ length: 16 }, (_, i) => 'shop' + i), Array.from({ length: 16 }, (_, i) => (i < 9 ? i : i - 9)));
  layered('signvLayers', Array.from({ length: 16 }, (_, i) => 'signv' + i));
  if (typeof signLayers === 'function') signLayers();
  await loadPause();
  const field = paint(1024, 1024, () => {});
  field.generateMipmaps = false;
  field.minFilter = T.LinearFilter;
  field.flipY = false;
  localLighting.field.value = field;
  for (let [k, m] of Object.entries(materials)) lightShader(m, k);
  const glow = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [p, a] of [
      [0, 1],
      [0.1, 0.53],
      [0.32, 0.17],
      [0.62, 0.042],
      [1, 0],
    ])
      g.addColorStop(p, 'rgba(255,218,155,' + a + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  for (let i = 0; i < 36; i++) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    sprite.material.opacity = 0;
    sprite.visible = false;
    glows.push(sprite);
    glowSlots.push({ object: sprite, key: null, target: 0 });
    scene.add(sprite);
  }
  for (let i = 0; i < 4; i++) {
    const bulb = new T.PointLight(0xffb664, 0, 10, 2);
    nearLights.push(bulb);
    lightSlots.push({ object: bulb, key: null, target: 0 });
    scene.add(bulb);
  }
  vendingMaterials();
  materials.clearPane = materials.storeGlass = clearGlass();
  prepareReflection();
}
function illuminateWard(n) {
  // The sun against the sky's fill as on a clear day (see setLight()), the
  // exposure set so sunlit walls sit just below white and shade reads.
  const [sky, intensity, ambientFill, sunPower, local, exposure] = [
    [1.16, 0.4, 0.92, 4.6, 0, 1.15],
    [0.72, 0.27, 0.7, 4.6, 0.54, 1.22],
    [0.098, 0.055, 0.32, 0.22, 1.55, 1.3],
  ][n];
  scene.background = skies[n];
  renderer.toneMappingExposure = exposure;
  scene.backgroundIntensity = sky;
  scene.environmentIntensity = intensity;
  ambient.intensity = ambientFill;
  sun.intensity = sunPower;
  localLighting.amount.value = local;
  materials.drinks.emissiveIntensity = [.35, .63, 1.24][n];
  materials.courtPaper.emissiveIntensity = [0.03, 0.85, 2.65][n];
  materials.giltPanel.emissiveIntensity = [0.08, 0.24, 0.82][n];
  materials.glow.emissiveIntensity = [0.66, 1.55, 3.7][n];
  scene.fog.density = [0.00595, 0.0064, 0.0081][n];
  for (const [k, m] of Object.entries(materials)) {
    if (!/^(facade|lantern|sign|wares|shop|guardian)/.test(k)) continue;
    m.emissiveMap = m.map;
    m.emissive.setHex(
      k === 'lanternCrimson'
        ? 0xff2f0c
        : k === 'lanternPaper'
          ? 0xffa357
          : k.startsWith('sign')
            ? 0xffdeb0
            : 0xffd6a3,
    );
    m.emissiveIntensity = k.startsWith('facade')
      ? 0
      : k === 'lanternCrimson'
        ? [0.43, 0.91, 2.19][n]
        : k === 'lanternPaper'
          ? [0.59, 1.14, 2.8][n]
          : k.startsWith('lantern')
            ? [0.34, 0.64, 1.56][n]
            : k.startsWith('guardian')
              ? [0.19, 0.30, 0.63][n]
              : k.startsWith('wares')
                ? [0.45, 0.53, 0.76][n]
                : k.startsWith('shop')
                  ? [0.19, 0.31, 0.7][n]
                  : [0.1, 0.31, 0.74][n];
  }
  if (typeof detailLights === 'function') detailLights(n);
}
// A player-centered light field adds soft contact and shop spill without a light per shop.
// Red stores ambient visibility. Green stores irradiance for the evening pass.
// A slot binds one glow sprite or point light to one fixture. Slots whose
// fixture is no longer among the nearest fade out before taking a new one.
const glowSlots = [],
  lightSlots = [];
const level = (o, v) => (o.isLight ? (v === undefined ? o.intensity : (o.intensity = v)) : v === undefined ? o.material.opacity : (o.material.opacity = v));
function assignSlots(slots, wanted, place, strength, immediate) {
  const keys = new Set(wanted.map((w) => w[5]));
  const held = new Map();
  const free = [];
  for (const slot of slots) {
    // A second turn or a teleport supersedes any unfinished handoff.
    slot.pending = null;
    if (keys.has(slot.key)) held.set(slot.key, slot);
    else {
      slot.target = 0;
      free.push(slot);
    }
  }
  free.sort((a, b) => level(a.object) - level(b.object));
  for (const w of wanted) {
    const slot = held.get(w[5]) || free.shift();
    const bind = () => {
      slot.key = w[5];
      place(slot.object, w);
      slot.target = strength(w);
      slot.pending = null;
    };
    // Reserve a replacement even when every slot is lit. Otherwise a whole
    // row can go dark until the next 12 m refresh.
    if (immediate || slot.key === w[5] || level(slot.object) === 0) bind();
    else slot.pending = bind;
  }
}
let fading = false,
  fadeMode = null,
  fadeFrom = null;
function fadeSlots() {
  if (fading) return;
  fading = true;
  let last = performance.now();
  const step = (now) => {
    const k = 1 - Math.exp(-clamp((now - last) / 1000, 0, 0.1) * 15);
    last = now;
    let busy = false;
    for (const slot of [...glowSlots, ...lightSlots]) {
      const value = level(slot.object),
        gap = slot.target - value;
      if (Math.abs(gap) < 0.02 * Math.max(0.1, slot.target, value)) {
        level(slot.object, slot.target);
        if (slot.pending) {
          slot.pending();
          busy = true;
        }
        continue;
      }
      level(slot.object, value + gap * k);
      busy = true;
    }
    showLitGlows();
    dirty = true;
    if (busy) requestAnimationFrame(step);
    else fading = false;
  };
  requestAnimationFrame(step);
}
function showLitGlows() {
  for (const slot of glowSlots) slot.object.visible = slot.object.material.opacity > 0.001;
}
// The field is FIELD_RES texels over 96 m, anchored to world texels. When it
// recentres after a walk, the part that both fields cover moves across on the
// GPU and only the strips that come into the field are painted and sent, so a
// recentre costs an eighth of a full one: the same pixels, as every stroke,
// fill and glow is drawn in the same world texels whichever way it is made.
// A travel, a change of light and the first field are painted whole.
// A walk's recentre runs a piece a frame over the next few frames (at most
// FIELD_PIECE texels painted and sent in one), while the field drawn with
// until it is done still reaches 36 m past the walker: then the new field,
// its centre and its lights take over together, and the canyon map follows
// in the next frame.
const FIELD_RES = 1024,
  FIELD_PIECE = 32768,
  fieldState = { canvas: null, source: null, targets: null, current: 0, at: null, job: null };
function lightNeighborhood(x, z, now = false) {
  const px = FIELD_RES / 96;
  // Anchor the samples to world texels so the paving keeps its light and AO.
  const walked = fadeFrom && Math.hypot(x - fadeFrom[0], z - fadeFrom[1]) < 30;
  const immediate = fadeMode !== mode || !walked;
  fadeFrom = [x, z];
  fadeMode = mode;
  x = Math.round(x * px) / px;
  z = Math.round(z * px) / px;
  // A travel or a change of light does all of it at once and drops a walk's
  // recentre in hand; a walk finishes one in hand first. now: all at once
  // (after the city is rebuilt, as on a short travel).
  const f = fieldState;
  if (f.job && !immediate) while (!f.job.next().done);
  f.job = lightRecentre(x, z, immediate);
  if (immediate || now) {
    while (!f.job.next().done);
    f.job = null;
  }
}
// The next piece of a walk's recentre, once a frame (shadow() in
// src/engine.js); frames keep coming until it is done.
function lightNeighborhoodStep() {
  const f = fieldState;
  if (!f.job) return;
  if (f.job.next().done) f.job = null;
  else requestAnimationFrame(() => (dirty = true));
}
function* lightRecentre(x, z, immediate) {
  yield* fieldUpdate(x, z, immediate);
  localLighting.center.value.set(x, z);
  const close = [];
  for (const entry of fixtures.values()) {
    if (entry[4]) continue; // lights the field only (lifeFixture, streets-life.js)
    const [u, v, p, h] = entry;
    const distance = Math.hypot(u - x, v - z);
    if (distance > 72) continue;
    close.push([distance, u, v, p, h, u + ',' + v]);
  }
  close.sort((a, b) => a[0] - b[0]);
  // Keep each light and glow on the same fixture across refreshes and fade
  // between targets, so nearby patches do not jump when the field recenters.
  assignSlots(glowSlots, close.slice(0, glows.length), (g, [, u, v, p, h]) => {
    g.position.set(u, h, v);
    g.scale.setScalar(1.78 * p);
  }, ([dist, , , p]) => (mode === 0 ? 0 : (mode === 2 ? 0.72 : 0.25) * Math.min(1, 15 / (1 + dist))), immediate);
  assignSlots(lightSlots, close.slice(0, nearLights.length), (l, [, u, v, , h]) => {
    l.position.set(u, h - 0.25, v);
  }, ([, , , p]) => p * [0, 1.2, 4.5][mode], immediate);
  if (!immediate) fadeSlots();
  else {
    for (const slot of [...glowSlots, ...lightSlots]) level(slot.object, slot.target);
    showLitGlows();
  }
  fadeMode = mode;
  if (typeof canyonField === 'function') {
    if (!immediate) yield;
    canyonField(x, z, immediate);
  }
}
// Paints the field around (x, z), texel-aligned, into the canvas, or only
// its texels [x0, x1) × [y0, y1), from what reaches into them.
function fieldPaint(c, x, z, x0 = 0, y0 = 0, x1 = FIELD_RES, y1 = FIELD_RES) {
  const px = FIELD_RES / 96;
  c.save();
  c.resetTransform();
  c.beginPath();
  c.rect(x0, y0, x1 - x0, y1 - y0);
  c.clip();
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#ff0000';
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.scale(px, px);
  c.translate(48 - x, 48 - z);
  // The texels in metres, widened by the reach of the widest stroke.
  const u0 = x - 48 + x0 / px - 1.5,
    u1 = x - 48 + x1 / px + 1.5,
    v0 = z - 48 + y0 / px - 1.5,
    v1 = z - 48 + y1 / px + 1.5,
    shapes = new Set();
  for (let i = Math.floor(u0 / 16); i <= Math.floor(u1 / 16); i++)
    for (let j = Math.floor(v0 / 16); j <= Math.floor(v1 / 16); j++)
      for (const ring of solids.get(i * 10000 + j) || []) shapes.add(ring);
  c.lineJoin = 'round';
  c.beginPath();
  for (const r of shapes) {
    c.moveTo(r[0], r[1]);
    for (let i = 2; i < r.length; i += 2) c.lineTo(r[i], r[i + 1]);
    c.closePath();
  }
  for (const [width, strength] of [
    [2.6, 0.1],
    [1.6, 0.14],
    [0.82, 0.19],
    [0.4, 0.29],
    [0.2, 0.42],
  ]) {
    c.strokeStyle = 'rgba(0,0,0,' + strength + ')';
    c.lineWidth = width;
    c.stroke();
  }
  c.fillStyle = '#4a0000';
  c.fill();
  // Rooms cut into an outline (walk-in shops) are open floor again, a little
  // darker along their walls.
  c.beginPath();
  for (const r of shapes)
    for (const room of openings.get(r) || []) {
      c.moveTo(room[0], room[1]);
      for (let i = 2; i < room.length; i += 2) c.lineTo(room[i], room[i + 1]);
      c.closePath();
    }
  c.fillStyle = '#e80000';
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.22)';
  c.lineWidth = 0.5;
  c.stroke();
  c.globalCompositeOperation = 'lighter';
  for (const [u, v, p, h] of fixtures.values()) {
    const r = h + p * 3;
    if (u + r < u0 || u - r > u1 || v + r < v0 || v - r > v1 || Math.hypot(u - x, v - z) > 72) continue;
    const gradient = c.createRadialGradient(u, v, 0, u, v, r);
    for (const [frac, a] of [
      [0, 0.94],
      [0.2, 0.68],
      [0.5, 0.24],
      [0.8, 0.035],
      [1, 0],
    ])
      gradient.addColorStop(frac, 'rgba(0,255,0,' + Math.min(1, p * a) + ')');
    c.fillStyle = gradient;
    c.fillRect(u - r, v - r, r * 2, r * 2);
  }
  c.restore();
}
// Sends texels [x0, x1) × [y0, y1) of a painted canvas (source, a canvas
// texture that is never drawn with) into the same texels of a target.
const tileBox = new T.Box2(),
  tileAt = new T.Vector2();
function tileUpload(source, target, x0, y0, x1, y1) {
  if (x1 <= x0 || y1 <= y0) return;
  tileBox.min.set(x0, y0);
  tileBox.max.set(x1, y1);
  renderer.getContext().pixelStorei(renderer.getContext().UNPACK_COLORSPACE_CONVERSION_WEBGL, renderer.getContext().NONE);
  renderer.copyTextureToTexture(source, target.texture, tileBox, tileAt.set(x0, y0));
}
// Moves what two fields of res texels share from one target into the other,
// for a field whose centre moved by (di, dj) texels.
function tileShift(from, into, di, dj, res) {
  const w = res - Math.abs(di),
    h = res - Math.abs(dj);
  if (w <= 0 || h <= 0) return;
  tileBox.min.set(Math.max(0, di), Math.max(0, dj));
  tileBox.max.set(Math.max(0, di) + w, Math.max(0, dj) + h);
  renderer.copyTextureToTexture(from.texture, into.texture, tileBox, tileAt.set(Math.max(0, -di), Math.max(0, -dj)));
}
// Two targets in turn: the one drawn with and the next.
function tileTargets(res) {
  return [0, 1].map(() => {
    const t = new T.WebGLRenderTarget(res, res, {
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    });
    t.texture.flipY = false;
    renderer.initRenderTarget(t);
    return t;
  });
}
// The strips [x0, y0, x1, y1] of a res-texel field that come into it when
// its centre moves by (di, dj) texels.
function tileStrips(di, dj, res) {
  const strips = [];
  const c0 = di > 0 ? res - di : 0,
    c1 = di > 0 ? res : -di;
  if (di) strips.push([c0, 0, c1, res]);
  const r0 = dj > 0 ? res - dj : 0,
    r1 = dj > 0 ? res : -dj;
  if (dj) strips.push([di > 0 ? 0 : c1, r0, di > 0 ? c0 : res, r1]);
  return strips;
}
// The strips cut into pieces of at most most texels, across their length.
function tilePieces(strips, most) {
  const pieces = [];
  for (const [x0, y0, x1, y1] of strips) {
    const w = x1 - x0,
      h = y1 - y0,
      k = Math.ceil((w * h) / most);
    for (let p = 0; p < k; p++)
      if (h >= w) pieces.push([x0, y0 + Math.round((h * p) / k), x1, y0 + Math.round((h * (p + 1)) / k)]);
      else pieces.push([x0 + Math.round((w * p) / k), y0, x0 + Math.round((w * (p + 1)) / k), y1]);
  }
  return pieces;
}
// A generator: a walk's recentre yields between its pieces.
function* fieldUpdate(x, z, whole) {
  const f = fieldState,
    px = FIELD_RES / 96,
    i = Math.round(x * px),
    j = Math.round(z * px);
  if (!f.canvas) {
    const first = localLighting.field.value;
    f.canvas = first.image;
    f.source = new T.CanvasTexture(f.canvas);
    f.source.flipY = false;
    f.targets = tileTargets(FIELD_RES);
    first.dispose();
  }
  const c = f.canvas.getContext('2d'),
    di = f.at ? i - f.at[0] : Infinity,
    dj = f.at ? j - f.at[1] : Infinity,
    into = f.targets[1 - f.current];
  if (!whole && !di && !dj) return;
  if (whole || Math.abs(di) >= FIELD_RES || Math.abs(dj) >= FIELD_RES) {
    fieldPaint(c, x, z);
    tileUpload(f.source, into, 0, 0, FIELD_RES, FIELD_RES);
  } else {
    tileShift(f.targets[f.current], into, di, dj, FIELD_RES);
    let first = true;
    for (const [x0, y0, x1, y1] of tilePieces(tileStrips(di, dj, FIELD_RES), FIELD_PIECE)) {
      if (!first) yield;
      first = false;
      fieldPaint(c, x, z, x0, y0, x1, y1);
      tileUpload(f.source, into, x0, y0, x1, y1);
    }
  }
  f.at = [i, j];
  f.current = 1 - f.current;
  localLighting.field.value = into.texture;
}

function templeSurfaces() {
  // Four panels repeat around the metal lantern. Only the front and rear
  // carry the gold flower inlay. Keep the fine perforations in the mipmaps.
  const panels = paint(768, 512, (c) => {
    c.fillStyle = '#241d19';
    c.fillRect(0, 0, 768, 512);
    for (let y = 6; y < 512; y += 10)
      for (let x = 6; x < 768; x += 12) {
        c.fillStyle = y % 80 === 6 ? '#cc9344' : '#604429';
        c.fillRect(x, y, 3, 3);
      }
    c.translate(96, 256);
    c.fillStyle = '#ffcc65';
    c.strokeStyle = '#be8338';
    c.lineWidth = 4;
    for (const y of [-151, 0, 151]) {
      c.save();
      c.translate(0, y);
      c.beginPath();
      c.arc(0, 0, 73, 0, PI * 2);
      c.stroke();
      for (let i = 0; i < 12; i++) {
        c.rotate(PI / 6);
        c.beginPath();
        c.ellipse(0, 41, 9, 25, 0, 0, PI * 2);
        c.fill();
      }
      c.beginPath();
      c.arc(0, 0, 12, 0, PI * 2);
      c.fill();
      c.restore();
    }
  });
  surface('giltPanel', panels, 0.4, { metalness: 0.58, emissiveMap: panels, emissive: 0xffc579 });
  const script = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';
  const rnd = random(25211);
  for (const label of ['雷門', '小舟町', 'Paper']) {
    const plain = label === 'Paper';
    const paper = paint(plain ? 256 : 2048, plain ? 256 : 1024, (c, w, h) => {
      const grad = c.createLinearGradient(0, 0, 0, h);
      for (const [p, color] of [
        [0, '#631914'],
        [0.21, '#d42312'],
        [0.52, '#f8381a'],
        [0.82, '#dd2614'],
        [1, '#711911'],
      ])
        grad.addColorStop(p, plain ? (p === 0 || p === 1 ? '#b89978' : '#ffecbf') : color);
      c.fillStyle = grad;
      c.fillRect(0, 0, w, h);
      if (!plain) {
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        const step = (h * 0.81) / label.length;
        c.font = '900 ' + step * 0.944 + 'px ' + script;
        for (const x of [w * 0.25, w * 0.75]) {
          c.save();
          c.translate(x, 0);
          c.scale(1.14, 1);
          for (const [i, ch] of [...label].entries()) {
            const y = h * 0.115 + step * (i + 0.5);
            c.lineWidth = 39;
            c.strokeStyle = '#ffedc9';
            c.strokeText(ch, 0, y);
            c.lineWidth = 16;
            c.fillStyle = c.strokeStyle = '#130d0c';
            c.strokeText(ch, 0, y);
            c.fillText(ch, 0, y);
          }
          c.restore();
        }
      }
      for (let i = 0; i < h; i += plain ? 11 : 15) {
        c.fillStyle = '#190b0a55';
        c.fillRect(0, i, w, plain ? 2 : 3);
        c.fillStyle = '#fff6d540';
        c.fillRect(0, i + (plain ? 2 : 3), w, 2);
      }
      for (let i = 0; i < w; i += w / 24) {
        c.fillStyle = '#58170730';
        c.fillRect(i, 0, 2, h);
      }
      for (let n = 0; n < w * h * 0.09; n++) {
        c.fillStyle = rnd() < 0.5 ? '#0000001c' : '#ffffff1c';
        c.fillRect(rnd() * w, rnd() * h, 2, 1);
      }
    });
    material('lantern' + label, paper);
  }
  for (const [i, name] of stallCategories.entries()) {
    sign(
      name,
      name,
      ['#54211e', '#e3ceb2', '#373128', '#a33e30', '#1c3345', '#2c3f35'][i],
      i === 1 ? '#31251d' : '#ffefcd',
    );
    sign('v' + name, name, i % 2 ? '#391c16' : '#f4ddb4', i % 2 ? '#fff4dd' : '#2f2220', true);
  }
  material(
    'medallion',
    paint(128, 128, (c) => {
      c.translate(64, 64);
      for (const [r, col] of [
        [63, '#2d2d33'],
        [60, '#7c8083'],
        [54, '#424346'],
        [44, '#525457'],
        [39, '#27282c'],
      ]) {
        c.beginPath();
        c.arc(0, 0, r, 0, PI * 2);
        c.fillStyle = col;
        c.fill();
      }
      for (let n = 0; n < 12; n++) {
        c.rotate(PI / 6);
        c.fillStyle = '#a9aaa9';
        c.beginPath();
        c.arc(0, 47, 3, 0, PI * 2);
        c.fill();
        if (n % 4 === 0) {
          c.beginPath();
          c.arc(0, 20, 13, 0, PI * 2);
          c.fill();
          c.beginPath();
          c.arc(0, 0, 29, -PI * 0.33, PI * 0.5);
          c.strokeStyle = '#a9aaa9';
          c.lineWidth = 5;
          c.stroke();
        }
      }
    }),
    { alphaTest: 0.43 },
  );
}

function marketTextiles() {
  // Resist-dyed wave pattern across the seven split panels of each shop curtain.
  for (const [i, ink] of ['#843028', '#202b42', '#204137', '#74523a'].entries()) {
    const cloth = paint(384, 384, (c) => {
      c.fillStyle = ink;
      c.fillRect(0, 0, 384, 384);
      c.strokeStyle = '#ffedc942';
      c.lineWidth = 2;
      for (let y = 0; y < 9; y++)
        for (let x = -1; x < 5; x++) {
          const u = 96 * x + (y % 2) * 48;
          c.fillStyle = ink;
          c.beginPath();
          c.arc(u, y * 48, 67, PI, 2 * PI);
          c.fill();
          for (let r = 9; r <= 67; r += 10) {
            c.beginPath();
            c.arc(u, y * 48, r, PI, 2 * PI);
            c.stroke();
          }
        }
      c.fillStyle = '#fff0cf';
      c.fillRect(0, 343, 384, 6);
      c.fillRect(0, 354, 384, 2);
      for (let j = 0; j < 384; j++) {
        c.fillStyle =
          'rgba(0,0,0,' + (0.17 + 0.15 * Math.sin(j * 0.096) + 0.06 * Math.cos(j * 0.032)) + ')';
        c.fillRect(j, 0, 1, 384);
      }
    });
    material('noren' + i, cloth);
  }
  const paper = materials.lanternPaper.map;
  material('lanternCrimson', paper);
  material('courtPaper', paper, { emissiveMap: paper, emissive: 0xffb75b });
}
function eveningSkies() {
  return [
    textures.sky,
    ...[false, true].map((night) => {
      const sky = paint(2048, 1024, (c, w, h) => {
        c.drawImage(textures.sky.image, 0, 0, w, h);
        const grad = c.createLinearGradient(0, 86, 0, 540);
        for (const [p, day, dark] of [
          [0, '#243657', '#07152d'],
          [0.58, '#ad8797', '#344564'],
          [0.87, '#ffaf76', '#5479a7'],
          [1, '#ffd8a5', '#8396b1'],
        ])
          grad.addColorStop(p, night ? dark : day);
        c.globalCompositeOperation = night ? 'multiply' : 'soft-light';
        c.fillStyle = grad;
        c.fillRect(0, 0, w, h);
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = night ? 0.46 : 0.48;
        c.fillRect(0, 0, w, h);
      });
      sky.mapping = T.EquirectangularReflectionMapping;
      sky.colorSpace = T.SRGBColorSpace;
      return sky;
    }),
  ];
}
