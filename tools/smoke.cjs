// Load built wards in headless Chromium, walk a route and fail on script errors,
// network use or broken controls. Needs Playwright with its Chromium:
//   npm install --no-save playwright@1.63.0 && npx playwright install chromium
//
// Usage:
//   node tools/smoke.cjs taito.html [more.html ...]   short check for each ward
//   node tools/smoke.cjs --full preview.html          every map stop, stop search,
//                                                     photo, guide, lighting, reset,
//                                                     Hall of Fame, gamepad and a
//                                                     phone-sized touch pass
//   node tools/smoke.cjs --self-test preview.html     expect a deliberately broken
//                                                     temporary copy to fail
const { chromium, devices } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const path = require('path');

// The minimap is a 2D canvas redrawn around the player, so it is cheap to read
// even when WebGL renders in software at a few frames per second.
const view = (page) => page.evaluate(() => document.getElementById('mini').toDataURL());
const title = (page) => page.locator('#location h1').textContent();
const shown = (page, id) => page.evaluate((i) => !document.getElementById(i).hidden, id);
// Poll on a timer rather than each animation frame: in CI a software-rendered
// phone frame can take longer than a 2.2 s hint stays on screen.
// CI frames after the visual overhaul can take 10-20 s in software rendering.
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 90000, polling: 100 }).then(
  () => true,
  () => false,
);
const titled = (page, text) => until(page, (t) => document.querySelector('#location h1').textContent === t, text);
// A light change names the new light in a hint for 2.2 s. The frame drawn after
// the change can outlast that in CI's software renderer, so read the hint's
// text, which stays after it hides, and clear it first so no older hint passes.
async function switchLight(page, act, mode) {
  await page.evaluate(() => (document.getElementById('hint').textContent = ''));
  await act();
  return until(page, (t) => document.getElementById('hint').textContent === t, mode);
}
const closed = (page) => until(page, () => document.getElementById('overlay').hidden);

async function stopNames(page) {
  return page.$$eval('#destinations button', (buttons) =>
    buttons.map((b) => b.lastChild.firstChild.textContent.trim()),
  );
}

// Open the map, choose stop i from #destinations and confirm the location title.
async function visit(page, problems, i, open) {
  await open();
  if (!(await shown(page, 'overlay')) || !(await shown(page, 'mapLayout'))) {
    problems.push('The map did not open');
    return false;
  }
  const button = page.locator('#destinations button').nth(i);
  const name = (await button.evaluate((b) => b.lastChild.firstChild.textContent)).trim();
  await clickNow(page, button);
  if (!(await closed(page))) problems.push(`Choosing ${name} did not close the map`);
  if (!(await titled(page, name))) {
    problems.push(`Stop ${i + 1} "${name}" shows "${await title(page)}" after travel`);
    return false;
  }
  return true;
}

async function walkForward(page, problems) {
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
}

// P saves a PNG photo of the view named after the ward and nearest stop.
async function takePhoto(page, problems) {
  await page.locator('#view').focus();
  const [photo] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }).catch(() => null),
    page.keyboard.press('KeyP'),
  ]);
  if (!photo || !/^tokyo-walk-[a-z0-9-]+-\d{8}-\d{4}\.png$/.test(photo.suggestedFilename()))
    problems.push(`P did not save a photo (${photo?.suggestedFilename() ?? 'no download'})`);
}

// Hold a gamepad button until the game's next frames have read it, then release.
async function padTap(page, i) {
  await page.evaluate((i) => (window.__smokePad.buttons[i] = { pressed: true }), i);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.evaluate((i) => (window.__smokePad.buttons[i] = { pressed: false }), i);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

// Gamepad: Start opens the map, B closes it, Y changes the light, X saves a photo.
async function gamepadRoute(page, problems) {
  await padTap(page, 9);
  if (!(await shown(page, 'mapLayout'))) problems.push('Gamepad Start did not open the map');
  await padTap(page, 1);
  if (!(await closed(page))) problems.push('Gamepad B did not close the map');
  if (!(await switchLight(page, () => padTap(page, 3), 'Golden hour'))) problems.push('Gamepad Y did not change the light');
  const [photo] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }).catch(() => null), padTap(page, 2)]);
  if (!photo) problems.push('Gamepad X did not save a photo');
}

// Short check: spawn, walk forward, open the map, travel to the last stop, return.
async function shortRoute(page, problems) {
  const spawn = await title(page);
  await walkForward(page, problems);
  const names = await stopNames(page);
  if (!names.length) {
    problems.push('The map lists no stops');
    return '';
  }
  await visit(page, problems, names.length - 1, () => page.keyboard.press('KeyM'));
  const arrived = await title(page);
  await takePhoto(page, problems);
  // Copy a link to this spot, return to spawn, then follow the link's hash back.
  await page.keyboard.press('KeyM');
  await page.locator('#shareBtn').click();
  const spot = new URL(page.url()).hash;
  if (!/^#at=-?[\d.]+,-?[\d.]+,\d+$/.test(spot)) problems.push(`Copy link to this spot wrote "${spot}"`);
  await page.keyboard.press('Escape');
  await page.locator('#view').focus();
  await page.keyboard.press('KeyR');
  if (!(await titled(page, spawn))) problems.push('R did not return to spawn');
  await page.evaluate(() => (location.hash = ''));
  await page.evaluate((h) => (location.hash = h), spot);
  if (!(await titled(page, arrived))) problems.push(`The spot link ${spot} did not lead back to ${arrived}`);
  await page.locator('#view').focus();
  await page.keyboard.press('KeyR');
  if (!(await titled(page, spawn))) problems.push('R did not return to spawn');
  return `walked ${spawn} → ${arrived} (photo, spot link) → back`;
}

// Full desktop check: every stop by map, three lighting modes, reset, Hall of Fame.
async function fullRoute(page, problems) {
  const names = await stopNames(page);
  if (!names.length) {
    problems.push('The map lists no stops');
    return '';
  }
  if ((await title(page)) !== names[0]) problems.push(`Spawn shows "${await title(page)}", expected "${names[0]}"`);
  await walkForward(page, problems);
  let visited = 0;
  for (let i = 0; i < names.length; i++) {
    if (await visit(page, problems, i, () => clickNow(page, '#mapBtn'))) visited++;
  }
  // Find a stop: filter the list by typing, then Enter travels to the first match.
  // Search the middle stop by name (accents folded) so the result differs from where we stand.
  const wanted = names[names.length >> 1],
    query = wanted
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  await clickNow(page, '#mapBtn');
  await page.locator('#stopSearch').fill(query);
  const listed = await page.$$eval('#destinations button', (b) =>
    b.filter((x) => !x.hidden).map((x) => x.lastChild.firstChild.textContent.trim()),
  );
  if (listed[0] !== wanted || listed.length >= names.length)
    problems.push(`Searching "${query}" listed ${listed.join(', ')}`);
  await page.locator('#stopSearch').press('Enter');
  if (!(await closed(page)) || !(await titled(page, wanted)))
    problems.push(`Enter in the stop search did not travel to ${wanted}`);
  await takePhoto(page, problems);
  // Guide me there on foot: a stop becomes a waypoint with a distance instead of a jump.
  const goal = names[0];
  await clickNow(page, '#mapBtn');
  await quiet(page);
  await page.locator('#guideMe').check();
  await clickNow(page, page.locator('#destinations button').first());
  if (!(await closed(page))) problems.push('Choosing a guided stop did not close the map');
  if (!(await until(page, (g) => new RegExp('^' + g + ' · [\\d.]+ k?m$').test(document.getElementById('street').textContent), goal)))
    problems.push(`Guiding to ${goal} shows "${await page.textContent('#street')}"`);
  if ((await title(page)) === goal) problems.push('Guide mode jumped to the stop instead of guiding');
  await clickNow(page, '#mapBtn');
  await quiet(page);
  await page.locator('#guideMe').uncheck();
  // Every stop has now been visited: the list ticks them all, the next-stop
  // button says so, and Help counts them.
  const ticked = await page.locator('#destinations button.visited').count();
  if (ticked !== names.length) problems.push(`The map ticks ${ticked} of ${names.length} visited stops`);
  await clickNow(page, '#nextStopBtn');
  if (!(await until(page, () => /visited every stop/.test(document.getElementById('hint').textContent))))
    problems.push(`The next-stop button says "${await page.textContent('#hint')}" after every stop`);
  await clickNow(page, '#closeBtn');
  await clickNow(page, '#helpBtn');
  const counted = `${names.length} of ${names.length}`;
  if (!(await page.textContent('#walked')).includes(counted)) problems.push(`Help shows "${await page.textContent('#walked')}"`);
  // The optional frame time readout reports drawn frames while the light changes.
  await quiet(page);
  await page.locator('#showStats').check();
  await clickNow(page, '#closeBtn');
  for (const mode of ['Golden hour', 'Night', 'Daylight']) {
    if (!(await switchLight(page, () => clickNow(page, '#lightBtn'), mode)))
      problems.push(`The light button did not switch to ${mode}`);
  }
  if (!(await until(page, () => /ms a frame|^Still/.test(document.getElementById('stats').textContent))))
    problems.push(`The frame time readout shows "${await page.textContent('#stats')}"`);
  await clickNow(page, '#helpBtn');
  await quiet(page);
  await page.locator('#showStats').uncheck();
  await clickNow(page, '#closeBtn');
  if (!(await page.locator('#stats').isHidden())) problems.push('Unticking "Show frame time" left the readout visible');
  await page.locator('#view').focus();
  await page.keyboard.press('KeyR');
  if (!(await titled(page, names[0]))) problems.push('R did not return to spawn');
  const facingGate = await view(page);
  await clickNow(page, '#helpBtn');
  if (!(await shown(page, 'help'))) problems.push('The help button did not open help');
  await clickNow(page, '#creditsBtn');
  if (!(await closed(page))) problems.push('The Hall of Fame button did not close help');
  if (!(await until(page, (before) => document.getElementById('mini').toDataURL() !== before, facingGate)))
    problems.push('The Hall of Fame button did not turn the player toward the wall');
  if ((await title(page)) !== names[0]) problems.push('The Hall of Fame is not at spawn');
  await gamepadRoute(page, problems);
  return `visited ${visited}/${names.length} stops, searched, photo, guide, visited, cycled light, frame time, reset, Hall of Fame, gamepad`;
}

// Phone-sized touch pass: tap the minimap, travel to the second stop, move with
// the on-screen stick and cycle the light. The display's buttons are always on
// screen, so taps skip Playwright's wait for the button to hold still over two
// animation frames: a phone-sized software frame in CI can take a minute, and
// a tap timed out after 120 s on ac73a57.
//
// A tap sent while the game draws frame after frame reaches the page about 14
// frames later (11 for Playwright's touch events, 3 more for the click), so a
// tap right after walking, while the last walking and settling frames are
// still drawn, missed a 90 s wait on b512e8c in CI. Each tap first waits for
// the page's own animation frames to come back to back, which they do once
// the game has stopped drawing (the frame log is set up in check()).
async function quiet(page) {
  return page
    .waitForFunction(() => window.__smokeGaps.length >= 10 && window.__smokeGaps.slice(-10).every((g) => g < 100), null, {
      timeout: 240000,
      polling: 200,
    })
    .then(
      () => true,
      () => false,
    );
}
// A tap that times out names its button and the frame gaps it saw, so a CI
// log tells a slow frame from a lost tap ("locator.tap: Timeout 120000ms
// exceeded" alone on afc79ef).
async function tapNow(page, selector) {
  const settled = await quiet(page);
  try {
    return await page.locator(selector).tap({ force: true });
  } catch (e) {
    const gaps = await Promise.race([
      page.evaluate(() => window.__smokeGaps.map(Math.round).join(' ')),
      new Promise((resolve) => setTimeout(() => resolve('unreadable: the page is busy'), 30000)),
    ]).catch(() => 'unreadable');
    e.message =
      `Tapping ${selector}${settled ? '' : ' after frames never came back to back'}: ` +
      `${e.message.split('\n')[0]} (last frame gaps ${gaps} ms)\n${e.message}`;
    throw e;
  }
}
// Clicks wait the same way. Playwright's click first waits for the button to
// hold still over two animation frames, and while the game draws after a
// travel each frame can take tens of seconds in CI: a click in the desktop
// route timed out at 120 s on 3f2c43d.
async function clickNow(page, target) {
  await quiet(page);
  return (typeof target === 'string' ? page.locator(target) : target).click();
}
async function touchRoute(page, problems) {
  const names = await stopNames(page);
  const target = Math.min(1, names.length - 1);
  await visit(page, problems, target, () => tapNow(page, '#minimap'));
  const before = await view(page);
  const pad = await page.locator('#pad').boundingBox();
  if (!pad) problems.push('The touch stick is hidden');
  else {
    const x = pad.x + pad.width / 2,
      y = pad.y + pad.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await touch('touchStart', [{ x, y }]);
    await touch('touchMove', [{ x, y: y - 40 }]);
    const moved = await until(page, (b) => document.getElementById('mini').toDataURL() !== b, before);
    await touch('touchEnd', []);
    if (!moved) problems.push('The touch stick did not move the player');
  }
  if (!(await switchLight(page, () => tapNow(page, '#lightBtn'), 'Golden hour')))
    problems.push(
      `Tapping the light button did not change the light (hint "${await page.locator('#hint').textContent()}", ` +
        `last frame gaps ${await page.evaluate(() => window.__smokeGaps.map(Math.round).join(' '))} ms)`,
    );
  // A phone-sized photo is rendered and PNG-encoded at device scale 3, which
  // takes minutes in CI's software renderer.
  const [photo] = await Promise.all([
    page.waitForEvent('download', { timeout: 240000 }).catch(() => null),
    tapNow(page, '#photoBtn'),
  ]);
  if (!photo) problems.push('Tapping the camera button did not save a photo');
  return `touch: ${names[target]}, stick, light, photo`;
}

async function check(browser, file, route, context = {}) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, ...context });
  // A stand-in standard gamepad with every button up, pressed by padTap().
  await ctx.addInitScript(() => {
    const pad = { mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    window.__smokePad = pad;
    navigator.getGamepads = () => [pad];
    // The gaps between the page's last 30 animation frames, for quiet().
    window.__smokeGaps = [];
    let last = 0;
    const log = (t) => {
      if (last) window.__smokeGaps.push(t - last);
      if (window.__smokeGaps.length > 30) window.__smokeGaps.shift();
      last = t;
      requestAnimationFrame(log);
    };
    requestAnimationFrame(log);
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`Console: ${m.text()}`));
  await page.route('**/*', (r) => {
    const url = r.request().url();
    if (url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:')) return r.continue();
    problems.push(`Network request: ${url}`);
    return r.abort();
  });
  let summary = '';
  const started = Date.now();
  try {
    // CI runners render in software and can take minutes to decode a large ward.
    await page.goto(pathToFileURL(path.resolve(file)).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 240000 });
    summary = await route(page, problems);
  } catch (e) {
    // Name what the failed action waited for (Playwright's call log) and how
    // the page's frames were spaced: "locator.click: Timeout 120000ms
    // exceeded" alone on 3f2c43d did not say which of the route's clicks it was.
    const lines = e.message.split('\n'),
      waited = lines.find((l) => /waiting for /.test(l));
    const gaps = await Promise.race([
      page.evaluate(() => (window.__smokeGaps || []).map(Math.round).join(' ')),
      new Promise((resolve) => setTimeout(() => resolve('unreadable: the page is busy'), 30000)),
    ]).catch(() => 'unreadable');
    problems.push(
      `Route failed after ${((Date.now() - started) / 1000).toFixed(0)} s: ${lines[0]}` +
        `${waited ? ` (${waited.trim().replace(/^- /, '')})` : ''}; last frame gaps ${gaps} ms`,
    );
  }
  // Let late errors and requests surface before judging the run.
  await page.waitForTimeout(500);
  await ctx.close();
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (problems.length) console.error(`FAIL ${file} (${seconds}s)\n  ${problems.join('\n  ')}`);
  else console.log(`OK ${file} ${summary} (${seconds}s)`);
  return !problems.length;
}

// A temporary copy that throws, requests the network and renames a map stop
// after travel, so all three failure kinds must be reported.
function brokenCopy(file) {
  const html = fs.readFileSync(file, 'utf8');
  const sabotage = `<script>
setTimeout(() => { throw new Error('smoke self-test error'); }, 0);
fetch('https://example.invalid/smoke-self-test').catch(() => {});
new MutationObserver(() => {
  const h = document.querySelector('#location h1');
  if (h && h.textContent && h.textContent !== 'Broken stop') h.textContent = 'Broken stop';
}).observe(document.body, { subtree: true, childList: true, characterData: true });
</script></body>`;
  const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tokyo-smoke-')), 'broken.html');
  fs.writeFileSync(copy, html.replace(/<\/body>(?![\s\S]*<\/body>)/, sabotage));
  return copy;
}

(async () => {
  const args = process.argv.slice(2);
  const full = args.includes('--full'),
    selfTest = args.includes('--self-test');
  const files = args.filter((a) => !a.startsWith('--'));
  if (!files.length) throw new Error('Pass at least one built ward HTML file');
  // --enable-unsafe-swiftshader lets WebGL fall back to SwiftShader where
  // there is no GPU, as on CI. Leave out --use-angle=swiftshader: it moves
  // all of Chromium's own drawing onto SwiftShader as well, and a load of
  // Taitō then took 3.5 times as long (152 s instead of 45 s on one machine,
  // on every Chromium from 153 to 160). The other browser tests launch the same way.
  const browser = await chromium.launch({
    args: ['--enable-unsafe-swiftshader'],
  });
  let ok = true;
  for (const file of files) {
    if (selfTest) {
      const copy = brokenCopy(file);
      const passed = await check(browser, copy, shortRoute);
      fs.rmSync(path.dirname(copy), { recursive: true, force: true });
      if (passed) {
        console.error('Self-test FAILED: the broken copy was reported as OK');
        ok = false;
      } else console.log('Self-test OK: the broken copy failed as expected');
      continue;
    }
    if (!full) {
      ok = (await check(browser, file, shortRoute)) && ok;
      continue;
    }
    ok = (await check(browser, file, fullRoute, { viewport: { width: 1440, height: 900 } })) && ok;
    const { defaultBrowserType, ...phone } = devices['iPhone 13'];
    ok = (await check(browser, file, touchRoute, phone)) && ok;
  }
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
