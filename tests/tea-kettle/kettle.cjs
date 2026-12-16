// Step into the west Nakamise tea stall, inspect the kettle and walk back out.
//   node tests/tea-kettle/kettle.cjs preview.html [--capture folder]
// Offline and repeatable: positions come from the stall's local frame in
// wards/taito/landmarks.js (gate frame at -24.3, -52 rotated 0.076 rad; bay 9
// on the west side at local -3.86, -61 rotated -90°). Headings are set with a
// spot link at the player's own position; all movement is ordinary walking.
const { chromium, devices } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith('.html'));
const captureDir = args.includes('--capture') ? args[args.indexOf('--capture') + 1] : null;

// Local frames, composed as at() does in src/engine.js.
function frame(...steps) {
  let f = [0, 0, 1, 0];
  for (const [x, z, a] of steps) {
    const [u, v] = [f[0] + f[2] * x - f[3] * z, f[1] + f[3] * x + f[2] * z];
    f = [u, v, f[2] * Math.cos(a) - f[3] * Math.sin(a), f[3] * Math.cos(a) + f[2] * Math.sin(a)];
  }
  return (x, z) => [f[0] + f[2] * x - f[3] * z, f[1] + f[3] * x + f[2] * z];
}
const GATE = [-24.3, -52, 0.076];
const bay = (i, s = -1) => frame(GATE, [s * 3.86, -16 - 5 * i, (s * Math.PI) / 2]);
const tea = bay(9),
  gate = frame(GATE);
const KETTLE = tea(-1.6, -2.15),
  INSIDE = tea(-0.35, -1.6), // open side of the counter, facing the kettle
  DOORWAY = tea(0, -0.9),
  LANE = tea(0, 1.6), // the lane in front of the stall
  NEXT = [bay(8)(0, 1.6), bay(10)(0, 1.6)]; // in front of the neighbouring bays (south, north)
const ARRIVE = 0.6; // metres; furniture and posts can stop the player short
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const heading = (a, b) => ((Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI + 360) % 360;

async function where(page) {
  return page.evaluate(() => {
    dispatchEvent(new Event('pagehide'));
    const key = Object.keys(localStorage).find((k) => /^tokyo-walk:\d+$/.test(k));
    const p = JSON.parse(localStorage.getItem(key));
    return [p.x, p.z, p.yaw];
  });
}
async function place(page, at, deg) {
  await page.evaluate((h) => (location.hash = h), `#at=${at[0].toFixed(1)},${at[1].toFixed(1)},${Math.round(deg)}`);
  await page.waitForTimeout(400);
}
// Walk toward goal with W, pressed and released inside the page each frame.
async function walkTo(page, goal) {
  for (let tries = 0; tries < 6; tries++) {
    const at = await where(page);
    if (dist(at, goal) < ARRIVE) return true;
    await place(page, at, heading(at, goal));
    await page.evaluate(
      (goal) =>
        new Promise((resolve) => {
          const key = Object.keys(localStorage).find((k) => /^tokyo-walk:\d+$/.test(k));
          const pos = () => (dispatchEvent(new Event('pagehide')), JSON.parse(localStorage.getItem(key)));
          const d = (p) => Math.hypot(p.x - goal[0], p.z - goal[1]);
          const send = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', key: 'w' }));
          // Stuck: nine frames in a row that leave the player within 2 cm of
          // where it last moved on from. A frame-by-frame threshold took a
          // slow slide along a post for being stuck when CI drew frames 17 ms
          // apart (a few millimetres a frame), and the walk gave up there.
          let last = pos(),
            anchor = last,
            still = 0,
            frames = 0;
          send('keydown');
          const step = () => {
            const p = pos();
            if (Math.hypot(p.x - anchor.x, p.z - anchor.z) < 0.02) still++;
            else (anchor = p), (still = 0);
            const done = d(p) < 0.15 || (d(p) > d(last) && d(p) < 1) || still > 8 || ++frames > 2400;
            last = p;
            if (!done) return requestAnimationFrame(step);
            send('keyup');
            resolve();
          };
          requestAnimationFrame(step);
        }),
      goal,
    );
  }
  const end = await where(page);
  if (dist(end, goal) >= ARRIVE && process.env.KETTLE_DEBUG)
    console.error(`  stopped at ${end.slice(0, 2).map((v) => v.toFixed(2))}, ${dist(end, goal).toFixed(2)} m from ${goal.map((v) => v.toFixed(2))}`);
  return dist(end, goal) < ARRIVE;
}
const prompt = (page) =>
  page.evaluate(() => {
    const b = document.getElementById('inspectBtn');
    return b.hidden ? null : b.lastChild.textContent.trim();
  });
// The prompt updates on the next drawn frame. Force one and wait for a few
// animation frames, which adapts to slow software rendering in CI.
async function settle(page) {
  await page.evaluate(() => dispatchEvent(new Event('resize')));
  await page.evaluate(
    () => new Promise((r) => { let n = 0; const s = () => (++n >= 4 ? r() : requestAnimationFrame(s)); requestAnimationFrame(s); }),
  );
}
// Wait for an expected prompt rather than sampling it once.
const promptIs = (page, text) =>
  page
    .waitForFunction(
      (t) => !document.getElementById('inspectBtn').hidden && document.getElementById('inspectBtn').lastChild.textContent.trim() === t,
      text,
      { timeout: 60000, polling: 100 },
    )
    .then(() => text, () => prompt(page));
const panel = (page) =>
  page.evaluate(() => (document.getElementById('overlay').hidden ? null : document.getElementById('panelTitle').textContent));
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 60000, polling: 100 }).then(() => true, () => false);
const opened = (page) => until(page, () => !document.getElementById('overlay').hidden && /kettle/i.test(document.getElementById('panelTitle').textContent));
const closed = (page) => until(page, () => document.getElementById('overlay').hidden);

async function open(browser, context) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, ...context });
  await ctx.addInitScript(() => {
    const pad = { mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(240000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
  page.on('websocket', (w) => problems.push(`WebSocket: ${w.url()}`));
  await page.route('**/*', (r) =>
    /^(file|data|blob):/.test(r.request().url()) ? r.continue() : (problems.push(`Network: ${r.request().url()}`), r.abort()),
  );
  await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
  return { ctx, page, problems };
}

// Close must restore the same spot and view, with no key left held.
async function restored(page, problems, before, how) {
  await page.waitForTimeout(800);
  const after = await where(page);
  if (dist(after, before) > 0.01 || Math.abs(after[2] - before[2]) > 1e-3)
    problems.push(`${how}: the view moved from ${before.map((v) => v.toFixed(2))} to ${after.map((v) => v.toFixed(2))}`);
  if (!(await page.evaluate(() => document.activeElement === document.getElementById('view'))))
    problems.push(`${how}: focus did not return to the view`);
  if ((await prompt(page)) === null) {
    await settle(page);
    if ((await promptIs(page, 'Inspect kettle')) === null) problems.push(`${how}: the prompt did not come back after closing`);
  }
}

async function padTap(page, i) {
  for (const down of [true, false]) {
    await page.evaluate(([i, down]) => (window.__pad.buttons[i] = { pressed: down }), [i, down]);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.waitForTimeout(150);
  }
}

async function desktop(browser) {
  const { ctx, page, problems } = await open(browser);
  const log = [];
  // Market travel, then stand in the lane facing the stall.
  await page.keyboard.press('KeyM');
  await page.locator('#destinations button', { hasText: 'Nakamise' }).first().click();
  await closed(page);
  await place(page, LANE, heading(LANE, DOORWAY));
  await settle(page);
  if (await prompt(page)) problems.push(`Lane facing the stall shows "${await prompt(page)}"`);
  for (const [n, spot] of NEXT.entries()) {
    await place(page, spot, heading(LANE, DOORWAY));
    await settle(page);
    const p = await prompt(page);
    if (p) problems.push(`Neighbouring bay ${n ? 10 : 8} shows "${p}"`);
  }
  // Step behind the curtain and turn to the counter.
  await place(page, LANE, heading(LANE, DOORWAY));
  if (!(await walkTo(page, DOORWAY))) problems.push('Could not walk through the curtain');
  if (!(await walkTo(page, INSIDE))) problems.push('Could not reach the counter');
  const at = await where(page);
  await place(page, at, heading(at, KETTLE));
  const shown = await promptIs(page, 'Inspect kettle');
  log.push(`inside at ${at.slice(0, 2).map((v) => v.toFixed(2))}, ${dist(at, KETTLE).toFixed(2)} m from the kettle: "${shown}"`);
  if (shown !== 'Inspect kettle') problems.push(`Facing the kettle shows "${shown}"`);
  if (captureDir) {
    // Look down at the counter for the picture; prompts depend on heading only.
    await page.locator('#view').focus();
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(700);
    await page.keyboard.up('ArrowDown');
    await page.keyboard.press('KeyH');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(captureDir, 'kettle-day.jpg'), type: 'jpeg', quality: 80 });
    await page.keyboard.press('KeyH');
  }

  // E and Escape.
  let before = await where(page);
  await page.keyboard.press('KeyE');
  if (!(await opened(page))) problems.push('E did not open the kettle note');
  if (captureDir) await page.screenshot({ path: path.join(captureDir, 'kettle-note.jpg'), type: 'jpeg', quality: 80 });
  await page.keyboard.press('KeyE'); // a repeated E must not stack or close the note
  if (!(await panel(page))) problems.push('A second E closed the note');
  await page.keyboard.press('Escape');
  if (!(await closed(page))) problems.push('Escape did not close the note');
  await restored(page, problems, before, 'Escape');
  // Hold W while opening: closing must not leave it held.
  await page.keyboard.down('KeyW');
  await page.keyboard.press('KeyE');
  await page.keyboard.up('KeyW');
  await opened(page);
  before = await where(page);
  await page.keyboard.press('Escape');
  await closed(page);
  await restored(page, problems, before, 'Escape after holding W');

  // Gamepad A opens, B closes.
  await promptIs(page, 'Inspect kettle');
  before = await where(page);
  await padTap(page, 0);
  if (!(await opened(page))) problems.push('Gamepad A did not open the kettle note');
  await padTap(page, 1);
  if (!(await closed(page))) problems.push('Gamepad B did not close the kettle note');
  await restored(page, problems, before, 'Gamepad B');

  // Night view inside the stall.
  if (captureDir) {
    for (let i = 0; i < 2; i++) await page.keyboard.press('KeyN');
    await page.keyboard.press('KeyH');
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(captureDir, 'kettle-night.jpg'), type: 'jpeg', quality: 80 });
    await page.keyboard.press('KeyH');
    await page.keyboard.press('KeyN');
  }
  // Turning away and opening the map hide the prompt.
  const here = await where(page);
  await place(page, here, heading(here, KETTLE) + 90);
  await settle(page);
  if (await prompt(page)) problems.push(`Turning away still shows "${await prompt(page)}"`);
  await place(page, here, heading(here, KETTLE));
  await settle(page);
  await page.keyboard.press('KeyM');
  if (await prompt(page)) problems.push('The prompt stays visible over the map');
  await page.keyboard.press('Escape');
  await closed(page);

  // Walk out and along the lane both ways, then back by map.
  for (const [label, out] of [['north', NEXT[1]], ['south', NEXT[0]]]) {
    await place(page, (await where(page)).slice(0, 2), 0);
    if (!(await walkTo(page, DOORWAY)) || !(await walkTo(page, LANE))) problems.push(`Could not walk out (${label})`);
    if (!(await walkTo(page, out))) problems.push(`Could not walk ${label} along the lane`);
    await settle(page);
    if (await prompt(page)) problems.push(`Walking ${label} shows "${await prompt(page)}"`);
    if (!(await walkTo(page, LANE)) || !(await walkTo(page, DOORWAY)) || !(await walkTo(page, INSIDE)))
      problems.push(`Could not walk back in from the ${label}`);
  }
  log.push('walked out north and south and back in');
  // Back to the gate by map: both gate signs still inspect.
  await page.keyboard.press('KeyM');
  await page.locator('#destinations button').first().click();
  await closed(page);
  for (const s of [-1, 1]) {
    const sign = gate(s * 8.82, 0.5),
      stand = gate(s * 8.82, 2.3);
    await place(page, stand, heading(stand, sign));
    const p = await promptIs(page, 'Inspect sign');
    if (p !== 'Inspect sign') problems.push(`Gate sign ${s} shows "${p}"`);
    await page.keyboard.press('KeyE');
    const title = (await opened(page).then(() => panel(page))) || (await panel(page));
    if (!title || /kettle/i.test(title)) problems.push(`Gate sign ${s} opened "${title}"`);
    await page.keyboard.press('Escape');
    await closed(page);
  }
  log.push('both gate signs still inspect');
  await ctx.close();
  return { log, problems };
}

async function touch(browser) {
  const { defaultBrowserType, ...phone } = devices['iPhone 13'];
  const { ctx, page, problems } = await open(browser, phone);
  await place(page, INSIDE, heading(INSIDE, KETTLE));
  if ((await promptIs(page, 'Inspect kettle')) !== 'Inspect kettle') problems.push(`Touch: facing the kettle shows "${await prompt(page)}"`);
  const before = await where(page);
  await page.locator('#inspectBtn').tap();
  if (!(await opened(page))) problems.push('Touch: tapping Inspect did not open the note');
  if (captureDir) await page.screenshot({ path: path.join(captureDir, 'kettle-phone.jpg'), type: 'jpeg', quality: 80 });
  await page.locator('#inspectClose').tap();
  if (!(await closed(page))) problems.push('Touch: Close did not close the note');
  await restored(page, problems, before, 'Touch close');
  await ctx.close();
  return { log: ['touch: inspect and close'], problems };
}

(async () => {
  if (!file) {
    console.error('Usage: node tests/tea-kettle/kettle.cjs preview.html [--capture folder]');
    process.exit(2);
  }
  if (captureDir) fs.mkdirSync(captureDir, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const started = Date.now();
  const results = [];
  for (const run of [desktop, touch]) {
    try {
      results.push(await run(browser));
    } catch (e) {
      results.push({ log: [], problems: [`${run.name} failed: ${e.message.split('\n')[0]}`] });
    }
  }
  await browser.close();
  const problems = results.flatMap((r) => r.problems);
  console.log(results.flatMap((r) => r.log).join('\n'));
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  if (problems.length) {
    console.error(`FAIL (${seconds}s)\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`OK kettle inspected with E, Escape, touch and gamepad; no stray prompts; offline (${seconds}s)`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
