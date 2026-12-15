// Save JPEG screenshots of a built ward at chosen map stops and lighting, for
// comparing visual changes before and after and for pull request evidence.
//   node tools/shots.cjs preview.html [--out shots] [--stops 1,2,9] [--light day,golden,night]
//                        [--width 1280 --height 720] [--at x,z,deg ...] [--prefix before] [--plain] [--hud]
// Stops are 1-based map stop numbers (default: all). --at adds a view from any
// spot, using the same east, south and bearing values as a shared spot link.
// The display (compass, minimap, title and hints) is hidden in each picture
// unless --hud keeps it, as in the README pictures.
// --plain unticks "Rich effects" first, to see the view without bloom and grading.
// Headless Chromium renders WebGL in software, so expect several seconds per picture.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const all = (name) => args.flatMap((a, i) => (a === '--' + name ? [args[i + 1]] : []));
const file = args.find((a) => a.endsWith('.html'));
if (!file) {
  console.error('Usage: node tools/shots.cjs preview.html [--out shots] [--stops 1,2] [--light day,night]');
  process.exit(2);
}
const out = path.resolve(opt('out', 'shots'));
const width = +opt('width', 1280),
  height = +opt('height', 720),
  prefix = opt('prefix', ''),
  modes = ['day', 'golden', 'night'],
  lights = opt('light', 'day,golden,night').split(',').map((m) => modes.indexOf(m.trim()));
if (lights.some((m) => m < 0)) {
  console.error('Lighting must be day, golden or night');
  process.exit(2);
}
const slug = (t) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// Wait for a few animation frames, so the view after travel or a light change is drawn.
const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        let n = 0;
        const next = () => (++n > 3 ? resolve() : requestAnimationFrame(next));
        requestAnimationFrame(next);
      }),
  );

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(240000);
  if (args.includes('--plain'))
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tokyo-walk:look', JSON.stringify({ speed: 1, invert: false, bob: true, rich: false }));
      } catch {}
    });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const started = Date.now();
  await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
  console.log(`Loaded in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  const names = await page.$$eval('#destinations button', (b) => b.map((x) => x.lastChild.firstChild.textContent.trim()));
  const chosen = opt('stops', null);
  const stops = chosen ? chosen.split(',').map((n) => +n - 1).filter((i) => names[i]) : names.map((_, i) => i);
  const views = [
    ...stops.map((i) => ({ name: String(i + 1).padStart(2, '0') + '-' + slug(names[i]), stop: i })),
    ...all('at').map((at) => ({ name: 'at-' + slug(at), at })),
  ];
  let mode = 0;
  for (const want of lights) {
    // N cycles daylight, golden hour and night.
    await page.locator('#view').focus();
    while (mode !== want) {
      await page.keyboard.press('KeyN');
      mode = (mode + 1) % 3;
    }
    for (const view of views) {
      const t0 = Date.now();
      if (view.stop !== undefined) {
        await page.keyboard.press('KeyM');
        await page.locator('#destinations button').nth(view.stop).click();
        await page.waitForFunction(() => document.getElementById('overlay').hidden);
      } else {
        await page.evaluate((at) => (location.hash = '#at=' + at), view.at);
      }
      await page.locator('#view').focus();
      await settle(page);
      await page.waitForTimeout(400);
      await settle(page);
      const name = (prefix ? prefix + '-' : '') + view.name + '-' + modes[want] + '.jpg';
      await page.screenshot({
        path: path.join(out, name),
        type: 'jpeg',
        quality: 88,
        style: (args.includes('--hud') ? '' : '#hud, ') + '#hint, #inspectBtn { visibility: hidden !important; }',
      });
      console.log(`${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    }
  }
  await browser.close();
  if (errors.length) {
    console.error('Page errors:\n' + [...new Set(errors)].join('\n'));
    process.exit(1);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
