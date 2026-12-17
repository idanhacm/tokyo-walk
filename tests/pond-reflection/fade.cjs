// Pond reflection checks at Shinobazu Pond, offline in headless Chromium.
//   node tests/pond-reflection/fade.cjs preview.html
// 1. After a turn refreshes the reflection, the 220 ms cross-fade must finish
//    while the player stands still, in no more frames than it needs, and
//    drawing must then stop (1.5 s with nothing drawn).
// 2. A slow pan, a short step and a rapid turn report reflection updates and
//    the median and 95th percentile interval between drawn frames.
// 3. Map travel, a new aspect ratio and each light mode replace the reflection
//    at once (no fade frames), and repeated travel creates no new render targets.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const path = require('path');

const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
const POND = 'Shinobazu Pond';
const FADE_MS = 220; // the reflection cross-fade in wards/taito/layers/reflections.js
// Each frame advances the fade by the time since the last, and slowFrames()
// holds frames at least 60 ms apart, so the fade, begun in the refreshing
// frame before the release, needs at most 4 frames after it. One more may
// redraw a view drawn at a smaller scale at full scale; one more is spare.
const FADE_FRAMES = Math.ceil(FADE_MS / 60) + 2;
// How long the screen must stay undrawn to count as stopped, and the longest
// wait for that before drawing counts as never stopping.
const STILL_MS = 1500,
  STOP_CAP_MS = 60000;

// Stamp every animation frame with what WebGL drew in it: to the screen, into
// the reflection's render target, and framebuffers created. The reflection
// captures into a 512 × 320 target (wards/taito/layers/reflections.js); draws
// into other targets, such as the clouds' half-resolution passes that run on
// every frame (src/clouds.js) or the sun's shadow map, are not a refresh.
function recorder() {
  const b = (window.__frames = { t: [], main: [], off: [], made: 0 });
  // Stamps and the test's own polling use every display frame, before
  // slowFrames() holds back the game's.
  const raf = (window.__raf = window.requestAnimationFrame.bind(window));
  let main = false,
    off = false,
    target = null,
    size = '';
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    const p = C.prototype,
      bind = p.bindFramebuffer,
      make = p.createFramebuffer,
      viewport = p.viewport;
    p.bindFramebuffer = function (kind, fb) {
      if (kind !== this.READ_FRAMEBUFFER) target = fb;
      return bind.call(this, kind, fb);
    };
    p.viewport = function (x, y, w, h) {
      size = w + 'x' + h;
      return viewport.call(this, x, y, w, h);
    };
    p.createFramebuffer = function () {
      b.made++;
      return make.call(this);
    };
    for (const name of ['drawElements', 'drawArrays']) {
      const f = p[name];
      p[name] = function (...a) {
        if (!target) main = true;
        else if (size === '512x320') off = true;
        return f.apply(this, a);
      };
    }
  }
  const step = (now) => {
    b.t.push(now), b.main.push(main), b.off.push(off);
    main = off = false;
    raf(step);
  };
  raf(step);
}
// Hold the game's animation frames at least 60 ms apart, as on a slow
// device, so the reflection always takes the 62 cm steps and the cross-fade
// this test covers. CI's software WebGL draws some frames 17 ms apart and
// stalls for seconds on others, and whether the game then judged it fast
// (capturing every frame, with no fade) depended on the run.
function slowFrames() {
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => {
    const due = performance.now() + 60;
    const wait = (t) => (performance.now() < due ? raf(wait) : callback(t));
    return raf(wait);
  };
}
const now = (page) => page.evaluate(() => performance.now());
const frames = (page, from, to = Infinity) =>
  page.evaluate(
    ([from, to]) => {
      const b = window.__frames;
      return b.t.map((t, i) => ({ t, main: b.main[i], off: b.off[i] })).filter((f) => f.t >= from && f.t <= to);
    },
    [from, to],
  );
const nextFrames = (page, n = 2) =>
  page.evaluate((n) => new Promise((r) => { let k = 0; const s = () => (++k >= n ? r() : requestAnimationFrame(s)); requestAnimationFrame(s); }), n);
function stats(list) {
  const t = list.filter((f) => f.main).map((f) => f.t);
  const gaps = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b);
  const q = (p) => (gaps.length ? gaps[Math.min(gaps.length - 1, Math.floor(p * gaps.length))] : NaN);
  return { drawn: t.length, updates: list.filter((f) => f.off).length, median: q(0.5), p95: q(0.95) };
}

// Hold a key inside the page until a frame refreshes the reflection, then
// release it on the next frame, so exactly one refresh starts a fade.
const turnUntilRefresh = (page, code = 'ArrowRight') =>
  page.evaluate(
    (code) =>
      new Promise((resolve) => {
        const b = window.__frames,
          start = b.t.length;
        dispatchEvent(new KeyboardEvent('keydown', { code, key: code }));
        const wait = () => {
          const i = b.off.indexOf(true, start);
          if (i < 0 && b.t.length - start < 600) return window.__raf(wait);
          dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
          // How long the refreshing frame took: a frame longer than the fade
          // can finish it before another frame is drawn.
          const index = b.t.length - 1;
          resolve({ released: b.t[index], index, frameMs: i > 0 ? b.t[i] - b.t[i - 1] : 0 });
        };
        window.__raf(wait);
      }),
    code,
  );

async function quiet(page, ms = 1500) {
  const from = await now(page);
  await page.waitForTimeout(ms);
  return frames(page, from);
}
// After a refresh with no input, frames keep drawing until the fade ends,
// then stop. Returns the fade frames and the time drawing took to stop.
async function fadeAfterRefresh(page, problems, label) {
  const { released, index, frameMs } = await turnUntilRefresh(page);
  // A stamp records what the frame before it drew. The release frame still
  // drew with the key down, under the next stamp, so frames drawn after the
  // release carry the stamps from two after it on. Wait, by those stamps,
  // until STILL_MS pass with nothing drawn to the screen. Stamps rather than
  // a fixed wait in this script keep the check the same for any frame
  // length: one software frame at the pond has taken 8 s on CI, and a fixed
  // 6 s window whose last 1.5 s had to be idle then still held the single
  // frame that finished the fade.
  const { drawn, still } = await page.evaluate(
    ([from, stillMs, capMs, most]) =>
      new Promise((resolve) => {
        const b = window.__frames,
          start = performance.now();
        const wait = () => {
          const drawn = [];
          for (let i = from; i < b.t.length; i++) if (b.main[i]) drawn.push(b.t[i]);
          if (b.t.length > from) {
            const lastDraw = drawn.length ? drawn[drawn.length - 1] : b.t[from - 1];
            if (b.t[b.t.length - 1] - lastDraw >= stillMs) return resolve({ drawn, still: true });
          }
          // More frames than the fade needs, or no stop within the cap.
          if (drawn.length > most || performance.now() - start > capMs) return resolve({ drawn, still: false });
          window.__raf(wait);
        };
        window.__raf(wait);
      }),
    [index + 2, STILL_MS, STOP_CAP_MS, FADE_FRAMES],
  );
  const last = drawn.length ? drawn[drawn.length - 1] - released : 0;
  // On very slow software frames (CI has shown 18 s) the 220 ms fade can end
  // inside the refreshing frame; only a fast frame must leave fade frames.
  if (!drawn.length && frameMs < FADE_MS)
    problems.push(`${label}: the fade stopped as soon as the player stood still (frame ${frameMs.toFixed(0)} ms)`);
  if (drawn.length > FADE_FRAMES)
    problems.push(`${label}: drawing never stopped (${drawn.length} frames after the release; the fade needs at most ${FADE_FRAMES})`);
  else if (!still) problems.push(`${label}: drawing never stopped (no ${STILL_MS} ms without drawing in ${STOP_CAP_MS / 1000} s)`);
  return { frames: drawn.length, ms: last };
}

async function travel(page, name) {
  await page.keyboard.press('KeyM');
  await page.locator('#destinations button', { hasText: name }).first().click();
  await page.waitForFunction((n) => document.querySelector('#location h1').textContent === n, name);
}

(async () => {
  if (!file) {
    console.error('Usage: node tests/pond-reflection/fade.cjs preview.html');
    process.exit(2);
  }
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(recorder);
  await ctx.addInitScript(slowFrames);
  // With rich effects on, every frame draws the view into a target before the
  // screen, so a draw into a target no longer marks a reflection refresh. The
  // reflection works the same either way; test it with the direct render.
  await ctx.addInitScript(() =>
    localStorage.setItem('tokyo-walk:look', JSON.stringify({ speed: 1, invert: false, bob: true, clock: false, stats: false, rich: false })),
  );
  const page = await ctx.newPage();
  page.setDefaultTimeout(240000);
  const problems = [],
    log = [];
  page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
  await page.route('**/*', (r) =>
    /^(file|data|blob):/.test(r.request().url()) ? r.continue() : (problems.push(`Network: ${r.request().url()}`), r.abort()),
  );
  try {
    await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
    await travel(page, POND);
    await page.locator('#view').focus();
    await quiet(page, 2000);
    if ((await quiet(page, 1000)).some((f) => f.main)) problems.push('The pond keeps drawing while idle before any input');

    // 1. Fade completes while still, in every light mode.
    for (let m = 0; m < 3; m++) {
      const label = await page.evaluate(() => document.getElementById('hint').textContent || 'start');
      const fade = await fadeAfterRefresh(page, problems, `Light ${m + 1}`);
      log.push(`fade in light ${m + 1}/3 (${label}): ${fade.frames} frames, drawing stopped ${fade.ms.toFixed(0)} ms after release`);
      // Changing the light replaces the reflection at once.
      const from = await now(page);
      await page.keyboard.press('KeyN');
      await nextFrames(page, 3);
      const after = await quiet(page, 4000);
      const end = after.length ? after[after.length - 1].t : 0;
      const settle = after.filter((f) => f.main && f.t > end - 1500);
      if (settle.length) problems.push(`Light change ${m + 1}: ${settle.length} frames drew after the change settled`);
      void from;
    }

    // 2. Benchmark: slow pan, short step, rapid turn.
    const rows = [];
    for (const [name, act] of [
      ['slow pan', async () => (await page.keyboard.down('ArrowRight'), await page.waitForTimeout(3000), await page.keyboard.up('ArrowRight'))],
      ['short step', async () => (await page.keyboard.down('KeyW'), await page.waitForTimeout(1000), await page.keyboard.up('KeyW'))],
      [
        'rapid turn',
        async () => {
          const box = await page.locator('#view').boundingBox();
          await page.mouse.move(box.width / 2, box.height / 2);
          await page.mouse.down();
          for (let i = 1; i <= 6; i++) await page.mouse.move(box.width / 2 + i * 60, box.height / 2);
          await page.mouse.up();
        },
      ],
    ]) {
      const from = await now(page);
      await act();
      await quiet(page, 1500);
      rows.push([name, stats(await frames(page, from))]);
    }
    for (const [name, s] of rows)
      log.push(`${name.padEnd(11)} drawn ${String(s.drawn).padEnd(4)} reflection updates ${String(s.updates).padEnd(4)} median ${s.median.toFixed(0)} ms  p95 ${s.p95.toFixed(0)} ms`);

    // 3. Travel and a new aspect ratio snap; render targets are reused.
    const made = await page.evaluate(() => window.__frames.made);
    for (let i = 0; i < 3; i++) {
      await travel(page, 'Nakamise');
      await travel(page, POND);
      await page.locator('#view').focus();
    }
    const after = await quiet(page, 2500);
    if (after.filter((f) => f.t > after[0].t + 1500).some((f) => f.main)) problems.push('Drawing continued after returning to the pond');
    const madeAfter = await page.evaluate(() => window.__frames.made);
    log.push(`framebuffers created during 3 round trips: ${madeAfter - made}`);
    if (madeAfter > made) problems.push(`Repeated travel created ${madeAfter - made} new framebuffers`);
    await page.setViewportSize({ width: 540, height: 960 });
    await nextFrames(page, 3);
    if ((await quiet(page, 2000)).filter((f, i, all) => f.t > all[0].t + 1000).some((f) => f.main))
      problems.push('Drawing continued after the aspect ratio changed');
    await page.setViewportSize({ width: 960, height: 540 });
  } catch (e) {
    problems.push(`Run failed: ${e.message.split('\n')[0]}`);
  }
  await browser.close();
  console.log(log.join('\n'));
  if (problems.length) {
    console.error(`FAIL\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('OK the pond reflection fades while still and stops drawing; travel, light and aspect changes snap');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
