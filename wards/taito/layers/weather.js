// The weather of the day. Tokyo in December is mostly dry and clear, with
// grey days, the odd day of drizzle or mist and about five days of rain in
// the month (more in the rainy season), and the streets stay wet for hours
// after the rain stops. Each day (the Tokyo date the sky follows, cloudDay in
// src/clouds.js) is given a weather for each of the three lights, from midday
// through the late afternoon to the night, so that rain can set in during
// the afternoon or clear away by evening while one light keeps one weather:
// it changes only with the light or the date, never under the walker's eyes.
// The day number seeds it, so everyone sees the same weather on the same day.
// ?weather=fair, overcast, drizzle, mist, rain or after (wet streets after
// rain) in the address pins one weather for every light, as ?sky= pins the
// sky.
//
// A grey, drizzly, misty or rainy day hides the sky under a sheet of cloud
// (the 'overcast' kind of CLOUD_DAYS); the sky's colours, the haze, the sun
// and the sky's light follow (weatherSky and weatherLight, called by
// src/sky.js), the rain falls (rain.js), the ground is wet as long as the
// rain left it (surfaceWet in surfaces-ground.js), and the crowd carries its
// umbrellas open or furled (weatherUmbrellas, people-crowd.js). Mist and
// drizzle at night put halos round the lamps and shop lights (weatherHalos).
//
// A light's weather: rain (0 dry to 1 a steady rain: the drops, rings and
// wipers), fine (1 for a drizzle's small slow drops), mist (0 to 1: the haze
// thickens and lamps get halos), wet (the ground: 1 soaked, drying toward 0
// in the hours after the rain) and cover (1 under a grey sheet of cloud).

// The day's plan: its kind, the weather of each light and whether the sky is
// overcast by day. Runs while src/clouds.js picks the day's sky, before this
// file's own lines have run, so it keeps its tables to itself. warm is the
// season (0 in late January, 1 in late July); search the address's query.
function weatherPlan(day, warm, search = '') {
  const S = (name, rain, fine, mist, wet) => ({ name, rain, fine, mist, wet, cover: 0 }),
    fair = S('fair', 0, 0, 0, 0),
    grey = S('overcast', 0, 0, 0, 0),
    drizzle = S('drizzle', 0.45, 1, 0.4, 0.72),
    mist = S('mist', 0, 0, 1, 0.38),
    rain = S('rain', 1, 0, 0.18, 1),
    after = (wet) => S('after', 0, 0, 0, wet);
  // The kinds of day, with their shares in December and in the rainy
  // season, and the weather of each light (midday, late afternoon, night).
  // Rain falls on about one day in six in December; drizzle and mist come
  // on some grey days.
  const days = [
    ['fair', 0.7, 0.42, [fair, fair, fair]],
    ['grey', 0.05, 0.05, [grey, grey, grey]],
    ['drizzle', 0.025, 0.04, [grey, drizzle, drizzle]],
    ['drizzly morning', 0.015, 0.02, [drizzle, grey, grey]],
    ['misty night', 0.03, 0.03, [grey, grey, mist]],
    ['rain', 0.04, 0.11, [rain, rain, rain]],
    ['rain coming', 0.035, 0.08, [grey, drizzle, rain]],
    ['rain clearing', 0.035, 0.07, [rain, after(0.85), after(0.45)]],
    ['morning rain', 0.025, 0.06, [after(0.8), after(0.45), after(0.15)]],
    ['night rain', 0.03, 0.06, [fair, fair, rain]],
  ];
  const pinned = /[?&]weather=(\w+)/.exec(search),
    named = /[?&]sky=([a-z]\w*)/.exec(search),
    pins = { fair: fair, overcast: grey, drizzle: drizzle, mist: mist, rain: rain, after: after(0.75) };
  let name, lights;
  if (pinned && pins[pinned[1]]) {
    name = pinned[1];
    lights = [0, 1, 2].map(() => pins[name]);
  } else {
    let h = Math.imul(day ^ 0x2c1b3cc5, 0x297a2d39);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = (h ^ (h >>> 13)) >>> 0;
    const share = (d) => d[1] + (d[2] - d[1]) * warm,
      total = days.reduce((a, d) => a + share(d), 0);
    let pick = (h / 4294967296) * total,
      chosen = days[0];
    for (const d of days)
      if ((pick -= share(d)) < 0) {
        chosen = d;
        break;
      }
    [name, , , lights] = chosen;
    // A sky named in the address (?sky=fair) keeps its look: the day stays
    // dry under it, and under ?sky=overcast it is grey at least.
    if (named && named[1] === 'overcast') lights = lights.map((w, n) => (n < 2 && w.name === 'fair' ? grey : w));
    else if (named && lights.some((w, n) => n < 2 && w.name !== 'fair' && w.name !== 'after')) {
      name = 'fair';
      lights = [fair, fair, fair];
    }
  }
  // The sheet of cloud stands all day when it rains, drizzles, mists or is
  // grey by day; after a morning's rain the sky may have cleared. At night a
  // low ceiling lit by the city stands over rain, mist and grey skies.
  const overcast = lights.some((w, n) => n < 2 && w.name !== 'fair' && w.name !== 'after');
  lights = lights.map((w, n) => ({
    ...w,
    cover: n < 2 ? (overcast ? 1 : 0) : w.name === 'fair' ? 0 : w.name === 'after' ? 0.5 : 1,
  }));
  return { name, lights, overcast, pinned: !!(pinned && pins[pinned[1]]) };
}

const weather = {
  plan: cloudDay.weather || weatherPlan(cloudDay.day, cloudDay.warm),
  // The overcast sky per light: its colours in linear light, toward which the
  // clear sky's turn as the cover rises; the haze, sun and sky light follow
  // in weatherSky and weatherLight. By day a bright, even grey a little
  // lighter overhead; late in the afternoon a darker grey with a trace of
  // warmth to the west; at night a low ceiling lit orange-grey by the city.
  grey: [
    { zenith: [0.46, 0.48, 0.52], away: [0.36, 0.375, 0.4], lit: [0.62, 0.63, 0.66], shade: [0.3, 0.32, 0.36], below: [0.08, 0.078, 0.075], env: 0.5 },
    { zenith: [0.16, 0.16, 0.18], away: [0.21, 0.19, 0.19], lit: [0.55, 0.46, 0.4], shade: [0.12, 0.12, 0.14], below: [0.07, 0.055, 0.045], env: 0.32 },
    { zenith: [0.024, 0.018, 0.014], away: [0.1, 0.072, 0.05], lit: [0.006, 0.006, 0.008], shade: [0.006, 0.006, 0.008], below: [0.07, 0.05, 0.034], env: 0.75 },
  ],
  halos: null,
  haloAt: null,
};
// The weather of light n.
function weatherAt(n) {
  return weather.plan.lights[n];
}
// The sky's table of light n (skyModes in src/sky.js) under its weather: the
// clear sky greyed toward the overcast one as the cover rises, the sun's
// disc, glow and aureole hidden behind the cloud, no cirrus or stars above
// it, and the haze thickened by the rain's veil and the mist: the far city
// greys out sooner, and the mist lies low.
function weatherSky(n, s) {
  const w = weatherAt(n),
    c = w.cover,
    veil = Math.max(w.rain * (1 - 0.5 * w.fine), 0) * 0.0012 + w.mist * (n === 2 ? 0.0026 : 0.0032);
  if (!c && !veil) return s;
  const g = weather.grey[n],
    mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
    away = mix(s.away, g.away, c);
  return {
    ...s,
    zenith: mix(s.zenith, g.zenith, c),
    away,
    toward: mix(s.toward, away, c),
    forward: s.forward,
    density: s.density * (1 + 0.35 * c) + veil,
    height: s.height + (150 - s.height) * w.mist * 0.6,
    disc: [s.disc[0] * (1 - c), s.disc[1] * (1 - c), s.disc[2] * (1 - c), s.disc[3]],
    glow: [s.glow[0] * (1 - c), s.glow[1] * (1 - c), s.glow[2] * (1 - c), s.glow[3]],
    aureole: [s.aureole[0] * (1 - c), s.aureole[1] * (1 - c), s.aureole[2] * (1 - c), s.aureole[3]],
    lit: mix(s.lit, g.lit, c),
    shade: mix(s.shade, g.shade, c),
    below: mix(s.below, g.below, c),
    haze: s.haze * (1 + c),
    cirrus: [s.cirrus[0], s.cirrus[1], s.cirrus[2], s.cirrus[3] * (1 - c)],
    stars: s.stars * (1 - c),
    env: s.env + (g.env - s.env) * c,
  };
}
// After setLight() has lit light n as on a clear day (src/sky.js calls this
// last): the weather's light. Under the sheet the sun is all but gone and
// the sky's light comes evenly from everywhere, soft, flat and a little
// blue-grey by day, so shadows fade to a trace; the exposure opens up as a
// camera's would. Then the rain, the wet ground and the halos follow.
function weatherLight(n, live=false) {
  // A light switch gives us a fresh base. Interpolating the weather must
  // never multiply the previous frame's dimming or snap the eye meter.
  if (!live) {
    weather.base={sun:sun.intensity,ambient:ambient.intensity,
      sky:ambient.color.clone(),ground:ambient.groundColor.clone(),exposure:renderer.toneMappingExposure};
    if(weather.drying) {
      const target=weatherAt(n);
      weather.residual=target.name==='after' ? 0 : target.wet;
      weather.moisture=Math.max(weather.moisture,weather.residual);
    }
  } else {
    const b=weather.base;
    sun.intensity=b.sun; ambient.intensity=b.ambient;
    ambient.color.copy(b.sky); ambient.groundColor.copy(b.ground);
    renderer.toneMappingExposure=b.exposure;
  }
  const w = weatherAt(n),
    c = w.cover;
  rainState.weather = w;
  if (c > 0 && n < 2) {
    sun.intensity *= 1 - 0.95 * c;
    ambient.color.lerp(color(n ? 0xb4b2b6 : 0xc4ccd8), c);
    ambient.groundColor.lerp(color(n ? 0x8a8078 : 0x9c968e), c);
    ambient.intensity *= 1 + (n ? 0.15 : 0.35) * c;
    renderer.toneMappingExposure *= 1 + (n ? 0.25 : 0.35) * c;
  }
  // Mist and the rain's veil soften the moon's light too.
  else if (c > 0) sun.intensity *= 1 - 0.7 * c;
  if (typeof rainWeather === 'function') rainWeather(live);
  weatherHaloFrame();
}
// How many in the crowd carry an umbrella, for light n, as [open, open or
// furled]: most walk under one in the rain, half in a drizzle, a few open
// one in the mist; once it has stopped, or under a grey sky, some carry one
// furled. Null on a dry day or night, when hardly anyone carries one.
function weatherUmbrellas(n) {
  const w = weatherAt(n);
  if (w.rain > 0.6) return [0.78, 0.86];
  if (w.rain > 0) return [0.5, 0.66];
  if (w.mist > 0.5) return [0.06, 0.2];
  if (w.wet > 0.2) return [0, 0.26];
  if (w.cover > 0.5) return [0, 0.1];
  return null;
}
// The crowd's rain (people-body.js: umbrellas that shed drops, hair and
// shoulders darkened in the open) follows the rain, not the night:
// people-crowd.js still writes 1 at night, which this reading overrides.
if (typeof peopleWetUniform === 'function')
  Object.defineProperty(peopleWetUniform(), 'value', {
    get: () => Math.min(1, rainState.weather.rain * (1.4 - 0.6 * rainState.weather.fine)),
    set() {},
    configurable: true,
  });

// Halos. In mist or drizzle at night (and fainter in the rain) the droplets
// in the air scatter the light of the lamps and shop fronts into a soft glow
// round each: one instanced draw of a billboard at each of the street lamps
// within 120 m and the shop lights within 45 m (WEATHER_HALOS at most, chosen
// again every 8 m walked or as fixtures stream in), its glow a tight core and
// a wide faint skirt, dimmer in the haze with distance. Nothing is drawn in
// dry air or by day.
const WEATHER_HALOS = 64;
function weatherHalos() {
  if (weather.halos) return weather.halos;
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const lights = new T.InstancedBufferAttribute(new Float32Array(WEATHER_HALOS * 4), 4);
  lights.setUsage(T.DynamicDrawUsage);
  g.setAttribute('light', lights);
  g.instanceCount = 0;
  const material = new T.ShaderMaterial({
    name: 'Halos',
    uniforms: { haloLook: { value: new T.Vector4() } },
    vertexShader: `
// x: the glow's strength, y: its reach (m), z: the haze per metre.
uniform vec4 haloLook;
// The light: where it is, and its power (negative for a street lamp).
attribute vec4 light;
varying vec2 vAt;
varying float vGlow;
void main() {
  // A street lamp's bulb hangs under its head; a shop's light fills its front.
  float lamp = step(light.w, 0.), power = abs(light.w), reach = haloLook.y * (.75 + .5 * min(power, 1.5)) * mix(1.25, 1., lamp);
  vec4 view = viewMatrix * vec4(light.xyz - vec3(0., .15 * lamp, 0.), 1.);
  float dist = length(view.xyz);
  // In front of the eye only, and never closer than the glow's own reach.
  if (view.z > -reach - .3) { gl_Position = vec4(0., 0., 2., 1.); return; }
  vAt = position.xy;
  vGlow = haloLook.x * power * exp(-haloLook.z * dist) * smoothstep(.5, 3., dist - reach);
  view.xy += position.xy * reach;
  gl_Position = projectionMatrix * view;
}`,
    fragmentShader: `
varying vec2 vAt;
varying float vGlow;
void main() {
  float r2 = dot(vAt, vAt);
  if (r2 > 1.) discard;
  // A tight core and a wide skirt, both gone at the quad's edge.
  float glow = (.55 * exp(-r2 * 9.) + .45 * exp(-r2 * 2.6)) * (1. - r2) * (1. - r2);
  gl_FragColor = vec4(vec3(1., .78, .52) * vGlow * glow, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    fog: false,
  });
  material.customProgramCacheKey = () => 'halos';
  const mesh = new T.Mesh(g, material);
  mesh.name = 'halos';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  mesh.onBeforeRender = (r, s, cam) => {
    if (cam === camera) weatherHaloLights(cam.position.x, cam.position.z);
  };
  scene.add(mesh);
  weather.halos = mesh;
  return mesh;
}
// The lights the halos stand at, nearest first (a street lamp counting as
// nearer), with the field-only lights of streets-life.js left out.
function weatherHaloLights(x, z) {
  const at = weather.haloAt;
  if (at && Math.hypot(x - at[0], z - at[1]) < 8 && at[2] === fixtures.size) return;
  weather.haloAt = [x, z, fixtures.size];
  const near = [];
  for (const f of fixtures.values()) {
    const [u, v, p, h] = f,
      lamp = h >= 3.4,
      d = Math.hypot(u - x, v - z);
    if (!f[4] && p >= 0.45 && d < (lamp ? 120 : 45)) near.push([lamp ? d / 1.5 : d, u, v, p, h]);
  }
  near.sort((a, b) => a[0] - b[0]);
  const g = weather.halos.geometry,
    lights = g.attributes.light;
  g.instanceCount = Math.min(WEATHER_HALOS, near.length);
  for (let i = 0; i < g.instanceCount; i++) {
    const [, u, v, p, h] = near[i];
    lights.setXYZW(i, u, h - 0.2, v, h >= 3.4 ? -p : p);
  }
  lights.needsUpdate = true;
}
// Shows the halos for the light's weather: brighter and wider in mist than
// in a drizzle or the rain, and only where the lamps are lit.
function weatherHaloFrame() {
  const w = rainState.weather,
    lamps = typeof localLighting === 'object' ? localLighting.amount.value : 0,
    strength = (w.mist + 0.35 * w.rain) * Math.min(1, lamps / 1.55);
  if (strength < 0.05 && !weather.halos) return;
  const mesh = weatherHalos();
  mesh.visible = strength >= 0.05;
  mesh.material.uniforms.haloLook.value.set(0.8 * strength, 1.1 + 1.4 * w.mist, typeof scene === 'object' && scene.fog ? scene.fog.density * 1.5 : 0.002, 0);
}
