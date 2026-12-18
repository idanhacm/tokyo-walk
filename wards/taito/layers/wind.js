// Wind: a breeze from the south-south-east, with gusts that ride it across
// the ward at about 5 m/s, so neighbouring trees lean together and a gust is
// seen to pass along a row of them. Crowns, shrubs, tufts and hanging cloth
// move in their vertex shaders on life time (lifeTime in src/engine.js), so
// with life asleep, or "Moving people and traffic" off, they hold still, and
// nothing is moved on the CPU. The breeze rises over the first seconds of
// life, so until life first wakes everything stands as it was built. The sun's shadow map is not redrawn as things
// move, so trunks and limbs move least and shadows are looked up where
// things rest; the motion lives in the limb tips, the leaves and the hems.
//
// A vertex that moves carries four bytes in a 'wind' attribute, set beside
// its position (windSet) and gathered by combine() (windAttribute). Every
// batch of a key in windKeys gets the attribute, zero where nothing was
// marked, as a shader must never read an attribute that its mesh lacks.
// For trees (foliage, the crowns' inner masses and bark) the bytes are
//   x  the trunk's bend at that height (0 at the foot, 1 atop a big tree)
//   y  the tree's phase    z  the limb's phase
//   w  how freely the limb moves there (0 at the trunk, about 1 at its tips)
// and a leaf card also flutters by where it lies in its cell of the foliage
// sheet: the tip of each spray moves, its twig stays. For cloth they are
//   x  how freely it moves (0 where it hangs or is held, 1 at the free hem)
//   y  phase    z  kind (windKind)    w  its size in metres, halved
// The plain material has no texture, so laundry in it carries its marks in
// the texture coordinates instead (windLinen).
const windKeys = new Set(['foliage', 'crown', 'bark_willow_02', 'noren', 'frontAtlas', 'streetKit']),
  windKind = { curtain: 0.25, banner: 0.5, lantern: 0.75 };
// Sets the wind bytes of vertex k of batch g, padding what lies before it.
function windSet(g, k, a, b, c, d) {
  const w = g.w || (g.w = []);
  while (w.length < k * 4) w.push(0);
  w[k * 4] = a;
  w[k * 4 + 1] = b;
  w[k * 4 + 2] = c;
  w[k * 4 + 3] = d;
}
// A phase from 0 to 1 for a thing at local (x, z) in the current frame, the
// same each visit, so neighbours do not swing in step.
function windPhase(x, z, salt = 0) {
  const [u, v] = world(x, z);
  return Math.abs(Math.sin(u * 12.9898 + v * 78.233 + salt * 3.7) * 43758.5453) % 1;
}
// Marks vertices from of batch g to its end with mark(x, y, z) → four bytes.
function windMarkFrom(g, from, mark) {
  for (let k = from, n = g.p.length / 3; k < n; k++) windSet(g, k, ...mark(g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2]));
}
// Hooked into combine(): the attribute of one batch, and the wind shader on
// its material. The first call patches every wind material there is, so
// they compile once, with the rest of the first view.
let windReady = false;
function windAttribute(g, b, key) {
  if (!windReady) {
    windReady = true;
    for (const k of windKeys) windMaterial(k);
    windMaterial('plain');
  }
  if (!windKeys.has(key)) return;
  windMaterial(key);
  const n = b.vertices ?? b.p.length / 3,
    out = new Uint8Array(n * 4),
    w = b.w || [];
  for (let i = 0, l = Math.min(w.length, n * 4); i < l; i++) if (w[i] > 0) out[i] = Math.round(Math.min(1, w[i]) * 255);
  g.setAttribute('wind', new T.BufferAttribute(out, 4, true));
}
function windMaterial(key) {
  const m = materials[key];
  if (!m || m.userData.wind) return;
  m.userData.wind = true;
  const before = m.onBeforeCompile,
    cache = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    windShader(shader, key);
  };
  m.customProgramCacheKey = function () {
    return cache.call(this) + '+wind-' + key;
  };
  m.needsUpdate = true;
}
// The breeze, its gusts and how each kind of thing answers them. windGust is
// 0 in a lull and 1 in a gust: fronts some 57 m apart, bent and broken up
// across the wind, that travel with it, so one comes by every 10 to 30 s.
const windGlsl = `
uniform float windTime;
const vec2 windDir = vec2(-.342, -.94);
const vec3 windAlong = vec3(-.342, 0., -.94), windAcross = vec3(.94, 0., -.342);
// A smoothed triangle wave in place of sin(x), at a fraction of its cost in
// the many vertices of the crowns.
float windWave(float x) {
  x = abs(fract(x * .159155 + .75) * 2. - 1.);
  return x * x * (6. - 4. * x) - 1.;
}
float windGust(vec2 p, float t) {
  float s = dot(p, windDir) - 5.2 * t, c = dot(p, windAcross.xz);
  float g = windWave(s * .11 + c * .021) + .7 * windWave(s * .043 - c * .029 + 2.1) + .45 * windWave(c * .083 + s * .019 - t * .13);
  return smoothstep(-.6, 1.9, g);
}
// Trees: the trunk leans with each gust and sways slowly at its own period,
// limbs nod and swing faster, and close by (near, from 1 to 0) the sprays
// flutter from their twigs, which also turns them to and from the light.
float windSilver;
vec3 windTree(vec3 p, vec4 a, float tip, float t, float near, inout vec3 n) {
  float G = windGust(p.xz, t), W = .35 + .65 * G, tp = 6.2832 * a.y, bp = 6.2832 * a.z,
    la = windWave(t * 3.9 + bp), lc = windWave(t * 3.1 + bp * 1.9);
  vec3 d = a.x * (windAlong * (.12 * G + .05 * W * windWave(t * 1.7 + tp)) + windAcross * (.035 * W * windWave(t * 1.23 + tp * 1.7)));
  d += a.w * W * (windAlong * (.04 * G + .055 * la) + windAcross * (.045 * lc) + vec3(0., .03 * la * lc, 0.));
  // A gust turns up the paler undersides of the leaves out on the limbs.
  windSilver = G * G * min(1., a.w * 1.5);
  if (near > 0.) {
    float f = t * 15. + dot(p, vec3(1.9, 1.3, 1.7)) + bp, fs = windWave(f), fc = windWave(f * 1.27 + 3.5),
      leafy = min(1., a.w * 3.) * (.3 + .7 * W) * near;
    d += tip * leafy * .025 * vec3(fs, fc, fs * fc * 1.6);
    n = normalize(n + (.3 + .7 * tip) * leafy * .22 * vec3(fc, fs, -fc));
  }
  return d;
}
// Cloth: a lantern swings on its cord; a banner flutters in waves that run
// out from its pole; a curtain is pushed by the wind through it, swings and
// ripples along its hem. n is the cloth's face, whichever way it points; it
// tilts with the waves and the swing, so the cloth's shading moves too.
vec3 windCloth(vec3 p, vec4 a, float t, inout vec3 n) {
  float G = windGust(p.xz, t), W = .3 + .7 * G, ph = 6.2832 * a.y, k = floor(a.z * 4. + .5), size = a.w * 2.;
  if (k > 2.5) return (windAlong * (.05 * G + .045 * W * sin(t * 4.6 + ph)) + windAcross * (.035 * W * sin(t * 3.7 + ph * 1.7))) * a.x * size;
  vec3 N = vec3(n.x, 0., n.z);
  float l = length(N);
  N = l > .01 ? N / l : windAlong;
  vec3 T = vec3(-N.z, 0., N.x);
  float along = dot(p.xz, T.xz), push = dot(windAlong, N), reach = a.x * size;
  if (k > 1.5) {
    float wave = t * 9.4 + along * 11. + ph, wave2 = wave * 1.5 - p.y * 6., amp = .06 * W * reach;
    n = normalize(n - T * amp * 11. * (cos(wave) + .6 * cos(wave2)) + vec3(0., amp * 2.4 * cos(wave2), 0.));
    return N * (amp * (sin(wave) + .4 * sin(wave2)) + .05 * push * G * reach) + T * .015 * W * reach * cos(wave);
  }
  float swing = .6 * sin(t * 2.4 + ph) + .4 * sin(t * 3.9 + ph * 1.6 + along * 2.),
    ripple = t * 6.3 - along * 6. + ph,
    hem = reach * (.12 * push * G + .08 * W * swing + .03 * W * sin(ripple));
  n = normalize(n + vec3(0., 1.3 * hem / max(.1, size), 0.) + T * reach * W * (.18 * cos(ripple) - .064 * cos(t * 3.9 + ph * 1.6 + along * 2.)));
  return N * hem + T * reach * (.06 * dot(windAlong, T) * G + .04 * W * sin(t * 1.9 + ph));
}
`;
function windShader(shader, key) {
  shader.uniforms.windTime = lifeTime;
  const tree = key === 'foliage' || key === 'crown' || key === 'bark_willow_02',
    plain = key === 'plain';
  // A leaf card's tip, from its place in its cell of the foliage sheet; the
  // clipped azalea cell does not flutter and the pine needles little.
  const tip =
    key === 'foliage'
      ? `float windCx = floor(uv.x * 4.), windCy = floor(min(uv.y, .999) * 2.);
    float windTip = (windCy > .5 && windCx > .5 && windCx < 1.5) ? 0. : (1. - fract(uv.y * 2.)) * (windCy > .5 && windCx < .5 ? .4 : 1.);`
      : 'float windTip = 0.;';
  // Only marked vertices pay for the wind; the rest skip it at one test.
  const marked = tree ? 'wind.x + wind.w > 0.' : plain ? 'uv.x < -9000.' : 'wind.z > 0.';
  const body = tree
    ? `${tip}
    windShift = windTree(windRest, wind, windTip, windTime, ${key === 'foliage' ? '1. - smoothstep(30., 45., windFar)' : '0.'}, objectNormal) * windNear;
    ${key === 'foliage' ? 'vColor.rgb *= 1. + vec3(.1, .1, .14) * windSilver * windNear;' : ''}`
    : plain
      ? `windShift = windCloth(windRest, vec4(uv.x + 10000., uv.y, ${windKind.curtain}, .25), windTime, objectNormal) * windNear;`
      : 'windShift = windCloth(windRest, wind, windTime, objectNormal) * windNear;';
  // The sun's shadow is looked up where the vertex rests (worldPosition less
  // the shift, which is in world space as the batches are).
  shader.vertexShader =
    (plain ? '' : 'attribute vec4 wind;\n') +
    windGlsl +
    shader.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
    vec3 windShift = vec3(0.);
    if (${marked}) {
    vec3 windRest = (modelMatrix * vec4(position, 1.)).xyz;
    float windFar = distance(windRest, cameraPosition), windNear = (1. - smoothstep(60., 90., windFar)) * min(1., windTime * .4);
    if (windNear > 0.) {
    ${body}
    }
    }`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n    transformed += windShift;')
      .replace(
        '#include <shadowmap_vertex>',
        `#if defined( USE_SHADOWMAP ) || NUM_SPOT_LIGHT_COORDS > 0
    {
    vec4 windWorld = vec4(worldPosition.xyz - windShift, 1.);
    vec4 worldPosition = windWorld;
    #include <shadowmap_vertex>
    }
    #else
    #include <shadowmap_vertex>
    #endif`,
      );
}
// Places where something sways, so that life draws frames only while one of
// them is in view: [x, y, z, radius, reach] in cells of 32 m.
const windSpots = new Map(),
  windSeen = new Set();
function windSpot(x, y, z, r, reach = 90) {
  const key = Math.round(x * 2) + ',' + Math.round(z * 2) + ',' + Math.round(y);
  if (windSeen.has(key)) return;
  windSeen.add(key);
  const id = hash(x, z, 32);
  if (!windSpots.has(id)) windSpots.set(id, []);
  windSpots.get(id).push([x, y, z, r, reach]);
}
const windView = { frustum: new T.Frustum(), matrix: new T.Matrix4(), sphere: new T.Sphere(), last: new Float64Array(17), seen: false };
// Whether anything that sways is in view, from the camera as last drawn. A
// view that has not changed keeps its answer.
function windInView() {
  const v = windView,
    e = camera.matrixWorld.elements;
  let same = v.last[16] === camera.projectionMatrix.elements[0];
  for (let i = 0; i < 16; i++) if (v.last[i] !== e[i]) same = false;
  if (same) return v.seen;
  for (let i = 0; i < 16; i++) v.last[i] = e[i];
  v.last[16] = camera.projectionMatrix.elements[0];
  v.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  v.frustum.setFromProjectionMatrix(v.matrix);
  const x = e[12],
    z = e[14],
    cx = Math.floor(x / 32),
    cz = Math.floor(z / 32);
  v.seen = false;
  for (let i = cx - 3; i <= cx + 3 && !v.seen; i++)
    for (let j = cz - 3; j <= cz + 3 && !v.seen; j++) {
      const spots = windSpots.get(i * 10000 + j);
      if (!spots) continue;
      for (let k = 0; k < spots.length; k++) {
        const [sx, sy, sz, r, reach] = spots[k];
        if (Math.hypot(sx - x, sz - z) > reach + r) continue;
        v.sphere.center.set(sx, sy, sz);
        v.sphere.radius = r;
        if (v.frustum.intersectsSphere(v.sphere)) {
          v.seen = true;
          break;
        }
      }
    }
  return v.seen;
}
lifeMovers.push({ move: windInView });
// A sheet of cloth in the current frame, cols × rows cells: corner o and its
// edges across and down as local [x, y, z] offsets, the texture rectangle
// [u, v] at the top left and [u, v] at the bottom right, and mark(u, v) for
// the wind bytes of each vertex (u across, v down, both 0 to 1). shape(u, v)
// may add a local offset, such as a fold or a lean. Like quad(), it faces
// the side from which across runs to the right and down runs down.
function windSheet(key, o, across, down, cols, rows, uv, tint, mark, shape) {
  const g = buf(key),
    col = color(tint);
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        v = j / rows,
        s = shape ? shape(u, v) : [0, 0, 0],
        k = g.p.length / 3;
      g.p.push(...pos(o[0] + across[0] * u + down[0] * v + s[0], o[1] + across[1] * u + down[1] * v + s[1], o[2] + across[2] * u + down[2] * v + s[2]));
      g.c.push(col.r, col.g, col.b);
      g.u.push(uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v);
      windSet(g, k, ...mark(u, v));
      if (i && j) g.i.push(k - cols - 2, k, k - cols - 1, k - cols - 2, k - 1, k);
    }
}
// A garment hanging from a pole in the plain material, centred on x with its
// hem at y, h tall and w wide, facing local +z. Its hem swings; the two hem
// corners are a little out of step, so it turns as it swings.
function windLinen(x, y, z, w, h, tint, phase) {
  const g = buf('plain'),
    col = color(tint),
    n = g.p.length / 3;
  for (const [a, b, free, lag] of [
    [-1, 0, 1, 0],
    [1, 0, 0.92, 0.06],
    [1, 1, 0, 0],
    [-1, 1, 0, 0],
  ]) {
    g.p.push(...pos(x + (a * w) / 2, y + b * h, z));
    g.c.push(col.r, col.g, col.b);
    g.u.push(-10000 + free, (phase + lag) % 1);
  }
  g.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
}
// A strip of cloth in the plain material hung by its top edge, such as the
// valance along a tarp: centred on x with its hem at y, w wide and h tall,
// facing local +z. Its hem ripples, half as freely as a curtain's.
function windValance(x, y, z, w, h, tint, phase) {
  const g = buf('plain'),
    col = color(tint),
    n = g.p.length / 3,
    cols = Math.max(2, Math.round(w / 0.4));
  for (let i = 0; i <= cols; i++)
    for (const [b, free] of [
      [0, 0.5],
      [1, 0],
    ]) {
      g.p.push(...pos(x + w * (i / cols - 0.5), y + b * h, z));
      g.c.push(col.r, col.g, col.b);
      g.u.push(-10000 + free, phase);
    }
  for (let k = n; k < n + cols * 2; k += 2) g.i.push(k, k + 2, k + 3, k, k + 3, k + 1);
}
