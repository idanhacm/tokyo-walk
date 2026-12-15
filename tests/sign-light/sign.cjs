// Run against an offline Taitō build. See README.md for the matched views.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

const [, , file, output] = process.argv;
const entrance = '-21.9,-113,274';
const panels = [[155, 80, 120, 161], [560, 80, 120, 161]];
const failures = [];

// Read the rendered image, excluding frames, hems and posts. Compare dark and
// light areas across each panel so glyph outlines and font metrics can vary.
async function capture(page, label, boxes) {
  const png = await page.screenshot({
    style: '#hud, #hint, #inspectBtn { visibility: hidden !important }',
    path: output && path.join(output, label + '.png'),
  });
  const contrast = await page.evaluate(async ([data, boxes]) => {
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
    const c = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    c.drawImage(bitmap, 0, 0);
    bitmap.close();
    return boxes.map((box) => {
      const pixels = c.getImageData(...box).data;
      const values = [];
      for (let i = 0; i < pixels.length; i += 4)
        values.push(0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]);
      values.sort((a, b) => a - b);
      const p = (q) => values[Math.floor(values.length * q)];
      return Math.round(p(0.95) - p(0.05));
    });
  }, [png.toString('base64'), boxes]);
  console.log(label, 'luma spread', contrast.join(' / '));
  if (contrast.some((n) => n < 60)) failures.push(label + ' low contrast');
  return contrast;
}

async function check(browser, rich) {
  const name = rich ? 'rich' : 'plain';
  const page = await browser.newPage({ viewport: { width: 832, height: 468 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => failures.push(e.message));
  page.on('websocket', () => failures.push('WebSocket attempt'));
  // Instrument only the HTML response in this test. Keep the game file intact.
  const html = fs.readFileSync(file, 'utf8').replace('start().catch', `
    window.probe = () => ({
      mode, idle: !dirty, x: player.x, rich: look.rich,
      programs: renderer.info.programs.length, textures: renderer.info.memory.textures,
      versions: [materials.signteaNoren, materials.signteaTag, materials.signmarket].map(m => m.version),
    });
    start().catch`);
  const url = pathToFileURL(path.resolve(file)).href;
  await page.route('**/*', (r) => {
    const requested = r.request().url().split('#')[0];
    if (requested === url) return r.fulfill({ contentType: 'text/html', body: html });
    if (/^(blob|data):/.test(requested)) return r.continue();
    failures.push('External request');
    return r.abort();
  });
  if (!rich) await page.addInitScript(() => localStorage.setItem('tokyo-walk:look', JSON.stringify({ speed: 1, rich: false })));
  const wait = (mode, x) => page.waitForFunction(([n, x]) => {
    if (!document.getElementById('loading')?.hidden) return false;
    const p = window.probe();
    return p.idle && p.mode === n && Math.abs(p.x - x) < 0.01;
  }, [mode, x]);
  const go = async (at) => {
    await page.evaluate((spot) => { location.hash = 'at=' + spot; }, at);
    await wait(2, Number(at.split(',')[0]));
  };
  await page.goto(url + '#at=' + entrance);
  await wait(0, -21.9);
  const initial = await page.evaluate(() => window.probe());
  assert.equal(initial.rich, rich);
  await capture(page, name + '-day', panels);
  const counts = [];
  let night;
  for (let i = 0; i < 9; i++) {
    const mode = (i + 1) % 3;
    await page.locator('#view').focus();
    const start = performance.now();
    await page.keyboard.press('KeyN');
    await wait(mode, -21.9);
    if (!i) console.log(name, 'first switch to idle (ms)', Math.round(performance.now() - start));
    const p = await page.evaluate(() => window.probe());
    assert.deepEqual(p.versions, initial.versions, 'material recompiled during lighting cycle');
    counts.push([p.programs, p.textures]);
    if (i < 3) {
      const spread = await capture(page, name + '-' + ['return', 'golden', 'night'][mode], panels);
      if (mode === 2) night = spread;
    }
  }
  console.log(name, 'programs/textures', [initial.programs, initial.textures], counts);
  assert.deepEqual(counts.slice(6), counts.slice(3, 6), 'resources grew after warmup');
  for (const n of [1, 2]) {
    await page.keyboard.press('KeyN');
    await wait(n, -21.9);
  }
  // Leave the entrance for the counter tag and the west Kaminarimon board.
  await go('-20,-113,274');
  await capture(page, name + '-tag', [[153, 353, 84, 55]]);
  await go('-33.6,-46.5,4');
  await capture(page, name + '-gate', [[390, 15, 54, 130]]);
  await go(entrance);
  const back = await capture(page, name + '-back', panels);
  // A spot link overrides saved lighting. Remove just the fragment before reload.
  await page.evaluate(() => {
    history.replaceState(null, '', location.href.split('#')[0]);
    dispatchEvent(new Event('pagehide'));
  });
  await page.reload();
  await wait(2, -21.9);
  const saved = await capture(page, name + '-saved', panels);
  for (const sample of [back, saved])
    if (sample.some((value, i) => Math.abs(night[i] - value) > 20)) failures.push(name + ' inconsistent night');
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const rich of [true, false]) await check(browser, rich);
    assert.deepEqual(failures, []);
    console.log('OK both curtains, counter tag and gate board, offline');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
