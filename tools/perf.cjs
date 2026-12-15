// Measure load time and frame time at every map stop of a built ward.
//   node tools/perf.cjs preview.html [--width 1280 --height 720] [--frames 20]
// Holds the right arrow so each frame renders, and reports the median and
// slowest frame per stop.
// Numbers from headless software rendering are only comparable with each
// other: use them to spot regressions between builds on the same machine.
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? +args[i + 1] : fallback;
};
const file = args.find((a) => a.endsWith('.html'));
if (!file) {
  console.error('Usage: node tools/perf.cjs preview.html [--width 1280 --height 720] [--frames 20]');
  process.exit(2);
}
const width = opt('width', 1280),
  height = opt('height', 720),
  frames = opt('frames', 20);

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const started = Date.now();
  await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
  const load = (Date.now() - started) / 1000;
  const names = await page.$$eval('#destinations button', (b) => b.map((x) => x.lastChild.firstChild.textContent.trim()));
  const rows = [];
  for (let i = 0; i < names.length; i++) {
    await page.keyboard.press('KeyM');
    await page.locator('#destinations button').nth(i).click();
    await page.locator('#view').focus();
    await page.keyboard.down('ArrowRight');
    const times = await page.evaluate(
      (n) =>
        new Promise((resolve) => {
          const t = [];
          const step = (now) => (t.push(now), t.length <= n ? requestAnimationFrame(step) : resolve(t));
          requestAnimationFrame(step);
        }),
      frames,
    );
    await page.keyboard.up('ArrowRight');
    const gaps = times
      .slice(2)
      .map((v, k) => v - times[k + 1])
      .sort((a, b) => a - b);
    rows.push([names[i], gaps[gaps.length >> 1], gaps[gaps.length - 1]]);
  }
  await browser.close();
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`${path.basename(file)} at ${width}×${height}: loaded in ${load.toFixed(1)} s`);
  console.log(pad('Stop', 22) + pad('median ms', 11) + 'slowest ms');
  for (const [name, median, worst] of rows) console.log(pad(name, 22) + pad(median.toFixed(0), 11) + worst.toFixed(0));
  const all = rows.map((r) => r[1]).sort((a, b) => a - b);
  console.log(`Median of stop medians ${all[all.length >> 1].toFixed(0)} ms; slowest stop ${rows.reduce((a, b) => (b[1] > a[1] ? b : a))[0]}`);
  if (errors.length) {
    console.error('Page errors:\n  ' + errors.join('\n  '));
    process.exit(1);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
