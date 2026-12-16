// Rich effects off must free the postprocessing targets without a reload.
//   node tests/post-resources/resources.cjs preview.html
// An instrumented copy of the build (written to a temporary folder; the
// shipped file is unchanged) counts postTarget() allocations and exposes the
// effects state and the renderer's texture count. Checks, at 390 × 844:
//  1. Starting with effects off allocates no postprocessing target.
//  2. Turning effects off in Help and closing it releases the view and all
//     bloom targets on the next drawn frame; later frames release nothing.
//  3. Five on/off cycles across Nakamise and Shinobazu Pond, a rotation to
//     landscape and a photo keep the texture count stable and the view sized
//     to the drawing buffer.
//  4. Without float render targets the view draws directly, once, with no
//     retry and no allocations.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const path = require('path');

const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
const PHONE = { width: 390, height: 844 };

function instrument(html) {
  const hooks = {
    'function postTarget(w, h, extra = {}) {': 'window.__post.made++;',
    'function renderView(ahead = false) {': 'window.__post.fx = postFx; window.__post.renderer = renderer; window.__post.frames++;',
    'function postSetup() {': 'window.__post.setups++;',
  };
  for (const [head, call] of Object.entries(hooks)) {
    if (html.split(head).length !== 2) throw new Error(`Expected one "${head}" in the build`);
    html = html.replace(head, () => head + ' ' + call);
  }
  const open = '<script type="module">';
  return html.replace(open, () => open + 'window.__post = { made: 0, frames: 0, setups: 0 };');
}

const state = (page) =>
  page.evaluate(() => {
    const p = window.__post,
      fx = p.fx,
      r = p.renderer;
    return {
      made: p.made,
      frames: p.frames,
      setups: p.setups,
      live: fx ? (fx.view ? 1 : 0) + fx.down.length + fx.up.length : 0,
      view: fx && fx.view ? [fx.view.width, fx.view.height] : null,
      buffer: r ? [r.domElement.width, r.domElement.height] : null,
      textures: r ? r.info.memory.textures : 0,
      failed: fx ? fx.failed : null,
    };
  });
// Run an action and wait until at least one frame is drawn after it started.
async function drawn(page, act) {
  const from = await page.evaluate(() => window.__post.frames);
  await act();
  await page.waitForFunction((f) => window.__post.frames > f, from, { timeout: 240000, polling: 100 });
}
async function travel(page, name) {
  await drawn(page, async () => {
    await page.keyboard.press('KeyM');
    await page.locator('#destinations button', { hasText: name }).first().click();
    await page.waitForFunction((n) => document.querySelector('#location h1').textContent === n, name);
  });
}
async function setRich(page, on) {
  await page.locator('#helpBtn').click();
  await page.locator('#richEffects').setChecked(on);
  // Closing Help draws a frame with the new setting; nudge the view as well.
  await drawn(page, async () => {
    await page.keyboard.press('Escape');
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(150);
    await page.keyboard.up('ArrowRight');
  });
}

async function open(browser, copy, { rich = true, noFloat = false } = {}) {
  const ctx = await browser.newContext({ viewport: PHONE });
  await ctx.addInitScript((rich) => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('tokyo-walk:look', JSON.stringify({ speed: 1, invert: false, bob: true, clock: false, rich }));
    }
  }, rich);
  if (noFloat)
    await ctx.addInitScript(() => {
      for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
        if (!C) continue;
        const get = C.prototype.getExtension,
          list = C.prototype.getSupportedExtensions;
        C.prototype.getExtension = function (name) {
          return /color_buffer_(half_)?float/i.test(name) ? null : get.call(this, name);
        };
        C.prototype.getSupportedExtensions = function () {
          return (list.call(this) || []).filter((e) => !/color_buffer_(half_)?float/i.test(e));
        };
      }
    });
  const page = await ctx.newPage();
  page.setDefaultTimeout(240000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
  page.on('websocket', (w) => problems.push(`WebSocket: ${w.url()}`));
  await page.route('**/*', (r) =>
    /^(file|data|blob):/.test(r.request().url()) ? r.continue() : (problems.push(`Network: ${r.request().url()}`), r.abort()),
  );
  await page.goto(pathToFileURL(copy).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
  return { ctx, page, problems };
}

(async () => {
  if (!file) {
    console.error('Usage: node tests/post-resources/resources.cjs preview.html');
    process.exit(2);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'post-resources-'));
  const copy = path.join(dir, 'post.html');
  fs.writeFileSync(copy, instrument(fs.readFileSync(file, 'utf8')));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const problems = [],
    log = [];
  try {
    // 1. Effects off from the start.
    {
      const run = await open(browser, copy, { rich: false });
      await travel(run.page, 'Nakamise');
      const s = await state(run.page);
      log.push(`Effects off from the start: ${s.made} targets allocated, ${s.textures} textures`);
      if (s.made) problems.push(`Starting with effects off allocated ${s.made} postprocessing targets`);
      problems.push(...run.problems);
      await run.ctx.close();
    }
    // 2 and 3. Effects on, then off and on again.
    {
      const run = await open(browser, copy, { rich: true }),
        page = run.page;
      await travel(page, 'Nakamise');
      const on = await state(page);
      log.push(`Effects on at Nakamise: ${on.live} live targets (${on.made} allocated), view ${on.view}, ${on.textures} textures`);
      if (on.live !== 12) problems.push(`Expected 12 live targets with effects on, found ${on.live}`);
      await setRich(page, false);
      const off = await state(page);
      log.push(`Effects off: ${off.live} live targets, ${off.textures} textures`);
      if (off.live) problems.push(`${off.live} targets still held after turning effects off`);
      await travel(page, 'Shinobazu Pond');
      await travel(page, 'Nakamise');
      const still = await state(page);
      if (still.made !== off.made || still.live) problems.push('Direct frames allocated or held targets after release');
      const counts = [];
      for (let i = 0; i < 5; i++) {
        await setRich(page, true);
        await travel(page, i % 2 ? 'Nakamise' : 'Shinobazu Pond');
        const a = await state(page);
        await setRich(page, false);
        const b = await state(page);
        counts.push([a.textures, b.textures]);
        if (a.live !== 12) problems.push(`Cycle ${i + 1}: ${a.live} live targets with effects on`);
        if (b.live) problems.push(`Cycle ${i + 1}: ${b.live} targets held with effects off`);
        if (!a.view || a.view[0] !== a.buffer[0] || a.view[1] !== a.buffer[1])
          problems.push(`Cycle ${i + 1}: view ${a.view} does not match the drawing buffer ${a.buffer}`);
      }
      log.push(`Textures over 5 cycles (on / off): ${counts.map((c) => c.join(' / ')).join(', ')}`);
      const ons = new Set(counts.map((c) => c[0])),
        offs = new Set(counts.map((c) => c[1]));
      if (ons.size > 1 || offs.size > 1) problems.push('The texture count drifted across on/off cycles');
      // Rotate to landscape with effects on, then save a photo.
      await setRich(page, true);
      await drawn(page, () => page.setViewportSize({ width: PHONE.height, height: PHONE.width }));
      const turned = await state(page);
      log.push(`Landscape: view ${turned.view}, drawing buffer ${turned.buffer}`);
      if (!turned.view || turned.view[0] !== turned.buffer[0] || turned.view[1] !== turned.buffer[1])
        problems.push(`After rotating, view ${turned.view} does not match the drawing buffer ${turned.buffer}`);
      await page.locator('#view').focus();
      const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('KeyP')]);
      const png = fs.readFileSync(await download.path());
      log.push(`Photo after the changes: ${png.length} bytes`);
      if (png.length < 20000) problems.push(`The photo looks blank (${png.length} bytes)`);
      const after = await state(page);
      if (after.made !== turned.made) problems.push('The photo allocated new targets');
      problems.push(...run.problems);
      await run.ctx.close();
    }
    // 4. No float render targets: direct drawing, decided once.
    {
      const run = await open(browser, copy, { rich: true, noFloat: true });
      await travel(run.page, 'Nakamise');
      await travel(run.page, 'Shinobazu Pond');
      const s = await state(run.page);
      log.push(`Without float targets: ${s.made} allocated, failed=${s.failed}, ${s.frames} frames drawn`);
      if (s.made) problems.push(`The float fallback allocated ${s.made} targets`);
      if (s.failed !== true) problems.push('The float fallback was not recorded');
      problems.push(...run.problems);
      await run.ctx.close();
    }
  } catch (e) {
    problems.push(`Run failed: ${e.message.split('\n')[0]}`);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('390 × 844, headless Chromium, software WebGL');
  console.log(log.join('\n'));
  if (problems.length) {
    console.error('FAIL\n  ' + problems.join('\n  '));
    process.exit(1);
  }
  console.log('OK effects targets are freed when Rich effects is off and rebuilt cleanly');
})();
