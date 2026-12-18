// Light that bounces in the street canyons. A street lit only by the sky and
// a hemisphere of ground light reads as flat CG: in a real street the foot of
// a narrow street sees less sky than its top, the shaded side is lit warm by
// the sunlit wall and pavement across it, and a sunlit pavement lights the
// undersides of awnings and balconies from below.
//
// When the local lighting field recentres (every 12 m walked, a travel or a
// change of light: lightNeighborhood in materials.js), the footprints around
// the walker are drawn into a height map with each building's height, the
// landmarks the sectors do not hold (temple halls, gates and pagoda, the
// market stalls) and, as covers that hide the sky but let the light in from
// the sides, the railway viaduct's deck, eaves and market awnings; two passes
// on the GPU turn it into a canyon map:
//   1. the height of the sun's shadow over every metre of ground, marched
//      toward the sun over the height map (a 2.5D shadow: buildings only);
//   2. for every metre of a 160 m square and four heights up to 27 m, the
//      horizon in eight directions (how much sky a point sees) and the first
//      wall in each, with the part of that wall and of the ground before it
//      that the sun lights: one bounce of sunlight, coloured by the wall and
//      the ground it comes off.
// Every lit material (lightShader), and the people, vehicles and trees
// through canyonShader, reads the two 3D textures: it dims its sky and ground
// light by what the canyon hides and adds the bounced sun, dimmed where a
// cloud shades the street, before the occlusion of the effects. By night the
// same map carries the light of the lit shop fronts and stalls (from the
// fixtures that light them) and a softer glow from the signs above, and only
// that is read. Nothing runs per frame.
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
  // Strength (0 until the first map), the share of the flat ground light
  // that a shaded and a sunlit floor keep (the bounce stands for the rest),
  // and the bounce's gain.
  look: { value: new T.Vector4(0, 0.35, 1.3, 0.75) },
  // The colour of light off a warm wall (beige, brick) and off the floor;
  // by night the shops' light (rgb) and 1.
  wallTint: { value: new T.Color(1.15, 0.99, 0.8) },
  floorTint: { value: new T.Color(1, 0.98, 0.95) },
  night: { value: new T.Vector4() },
  sky: { value: null },
  sun: { value: null },
  heights: null,
  shapes: null,
  decks: new Map(),
  canvas: null,
  map: null,
  // The height map's two targets, the one last drawn, and where it stands
  // (texels east and south, and the light it was drawn for).
  maps: null,
  current: 0,
  at: null,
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
// A footprint for the height map: its outline, the top of what stands on it,
// the underside of a cover (0 where it stands solid on the ground), and the
// albedo and warmth of its walls.
function canyonShape(ring, top, under = 0, albedo = 0.3, warmth = 0.6) {
  const xs = ring.filter((_, i) => !(i % 2)),
    zs = ring.filter((_, i) => i % 2);
  return { ring, top, under, albedo, warmth, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
// The landmarks that the sectors do not hold, in the frames that
// landmarks.js builds them in: temple halls, gates, the pagoda and the
// museum, solid below their eaves and covered under them, and every market
// stall (Kaminarimon, Nakamise and Ameyoko) with the roof over its front.
function canyonShapes() {
  if (canyon.shapes) return canyon.shapes;
  const shapes = (canyon.shapes = []),
    rect = (x, z, w, d, top, under = 0, albedo = 0.18, warmth = 0.9) =>
      shapes.push(
        canyonShape([...world(x - w / 2, z - d / 2), ...world(x + w / 2, z - d / 2), ...world(x + w / 2, z + d / 2), ...world(x - w / 2, z + d / 2)], top, under, albedo, warmth),
      ),
    // A stall in its own frame (landmarks.js stall()): +z faces the street.
    stall = () => {
      rect(0, -2.08, 5, 4.85, 4.6, 0, 0.2, 0.9);
      rect(0, 0.86, 5, 1.02, 4.6, 3, 0.2, 0.9);
    },
    gate = (large) => {
      const w = large ? 21 : 14,
        bay = large ? 4.1 : 2.8,
        top = large ? 21.5 : 11.3,
        eave = large ? 9.3 : 6.6;
      rect(0, 0, w + 5, large ? 11 : 8.4, eave + 2.5, eave);
      rect(0, 0, bay * 2, 4.3, top, eave - 0.3);
      for (const s of [-1, 1]) rect((s * (w / 2 + bay)) / 2, 0, w / 2 - bay, 4.3, top);
    },
    hall = (w, d, h, ridge) => {
      rect(0, 0, w * 1.18, d * 1.15, h + 4, h - 0.5);
      rect(0, -1, w - 1, d - 6, ridge);
    };
  const gap = (i) => i < 0 || i >= 50 || [12, 13, 25, 26, 34, 35, 39, 40].includes(i);
  at(-24.3, -52, 0.076, () => {
    gate(false);
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) at(s * 11.52, 9 - j * 5, (s * PI) / 2, stall);
    for (let i = 0; i < 50; i++) if (!gap(i)) for (const s of [-1, 1]) at(s * 3.86, -16 - 5 * i, (s * PI) / 2, stall);
  });
  if (typeof axis === 'function') at(axis(-341), -341, 0.076, () => gate(true));
  at(8, -453, 0.08, () => hall(44, 41, 14, 24));
  at(24, -401, 0.076, () => rect(0, 0, 9, 9, 6, 3.2));
  at(-56, -373, 0.08, () => {
    rect(0, 0, 21, 21, 12, 5.5);
    rect(0, 0, 13, 13, 33);
  });
  at(-2310, -170, -2.06, () => hall(16, 15, 7, 12));
  at(-1821, -931, 0.52, () => {
    rect(0, 0, 122, 49, 21, 15.5, 0.45, 0.6);
    rect(0, 0, 118, 40, 21, 0, 0.45, 0.6);
    rect(0, 22, 25, 8, 18, 0, 0.45, 0.6);
  });
  for (let i = 0; i < 10; i++) at(-1974.6 - i * 0.76, 149 - i * 5.14, PI / 2 - 0.145, stall);
  return shapes;
}
// The viaduct's deck over a rail segment, as a cover: the slab spans the
// track's own half widths (to the midline of a shared deck, streets-viaduct.js),
// its edge girders hang to 4.9 m and its parapets stand to 7.2 m.
function canyonDeck(a, b, c, d) {
  const key = a + ',' + b + ',' + c + ',' + d;
  let deck = canyon.decks.get(key);
  if (deck !== undefined) return deck;
  const len = Math.hypot(c - a, d - b);
  if (len < 0.3) deck = null;
  else {
    const plan = typeof viaductPlan === 'function' ? viaductPlan(a, b, c, d) : null,
      L = plan?.L ?? 2,
      R = plan?.R ?? 2,
      dx = (c - a) / len,
      dz = (d - b) / len,
      p = (t, z) => [a + dx * t - dz * z, b + dz * t + dx * z];
    deck = canyonShape([...p(-0.4, -L), ...p(len + 0.4, -L), ...p(len + 0.4, R), ...p(-0.4, R)], 7.2, 4.9, 0.4, 0.2);
  }
  canyon.decks.set(key, deck);
  return deck;
}
const canyonVertex = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }';
// Pass 1: the height of the sun's shadow above each metre (shadow at points
// below it), from the roofs between it and the sun; a cover shades the
// floor where the ray toward the sun passes through it. R: the top of what
// stands here, G: the shadow, both over 64 m; B: the walls' colour (by day
// albedo and warmth, by night the light of their lit fronts) from the
// height map's green; A: the underside of a cover over 16 m (by night the
// glow of the signs) from its blue.
const canyonShadeShader = `
uniform sampler2D heights;
uniform vec4 sunDir;
uniform vec2 texel;
uniform float night;
void main() {
  vec2 uv = gl_FragCoord.xy * texel;
  vec4 here = texture2D(heights, uv);
  float H = here.r * 64., U = night > .5 ? 0. : here.b * 16.;
  // The floor here: the ground under a cover, else the roof.
  float F = U > .3 ? 0. : H, S = H;
  vec2 toward = sunDir.xy / CANYON_MAP;
  float s = .5;
  for (int k = 0; k < 28; k++) {
    vec2 at = uv + toward * s;
    if (any(lessThan(at, vec2(0.))) || any(greaterThan(at, vec2(1.)))) break;
    vec4 o = texture2D(heights, at);
    float oH = o.r * 64., oU = night > .5 ? 0. : o.b * 16., up = F + s * sunDir.z;
    if (oU > .3) { if (up > oU - .3 && up < oH + .3) S = max(S, F + 1.); }
    else S = max(S, oH - s * sunDir.z);
    s += max(.6, s * .17);
  }
  // The colour of one texel, unfiltered: by day it packs two values.
  gl_FragColor = vec4(H / 64., S / 64., texelFetch(heights, ivec2(gl_FragCoord.xy) * 2 + 1, 0).g, here.b);
}`;
// Pass 2, one height (level) at a time into both 3D textures: the sky that a
// point sees, relative to open ground, and the sunlight bounced onto it,
// over the sun's light at normal incidence.
//   sky: R up-facing, G side-facing (toward the street: away from the
//        nearest wall), B the sunlit share of the floor around, A the warmth
//        of the walls that light it
//   sun: R side-facing / 2, G up-facing, B down-facing, A the share of the
//        side light that comes off walls (the rest off the floor)
// A cover above the point (the viaduct's deck, eaves, an awning) hides the
// sky above its underside in each direction: under the deck a point sees the
// sky only in the band between the walls across the street and the deck's
// edge. By night the walls give the light of their lit fronts (the shops and
// stalls) up to the fascia and a softer glow of their signs above it, in
// place of bounced sunlight, and the floor gives none.
const canyonMarchShader = `
uniform sampler2D shade;
uniform vec4 frame, map, sunDir;
uniform vec2 albedo;
uniform float night, tallest;
layout(location = 0) out highp vec4 canyonSkyOut;
layout(location = 1) out highp vec4 canyonSunOut;
const float PI = 3.14159265;
vec4 shadeAt(vec2 p) { vec4 v = texture(shade, (p - map.xy) * map.z + .5); return vec4(v.xy * 64., v.z, v.w * 16.); }
vec4 shadeTexel(vec2 p) { return texelFetch(shade, ivec2(clamp(((p - map.xy) * map.z + .5) * CANYON_SHADE, 0., CANYON_SHADE - 1.)), 0); }
// Projected solid angles of an elevation band [a, b] for a receiver facing
// the band's direction, facing up and facing down.
float sideBand(float a, float b) { return .5 * (b - a) + .25 * (sin(2. * b) - sin(2. * a)); }
float upBand(float a, float b) { a = sin(max(a, 0.)); b = sin(max(b, 0.)); return .5 * (b * b - a * a); }
float downBand(float a, float b) { a = sin(min(a, 0.)); b = sin(min(b, 0.)); return .5 * (a * a - b * b); }
void main() {
  vec2 P = frame.xy + gl_FragCoord.xy * frame.z;
  float y = frame.w, ground = max(y, 0.);
  bool dark = night > .5;
  float sunUp = max(sunDir.w, 0.), sunFlat = sqrt(max(1. - sunDir.w * sunDir.w, 0.));
  vec3 sunL = vec3(sunDir.x * sunFlat, sunDir.w, sunDir.y * sunFlat);
  float horizon[8], coverLo[8], coverHi[8], side[8], wallShare[8], warmth[8];
  float vUp = 0., near = 1e9, bUp = 0., bDown = 0., litSum = 0., litW = 0.;
  // Under a cover here, it hides the sky straight above.
  vec4 here = shadeAt(P);
  bool covered = !dark && here.w > .3 && y < here.w;
  vec2 face = vec2(1., 0.);
  // The eight directions turn from texel to texel, so their seams blur into
  // the filtering instead of drawing rays.
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * PI * .25;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * PI * .25 + spin;
    vec2 d = vec2(cos(a), sin(a));
    // t: the steepest rise of the walls; lo and hi: the band of elevations
    // (as slopes) that covers hide, from the underside of the farthest to
    // the top of the nearest.
    float t = 0., lo = 1e3, hi = covered ? 1e3 : -1e3, s = .6, hitD = 0., hitH = 0., hitS = 0., prevS = 0., lit = 0., litN = 0., hitA = 0., hitW = 0., hitG = 0.;
    bool hit = false;
    for (int k = 0; k < CANYON_STEPS; k++) {
      vec4 v = shadeAt(P + d * s);
      float under = dark ? 0. : v.w;
      if (under > .3 && y < under) {
        // A cover above the point's height hides a band of the sky; the
        // floor under it lies in its shade.
        lo = min(lo, (under - y) / s);
        hi = max(hi, (v.x - y) / s);
        if (!hit) {
          float w = 1. / (1. + s);
          lit += w * step(v.y, .25);
          litN += w;
          prevS = v.y;
        }
      } else {
        t = max(t, (v.x - y) / s);
        if (!hit) {
          if (v.x > ground + 1.) {
            hit = true;
            hitD = s;
            hitH = v.x;
            hitS = prevS;
            // The wall's own colour, a little inside its outline.
            vec4 w = shadeTexel(P + d * (s + .8));
            if (dark) {
              hitA = w.z;
              hitG = w.w;
            } else {
              float g = floor(w.z * 255. + .5), hi = floor(g / 16.);
              hitA = hi * (.8 / 15.);
              hitW = (g - hi * 16.) / 15.;
            }
          } else {
            // The floor (or a low roof) before the first wall: lit where the
            // shadow lies below it. Nearer floor counts more.
            float w = 1. / (1. + s);
            lit += w * step(v.y, v.x + .25);
            litN += w;
            prevS = v.y;
          }
        }
      }
      // Past the first wall, nothing further can rise above the horizon.
      if (hit && tallest - y < t * s) break;
      s += max(.7, s * .19);
    }
    // The sky shows between the walls' horizon and the covers' band, and
    // above the band; a little of what a cover hides comes back off its
    // underside, lit by the floor and the walls beyond.
    float e = atan(t), c = lo < 1e2 ? max(atan(lo), e) : .5 * PI, ch = hi > -1e2 ? max(atan(hi), c) : c;
    horizon[i] = e;
    coverLo[i] = c;
    coverHi[i] = ch;
    float ce = cos(e), cc = cos(c), ch2 = cos(ch);
    vUp += ce * ce - (1. - COVER_LIGHT) * (cc * cc - ch2 * ch2);
    float floorLit = litN > 0. ? lit / litN : 1.;
    // The floor spans the view below the foot of the first wall.
    float foot = hit ? -atan(ground / max(hitD, .1)) : 0.;
    float floorR = albedo.y * sunUp * floorLit * (1. - night);
    float wallR = 0., wa = 0., wb = 0.;
    float cosW = max(dot(vec3(-d.x, 0., -d.y), sunL), 0.);
    if (hit && dark) {
      // The lit front, up to the fascia.
      wa = atan(-y / hitD);
      wb = atan((min(hitH, 3.6) - y) / hitD);
      wallR = hitA;
    } else if (hit && cosW > 0.) {
      float litFrom = clamp(hitS, 0., hitH);
      wa = atan((litFrom - y) / hitD);
      wb = atan((hitH - y) / hitD);
      wallR = hitA * cosW;
    }
    // The wall shows below the covers' band and above it.
    wb = max(wb, wa);
    float wb1 = clamp(c, wa, wb), down = downBand(-.5 * PI, foot);
    float fromWall = wallR * sideBand(wa, wb1), fromFloor = floorR * sideBand(-.5 * PI, foot);
    bUp += wallR * upBand(wa, wb1);
    bDown += floorR * down + wallR * downBand(wa, wb1);
    if (ch < wb) {
      float wa2 = max(ch, wa);
      fromWall += wallR * sideBand(wa2, wb);
      bUp += wallR * upBand(wa2, wb);
      bDown += wallR * downBand(wa2, wb);
    }
    if (hit && dark && hitH > 3.6) {
      // The signs above the shops: a softer glow up to the fourth floor.
      float sa = wb, sb = atan((min(hitH, 13.) - y) / hitD), sg = hitG * .3;
      fromWall += sg * sideBand(sa, sb);
      bUp += sg * upBand(sa, sb);
      bDown += sg * downBand(sa, sb);
    }
    side[i] = fromWall + fromFloor;
    wallShare[i] = fromWall;
    warmth[i] = hitW;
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
    if (coverHi[i] > coverLo[i]) vSide -= w * (1. - COVER_LIGHT) * sideBand(coverLo[i], coverHi[i]);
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
// GLSL for lightShader and canyonShader: after the lights, before the
// occlusion of aomap. CANYON_SITE is the point's place in the world. By night
// the sky is too faint for its share to show, and only the shops' light is
// read, within reach of the eye.
const canyonGlsl = `
#if NUM_DIR_LIGHTS > 0
if (canyonLook.x > 0.) {
  vec3 cP = CANYON_SITE;
  vec3 cN = inverseTransformDirection(normal, viewMatrix);
  // A wall reads the street in front of it.
  vec2 cUv = (cP.xz + cN.xz * 1.2 - canyonFrame.xy) * canyonFrame.z + .5;
  vec2 cRim = abs(cUv - .5) * 2.;
  float cFade = canyonLook.x * (1. - smoothstep(.78, .96, max(cRim.x, cRim.y)));
  // The bounce within 50 m of the eye; beyond, a pixel holds too little of
  // a wall to show it.
  float cNear = cFade * (1. - smoothstep(36., 50., length(vViewPosition)));
  bool cDay = canyonNight.w < .5;
  if (cDay ? cFade > 0. : cNear > 0.) {
    float cLevel = sqrt(clamp(cP.y / ${canyon.top.toFixed(1)}, 0., 1.)) * ${(canyon.levels - 1).toFixed(1)};
    vec3 cAt = vec3(cUv, (cLevel + .5) / ${canyon.levels.toFixed(1)});
    float cY = cN.y * cN.y, cUp = cN.y > 0. ? cY : 0., cDown = cY - cUp, cSide = 1. - cY;
    vec3 cLight = canyonNight.rgb, cTint = vec3(1.);
    if (cDay) {
      // Level 0 by name: the canyon's targets have no mipmaps, and a named
      // level spares the derivatives a filtered read works out per pixel.
      vec4 cSky = textureLod(canyonSky, cAt, 0.);
      // The sky's share of the ambient (the hemisphere's sky half and the
      // image light) dims by the sky the canyon hides. The ground's share
      // stands for light off the floor, which the bounce below now carries:
      // a floor keeps a little of it in shade and more in sun. A face turned
      // down sees the floor where the image light has its ground: its light
      // goes with the floor's.
      float cGround = mix(canyonLook.y, canyonLook.w, cSky.b);
      float cVsky = cUp * cSky.r + cSide * cSky.g + cDown * cGround;
      vec3 cSkyLight = iblIrradiance, cGroundLight = vec3(0.);
      #if NUM_HEMI_LIGHTS > 0
      float cW = .5 * dot(normal, hemisphereLights[0].direction) + .5;
      cSkyLight += hemisphereLights[0].skyColor * cW;
      cGroundLight = hemisphereLights[0].groundColor * (1. - cW);
      #endif
      reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse
        - (cSkyLight * (1. - cVsky) + cGroundLight * (1. - cGround)) * cFade * BRDF_Lambert(material.diffuseColor), 0.);
      // The sun that a cloud keeps off the street keeps off its walls too.
      cLight = directionalLights[0].color;
      #ifdef CLOUD_SHADE
      if (cNear > 0.) cLight *= cloudShadeAt();
      #endif
      cTint = mix(vec3(1.), canyonWallTint, cSky.a);
    }
    if (cNear > 0.) {
      vec4 cSun = textureLod(canyonSun, cAt, 0.);
      cTint = mix(canyonFloorTint, cTint, cSun.a);
      reflectedLight.indirectDiffuse += cLight * cTint * (cSide * cSun.r * 2. + cUp * cSun.g + cDown * cSun.b)
        * (canyonLook.z * cNear) * BRDF_Lambert(material.diffuseColor);
    }
  }
}
#endif
`;
// Patches a lit material's shader (MeshStandardMaterial, MeshLambertMaterial
// and the like) to take the canyon's light. site names its varying with the
// point's place in the world: lightShader's site, or the people's and the
// vehicles' own (people-body.js, vehicles-fleet.js).
function canyonShader(shader, site = 'site') {
  const f = shader.fragmentShader;
  if (!f.includes('#include <lights_fragment_end>') || !f.includes('#include <aomap_fragment>') || !f.includes('varying vec3 ' + site + ';')) return;
  if (f.includes('canyonLook')) return;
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
    '#define CANYON_SITE ' + site + '\nuniform vec3 canyonFrame, canyonWallTint, canyonFloorTint;\nuniform vec4 canyonLook, canyonNight;\nuniform highp sampler3D canyonSky, canyonSun;\n' +
    f.replace('#include <aomap_fragment>', canyonGlsl + '#include <aomap_fragment>');
}
// Builds the targets and passes on first use; false where they cannot be.
function canyonSetup() {
  if (canyon.passes) return true;
  if (canyon.failed || !renderer) return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = canyon.mapRes;
    canyon.canvas = canvas;
    // The canvas is painted and sent into two targets in turn (canyonField).
    const map = new T.CanvasTexture(canvas);
    map.flipY = false;
    map.generateMipmaps = false;
    map.minFilter = map.magFilter = T.LinearFilter;
    map.colorSpace = T.NoColorSpace;
    canyon.map = map;
    canyon.maps = tileTargets(canyon.mapRes);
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
      {
        heights: { value: canyon.maps[0].texture },
        sunDir: { value: new T.Vector4() },
        texel: { value: new T.Vector2(1 / canyon.shadeRes, 1 / canyon.shadeRes) },
        night: { value: 0 },
      },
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
        tallest: { value: 64 },
      },
      { CANYON_STEPS: 18, CANYON_SHADE: canyon.shadeRes.toFixed(1), COVER_LIGHT: 0.25 },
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
// lightNeighborhood() when the local field recentres. After a walk, the part
// of the height map that the old and new maps share moves across on the GPU
// and only the strips that come into it are drawn (tileShift, tileStrips and
// tileUpload in materials.js); a travel, a change of light and the first map
// are drawn whole.
function canyonField(x, z, whole = true) {
  if (!canyonSetup()) return;
  const { canvas, mapRes, mapSize, res, size, levels, top, passes } = canyon,
    c = canvas.getContext('2d'),
    px = mapRes / mapSize,
    heights = canyonHeights(),
    dark = mode === 2;
  // Whole metres, so the map's texels stay put as it moves.
  x = Math.round(x);
  z = Math.round(z);
  const reach = mapSize / 2 + 16,
    seen = new Set(),
    built = [];
  for (let i = Math.floor((x - reach) / 16); i <= Math.floor((x + reach) / 16); i++)
    for (let j = Math.floor((z - reach) / 16); j <= Math.floor((z + reach) / 16); j++)
      for (const ring of solids.get(i * 10000 + j) || []) {
        if (seen.has(ring)) continue;
        seen.add(ring);
        const b = heights.get(ring);
        if (b) built.push(b);
      }
  let tallest = 8;
  for (const b of built) tallest = Math.max(tallest, b.height);
  const shapes = canyonShapes().filter((s) => s && s.x1 > x - reach && s.x0 < x + reach && s.z1 > z - reach && s.z0 < z + reach);
  for (const s of shapes) if (!(s.under > 0)) tallest = Math.max(tallest, s.top);
  const i0 = x * px,
    j0 = z * px,
    di = canyon.at && canyon.at[2] === mode ? i0 - canyon.at[0] : Infinity,
    dj = canyon.at && canyon.at[2] === mode ? j0 - canyon.at[1] : Infinity,
    into = canyon.maps[1 - canyon.current];
  if (whole || Math.abs(di) >= mapRes || Math.abs(dj) >= mapRes) {
    canyonDraw(c, x, z, built, shapes);
    tileUpload(canyon.map, into, 0, 0, mapRes, mapRes);
  } else {
    tileShift(canyon.maps[canyon.current], into, di, dj, mapRes);
    for (const [x0, y0, x1, y1] of tileStrips(di, dj, mapRes)) {
      canyonDraw(c, x, z, built, shapes, x0, y0, x1, y1);
      tileUpload(canyon.map, into, x0, y0, x1, y1);
    }
  }
  canyon.at = [i0, j0, mode];
  canyon.current = 1 - canyon.current;
  // The sun: toward it across the ground (x, z), the rise per metre across
  // the ground, and the sine of its elevation.
  const [a, b, d] = shadowAim(),
    n = Math.hypot(a, b, d),
    k = Math.hypot(a, d);
  passes.shadePass.uniforms.heights.value = into.texture;
  passes.shadePass.uniforms.sunDir.value.set(a / k, d / k, b / k, b / n);
  passes.shadePass.uniforms.night.value = dark ? 1 : 0;
  const m = passes.marchPass.uniforms;
  m.map.value.set(x, z, 1 / mapSize, 0);
  m.night.value = dark ? 1 : 0;
  m.tallest.value = Math.min(64, tallest + 1);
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
// Draws the height map around (x, z) into the canvas, or only its texels
// [x0, x1) × [y0, y1), from the footprints (built, in the order found from
// the solids around the centre) and landmark shapes that reach into them.
// Footprints are drawn in the same order either way, so where two meet the
// same one ends on top.
function canyonDraw(c, x, z, built, shapes, x0 = 0, y0 = 0, x1 = canyon.mapRes, y1 = canyon.mapRes) {
  const { mapRes, mapSize } = canyon,
    px = mapRes / mapSize,
    dark = mode === 2,
    u0 = x - mapSize / 2 + x0 / px - 2.5,
    u1 = x - mapSize / 2 + x1 / px + 2.5,
    v0 = z - mapSize / 2 + y0 / px - 2.5,
    v1 = z - mapSize / 2 + y1 / px + 2.5,
    within = (s) => s && s.x1 > u0 && s.x0 < u1 && s.z1 > v0 && s.z0 < v1,
    trace = (ring) => {
      c.beginPath();
      c.moveTo(ring[0], ring[1]);
      for (let k = 2; k < ring.length; k += 2) c.lineTo(ring[k], ring[k + 1]);
      c.closePath();
    };
  c.save();
  c.resetTransform();
  c.beginPath();
  c.rect(x0, y0, x1 - x0, y1 - y0);
  c.clip();
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.scale(px, px);
  c.translate(mapSize / 2 - x, mapSize / 2 - z);
  const near = built.filter((b) => within(canyonBounds(b)));
  // Covers first, so that solid walls drawn after them win where they meet:
  // the viaduct's deck, eaves, and the awnings along Ameyoko's shops. By
  // night nothing is drawn for them: only walls give light then.
  if (!dark) {
    for (const p of data.rail || [])
      edges(p, (a, b, cc, d) => {
        if (Math.max(a, cc) < u0 - 8 || Math.min(a, cc) > u1 + 8 || Math.max(b, d) < v0 - 8 || Math.min(b, d) > v1 + 8) return;
        const deck = canyonDeck(a, b, cc, d);
        if (!within(deck)) return;
        c.fillStyle = canyonPaint(deck.top, deck.under, deck.albedo, deck.warmth);
        trace(deck.ring);
        c.fill();
      });
    if (typeof marketStreet === 'function' && typeof marketStreets === 'object') {
      c.lineJoin = 'round';
      c.lineWidth = 3.5;
      c.strokeStyle = canyonPaint(3.1, 2.65, 0.3, 0.6);
      for (const b of near)
        if (marketStreet(b.x, b.z, marketStreets.ameyoko, 22)) {
          trace(b.p);
          c.stroke();
        }
    }
    for (const s of shapes)
      if (s.under > 0 && within(s)) {
        c.fillStyle = canyonPaint(s.top, s.under, s.albedo, s.warmth);
        trace(s.ring);
        c.fill();
      }
  }
  for (const b of near) {
    const look = b.look,
      hex = look && Number.isFinite(look.wall) ? look.wall : 0xcfc4b2,
      r = ((hex >> 16) & 255) / 255,
      g = ((hex >> 8) & 255) / 255,
      bl = (hex & 255) / 255,
      albedo = 0.2126 * canyonLinear(r) + 0.7152 * canyonLinear(g) + 0.0722 * canyonLinear(bl),
      warmth = ((r - bl) / Math.max(r, 0.05)) * 3,
      // By night the signs of busy streets glow above the shops.
      signs = shoppingArea(b.x, b.z) ? 1 : look?.busy ? 0.7 : look?.road ? 0.45 : 0;
    c.fillStyle = canyonPaint(b.height, dark ? signs : 0, albedo, warmth);
    trace(b.p);
    c.fill();
  }
  for (const s of shapes)
    if (!(s.under > 0) && within(s)) {
      c.fillStyle = canyonPaint(s.top, 0, s.albedo, s.warmth);
      trace(s.ring);
      c.fill();
    }
  // By night the walls give the light of the fixtures that light their
  // fronts: shop fronts, stalls and entrances (shop-fronts.js, landmarks.js
  // and the like register them with luminaire()), added into green around
  // each. Street lamps, higher up and off the walls, count for less.
  if (dark) {
    const reach = mapSize / 2 + 16;
    c.globalCompositeOperation = 'lighter';
    for (const [u, v, p, h] of fixtures.values()) {
      if (Math.abs(u - x) > reach || Math.abs(v - z) > reach) continue;
      const r = 2.8;
      if (u + r < u0 || u - r > u1 || v + r < v0 || v - r > v1) continue;
      const k = Math.min(1, p * (h < 3.4 ? 0.95 : 0.3)),
        glow = c.createRadialGradient(u, v, 0, u, v, r);
      glow.addColorStop(0, `rgb(0,${Math.round(k * 255)},0)`);
      glow.addColorStop(0.55, `rgb(0,${Math.round(k * 160)},0)`);
      glow.addColorStop(1, 'rgb(0,0,0)');
      c.fillStyle = glow;
      c.fillRect(u - r, v - r, 2 * r, 2 * r);
    }
  }
  c.restore();
}
// A footprint's extent, kept on it.
function canyonBounds(b) {
  if (!b.bounds) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < b.p.length; i += 2) {
      x0 = Math.min(x0, b.p[i]);
      x1 = Math.max(x1, b.p[i]);
      z0 = Math.min(z0, b.p[i + 1]);
      z1 = Math.max(z1, b.p[i + 1]);
    }
    b.bounds = { x0, x1, z0, z1 };
  }
  return b.bounds;
}
// The height map's colour: the top of what stands there over 64 m (red),
// the underside of a cover over 16 m, or by night the glow of signs (blue),
// and by day the albedo of the walls (0 to 0.8) and their warmth packed in
// four bits each (green; by night the fixtures' light is added there).
const canyonLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function canyonPaint(top, blue, albedo, warmth) {
  const byte = (v) => Math.round(clamp(v, 0, 1) * 255),
    green = mode === 2 ? 0 : Math.round(clamp(albedo / 0.8, 0, 1) * 15) * 16 + Math.round(clamp(warmth, 0, 1) * 15);
  return 'rgb(' + byte(top / 64) + ',' + green + ',' + byte(mode === 2 ? blue : blue / 16) + ')';
}
// Per light: the share of the flat ground light that a shaded and a sunlit
// floor keep, the bounce's gain, and by night the shops' light.
function canyonLight(n) {
  const v = canyon.look.value;
  v.y = [0.35, 0.42, 1][n];
  v.w = [0.75, 0.8, 1][n];
  v.z = [1.3, 1.45, 1][n];
  if (n === 2) canyon.night.value.set(9, 5.4, 2.7, 1);
  else canyon.night.value.set(0, 0, 0, 0);
}
