// Load built wards in headless Chromium, walk a short route and fail on script
// errors, network use or broken controls.
// Usage: node tools/smoke.cjs taito.html [more.html ...]
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const path = require('path');

// The minimap is a 2D canvas redrawn around the player, so it is cheap to read
// even when WebGL renders in software at a few frames per second.
const view = (page) => page.evaluate(() => document.getElementById('mini').toDataURL());
const title = (page) => page.locator('#location h1').textContent();
const shown = (page, id) => page.evaluate((i) => !document.getElementById(i).hidden, id);

// Spawn, walk forward, open the map, travel to the last stop, then return to spawn.
async function runRoute(page, problems) {
  const spawn = await title(page);
  await page.locator('#view').focus();
  const before = await view(page);
  await page.keyboard.down('KeyW');
  let moved = false;
  for (let waited = 0; !moved && waited < 30000; waited += 500) {
    await page.waitForTimeout(500);
    moved = (await view(page)) !== before;
  }
  await page.keyboard.up('KeyW');
  if (!moved) problems.push('Holding W did not move the player');
  await page.keyboard.press('KeyM');
  if (!(await shown(page, 'overlay')) || !(await shown(page, 'mapLayout'))) problems.push('M did not open the map');
  const stops = page.locator('#destinations button');
  const count = await stops.count();
  if (!count) {
    problems.push('The map lists no stops');
    return '';
  }
  const name = (await stops.nth(count - 1).evaluate((b) => b.lastChild.firstChild.textContent)).trim();
  await stops.nth(count - 1).click();
  await page.waitForFunction(() => document.getElementById('overlay').hidden, null, { timeout: 30000 }).catch(() => {});
  if (await shown(page, 'overlay')) problems.push('Choosing a stop did not close the map');
  const titled = (text) =>
    page
      .waitForFunction((t) => document.querySelector('#location h1').textContent === t, text, { timeout: 30000 })
      .catch(() => {});
  if (count > 1) await titled(name);
  const arrived = await title(page);
  if (count > 1 && arrived !== name) problems.push(`Expected to arrive at "${name}" but the title shows "${arrived}"`);
  await page.locator('#view').focus();
  await page.keyboard.press('KeyR');
  await titled(spawn);
  if ((await title(page)) !== spawn) problems.push('R did not return to spawn');
  return `${spawn} → ${arrived} → back`;
}

(async () => {
  const files = process.argv.slice(2);
  if (!files.length) throw new Error('Pass at least one built ward HTML file');
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  let failed = false;
  for (const file of files) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.setDefaultTimeout(120000);
    const problems = [];
    page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(`Console: ${m.text()}`));
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
      problems.push(`Network request: ${url}`);
      return route.abort();
    });
    let route = '';
    const started = Date.now();
    // CI runners render in software and can take minutes to decode a large ward.
    await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
    try {
      await page.waitForSelector('#loading', { state: 'hidden', timeout: 240000 });
      route = await runRoute(page, problems);
    } catch (e) {
      problems.push(`Route failed: ${e.message.split('\n')[0]}`);
    }
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    if (problems.length) {
      failed = true;
      console.error(`FAIL ${file} (${seconds}s)\n  ${problems.join('\n  ')}`);
    } else {
      console.log(`OK ${file} loaded and walked ${route} (${seconds}s)`);
    }
    await page.close();
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
