// Volumetric clouds.
//
// Cumulus stand in a layer from 1.45 km up to at most 4.4 km as a field of
// density that is marched along each view. A weather map made once at load
// for the day's kind of sky (CLOUD_DAYS: fair cumulus, altocumulus and
// cirrus, broken stratocumulus or cirrus) and tiled every 20 km says where
// clouds stand (a distance field of their footprints, gathered in streets
// along the wind), how tall each turret grows (under a ceiling that follows
// the season: shallow humilis and mediocris in winter, towers in summer)
// and where thinner layers drift; tileable 3D noise drawn on the GPU at load
// shapes them. Each cumulus stands on a base at the condensation level that
// sags and lifts a few tens of metres, with steep sides that curl under into
// it below and round over into the domed tops of its turrets above, and
// balls of three sizes raise domes on domes over its skin, with crevices
// between: a cauliflower, never a point. Its water grows with height above
// the base, so the foot is thin and translucent and the domes on top dense.
// The smallest billows come only where they span a few pixels, and the tops
// are crisp. The march takes coarse steps until it meets a cloud, then short
// steps of about the same size on screen at any distance. Every step is lit
// by the sun, dimmed by the cloud on the way to it (Beer-Lambert; the first
// steps toward the sun see the domes, so each shades the next, and the last
// runs on to the tops), scattered once with the droplets' forward peak (the
// silver lining of an edge between the eye and the sun) and again in weaker,
// nearly even octaves for light scattered many times, the last of which
// fades as one over the depth, as diffused light does: a sunlit face is
// white, a cloud seen toward the sun grey with a bright rim, and a base grey
// by the depth of cloud above it. The sky lights the clouds from above, less
// on the sides and under a dome, and the ground (the city at night) from
// below, and the haze takes the distant ones into the horizon. A thin layer
// of altocumulus cells floats higher up in patches, and the cirrus have a
// map of their own (cloudCirrusMap). The clouds shade the city too: see
// cloudShade.
// The clouds settle into an image at half resolution, made before the main
// view: each frame marches one pixel of every block of two by two, in turn
// and shifted a little each round, and the rest comes from the frames before.
// The clouds are far enough away that only turning the head moves them across
// the screen, so the old image is turned with the view (rotation only) and
// the new samples are averaged in. The sky pass at full resolution lays it
// over the clear sky. When
// the view comes to rest the clouds ask for a few more frames to settle, then
// drawing stops. Captures that keep no history (the prefiltered environment
// made at load, the water's reflection) march the clouds in the sky shader
// itself, with fewer steps.

// Heights in metres: the base of the cumulus, the highest any top may reach,
// and the thin layer of altocumulus.
const CLOUD_BASE = 1450,
  CLOUD_TOP = 4400,
  CLOUD_MID = 5600,
  // The side of the weather map's tile.
  CLOUD_WEATHER = 20480;
// Extra frames a resting view may draw while the clouds settle.
const CLOUD_SETTLE = 24;
const cloudUniforms = {
  cloudShape: { value: null },
  cloudDetail: { value: null },
  cloudWeather: { value: null },
  // The cirrus (cloudCirrusMap).
  cloudCirrus: { value: null },
  // Drift of the whole field with the wind, in metres. It starts where the
  // stops stand in sunshine by day and at golden hour, with cloud shadows on
  // other streets (cloudPlace).
  cloudOffset: { value: new T.Vector3(6400, 0, 16640) },
  // Sunlight on the clouds, and the haze per metre at the ground for their
  // aerial perspective.
  cloudSun: { value: new T.Vector4() },
  // Light from the sky above, and the haze's height scale.
  cloudSky: { value: new T.Vector4() },
  // Light from the ground below (the city at night), and the share of the
  // altocumulus layer.
  cloudGround: { value: new T.Vector4() },
  // Extinction per metre of the densest cloud, the cover (kept for the sky's
  // table of lights; the weather map holds it now), the strength of the
  // light scattered many times, and of the powdery darkening at the edges.
  cloudLook: { value: new T.Vector4(0.1, 1, 1, 0.5) },
  // How high the domes stand on the cumulus (lower on days of
  // stratocumulus, whose cells spread flat), and the altitude of the day's
  // highest top, where the march ends (set by cloudWeather).
  cloudForm: { value: new T.Vector4(1, CLOUD_TOP, 0, 0) },
  // Steps along the view and toward the sun, for the direct march in the sky
  // shader (reflections and the environment).
  cloudSteps: { value: new T.Vector4(16, 3, 0, 0) },
  // The angle a pixel of the march spans, in radians (0 keeps every detail).
  cloudPixel: { value: 0 },
  // The settled clouds at half resolution, and one over the size of the view
  // being drawn, for the sky pass to find its pixel in them.
  cloudImage: { value: null },
  cloudScreen: { value: new T.Vector4(1, 1, 1, 0) },
  // For captures without history (the water's reflection): the main view's
  // rotation-only view-projection when its settled image was made, and
  // whether that image may stand in for a march (x) with one over the
  // stored light's scale (y).
  cloudReuseView: { value: new T.Matrix4() },
  cloudReuse: { value: new T.Vector4() },
};
const cloudState = {
  ready: false,
  // Whether the settled image shows this light and place (cloudReset).
  valid: false,
  march: null,
  history: [],
  front: 0,
  frames: 0,
  calm: 0,
  // The rotation-only view-projection of the last march, its inverse, and the
  // one before, for reprojection.
  view: new T.Matrix4(),
  inverse: new T.Matrix4(),
  previous: new T.Matrix4(),
  eye: new T.Vector3(),
  rotation: new T.Matrix4(),
  quaternion: new T.Quaternion(),
  // Frames still wanted while the view rests, the pace of frames drawn back to
  // back, and when the last frame asked.
  wanted: 0,
  pace: 0,
  // The angle a pixel of the settled image spans.
  pixel: 0,
  asked: 0,
  drawn: 0,
  viewport: new T.Vector4(),
  size: new T.Vector2(),
  // This frame's pixel in each block of two by two of the settled image, and
  // one over that image's size.
  grid: new T.Vector4(),
  stride: { value: 2 },
  // The street's mask (cloudHideShader), and whether the last frame drew
  // the view with Rich effects (its depth is then still in their target),
  // with the share of the target it drew.
  hide: null,
  hidePass: null,
  depthOk: false,
  depthFrom: new T.Vector2(),
  scene: new T.Scene(),
  camera: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
};

// GLSL for the cloud field, shared by the march pass and the sky shader's
// direct march. Needs hazeSun from the sky's uniforms and skyClear().
const cloudGlsl = `
uniform highp sampler3D cloudShape, cloudDetail;
uniform sampler2D cloudWeather, cloudCirrus;
uniform vec3 cloudOffset;
uniform vec4 cloudSun, cloudSky, cloudGround, cloudLook, cloudForm;
uniform float cloudPixel;
#define CLOUD_RE 6371000.
#define CLOUD_BASE ${CLOUD_BASE}.
#define CLOUD_TOP ${CLOUD_TOP}.
#define CLOUD_MID ${CLOUD_MID}.
// How far the base of a cumulus sags below or lifts above the condensation
// level, in metres.
#define CLOUD_SAG 30.
// The tint of the light from below at golden hour.
#define CLOUD_DUSK vec3(1.3, .84, 1.22)
// Tiles per metre: the body noise, the erosion noise and the weather map.
#define CLOUD_SHAPE ${1 / 2400}
#define CLOUD_DETAIL ${1 / 680}
#define CLOUD_MAP ${1 / CLOUD_WEATHER}
// Distance along a view from height h to altitude H over the curved earth:
// the altitude at distance t is h + dy t + k t².
float cloudReach(float H, float h, float dy, float k) {
  float rise = H - h;
  return 2. * rise / (dy + sqrt(max(dy * dy + 4. * k * rise, 1e-12)));
}
// Henyey-Greenstein phase, normalized so that even scattering is 1.
float cloudPhase(float mu, float g) {
  float k = 1. + g * g - 2. * g * mu;
  return (1. - g * g) / (k * sqrt(k));
}
// The weather at a point: how far inside the footprint of a cumulus (r), the
// height of its turrets (g), altocumulus (b).
vec4 cloudMap(vec2 xz) {
  vec4 w=textureLod(cloudWeather, xz * CLOUD_MAP, 0.);
  // Slowly close or part the high cloud layer above the seeded cumulus.
  // A map generated under a grey sky already has a continuous sheet.
  w.b=mix(w.b,cloudForm.z>0. ? .91+.09*w.r : .035*w.r,abs(cloudForm.z));
  return w;
}
// How far a cumulus rises above the base where the weather is w, in metres:
// the tops of its turrets, highest over its towers.
float cloudTall(vec4 w) {
  return w.g * w.g * 3200.;
}
// How far inside the footprint of a cumulus, in metres (below 0 outside).
float cloudInside(vec4 w) {
  return (w.r - .3) * 1000.;
}
// Whether q (height y above the base) may lie in or near a cumulus.
bool cloudNear(vec4 w, float y, float tall) {
  return w.r > .16 && y < tall + 150.;
}
// The larger of a and b, the corner where they meet rounded over k.
float cloudSmax(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return max(a, b) + h * h * k * .25;
}
// The cumulus at q (east, altitude, south in metres) in weather w as a
// distance to its surface in metres, below 0 inside. Each cloud stands on a
// base at the condensation level, with steep sides along its footprint that
// round over into the domed tops of its turrets. Balls of 300 metres (on
// all but the shallowest clouds), 150 and 75 metres raise domes on that
// skin, down to the foot of the sides, so every turret is a pile of domes
// with smaller domes on them and crevices between, the sides bulge and the
// lowest domes scallop the edge of the base. The base is level
// across the sky but not a cut: it sags and lifts by a few tens of metres
// in broad billows, and the sides curl under into it over a good part of
// the cloud's depth, so no straight edge parts the sides from the base.
// cloudLow keeps the height above that ragged base for cloudDensity.
float cloudLow = 0.;
float cloudCore(vec3 q, vec4 w, float tall) {
  float y = q.y - CLOUD_BASE;
  float d = cloudSmax(-cloudInside(w), y - tall, clamp(.7 * tall, 40., 500.)), big = smoothstep(150., 800., tall);
  cloudLow = y;
  if (d > 95. + 140. * big || y < -CLOUD_SAG - 20.) return max(d, 30.);
  vec4 n = textureLod(cloudShape, q * CLOUD_SHAPE, 0.);
  // The domes stand out on the upper part of a cloud, and the deeper the
  // cloud the bigger they grow: a shallow heap is gently lumpy, not a pile
  // of balls, and down the sides they flatten into a skin that frays.
  float lift = mix(.4, 1., smoothstep(0., max(.65 * tall, 60.), y)), deep = mix(.45, 1.2, smoothstep(120., 700., tall));
  d += lift * cloudForm.x * (big * (85. - 225. * n.g) + deep * (40. - 112. * n.b) + .4 * (20. - 56. * n.a));
  float base = (n.r - .5) * 2. * CLOUD_SAG;
  cloudLow = y - base;
  return cloudSmax(d, base - y, clamp(.35 * tall, 30., 150.));
}
// The footprint of a pixel in metres where the fine march samples (set by
// cloudTrace), for the level of detail of the smallest billows.
float cloudFoot = 0.;
// How much water a cumulus holds at height y above its ragged base, 0 to 1:
// it condenses at the base and grows with height, so the lowest tens of
// metres are thin, the lower sides softer and the domes on top densest. A
// cloud seen from below shows a translucent floor, not a slab, and light
// reaches into its foot from the sides.
float cloudWater(float y, float tall) {
  return smoothstep(-15., clamp(.3 * tall, 40., 170.), y) * mix(.5, 1., smoothstep(0., max(.75 * tall, 120.), y));
}
// Density of cumulus at q in weather w, 0 to 1. fine adds the smallest
// billows (85 and 42 m domes) on the skin, each scale only where it spans a
// few pixels: finer ones would stipple the cloud. The density rises within
// a few tens of metres of the surface: cumulus have crisp tops; the fine
// billows also wear the edges thin where the erosion noise is high, so
// they fray. bulk asks instead for the cloud's bulk, soft at the edges,
// for the long steps toward the sun: a long step that point-sampled a crisp
// edge would light the cloud in contours.
float cloudDensity(vec3 q, vec4 w, float tall, bool fine, bool bulk) {
  float d = cloudCore(q, w, tall), wet = cloudWater(cloudLow, tall);
  if (bulk) return clamp(.25 - d / 160., 0., 1.) * wet;
  // Crisp over the growing tops, softer down the sides, where the cloud
  // evaporates into the dry air round it.
  float edge = mix(38., 22., smoothstep(.3, .75, cloudLow / max(tall, 60.)));
  if (fine) {
    if (d > 40.) return 0.;
    vec2 keep = 1. - smoothstep(vec2(14., 7.), vec2(28., 14.), vec2(cloudFoot));
    if (keep.x > 0. && d > -46.) {
      vec4 b = textureLod(cloudDetail, q * CLOUD_DETAIL, 0.);
      // As many on the base as on the sides: it is ragged, not smooth.
      d += keep.x * (16. - 42. * b.b) + keep.y * (8. - 21. * b.a);
      // Wisps: where the billows run high the skin thins over a longer
      // reach, lower on the cloud more than on its crisp top.
      edge += keep.x * 56. * b.r * b.r * (1.3 - wet);
    }
  }
  return clamp(-d / edge, 0., 1.) * wet;
}
// Optical depth toward the sun from q. The first steps, 30 and 100 metres
// long, see the crisp heaps, so each heap shades the next (with three steps,
// the march's front samples, the first sees the smallest billows too, so
// every lump has a shaded side); the last runs on
// through the cloud's bulk to the height of its tops, so a base under a deep
// cloud is darker than one under a thin cloud or near a sunlit side, and
// bases are shaded by the thickness above them rather than all alike.
// jitter (.35 to .65) shifts the samples within their steps, a different
// way for each sample the settled image averages. The first step, a few
// metres off, keeps q's weather wq. With two steps the last starts after
// the first.
float cloudSunDepth(vec3 q, vec4 wq, float tall, float steps, float jitter) {
  float rest = clamp((CLOUD_BASE + tall - q.y) / max(hazeSun.y, .1), 60., 2400.);
  float od = 0., at = 0.;
  for (int j = 0; j < 3; j++) {
    if (float(j) >= steps) break;
    bool last = float(j) >= steps - 1.;
    float len = j == 0 ? 30. : last ? max(rest - at, 60.) : 100.;
    vec3 p = q + hazeSun.xyz * (at + len * jitter);
    at += len;
    if (p.y > cloudForm.y) break;
    vec4 w = j == 0 ? wq : cloudMap(p.xz);
    float t = cloudTall(w);
    if (cloudNear(w, p.y - CLOUD_BASE, t)) od += cloudDensity(p, w, t, j == 0 && steps > 2.5, last && j > 0) * len;
  }
  return od * cloudLook.x;
}
// Optical depth straight up from q over about 250 m: how little of the open
// sky a point under a heap or deep in a crevice sees.
float cloudSkyDepth(vec3 q, vec4 w) {
  return cloudDensity(q + vec3(0., 90., 0.), w, cloudTall(w), false, true) * 250. * cloudLook.x;
}
// Light a point of cloud scatters toward the eye: sunlight through od of
// cloud, in octaves that each scatter more evenly and fade less with depth
// (light that has scattered many times), and the light of the sky above
// (through up of cloud) and the ground below.
// The phase of each octave toward the eye, for the view's angle to the sun:
// light scattered once keeps the droplets' strong forward peak (the silver
// lining of an edge between the eye and the sun) and a faint glory back
// toward the sun; light scattered many times has all but forgotten where it
// came from.
vec3 cloudPhases(float mu) {
  return vec3(mix(cloudPhase(mu, .85), cloudPhase(mu, -.2), .18), mix(cloudPhase(mu, .3), 1., .5), 1.);
}
vec3 cloudLight(float od, float up, vec3 phase, float hf) {
  // Light scattered many times builds up only inside the cloud: at its very
  // edge it is dimmer, which keeps a thin edge from glowing unless the sun
  // shines through it toward the eye.
  float built = 1. - cloudLook.w * exp(-1.5 * od), b = .8 * cloudLook.z;
  // The light that has diffused through the cloud falls off with its depth
  // far more slowly than any single beam (as one over the depth, not
  // exponentially): a thin heap glows grey-white underneath, a deep one is
  // dark, and the shade deepens smoothly toward a base's middle.
  float s = phase.x * exp(-od) + (b * phase.y * exp(-od * .25) + b * b * phase.z / (1. + od * (.16 + .0005 * od))) * built;
  // With the sun low and red (golden hour) the light under the clouds runs
  // pink: the sun's red bounced up from the city and the warm haze.
  float dusk = smoothstep(1.6, 2.6, cloudSun.r / max(cloudSun.b, 1e-4));
  float open = exp(-up * .06);
  // The open sky lights the tops; the sides and the base see less of it.
  vec3 sky = cloudSky.rgb * mix(.15, 1., open) * mix(.3, 1., smoothstep(0., .8, hf));
  vec3 ground = cloudGround.rgb * (1. - hf) * mix(vec3(1.), CLOUD_DUSK, dusk);
  return cloudSun.rgb * s + sky + ground;
}
// Clouds along the view d from the eye (east, height, south), with the step
// shifted by jitter (0 to 1): the light they send (premultiplied) and the
// share of what lies behind that shows through.
vec4 cloudTrace(vec3 eye, vec3 d, float jitter, float steps, float lightSteps) {
  if (d.y < -.01) return vec4(0., 0., 0., 1.);
  float h = max(abs(eye.y), 0.), k = (1. - d.y * d.y) / (2. * CLOUD_RE), mu = dot(d, hazeSun.xyz);
  float t0 = cloudReach(CLOUD_BASE - CLOUD_SAG - 10., h, d.y, k);
  if (t0 > 70000.) return vec4(0., 0., 0., 1.);
  float t1 = min(cloudReach(cloudForm.y, h, d.y, k), t0 + 30000.);
  vec3 phase = cloudPhases(mu);
  // Coarse steps cross the layer in about \`steps\` steps, testing only the
  // heaps; at the first sign of cloud the march backs up a step and walks in
  // with short steps, about the same size on screen at any distance, until
  // a coarse step's length has passed clear again.
  float coarse = (t1 - t0) / steps, t = t0 + coarse * jitter, T = 1., depth = 0., weight = 0., clear = 0.;
  bool fine = false;
  // A view that enters a cloud through its flat base walks in from the base
  // with short steps at once: the first coarse step could pass right through
  // the corner of a base seen almost edge-on, and the clouds' lower outlines
  // would come and go from frame to frame. Views that pass just beside a
  // cloud walk in too, so the two ways of marching meet outside the cloud,
  // where they cannot draw its contours across the base.
  float tb = t0 + 40. / max(d.y, .03);
  vec3 qb = vec3(eye.x + d.x * tb, h + (d.y + k * tb) * tb, eye.z + d.z * tb) + cloudOffset;
  vec4 wb = cloudMap(qb.xz);
  float tallb = cloudTall(wb);
  if (cloudNear(wb, qb.y - CLOUD_BASE, tallb) && cloudCore(qb, wb, tallb) < 60.) {
    fine = true;
    // Shifted like every other step: steps at the same heights in every
    // frame would lay the cloud in terraces.
    t = t0 - jitter * clamp(t0 * .0115, 16., coarse);
    clear = tb + coarse;
  }
  vec3 L = vec3(0.);
  for (int i = 0; i < 200; i++) {
    if (float(i) >= steps + 40. || t > t1 || T < .1) break;
    vec3 q = vec3(eye.x + d.x * t, h + (d.y + k * t) * t, eye.z + d.z * t) + cloudOffset;
    vec4 w = cloudMap(q.xz);
    float tall = cloudTall(w);
    bool inside = cloudNear(w, q.y - CLOUD_BASE, tall);
    if (!fine) {
      if (inside && cloudCore(q, w, tall) < 40.) {
        // Halve the step back twice to find where the heaps begin.
        fine = true;
        clear = t + coarse;
        float lo = t - coarse, hi = t;
        for (int b = 0; b < 2; b++) {
          float mid = .5 * (lo + hi);
          vec3 m = vec3(eye.x + d.x * mid, h + (d.y + k * mid) * mid, eye.z + d.z * mid) + cloudOffset;
          vec4 wm = cloudMap(m.xz);
          float tallm = cloudTall(wm);
          if (cloudNear(wm, m.y - CLOUD_BASE, tallm) && cloudCore(m, wm, tallm) < 40.) hi = mid;
          else lo = mid;
        }
        t = max(lo, t0);
      } else t += coarse;
      continue;
    }
    cloudFoot = t * cloudPixel;
    float dl = clamp(t * .0115, 16., coarse), dens = inside ? cloudDensity(q, w, tall, true, false) : 0.;
    if (dens > .002) {
      // Deeper samples, mostly hidden already, take a shorter march.
      bool front = T > .45;
      float hf = clamp((q.y - CLOUD_BASE) / max(tall, 60.), 0., 1.), od = cloudSunDepth(q, w, tall, front ? lightSteps : lightSteps - 1., .35 + .3 * fract(jitter + float(i) * .618034));
      float up = T > .7 && lightSteps > 2.5 ? cloudSkyDepth(q, w) : 20.;
      float pass = exp(-dens * cloudLook.x * dl), took = T * (1. - pass);
      L += took * cloudLight(od, up, phase, hf);
      depth += took * t;
      weight += took;
      T *= pass;
      clear = t + .45 * coarse;
    } else if (t > clear) fine = false;
    t += dl;
  }
  // A view that gave up behind the last tenth of the light lets what it saw
  // stand for the rest.
  if (T < .1) {
    L /= 1. - T;
    T = 0.;
  }
  // Aerial perspective: the haze between the eye and the clouds, thinner
  // with height (the same law as on the buildings), takes them toward the
  // clear sky behind (found only where some cloud needs it).
  vec3 sky = vec3(-1.);
  if (weight > 0.) {
    sky = skyClear(d);
    float far = depth / weight, rise = (h + (d.y + k * far) * far - h) / cloudSky.w;
    float shape = rise > 1e-3 ? (1. - exp(-rise)) / rise : 1.;
    float air = exp(-cloudSun.w * far * shape);
    L = L * air + sky * (1. - T) * (1. - air);
  }
  // Altocumulus: a thin sheet of small cells in patches, high above, behind
  // the cumulus.
  if (T > .01 && cloudGround.w > 0.) {
    float tm = cloudReach(CLOUD_MID, h, d.y, k);
    if (tm < 90000.) {
      vec2 xz = eye.xz + d.xz * tm + cloudOffset.xz;
      float sheet = cloudMap(xz).b * cloudGround.w;
      if (sheet > .01) {
        if (sky.r < 0.) sky = skyClear(d);
        // Rounded cells of a few hundred metres and smaller ones between
        // them, of every size between (the balls of the dome noise), which
        // far off blur into a veil rather than speckle.
        vec3 at = vec3(xz.x * .75, 140., xz.y) * (CLOUD_DETAIL * .45);
        vec4 cell = textureLod(cloudDetail, at, 0.);
        // Cells packed into a sheet with gaps where the patch is thick,
        // thinning to scattered smaller cells toward its edge: lone flecks
        // all over would read as popcorn. The billows run through each cell,
        // so none is a plain disc: they bulge, dent and merge into their
        // neighbours.
        float lumps = max(cell.g * (.45 + .75 * cell.r), cell.b * mix(.45, .95, cell.a)) * .8 + cell.r * .3;
        float body = smoothstep(-.05, .65, lumps - .62 + 1.1 * sheet);
        // The side of a cell toward the sun is lit, the far side shaded by
        // the cell itself.
        float toward = textureLod(cloudDetail, at + vec3(hazeSun.x, 0., hazeSun.z) * (.05 / max(length(hazeSun.xz), .1)), 0.).g;
        float shade = .4 * smoothstep(0., .7, toward - cell.g);
        body = mix(body, sheet * .45, smoothstep(5000., 30000., tm));
        float thick = body * sheet * 1.8 / max(d.y + .03, .03);
        float hide = 1. - exp(-thick);
        vec3 lit = cloudSun.rgb * (mix(cloudPhase(mu, .7), 1., .55) * exp(-body * 1.1 - shade * 1.2)) + cloudSky.rgb * 1.1;
        float air = exp(-cloudSun.w * tm * cloudSky.w / CLOUD_MID);
        L += T * hide * mix(sky, lit, air);
        T *= 1. - hide;
      }
    }
  }
  return vec4(L, T);
}`;

// Tileable noise for the cloud field, drawn one slice at a time into 3D
// textures on the GPU. The body texture holds billowed Perlin noise in red
// and domes of three sizes in green, blue and alpha; the detail texture
// holds coarser billows and three finer sizes of domes. Every lattice wraps
// at the tile, so the textures repeat seamlessly.
const cloudNoiseShader = `
uniform float layer, size, kind;
vec3 noiseHash(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
// Gradient noise on a lattice of period n.
float noiseGradient(vec3 x, float n) {
  vec3 i = floor(x), f = fract(x), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  float v[8];
  for (int c = 0; c < 8; c++) {
    vec3 o = vec3(c & 1, (c >> 1) & 1, c >> 2);
    v[c] = dot(noiseHash(mod(i + o, n)) * 2. - 1., f - o);
  }
  return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
// Domes: a ball in every cell of n across the tile, three tenths to two
// thirds of a cell in radius, and at x the half chord through the largest
// ball it lies in (0 outside every ball, 1 at the centre of the largest).
// Added to a cloud's surface it raises a round dome over each ball, and the
// gaps between the balls stay as crevices: Worley noise would raise cones.
// A ball's centre keeps .15 of a cell from its cell's sides, so only the
// eight cells nearest x can hold a ball that reaches it.
float noiseDomes(vec3 x, float n) {
  vec3 i = floor(x * n), f = fract(x * n), near = floor(f - .5);
  float best = 0.;
  for (int c = 0; c < 8; c++) {
    vec3 o = near + vec3(c & 1, (c >> 1) & 1, c >> 2);
    vec3 h = noiseHash(mod(i + o, n) + 41.), r = o + .15 + .7 * h - f;
    float rad = .3 + .35 * fract(h.x * 13.7 + h.y * 7.3 + h.z * 3.1);
    best = max(best, rad * rad - dot(r, r));
  }
  return sqrt(max(best, 0.)) / .65;
}
// Billowed Perlin noise from 4 cells across, octaves of five.
float noiseBillows(vec3 p, int octaves) {
  float perlin = 0., amp = 1., total = 0., n = 4.;
  for (int o = 0; o < 5; o++) {
    if (o >= octaves) break;
    perlin += amp * abs(noiseGradient(p * n, n));
    total += amp;
    amp *= .55;
    n *= 2.;
  }
  return clamp(perlin / total * 2.6, 0., 1.);
}
void main() {
  vec3 p = vec3(gl_FragCoord.xy, layer + .5) / size;
  if (kind < .5)
    // Billows for the ragged base, then domes of 300, 150 and 75 metres.
    gl_FragColor = vec4(noiseBillows(p, 5), noiseDomes(p, 8.), noiseDomes(p, 16.), noiseDomes(p, 32.));
  else
    // Billows for the altocumulus, and domes of 170, 85 and 42 metres.
    gl_FragColor = vec4(noiseBillows(p, 3), noiseDomes(p, 4.), noiseDomes(p, 8.), noiseDomes(p, 16.));
}`;

function cloudNoise(size, kind) {
  const target = new T.WebGL3DRenderTarget(size, size, size, {
    depthBuffer: false,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    generateMipmaps: false,
  });
  target.texture.wrapR = T.RepeatWrapping;
  const pass = new T.ShaderMaterial({
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: cloudNoiseShader,
    uniforms: { layer: { value: 0 }, size: { value: size }, kind: { value: kind } },
    depthTest: false,
    depthWrite: false,
  });
  const s = cloudState;
  s.screen.material = pass;
  for (let z = 0; z < size; z++) {
    pass.uniforms.layer.value = z;
    renderer.setRenderTarget(target, z);
    renderer.render(s.scene, s.camera);
  }
  renderer.setRenderTarget(null);
  pass.dispose();
  return target.texture;
}

// Kinds of day. One is picked for each date (in Tokyo), so a place looks the
// same all day and the sky changes from one day to the next: fair-weather
// cumulus most often, else fewer cumulus under altocumulus and cirrus, a
// broken sheet of stratocumulus, or a veil of cirrus over a few small
// cumulus. Each sets the share of days it takes, the cover of cumulus and
// the range and spread of their radii (texels of 40 m; the slope of a power
// law), the cover of the stratocumulus sheet, where the altocumulus
// patches begin (lower takes more of the sky), the groups of cirrus in a
// tile of their map and the shares of their kinds (fibratus, uncinus,
// spissatus, cirrocumulus, cirrostratus; cloudCirrusStrokes), and how high
// the domes on the cumulus stand.
const CLOUD_DAYS = [
  { name: 'fair', share: 0.5, cover: 0.12, r0: 6.5, r1: 40, slope: 1.3, sheet: 0, alto: 0.6,
    cirrus: { groups: 6, kinds: [0.4, 0.34, 0.1, 0.08, 0.08] }, dome: 1 },
  { name: 'alto', share: 0.2, cover: 0.055, r0: 6, r1: 26, slope: 1.4, sheet: 0, alto: 0.44,
    cirrus: { groups: 9, kinds: [0.32, 0.24, 0.1, 0.14, 0.2] }, dome: 1 },
  { name: 'strato', share: 0.15, cover: 0.04, r0: 6, r1: 20, slope: 1.5, sheet: 0.6, alto: 0.8,
    cirrus: { groups: 4, kinds: [0.4, 0.3, 0.1, 0.05, 0.15] }, dome: 0.5 },
  { name: 'cirrus', share: 0.15, cover: 0.025, r0: 5.5, r1: 16, slope: 1.6, sheet: 0, alto: 0.7,
    cirrus: { groups: 24, kinds: [0.34, 0.22, 0.1, 0.08, 0.26] }, dome: 1 },
  // A grey sheet over the whole sky, its rolls and thinner patches only
  // shading it: never drawn by lot, only for the weather's grey, drizzly,
  // misty and rainy days (weatherPlan in weather.js).
  { name: 'overcast', share: 0, cover: 0.015, r0: 5.5, r1: 14, slope: 1.6, sheet: 5, alto: 0.95,
    cirrus: { groups: 2, kinds: [0.4, 0.2, 0.1, 0.1, 0.2] }, dome: 0.35 },
];
// Today's sky: the day number (in Tokyo), its kind and the seed of its
// weather map. ?sky=<day number or kind> in the address picks another day,
// for comparing pictures.
const cloudDay = (() => {
  let day = Math.floor((Date.now() / 3600000 + 9) / 24),
    kind = null;
  const asked = /[?&]sky=(\w+)/.exec(typeof location === 'object' ? location.search : '');
  if (asked && /^\d+$/.test(asked[1])) day = +asked[1];
  else if (asked) kind = CLOUD_DAYS.find((k) => k.name === asked[1]) || null;
  let h = Math.imul(day ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  if (!kind) {
    let pick = h / 4294967296;
    kind = CLOUD_DAYS.find((k) => (pick -= k.share) < 0) || CLOUD_DAYS[0];
  }
  // The season, from the date in Tokyo (or ?date=YYYY-MM-DD, as the trees
  // take it): 0 in the cold of late January, 1 in the heat of late July.
  // Winter cumulus stay shallow under the dry air aloft; summer's grow tall.
  const date = /[?&]date=\d{4}-(\d{1,2})-(\d{1,2})/.exec(typeof location === 'object' ? location.search : ''),
    now = new Date(Date.now() + 9 * 3600000),
    month = date ? +date[1] - 1 : now.getUTCMonth(),
    dom = date ? +date[2] : now.getUTCDate(),
    doy = (Date.UTC(2001, month, dom) - Date.UTC(2001, 0, 1)) / 86400000,
    warm = 0.5 - 0.5 * Math.cos((2 * Math.PI * (doy - 22)) / 365);
  // The day's weather (weatherPlan in weather.js, or ?weather=): its grey,
  // drizzly, misty and rainy days hide the sky under a sheet of cloud.
  const weather = typeof weatherPlan === 'function' ? weatherPlan(day, warm, typeof location === 'object' ? location.search : '') : null;
  if (weather && weather.overcast) kind = CLOUD_DAYS.find((k) => k.name === 'overcast');
  return { day, kind, seed: h, warm, weather };
})();

// The weather map, made once at load: one tile of 512 texels, 20 km on a side.
// Red is the cover of cumulus (a soft footprint per cloud, full over its
// core), green how tall the cloud there grows and blue patches of
// altocumulus (the cirrus have their own map, cloudCirrusMap). The map's red
// and green are kept for placing the field (cloudPlace).
function cloudWeatherMap(N = 512, day = cloudDay) {
  const kind = day.kind,
    rand = random(day.seed),
    L = 256,
    lattice = new Float32Array(L * L);
  for (let i = 0; i < L * L; i++) lattice[i] = rand();
  // Value noise over a tile of px by py cells (powers of two); o picks a
  // different part of the lattice.
  const noise = (x, y, px, py, o) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      fx = x - xi,
      fy = y - yi,
      x0 = xi & (px - 1),
      y0 = yi & (py - 1),
      x1 = (x0 + 1) & (px - 1),
      y1 = (y0 + 1) & (py - 1),
      ux = fx * fx * (3 - 2 * fx),
      uy = fy * fy * (3 - 2 * fy),
      r0 = ((y0 + o) & 255) * L,
      r1 = ((y1 + o) & 255) * L,
      ox = (o * 37) & 255,
      a = lattice[r0 + ((x0 + ox) & 255)],
      b = lattice[r0 + ((x1 + ox) & 255)],
      c = lattice[r1 + ((x0 + ox) & 255)],
      e = lattice[r1 + ((x1 + ox) & 255)];
    return a + (b - a) * ux + (c - a + (a - b - c + e) * ux) * uy;
  };
  const fbm = (u, v, fx, fy, octaves, o) => {
    let sum = 0,
      amp = 0.5,
      total = 0;
    for (let k = 0; k < octaves; k++) {
      sum += amp * noise(u * fx, v * fy, fx, fy, o + k * 23);
      total += amp;
      amp *= 0.5;
      fx *= 2;
      fy *= 2;
    }
    return sum / total;
  };
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // Where cumulus gather: streets drawn out east to west along the wind a few
  // kilometres apart, meandering with a slow warp and broken into stretches,
  // with broad patches between and open sky around them.
  const crowd = (u, v) => {
    const w = fbm(u, v, 2, 2, 2, 7) - 0.5,
      street = 0.5 + 0.5 * Math.cos(2 * Math.PI * (7 * (v + 0.2 * w) + fbm(u, v, 4, 2, 2, 11)));
    return 0.55 * street ** 3 * fbm(u, v, 8, 2, 2, 13) * 2.2 + 0.45 * fbm(u + 0.1 * w, v + 0.3 * w, 2, 6, 3, 19);
  };
  // Sizes from a power law: many small cumulus, fewer middling ones and a few
  // large, which keep apart; the small ones fall anywhere their crowd allows,
  // a little apart from a larger cloud (the fragments below come closer).
  const { r0: R0, r1: R1, slope } = kind,
    clouds = [];
  let cover = 0;
  for (let k = 0; k < 6000 && cover < kind.cover * N * N; k++) {
    const x = rand() * N,
      y = rand() * N,
      R = R0 * Math.pow(1 - rand() * (1 - Math.pow(R0 / R1, slope)), -1 / slope),
      big = (R - R0) / (R1 - R0),
      c = crowd(x / N, y / N);
    if (rand() > smooth(0.4 + 0.1 * big, 0.56 + 0.1 * big, c)) continue;
    let near = false;
    for (const o of clouds) {
      if (R < 9 && o.R < 9) continue;
      const dx = ((x - o.x + 1.5 * N) % N) - 0.5 * N,
        dy = ((y - o.y + 1.5 * N) % N) - 0.5 * N,
        gap = R > 9 && o.R > 9 ? 0.9 : 1.15;
      if (dx * dx + dy * dy < (gap * (R + o.R)) ** 2) {
        near = true;
        break;
      }
    }
    if (near) continue;
    clouds.push({ x, y, R, big });
    cover += 2.2 * R * R;
  }
  // Fragments: shreds and small puffs a hundred or two metres across, many
  // of them, round the larger clouds (pieces breaking off as they evaporate,
  // or new growth) and along the streets.
  const main = clouds.length;
  let shreds = 0;
  for (let k = 0; k < 5000 && main && shreds < 0.2 * kind.cover * N * N; k++) {
    let x = rand() * N,
      y = rand() * N;
    if (rand() < 0.65) {
      const o = clouds[Math.floor(rand() * main)],
        a = rand() * 2 * Math.PI,
        f = 1.15 + 0.8 * rand();
      x = (o.x + Math.cos(a) * o.R * f * 1.3 + N) % N;
      y = (o.y + Math.sin(a) * o.R * f + N) % N;
    } else if (rand() > smooth(0.42, 0.58, crowd(x / N, y / N))) continue;
    const R = 2 + 2.4 * rand();
    let near = false;
    for (const o of clouds) {
      const dx = ((x - o.x + 1.5 * N) % N) - 0.5 * N,
        dy = ((y - o.y + 1.5 * N) % N) - 0.5 * N;
      if (dx * dx + dy * dy < (1.05 * (R + o.R * (o.shred ? 1 : 1.25))) ** 2) {
        near = true;
        break;
      }
    }
    if (near) continue;
    clouds.push({ x, y, R, big: 0, shred: true });
    shreds += 2.2 * R * R;
  }
  // Each cloud is a few lobes, each with its own turret: a main body and, the
  // larger the cloud, more turrets round and on it, the tallest near its
  // middle. A lobe's footprint is drawn out a little along the wind; inside
  // holds how far in from its edge a texel lies, in metres (a distance field
  // that blends smoothly between texels), and tall the height of the turret
  // over it: a loaf, flat on top and rounded at its edges, on a low cloud
  // (flat = 3; humilis are wider than tall), a dome on a deeper one (flat =
  // 2), and a column with a domed cap about as tall as it is wide on a tower.
  const inside = new Float32Array(N * N).fill(-300),
    tall = new Float32Array(N * N);
  const lobe = (cx, cy, R, top, stretch, ca, sa, flat = 2) => {
    const reach = Math.ceil(R * stretch * 1.6),
      cap = Math.min(top, 50 * R);
    for (let y = Math.floor(cy - reach); y <= Math.ceil(cy + reach); y++)
      for (let x = Math.floor(cx - reach); x <= Math.ceil(cx + reach); x++) {
        const dx = x - cx,
          dy = y - cy,
          u = (dx * ca + dy * sa) / stretch,
          v = -dx * sa + dy * ca,
          d = Math.sqrt(u * u + v * v) / R;
        if (d >= 1.6) continue;
        const i = (y & (N - 1)) * N + (x & (N - 1));
        inside[i] = Math.max(inside[i], (1 - d) * R * 40);
        if (d < 1) tall[i] = Math.max(tall[i], top - cap + cap * Math.sqrt(1 - d ** flat));
      }
  };
  // The tops level off under a ceiling that rises with the season: in winter
  // the dry, stable air aloft keeps cumulus to humilis and mediocris a few
  // hundred metres to about a kilometre deep; in summer they grow into
  // towers. Heights ease toward the ceiling rather than stop at it, so the
  // tallest still dome over instead of spreading under a lid.
  const ceiling = 950 + 1950 * day.warm,
    level = (h) => ceiling * (1 - Math.exp(-h / ceiling));
  for (const { x: cx, y: cy, R, big, shred } of clouds) {
    if (shred) {
      // A fragment: a shallow shred drawn out along the wind.
      const turn = (rand() - 0.5) * 0.8;
      lobe(cx, cy, R, 45 + 85 * rand(), 1.3 + 0.9 * rand(), Math.cos(turn), Math.sin(turn), 2);
      continue;
    }
    // Height: flat heaps when small (a fifth to a third as tall as wide,
    // not round puffs), deeper when large, and in summer a few large ones
    // grown into towers.
    let top = R * 40 * (0.45 + 0.4 * rand()) * (0.65 + 1.25 * Math.sqrt(big));
    if (R > 18 && rand() < 0.25) {
      // A tower, as often as the season allows (the draw is kept either way,
      // so the clouds after it keep their shapes).
      const tower = 1700 + 1100 * rand();
      if ((((cx * 12.9898 + cy * 78.233) % 1) + 1) % 1 < day.warm) top = tower;
    }
    top = clamp(level(top), 90, 2900);
    const stretch = 1.15 + 0.6 * rand(),
      turn = (rand() - 0.5) * 0.8,
      ca = Math.cos(turn),
      sa = Math.sin(turn),
      lobes = R < 9 ? (rand() < 0.5 ? 1 : 0) : 1 + Math.floor(rand() * (2 + 4 * big)),
      flat = top > 1200 ? 2 : 3 - big;
    lobe(cx, cy, R * (lobes ? 0.85 : 1), top * (lobes ? 0.8 : 1), stretch, ca, sa, flat);
    for (let k = 0; k < lobes; k++) {
      const a = rand() * 2 * Math.PI,
        f = 0.2 + 0.5 * rand(),
        r = R * (0.3 + 0.35 * rand()),
        h = top * (0.55 + 0.45 * (1 - f) * rand() + 0.25 * (1 - f));
      lobe(cx + Math.cos(a) * f * R * stretch, cy + Math.sin(a) * f * R, r, Math.min(level(h), 2900), stretch, ca, sa, flat);
    }
  }
  // Bend the whole field by a slow warp and a quicker one, so no outline
  // stays an ellipse: offsets on a grid of 4 texels, eased between.
  const G = N / 4,
    warp = new Float32Array(2 * G * G);
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      const u = x / G,
        v = y / G;
      warp[2 * (y * G + x)] = 18 * (fbm(u, v, 16, 16, 2, 31) - 0.5) + 7 * (fbm(u, v, 64, 64, 2, 43) - 0.5);
      warp[2 * (y * G + x) + 1] = 18 * (fbm(u, v, 16, 16, 2, 37) - 0.5) + 7 * (fbm(u, v, 64, 64, 2, 47) - 0.5);
    }
  const sample = (a, sx, sy, size, stride, c) => {
    const x0 = Math.floor(sx),
      y0 = Math.floor(sy),
      fx = sx - x0,
      fy = sy - y0,
      m = size - 1,
      r0 = (y0 & m) * size,
      r1 = ((y0 + 1) & m) * size,
      p = a[stride * (r0 + (x0 & m)) + c],
      q = a[stride * (r0 + ((x0 + 1) & m)) + c],
      u = a[stride * (r1 + (x0 & m)) + c],
      w = a[stride * (r1 + ((x0 + 1) & m)) + c];
    return (p + (q - p) * fx) * (1 - fy) + (u + (w - u) * fx) * fy;
  };
  const out = new Uint8Array(N * N * 4);
  let highest = 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        u = x / N,
        v = y / N,
        wx = x + sample(warp, x / 4, y / 4, G, 2, 0),
        wy = y + sample(warp, x / 4, y / 4, G, 2, 1),
        // Altocumulus in broad patches.
        mid = smooth(kind.alto, kind.alto + 0.14, fbm(u, v, 4, 4, 3, 83));
      let e = sample(inside, wx, wy, N, 1, 0),
        top = sample(tall, wx, wy, N, 1, 0);
      if (kind.sheet > 0) {
        // Stratocumulus: a sheet a few hundred metres thick in rolls drawn
        // out east to west, broken into cells and gaps, over broad patches.
        const w = fbm(u, v, 4, 4, 2, 29) - 0.5,
          roll = fbm(u + 0.04 * w, v + 0.12 * w, 16, 32, 4, 71),
          patch = fbm(u, v, 2, 2, 3, 77),
          sheet = (roll - 0.56 + 0.12 * kind.sheet) * 900 - smooth(0.46, 0.32, patch) * 500;
        if (sheet > -150) {
          e = Math.max(e, sheet);
          top = Math.max(top, 170 + 260 * fbm(u, v, 8, 8, 2, 89));
        }
      }
      out[4 * i] = Math.round(255 * clamp(0.3 + e / 1000, 0, 1));
      out[4 * i + 1] = Math.round(255 * clamp(Math.sqrt(top / 3200), 0, 1));
      if (e > -100) highest = Math.max(highest, top);
      out[4 * i + 2] = Math.round(255 * mid);
    }
  const map = new T.DataTexture(out, N, N, T.RGBAFormat, T.UnsignedByteType);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  map.userData.top = highest;
  return map;
}
// The cirrus, drawn on the GPU once a day into a tile of 2048 texels, 24.6 km
// on a side, with mipmaps, which the sky shader lays over the sky 9 km up
// (SKY_HIGH). Most of a fair sky is clear: the cirrus come in groups, most
// of them strung along a band or two drawn out with the wind aloft, with
// open blue between. Each group is of one kind: fibratus, long soft
// filaments side by side that swell, wander and fade along their length;
// uncinus, hooks whose dense comma heads trail fall streaks that curl away,
// widen and fade; spissatus, dense patches with fibrous edges;
// cirrocumulus, a patch of fine grains in ripples across the wind; or a
// faint veil of cirrostratus. Every element is a stroke drawn as a strip
// along a curved line, and its fibres follow the curve (noise drawn out
// twenty times longer along it than across), so no two lie quite parallel
// and none runs across the whole sky. The strokes add their optical depth,
// so a group thickens where its elements cross. The day's kind of sky sets
// how many groups a tile holds and what kinds they are (CLOUD_DAYS).
const CIRRUS_TILE = 24576,
  CIRRUS_RES = 2048;
const cloudCirrusVertex = `
attribute vec2 along, shift;
attribute vec4 stroke, shape;
varying vec2 vAlong;
varying vec4 vStroke, vShape;
void main() {
  vAlong = along;
  vStroke = stroke;
  vShape = shape;
  gl_Position = vec4((position.xy + shift) * 2. - 1., 0., 1.);
}`;
const cloudCirrusShader = `
varying vec2 vAlong;
varying vec4 vStroke, vShape;
float cirrusHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .103, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float cirrusNoise(vec2 x) {
  vec2 i = floor(x), f = fract(x), u = f * f * (3. - 2. * f);
  return mix(mix(cirrusHash(i), cirrusHash(i + vec2(1., 0.)), u.x), mix(cirrusHash(i + vec2(0., 1.)), cirrusHash(i + 1.), u.x), u.y);
}
// Fibres at m (metres along and across the stroke): noise drawn out along
// it, in two sizes.
float cirrusFibres(vec2 m, float s, float along, float across) {
  return .65 * cirrusNoise(vec2(m.x / along, m.y / across) + s) + .35 * cirrusNoise(vec2(m.x / along, m.y / across) * 2.2 + s * 1.37 + 5.);
}
void main() {
  // u along the stroke (0 to 1), v across its strip (-1 to 1); the stroke's
  // length and half-width in metres, kind and seed; its optical depth, how
  // far along it fades in and out, and the length of a hook's head.
  // (Clamped: interpolation can step a hair outside, and the square root
  // of a hook's u would then poison the map and its mipmaps.)
  float u = clamp(vAlong.x, 0., 1.), v = clamp(vAlong.y, -1., 1.), L = vStroke.x, W = vStroke.y, kind = vStroke.z, s = vStroke.w;
  vec2 m = vec2(u * L, v * W);
  // Every element swells and narrows and wanders a little within its strip.
  float wide = .45 + .55 * cirrusNoise(vec2(m.x / 1600., s)), mid = (cirrusNoise(vec2(m.x / 3000., s + 3.)) - .5) * .5, t;
  if (kind < .5) {
    // Fibratus: a filament that comes and goes along its length, combed
    // into fibres.
    float x = (v - mid) / wide, f = cirrusFibres(m, s, 750., 34.);
    t = (.65 * exp(-5. * x * x) + .35 * exp(-1.2 * x * x)) * smoothstep(0., vShape.y, u) * smoothstep(1., 1. - vShape.z, u) *
      mix(.35, 1.2, smoothstep(.2, .85, f)) * (.35 + .65 * cirrusNoise(vec2(m.x / 1300., s + 9.)));
  } else if (kind < 1.5) {
    // Uncinus: a fall streak hanging from a denser head (u = 0), where it
    // curls; it widens and fades behind the head, in fibres.
    float x = (v - mid * u) / (mix(.5, 1., sqrt(u)) * wide), f = cirrusFibres(m, s, 560., 32.);
    t = exp(-3.5 * x * x) * smoothstep(0., .07, u) * (.5 + .5 * exp(-4. * u)) * smoothstep(1., .45, u) *
      mix(.3, 1.2, smoothstep(.2, .85, f)) * (.7 + .6 * cirrusNoise(m / 170. + s));
  } else if (kind < 2.5) {
    // Spissatus: a dense patch, fibrous toward its ragged edge.
    vec2 r = vec2(u * 2. - 1., v - mid);
    float edge = .5 + .5 * cirrusNoise(m / vec2(650., 380.) + s), f = cirrusFibres(m, s, 480., 50.);
    t = smoothstep(edge, 0., length(r)) * mix(.3, 1.1, f);
  } else if (kind < 3.5) {
    // Cirrocumulus: small flecks, mottled and merging, in loose ripples
    // across the wind.
    vec2 r = vec2(u * 2. - 1., v - mid);
    float area = smoothstep(.95, .2, length(r) + .45 * (cirrusNoise(m / 800. + s) - .5));
    float rip = .5 + .5 * sin(m.x * .028 + 5. * cirrusNoise(m / 700. + s + 2.));
    float g = .6 * cirrusNoise(m / vec2(95., 130.) + s + 7.) + .4 * cirrusNoise(m / vec2(48., 62.) + s + 11.);
    t = area * smoothstep(.45, .8, g + .25 * rip - .1) * (.5 + .7 * cirrusNoise(m / 450. + s + 4.));
  } else {
    // Cirrostratus: a faint, broad veil with long, faint fibres.
    float x = (v - mid) / wide, f = cirrusFibres(m, s, 2600., 110.);
    t = exp(-2.5 * x * x) * smoothstep(0., .35, u) * smoothstep(1., .65, u) * (.45 + .55 * f);
  }
  // A quarter of the optical depth: a map of bytes keeps up to 4.
  gl_FragColor = vec4(.25 * t * vShape.x, 0., 0., 1.);
}`;
// The day's strokes, in tile units: groups of each kind along the bands.
function cloudCirrusStrokes(day = cloudDay) {
  const rand = random((day.seed ^ 0x2c1b3c6d) >>> 0),
    { groups, kinds } = day.kind.cirrus,
    // The wind aloft blows from the west-southwest, a little different each day.
    wind = -0.3 + (rand() - 0.5) * 0.7,
    p = [],
    along = [],
    stroke = [],
    shape = [],
    index = [];
  const pick = () => {
    let r = rand();
    for (let k = 0; k < kinds.length; k++) if ((r -= kinds[k]) < 0) return k;
    return 0;
  };
  // One stroke from (x, z) in metres heading a, bending by bend (where the
  // kind says), n segments.
  const add = (x, z, L, W, kind, a, bend, n, dens, fin, fout, head) => {
    const base = p.length / 3,
      s = Math.floor(rand() * 400) + 0.5,
      wig = 0.25 * rand(),
      ph = rand() * 6.283;
    let px = x,
      pz = z;
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        h =
          kind === 1
            ? a + bend * (1 - (1 - t) * (1 - t))
            : a + bend * (t - 0.5) + (kind === 0 ? wig * Math.sin(6.283 * t * 1.5 + ph) : 0),
        nx = -Math.sin(h),
        nz = Math.cos(h);
      for (const side of [-1, 1]) {
        p.push((px + nx * W * side) / CIRRUS_TILE, (pz + nz * W * side) / CIRRUS_TILE, 0);
        along.push(t, side);
        stroke.push(L, W, kind, s);
        shape.push(dens, fin, fout, head);
      }
      if (i < n) {
        const q = base + 2 * i;
        index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
        const hm = kind === 1 ? a + bend * (1 - (1 - t - 0.5 / n) ** 2) : a + bend * (t + 0.5 / n - 0.5);
        px += (Math.cos(hm) * L) / n;
        pz += (Math.sin(hm) * L) / n;
      }
    }
  };
  // A band or two across the tile, each a stretch of 14 to 24 km along the
  // wind; most groups gather along them, the rest fall anywhere.
  const bands = [];
  for (let b = 0, nb = 1 + (rand() < 0.5 ? 1 : 0); b < nb; b++)
    bands.push({ x: rand() * CIRRUS_TILE, z: rand() * CIRRUS_TILE, a: wind + (rand() - 0.5) * 0.5, len: 14000 + 10000 * rand() });
  for (let g = 0; g < groups; g++) {
    let cx = rand() * CIRRUS_TILE,
      cz = rand() * CIRRUS_TILE;
    if (rand() < 0.7) {
      const b = bands[Math.floor(rand() * bands.length)],
        f = (rand() - 0.5) * b.len,
        o = (rand() + rand() + rand() - 1.5) * 2500;
      cx = b.x + Math.cos(b.a) * f - Math.sin(b.a) * o;
      cz = b.z + Math.sin(b.a) * f + Math.cos(b.a) * o;
    }
    const kind = pick(),
      dir = wind + (rand() - 0.5) * 0.7,
      R = 1500 + 3500 * rand(),
      ca = Math.cos(dir),
      sa = Math.sin(dir),
      // A point of the group: o across and f along its direction.
      at = (f, o) => [cx + ca * f - sa * o, cz + sa * f + ca * o];
    if (kind === 0) {
      // Fibratus: filaments side by side, unevenly spaced, a few long.
      const bend = (rand() - 0.5) * 0.9;
      for (let k = 0, n = 2 + Math.floor(rand() * 9); k < n; k++) {
        const L = 2000 + 6500 * rand() ** 2,
          [x, z] = at((rand() - 0.5) * R, (rand() - 0.5) * 1.4 * R),
          a = dir + (rand() - 0.5) * 0.1;
        add(x - (Math.cos(a) * L) / 2, z - (Math.sin(a) * L) / 2, L, 130 + 300 * rand() ** 2, 0, a, bend + (rand() - 0.5) * 0.25, 14,
          0.15 + 0.35 * rand(), 0.1 + 0.4 * rand(), 0.1 + 0.4 * rand(), 0);
      }
    } else if (kind === 1) {
      // Uncinus: hooks scattered over the group, all curling the same way.
      const curl = rand() < 0.5 ? -1 : 1;
      for (let k = 0, n = 3 + Math.floor(rand() * 6); k < n; k++) {
        const r = R * Math.sqrt(rand()),
          q = rand() * 6.283,
          [x, z] = at(Math.cos(q) * r, Math.sin(q) * r * 0.7);
        add(x, z, 2000 + 5000 * rand(), 200 + 350 * rand(), 1, dir + (rand() - 0.5) * 0.4, curl * (0.2 + 0.45 * rand()), 12,
          0.25 + 0.35 * rand(), 0, 0, 0);
      }
    } else if (kind === 2) {
      // Spissatus: a few dense patches.
      for (let k = 0, n = 1 + Math.floor(rand() * 4); k < n; k++) {
        const L = 900 + 2600 * rand(),
          [x, z] = at((rand() - 0.5) * R, (rand() - 0.5) * R * 0.6),
          a = dir + (rand() - 0.5) * 0.6;
        add(x - (Math.cos(a) * L) / 2, z - (Math.sin(a) * L) / 2, L, 300 + 700 * rand(), 2, a, (rand() - 0.5) * 0.5, 6,
          0.35 + 0.45 * rand(), 0, 0, 0);
      }
    } else if (kind === 3) {
      // Cirrocumulus: a patch or two of ripples.
      for (let k = 0, n = 1 + Math.floor(rand() * 2); k < n; k++) {
        const L = 1800 + 3200 * rand(),
          [x, z] = at((rand() - 0.5) * R, (rand() - 0.5) * R * 0.5),
          a = dir + (rand() - 0.5) * 0.4;
        add(x - (Math.cos(a) * L) / 2, z - (Math.sin(a) * L) / 2, L, 600 + 1300 * rand(), 3, a, 0, 4,
          0.3 + 0.35 * rand(), 0, 0, 0);
      }
    } else {
      // Cirrostratus: a faint veil.
      const L = 7000 + 9000 * rand(),
        a = dir + (rand() - 0.5) * 0.3;
      add(cx - (Math.cos(a) * L) / 2, cz - (Math.sin(a) * L) / 2, L, 1800 + 3000 * rand(), 4, a, (rand() - 0.5) * 0.4, 6,
        0.05 + 0.1 * rand(), 0, 0, 0);
    }
  }
  // Each stroke is drawn in nine places, a tile apart, so the map wraps.
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('along', new T.Float32BufferAttribute(along, 2));
  g.setAttribute('stroke', new T.Float32BufferAttribute(stroke, 4));
  g.setAttribute('shape', new T.Float32BufferAttribute(shape, 4));
  g.setAttribute('shift', new T.InstancedBufferAttribute(new Float32Array([-1, -1, 0, -1, 1, -1, -1, 0, 0, 0, 1, 0, -1, 1, 0, 1, 1, 1]), 2));
  g.setIndex(index);
  g.instanceCount = 9;
  return g;
}
// Draws the day's cirrus map on the GPU: the strokes add up their depth in
// a target of half floats (bytes where those cannot be drawn to), and one
// pass stores its square root in bytes, finest where the cirrus are faint,
// so a thin veil shows no steps; the sky squares it back.
function cloudCirrusMap(day = cloudDay) {
  const options = { format: T.RedFormat, depthBuffer: false, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: false },
    sum = new T.WebGLRenderTarget(CIRRUS_RES, CIRRUS_RES, {
      ...options,
      type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
    }),
    target = new T.WebGLRenderTarget(CIRRUS_RES, CIRRUS_RES, {
      ...options,
      type: T.UnsignedByteType,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      generateMipmaps: true,
    });
  const geometry = cloudCirrusStrokes(day),
    pass = new T.ShaderMaterial({
      vertexShader: cloudCirrusVertex,
      fragmentShader: cloudCirrusShader,
      blending: T.CustomBlending,
      blendEquation: T.AddEquation,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      depthTest: false,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    root = new T.ShaderMaterial({
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'uniform sampler2D sum;\nvoid main(){gl_FragColor=vec4(sqrt(max(texelFetch(sum,ivec2(gl_FragCoord.xy),0).r,0.)),0.,0.,1.);}',
      uniforms: { sum: { value: sum.texture } },
      depthTest: false,
      depthWrite: false,
    }),
    mesh = new T.Mesh(geometry, pass),
    scene = new T.Scene(),
    s = cloudState,
    before = renderer.getRenderTarget(),
    clear = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha(),
    auto = renderer.autoClear;
  mesh.frustumCulled = false;
  scene.add(mesh);
  renderer.setRenderTarget(sum);
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, false, false);
  renderer.autoClear = false;
  renderer.render(scene, s.camera);
  renderer.autoClear = auto;
  renderer.setClearColor(clear, alpha);
  s.screen.material = root;
  renderer.setRenderTarget(target);
  renderer.render(s.scene, s.camera);
  renderer.setRenderTarget(before);
  geometry.dispose();
  pass.dispose();
  root.dispose();
  sum.dispose();
  return target;
}
// Makes the weather map of a day and sets the field from it: the domes, the
// height where the march can stop (no dome stands more than 150 m
// above the map's tops) and where the field starts drifting from.
function cloudWeather(day = cloudDay) {
  const u = cloudUniforms,
    old = u.cloudWeather.value,
    map = cloudWeatherMap(512, day);
  u.cloudWeather.value = map;
  if (cloudState.cirrus) cloudState.cirrus.dispose();
  cloudState.cirrus = cloudCirrusMap(day);
  u.cloudCirrus.value = cloudState.cirrus.texture;
  u.cloudForm.value.x = day.kind.dome;
  u.cloudForm.value.y = Math.min(CLOUD_BASE + map.userData.top + 200, CLOUD_TOP);
  cloudPlace(map);
  if (old) old.dispose();
}
// Where the field starts drifting from: the place on the weather map that
// leaves the most stops in sunshine (by day first, then at golden hour), from
// a grid of candidates, and of those the one that shades about the map's own
// share of the other streets by day. A stop is in sunshine when its ray
// toward the sun, followed a texel at a time up through the layer, clears
// every cumulus by a texel; a street is shaded when its ray meets a core.
function cloudPlace(map) {
  const N = map.image.width,
    bytes = map.image.data,
    M = N - 1,
    texel = CLOUD_WEATHER / N,
    cover = new Float32Array(N * N),
    tall = new Float32Array(N * N),
    near = new Float32Array(N * N),
    nearTall = new Float32Array(N * N);
  let top = 0;
  // cover: how far inside a footprint (metres), tall: the turrets' height.
  for (let i = 0; i < N * N; i++) {
    cover[i] = (bytes[4 * i] / 255 - 0.3) * 1000;
    tall[i] = (bytes[4 * i + 1] / 255) ** 2 * 3200;
    if (cover[i] > 0) top = Math.max(top, tall[i]);
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      let c = -300,
        t = 0;
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++) {
          const k = ((i + di) & M) * N + ((j + dj) & M);
          c = Math.max(c, cover[k]);
          t = Math.max(t, tall[k]);
        }
      near[i * N + j] = c;
      nearTall[i * N + j] = t;
    }
  // How deep inside a cumulus a point h above the base lies, in metres, where
  // it is e inside the footprint under turrets t tall, as in cloudCore.
  const body = (e, t, h) => Math.min(e, t - h);
  // The texels (column, row) and heights a ray from (x, z) toward the sun
  // passes through, a texel apart, up to the height `to`.
  const rays = [0, 1].map((n) => {
      const [x, y, z] = skyModes[n].sun;
      return [x / y, z / y];
    }),
    path = (x, z, [sx, sz], to) => {
      const out = [],
        dh = texel / Math.hypot(sx, sz);
      for (let h = 0; h <= to; h += dh)
        out.push(Math.floor((x + sx * (CLOUD_BASE + h)) / texel), Math.floor((z + sz * (CLOUD_BASE + h)) / texel), h);
      return out;
    },
    // With the field at candidate (a, b), in texels: whether the path clears
    // every cumulus, and whether it meets a core.
    clear = (p, a, b) => {
      for (let k = 0; k < p.length; k += 3) {
        const at = ((p[k + 1] + b) & M) * N + ((p[k] + a) & M);
        if (body(near[at], nearTall[at], p[k + 2]) > -60) return false;
      }
      return true;
    },
    dense = (p, a, b) => {
      for (let k = 0; k < p.length; k += 3) {
        const at = ((p[k + 1] + b) & M) * N + ((p[k] + a) & M);
        if (body(cover[at], tall[at], p[k + 2]) > 120) return true;
      }
      return false;
    },
    places = typeof stops === 'object' && Array.isArray(stops) ? stops.map((s) => [s[2], s[3]]) : [[0, 0]],
    lit = places.map(([x, z]) => rays.map((ray) => path(x, z, ray, top)));
  // A grid of streets over the stops' extent, inside the ward, and how many
  // of them the cumulus would shade on the map at large.
  const xs = places.map((p) => p[0]),
    zs = places.map((p) => p[1]),
    x0 = Math.min(...xs),
    z0 = Math.min(...zs),
    wx = Math.max(...xs) - x0,
    wz = Math.max(...zs) - z0,
    ward = typeof data === 'object' && data && data.border ? (x, z) => inside(x, z, data.border) : () => true,
    streets = [];
  for (let i = 0.5; i < 24; i++)
    for (let k = 0.5; k < 24; k++) {
      const x = x0 + (wx * i) / 24,
        z = z0 + (wz * k) / 24;
      if (ward(x, z)) streets.push(path(x, z, rays[0], 1200));
    }
  let cores = 0;
  for (let i = 0; i < 64; i++) for (let k = 0; k < 64; k++) if (dense(path(i * 320, k * 320, rays[0], 1200), 0, 0)) cores++;
  const want = (streets.length * cores) / 4096,
    step = N / 32,
    sunny = [];
  for (let a = step / 2; a < N; a += step)
    for (let b = step / 2; b < N; b += step) {
      let score = 0;
      for (const [day, golden] of lit) score += (clear(day, a, b) ? 2 : 0) + (clear(golden, a, b) ? 1 : 0);
      sunny.push([score, a, b]);
    }
  const most = Math.max(...sunny.map((c) => c[0]));
  let best = Infinity,
    at = [0, 0];
  for (const [score, a, b] of sunny) {
    if (score < most) continue;
    let shade = 0;
    for (const p of streets) if (dense(p, a, b)) shade++;
    if (Math.abs(shade - want) < best) {
      best = Math.abs(shade - want);
      at = [a * texel, b * texel];
    }
  }
  cloudUniforms.cloudOffset.value.set(at[0], 0, at[1]);
}

// Cloud shadows on the city. Each cumulus shades the ground where it stands
// between the ground and the sun: a map of the sunlight that gets through
// the cloud layer, 512 texels over 16 km around the walker, is marched on the
// GPU when the light changes (or after a long walk) and copied on the GPU,
// with no wait to read it back, into a texture that every lit material
// shares (cloudShadeChunks). A point of the city finds its texel where its
// ray toward the sun crosses the cloud base, so tall buildings are shaded at
// their own height, and the map moves with the drifting clouds.
const cloudShade = {
  // Shared by reference with every lit material: the map, the sun's slope
  // per metre of height (x, z), the cloud base and the strength of the
  // shadow; the map's corner less the drift, and one over its size.
  texture: null,
  slope: { x: 0, y: 0, z: CLOUD_BASE, w: 0 },
  at: { x: 0, y: 0, z: 1 / 16384, w: 0 },
  size: 16384,
  res: 512,
  // The map's corner on the drifting cloud field, and whether it is due.
  corner: new T.Vector2(),
  due: true,
  pass: null,
  target: null,
};
// Every three.js material lit by the sun dims the sun's light by the cloud
// shadow, before any material compiles: the map and its placement are shared
// by reference (a texture uniform is cloned when a material compiles, unless
// its clone is itself).
function cloudShadeChunks() {
  const C = T.ShaderChunk,
    sun = 'light.color = directionalLight.color;';
  if (C.lights_pars_begin.includes('cloudShadeAt') || !C.lights_pars_begin.includes(sun)) return;
  C.lights_pars_begin =
    `#ifdef CLOUD_SHADE
uniform sampler2D cloudShadow;
uniform vec4 cloudShadowSlope, cloudShadowAt;
// The share of sunlight that reaches this point through the clouds, worked
// out once for the pixel: the sun's light and the street canyon's bounce
// (light-canyon.js) both ask for it.
float cloudShadeKept = -1.;
float cloudShadeAt() {
	if ( cloudShadeKept >= 0. ) return cloudShadeKept;
	vec3 site = cameraPosition - vViewPosition * mat3( viewMatrix );
	vec2 uv = ( site.xz + cloudShadowSlope.xy * ( cloudShadowSlope.z - site.y ) - cloudShadowAt.xy ) * cloudShadowAt.z;
	vec2 rim = abs( uv - .5 ) * 2.;
	float lit = mix( texture2D( cloudShadow, uv ).r, 1., smoothstep( .8, 1., max( rim.x, rim.y ) ) );
	cloudShadeKept = 1. - cloudShadowSlope.w * ( 1. - lit );
	return cloudShadeKept;
}
#endif
` + C.lights_pars_begin.replace(sun, sun + '\n\t\t#ifdef CLOUD_SHADE\n\t\tlight.color *= cloudShadeAt();\n\t\t#endif');
  const data = new Uint8Array(cloudShade.res * cloudShade.res * 4).fill(255),
    map = new T.DataTexture(data, cloudShade.res, cloudShade.res, T.RGBAFormat, T.UnsignedByteType);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  map.clone = () => map;
  cloudShade.texture = map;
  for (const lib of Object.values(T.ShaderLib))
    if (lib.uniforms && 'directionalLights' in lib.uniforms && /varying vec3 vViewPosition;/.test(lib.fragmentShader)) {
      lib.fragmentShader = '#define CLOUD_SHADE\n' + lib.fragmentShader;
      lib.uniforms.cloudShadow = { value: map };
      lib.uniforms.cloudShadowSlope = { value: cloudShade.slope };
      lib.uniforms.cloudShadowAt = { value: cloudShade.at };
    }
}
// The shadow map's march: from each texel on the cloud base up toward the sun
// through the bulk of the clouds.
function cloudShadeShader() {
  return `
uniform vec3 skyAway, skyDepth, skyDepthNorm;
uniform vec4 hazeToward, hazeSun, skyGlow, skyAureole, cloudFrame;
${skyClearGlsl}
${cloudGlsl}
void main() {
  vec2 xz = cloudFrame.xy + gl_FragCoord.xy * cloudFrame.z;
  float dl = (cloudForm.y - CLOUD_BASE + CLOUD_SAG) / max(hazeSun.y, .1) / 40., od = 0.;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  for (int i = 0; i < 40; i++) {
    vec3 q = vec3(xz.x, CLOUD_BASE - CLOUD_SAG, xz.y) + hazeSun.xyz * ((float(i) + j) * dl);
    vec4 w = cloudMap(q.xz);
    float tall = cloudTall(w);
    if (cloudNear(w, q.y - CLOUD_BASE, tall)) od += cloudDensity(q, w, tall, false, true) * dl;
  }
  gl_FragColor = vec4(vec3(exp(-od * cloudLook.x * .05)), 1.);
}`;
}
// Marches the shadow map around the walker's place on the cloud field and
// copies it into the shared texture, all on the GPU.
function cloudShadeMake(eye) {
  const c = cloudShade,
    sun = skyHaze.sun,
    s = cloudState,
    up = Math.max(sun.y, 0.1),
    offset = cloudUniforms.cloudOffset.value;
  c.due = false;
  c.slope.x = sun.x / up;
  c.slope.y = sun.z / up;
  c.slope.w = sun.y > 0.05 ? [0.88, 0.85, 0.6][mode] || 0.85 : 0;
  c.corner.set(eye.x + c.slope.x * CLOUD_BASE + offset.x - c.size / 2, eye.z + c.slope.y * CLOUD_BASE + offset.z - c.size / 2);
  if (!c.pass) {
    c.target = new T.WebGLRenderTarget(c.res, c.res, { depthBuffer: false, generateMipmaps: false });
    c.pass = new T.ShaderMaterial({
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: cloudShadeShader(),
      uniforms: {
        ...cloudUniforms,
        skyAway: skyUniforms.skyAway,
        skyDepth: skyUniforms.skyDepth,
        skyDepthNorm: skyUniforms.skyDepthNorm,
        hazeToward: skyUniforms.hazeToward,
        hazeSun: skyUniforms.hazeSun,
        skyGlow: skyUniforms.skyGlow,
        skyAureole: skyUniforms.skyAureole,
        cloudFrame: { value: new T.Vector4() },
      },
      depthTest: false,
      depthWrite: false,
    });
  }
  c.pass.uniforms.cloudFrame.value.set(c.corner.x, c.corner.y, c.size / c.res, 0);
  const before = renderer.getRenderTarget();
  s.screen.material = c.pass;
  renderer.setRenderTarget(c.target);
  renderer.render(s.scene, s.camera);
  renderer.copyFramebufferToTexture(c.texture);
  renderer.setRenderTarget(before);
  cloudShadeFollow();
}
// The map's corner less the drift, so the shadows move with the clouds.
function cloudShadeFollow() {
  const c = cloudShade,
    offset = cloudUniforms.cloudOffset.value;
  c.at.x = c.corner.x - offset.x;
  c.at.y = c.corner.y - offset.z;
  c.at.z = 1 / c.size;
}

// The march at half resolution, and the blend with the frames before.
const cloudVertex = 'varying vec2 vUv;\nvoid main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
// Pixels of the settled image that the street hid in the last frame: a mask
// at an eighth of the view, each texel 1 where some sky showed in its block
// of 8 by 8 pixels (in sixteen taps of the view's depth, which keeps the far
// plane only where nothing was drawn). Read three by three, it marks a
// pixel hidden only where no sky showed within a block all round, wider than
// the filter that lays the clouds over the sky and than what stands near
// moves across the view from one frame to the next as the eye walks.
const cloudHideShader = `
uniform highp sampler2D depth;
// The share of the view the last frame drew (dynamic resolution), and the
// size of the depth texture.
uniform vec4 hideFrom;
void main() {
  vec2 base = floor(gl_FragCoord.xy) * 8. + .5;
  ivec2 top = ivec2(hideFrom.zw) - 1;
  float sky = 0.;
  for (int y = 0; y < 4; y++)
    for (int x = 0; x < 4; x++)
      sky = max(sky, step(1., texelFetch(depth, min(ivec2((base + vec2(x, y) * 2.) * hideFrom.xy), top), 0).r));
  gl_FragColor = vec4(sky, 0., 0., 1.);
}`;
function cloudMarchShader() {
  return `
uniform mat4 cloudInverse, cloudPrevious;
uniform vec4 cloudEye, cloudJitter, cloudPass, cloudGrid;
uniform float cloudStride;
uniform vec3 skyAway, skyDepth, skyDepthNorm;
uniform vec4 hazeToward, hazeSun, skyGlow, skyAureole;
// The street's mask of the last frame (cloudHideShader); cloudHideAt: whether
// to use it (x), which quarter of the hidden tiles marches this round (y)
// and the mask's size (zw).
uniform sampler2D cloudHide;
uniform vec4 cloudHideAt;
${skyClearGlsl}
${cloudGlsl}
// Whether view d was hidden in the last frame (cloudHideShader).
bool cloudHidden(vec3 d) {
  vec4 was = cloudPrevious * vec4(d, 0.);
  vec2 uv = was.xy / max(was.w, 1e-6) * .5 + .5;
  if (was.w <= 0. || any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return false;
  ivec2 c = ivec2(uv * cloudHideAt.zw), top = ivec2(cloudHideAt.zw) - 1;
  float sky = 0.;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) sky = max(sky, texelFetch(cloudHide, clamp(c + ivec2(x, y), ivec2(0), top), 0).r);
  return sky < .5;
}
void main() {
  // This frame's pixel of each block of two by two in the settled image (or
  // every pixel, after a jump).
  vec2 cell = floor(gl_FragCoord.xy) * cloudStride + cloudGrid.xy + .5;
  vec4 far = cloudInverse * vec4(cell * cloudGrid.zw * 2. - 1. + cloudJitter.xy, 1., 1.);
  vec3 d = normalize(far.xyz / far.w);
  // A pixel the street hid marches in one round of four, a quarter of the
  // tiles of 16 by 16 at a time (so neighbouring pixels skip together), and
  // its sample then counts four times in the settled image: it stays as
  // fresh as the rest, should it come into view. Its light is marked by a
  // transmittance stored as -1 - T, and a pixel that skips as -4.
  bool hidden = cloudHideAt.x > 0. && d.y >= -.01 && cloudHidden(d);
  if (hidden) {
    vec2 tile = floor(gl_FragCoord.xy / 16.);
    if (mod(tile.x + 2. * tile.y, 4.) != cloudHideAt.y) {
      gl_FragColor = vec4(0., 0., 0., -4.);
      return;
    }
  }
  // Interleaved gradient noise spreads the step offsets over neighbouring
  // pixels. For each sample a pixel takes (cloudJitter.w) the pattern moves
  // to another place, so the few samples a pixel averages are not the same
  // turn of one fixed pattern, which would leave that pattern behind as a
  // faint regular stipple.
  vec2 at = cell + cloudJitter.w * 5.588238;
  float j = fract(52.9829189 * fract(dot(at, vec2(.06711056, .00583715))) + cloudJitter.z);
  gl_FragColor = cloudTrace(cloudEye.xyz, d, j, cloudPass.x, cloudPass.y) * vec4(vec3(cloudPass.z), 1.);
  if (hidden) gl_FragColor.a = -1. - gl_FragColor.a;
}`;
}
const cloudResolveShader = `
uniform sampler2D current, history;
uniform mat4 cloudInverse, cloudPrevious;
// cloudBlend: one over the march's size, the weight of new samples, and
// whether there is history. cloudGrid: this frame's pixel in each block, and
// one over the settled image's size.
uniform vec4 cloudBlend, cloudGrid;
// cloudStride: 1 when every pixel was marched, else 2. cloudBright: the
// luminance of a plainly sunlit cloud as stored, the scale for "too bright".
uniform float cloudStride, cloudBright;
varying vec2 vUv;
float cloudLuma(vec4 c) {
  return dot(c.rgb, vec3(.2126, .7152, .0722));
}
// The history at uv through a Catmull-Rom filter in five bilinear taps: the
// image is turned with the view every frame, and plain bilinear lookups would
// soften it a little more with every turn.
vec4 cloudHistory(vec2 uv) {
  vec2 size = 1. / cloudGrid.zw, pos = uv * size, c = floor(pos - .5) + .5, f = pos - c, f2 = f * f, f3 = f2 * f;
  vec2 w0 = f2 - .5 * (f3 + f), w1 = 1.5 * f3 - 2.5 * f2 + 1., w3 = .5 * (f3 - f2), w2 = 1. - w0 - w1 - w3;
  vec2 w12 = w1 + w2, t0 = (c - 1.) * cloudGrid.zw, t3 = (c + 2.) * cloudGrid.zw, t12 = (c + w2 / w12) * cloudGrid.zw;
  float a = w12.x * w0.y, b = w0.x * w12.y, m = w12.x * w12.y, e = w3.x * w12.y, g = w12.x * w3.y;
  vec4 r = (texture2D(history, vec2(t12.x, t0.y)) * a + texture2D(history, vec2(t0.x, t12.y)) * b + texture2D(history, t12) * m +
    texture2D(history, vec2(t3.x, t12.y)) * e + texture2D(history, vec2(t12.x, t3.y)) * g) / (a + b + m + e + g);
  // The filter's negative lobes can overshoot at a sharp edge.
  return vec4(max(r.rgb, 0.), clamp(r.a, 0., 1.));
}
void main() {
  // Below the horizon there are no clouds to keep.
  vec4 far = cloudInverse * vec4(vUv * 2. - 1., 1., 1.);
  vec3 dir = far.xyz / far.w;
  if (dir.y < -.02 * length(dir)) {
    gl_FragColor = vec4(0., 0., 0., 1.);
    return;
  }
  // This pixel's place among the new samples, in march pixels: whole where
  // it was marched itself, halfway between two or four samples elsewhere.
  vec2 p = floor(gl_FragCoord.xy) - cloudGrid.xy, m = p / cloudStride, texel = cloudBlend.xy, at = (m + .5) * texel;
  // Where this direction stood on the screen in the last frame.
  vec4 was = cloudPrevious * vec4(dir, 0.);
  vec2 uv = was.xy / max(was.w, 1e-6) * .5 + .5;
  if (cloudBlend.w > 0. && was.w > 0. && all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))) {
    // Only the pixels marched this frame take in a new sample, each into its
    // own running average; the others keep the turned history. Mixing in
    // samples interpolated from the neighbours would lay a coarse, striped
    // image over the settled one until many frames had averaged it away.
    // The clouds are as good as at infinity, so the turned history is not
    // held to its new neighbours.
    vec4 old = cloudHistory(uv);
    if (all(equal(mod(p, cloudStride), vec2(0.)))) {
      // A march that grazes a cloud's edge toward the sun or moon can come
      // back far brighter than its neighbours settled: keep such a lone
      // sample from speckling the image while the average is still young.
      vec4 add = texture2D(current, at);
      // A pixel the street hid (cloudMarchShader) takes its sample at four
      // times the weight, or keeps its history where it did not march.
      float blend = cloudBlend.z;
      if (add.a < -.5) {
        blend = add.a < -3. ? 0. : min(4. * blend, 1.);
        add.a = -1. - add.a;
      }
      float cap = 4. * cloudLuma(old) + .3 * cloudBright, lum = cloudLuma(add);
      if (lum > cap) add.rgb *= cap / lum;
      old = mix(old, add, blend);
    }
    gl_FragColor = old;
  } else if (cloudStride < 1.5) {
    // The first frame after a jump: every pixel's own sample, smoothed with a
    // three by three tent that also hides the banding of a short march (each
    // pixel's steps were shifted differently). Each sample counts less the
    // brighter it is, so a lone bright one cannot speckle the image.
    ivec2 c = ivec2(m), top = textureSize(current, 0) - 1;
    vec4 sum = vec4(0.);
    float total = 0.;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec4 tap = texelFetch(current, clamp(c + ivec2(x, y), ivec2(0), top), 0);
        float w = (2. - abs(float(x))) * (2. - abs(float(y))) / (1. + cloudLuma(tap) / max(cloudBright, 1e-4));
        sum += tap * w;
        total += w;
      }
    gl_FragColor = sum / total;
  } else {
    // Turned into view since the last frame: the new samples, interpolated
    // with a tent over their neighbours (the weights of four bilinear taps
    // half a sample either side), leaving out any that did not march.
    ivec2 k0 = ivec2(floor(m)) - 1, top = textureSize(current, 0) - 1;
    vec4 sum = vec4(0.);
    float total = 0.;
    for (int y = 0; y < 4; y++)
      for (int x = 0; x < 4; x++) {
        ivec2 k = k0 + ivec2(x, y);
        vec2 o = vec2(k) - m, w = .5 * (max(1. - abs(o + .5), 0.) + max(1. - abs(o - .5), 0.));
        vec4 tap = texelFetch(current, clamp(k, ivec2(0), top), 0);
        if (tap.a < -3.) continue;
        if (tap.a < -.5) tap.a = -1. - tap.a;
        sum += tap * w.x * w.y;
        total += w.x * w.y;
      }
    gl_FragColor = total > 0. ? sum / total : vec4(0., 0., 0., 1.);
  }
}`;
function cloudTarget(type) {
  return new T.WebGLRenderTarget(1, 1, {
    type,
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  });
}
// Makes the noise, the weather map and the half-resolution targets. Called by
// configureSky() before the sky's materials.
function cloudSetup() {
  const s = cloudState;
  const triangle = new T.BufferGeometry();
  triangle.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  s.screen = new T.Mesh(triangle);
  s.screen.frustumCulled = false;
  s.scene.add(s.screen);
  // How long the GPU takes to draw the noise tells whether it can spare
  // frames drawn only to settle the clouds, until frames drawn back to back
  // tell better (skySettling): software rendering takes tens of milliseconds.
  const gl = renderer.getContext();
  gl.finish();
  const drawing = performance.now();
  cloudUniforms.cloudShape.value = cloudNoise(96, 0);
  cloudUniforms.cloudDetail.value = cloudNoise(64, 1);
  gl.finish();
  s.pace = performance.now() - drawing > 30 ? 100 : 0;
  cloudWeather();
  cloudShadeChunks();
  // Light values above 1 need float targets; without them the march stores a
  // quarter of its light.
  const half = renderer.extensions.has('EXT_color_buffer_float');
  s.scale = half ? 1 : 0.25;
  const type = half ? T.HalfFloatType : T.UnsignedByteType;
  s.march = cloudTarget(type);
  s.history = [cloudTarget(type), cloudTarget(type)];
  s.marchPass = new T.ShaderMaterial({
    vertexShader: cloudVertex,
    fragmentShader: cloudMarchShader(),
    uniforms: {
      ...cloudUniforms,
      skyAway: skyUniforms.skyAway,
      skyDepth: skyUniforms.skyDepth,
      skyDepthNorm: skyUniforms.skyDepthNorm,
      hazeToward: skyUniforms.hazeToward,
      hazeSun: skyUniforms.hazeSun,
      skyGlow: skyUniforms.skyGlow,
      skyAureole: skyUniforms.skyAureole,
      cloudInverse: { value: new T.Matrix4() },
      cloudPrevious: { value: s.previous },
      cloudEye: { value: new T.Vector4() },
      cloudJitter: { value: new T.Vector4() },
      cloudPass: { value: new T.Vector4(18, 3, 0, 0) },
      cloudGrid: { value: s.grid },
      cloudStride: s.stride,
      cloudHide: { value: null },
      cloudHideAt: { value: new T.Vector4() },
    },
    depthTest: false,
    depthWrite: false,
  });
  // The street's mask (cloudHideShader) needs the transmittance stored as
  // is, below 0 too.
  if (half) {
    s.hide = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, generateMipmaps: false });
    s.hidePass = new T.ShaderMaterial({
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: cloudHideShader,
      uniforms: { depth: { value: null }, hideFrom: { value: new T.Vector4(1, 1, 1, 1) } },
      depthTest: false,
      depthWrite: false,
    });
    // Linked now, with the loading card up, rather than in the first frame
    // that keeps a history.
    s.screen.material = s.hidePass;
    renderer.setRenderTarget(s.hide);
    renderer.render(s.scene, s.camera);
    renderer.setRenderTarget(null);
  }
  s.resolvePass = new T.ShaderMaterial({
    vertexShader: cloudVertex,
    fragmentShader: cloudResolveShader,
    uniforms: {
      current: { value: s.march.texture },
      history: { value: null },
      cloudInverse: { value: s.inverse },
      cloudPrevious: { value: s.previous },
      cloudBlend: { value: new T.Vector4() },
      cloudGrid: { value: s.grid },
      cloudStride: s.stride,
      cloudBright: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
  });
  s.ready = true;
}
// Forget the frames before: the light changed or the eye jumped.
function cloudReset() {
  cloudShade.due = true;
  cloudState.frames = 0;
  cloudState.wanted = CLOUD_SETTLE;
  // The settled image shows the old light or place until the next march.
  cloudState.valid = false;
}
// Size the settled image to half the drawing buffer, and the march to half
// of that: each frame marches one pixel of every block of two by two.
function cloudResize() {
  const s = cloudState;
  renderer.getDrawingBufferSize(s.size);
  const w = Math.max(1, Math.ceil(s.size.x / 2)),
    h = Math.max(1, Math.ceil(s.size.y / 2));
  if (s.history[0].width === w && s.history[0].height === h) return;
  for (const t of s.history) t.setSize(w, h);
  s.march.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  s.grid.set(0, 0, 1 / w, 1 / h);
  s.frames = 0;
}
// The clouds for the main view: march, then blend with the turned history.
// Runs from the scene's onBeforeRender, ahead of the main view, and draws
// through renderer.render so the frame readout counts it.
function cloudPass(view, target) {
  const s = cloudState;
  cloudResize();
  const now = performance.now();
  // Drift east with the winter westerlies, only over frames drawn close
  // together (the cirrus drift with the same offset, faster: SKY_HIGH_DRIFT).
  const gap = (now - s.drawn) / 1000;
  s.drawn = now;
  if (gap > 0 && gap < 0.1) cloudUniforms.cloudOffset.value.x -= 4 * gap;
  // The cloud shadows: a new map after a change of light, or once the walker
  // or the drift has carried the view a quarter of the way to its edge.
  const c = cloudShade,
    offset = cloudUniforms.cloudOffset.value,
    reach = c.size / 4;
  if (
    c.due ||
    Math.abs(view.position.x + c.slope.x * CLOUD_BASE + offset.x - c.corner.x - c.size / 2) > reach ||
    Math.abs(view.position.z + c.slope.y * CLOUD_BASE + offset.z - c.corner.y - c.size / 2) > reach
  )
    cloudShadeMake(view.position);
  else cloudShadeFollow();
  // Rotation-only view-projection: the clouds are as good as at infinity.
  s.previous.copy(s.view);
  s.view.multiplyMatrices(view.projectionMatrix, s.rotation.makeRotationFromQuaternion(view.quaternion).invert());
  s.inverse.copy(s.view).invert();
  const moved = view.position.distanceTo(s.eye) > 60,
    turned = !view.quaternion.equals(s.quaternion);
  if (moved) s.frames = 0;
  if (moved || turned || view.position.distanceToSquared(s.eye) > 1e-6) s.wanted = CLOUD_SETTLE;
  // Frames since the view last turned.
  s.calm = moved || turned ? 0 : s.calm + 1;
  s.eye.copy(view.position);
  s.quaternion.copy(view.quaternion);
  // Which pixel of each block to march, in turn; a shift of it within the
  // middle half of the pixel on the R2 sequence (in clip space, where a pixel
  // is 2 / width: wider shifts only add grain where the clouds are crisp); and
  // the step offsets turned by the golden ratio: each pixel's samples spread
  // evenly.
  // k counts the samples of the pixels marched this frame: all of them in the
  // first frame, then one more each round of four frames, so the four pixels
  // of a block take the same shifts in the same order.
  const n = s.frames,
    k = Math.ceil(n / 4),
    m = s.marchPass.uniforms,
    jx = ((0.5 + k * 0.7548776662) % 1) - 0.5,
    jy = ((0.5 + k * 0.5698402909) % 1) - 0.5,
    [ox, oy] = [[0, 0], [1, 1], [1, 0], [0, 1]][n % 4],
    // The first frame after a jump has no history to fill the blocks from,
    // so it marches every pixel, into the history it then replaces.
    full = n === 0,
    march = full ? s.history[s.front] : s.march;
  s.grid.x = ox;
  s.grid.y = oy;
  s.stride.value = full ? 1 : 2;
  m.cloudInverse.value.copy(s.inverse);
  m.cloudJitter.value.set(jx * s.grid.z, jy * s.grid.w, (k * 0.618034) % 1, k % 64);
  m.cloudEye.value.set(view.position.x, view.position.y, view.position.z, n);
  // The first frame after a jump is all there is until the next frames
  // refine it, so it takes half again as many steps. The layer ends at the
  // day's highest top (cloudWeather), so on a winter day of shallow heaps
  // these steps are still shorter than ever they were through the whole
  // layer up to CLOUD_TOP.
  m.cloudPass.value.x = full ? 27 : 18;
  m.cloudPass.value.z = s.scale;
  // Pixels the street hid in the last frame march one round in four
  // (cloudHideShader), once there is a history to keep them in.
  const hideAt = m.cloudHideAt.value,
    depth = s.hide && s.depthOk && !full && postFx.view && postFx.view.depthTexture;
  hideAt.x = 0;
  if (depth) {
    const w = postFx.width,
      h = postFx.height,
      mw = Math.ceil(w / 8),
      mh = Math.ceil(h / 8);
    if (s.hide.width !== mw || s.hide.height !== mh) s.hide.setSize(mw, mh);
    s.hidePass.uniforms.depth.value = depth;
    s.hidePass.uniforms.hideFrom.value.set(s.depthFrom.x, s.depthFrom.y, w, h);
    s.screen.material = s.hidePass;
    renderer.setRenderTarget(s.hide);
    renderer.render(s.scene, s.camera);
    m.cloudHide.value = s.hide.texture;
    hideAt.set(1, k % 4, mw, mh);
  }
  // The angle a pixel of the settled image spans, for the level of detail.
  s.pixel = (2 * Math.tan((view.fov * Math.PI) / 360)) / s.history[0].height;
  cloudUniforms.cloudPixel.value = s.pixel;
  s.screen.material = s.marchPass;
  renderer.setRenderTarget(march);
  renderer.render(s.scene, s.camera);
  const r = s.resolvePass.uniforms,
    into = s.history[1 - s.front];
  r.current.value = march.texture;
  r.history.value = s.history[s.front].texture;
  r.cloudBlend.value.x = 1 / march.width;
  r.cloudBlend.value.y = 1 / march.height;
  // Each marched pixel keeps a running average of its own samples (one from
  // the first frame, then one every four frames), then a steady blend: of
  // the last eight or so while the view turns, so the image keeps up, and
  // of up to 24 once it has rested for a round, so the clouds come clean
  // while life keeps drawing frames.
  r.cloudBlend.value.z = n > 0 ? Math.max(1 / (1 + k), s.calm > 4 ? 1 / 24 : 0.125) : 1;
  r.cloudBlend.value.w = n > 0 ? 1 : 0;
  const sun = cloudUniforms.cloudSun.value;
  r.cloudBright.value = (0.2126 * sun.x + 0.7152 * sun.y + 0.0722 * sun.z) * s.scale;
  s.screen.material = s.resolvePass;
  renderer.setRenderTarget(into);
  renderer.render(s.scene, s.camera);
  s.front = 1 - s.front;
  s.frames++;
  // This frame's view goes into the effects' target, at this share of it.
  s.depthOk = target === postFx.view && !!target;
  s.depthFrom.copy(postFx.shared.viewScale.value);
  cloudUniforms.cloudImage.value = into.texture;
  cloudUniforms.cloudReuseView.value.copy(s.view);
  s.valid = true;
}
// Before every render of the scene: the main view gets the settled clouds;
// any other camera (the water's reflection) marches them directly.
function cloudBeforeRender(r, view, target) {
  const s = cloudState;
  if (!s.ready || !skyDome) return;
  if (view !== camera) {
    skyDome.material = skyDirect;
    cloudUniforms.cloudSteps.value.set(12, 2, 0, 0);
    // The reflection is drawn smaller and rippled: its pixels span more.
    cloudUniforms.cloudPixel.value = 2 * s.pixel;
    // The reflection is captured before the main view draws: the last
    // settled image still fits unless the eye has since jumped.
    cloudUniforms.cloudReuse.value.set(s.valid && camera.position.distanceTo(s.eye) < 60 ? 1 : 0, 1 / s.scale, 0, 0);
    return;
  }
  const face = r.getActiveCubeFace(),
    level = r.getActiveMipmapLevel();
  r.getCurrentViewport(s.viewport);
  cloudPass(view, target);
  r.setRenderTarget(target, face, level);
  skyDome.material = skyComposite;
  cloudUniforms.cloudScreen.value.set(1 / s.viewport.z, 1 / s.viewport.w, 1 / s.scale, 0);
}
// Called at the end of every drawn frame (walk.js): true while the clouds
// want another frame to settle. A device that draws slower than 20 frames a
// second stops asking: there the clouds settle as it draws anyway.
// steady: the previous tick drew a frame too.
function skySettling(steady) {
  const s = cloudState,
    now = performance.now(),
    dt = now - s.asked;
  s.asked = now;
  if (steady) s.pace = !s.pace || dt > s.pace ? dt : s.pace * 0.9 + dt * 0.1;
  if (s.wanted <= 0) return false;
  if (s.pace > 50) {
    s.wanted = 0;
    return false;
  }
  s.wanted--;
  return true;
}
