// Opt-in phone-sized touch benchmark: measures the pauses a player feels while
// travelling between a dense market and reflective water. Not run in CI.
//   node tests/mobile-route/bench.cjs preview.html [--passes 3] [--scale 3] [--metal] [--json out.json] [--capture dir]
//   node tests/mobile-route/bench.cjs --fixture preview.html   expect a broken copy to fail
// Needs Playwright with its Chromium (see CONTRIBUTING.md). See README.md here.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const fixture = args.includes('--fixture');
const file = args.find((a) => a.endsWith('.html'));
const passes = fixture ? 1 : Math.max(1, +opt('passes', 3));
const scale = +opt('scale', 3);
const jsonOut = opt('json', null);
const capture = opt('capture', null);
const PORTRAIT = { width: 390, height: 844 },
  LANDSCAPE = { width: 844, height: 390 };
const MARKET = 'Nakamise',
  WATER = 'Shinobazu Pond';
// Controls a phone player needs in both orientations.
const TARGETS = ['view', 'pad', 'minimap', 'mapBtn', 'lightBtn', 'photoBtn', 'helpBtn'];

const until = (page, fn, arg, timeout = 60000) =>
  page.waitForFunction(fn, arg, { timeout, polling: 100 }).then(
    () => true,
    () => false,
  );
const mini = (page) => page.evaluate(() => document.getElementById('mini').toDataURL());
const title = (page) => page.evaluate(() => document.querySelector('#location h1').textContent);

// Frame intervals as the player feels them. Every animation frame is stamped
// and marked when WebGL drew in it; the game draws only when something changed,
// so motion is measured between drawn frames and idle between all frames.
function recorder() {
  const b = (window.__bench = { t: [], drew: [], stored: localStorage.length });
  // Chromium can reject a port before Playwright sees a socket event.
  // Count the attempt at construction and keep the test entirely local.
  b.sockets = 0;
  window.WebSocket = class extends WebSocket {
    constructor() {
      b.sockets++;
      throw new DOMException('Offline benchmark', 'NetworkError');
    }
  };
  let drew = false;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext])
    for (const name of ['drawElements', 'drawArrays'])
      if (C) {
        const f = C.prototype[name];
        C.prototype[name] = function (...a) {
          drew = true;
          return f.apply(this, a);
        };
      }
  const step = (now) => (b.t.push(now), b.drew.push(drew), (drew = false), requestAnimationFrame(step));
  requestAnimationFrame(step);
}
const stamp = (page) => page.evaluate(() => performance.now());
const gapsBetween = (page, a, z, drawn) =>
  page.evaluate(
    ([a, z, drawn]) => {
      const b = window.__bench;
      const t = b.t.filter((v, i) => v >= a && v <= z && (!drawn || b.drew[i]));
      return t.slice(1).map((v, i) => v - t[i]);
    },
    [a, z, drawn],
  );
function summarise(gaps) {
  const s = [...gaps].sort((a, b) => a - b);
  const q = (p) => (s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN);
  return { samples: s.length, median: q(0.5), p95: q(0.95), worst: s.length ? s[s.length - 1] : NaN };
}

async function touch(page) {
  const cdp = await page.context().newCDPSession(page);
  return (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
}

// Map travel through visible controls: tap the minimap, then the stop.
async function travel(page, problems, name) {
  await page.locator('#minimap').tap();
  if (!(await until(page, () => !document.getElementById('overlay').hidden)))
    problems.push(`The map did not open on the way to ${name}`);
  const button = page.locator('#destinations button', { hasText: name }).first();
  const started = await stamp(page);
  await button.tap();
  const arrived = await until(page, (n) => document.querySelector('#location h1').textContent === n, name, 240000);
  if (!arrived) problems.push(`Travel to ${name} ended at "${await title(page)}"`);
  // The first frame drawn at the new place belongs to the travel delay.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return (await stamp(page)) - started;
}

// Hold the stick forward, then swipe to look. Returns frame gaps during input.
async function move(page, problems, place) {
  const send = await touch(page);
  const pad = await page.locator('#pad').boundingBox();
  const view = page.viewportSize();
  const before = await mini(page);
  const from = await stamp(page);
  const x = pad.x + pad.width / 2,
    y = pad.y + pad.height / 2;
  await send('touchStart', [{ x, y, id: 1 }]);
  await send('touchMove', [{ x, y: y - 40, id: 1 }]);
  await page.waitForTimeout(2500);
  const walkedAt = await stamp(page);
  const walked = (await mini(page)) !== before;
  await send('touchEnd', []);
  if (!walked) problems.push(`The stick did not move the player at ${place}`);
  // A look swipe across the upper middle of the screen, away from controls.
  const sx = view.width * 0.3,
    sy = view.height * 0.35;
  const looked = await mini(page);
  const turning = await stamp(page);
  await send('touchStart', [{ x: sx, y: sy, id: 2 }]);
  for (let i = 1; i <= 10; i++) {
    await send('touchMove', [{ x: sx + i * 14, y: sy, id: 2 }]);
    await page.waitForTimeout(80);
  }
  await send('touchEnd', []);
  const to = await stamp(page);
  if (!(await until(page, (b) => document.getElementById('mini').toDataURL() !== b, looked, 30000)))
    problems.push(`The look swipe did not turn the player at ${place}`);
  // Released controls must leave the player still.
  await page.waitForTimeout(400);
  const still = await mini(page);
  await page.waitForTimeout(1500);
  if ((await mini(page)) !== still) problems.push(`The player kept moving after release at ${place}`);
  // Exclude the pause between gestures. Neither can mask a missing sample.
  const stick = await gapsBetween(page, from, walkedAt, true);
  const swipe = await gapsBetween(page, turning, to, true);
  return { stick, swipe };
}

async function idle(page) {
  const from = await stamp(page);
  await page.waitForTimeout(1500);
  return gapsBetween(page, from, await stamp(page), false);
}

async function reachable(page, problems, label) {
  const off = await page.evaluate((ids) => {
    const w = innerWidth,
      h = innerHeight;
    return ids.filter((id) => {
      const e = document.getElementById(id);
      if (!e || e.hidden) return true;
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.left < 0 || r.top < 0 || r.right > w + 0.5 || r.bottom > h + 0.5) return true;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(hit && (hit === e || e.contains(hit)));
    });
  }, TARGETS);
  const canvas = await page.evaluate(() => {
    const r = document.getElementById('view').getBoundingClientRect();
    return Math.abs(r.width - innerWidth) < 1 && Math.abs(r.height - innerHeight) < 1;
  });
  if (!canvas) problems.push(`The canvas does not fill the ${label} screen`);
  if (off.length) problems.push(`Not reachable in ${label}: ${off.join(', ')}`);
}

async function rotate(page, problems) {
  await page.setViewportSize(LANDSCAPE);
  await page.waitForTimeout(800);
  await reachable(page, problems, 'landscape');
  const light = await page.evaluate(() => document.getElementById('hint').textContent);
  await page.locator('#lightBtn').tap();
  const changed = await until(
    page,
    (old) => !document.getElementById('hint').hidden && document.getElementById('hint').textContent !== old,
    light,
    30000,
  );
  if (!changed) problems.push('Tapping the light button in landscape did not change the light');
  await page.setViewportSize(PORTRAIT);
  await page.waitForTimeout(800);
  await reachable(page, problems, 'portrait after rotation');
}

async function route(page, problems) {
  const names = await page.$$eval('#destinations button', (b) => b.map((x) => x.lastChild.firstChild.textContent.trim()));
  for (const n of [MARKET, WATER]) if (!names.includes(n)) throw new Error(`No "${n}" stop in this ward`);
  await reachable(page, problems, 'portrait');
  const spawn = await mini(page);
  const legs = [],
    timings = [];
  for (let pass = 1; pass <= passes; pass++) {
    const intervals = [];
    for (const [place, extra] of [
      [MARKET, null],
      [WATER, rotate],
      [names[0], null],
    ]) {
      const travelMs = await travel(page, problems, place);
      const { stick, swipe } = await move(page, problems, place);
      if (!stick.length) problems.push(`Pass ${pass}: No stick intervals at ${place}`);
      if (!swipe.length) problems.push(`Pass ${pass}: No swipe intervals at ${place}`);
      const motion = stick.concat(swipe);
      intervals.push(...motion);
      if (extra) await extra(page, problems);
      legs.push({ pass, place, travelMs, motion: summarise(motion), idle: summarise(await idle(page)) });
    }
    timings.push(summarise(intervals));
    if (capture) await page.screenshot({ path: path.join(capture, `gate-${pass}.jpg`) });
    // Walking near the gate leaves the same title. Return by map and compare
    // both position and heading with the fresh page, outside the timed leg.
    await travel(page, problems, names[0]);
    if ((await mini(page)) !== spawn) problems.push(`Pass ${pass} did not reset to spawn at ${names[0]}`);
  }
  return { legs, timings };
}

// A temporary copy that keeps the stick held after release, tries a WebSocket
// and throws, so each failure kind must be reported.
function brokenCopy(source) {
  const html = fs.readFileSync(source, 'utf8');
  const sabotage = `<script>
addEventListener('lostpointercapture', (e) => e.target.id === 'pad' && e.stopPropagation(), true);
setTimeout(() => { try { new WebSocket('ws://127.0.0.1:9/bench-fixture'); } catch {} throw new Error('bench fixture error'); }, 0);
</script></body>`;
  const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokyo-bench-')), 'broken.html');
  fs.writeFileSync(copy, html.replace(/<\/body>(?![\s\S]*<\/body>)/, sabotage));
  return copy;
}

const ms = (v) => (Number.isFinite(v) ? v.toFixed(0) : '–');
const pad = (s, n) => String(s).padEnd(n);

(async () => {
  if (!file) {
    console.error('Usage: node tests/mobile-route/bench.cjs preview.html [--passes 3] [--scale 3] [--metal] [--json out.json] [--capture dir] [--fixture]');
    process.exit(2);
  }
  const target = fixture ? brokenCopy(file) : file;
  const browser = await chromium.launch(args.includes('--metal')
    ? { args: ['--use-angle=metal'] }
    : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: PORTRAIT, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
  await ctx.addInitScript(recorder);
  const page = await ctx.newPage();
  page.setDefaultTimeout(240000);
  const problems = [];
  // A failed material can make the route faster while leaving a hole in it.
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
  page.on('websocket', (w) => problems.push(`WebSocket attempt: ${w.url()}`));
  await page.route('**/*', (r) => {
    const url = r.request().url();
    if (/^(file|data|blob):/.test(url)) return r.continue();
    problems.push(`Network request: ${url}`);
    return r.abort();
  });
  let legs = [],
    timings = [],
    loadMs = NaN,
    renderer = '';
  const started = Date.now();
  try {
    await page.goto(pathToFileURL(path.resolve(target)).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
    const stored = await page.evaluate(() => window.__bench.stored);
    if (stored) problems.push(`Storage was not empty at start (${stored} keys)`);
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
    await page.locator('#pad').waitFor({ state: 'visible' });
    loadMs = Date.now() - started;
    renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
    ({ legs, timings } = await route(page, problems));
  } catch (e) {
    problems.push(`Route failed: ${e.message.split('\n')[0]}`);
  }
  await page.waitForTimeout(500);
  if (await page.evaluate(() => window.__bench?.sockets)) problems.push('WebSocket attempt');
  const version = browser.version();
  await browser.close();
  if (fixture) fs.rmSync(path.dirname(target), { recursive: true, force: true });

  console.log(`Emulated phone: ${PORTRAIT.width}×${PORTRAIT.height} portrait, touch, device scale ${scale}, headless Chromium ${version}`);
  console.log(`Renderer: ${renderer}`);
  console.log(`Load to controls: ${ms(loadMs)} ms`);
  console.log('Motion columns: intervals between drawn frames while the stick or a swipe is active. Idle: all frames, no input.');
  if (legs.length) {
    console.log(
      pad('Pass', 6) + pad('Leg', 18) + pad('travel ms', 11) + pad('drawn n', 10) + pad('median', 8) + pad('p95', 8) +
        pad('worst', 8) + pad('idle n', 8) + 'idle median',
    );
    for (const l of legs)
      console.log(
        pad(l.pass, 6) + pad(l.place, 18) + pad(ms(l.travelMs), 11) + pad(l.motion.samples, 10) + pad(ms(l.motion.median), 8) +
          pad(ms(l.motion.p95), 8) + pad(ms(l.motion.worst), 8) + pad(l.idle.samples, 8) + ms(l.idle.median),
      );
    if (passes > 1)
      console.log(
        `Motion median, pass 1 vs pass ${passes}: ${ms(timings[0].median)} ms vs ${ms(timings[passes - 1].median)} ms on the same renderer`,
      );
  }
  if (jsonOut)
    fs.writeFileSync(jsonOut, JSON.stringify({ browser: version, renderer, scale, loadMs, legs, timings, problems }, null, 2));
  if (fixture) {
    const kinds = ['kept moving after release', 'WebSocket attempt', 'Uncaught'];
    const missed = kinds.filter((k) => !problems.some((p) => p.includes(k)));
    if (missed.length) {
      console.error(`Fixture FAILED: not reported: ${missed.join(', ')}`);
      process.exit(1);
    }
    console.log(`Fixture OK: the broken copy failed as expected (${problems.length} problems)`);
    process.exit(0);
  }
  if (problems.length) {
    console.error(`FAIL\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
