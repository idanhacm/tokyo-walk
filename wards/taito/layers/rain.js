// Rain. It falls when the day's weather brings it (weather.js): a steady
// rain or a drizzle, by day or by night, and the streets stay wet after it
// (surfaceWet in surfaces-ground.js) while the crowd walks under umbrellas.
//
// The drops are one instanced draw around the eye: thin streaks, each the
// path of a drop over a 1/30 s exposure, in three boxes of different sizes
// anchored to the world (a drop keeps its place as the eye moves, and wraps
// to the far side of its box past the edge, where it has faded out), so the
// rain is densest near the eye and thins with distance, where the faint far
// streaks blur into a grey veil; more drops fall in the light of the nearest
// lamps and shop fronts, where rain shows most. A drop shows only by the light it scatters,
// mostly forward: invisible against the dark sky, bright in the cone under a
// street lamp, in front of a lit shop and in a car's head lamps, glinting
// when it falls between the eye and a light. By day a drop shows the grey
// sky's light in place of what lies behind it, so the streaks stand out
// against dark doorways, trees and shade and are all but lost against the
// sky. A drizzle's drops are fine and fall slowly. The drops lean and gust with the
// wind (windGust in wind.js) and stop under cover: a map around the walker
// (rainCover) holds the height at which the rain stops, the roofs of the
// buildings and, as in light-canyon.js, the viaduct's deck, the temple's
// eaves and the market stalls' roofs and awnings. From the edges of those
// covers near the walker drops gather and fall (drips), and the ground under
// them is wetter (surfaces-ground.js reads the map's green); after the rain
// the ground under cover dries first.
//
// The rain runs on life time: with life asleep or "Moving people and traffic"
// off it stands as it was. When nothing falls nothing is drawn, and in dry
// weather the mesh is hidden altogether.
// Other layers may read rainState.amount (0 dry, 1 raining, a drizzle
// between) or share its uniform rainState.on, e.g. to wet umbrellas or start
// wipers; rainState.weather holds the light's whole weather (weather.js).
const RAIN_COVER_SIZE = 96,
  RAIN_COVER_RES = 384,
  RAIN_LIGHTS = 16,
  RAIN_BEAMS = 6,
  RAIN_DRIP_SPOTS = 256,
  RAIN_CONES = 12,
  RAIN_CONE_DROPS = 256;
// The boxes of falling drops: half width (m), top (m), how far the box's
// centre lies ahead of the eye (m), and the number of drops in it.
const rainBoxes = [
  [4.5, 7.5, 2.5, 1700],
  [11, 11, 7.5, 2600],
  [24, 15, 17, 2600],
];
const rainState = {
  // The light's weather (weatherAt in weather.js), dry until it is set.
  weather: { name: 'fair', rain: 0, fine: 0, mist: 0, wet: 0, cover: 0 },
  get amount() {
    return rainState.weather.rain;
  },
  // The same as a uniform, for any shader; ground: the rain on the ground
  // and the water (surfaces-ground.js, reflections.js, surfaces-water.js),
  // which thins the rings in a drizzle.
  on: {
    get value() {
      return rainState.weather.rain;
    },
  },
  ground: {
    get value() {
      return rainState.show.ground ? rainState.weather.rain : 0;
    },
  },
  // 1 while the cover map stands for the ground (in the rain and while the
  // ground is wet after it): what lies under cover stays drier.
  covered: {
    get value() {
      const w = rainState.weather;
      return rainState.show.ground && rainState.coverAt && (w.rain > 0 || surfaceWet.value > 0) ? 1 : 0;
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
  // The lights 4 to 35 m off whose light the most drops fall through: x,
  // the light's height, z and its power (less than 0 for a street lamp's,
  // lighting down), in slots that keep their light while it stays.
  cones: Array.from({ length: RAIN_CONES }, () => new T.Vector4()),
  coneLamps: new Array(RAIN_CONES).fill(null),
  ahead: { value: new T.Vector2(0, -1) },
  // The sky's light a drop shows by day (0 at night), how brightly the lamps
  // light the drops (0 by day), how fine the drops are (1 in a drizzle) and
  // whether a drop hides what lies behind it (by day and at golden hour).
  sky: { value: new T.Color(0, 0, 0) },
  lamps: { value: 1 },
  fine: { value: 0 },
  over: { value: 0 },
  screen: { value: new T.Vector3(640, 360, 1) },
  // The cover map: its centre (x, z) and 1 / its size.
  coverFrame: { value: new T.Vector3(0, 0, 1 / RAIN_COVER_SIZE) },
  cover: { value: null },
  coverAt: null,
  coverMode: -1,
  coverFixtures: -1,
  coverTime: 0,
  coverPending: false,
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
// market stalls' roofs) and the viaduct's deck (marked deck: its tracks'
// decks leave slivers between them, which the paint closes).
function rainCovers(x, z, reach) {
  const out = [];
  if (typeof canyonShapes === 'function')
    for (const s of canyonShapes()) if (s && s.x1 > x - reach && s.x0 < x + reach && s.z1 > z - reach && s.z0 < z + reach) out.push(s);
  if (typeof canyonDeck === 'function')
    for (const p of data.rail || [])
      edges(p, (a, b, c, d) => {
        if (Math.max(a, c) < x - reach || Math.min(a, c) > x + reach || Math.max(b, d) < z - reach || Math.min(b, d) > z + reach) return;
        const deck = canyonDeck(a, b, c, d);
        if (deck) out.push({ ring: deck.ring, top: deck.top, under: deck.under, deck: true });
      });
  return out;
}
// Ameyoko's tarps, found by their bulbs: markets.js hangs one (power 0.72)
// 0.2 m inside each tarp's edge and 0.3 m below it; the tarp runs out from
// the shop front past it, its valance hanging 0.2 m below the edge. Each as
// [front x, z, along x, z, out x, z, how far out (m), the edge's height].
function rainTarps(x, z, reach, heights) {
  const tarps = [];
  if (!heights) return tarps;
  for (const f of fixtures.values()) {
    if (f[2] !== 0.72 || f[3] > 2.05 || Math.abs(f[0] - x) > reach || Math.abs(f[1] - z) > reach) continue;
    let best = null;
    const i0 = Math.floor(f[0] / 16),
      j0 = Math.floor(f[1] / 16);
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let j = j0 - 1; j <= j0 + 1; j++)
        for (const ring of solids.get(i * 10000 + j) || []) {
          if (!heights.has(ring)) continue;
          for (let k = 0; k < ring.length; k += 2) {
            const a = ring[k],
              b = ring[k + 1],
              c = ring[(k + 2) % ring.length],
              d = ring[(k + 3) % ring.length],
              len = Math.hypot(c - a, d - b);
            if (len < 0.5) continue;
            const tx = (c - a) / len,
              tz = (d - b) / len,
              s = clamp((f[0] - a) * tx + (f[1] - b) * tz, 0, len),
              px = a + tx * s,
              pz = b + tz * s,
              dist = Math.hypot(f[0] - px, f[1] - pz);
            if (!best || dist < best[0]) best = [dist, px, pz, tx, tz];
          }
        }
    if (!best || best[0] < 0.4 || best[0] > 1.6) continue;
    const [dist, px, pz, tx, tz] = best;
    tarps.push([px, pz, tx, tz, (f[0] - px) / dist, (f[1] - pz) / dist, dist + 0.2, f[3] + 0.3, 1.7]);
  }
  // A tarp spans its bay but the door: from the next tarp along the same
  // front, the bay's width.
  for (const t of tarps) {
    let bay = Infinity;
    for (const o of tarps) {
      if (o === t) continue;
      const along = Math.abs((o[0] - t[0]) * t[2] + (o[1] - t[1]) * t[3]),
        across = Math.abs((o[0] - t[0]) * t[4] + (o[1] - t[1]) * t[5]);
      if (across < 0.6 && along > 1.5) bay = Math.min(bay, along);
    }
    if (bay < 8) t[8] = clamp((bay - Math.min(1.1, bay * 0.4)) / 2, 0.6, 2.3);
  }
  return tarps;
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
    },
    // A tarp's outline, from the shop front out to off metres past its edge.
    tarpRing = (t, off) => {
      const [px, pz, tx, tz, nx, nz, out, , H] = t;
      return [px - tx * H, pz - tz * H, px + tx * H, pz + tz * H, px + tx * H + nx * (out + off), pz + tz * H + nz * (out + off), px - tx * H + nx * (out + off), pz - tz * H + nz * (out + off)];
    };
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  c.fillRect(0, 0, S, S);
  c.setTransform(k, 0, 0, k, (half - x) * k, (half - z) * k);
  c.lineJoin = 'round';
  const covers = rainCovers(x, z, reach),
    heights = typeof canyonHeights === 'function' ? canyonHeights() : null,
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
  const tarps = rainTarps(x, z, reach, heights);
  // The wet band where the drips land, just outside each cover's edge.
  c.strokeStyle = 'rgb(0,255,0)';
  c.fillStyle = 'rgb(0,255,0)';
  c.lineWidth = 0.9;
  for (const s of covers)
    if (s.under > 0 && !s.deck) {
      trace(s.ring);
      c.stroke();
    }
  for (const t of tarps) {
    trace(tarpRing(t, 0.4));
    c.fill();
  }
  // Covers, then what stands solid: the rain stops at the top of each.
  c.lineWidth = 0.8;
  for (const s of covers) {
    c.fillStyle = c.strokeStyle = `rgb(${byte(s.top)},0,0)`;
    trace(s.ring);
    c.fill();
    if (s.deck) c.stroke();
  }
  for (const t of tarps) {
    c.fillStyle = `rgb(${byte(t[7] + 0.22)},0,0)`;
    trace(tarpRing(t, 0));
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
  rainState.coverFixtures = fixtures.size;
  rainDripSpots(x, z, covers, tarps, c);
}
// Drip spots every 0.4 m along the edges of the covers within 26 m, where
// the ground just outside is open to the sky, and every 0.3 m along the
// tarps' valances: nearest first.
function rainDripSpots(x, z, covers, tarps, c) {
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
    // A spot's seed comes from where it is, so that it drips in the same
    // rhythm whichever list it is in.
    rnd = (u, v) => (((Math.round(u * 20) * 73856093) ^ (Math.round(v * 20) * 19349663)) >>> 0) / 4294967296,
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
              spots.push([Math.hypot(u - x, v - z), u + nx * side * (out - 0.12), v + nz * side * (out - 0.12), under, rnd(u, v)]);
              break;
            }
          }
        }
      }
    };
  for (const s of covers) if (s.under > 0 && !s.deck) edge(s.ring, s.under, 0.3);
  for (const [px0, pz0, tx, tz, nx, nz, out, low, H] of tarps)
    for (let s = -H + 0.15; s < H; s += 0.3) {
      const u = px0 + tx * s + nx * (out + 0.03),
        v = pz0 + tz * s + nz * (out + 0.03);
      if (Math.hypot(u - x, v - z) > 26 || !open(u + nx * 0.3, v + nz * 0.3)) continue;
      spots.push([Math.hypot(u - x, v - z), u, v, low - 0.2, rnd(u, v)]);
    }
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
    // A street lamp lights downward; a shop's light spreads out of it.
    s.lights[i].set(u, h - 0.2, v, h >= 3.4 ? -p : p);
  }
  s.lightCount.value = n;
  // The lamps and shop lights 4 to 35 m off, nearest first (a street lamp
  // counting as nearer): a light keeps its slot while it stays.
  const reach = (f) => Math.hypot(f[0] - x, f[1] - z) / (f[3] >= 3.4 ? 1.5 : 1),
    lamps = s.near
      .filter((f) => f[2] >= 0.45 && Math.hypot(f[0] - x, f[1] - z) > 4 && Math.hypot(f[0] - x, f[1] - z) < 35)
      .sort((a, b) => reach(a) - reach(b))
      .slice(0, RAIN_CONES);
  for (let i = 0; i < RAIN_CONES; i++) if (s.coneLamps[i] && !lamps.includes(s.coneLamps[i])) s.coneLamps[i] = null;
  for (const f of lamps)
    if (!s.coneLamps.includes(f)) s.coneLamps[s.coneLamps.indexOf(null)] = f;
  for (let i = 0; i < RAIN_CONES; i++) {
    const f = s.coneLamps[i];
    if (f) s.cones[i].set(f[0], f[3] - 0.2, f[1], f[3] >= 3.4 ? -f[2] : f[2]);
    else s.cones[i].set(0, 0, 0, 0);
  }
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
// A tileable sheet of the rings that drops make on standing water (after
// Lagarde's rain ripples): 44 drops on a 256 texel tile, each a disc of 20
// to 32 texels: R 1 at its centre falling to 0 at its rim, G and B the way
// out from the centre, A when in its cycle the drop lands.
function rainRippleTexture() {
  if (rainState.ripples.value) return rainState.ripples.value;
  const S = 256,
    rnd = random(9157),
    bytes = new Uint8Array(S * S * 4),
    best = new Float32Array(S * S);
  for (let k = 0; k < S * S; k++) (bytes[k * 4 + 1] = 128), (bytes[k * 4 + 2] = 128);
  for (let n = 0; n < 44; n++) {
    const cx = rnd() * S,
      cy = rnd() * S,
      R = 20 + rnd() * 12,
      t = rnd();
    for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++)
      for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
        const dx = x + 0.5 - cx,
          dy = y + 0.5 - cy,
          d = Math.hypot(dx, dy);
        if (d >= R) continue;
        const k = ((y + S) % S) * S + ((x + S) % S),
          v = 1 - d / R;
        if (v <= best[k]) continue;
        best[k] = v;
        bytes[k * 4] = Math.round(255 * v);
        bytes[k * 4 + 1] = Math.round(127.5 + (127.5 * dx) / Math.max(d, 1e-3));
        bytes[k * 4 + 2] = Math.round(127.5 + (127.5 * dy) / Math.max(d, 1e-3));
        bytes[k * 4 + 3] = Math.round(255 * t);
      }
  }
  const tex = new T.DataTexture(bytes, S, S);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = T.NoColorSpace;
  tex.needsUpdate = true;
  rainState.ripples.value = tex;
  return tex;
}
// GLSL for the ground and the water (surfaces-ground.js, reflections.js and
// surfaces-water.js), after rainGroundShader() adds its uniforms.
// A texture-free drop sample for 16-unit street shaders. A jittered centre
// and phase per cell keep the rings fixed to the ground as the eye moves.
// The radius fits inside each cell, so even the furthest rings meet at zero.
// The second, rotated layer below breaks up the grid.
const rainDropMath = `
vec4 rainDropAt(vec2 q) {
  vec2 tile = q * 6.;
  uvec3 seed = uvec3(ivec2(floor(tile)), 9157);
  seed = seed * 1664525u + 1013904223u;
  seed ^= seed.yzx * seed.zxy;
  seed ^= seed >> 16u;
  vec3 jitter = vec3(seed & 65535u) / 65536.;
  vec2 d = fract(tile) - .5 - (jitter.xy - .5) * .32;
  float r = length(d);
  return vec4(max(0., 1. - r / .34), .5 + .5 * d / max(r, .0001), jitter.z);
}`;
const rainDropSheet = `
uniform sampler2D rainRipples;
vec4 rainDropAt(vec2 q) { return textureLod(rainRipples, q, 0.); }
`;
const rainGroundGlsl = `
#define RAIN_GROUND
uniform sampler2D rainCover;
uniform float rainGround, rainClock, rainCovered;
uniform vec3 rainCoverFrame;
// The cover map at p: the height at which the rain stops (m) and the wet
// band where the drips from a cover's edge land.
vec2 rainCoverAt(vec2 p) {
  vec2 c = (p - rainCoverFrame.xy) * rainCoverFrame.z + .5;
  if (any(lessThan(c, vec2(0.))) || any(greaterThan(c, vec2(1.)))) return vec2(0.);
  return textureLod(rainCover, c, 0.).rg * vec2(32., 1.);
}
// The rings spreading where drops land on standing water, from two layers
// of the ripple sheet: the tilt of the surface (xy, up to about 1) and the
// splash of a drop as it lands (z). foot: the pixel's footprint in metres;
// the rings fade as they grow too fine for it. In a drizzle (rainGround
// below 1) fewer drops land each round.
vec3 rainRipple(vec2 p, float foot) {
  vec3 sum = vec3(0.);
  float keep = 1. - smoothstep(.012, .045, foot);
  if (keep <= 0.) return sum;
  for (int i = 0; i < 2; i++) {
    vec2 q = i == 0 ? p * 1.13 : mat2(.8, .6, -.6, .8) * p * 1.41 + .37;
    vec4 r = rainDropAt(q);
    float cycle = r.a + rainClock * 1.25 + float(i) * .5, age = fract(cycle);
    float wave = sin(clamp((r.r - 1. + age) * 9., 0., 3.) * 3.14159) * r.r * max(0., 1. - age * 1.3);
    wave *= step(fract(sin(floor(cycle) * 12.9898 + r.a * 78.233) * 43758.5453), rainGround);
    sum.xy += (r.gb * 2. - 1.) * wave;
    sum.z += smoothstep(.8, .96, r.r) * (1. - smoothstep(0., .08, age));
  }
  return sum * keep;
}`;
// Adds the rain's uniforms and GLSL to a ground or water shader.
function rainGroundShader(shader, compact = false) {
  if (!compact) {
    rainRippleTexture();
    shader.uniforms.rainRipples = rainState.ripples;
  }
  rainCoverTexture();
  Object.assign(shader.uniforms, {
    rainCover: rainState.cover,
    rainCoverFrame: rainState.coverFrame,
    rainGround: rainState.ground,
    rainCovered: rainState.covered,
    rainClock: rainState.time,
  });
  return (compact ? rainDropMath : rainDropSheet) + rainGroundGlsl;
}
// The GLSL of the falling drops and the drips.
function rainVertexShader() {
  return `
uniform float rainTime, rainOn, rainLightCount, rainBeamCount, rainDripCount, rainLamps, rainFine;
uniform vec3 rainSky;
uniform vec4 rainLights[${RAIN_LIGHTS}];
uniform vec4 rainBeams[${RAIN_BEAMS}];
uniform vec4 rainCones[${RAIN_CONES}];
uniform vec2 rainAhead;
uniform vec3 rainScreen, rainCoverFrame;
uniform sampler2D rainCover, rainDrips;
uniform float lampPower;
uniform vec2 streetCenter;
uniform sampler2D streetField;
attribute vec4 drop;
varying vec3 vLight;
varying vec3 vStreak;
varying float vCover;
/* rain wind */
// Light scattered toward the eye by a drop at P, over the light falling on
// it: a lobe forward (the light behind the drop) and a little every way.
float rainPhase(vec3 toLight, vec3 toEye) {
  float c = dot(-toLight, toEye);
  float q = 1.36 - 1.2 * c;
  return .07 + .18 / (q * sqrt(q));
}
// A light at L.xyz of power |L.w|: a street lamp (w < 0) lights the cone
// below it; a shop's light falls out of it every way.
// (Past 4 m its light on the drops thins faster, to a quarter past 12 m,
// so that the drops far from any light stay dark against the sky.)
float rainLamp(vec3 P, vec3 toEye, vec4 L) {
  vec3 d = L.xyz - P;
  float d2 = dot(d, d) + .3;
  vec3 l = d * inversesqrt(d2);
  float cone = L.w < 0. ? smoothstep(.05, .55, l.y) : 1.;
  return abs(L.w) * cone * rainPhase(l, toEye) / d2 * (1. - .75 * smoothstep(16., 144., d2));
}
vec3 rainLit(vec3 P, vec3 toEye, float cone) {
  vec3 lit = vec3(0.);
  if (cone >= 0.) lit.r = rainLamp(P, toEye, rainCones[int(cone)]);
  else
    for (int i = 0; i < ${RAIN_LIGHTS}; i++) {
      if (float(i) >= rainLightCount) break;
      lit.r += rainLamp(P, toEye, rainLights[i]);
    }
  lit = lit.r * rainLamps * vec3(1., .8, .55);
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
  // The lamps' pools beyond the nearest few, from the street's light field,
  // under the lamps; and the city's glow, faint.
  vec2 fuv = (P.xz - streetCenter) / 96. + .5;
  if (all(greaterThan(fuv, vec2(0.))) && all(lessThan(fuv, vec2(1.))))
    lit += vec3(1., .72, .45) * lampPower * .025 * textureLod(streetField, fuv, 0.).g * (1. - smoothstep(2.5, 6., P.y));
  return lit + vec3(.0015, .0018, .0024);
}
float rainFloor(vec2 p) {
  vec2 c = (p - rainCoverFrame.xy) * rainCoverFrame.z + .5;
  if (any(lessThan(c, vec2(0.))) || any(greaterThan(c, vec2(1.)))) return 0.;
  return textureLod(rainCover, c, 0.).r * 32.;
}
void main() {
  float kind = floor(drop.w), seed = fract(drop.w), cone = -1.;
  vec3 P, vel;
  float fade = rainOn, width = .0016;
  if (kind > 3.5) {
    // A drop in the light of a lamp or a shop front: in a disc round it,
    // densest at its middle (under a street lamp as wide as the lamp is high),
    // falling from a little above the light.
    cone = floor(drop.x * ${RAIN_CONES}.);
    vec4 L = rainCones[int(cone)];
    if (L.w == 0.) { gl_Position = vec4(0., 0., 2., 1.); return; }
    float lamp = step(L.w, 0.), top = mix(max(3.4, L.y + 1.2), L.y + .3, lamp), H = top, speed = mix(4. + 3. * seed, 1.3 + 1.1 * seed, rainFine);
    float fall = drop.y * H + speed * rainTime, cycle = floor(fall / H), age = fall - cycle * H;
    vec2 h = fract(vec2(fract(drop.x * ${RAIN_CONES}.), drop.z) + cycle * vec2(.7548777, .5698403));
    vec2 base = L.xz + mix(2.6, L.y * .85, lamp) * h.x * vec2(cos(6.2832 * h.y), sin(6.2832 * h.y));
    float G = windGust(base, windTime);
    vec2 drift = windDir * (.6 + 2.2 * G) * min(1., windTime * .4);
    vec2 xz = base + drift * (age / speed);
    P = vec3(xz.x, top - age, xz.y);
    vel = vec3(drift.x, -speed, drift.y);
    // Near the eye the drops of the boxes are enough.
    fade *= (1. - smoothstep(top - .8, top, P.y)) * (1. - smoothstep(25., 35., distance(L.xz, cameraPosition.xz))) * smoothstep(3., 6., distance(P, cameraPosition));
    width = mix(.0012 + .0012 * seed, .0005 + .0004 * seed, rainFine);
  } else if (kind < 2.5) {
    vec3 box = kind < .5 ? vec3(${rainBoxes[0].slice(0, 3).map((v) => v.toFixed(1)).join(', ')}) : kind < 1.5 ? vec3(${rainBoxes[1].slice(0, 3).map((v) => v.toFixed(1)).join(', ')}) : vec3(${rainBoxes[2].slice(0, 3).map((v) => v.toFixed(1)).join(', ')});
    float R = box.x, top = box.y, H = top + .6;
    // Drops of 0.5 to 2 mm fall at 4 to 7 m/s; a drizzle's, 0.2 to 0.5 mm,
    // at 1.3 to 2.4 m/s.
    float speed = mix(4. + 3. * seed, 1.3 + 1.1 * seed, rainFine);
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
    width = mix(.0012 + .0012 * seed, .0005 + .0004 * seed, rainFine);
  } else {
    // A drip: a drop gathers at the edge of a cover, hangs and falls.
    float i = floor(drop.x * ${RAIN_DRIP_SPOTS}.);
    if (i >= rainDripCount) { gl_Position = vec4(0., 0., 2., 1.); return; }
    vec4 spot = texelFetch(rainDrips, ivec2(int(i), 0), 0);
    float rate = .8 + 1.2 * fract(spot.w * 7.3 + drop.y * 1.3);
    float phase = fract(rainTime * rate + spot.w + drop.y * .5);
    float drop2 = sqrt(2. * spot.z / 9.8), falling = drop2 * rate;
    float t = phase / rate;
    P = vec3(spot.x, spot.z - .01, spot.y);
    vel = vec3(0., -.05, 0.);
    if (phase < falling) {
      P.y -= 4.9 * t * t;
      vel.y = -9.8 * t - .05;
    } else fade *= .25 + .5 * smoothstep(falling, 1., phase);
    width = .0045;
  }
  // Held off below the cover over it (a drip falls clear of its own), and
  // gone at the ground.
  float floorY = kind < 2.5 || kind > 3.5 ? rainFloor(P.xz) : 0.;
  if (P.y < floorY + .01 || P.y < 0.) fade = 0.;
  vec3 V = cameraPosition - P;
  float dist = length(V);
  fade *= smoothstep(.45, 1.2, dist);
  // Only drops in front of the eye, and in view.
  vec4 head = viewMatrix * vec4(P, 1.);
  if (fade < .002 || head.z > -.3) { gl_Position = vec4(0., 0., 2., 1.); return; }
  // The streak: the drop's path over the exposure, at least a pixel wide (a
  // drop is less) and as much fainter. Close drops are out of focus.
  vec4 tail = viewMatrix * vec4(P - vel / 30., 1.);
  tail.z = min(tail.z, -.25);
  vec4 h = projectionMatrix * head, t = projectionMatrix * tail;
  vec2 hs = h.xy / h.w, ts = t.xy / t.w;
  if (any(greaterThan(min(hs, ts), vec2(1.02))) || any(lessThan(max(hs, ts), vec2(-1.02)))) { gl_Position = vec4(0., 0., 2., 1.); return; }
  vec3 lit = rainLit(P, V / dist, cone);
  vec2 dir = (hs - ts) * rainScreen.xy;
  float len = length(dir);
  dir = len > .01 ? dir / len : vec2(0., 1.);
  float blur = .006 * (1. - smoothstep(.6, 2.4, dist));
  float px = (width + blur) * rainScreen.z / dist;
  float wpx = max(px, rainScreen.z * .0011 + .9);
  // (A streak finer than a pixel spreads its light over one, as the lens
  // and the eye's own blur would, a little more than in proportion.)
  float strength = pow(min(1., px / wpx), .6) * fade / (1. + 4. * blur / (width + blur));
  // The drops in a lamp's light stand for the many more that fall there; a
  // drip, a big drop beside the bulbs, glints as it hangs and falls. By day
  // a drop shows the sky's light where it covers what lies behind it
  // (vCover), the finer drops of a drizzle as many more.
  float cover = strength * (1. + 1.5 * rainFine) * (kind > 2.5 && kind < 3.5 ? 2. : 1.);
  vLight = lit * strength * (cone >= 0. ? 6. : kind > 2.5 ? 12. : 3.) * (1. + 1.5 * rainFine) + rainSky * cover;
  vCover = cover;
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
uniform float rainGain, rainOver;
varying vec3 vLight;
varying vec3 vStreak;
varying float vCover;
void main() {
  float across = 1. - vStreak.x * vStreak.x;
  float along = smoothstep(-vStreak.z, vStreak.z, vStreak.y) * (1. - smoothstep(1. - vStreak.z, 1. + vStreak.z, vStreak.y));
  float shape = across * across * along;
  // By day (rainOver) a drop hides what it covers and shows its own light
  // there instead (premultiplied over: the light, then its share); at night
  // it only adds the light it scatters.
  if (rainOver > .5) gl_FragColor = vec4(vLight / max(vCover, 1e-4), clamp(vCover * shape * rainGain, 0., 1.));
  else gl_FragColor = vec4(vLight * rainGain * shape, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  if (rainOver > .5) gl_FragColor.rgb *= gl_FragColor.a;
}`;
// Builds the drops' mesh on first use (wind.js, whose GLSL it shares, comes
// later in the build).
function rainSetup() {
  if (rainState.mesh) return rainState.mesh;
  const counts = rainBoxes.map((b) => b[3]),
    drips = RAIN_DRIP_SPOTS * 2,
    cones = RAIN_CONES * RAIN_CONE_DROPS,
    total = counts.reduce((a, b) => a + b, 0) + drips + cones,
    seeds = new Float32Array(total * 4),
    rnd = random(2713);
  let n = 0;
  counts.forEach((count, kind) => {
    for (let i = 0; i < count; i++, n++) seeds.set([rnd(), rnd(), rnd(), kind + Math.min(0.999, rnd())], n * 4);
  });
  for (let i = 0; i < drips; i++, n++) seeds.set([(Math.floor(i / 2) + 0.5) / RAIN_DRIP_SPOTS, (i % 2) * 0.5, 0, 3 + rnd() * 0.999], n * 4);
  for (let i = 0; i < cones; i++, n++) seeds.set([(Math.floor(i / RAIN_CONE_DROPS) + Math.min(0.999, rnd())) / RAIN_CONES, rnd(), rnd(), 4 + Math.min(0.999, rnd())], n * 4);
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
    rainCones: { value: rainState.cones },
    rainAhead: rainState.ahead,
    rainScreen: rainState.screen,
    rainCover: rainState.cover,
    rainCoverFrame: rainState.coverFrame,
    rainDrips: rainState.drips,
    rainDripCount: rainState.dripCount,
    rainGain: { value: 1 },
    rainOver: rainState.over,
    rainSky: rainState.sky,
    rainLamps: rainState.lamps,
    rainFine: rainState.fine,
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
    blendSrc: T.OneMinusDstColorFactor,
    blendDst: T.OneFactor,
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
  // Shown by rainWeather() while it rains or the ground is wet.
  mesh.visible = false;
  rainState.drops = total;
  mesh.onBeforeRender = (r, s, cam) => rainFrame(r, cam);
  scene.add(mesh);
  rainState.mesh = mesh;
  return mesh;
}
const rainScratch = { v: new T.Vector3(), size: new T.Vector2() };
// Before each draw of the view while the rain falls or the ground is wet
// after it: whether drops fall, and the uniforms; the cover map in either.
function rainFrame(r, cam) {
  const s = rainState,
    g = s.mesh.geometry,
    w = s.weather;
  if (cam !== camera) {
    g.instanceCount = 0;
    return;
  }
  const falling = w.rain > 0 && s.show.drops;
  g.instanceCount = falling ? s.drops : 0;
  const { x, z } = cam.position;
  // Painted at once where there is none to hand (the light changes, a
  // journey), else while the page is idle, every 12 m walked and as the
  // shops' lights stream in: the map reaches 48 m, the drops 41 m.
  const now = performance.now(),
    moved = s.coverAt ? Math.hypot(x - s.coverAt[0], z - s.coverAt[1]) : Infinity;
  if (s.coverMode !== mode || moved > 30) {
    s.coverTime = now;
    rainCoverPaint(x, z);
  } else if (!s.coverPending && (moved > 12 || (s.coverFixtures !== fixtures.size && now - s.coverTime > 2000))) {
    s.coverPending = true;
    s.coverTime = now;
    (window.requestIdleCallback || setTimeout)(
      () => {
        s.coverPending = false;
        if (s.mesh.visible) rainCoverPaint(camera.position.x, camera.position.z);
      },
      { timeout: 300 },
    );
  }
  if (!falling) return;
  cam.getWorldDirection(rainScratch.v);
  const l = Math.hypot(rainScratch.v.x, rainScratch.v.z);
  if (l > 1e-3) s.ahead.value.set(rainScratch.v.x / l, rainScratch.v.z / l);
  // The drawing buffer's half size and its focal length, in pixels.
  const target = r.getRenderTarget(),
    size = target ? rainScratch.size.set(target.width, target.height) : r.getDrawingBufferSize(rainScratch.size);
  s.screen.value.set(size.x / 2, size.y / 2, size.y / 2 / Math.tan((cam.fov * PI) / 360));
  // Drawn straight to the screen (Rich effects off), the drops add to colours
  // already through the tone curve, where a little light shows far more over
  // a bright shop front than it does added before the curve: there they are
  // screened over what lies behind them instead. By day and at golden hour
  // a drop covers what lies behind it (premultiplied over).
  const material = s.mesh.material,
    over = mode !== 2;
  s.over.value = over ? 1 : 0;
  if (over) {
    material.blending = T.CustomBlending;
    material.blendSrc = T.OneFactor;
    material.blendDst = T.OneMinusSrcAlphaFactor;
  } else {
    material.blending = target ? T.AdditiveBlending : T.CustomBlending;
    material.blendSrc = T.OneMinusDstColorFactor;
    material.blendDst = T.OneFactor;
  }
  // By day a fine streak covers little of a pixel and shows mostly against
  // dark doorways, trees and shade.
  material.uniforms.rainGain.value = over ? 0.42 : target ? 1 : 0.85;
  // The lamps light the drops when they are lit; by day only the sky.
  if (s.lamps.value > 0) rainLightsNear(x, z);
  else {
    s.lightCount.value = 0;
    for (const c of s.cones) c.set(0, 0, 0, 0);
    s.coneLamps.fill(null);
  }
  if (mode !== 0) rainBeamsNear(x, z);
  else s.beamCount.value = 0;
}
// The light's weather has been set (weatherLight in weather.js): show the
// mesh while the rain falls or the ground is wet after it (for the cover
// map), and light the drops for the light.
function rainWeather(live=false) {
  const s = rainState,
    w = s.weather;
  if (!s.mesh) return;
  s.mesh.visible = w.rain > 0 || surfaceWet.value > 0;
  if (!s.mesh.visible) s.mesh.geometry.instanceCount = 0;
  s.fine.value = w.fine;
  s.lamps.value = typeof localLighting === 'object' ? Math.min(1, localLighting.amount.value / 1.55) : mode === 2 ? 1 : 0;
  // By day a drop shows the grey sky round it, a little less than the sky
  // itself (it sees the buildings too); late in the afternoon a darker sky.
  const grey = typeof weather === 'object' ? weather.grey[mode].away : [0.3, 0.3, 0.32],
    k = mode === 0 ? 0.85 : mode === 1 ? 0.7 : 0;
  s.sky.value.setRGB(grey[0] * k, grey[1] * k, grey[2] * k);
  s.over.value = mode !== 2 ? 1 : 0;
  // A new light wants a new cover map.
  if (!live) s.coverMode = -1;
}
// The rain moves while it falls and life is awake.
lifeMovers.push({
  move() {
    return rainState.weather.rain > 0 && !!rainState.mesh && rainState.mesh.visible && rainState.show.drops;
  },
});
rainSetup();
