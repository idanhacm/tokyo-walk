// How a sign is built and how it ages and lights, drawn in the shader of the
// sign materials ('signboard', the vertical signs' 'signvLayers' and the shop
// fronts' 'frontAtlas'). A sign face is a quad whose vertex colours carry, in
// place of a tint, the face's own coordinates (0-1 from the corner of its
// first vertex), its size in decimetres and its kind with a seed (signCode):
// r = 4 + 4·width + u, g = 4 + 4·height + v, b = 4 + 4·kind + seed. Every
// other quad of those materials keeps its tint (r below 3.5) and draws as
// before.
//
// Kinds: a lightbox face of acrylic in an aluminium frame, lit from inside by
// tubes along its length or by LED modules (box: the frame drawn round the
// face's edge with a rounded profile; boxThin: a thin retainer where the face
// sits in a built frame), a blank milky lightbox panel (blank), a painted or
// vinyl board (painted), the metal back of a single-sided box (back), and
// the face and returns of channel letters (letter, letterSide), and neon:
// glass tubes bent to the lettering of a window-lettering cell on a black
// board, glowing in one colour with a soft halo on the board (neon).
//
// By day the print fades (reds and yellows most), the acrylic yellows, dust
// gathers along the foot and dirt washes down from the top in streaks, the
// tubes show faintly through the face, and the frame wears at its edge. By
// night each box glows unevenly, brighter over its tubes, dimmer toward the
// ends of the tubes and into the corners, with its own brightness and colour
// temperature; a few are dark (an empty tenancy, a dead box) and some have a
// dead tube. Every pattern finer than a pixel fades into its mean.
const signKind = { box: 0, blank: 1, painted: 2, back: 3, letter: 4, letterSide: 5, boxThin: 6, neon: 7 };
// The frames of lightboxes: anodised silver, white, black and bronze; a
// housing takes the tint of its face's frame.
const signFrames = [0xb4b8bc, 0xe4e2dc, 0x2a2b2e, 0x4b3b2f];
// Writes the code of a face into the last quad added to key's batch: seed
// (0-1) picks the face's look, frame its frame (0-3). The seed is one of 256
// steps, the middle of its step, so the shader reads the same one wherever
// the colour is interpolated. corners: the face coordinates of the quad's
// four corners, in quad() order.
function signCode(key, w, h, kind, seed, frame = 0, corners = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
  const c = buf(key).c,
    n = c.length - 12,
    W = 4 + 4 * clamp(Math.round(w * 10), 1, 4000),
    H = 4 + 4 * clamp(Math.round(h * 10), 1, 4000),
    S = 4 + 4 * kind + (frame * 256 + Math.floor((seed - Math.floor(seed)) * 256) + 0.5) / 1024;
  for (let i = 0; i < 4; i++) {
    c[n + 3 * i] = W + corners[i][0];
    c[n + 3 * i + 1] = H + corners[i][1];
    c[n + 3 * i + 2] = S;
  }
}
const signGlsl = {
  // Replaces three.js's color chunk: decodes a face and ages its picture.
  color: `
  float signK = -1., signSeed = 0., signRimW = 0., signTube = .5, signN = 1.;
  vec2 signP = vec2(.5), signS = vec2(1.);
  #if defined( USE_COLOR_ALPHA )
  diffuseColor *= vColor;
  #elif defined( USE_COLOR )
  if (vColor.r > 3.5) {
    vec2 signQ = vColor.rg - 4.;
    vec2 signDm = floor((signQ + .5) * .25);
    signP = clamp(signQ - 4. * signDm, 0., 1.);
    signS = max(signDm, 1.) * .1;
    float signB = vColor.b - 4.;
    signK = floor((signB + .5) * .25);
    signSeed = floor((signB - 4. * signK) * 1024.);
  } else diffuseColor.rgb *= vColor;
  #endif
  // Only a coded face does more than test its colour. The look from the
  // seed's step (a whole number), the frame from its top.
  float signFrame = 0., signE = 1., signPx = 1., signRim = 0., signNeon = 0., signHalo = 0.;
  vec4 signH = vec4(.5), signG = vec4(.5);
  vec2 signM = vec2(.5), signD = vec2(.5);
  vec3 signRimC = vec3(.5), signNeonC = vec3(1.);
  bool signBox = false, signAcross = false;
  float signLed = 0.;
  if (signK >= 0.) {
    signFrame = floor(signSeed / 256.);
    signH = fract(sin(signSeed * vec4(12.9898, 78.233, 37.719, 4.581) + vec4(1.3, 4.1, 2.7, 7.9)) * 43758.5453);
    signG = fract(sin(signSeed * vec4(53.37, 19.79, 43.13, 23.91) + vec4(3.1, .7, 5.3, 2.2)) * 43758.5453);
    // Metres from the first corner and from the nearest edges; the size of
    // a pixel on the face, for fading what is finer.
    signM = signP * signS;
    signD = min(signM, signS - signM);
    signE = min(signD.x, signD.y);
    signPx = max(max(fwidth(signM.x), fwidth(signM.y)), 1e-4);
    signBox = signK == 0. || signK == 1. || signK == 6.;
    signRimW = signK < 1.5 ? .03 + .016 * signH.w : signK == 6. ? .012 : 0.;
    signRim = signRimW > 0. ? 1. - smoothstep(signRimW - .5 * signPx, signRimW + .5 * signPx, signE) : 0.;
    signRimC = signFrame < .5 ? vec3(.46, .47, .48) : signFrame < 1.5 ? vec3(.74, .73, .69) : signFrame < 2.5 ? vec3(.026) : vec3(.075, .05, .032);
    // Tubes along the long side, about 25 cm apart, or LED modules closer.
    signAcross = signS.x > signS.y;
    signLed = step(.68, signG.y);
    float span = signAcross ? signS.y : signS.x;
    float cc = signAcross ? signP.y : signP.x;
    signN = max(1., floor(span / mix(.25, .12, signLed) + .5));
    float t = (fract(cc * signN) - .5) * span / signN;
    float sg = mix(.055, .04, signLed);
    signTube = mix(.4, exp(-t * t / (2. * sg * sg)), clamp(span / signN / signPx / 4. - .25, 0., 1.));
    // Neon: the tubes are the lettering (the picture's alpha), the board is
    // opaque and black, and the halo reads the lettering a few mip levels up.
    signNeonC = signH.z < .22 ? vec3(1., .1, .42) : signH.z < .42 ? vec3(.12, .42, 1.) : signH.z < .58 ? vec3(.18, 1., .32) : signH.z < .78 ? vec3(1., .42, .06) : signH.z < .9 ? vec3(1., .08, .05) : vec3(1., .82, .62);
    #ifdef USE_MAP
    if (signK == 7.) {
      vec2 ts = vec2(textureSize(map, 0));
      float lod = max(3.2, log2(max(length(dFdx(vMapUv) * ts), length(dFdy(vMapUv) * ts))) + 1.5);
      signNeon = smoothstep(.35, .65, diffuseColor.a) * smoothstep(.15, .45, dot(diffuseColor.rgb, vec3(.3, .59, .11)));
      signHalo = textureLod(map, vMapUv, lod).a;
      diffuseColor.a = 1.;
    }
    #endif
  }
  if (signK >= 0.) {
    vec3 c = diffuseColor.rgb;
    if (signK == 1.) c = vec3(.74, .73, .69);
    if (signK == 7.) c = mix(vec3(.02), mix(signNeonC, vec3(1.), .5) * .5, signNeon);
    float foot = 1. - smoothstep(0., .12 + .2 * signH.z, signM.y);
    float sx = signM.x / .03;
    float streak = pow(fract(sin(floor(sx) * 78.233 + signSeed * .371) * 4375.85), 5.) * exp(-(signS.y - signM.y) / (.15 + .5 * signH.w));
    streak = mix(streak, .06 * exp(-(signS.y - signM.y) / (.15 + .5 * signH.w)), clamp(fwidth(sx) - .3, 0., 1.));
    float dirt = signH.z * signH.z;
    float fine = clamp(.012 / signPx - .5, 0., 1.);
    if (signK == 3.) {
      // A metal back, galvanised or painted as the frame: panel seams, vent
      // slots near the top and foot, rust run down from the bolts.
      vec3 m = signH.w < .5 ? vec3(.3, .31, .32) : max(signRimC, vec3(.06));
      float seam = abs(fract(signM.x / .6 + .5) - .5) * .6;
      float vy = min(abs(signM.y - .1), abs(signS.y - .1 - signM.y));
      float vx = abs(fract(signM.x / .15) - .5) * .15;
      float vent = (1. - smoothstep(.01, .01 + signPx, vy)) * (1. - smoothstep(.045, .045 + signPx, vx)) * step(.12, signD.x);
      m *= 1. - fine * (.8 * vent + .45 * (1. - smoothstep(.003, .003 + signPx, seam))) - (1. - fine) * .08;
      float bolt = abs(fract(signM.x / .3 + .5) - .5) * .3;
      float rust = (1. - smoothstep(.002, .012, bolt)) * exp(-(signS.y - signM.y) / .3) * step(.35, signH.z);
      rust = mix(.05 * step(.35, signH.z) * exp(-(signS.y - signM.y) / .3), rust, fine);
      c = mix(m, vec3(.2, .09, .035), rust * .7) * (1. - .45 * foot * dirt);
    } else if (signK == 5.) {
      c = c * .1 + .018;
    } else if (signK == 7.) {
      c *= 1. - .4 * foot * dirt;
    } else {
      // Sun fades the reds and yellows toward a chalky pale, the acrylic
      // yellows, dirt gathers.
      float luma = dot(c, vec3(.3, .59, .11));
      float warm = clamp((c.r - c.b) * 2., 0., 1.);
      float fade = signH.x * signH.x * (signK == 2. ? .9 : .6);
      c = mix(c, mix(vec3(luma), vec3(.78, .72, .64), .45) * 1.08, fade * warm);
      if (signBox) c *= mix(vec3(1.), vec3(1., .93, .78), signH.y * .3) * (.965 + .07 * signTube);
      c *= 1. - dirt * (.5 * foot + .4 * streak);
      // The face sits back in its frame: a shadow line inside the rim.
      if (signRimW > 0.) c *= 1. - .35 * fine * (1. - smoothstep(signRimW, signRimW + .01 + signPx, signE));
      // The frame, worn bright at its outer edge where painted, grimy below.
      vec3 rim = signRimC * (1. + .6 * (1. - smoothstep(0., .006 + signPx, signE)) * step(.5, signFrame)) * (1. - .4 * foot * dirt);
      c = mix(c, rim, signRim);
    }
    diffuseColor.rgb = c;
  }
`,
  // After the normal: the frame's rounded edge.
  normal: `
  if (signRim > 0. && signRimW > .02) {
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 s0 = dFdx(signP), s1 = dFdy(signP);
    {
      vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
      vec3 o = signD.x < signD.y ? (q1p * s0.x + q0p * s1.x) * sign(signP.x - .5) : (q1p * s0.y + q0p * s1.y) * sign(signP.y - .5);
      float ol = length(o);
      if (ol > 0.) {
        float a = 1.25 * clamp(1. - signE / signRimW, 0., 1.);
        normal = normalize(normal * cos(a) + o / ol * sin(a));
      }
    }
  }
`,
  // Before the lights: how each face glows.
  emissive: `
  if (signK >= 0.) {
    float lit = signG.x < (signK == 1. ? .55 : .08) ? .03 : .7 + .65 * signH.y;
    vec3 tint = signG.w < .35 ? vec3(1.1, .96, .78) : signG.w < .7 ? vec3(1.) : vec3(.8, .95, 1.2);
    if (signBox) {
      float cc = signAcross ? signP.y : signP.x;
      float ends = signAcross ? signD.x : signD.y;
      float glow = mix(.66, .9, signLed) + mix(.52, .15, signLed) * signTube;
      if (signH.w < .14 && signN > 1. && floor(cc * signN) == floor(signG.z * signN)) glow *= .42;
      glow *= .55 + .45 * smoothstep(signRimW, signRimW + .15, ends);
      glow *= .7 + .3 * smoothstep(signRimW, signRimW + .1, signE);
      glow *= (1. - signRim) * 1.15;
      vec3 e = signK == 1. ? emissive * vec3(.82, .82, .78) : totalEmissiveRadiance;
      totalEmissiveRadiance = e * glow * lit * tint;
    } else if (signK == 4.) totalEmissiveRadiance *= lit * tint * 1.1;
    else if (signK == 7.) totalEmissiveRadiance = signNeonC * (signNeon * 2.8 + signHalo * .5) * emissive.g * step(.1, signG.x);
    else totalEmissiveRadiance *= signK == 2. ? .08 : 0.;
  }
`,
};
function signShader(shader) {
  const f = shader.fragmentShader;
  if (f.includes('signTube')) return;
  for (const anchor of ['#include <color_fragment>', '#include <normal_fragment_maps>', '#include <lights_lambert_fragment>'])
    if (f.split(anchor).length !== 2) return;
  shader.fragmentShader = f
    .replace('#include <color_fragment>', signGlsl.color)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + signGlsl.normal)
    .replace('#include <lights_lambert_fragment>', signGlsl.emissive + '#include <lights_lambert_fragment>');
}
// The lit shader that materials.js gives every material (lightShader), and
// whatever later layers wrap round it (wind.js), is followed by signShader,
// and the material compiles a program of its own. Each read hands out a
// wrapper of what was set by then, so wrapping it again cannot loop.
function signWrap(m, key) {
  if (!m || m.userData.signs) return;
  m.userData.signs = true;
  let inner = null,
    innerKey = null;
  Object.defineProperty(m, 'onBeforeCompile', {
    configurable: true,
    get: () => {
      const f = inner;
      return function (shader, renderer) {
        if (f) f.call(this, shader, renderer);
        signShader(shader);
      };
    },
    set: (fn) => (inner = fn),
  });
  Object.defineProperty(m, 'customProgramCacheKey', {
    configurable: true,
    get: () => {
      const f = innerKey;
      return function () {
        return 'signs:' + key + ':' + (f ? f.call(this) : '');
      };
    },
    set: (fn) => (innerKey = fn),
  });
}
// The vertical signs' texture array (layered() in materials.js).
function signLayers() {
  signWrap(materials.signvLayers, 'signvLayers');
}
