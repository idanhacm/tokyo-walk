// A street pin on the walking guide survives a reload, offline.
//   node tests/pin-resume/pin.cjs preview.html
// Drops a pin from Nakamise about 55% across and 46% down the map, then
// checks both the periodic save and the page-hide save, the restored distance
// and position, bad saved pins, blocked storage, the ways a pin is cleared, a
// spot link taking precedence and a touch pass.
const { chromium, devices } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const path = require('path');

const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
const url = file && pathToFileURL(path.resolve(file)).href;
const KEY = 'tokyo-walk:13106';
const map = JSON.parse(fs.readFileSync(path.join(__dirname, '../../wards/taito/map.json'), 'utf8'));

// A point inside a building footprint near Nakamise, for an obstructed pin.
function insideBuilding() {
  const inside = (x, z, p) => {
    let hit = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
      if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) hit = !hit;
    return hit;
  };
  for (const [, ...p] of map.buildings) {
    let x = 0,
      z = 0;
    for (let i = 0; i < p.length; i += 2) (x += p[i]), (z += p[i + 1]);
    (x /= p.length / 2), (z /= p.length / 2);
    if (Math.hypot(x + 300, z + 300) < 200 && inside(x, z, p)) return [x, z];
  }
  throw new Error('No building found for the obstructed pin');
}

// Write a save, then stop this page from saving over it as it unloads.
const plant = (page, raw) =>
  page.evaluate(
    ([k, v]) => {
      localStorage.setItem(k, v);
      Storage.prototype.setItem = () => {};
    },
    [KEY, raw],
  );
const street = (page) => page.evaluate(() => document.getElementById('street').textContent);
const saved = (page) => page.evaluate((k) => localStorage.getItem(k), KEY);
const hide = (page) => page.evaluate(() => dispatchEvent(new Event('pagehide')));
const pos = async (page) => (await hide(page), JSON.parse(await saved(page)));
const until = (page, fn, arg, timeout = 60000) =>
  page.waitForFunction(fn, arg, { timeout, polling: 100 }).then(() => true, () => false);
const pinned = (page) => until(page, () => /^Map pin · /.test(document.getElementById('street').textContent));

async function ready(page) {
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
}
// A fresh document each time: going from a spot link to the plain URL, or
// back, must not count as a same-document hash change.
async function load(page, hash = '') {
  await page.goto('about:blank');
  await page.goto(url + hash, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await ready(page);
}
async function reload(page) {
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 240000 });
  await ready(page);
}
async function nextFrame(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
// Open the map, tick "Guide me there on foot" and tap the street.
async function dropPin(page, tap = false) {
  const act = (l) => (tap ? l.tap() : l.click());
  await act(page.locator('#minimap'));
  await page.locator('#guideMe').waitFor({ state: 'visible' });
  if (!(await page.locator('#guideMe').isChecked())) await act(page.locator('#guideMe'));
  const big = await page.locator('#big').boundingBox();
  const x = big.x + big.width * 0.55,
    y = big.y + big.height * 0.46;
  if (tap) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  return pinned(page);
}

async function context(browser, problems, options = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, ...options });
  if (init) await ctx.addInitScript(init);
  ctx.on('page', (page) => {
    page.setDefaultTimeout(240000);
    page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
    page.on('websocket', (w) => problems.push(`WebSocket: ${w.url()}`));
  });
  await ctx.route('**/*', (r) =>
    /^(file|data|blob):/.test(r.request().url()) ? r.continue() : (problems.push(`Network: ${r.request().url()}`), r.abort()),
  );
  return ctx;
}

async function desktop(browser, problems, log) {
  const ctx = await context(browser, problems);
  const page = await ctx.newPage();
  await load(page);
  await page.keyboard.press('KeyM');
  await page.locator('#destinations button', { hasText: 'Nakamise' }).first().click();
  const before0 = await saved(page);
  if (!(await dropPin(page))) return problems.push('Tapping a street with guidance on did not set a map pin');
  const shown = await street(page);
  // Periodic save, without page hide.
  if (!(await until(page, (k) => /"pin":/.test(localStorage.getItem(k) || ''), KEY, 15000)))
    problems.push('The periodic save did not record the pin');
  const save = JSON.parse(await saved(page));
  log.push(`pin set: "${shown}", saved pin ${JSON.stringify(save.pin)}, guide ${save.guide}`);
  log.push(`save size ${(before0 || '').length} → ${(await saved(page)).length} bytes`);
  const here = await pos(page);
  await reload(page);
  if (!(await pinned(page))) problems.push(`After reload the street shows "${await street(page)}"`);
  const restored = await street(page);
  if (restored !== shown) problems.push(`Distance changed across reload: "${shown}" → "${restored}"`);
  const hint = await page.evaluate(() => document.getElementById('hint').textContent);
  if (hint !== 'Welcome back. Still walking to the map pin') problems.push(`Reload hint "${hint}"`);
  const after = await pos(page);
  const moved = Math.hypot(after.x - here.x, after.z - here.z);
  if (moved > 0.01) problems.push(`The player moved ${moved.toFixed(3)} m on reload`);
  const err = Math.hypot(after.pin[0] - save.pin[0], after.pin[1] - save.pin[1]);
  log.push(`reload: "${restored}", player moved ${moved.toFixed(3)} m, pin error ${err.toFixed(3)} m`);
  // The map rings the pin and keeps guidance ticked.
  await page.keyboard.press('KeyM');
  if (!(await page.locator('#guideMe').isChecked())) problems.push('Guidance is not ticked after reload');
  await page.keyboard.press('Escape');
  // Copied links never carry the pin.
  await page.keyboard.press('KeyM');
  await page.locator('#shareBtn').click();
  const hash = await page.evaluate(() => location.hash);
  if (!/^#at=-?[\d.]+,-?[\d.]+,\d+$/.test(hash)) problems.push(`The spot link carries more than a spot: ${hash}`);
  await page.keyboard.press('Escape');

  // A spot link wins over a saved pin.
  await hide(page);
  await load(page, `#at=${here.x.toFixed(1)},${(here.z + 3).toFixed(1)},90`);
  if (/^Map pin/.test(await street(page))) problems.push('A spot link start kept the saved pin');
  log.push('spot link start: no pin');

  // Clearing: R, unticking guidance and arriving each leave no pin after reload.
  const withPin = (pin, extra = {}) => JSON.stringify({ ...here, guide: -1, pin, ...extra });
  const clearing = [
    ['R', async () => page.keyboard.press('KeyR')],
    [
      'unticking guidance',
      async () => {
        await page.keyboard.press('KeyM');
        await page.locator('#guideMe').uncheck();
        await page.keyboard.press('Escape');
      },
    ],
    ['arrival', null],
  ];
  for (const [label, act] of clearing) {
    const pin = act ? save.pin : [here.x, here.z];
    await plant(page, withPin(pin));
    await load(page);
    await page.locator('#view').focus();
    if (act) {
      if (!(await pinned(page))) problems.push(`${label}: the pin did not come back first`);
      await act();
    }
    await nextFrame(page);
    await hide(page);
    // A save without the pin cannot bring it back, so no reload is needed.
    const s = JSON.parse(await saved(page));
    if ('pin' in s || s.guide !== -1) problems.push(`${label}: the pin is still saved`);
    log.push(`${label}: pin cleared from the save`);
  }

  await ctx.close();
}

// Bad saved pins and older saves, each a full ward load, so this pass runs
// beside the desktop one on CI. It plants saves at the spot where a fresh
// visit starts.
async function saves(browser, problems, log) {
  const ctx = await context(browser, problems);
  const page = await ctx.newPage();
  await load(page);
  const here = await pos(page);
  const withPin = (pin, extra = {}) => JSON.stringify({ ...here, guide: -1, pin, ...extra });
  // Bad pins are ignored and the saved viewpoint still loads.
  // One case per rule in savedPin(): shape, finiteness, ward border, standable.
  // Each costs a full ward load, which is slow on CI runners.
  const bad = {
    text: ['1', 2],
    infinite: [1e400, 0],
    outside: [-5000, 5000],
    building: insideBuilding(),
  };
  for (const [label, pin] of Object.entries(bad)) {
    await plant(page, withPin(pin));
    await load(page);
    const at = await pos(page);
    const off = Math.hypot(at.x - here.x, at.z - here.z);
    if (off > 0.5) problems.push(`Bad pin (${label}) moved the saved viewpoint by ${off.toFixed(1)} m`);
    if (/^Map pin/.test(await street(page))) problems.push(`Bad pin (${label}) was restored`);
  }
  log.push(`rejected bad pins: ${Object.keys(bad).join(', ')}`);
  // Older saves: a numeric stop guide and no guide at all.
  await plant(page, JSON.stringify({ ...here, guide: 2 }));
  await load(page);
  if (!/^Hōzōmon · /.test(await street(page))) problems.push(`A saved stop guide shows "${await street(page)}"`);
  await plant(page, JSON.stringify({ x: here.x, z: here.z, yaw: 0, pitch: 0 }));
  await load(page);
  if (/·/.test(await street(page))) problems.push(`A save with no guide shows "${await street(page)}"`);
  log.push('older saves: stop guide and no guide still load');
  await ctx.close();
}

// Walking is judged by the frames the game draws, not by a fixed time: one
// software-drawn frame of this view takes about 8 s on stock Chromium 153 on
// a 4-core machine and longer on a slow GitHub runner, where two of them
// outlasted a fixed 30 s. Each tick moves the walker by the time since the
// last one (at most a quarter second), so the first frame after the key goes
// down can move it too little to show. hud() redraws the minimap in every
// drawn frame, so the minimap is read only after a new draw. Walking fails
// after WALK_FRAMES drawn frames with no change, or after STALL_MS with no
// frame drawn at all (a view at rest draws nothing, so a walker that does not
// move ends there too, as does a frame loop stopped by an error).
const WALK_FRAMES = 6,
  STALL_MS = 120000;
function countMinimapDraws() {
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  window.__minimapDraws = 0;
  CanvasRenderingContext2D.prototype.drawImage = function (...a) {
    if (this.canvas.id === 'mini') window.__minimapDraws++;
    return draw.apply(this, a);
  };
}
const minimap = (page) => page.evaluate(() => document.getElementById('mini').toDataURL());
const walked = (page, before) =>
  page.evaluate(
    ([b, most, stallMs]) =>
      new Promise((resolve) => {
        const first = window.__minimapDraws;
        let seen = first,
          at = performance.now();
        const poll = () => {
          const frames = window.__minimapDraws - first;
          if (window.__minimapDraws !== seen) {
            (seen = window.__minimapDraws), (at = performance.now());
            if (document.getElementById('mini').toDataURL() !== b) return resolve({ moved: true, frames });
            if (frames >= most) return resolve({ moved: false, frames, why: `in ${frames} drawn frames` });
          } else if (performance.now() - at > stallMs)
            return resolve({ moved: false, frames, why: `and no frame was drawn for ${stallMs / 1000} s` });
          setTimeout(poll, 100);
        };
        poll();
      }),
    [before, WALK_FRAMES, STALL_MS],
  );

async function blocked(browser, problems, log) {
  const ctx = await context(browser, problems, {}, () => {
    for (const name of ['getItem', 'setItem', 'removeItem'])
      Storage.prototype[name] = () => {
        throw new DOMException('blocked', 'SecurityError');
      };
  });
  await ctx.addInitScript(countMinimapDraws);
  const page = await ctx.newPage();
  await load(page);
  if (!(await dropPin(page))) problems.push('Blocked storage: no map pin');
  // hud() writes "Map pin · …" in the same call that marks the pin on the
  // minimap, so this picture already holds the mark and only walking can
  // change it.
  const before = await minimap(page);
  await page.locator('#view').focus();
  await page.keyboard.down('KeyW');
  const walk = await walked(page, before);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => dispatchEvent(new Event('pagehide')));
  if (!walk.moved) problems.push(`Blocked storage: walking did not move the player ${walk.why}`);
  log.push(
    walk.moved
      ? `blocked storage: pin, walk (the minimap moved in drawn frame ${walk.frames}) and save without errors`
      : 'blocked storage: pin and save without errors',
  );
  await ctx.close();
}

async function touch(browser, problems, log) {
  const { defaultBrowserType, ...phone } = devices['iPhone 13'];
  const ctx = await context(browser, problems, phone);
  const page = await ctx.newPage();
  await load(page);
  if (!(await dropPin(page, true))) return problems.push('Touch: tapping a street did not set a pin');
  const shown = await street(page);
  await reload(page);
  if (!(await pinned(page)) || (await street(page)) !== shown) problems.push(`Touch: after reload "${await street(page)}"`);
  log.push(`touch: "${shown}" restored`);
  await ctx.close();
}

(async () => {
  if (!file) {
    console.error('Usage: node tests/pin-resume/pin.cjs preview.html');
    process.exit(2);
  }
  // --only=desktop,touch or --only=saves,blocked runs some of the passes, so
  // CI can spread them over two jobs.
  const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
  const runs = [desktop, saves, blocked, touch].filter((run) => !only.length || only.includes(run.name));
  if (!runs.length) {
    console.error('--only takes desktop, saves, blocked and touch');
    process.exit(2);
  }
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const problems = [],
    log = [];
  const started = Date.now();
  for (const run of runs) {
    try {
      await run(browser, problems, log);
    } catch (e) {
      problems.push(`${run.name} failed: ${e.message.split('\n')[0]}`);
    }
  }
  await browser.close();
  console.log(log.join('\n'));
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  if (problems.length) {
    console.error(`FAIL (${seconds}s)\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`OK a map pin survives reload and clears cleanly, offline (${seconds}s)`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
