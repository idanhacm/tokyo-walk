// Rooms behind the glass. Each shop bay and each bare window pane is drawn as
// glass over a room found by one ray–box intersection in the fragment shader
// ("interior mapping"), so the floor, walls, ceiling and a counter keep their
// depth as you walk past, with no extra geometry. The room is measured in
// metres in the wall's own frame: up is world up, the normal comes from the
// wall and the bay width from the screen derivatives of its uv.
//
// Shop bays: the back wall is the inside of the bay's storefront picture, the
// side walls hold shelves stocked with colours picked from that picture, and
// the floor, ceiling lights and counter are painted per shop kind. The top
// fifth of the bay keeps the picture as a fascia, and the bottom its sill, for
// the storefront frames to sit on.

// Per shop kind (shopKindNames): the inside of the picture used as the back
// wall (x0, y0, x1, y1 in the cell, y up), the part of the picture whose
// colours stock the side shelves, the part shown on the face of a display
// unit, the floor colour, the width of one item on the shelves (m), which
// shelf rows are stocked, the counter or display unit (depth m, height m,
// from, to as fractions of the bay) and its colour, ceiling fixtures
// (0 downlights, 1 tubes) and the colour of the lights.
const roomKinds = [
  { rect: [0.05, 0.12, 0.95, 0.69], goods: [0.08, 0.25, 0.45, 0.6], show: [0.6, 0.12, 0.95, 0.42], floor: 0x3e2c20, item: 0.13, rows: [0, 4], counter: [1.3, 0.85, 0.55, 0.92], top: 0x5a3a24, tubes: 0, light: 0xffd6a8 },
  { rect: [0.16, 0.05, 0.97, 0.69], goods: [0.2, 0.45, 0.6, 0.62], show: null, floor: 0x3b3733, item: 0.3, rows: [3, 4], counter: [1.7, 1.0, 0.06, 0.8], top: 0x6b4429, tubes: 1, light: 0xffe7c6 },
  { rect: [0.03, 0.06, 0.97, 0.8], goods: [0.03, 0.3, 0.45, 0.75], show: [0.62, 0.3, 0.97, 0.75], floor: 0xbdbbb3, item: 0.11, rows: [0, 4], counter: [2.1, 1.35, 0.36, 0.64], top: 0xd8d8d2, tubes: 1, light: 0xeef4ff },
  { rect: [0.04, 0.06, 0.97, 0.83], goods: [0.65, 0.45, 0.85, 0.6], show: null, floor: 0x5e412c, item: 0.18, rows: [2, 4], counter: [2.5, 1.0, 0.56, 0.95], top: 0x3b302a, tubes: 0, light: 0xffcf98 },
  { rect: [0.04, 0.1, 0.96, 0.6], goods: [0.4, 0.35, 0.6, 0.55], show: null, floor: 0x302a26, item: 0.085, rows: [2, 4], counter: [1.5, 1.05, 0.08, 0.8], top: 0x7a5230, tubes: 0, light: 0xffbf7c },
  { rect: [0.04, 0.06, 0.96, 0.84], goods: [0.05, 0.35, 0.65, 0.85], show: [0.05, 0.06, 0.45, 0.32], floor: 0x553d2e, item: 0.045, rows: [0, 5], counter: [1.1, 0.75, 0.14, 0.56], top: 0x6b4a33, tubes: 0, light: 0xffe2bd },
  { rect: [0.02, 0.03, 0.97, 0.9], goods: [0.02, 0.1, 0.95, 0.6], show: [0.0, 0.02, 0.6, 0.35], floor: 0x6d6a64, item: 0.32, rows: [0, 2], counter: [0.8, 0.62, 0.05, 0.95], top: 0x5d6a4a, tubes: 0, light: 0xfff0d8 },
  { rect: [0.04, 0.07, 0.95, 0.87], goods: [0.3, 0.35, 0.55, 0.55], show: [0.12, 0.12, 0.6, 0.45], floor: 0x7a4f35, item: 0.2, rows: [0, 4], counter: [1.2, 0.95, 0.06, 0.66], top: 0x9a6a3e, tubes: 0, light: 0xffd9a8 },
];
// Shared by every room material; roomLights sets them per light mode.
const roomShared = {
  roomOn: { value: 1 },
  roomGlow: { value: new T.Vector4(0.4, 0.38, 0.35, 2) },
  roomReflect: { value: new T.Vector4(1, 1, 1, 1) },
  roomHome: { value: new T.Vector4(0.1, 0, 0, 0) },
  roomSky: { value: null },
};
const roomLinear = (hex) => new T.Color(hex);
// Give each shop picture its own material, so a kind can carry its uniforms,
// and the pictures 9 to 15 vary the lighting of the kinds they repeat.
function roomMaterials() {
  for (let i = 0; i < 16; i++) {
    const base = materials['shop' + (i % 9 === i ? i : i - 9)],
      kind = i < 9 ? i : i - 9;
    const m = i < 9 ? base : base.clone();
    m.userData.roomKind = kind;
    m.userData.roomVariant = i < 9 ? 0 : 1;
    materials['shop' + i] = m;
  }
}
function roomLights(n) {
  const rich = !(typeof look === 'object' && look && look.rich === false);
  roomShared.roomOn.value = rich ? 1 : 0;
  // Interior light (rgb scale) and the brightness of the fixtures. By day a
  // room behind glass reads darker than the street; at night it is the light.
  const [inside, fixture, sky, street] = [
    [0.78, 2.2, 1.0, 0.2],
    [0.9, 3.4, 0.8, 0.1],
    [1.55, 7.5, 0.7, 0.02],
  ][n];
  roomShared.roomGlow.value.set(inside, inside, inside, fixture);
  roomShared.roomReflect.value.set(sky, sky, sky, street);
  roomShared.roomSky.value = skies ? skies[n] : scene.environment;
  // Homes and offices: the light of an unlit room, and of a lit one.
  roomShared.roomHome.value.set(...[[0.085, 0], [0.04, 0.75], [0.006, 1.6]][n], 0, 0);
}
// The cache key of a material that the room shader changes, or null.
function roomKey(key) {
  const m = /^shop\d+$/.test(key) && materials[key];
  return m && m.userData.roomKind < roomKinds.length ? 'roomShop' : null;
}
// The mean colour of the inside of a picture, in linear light, for the plain
// parts of the walls (read once from the canvas, not per pixel).
function roomAverage(map, [x0, y0, x1, y1]) {
  const out = new T.Color(),
    image = map && map.image;
  if (!image || !image.width) return new T.Vector3(0.2, 0.19, 0.17);
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  c.canvas.width = c.canvas.height = 1;
  const w = image.width,
    h = image.height;
  c.drawImage(image, x0 * w, (1 - y1) * h, (x1 - x0) * w, (y1 - y0) * h, 0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  out.setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace);
  return new T.Vector3(out.r * 0.5 + 0.05, out.g * 0.5 + 0.05, out.b * 0.5 + 0.05);
}
const roomVertex = `
    roomRel = (modelMatrix * vec4(transformed, 1.)).xyz - cameraPosition;
    roomNormal = normalize(mat3(modelMatrix) * objectNormal);`;
const roomHead = `varying vec3 roomRel;varying vec3 roomNormal;
uniform float roomOn;uniform vec4 roomGlow,roomReflect,roomHome;uniform sampler2D roomSky;
float roomHash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.545);}
// What a pane of glass reflects: the street and the buildings across it below
// the skyline, the sky above.
vec3 roomMirror(vec3 v,vec3 n,float seed){
  vec3 r=reflect(v,n);
  vec3 sky=texture2D(roomSky,vec2(atan(r.z,r.x)*.15915+.5,asin(clamp(r.y,-1.,1.))*.31831+.5)).rgb;
  float rise=smoothstep(.18,.55,r.y+.12*sin(seed*6.3+r.x*5.));
  return mix(vec3(.75,.73,.7)*roomReflect.w*(.75+.5*fract(seed*7.7)),sky*roomReflect.rgb,rise);
}
`;
function roomShader(shader, key) {
  const shop = roomKey(key);
  if (!shop && !key.startsWith('facade')) return;
  Object.assign(shader.uniforms, roomShared);
  shader.vertexShader =
    'varying vec3 roomRel;varying vec3 roomNormal;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + roomVertex);
  if (!shop) {
    shader.fragmentShader = roomHead + shader.fragmentShader;
    return;
  }
  const m = materials[key],
    k = roomKinds[m.userData.roomKind],
    floor = roomLinear(k.floor),
    top = roomLinear(k.top),
    light = roomLinear(k.light);
  Object.assign(shader.uniforms, {
    roomRect: { value: new T.Vector4(...k.rect) },
    roomGoods: { value: new T.Vector4(...k.goods) },
    roomShow: { value: new T.Vector4(...(k.show || [0, 0, 1, 1])) },
    roomFloor: { value: new T.Vector4(floor.r, floor.g, floor.b, k.item) },
    roomShelf: { value: new T.Vector2(...k.rows) },
    roomCounter: { value: new T.Vector4(...k.counter) },
    roomTop: { value: new T.Vector4(top.r, top.g, top.b, k.show ? 1 : 0) },
    roomTint: { value: new T.Vector4(light.r, light.g, light.b, k.tubes) },
    roomSeed: { value: m.userData.roomVariant * 0.37 + m.userData.roomKind * 0.11 },
    roomWall: { value: roomAverage(m.map, k.rect) },
  });
  shader.fragmentShader =
    roomHead +
    'uniform float roomSeed;uniform vec2 roomShelf;uniform vec3 roomWall;uniform vec4 roomRect,roomGoods,roomShow,roomFloor,roomCounter,roomTop,roomTint;\n' +
    shader.fragmentShader.replace('#include <opaque_fragment>', roomShopGlsl + '\n#include <opaque_fragment>');
}
// One bay: glass from 2 % to 98 % across and from 5 % to 80 % up.
const roomShopGlsl = `
  if (roomOn > .5) {
    vec2 ruv = vMapUv;
    vec3 rN = normalize(roomNormal);
    vec3 rV = normalize(roomRel);
    float facing = -dot(rV, rN);
    vec3 rT = normalize(cross(vec3(0., 1., 0.), rN));
    // Metres per unit of u, from the screen derivatives (camera-relative, so precise).
    float rs = dot(roomRel, rT);
    vec2 dU = vec2(dFdx(ruv.x), dFdy(ruv.x));
    float bw = clamp(dot(vec2(dFdx(rs), dFdy(rs)), dU) / max(dot(dU, dU), 1e-14), 2., 9.);
    float bh = (site.y + .08) / max(ruv.y, .05);
    // Smooth per-bay randoms from the bay's centre (no seams inside a bay).
    vec2 centre = site.xz + rT.xz * (.5 - ruv.x) * bw;
    float r1 = .5 + .5 * sin(dot(centre, vec2(1.37, 2.11)) + roomSeed * 7.);
    float r2 = .5 + .5 * sin(dot(centre, vec2(-1.93, .77)) + 1.3 + roomSeed * 3.);
    float deep = mix(3.4, 4.6, r1);
    float lid = bh * .8 - .08 + .18 + .25 * r2;
    vec3 P = vec3(ruv.x * bw, site.y, 0.);
    vec3 d = vec3(dot(rV, rT), rV.y, max(facing, 1e-3));
    d = (step(0., d) * 2. - 1.) * max(abs(d), vec3(1e-4));
    vec3 lo = vec3(0., .03, 0.), hi = vec3(bw, lid, deep);
    vec3 tv = (mix(lo, hi, step(0., d)) - P) / d;
    float t = min(min(tv.x, tv.y), tv.z);
    vec3 Q = P + d * t;
    float back = step(tv.z, min(tv.x, tv.y));
    float wallSide = (1. - back) * step(tv.x, tv.y);
    float flat_ = (1. - back) * (1. - wallSide);
    float ceil_ = flat_ * step(0., d.y);
    // A counter or display unit: a vertical face at a fixed depth.
    float tc = roomCounter.x / d.z;
    vec3 C = P + d * tc;
    float counter = step(tc, t) * step(C.y, roomCounter.y) * step(roomCounter.z * bw, C.x) * step(C.x, roomCounter.w * bw);
    float solid = 1. - counter;
    // Shelves along the side walls: boards every 0.36 m, items picked from the picture.
    float rowF = (Q.y - .12) / .36;
    float row = floor(rowF), inRow = fract(rowF);
    float sideId = step(0., d.x);
    float slot = Q.z / roomFloor.w + row * .37 + sideId * 5.1;
    float cell = floor(slot), inCell = fract(slot);
    float h1 = roomHash(vec2(cell + roomSeed * 31., row + sideId * 17.));
    float rows = step(roomShelf.x, row) * step(row, roomShelf.y + 1.);
    float item = rows * step(row, roomShelf.y) * step(.1, inRow) * step(inRow, mix(.42, .86, fract(h1 * 7.13)))
      * step(.08, inCell) * step(inCell, .95) * step(.12, fract(h1 * 3.7));
    float board = rows * step(inRow, .07);
    // One picture read: the back wall, the face of a display unit, or an item's colour.
    vec2 backUv = vec2(Q.x / bw, (Q.y - lo.y) / (lid - lo.y));
    vec2 showUv = vec2((C.x / bw - roomCounter.z) / (roomCounter.w - roomCounter.z), C.y / roomCounter.y);
    vec2 pickUv = vec2(h1, fract(h1 * 13.7 + .31));
    float display = counter * roomTop.w;
    vec2 fuv = mix(mix(roomGoods.xy, roomGoods.zw, pickUv), mix(roomRect.xy, roomRect.zw, backUv), back * solid);
    fuv = mix(fuv, mix(roomShow.xy, roomShow.zw, showUv), display);
    vec3 pic = texture2D(map, fuv, mix(2.5, 0., max(back * solid, display))).rgb;
    vec3 wallTone = roomWall;
    // Floor tiles and a ceiling with downlights or tubes.
    vec2 fl = Q.xz;
    vec2 tile = fract(fl / .45);
    float seam = step(.03, min(tile.x, tile.y));
    vec3 floorTone = roomFloor.rgb * (.8 + .2 * roomHash(floor(fl / .45))) * mix(.6, 1., seam);
    vec2 lamp = fract(vec2(fl.x / 1.4 + .5 * r2, fl.y / 1.3)) - .5;
    float spot = 1. - smoothstep(.06, .1, length(lamp * vec2(1.4, 1.3)));
    float tube = (1. - smoothstep(.035, .06, abs(fract(fl.y / 1.5) - .5) * 1.5)) * step(.35, fl.x) * step(fl.x, bw - .35);
    float fixture = mix(spot, tube, roomTint.w);
    vec3 ceilTone = vec3(.13, .127, .123);
    vec3 sideTone = mix(mix(wallTone, roomTop.rgb * .9, board), mix(pic, wallTone, .25) * (.75 + .5 * fract(h1 * 5.3)), item);
    sideTone *= 1. - .4 * rows * smoothstep(.75, 1., inRow);
    float lip = step(roomCounter.y - .05, C.y), kick = 1. - step(.1, C.y);
    vec3 counterTone = mix(roomTop.rgb * (.66 + .08 * step(.5, fract(C.x / .18))), pic, display);
    counterTone = mix(counterTone, roomTop.rgb * 1.25, lip) * mix(1., .35, kick);
    vec3 albedo = back * solid * pic
      + wallSide * solid * sideTone
      + flat_ * solid * mix(floorTone, ceilTone, ceil_)
      + counter * counterTone;
    float edge = min(min(Q.x, bw - Q.x), min(Q.y - lo.y, lid - Q.y));
    float ao = mix(.55, 1., smoothstep(0., .45, edge + back * .25 + ceil_ * .3));
    float reach = mix(1., .72, smoothstep(.0, deep, Q.z) * (1. - back * .3));
    float level = mix(.75, 1.2, r2);
    vec3 inside = albedo * roomTint.rgb * roomGlow.rgb * ao * reach * level;
    inside += ceil_ * solid * fixture * roomTint.rgb * roomGlow.w;
    // Light pooled on the floor under the lamps.
    inside *= 1. + flat_ * (1. - ceil_) * solid * .45 * (1. - smoothstep(.0, .5, length(lamp)));
    // Glass: Fresnel reflection of the street below the skyline and the sky above.
    float F = .045 + .955 * pow(1. - clamp(facing, 0., 1.), 5.);
    vec3 refl = roomMirror(rV, rN, r1 + roomSeed);
    float grime = .1 * (1. - smoothstep(.05, .35, ruv.y)) * roomReflect.w;
    vec3 glass = inside * (1. - F) * .9 + refl * (F + .05) + grime;
    // Beyond the reach of the storefront frames, paint a door frame and a transom.
    float far = smoothstep(105., 121., length(roomRel));
    float doorR = .15 + min(1.1, bw * .4);
    float bar = max(max(1. - smoothstep(.0, .05, abs(P.x - .15)), 1. - smoothstep(.0, .05, abs(P.x - doorR))),
      (1. - smoothstep(.0, .05, abs(P.y - 2.1))));
    glass = mix(glass, vec3(.2) * roomReflect.w + .01, far * bar);
    float pane = step(.02, ruv.x) * step(ruv.x, .98) * step(.05, ruv.y) * step(ruv.y, .8) * step(0., facing);
    outgoingLight = mix(outgoingLight, glass, pane);
  }`;

// A pane of a façade window, inside windowLight's block (buildings-facades.js):
// bay, pane, office, roomA, roomB, storey and home are its locals. Where the
// painted pane is bare glass (bluish), show the room behind; curtains, lace
// and blinds keep their paint and their glow.
function roomWindow(key) {
  const keep = key === 'facadeMix' ? '.9' : '.55';
  return `
    if (roomOn > .5) {
      vec3 wN = normalize(roomNormal);
      vec3 wV = normalize(roomRel);
      float wFace = -dot(wV, wN);
      vec3 wT = normalize(cross(vec3(0., 1., 0.), wN));
      float ws = dot(roomRel, wT);
      vec2 dU = vec2(dFdx(vMapUv.x), dFdy(vMapUv.x)), dV = vec2(dFdx(vMapUv.y), dFdy(vMapUv.y));
      float bayW = clamp(.5 * dot(vec2(dFdx(ws), dFdy(ws)), dU) / max(dot(dU, dU), 1e-14), 1.5, 6.);
      float bayH = clamp(.5 * dot(vec2(dFdx(roomRel.y), dFdy(roomRel.y)), dV) / max(dot(dV, dV), 1e-14), 2.2, 4.5);
      float wDeep = mix(3.2, 4.8, roomB);
      vec3 P = vec3(bay.x * bayW, bay.y * bayH, 0.);
      vec3 d = vec3(dot(wV, wT), wV.y, max(wFace, 1e-3));
      d = (step(0., d) * 2. - 1.) * max(abs(d), vec3(1e-4));
      vec3 tv = (step(0., d) * vec3(bayW, bayH, wDeep) - P) / d;
      float t = min(min(tv.x, tv.y), tv.z);
      vec3 Q = P + d * t;
      float back = step(tv.z, min(tv.x, tv.y));
      float sideW = (1. - back) * step(tv.x, tv.y);
      float flatW = (1. - back) * (1. - sideW);
      float ceilW = flatW * step(0., d.y);
      // A cupboard or shelf against the back wall, a low sofa or desk along a side.
      float fx = fract(roomA * 7.1) * (bayW - 1.4);
      float tallF = back * step(fx, Q.x) * step(Q.x, fx + mix(.7, 1.5, fract(roomB * 5.3))) * step(Q.y, mix(.75, 1.95, fract(roomA * 3.7)));
      float lowF = sideW * step(Q.y, mix(.45, .78, office)) * step(.6, Q.z) * step(Q.z, mix(2.2, 3.8, fract(roomB * 3.1)));
      vec3 paper = mix(vec3(.66, .6, .52), vec3(.56, .58, .58), fract(roomA * 11.));
      vec3 floorC = mix(vec3(.3, .2, .13), vec3(.46, .43, .3), step(.62, fract(roomB * 9.)));
      vec3 alb = mix(paper * mix(1., .82, sideW), floorC, flatW);
      alb = mix(alb, vec3(.82), ceilW);
      alb = mix(alb, mix(vec3(.2, .14, .1), vec3(.32, .3, .29), office), max(tallF, lowF));
      float lit = mix(step(.64, roomA), storey, office);
      vec3 tone = mix(home, vec3(.74, .9, 1.), office);
      vec2 cl = Q.xz - vec2(bayW * .5, wDeep * .42);
      float lamp = ceilW * mix(1. - smoothstep(.2, .26, length(cl)),
        step(.62, fract(Q.z / 1.4)) * step(.25, fract(Q.x / 1.8 + .1)), office);
      float ao = mix(.45, 1., smoothstep(0., .6, min(min(Q.x, bayW - Q.x), min(Q.y, bayH - Q.y)) + back * .15));
      float fall = mix(1., .6, smoothstep(0., wDeep, Q.z) * (1. - ceilW));
      vec3 inside = alb * ao * fall * (roomHome.x + lit * roomHome.y * tone * (.6 + .5 * roomB)) + lamp * lit * roomHome.y * 2.6 * tone;
      float F = .045 + .955 * pow(1. - clamp(wFace, 0., 1.), 5.);
      vec3 wGlassCol = inside * (1. - F) * .88 + roomMirror(wV, wN, roomA) * (F + .05);
      float wGlass = pane.x * pane.y * step(0., wFace) * smoothstep(1.12, 1.45, diffuseColor.b / (diffuseColor.r + .003));
      outgoingLight = mix(outgoingLight, wGlassCol, wGlass * ${keep});
    }`;
}
