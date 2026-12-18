// Rain. The streets are wet at night (surfaceWet in surfaces-ground.js) and
// the crowd walks under umbrellas: a light, steady Tokyo night rain falls.
//
// The drops are one instanced draw around the eye: thin streaks, each the
// path of a drop over a 1/30 s exposure, in three boxes of different sizes
// anchored to the world (a drop keeps its place as the eye moves, and wraps
// to the far side of its box past the edge, where it has faded out), so the
// rain is densest near the eye and thins with distance, where the faint far
// streaks blur into a grey veil. A drop shows only by the light it scatters,
// mostly forward: invisible against the dark sky, bright in the cone under a
// street lamp, in front of a lit shop and in a car's head lamps, glinting
// when it falls between the eye and a light. The drops lean and gust with the
// wind (windGust in wind.js) and stop under cover: a map around the walker
// (rainCover) holds the height at which the rain stops, the roofs of the
// buildings and, as in light-canyon.js, the viaduct's deck, the temple's
// eaves and the market stalls' roofs and awnings. From the edges of those
// covers near the walker drops gather and fall (drips), and the ground under
// them is wetter (surfaces-ground.js reads the map's green).
//
// The rain runs on life time: with life asleep or "Moving people and traffic"
// off it stands as it was. By day and at golden hour nothing is drawn.
// Other layers may read rainState.amount (0 dry, 1 raining) or share its
// uniform rainState.on, e.g. to wet umbrellas or start wipers.
const RAIN_COVER_SIZE = 96,
  RAIN_COVER_RES = 384,
  RAIN_LIGHTS = 16,
  RAIN_BEAMS = 6,
  RAIN_DRIP_SPOTS = 256;
// The boxes of falling drops: half width (m), top (m), how far the box's
// centre lies ahead of the eye (m), and the number of drops in it.
const rainBoxes = [
  [4.5, 7.5, 2.5, 1700],
  [11, 11, 7.5, 2600],
  [24, 15, 17, 2600],
];
const rainState = {
  get amount() {
    return mode === 2 ? 1 : 0;
  },
  // The same as a uniform, for any shader; ground: the rain on the ground
  // and the water (surfaces-ground.js, reflections.js, surfaces-water.js).
  on: {
    get value() {
      return mode === 2 ? 1 : 0;
    },
  },
  ground: {
    get value() {
      return mode === 2 && rainState.show.ground ? 1 : 0;
    },
  },
  // Life time, wrapped every 2048 s so the drops keep their precision.
  time: {
    get value() {
      return lifeTime.value % 2048;
    },
  },
  // Switches for measuring the parts' cost.
  show: { drops: true, ground: true },
  mesh: null,
  drops: 0,
  lights: Array.from({ length: RAIN_LIGHTS }, () => new T.Vector4()),
  lightCount: { value: 0 },
  beams: Array.from({ length: RAIN_BEAMS }, () => new T.Vector4()),
  beamCount: { value: 0 },
  ahead: { value: new T.Vector2(0, -1) },
  screen: { value: new T.Vector3(640, 360, 1) },
  // The cover map: its centre (x, z) and 1 / its size.
  coverFrame: { value: new T.Vector3(0, 0, 1 / RAIN_COVER_SIZE) },
  cover: { value: null },
  coverAt: null,
  coverMode: -1,
  coverCanvas: null,
  drips: { value: null },
  dripCount: { value: 0 },
  dripData: null,
  // Fixtures within reach of the last place the list was made.
  near: [],
  nearAt: null,
  nearKnown: -1,
  lightsAt: null,
  ripples: { value: null },
};
// The cover map's texture, painted on a canvas: R the height at which the
// rain stops (over 32 m), G the wet band under the edge of a cover, where
// the drips fall.
function rainCoverTexture() {
  if (rainState.cover.value) return rainState.cover.value;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = RAIN_COVER_RES;
  rainState.coverCanvas = canvas;
  const tex = new T.CanvasTexture(canvas);
  tex.flipY = false;
  tex.generateMipmaps = false;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.colorSpace = T.NoColorSpace;
  tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
  rainState.cover.value = tex;
  // Drip spots: x, z, the height they fall from, and a seed.
  const data = new Float32Array(RAIN_DRIP_SPOTS * 4);
  const drips = new T.DataTexture(data, RAIN_DRIP_SPOTS, 1, T.RGBAFormat, T.FloatType);
  drips.minFilter = drips.magFilter = T.NearestFilter;
  drips.needsUpdate = true;
  rainState.dripData = data;
  rainState.drips.value = drips;
  return tex;
}
// The covers near (x, z) that hold the rain off below their underside, as
// [ring, top, under], from the canyon's shapes (temple halls and gates, the
// market stalls' roofs) and the viaduct's deck.
function rainCovers(x, z, reach) {
  const out = [];
  if (typeof canyonShapes === 'function')
    for (const s of canyonShapes()) if (s && s.x1 > x - reach && s.x0 < x + reach && s.z1 > z - reach && s.z0 < z + reach) out.push(s);
  if (typeof canyonDeck === 'function')
    for (const p of data.rail || [])
      edges(p, (a, b, c, d) => {
        if (Math.max(a, c) < x - reach || Math.min(a, c) > x + reach || Math.max(b, d) < z - reach || Math.min(b, d) > z + reach) return;
        const deck = canyonDeck(a, b, c, d);
        if (deck) out.push(deck);
      });
  return out;
}
// Paints the cover map around (x, z), and finds the drip spots along the
// edges of the covers within 26 m of the walker.
function rainCoverPaint(x, z) {
  rainCoverTexture();
  x = Math.round(x);
  z = Math.round(z);
  const S = RAIN_COVER_RES,
    k = S / RAIN_COVER_SIZE,
    half = RAIN_COVER_SIZE / 2,
    c = rainState.coverCanvas.getContext('2d', { willReadFrequently: true }),
    reach = half + 4,
    byte = (h) => Math.round(clamp(h / 32, 0, 1) * 255),
    trace = (ring) => {
      c.beginPath();
      c.moveTo(ring[0], ring[1]);
      for (let i = 2; i < ring.length; i += 2) c.lineTo(ring[i], ring[i + 1]);
      c.closePath();
    };
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  c.fillRect(0, 0, S, S);
  c.setTransform(k, 0, 0, k, (half - x) * k, (half - z) * k);
  c.lineJoin = 'round';
  const covers = rainCovers(x, z, reach),
    awnings = [];
  // Ameyoko's shops keep their awnings out over the street (light-canyon.js).
  const heights = typeof canyonHeights === 'function' ? canyonHeights() : null,
    built = [],
    seen = new Set();
  for (let i = Math.floor((x - reach) / 16); i <= Math.floor((x + reach) / 16); i++)
    for (let j = Math.floor((z - reach) / 16); j <= Math.floor((z + reach) / 16); j++)
      for (const ring of solids.get(i * 10000 + j) || []) {
        if (seen.has(ring)) continue;
        seen.add(ring);
        const b = heights && heights.get(ring);
        if (b) built.push(b);
      }
  if (typeof marketStreet === 'function' && typeof marketStreets === 'object')
    for (const b of built) if (marketStreet(b.x, b.z, marketStreets.ameyoko, 22)) awnings.push(b);
  // The wet band where the drips land, just outside each cover's edge.
  c.strokeStyle = 'rgb(0,255,0)';
  c.lineWidth = 0.9;
  for (const s of covers)
    if (s.under > 0) {
      trace(s.ring);
      c.stroke();
    }
  c.lineWidth = 3.5 + 0.9;
  for (const b of awnings) {
    trace(b.p);
    c.stroke();
  }
  // Covers, then what stands solid: the rain stops at the top of each.
  c.lineWidth = 3.5;
  c.strokeStyle = `rgb(${byte(3.1)},0,0)`;
  for (const b of awnings) {
    trace(b.p);
    c.stroke();
  }
  for (const s of covers) {
    c.fillStyle = `rgb(${byte(s.top)},0,0)`;
    trace(s.ring);
    c.fill();
  }
  for (const b of built) {
    c.fillStyle = `rgb(${byte(b.height)},0,0)`;
    trace(b.p);
    c.fill();
  }
  c.restore();
  rainState.cover.value.needsUpdate = true;
  rainState.coverFrame.value.set(x, z, 1 / RAIN_COVER_SIZE);
  rainState.coverAt = [x, z];
  rainState.coverMode = mode;
  rainDripSpots(x, z, covers, awnings, c);
}
// Drip spots every 0.4 m along the edges of the covers within 26 m, where
// the ground just outside is open to the sky: nearest first.
function rainDripSpots(x, z, covers, awnings, c) {
  const S = RAIN_COVER_RES,
    k = S / RAIN_COVER_SIZE,
    half = RAIN_COVER_SIZE / 2,
    px = c.getImageData(0, 0, S, S).data,
    open = (u, v) => {
      const i = Math.floor((u - x + half) * k),
        j = Math.floor((v - z + half) * k);
      return i >= 0 && j >= 0 && i < S && j < S && px[(j * S + i) * 4] === 0;
    },
    spots = [],
    rnd = random(Math.round(x * 31 + z * 17) >>> 0),
    edge = (ring, under, out) => {
      for (let i = 0; i < ring.length; i += 2) {
        const a = ring[i],
          b = ring[i + 1],
          cc = ring[(i + 2) % ring.length],
          d = ring[(i + 3) % ring.length],
          len = Math.hypot(cc - a, d - b);
        if (len < 0.2) continue;
        const nx = (d - b) / len,
          nz = (a - cc) / len;
        for (let s = 0.2; s < len; s += 0.4) {
          const u = a + ((cc - a) * s) / len,
            v = b + ((d - b) * s) / len;
          if (Math.hypot(u - x, v - z) > 26) continue;
          // The edge's outward side: open ground either way round the ring.
          for (const side of [1, -1]) {
            const ou = u + nx * side * out,
              ov = v + nz * side * out;
            if (open(ou, ov)) {
              spots.push([Math.hypot(u - x, v - z), u + nx * side * (out - 0.12), v + nz * side * (out - 0.12), under, rnd()]);
              break;
            }
          }
        }
      }
    };
  for (const s of covers) if (s.under > 0) edge(s.ring, s.under, 0.3);
  for (const b of awnings) edge(b.p, 2.65, 1.75 + 0.3);
  spots.sort((p, q) => p[0] - q[0]);
  const data = rainState.dripData,
    n = Math.min(RAIN_DRIP_SPOTS, spots.length);
  for (let i = 0; i < n; i++) data.set([spots[i][1], spots[i][2], spots[i][3], spots[i][4]], i * 4);
  rainState.dripCount.value = n;
  rainState.drips.value.needsUpdate = true;
}
// The fixtures within 60 m of where the list was made (every 15 m walked or
// as fixtures stream in), and the nearest RAIN_LIGHTS of them to the eye.
function rainLightsNear(x, z) {
  const s = rainState;
  if (!s.nearAt || Math.hypot(x - s.nearAt[0], z - s.nearAt[1]) > 15 || s.nearKnown !== fixtures.size) {
    s.nearAt = [x, z];
    s.nearKnown = fixtures.size;
    s.near.length = 0;
    for (const f of fixtures.values()) if (Math.abs(f[0] - x) < 60 && Math.abs(f[1] - z) < 60) s.near.push(f);
    s.lightsAt = null;
  }
  if (s.lightsAt && Math.hypot(x - s.lightsAt[0], z - s.lightsAt[1]) < 1) return;
  s.lightsAt = [x, z];
  const best = s.near
    .map((f) => [Math.hypot(f[0] - x, f[1] - z) / Math.max(0.2, f[2]), f])
    .filter((e) => e[0] < 40)
    .sort((a, b) => a[0] - b[0]);
  const n = Math.min(RAIN_LIGHTS, best.length);
  for (let i = 0; i < n; i++) {
    const [u, v, p, h] = best[i][1];
    // A lamp on a pole lights downward; a shop's light spreads out of it.
    s.lights[i].set(u, h - 0.2, v, h >= 4 ? -p : p);
  }
  s.lightCount.value = n;
}
// The head lamps of the nearest moving cars with their lights on.
function rainBeamsNear(x, z) {
  const s = rainState;
  let n = 0;
  if (typeof traffic === 'object' && traffic && Array.isArray(traffic.cars)) {
    const near = [];
    for (const c of traffic.cars) {
      if (!c || !c.seen || !Number.isFinite(c.x)) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < 45) near.push([d, c]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, c] of near) {
      if (n >= RAIN_BEAMS) break;
      const e = traffic.models && traffic.models[c.m];
      if (e && e.bike) continue;
      const half = (c.len || 4) / 2;
      s.beams[n++].set(c.x + c.hx * half, c.z + c.hz * half, c.hx, c.hz);
    }
  }
  s.beamCount.value = n;
}
// The GLSL of the falling drops and the drips.
function rainVertexShader() {
  return `
uniform float rainTime, rainOn, rainLightCount, rainBeamCount, rainDripCount;
uniform vec4 rainLights[${RAIN_LIGHTS}];
uniform vec4 rainBeams[${RAIN_BEAMS}];
uniform vec2 rainAhead;
uniform vec3 rainScreen, rainCoverFrame;
uniform sampler2D rainCover, rainDrips;
uniform float lampPower;
uniform vec2 streetCenter;
uniform sampler2D streetField;
attribute vec4 drop;
varying vec3 vLight;
varying vec3 vStreak;
/* rain wind */
// Light scattered toward the eye by a drop at P, over the light falling on
// it: a lobe forward (the light behind the drop) and a little every way.
float rainPhase(vec3 toLight, vec3 toEye) {
  float c = dot(-toLight, toEye);
  return .07 + .5 * .36 / pow(1.36 - 1.2 * c, 1.5);
}
vec3 rainLit(vec3 P, vec3 toEye) {
  vec3 lit = vec3(0.);
  for (int i = 0; i < ${RAIN_LIGHTS}; i++) {
    if (float(i) >= rainLightCount) break;
    vec4 L = rainLights[i];
    vec3 d = L.xyz - P;
    float d2 = dot(d, d) + .3;
    vec3 l = d * inversesqrt(d2);
    // A street lamp lights the cone below it; a shop's light falls out of it.
    float cone = L.w < 0. ? smoothstep(.05, .55, l.y) : 1.;
    lit += abs(L.w) * cone * rainPhase(l, toEye) / d2;
  }
  lit *= vec3(1., .8, .55);
  for (int i = 0; i < ${RAIN_BEAMS}; i++) {
    if (float(i) >= rainBeamCount) break;
    vec4 B = rainBeams[i];
    vec3 d = vec3(B.x, .65, B.y) - P;
    float d2 = dot(d, d) + .4;
    vec3 l = d * inversesqrt(d2);
    // Two low beams, along the heading, a little down.
    float beam = smoothstep(.88, .985, dot(-l.xz, B.zw) * inversesqrt(max(1e-4, 1. - l.y * l.y))) * smoothstep(-.18, .04, l.y) * (1. - smoothstep(.1, .3, l.y));
    lit += vec3(.95, .93, .88) * 9. * beam * rainPhase(l, toEye) / d2;
  }
  // The lamps' pools beyond the nearest few, from the street's light field.
  vec2 fuv = (P.xz - streetCenter) / 96. + .5;
  if (all(greaterThan(fuv, vec2(0.))) && all(lessThan(fuv, vec2(1.))))
    lit += vec3(1., .72, .45) * lampPower * .05 * textureLod(streetField, fuv, 0.).g * exp(-abs(P.y - 2.5) * .38);
  return lit + vec3(.006, .007, .009);
}
float rainFloor(vec2 p) {
  vec2 c = (p - rainCoverFrame.xy) * rainCoverFrame.z + .5;
  if (any(lessThan(c, vec2(0.))) || any(greaterThan(c, vec2(1.)))) return 0.;
  return textureLod(rainCover, c, 0.).r * 32.;
}
void main() {
  float kind = floor(drop.w), seed = fract(drop.w);
  vec3 P, vel;
  float fade = rainOn, width = .0016;
  if (kind < 2.5) {
    vec3 box = kind < .5 ? vec3(${rainBoxes[0].slice(0, 3).map((v) => v.toFixed(1)).join(', ')}) : kind < 1.5 ? vec3(${rainBoxes[1].slice(0, 3).map((v) => v.toFixed(1)).join(', ')}) : vec3(${rainBoxes[2].slice(0, 3).map((v) => v.toFixed(1)).join(', ')});
    float R = box.x, top = box.y, H = top + .6;
    // Drops of 0.5 to 2 mm fall at 4 to 7 m/s.
    float speed = 4. + 3. * seed;
    float fall = drop.y * H + speed * rainTime, cycle = floor(fall / H), age = fall - cycle * H;
    vec2 base = fract(drop.xz + cycle * vec2(.7548777, .5698403)) * 2. * R;
    vec2 C = cameraPosition.xz + rainAhead * box.z;
    vec2 P0 = C - R + mod(base - C + R, 2. * R);
    // The wind carries them, harder in a gust; the breeze rises as life wakes.
    float G = windGust(P0, windTime);
    vec2 drift = windDir * (.6 + 2.2 * G) * min(1., windTime * .4);
    vec2 xz = C - R + mod(base + drift * (age / speed) - C + R, 2. * R);
    P = vec3(xz.x, top - age, xz.y);
    vel = vec3(drift.x, -speed, drift.y);
    vec2 rel = abs(xz - C) / R;
    fade *= (1. - smoothstep(.7, 1., max(rel.x, rel.y))) * (1. - smoothstep(top - 2., top, P.y));
    width = .0012 + .0012 * seed;
  } else {
    // A drip: a drop gathers at the edge of a cover, hangs and falls.
    float i = floor(drop.x * ${RAIN_DRIP_SPOTS}.);
    if (i >= rainDripCount) { gl_Position = vec4(0., 0., 2., 1.); return; }
    vec4 spot = texelFetch(rainDrips, ivec2(int(i), 0), 0);
    float rate = .55 + .9 * fract(spot.w * 7.3 + drop.y * 3.1);
    float phase = fract(rainTime * rate + spot.w + drop.y * .5);
    float drop2 = sqrt(2. * spot.z / 9.8), falling = drop2 * rate;
    float t = phase / rate;
    P = vec3(spot.x, spot.z - .01, spot.y);
    vel = vec3(0., -.05, 0.);
    if (phase < falling) {
      P.y -= 4.9 * t * t;
      vel.y = -9.8 * t - .05;
    } else fade *= smoothstep(falling, 1., phase) * .6;
    width = .0028;
  }
  // Held off below the cover over it, and gone at the ground.
  float floorY = rainFloor(P.xz);
  if (P.y < floorY + .01 || P.y < 0.) fade = 0.;
  vec3 V = cameraPosition - P;
  float dist = length(V);
  fade *= smoothstep(.45, 1.2, dist);
  // Only drops in front of the eye.
  vec4 head = viewMatrix * vec4(P, 1.);
  if (fade < .002 || head.z > -.3) { gl_Position = vec4(0., 0., 2., 1.); return; }
  vec3 lit = rainLit(P, V / dist);
  // The streak: the drop's path over the exposure, at least a pixel wide (a
  // drop is less) and as much fainter. Close drops are out of focus.
  vec4 tail = viewMatrix * vec4(P - vel / 30., 1.);
  tail.z = min(tail.z, -.25);
  vec4 h = projectionMatrix * head, t = projectionMatrix * tail;
  vec2 hs = h.xy / h.w, ts = t.xy / t.w;
  vec2 dir = (hs - ts) * rainScreen.xy;
  float len = length(dir);
  dir = len > .01 ? dir / len : vec2(0., 1.);
  float blur = .006 * (1. - smoothstep(.6, 2.4, dist));
  float px = (width + blur) * rainScreen.z / dist;
  float wpx = max(px, rainScreen.z * .0011 + .9);
  float strength = min(1., px / wpx) * fade / (1. + 4. * blur / (width + blur));
  vLight = lit * strength * 2.4;
  vec2 corner = position.xy;
  vec4 clip = corner.y < .5 ? h : t;
  vec2 across = vec2(-dir.y, dir.x) * corner.x * wpx * .5;
  vec2 along = dir * (corner.y < .5 ? 1. : -1.) * wpx * .5;
  clip.xy += (across + along) / rainScreen.xy * clip.w;
  gl_Position = clip;
  // Across the streak from -1 to 1; along it from 0 at the drop to 1 at the
  // end of its path, and the soft ends' length in those units.
  float e = wpx * .5 / max(len, .5);
  vStreak = vec3(corner.x, corner.y < .5 ? -e : 1. + e, e);
}`;
}
const rainFragmentShader = `
varying vec3 vLight;
varying vec3 vStreak;
void main() {
  float across = 1. - vStreak.x * vStreak.x;
  float along = smoothstep(-vStreak.z, vStreak.z, vStreak.y) * (1. - smoothstep(1. - vStreak.z, 1. + vStreak.z, vStreak.y));
  gl_FragColor = vec4(vLight * across * across * along, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// Builds the drops' mesh on first use (wind.js, whose GLSL it shares, comes
// later in the build).
function rainSetup() {
  if (rainState.mesh) return rainState.mesh;
  const counts = rainBoxes.map((b) => b[3]),
    drips = RAIN_DRIP_SPOTS * 2,
    total = counts.reduce((a, b) => a + b, 0) + drips,
    seeds = new Float32Array(total * 4),
    rnd = random(2713);
  let n = 0;
  counts.forEach((count, kind) => {
    for (let i = 0; i < count; i++, n++) seeds.set([rnd(), rnd(), rnd(), kind + Math.min(0.999, rnd())], n * 4);
  });
  for (let i = 0; i < drips; i++, n++) seeds.set([(Math.floor(i / 2) + 0.5) / RAIN_DRIP_SPOTS, (i % 2) * 0.5 + rnd() * 0.1, 0, 3 + rnd() * 0.999], n * 4);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('drop', new T.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = 0;
  rainCoverTexture();
  const uniforms = {
    rainTime: rainState.time,
    windTime: lifeTime,
    rainOn: rainState.on,
    rainLights: { value: rainState.lights },
    rainLightCount: rainState.lightCount,
    rainBeams: { value: rainState.beams },
    rainBeamCount: rainState.beamCount,
    rainAhead: rainState.ahead,
    rainScreen: rainState.screen,
    rainCover: rainState.cover,
    rainCoverFrame: rainState.coverFrame,
    rainDrips: rainState.drips,
    rainDripCount: rainState.dripCount,
    lampPower: localLighting.amount,
    streetCenter: localLighting.center,
    streetField: localLighting.field,
  };
  const material = new T.ShaderMaterial({
    name: 'Rain',
    uniforms,
    vertexShader: rainVertexShader(),
    fragmentShader: rainFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    fog: false,
  });
  // The wind's GLSL, once wind.js has run.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('/* rain wind */', windGlsl);
  };
  material.customProgramCacheKey = () => 'rain';
  const mesh = new T.Mesh(g, material);
  mesh.name = 'rain';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  rainState.drops = total;
  mesh.onBeforeRender = (r, s, cam) => rainFrame(r, cam);
  scene.add(mesh);
  rainState.mesh = mesh;
  return mesh;
}
const rainScratch = { v: new T.Vector3(), size: new T.Vector2() };
// Before each draw of the view: whether it rains, and the uniforms.
function rainFrame(r, cam) {
  const s = rainState,
    g = s.mesh.geometry;
  if (mode !== 2 || cam !== camera || !s.show.drops) {
    g.instanceCount = 0;
    return;
  }
  g.instanceCount = s.drops;
  const { x, z } = cam.position;
  cam.getWorldDirection(rainScratch.v);
  const l = Math.hypot(rainScratch.v.x, rainScratch.v.z);
  if (l > 1e-3) s.ahead.value.set(rainScratch.v.x / l, rainScratch.v.z / l);
  // The drawing buffer's half size and its focal length, in pixels.
  const target = r.getRenderTarget(),
    size = target ? rainScratch.size.set(target.width, target.height) : r.getDrawingBufferSize(rainScratch.size);
  s.screen.value.set(size.x / 2, size.y / 2, size.y / 2 / Math.tan((cam.fov * PI) / 360));
  if (!s.coverAt || s.coverMode !== mode || Math.hypot(x - s.coverAt[0], z - s.coverAt[1]) > 16) rainCoverPaint(x, z);
  rainLightsNear(x, z);
  rainBeamsNear(x, z);
}
// The rain moves while it falls and life is awake.
lifeMovers.push({
  move() {
    return mode === 2 && !!rainState.mesh;
  },
});
rainSetup();
