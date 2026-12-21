// Insert only into the test runner's private copy. Capture exact camera poses
// separately from the live walking profile so PNG encoding cannot affect it.
const { track, points, pose } = require('./route.cjs');

function mount(route, sample) {
  const advance = step, stats = showFrameStats;
  // A bin can be reachable even when its mouth is obstructed. Compare
  // fixture centres after all the nested landmark transforms have run.
  const buildLandmarks = landmarks;
  landmarks = async function () {
    const poles = [], placeLamp = lamp;
    lamp = (x,z,...rest) => {
      poles.push(world(x,z));
      return placeLamp(x,z,...rest);
    };
    try {
      await buildLandmarks();
    } finally {
      lamp = placeLamp;
    }
    for (const bin of streetObjects.bins)
      if (poles.some(([x,z]) => Math.hypot(x-bin.x,z-bin.z)<.48))
        throw Error('Lamp obstructs recycling bin at ' + bin.x + ', ' + bin.z);
  };
  let run = null, frames = 0, last = 0, installed = false;
  const counters = () => ({
    calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    textures: renderer.info.memory.textures, geometry: renderer.info.memory.geometries,
    heapBytes: performance.memory?.usedJSHeapSize ?? null,
    width: renderer.domElement.width, height: renderer.domElement.height,
    scale: dynamicRes.drawn, programs: renderer.info.programs.length,
  });
  const totals = {};
  // renderer.info.autoReset is disabled. Measure by differences, including
  // the two sun cascades which Three draws inside the first scene render.
  function watch(name, fn) {
    return function (...args) {
      const r = renderer.info.render, a = r.calls, b = r.triangles;
      const oldCalls = totals.shadows?.calls || 0, oldTris = totals.shadows?.triangles || 0;
      const result = fn.apply(this, args);
      const t = totals[name] ??= { calls: 0, triangles: 0 };
      t.calls += r.calls - a;
      t.triangles += r.triangles - b;
      if (name !== 'shadows' && totals.shadows) {
        t.calls -= totals.shadows.calls - oldCalls;
        t.triangles -= totals.shadows.triangles - oldTris;
      }
      return result;
    };
  }
  const install = () => {
    renderer.shadowMap.render = watch('shadows', renderer.shadowMap.render);
    reflectGlass = watch('glass', reflectGlass);
    reflectWard = watch('groundAndWater', reflectWard);
    renderView = watch('viewAndPost', renderView);
  };
  let transitions = false;
  step = function (dt) {
    if (!run) return advance(dt);
    const t = run.time = Math.min(run.time + dt, 600);
    if (transitions && t >= 200 * run.weather.length && run.weather.length < 3) {
      const choice = ['fair', 'after', 'rain'][run.weather.length];
      changeWeather(choice);
      setLight(run.weather.length);
      run.weather.push(choice);
    }
    const target = sample(route, t);
    const a = target.yaw, dx = target.x - player.x, dz = target.z - player.z;
    player.yaw = a;
    player.pitch = target.pitch;
    const speed = Math.max(.00001, dt * 2.64);
    stick = [(dx * Math.cos(a) + dz * Math.sin(a)) / speed, (dx * Math.sin(a) - dz * Math.cos(a)) / speed];
    advance(dt);
    stick = [0, 0];
    const error = Math.hypot(player.x - target.x, player.z - target.z);
    run.maxDeviation = Math.max(run.maxDeviation, error);
    if (error > .24) {
      window.__walk.failure = 'Route blocked after ' + t.toFixed(2) + ' seconds';
      run = null;
      throw Error(window.__walk.failure);
    }
    dirty = true;
  };
  showFrameStats = function (now, drew) {
    stats(now, drew);
    if (!drew) return;
    frames++;
    if (!run) return;
    if (last) run.gaps.push(now - last);
    last = now;
    const c = counters();
    for (const key of ['calls', 'triangles', 'textures', 'geometry', 'heapBytes'])
      if (c[key] !== null) run.peak[key] = Math.max(run.peak[key] || 0, c[key]);
    if (Math.floor(run.time) >= run.seconds.length) run.seconds.push({ time: run.time, ...c });
    if (run.time >= 600) {
      run.end = c;
      run.passes = structuredClone(totals);
      window.__walk.done = run;
      run = null;
    }
  };
  window.__walk = {
    get frames() { return frames; },
    get state() { return { ...counters(), post: !!postFx.view, glass: !!glazing.target, frames }; },
    snapshot(p, light) {
      look.life = false;
      look.rich = true;
      if (light !== mode) setLight(light);
      travel([p.name, '', p.x, p.z, p.yaw, p.pitch]);
      if (Math.hypot(player.x - p.x, player.z - p.z) > .01 || !clear(p.x, p.z))
        throw Error('Reference camera obstructed at ' + p.name);
      return frames;
    },
    toggle(on) {
      look.rich = on;
      setLight(mode);
      dirty = true;
      return frames;
    },
    begin(varyWeather = false) {
      transitions = varyWeather;
      travel(stops[0]);
      if (!installed) { install(); installed = true; }
      look.life = true;
      last = 0;
      for (const key in totals) delete totals[key];
      window.__walk.done = null;
      run = { time: 0, weather: [], start: counters(), maxDeviation: 0, peak: {}, gaps: [], seconds: [] };
    },
  };
}
function instrument(html) {
  const marker = 'start().catch(';
  if (html.split(marker).length !== 2) throw Error('Expected one game entry');
  return html.replace(marker, () => 'window.checkInputs = ' + require('./inputs.cjs') + ';\nwindow.checkGlass = ' + require('./glass.cjs') + ';\n(' + mount + ')(' + JSON.stringify(track(points)) + ', ' + pose + ');\n' + marker);
}
module.exports = { instrument, mount };
