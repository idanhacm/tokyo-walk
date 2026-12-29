// Check that boats on the Sumida turn smoothly and their wakes stay astern.
//   node tests/sumida-boats/turns.cjs preview.html [--metal]
// See README.md here.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith('.html'));
if (!file) {
  console.error('Usage: node tests/sumida-boats/turns.cjs preview.html [--metal]');
  process.exit(2);
}
const TURN = 0.5, // degrees of heading in 1/15 s
  STERN = 0.5; // metres a bus's wake origin moves in 1/15 s

// A temporary copy of the ward that hands its boats to the test.
function instrument() {
  const html = fs.readFileSync(file, 'utf8'),
    from = 'function boatsReady() {';
  if (html.split(from).length !== 2) throw new Error(`Expected once in the ward: ${from}`);
  return html.replace(
    from,
    () => `window.__river = () => ({ boats, boatRuns, boatAt, boatsPlace, boatsReady, waterLane, player, camera, inside, data, lifeTime });
${from}`,
  );
}

// Runs in the page, in one task, so no frame moves the boats in between.
function measure() {
  const { boats, boatRuns, boatAt, boatsPlace, boatsReady, waterLane, player, camera, inside, data, lifeTime } = window.__river();
  if (!boatsReady() || !boats.lines) return { missing: true };
  const deg = (r) => (r * 180) / Math.PI,
    turn = (a, b) => Math.abs(((((b - a) % 360) + 540) % 360) - 180);
  const pose = (line, s) => {
    const [x, z, h] = boatAt(line, s, [0, 0, 0]);
    return { x, z, h: deg(h) };
  };
  const river = data.water.find(([o]) => inside(255, -40, o));
  const wet = (x, z) => inside(x, z, river[0]) && !river.slice(1).some((hole) => inside(x, z, hole));
  const WET_STEP = 5; // metres between checks against the water's long outline
  const lanes = {};
  for (const [kind, v, , , lane, dir] of boatRuns) {
    const line = boats.lines[lane];
    if (lanes[lane] && lanes[lane].v >= v) continue;
    const r = (lanes[lane] = { kind, v, knots: line.cum.length - 2, len: line.len, over: 0, knot15: 0, knot60: 0, sweep: 0, dry: 0, hull: 0, checked: 0 });
    for (const hz of [15, 60])
      for (let i = 1; i < line.cum.length - 1; i++) {
        const d = turn(pose(line, line.cum[i] - v / hz / 2).h, pose(line, line.cum[i] + v / hz / 2).h);
        r['knot' + hz] = Math.max(r['knot' + hz], d);
        if (hz === 15 && d > 0.5) r.over++;
      }
    // The whole run in 1/15 s steps, with both ends at the ward's border.
    const [L, B] = kind === 'bus' ? [15, 3.1] : [4, 1.25];
    for (let s = 0, last = null, next = 0; s <= line.len; s += v / 15) {
      const p = pose(line, s);
      if (last) r.sweep = Math.max(r.sweep, turn(last.h, p.h));
      last = p;
      if (s < next) continue;
      next = s + WET_STEP;
      // The bow points the other way on the lanes upstream.
      const c = dir * Math.cos((p.h * Math.PI) / 180),
        n = dir * Math.sin((p.h * Math.PI) / 180);
      r.checked++;
      if (!wet(p.x, p.z)) r.dry++;
      if ([[L, 0], [-L, B], [-L, -B], [0, B], [0, -B]].some(([a, b]) => !wet(p.x + c * a - n * b, p.z + n * a + c * b))) r.hull++;
    }
  }

  // Due west, where the heading wraps from 180 to -180 degrees: a made-up lane
  // that turns 6 degrees across it.
  const west = { pts: [0, 0], cum: [0] };
  for (const [i, h] of [177, 177, -177, -177].entries()) {
    west.pts.push(west.pts[i * 2] + 25 * Math.cos((h * Math.PI) / 180), west.pts[i * 2 + 1] + 25 * Math.sin((h * Math.PI) / 180));
    west.cum.push(25 * (i + 1));
  }
  const wrap = { turn: 0, off: 0 };
  for (let s = 0, last = null; s <= 100; s += 0.3) {
    const h = pose(west, s).h;
    if (last !== null) wrap.turn = Math.max(wrap.turn, turn(last, h));
    wrap.off = Math.max(wrap.off, turn(h, 180));
    last = h;
  }

  // How far a wake's origin is from the stern of its boat, and its heading
  // from the boat's.
  const stern = { bus: 14, launch: 3.8 };
  const astern = (kind, p, wake) => ({
    off: Math.hypot(wake.x - (p.x - stern[kind] * Math.cos((p.h * Math.PI) / 180)), wake.z - (p.z - stern[kind] * Math.sin((p.h * Math.PI) / 180))),
    skew: turn(p.h, wake.h),
  });
  // Stand on the bank side of a point and look at it, so the wake is in view.
  const eye = { x: player.x, z: player.z };
  const watch = (x, z, look) => {
    const at = camera.position.clone(),
      q = camera.quaternion.clone();
    Object.assign(player, { x: x - 60, z });
    camera.position.set(x - 60, 20, z);
    camera.lookAt(x, 0, z);
    const seen = look();
    camera.position.copy(at);
    camera.quaternion.copy(q);
    Object.assign(player, eye);
    return seen;
  };

  // The drawn bus and its wake: the first run, downstream in lane 0.38.
  const drawn = (t) => {
    boatsPlace(t);
    const m = boats.bus.instanceMatrix.array,
      wake = waterLane.wakes.value[0];
    return {
      count: boats.bus.count,
      waking: waterLane.wakeCount.value,
      x: m[12],
      z: m[14],
      h: deg(Math.atan2(m[2], m[0])),
      wake: { x: wake.x, z: wake.y, h: deg(Math.atan2(wake.w, wake.z)) },
    };
  };
  const line = boats.lines[0.38],
    bends = {};
  for (const knot of [78, 51])
    for (const hz of [15, 60]) {
      const t = line.cum[knot] / 4.6;
      const [a, b] = watch(line.pts[knot * 2], line.pts[knot * 2 + 1], () => [drawn(t - 0.5 / hz), drawn(t + 0.5 / hz)]);
      const far = (p) => [p.wake.x - 30 * Math.cos((p.wake.h * Math.PI) / 180), p.wake.z - 30 * Math.sin((p.wake.h * Math.PI) / 180)];
      const [fa, fb] = [far(a), far(b)];
      bends[`${knot} at ${hz} Hz`] = {
        t, from: a.h, to: b.h, turn: turn(a.h, b.h), waking: Math.min(a.waking, b.waking),
        centre: Math.hypot(b.x - a.x, b.z - a.z),
        stern: Math.hypot(b.wake.x - a.wake.x, b.wake.z - a.wake.z),
        tail: Math.hypot(fb[0] - fa[0], fb[1] - fa[1]),
        astern: [a, b].map((p) => astern('bus', p, p.wake)),
        agrees: turn(a.h, pose(line, 4.6 * (t - 0.5 / hz)).h),
      };
    }

  // Every run points the way it moves, with its own wake behind it.
  const runs = boatRuns.map(([kind, v, period, phase, lane, dir], i) => {
    const l = boats.lines[lane],
      cycle = Math.max(period, l.len / v + 90),
      out = { run: i, kind, dir, bow: 1, off: 0, skew: 0, wakes: 0 };
    for (const part of [0.02, 0.3, 0.5, 0.7, 0.98]) {
      const run = l.len * part,
        t = (((run / v - phase) % cycle) + cycle) % cycle,
        p = pose(l, dir > 0 ? run : l.len - run);
      // The boat of this kind nearest the place, and the wake nearest its stern.
      const near = (time) => {
        boatsPlace(time);
        const mesh = boats[kind],
          m = mesh.instanceMatrix.array;
        let boat = null,
          wake = null;
        for (let k = 0; k < mesh.count; k++) {
          const q = { x: m[k * 16 + 12], z: m[k * 16 + 14], h: deg(Math.atan2(m[k * 16 + 2], m[k * 16])) };
          if (!boat || Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(boat.x - p.x, boat.z - p.z)) boat = q;
        }
        for (let k = 0; boat && k < waterLane.wakeCount.value; k++) {
          const w = waterLane.wakes.value[k],
            q = astern(kind, boat, { x: w.x, z: w.y, h: deg(Math.atan2(w.w, w.z)) });
          if (!wake || q.off < wake.off) wake = q;
        }
        return boat && { ...boat, wake };
      };
      const [a, b] = watch(p.x, p.z, () => [near(t - 0.05), near(t + 0.05)]);
      if (!a || !b) return { ...out, bow: null };
      const h = (a.h * Math.PI) / 180;
      out.bow = Math.min(out.bow, ((b.x - a.x) * Math.cos(h) + (b.z - a.z) * Math.sin(h)) / Math.hypot(b.x - a.x, b.z - a.z));
      for (const { wake } of [a, b])
        if (wake) {
          out.wakes++;
          out.off = Math.max(out.off, wake.off);
          out.skew = Math.max(out.skew, wake.skew);
        }
    }
    return out;
  });
  boatsPlace(lifeTime.value);
  return { lanes, bends, runs, wrap };
}

// The poses at one moment, to compare after travelling away and back.
function poses() {
  const { boats, boatsPlace, lifeTime } = window.__river();
  boatsPlace(487.7182);
  const take = (mesh) => [mesh.count, ...[...mesh.instanceMatrix.array.slice(0, mesh.count * 16)].map((v) => +v.toFixed(4))];
  const out = JSON.stringify([take(boats.bus), take(boats.launch)]);
  boatsPlace(lifeTime.value);
  return out;
}

(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sumida-boats-'));
  const ward = path.join(temp, 'ward.html');
  fs.writeFileSync(ward, instrument());
  const browser = await chromium.launch({ args: [args.includes('--metal') ? '--use-angle=metal' : '--enable-unsafe-swiftshader'] });
  const bad = [];
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.setDefaultTimeout(240000);
    page.on('pageerror', (e) => bad.push(`uncaught: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && bad.push(`console: ${m.text().slice(0, 200)}`));
    page.on('websocket', (w) => bad.push(`WebSocket: ${w.url()}`));
    page.on('request', (r) => /^(file|data|blob):/.test(r.url()) || bad.push(`network: ${r.url()}`));
    await page.goto(pathToFileURL(ward).href + '#at=196,-34,166', { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
    const { missing, lanes, bends, runs, wrap } = await page.evaluate(measure);
    if (missing) throw new Error('The ward has no boats on the river');

    console.log('Lane | boat | knots | over 0.5° | most at a knot, 15 Hz | 60 Hz | most in 1/15 s, whole run | centre ashore | hull over the edge');
    for (const [lane, r] of Object.entries(lanes)) {
      console.log(
        `${lane} | ${r.kind} | ${r.knots} | ${r.over} | ${r.knot15.toFixed(2)}° | ${r.knot60.toFixed(2)}° | ${r.sweep.toFixed(2)}° | ` +
          `${r.dry} of ${r.checked} | ${r.hull} of ${r.checked}`,
      );
      if (Math.max(r.knot15, r.knot60, r.sweep) > TURN) bad.push(`lane ${lane} turns ${Math.max(r.knot15, r.knot60, r.sweep).toFixed(2)}° in one step`);
      if (r.dry) bad.push(`lane ${lane} leaves the water`);
    }
    console.log('\nDrawn bus at knot | time | heading | turn | centre moves | wake origin moves | 30 m astern moves');
    for (const [name, b] of Object.entries(bends)) {
      console.log(
        `${name} | ${b.t.toFixed(4)} s | ${b.from.toFixed(2)}° to ${b.to.toFixed(2)}° | ${b.turn.toFixed(2)}° | ${b.centre.toFixed(2)} m | ` +
          `${b.stern.toFixed(2)} m | ${b.tail.toFixed(2)} m`,
      );
      if (!b.waking) bad.push(`no wake at knot ${name}`);
      if (b.turn > TURN) bad.push(`the bus turns ${b.turn.toFixed(2)}° at knot ${name}`);
      if (b.stern > STERN) bad.push(`the wake origin jumps ${b.stern.toFixed(2)} m at knot ${name}`);
      if (b.astern.some((w) => w.off > 0.1 || w.skew > 0.1)) bad.push(`the wake is not astern at knot ${name}`);
      if (b.agrees > 0.1) bad.push(`the drawn heading differs from the route's at knot ${name}`);
    }
    console.log('\nRun | direction | bow along its way, least cosine | wake from the stern | wake skew');
    for (const r of runs) {
      console.log(`${r.run} ${r.kind} | ${r.dir > 0 ? 'down' : 'up'} | ${r.bow?.toFixed(4)} | ${r.off.toFixed(2)} m | ${r.skew.toFixed(2)}° (${r.wakes} seen)`);
      if (!(r.bow > 0.98)) bad.push(`run ${r.run} (${r.kind}) does not point the way it moves`);
      if (!r.wakes) bad.push(`run ${r.run} (${r.kind}) leaves no wake`);
      if (r.off > 0.1 || r.skew > 0.1) bad.push(`the wake of run ${r.run} (${r.kind}) is not astern`);
    }
    console.log(`Heading across due west: at most ${wrap.turn.toFixed(2)}° in 0.3 m, within ${wrap.off.toFixed(1)}° of west`);
    if (wrap.turn > TURN || wrap.off > 3.1) bad.push('the heading breaks where it wraps at 180°');

    const home = await page.evaluate(poses);
    for (let i = 0; i < 2; i++)
      for (const hash of ['#at=-2216,-214.5,244', '#at=196,-34,166']) {
        await page.evaluate((h) => new Promise((done) => (addEventListener('hashchange', done, { once: true }), (location.hash = h))), hash);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      }
    if ((await page.evaluate(poses)) !== home) bad.push('the same moment looks different after two trips to the pond');
    else console.log('Same poses at the same moment after two trips to the pond');
  } finally {
    await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
  if (bad.length) {
    console.error('FAIL\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  console.log('OK boats turn smoothly');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
