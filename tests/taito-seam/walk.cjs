// Walk from the Sumida River stop to the last reachable point of the recorded
// crossing approach and back, offline, in the built game.
//   node tests/taito-seam/walk.cjs preview.html [--capture edge.jpg]
// Reads wards/taito/seams/sumida.json. Steering uses spot links at the
// player's own position (rounded to 0.1 m) to set the heading; all movement is
// ordinary walking with W, so the game's own collision decides where the walk
// ends.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const path = require('path');

const seam = JSON.parse(fs.readFileSync(path.join(__dirname, '../../wards/taito/seams/sumida.json'), 'utf8'));
const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
const capture = process.argv.includes('--capture') ? process.argv[process.argv.indexOf('--capture') + 1] : null;
const REACHED = 0.8, // metres from a waypoint that counts as arriving
  EDGE = 1.5; // allowed difference from the computed last reachable point
const xz = (p) => [p.east_m, p.south_m];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const heading = (a, b) => ((Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI + 360) % 360;

async function where(page) {
  return page.evaluate(() => {
    dispatchEvent(new Event('pagehide')); // the game saves its spot on pagehide
    const key = Object.keys(localStorage).find((k) => /^tokyo-walk:\d+$/.test(k));
    const p = JSON.parse(localStorage.getItem(key));
    return [p.x, p.z];
  });
}

// The game travels to a spot link in its own hashchange listener, and travel
// releases held keys. Resolve from a listener added after the game's, so the
// travel has finished before runTo() presses W: a fixed wait let a slow CI
// frame hold the travel back until after the key press, which then stopped
// the walk at once ("blocked" 1 m short of a waypoint on b512e8c).
async function face(page, at, deg) {
  const hash = `#at=${at[0].toFixed(1)},${at[1].toFixed(1)},${Math.round(deg)}`;
  await page.evaluate(
    (h) =>
      new Promise((resolve) => {
        // The same link again would not fire hashchange.
        if (location.hash === h) history.replaceState(null, '', location.href.split('#')[0]);
        addEventListener('hashchange', () => resolve(), { once: true });
        location.hash = h;
      }),
    hash,
  );
}

// Walk toward `goal`. The page itself presses and releases W each animation
// frame, so a slow software-rendered frame cannot carry the player past it.
// Returns where the player stopped and whether it arrived.
// The game moves the player at most a quarter second's walk (0.66 m) a frame,
// and frames that slow are common on CI. Samples that far apart can straddle
// the waypoint (0.33 m before it, then 0.33 m past), so a fixed arrival radius
// smaller than half a step missed it on both sides and every retry walked
// back and forth past it ("blocked at 161.2,5.0" on d57ebe0). The radius grows
// with the longest step seen, up to just inside REACHED.
async function runTo(page, goal, stopShort = true) {
  let at = await where(page);
  const tries = []; // how each try ended, for the log when a waypoint is missed
  for (let k = 0; k < 8; k++) {
    if (stopShort && dist(at, goal) < REACHED) return { at, reached: true, tries };
    await face(page, at, heading(at, goal));
    const now = await page.evaluate(
      ([goal, near, most, stopShort]) =>
        new Promise((resolve) => {
          const key = Object.keys(localStorage).find((k) => /^tokyo-walk:\d+$/.test(k));
          const pos = () => (dispatchEvent(new Event('pagehide')), JSON.parse(localStorage.getItem(key)));
          const d = (p) => Math.hypot(p.x - goal[0], p.z - goal[1]);
          const send = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', key: 'w' }));
          let last = pos(),
            still = 0,
            frames = 0,
            stride = 0; // the longest move between two frames so far
          send('keydown');
          const step = () => {
            const p = pos();
            frames++;
            const moved = Math.hypot(p.x - last.x, p.z - last.z);
            stride = Math.max(stride, moved);
            still = moved < 0.005 ? still + 1 : 0;
            // Some sample lands within half a stride of the closest point.
            const radius = Math.min(most, Math.max(near, 0.6 * stride));
            const why = !stopShort
              ? still >= 8 && 'stopped'
              : d(p) < radius
                ? 'arrived'
                : d(p) > d(last) + 0.01 && d(p) < 2
                  ? 'passed'
                  : still >= 8 && 'stopped';
            const done = why || frames > 4000;
            last = p;
            if (!done) return requestAnimationFrame(step);
            send('keyup');
            resolve([p.x, p.z, why || 'frames', frames, stride]);
          };
          requestAnimationFrame(step);
        }),
      [goal, REACHED / 3, REACHED * 0.9, stopShort],
    );
    const [x, z, why, frames, stride] = now;
    tries.push(`${why} after ${frames} frames at ${x.toFixed(2)},${z.toFixed(2)} (longest step ${stride.toFixed(2)} m)`);
    if (!stopShort) return { at: [x, z], reached: false, tries };
    const progress = dist(at, goal) - dist([x, z], goal);
    at = [x, z];
    if (progress < 0.05) break;
  }
  return { at, reached: dist(at, goal) < REACHED, tries };
}

(async () => {
  if (!file) {
    console.error('Usage: node tests/taito-seam/walk.cjs preview.html');
    process.exit(2);
  }
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(240000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
  page.on('websocket', (w) => problems.push(`WebSocket attempt: ${w.url()}`));
  await page.route('**/*', (r) =>
    /^(file|data|blob):/.test(r.request().url()) ? r.continue() : (problems.push(`Network: ${r.request().url()}`), r.abort()),
  );
  const log = [];
  try {
    await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
    const stopName = seam.stop.name;
    await page.keyboard.press('KeyM');
    await page.locator('#destinations button', { hasText: stopName }).first().click();
    await page.waitForFunction((n) => document.querySelector('#location h1').textContent === n, stopName);
    const start = await where(page);
    log.push(`Stop ${seam.stop.index} ${stopName} at ${start.map((v) => v.toFixed(1))}`);
    if (dist(start, xz(seam.stop)) > 1) problems.push(`The stop is ${dist(start, xz(seam.stop)).toFixed(1)} m from the record`);
    // Out along the recorded route to the viewpoint.
    const route = seam.walk_from_stop.map(xz);
    for (const p of route.slice(1)) {
      const { at, reached, tries } = await runTo(page, p);
      log.push(`  waypoint ${p.map((v) => v.toFixed(1))}: ${reached ? 'reached' : 'blocked'} at ${at.map((v) => v.toFixed(1))}`);
      if (!reached) log.push(`    tries: ${tries.join('; ')}`);
      if (!reached) problems.push(`Blocked ${dist(at, p).toFixed(1)} m short of waypoint ${p}`);
    }
    // Run at the crossing until the game stops the player.
    const view = xz(seam.viewpoint),
      boundary = xz(seam.crossing_candidate.boundary_point),
      expected = xz(seam.last_reachable);
    const at = await where(page);
    await face(page, at, seam.viewpoint.heading_deg);
    const { at: edge } = await runTo(page, boundary, false);
    const off = dist(edge, expected);
    log.push(
      `  last reachable in game ${edge.map((v) => v.toFixed(2))}, ${off.toFixed(2)} m from the record, ` +
        `${dist(edge, boundary).toFixed(1)} m short of the boundary point`,
    );
    if (capture) {
      await face(page, edge, seam.viewpoint.heading_deg);
      await page.keyboard.press('KeyH'); // hide the HUD for an unobstructed eye-level view
      await page.waitForTimeout(1500);
      await page.screenshot({ path: capture, type: 'jpeg', quality: 78 });
      await page.keyboard.press('KeyH');
      log.push(`  saved the eye-level view to ${capture}`);
    }
    if (off > EDGE) problems.push(`The walk ended ${off.toFixed(1)} m from the recorded last reachable point`);
    // Back to the viewpoint and the stop.
    for (const p of [view, ...route.slice(0, -1).reverse()]) {
      const { at, reached, tries } = await runTo(page, p);
      log.push(`  back to ${p.map((v) => v.toFixed(1))}: ${reached ? 'reached' : 'blocked'} at ${at.map((v) => v.toFixed(1))}`);
      if (!reached) log.push(`    tries: ${tries.join('; ')}`);
      if (!reached) problems.push(`Blocked on the way back near ${p}`);
    }
    if ((await page.locator('#location h1').textContent()) !== stopName) problems.push('The walk back did not return to the stop');
  } catch (e) {
    problems.push(`Walk failed: ${e.message.split('\n')[0]}`);
  }
  await browser.close();
  console.log(log.join('\n'));
  if (problems.length) {
    console.error(`FAIL\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('OK the walk reached the recorded edge and returned offline');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
