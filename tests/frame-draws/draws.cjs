// Compare the "Show frame time" readout with WebGL's own draw counts.
//   node tests/frame-draws/draws.cjs preview.html [--phone]
// A test-only wrapper counts draw calls and triangles per animation frame, on
// screen and into render targets (shadow map, reflection). After each action
// the view goes still and the readout ("Still · N draws · Tk triangles") must
// match the last drawn frame: calls exactly, triangles within display rounding.
const { installGroundProbe, checkGround } = require('../ground-samplers/probe.cjs');
const { chromium, devices } = require('playwright');
const { pathToFileURL } = require('url');
const path = require('path');

const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith('.html'));
const phone = args.includes('--phone');

function counter() {
  const b = (window.__draws = { frames: [], cur: { on: 0, off: 0, tris: 0 } });
  let target = null;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    const p = C.prototype,
      bind = p.bindFramebuffer;
    p.bindFramebuffer = function (kind, fb) {
      if (kind !== this.READ_FRAMEBUFFER) target = fb;
      return bind.call(this, kind, fb);
    };
    const wrap = (name, countAt, instAt) => {
      const f = p[name];
      if (!f) return;
      p[name] = function (...a) {
        const c = b.cur;
        target ? c.off++ : c.on++;
        if (a[0] === this.TRIANGLES) c.tris += (a[countAt] / 3) * (instAt ? a[instAt] : 1);
        return f.apply(this, a);
      };
    };
    wrap('drawElements', 1);
    wrap('drawArrays', 2);
    wrap('drawElementsInstanced', 1, 4);
    wrap('drawArraysInstanced', 2, 3);
  }
  // Note when the readout text is written, so a check can tell whether it was
  // refreshed after the last drawn frame (it refreshes at most every 500 ms).
  b.readAt = -Infinity;
  const watch = () => {
    const el = document.getElementById('stats');
    if (!el) return setTimeout(watch, 50);
    new MutationObserver(() => (b.readAt = performance.now())).observe(el, { childList: true, characterData: true, subtree: true });
  };
  watch();
  const step = (now) => {
    if (b.cur.on || b.cur.off) b.frames.push({ t: now, ...b.cur });
    b.cur = { on: 0, off: 0, tris: 0 };
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const readout = (page) => page.evaluate(() => document.getElementById('stats').textContent);
// Wait until nothing has been drawn for 2.5 s, the readout says Still and it
// was rewritten after the last drawn frame. Returns that frame and the text,
// read together so a frame drawn in between cannot pair with an old readout.
async function still(page) {
  const handle = await page.waitForFunction(
    () => {
      const b = window.__draws,
        f = b.frames.filter((x) => x.on).at(-1),
        text = document.getElementById('stats').textContent;
      const idle = !f || performance.now() - f.t > 2500;
      return idle && /^Still · /.test(text) && (!f || b.readAt > f.t) && { f, text };
    },
    null,
    { timeout: 120000, polling: 100 },
  );
  return handle.jsonValue();
}
// On a slow software renderer, draws made by the light change outside the
// game's own frame can land in the same animation frame as a drawn frame, so
// the counter sees more draws than that frame made. When the first reading
// differs, redraw once with a short turn and compare that frame instead; two
// different readings in a row fail.
async function compare(page, label, rows, problems, retry = true) {
  const { f, text } = await still(page);
  const m = /^Still · (\d+) draws · (\d+)k triangles$/.exec(text);
  const calls = f.on + f.off;
  const found = [];
  if (!m) found.push(`${label}: unreadable "${text}"`);
  else {
    if (+m[1] !== calls) found.push(`${label}: shows ${m[1]} draws, WebGL drew ${calls}`);
    if (Math.abs(+m[2] - f.tris / 1000) > 0.51) found.push(`${label}: shows ${m[2]}k triangles, WebGL drew ${f.tris}`);
  }
  if (found.length) {
    // The counter's last few frames and when the readout was last written,
    // so a CI log shows which frame the readout described (on 3f2c43d it
    // showed 294 draws twice while WebGL's last frame drew 173).
    const recent = await page.evaluate(() => {
      const b = window.__draws,
        now = performance.now();
      return { frames: b.frames.slice(-6).map((x) => ({ ...x, t: x.t - now })), readAt: b.readAt - now };
    });
    console.log(
      `${label}: last frames ` +
        recent.frames.map((x) => `${Math.round(x.t)} ms ${x.on}+${x.off} draws ${(x.tris / 1000).toFixed(1)}k`).join(', ') +
        `; readout written ${Math.round(recent.readAt)} ms`,
    );
  }
  if (found.length && retry) {
    console.log(`${label}: ${found.join('; ')}; redrawing once`);
    await hold(page, 'ArrowLeft', 40);
    return compare(page, `${label} (redrawn)`, rows, problems, false);
  }
  rows.push([label, text.replace(/^Still · /, ''), `${calls} (${f.on} on screen, ${f.off} offscreen)`, `${(f.tris / 1000).toFixed(1)}k`]);
  problems.push(...found);
}
async function travel(page, name) {
  await page.keyboard.press('KeyM');
  await page.locator('#destinations button', { hasText: name }).first().click();
  await page.waitForFunction((n) => document.querySelector('#location h1').textContent === n, name);
  await page.locator('#view').focus();
}
async function hold(page, key, ms) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

(async () => {
  if (!file) {
    console.error('Usage: node tests/frame-draws/draws.cjs preview.html [--phone]');
    process.exit(2);
  }
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const ctx = await browser.newContext(phone ? iphone : { viewport: { width: 960, height: 540 } });
  // Exercise the 16-unit path even when headless Chromium exposes 32.
  // The regular smoke and phone runs use the native limit.
  await ctx.addInitScript(installGroundProbe, 16);
  await ctx.addInitScript(counter);
  await ctx.addInitScript(() =>
    localStorage.setItem('tokyo-walk:look', JSON.stringify({ speed: 1, invert: false, bob: true, clock: false, stats: true })),
  );
  const page = await ctx.newPage();
  page.setDefaultTimeout(240000);
  const problems = [],
    rows = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
  page.on('websocket', (w) => problems.push(`WebSocket: ${w.url()}`));
  await page.route('**/*', (r) =>
    /^(file|data|blob):/.test(r.request().url()) ? r.continue() : (problems.push(`Network: ${r.request().url()}`), r.abort()),
  );
  try {
    await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
    await page.locator('#view').focus();
    await travel(page, 'Nakamise');
    await compare(page, 'Stop 2 Nakamise (no water)', rows, problems);
    await travel(page, 'Shinobazu Pond');
    await compare(page, 'Stop 9 pond, arrival', rows, problems);
    await page.keyboard.press('KeyN');
    await compare(page, 'Pond, golden hour', rows, problems);
    await page.keyboard.press('KeyN');
    await page.keyboard.press('KeyN');
    await hold(page, 'ArrowRight', 2500);
    await compare(page, 'Pond, slow turn', rows, problems);
    // A short tap: the reflection is reused, so the frame has no offscreen pass.
    await hold(page, 'ArrowLeft', 40);
    await compare(page, 'Pond, frame reusing the reflection', rows, problems);
    // A photo renders outside the frame loop; it must not leak into the next frame.
    await Promise.all([page.waitForEvent('download'), page.keyboard.press('KeyP')]);
    await hold(page, 'ArrowLeft', 40);
    await compare(page, 'Pond, after a photo', rows, problems);
    for (let i = 0; i < 3; i++) {
      await travel(page, 'Nakamise');
      await travel(page, 'Shinobazu Pond');
    }
    await compare(page, 'Pond after 3 round trips', rows, problems);
    console.log('Linked and drawn street materials', checkGround(await page.evaluate(() => window.__streetGL)));
    // Hiding and showing the readout keeps an idle view idle.
    const before = (await page.evaluate(() => window.__draws.frames.length));
    for (const on of [false, true]) {
      await page.keyboard.press('Slash');
      await page.locator('#showStats').setChecked(on);
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(1500);
    const woke = (await page.evaluate(() => window.__draws.frames.length)) - before;
    rows.push(['Toggle readout off and on', await readout(page), `${woke} frames drawn (menu open and close)`, '']);
    await compare(page, 'After toggling the readout', rows, problems);
  } catch (e) {
    problems.push(`Run failed: ${e.message.split('\n')[0]}`);
  }
  await browser.close();
  console.log(`${phone ? 'Emulated iPhone 13' : '960 × 540'}, headless Chromium, software WebGL`);
  console.log('Pass | Readout | WebGL draws | WebGL triangles');
  for (const r of rows) console.log(r.join(' | '));
  if (problems.length) {
    console.error(`FAIL\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('OK the readout matches WebGL for every pass');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
