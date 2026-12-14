// Load built wards in headless Chromium and fail on script errors or network use.
// Usage: node tools/smoke.cjs taito.html [more.html ...]
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const path = require('path');

(async () => {
  const files = process.argv.slice(2);
  if (!files.length) throw new Error('Pass at least one built ward HTML file');
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  let failed = false;
  for (const file of files) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const problems = [];
    page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(`Console: ${m.text()}`));
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
      problems.push(`Network request: ${url}`);
      return route.abort();
    });
    const started = Date.now();
    await page.goto(pathToFileURL(path.resolve(file)).href);
    // Give the module time to decode textures, build the city and draw frames.
    await page.waitForTimeout(8000);
    const canvas = await page.evaluate(() => {
      const c = document.getElementById('view');
      return c ? [c.width, c.height] : null;
    });
    if (!canvas || !canvas[0] || !canvas[1]) problems.push('The #view canvas is missing or empty');
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    if (problems.length) {
      failed = true;
      console.error(`FAIL ${file} (${seconds}s)\n  ${problems.join('\n  ')}`);
    } else {
      console.log(`OK ${file} loaded without errors (${seconds}s)`);
    }
    await page.close();
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
