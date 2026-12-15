// Replay the same eye-level path in a disposable copy of an offline Taitō build.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const [file, ...args] = process.argv.slice(2);
const local = args.includes('--local'), metal = args.includes('--metal');
const capture = args.includes('--capture') && args[args.indexOf('--capture') + 1];
assert(file && (!args.includes('--capture') || capture), 'Expected build.html [--local] [--metal] [--capture dir]');
const steps = metal ? 40 : 6;
const viewport = { width: 960, height: 540 };

// In the gate frame, approach west bay 11 from stop 2, face its shelves,
// enter, look left, back out and turn south. Angles are in radians.
function pose(x, d, turn, pitch) {
  const c = Math.cos(0.076), s = Math.sin(0.076);
  return [-24.3 + c * x + s * d, -52 + s * x - c * d, 0.076 + turn, pitch];
}
const west = -Math.PI / 2;
const keys = [
  pose(0, 60.17, 0, 0.05), pose(0, 71, 0, 0), pose(0, 71, west, -0.1),
  pose(-5.2, 71, west, -0.18), pose(-5.2, 71, -2.5, -0.23), pose(-5.2, 71, west, -0.12),
  pose(0, 71, west, -0.08), pose(0, 71, -Math.PI, 0), pose(0, 60.17, -Math.PI, 0),
];
const route = keys.slice(1).flatMap((b, i) =>
  Array.from({ length: steps }, (_, j) => b.map((x, k) => keys[i][k] + (x - keys[i][k]) * (j + 1) / steps)),
);
const views = [...keys, pose(4.9, 66, -west, -0.12), pose(5.45, 86, 0.58, -0.21)];

function instrument(html) {
  if (local) {
    for (const name of ['bowl', 'senbei', 'textile']) {
      const signature = 'function ' + name + 'Display(k) {';
      assert.equal(html.split(signature).length, 2, 'Check the ' + name + ' display before testing local batches');
      html = html.replace(signature, signature + '\n  combine(() => ' + name + 'Stock(k));\n}\n\nfunction ' + name + 'Stock(k) {');
    }
  }
  console.log(local ? 'Per shop' : 'As built', Buffer.byteLength(html), 'bytes before instrumentation');
  const end = '</script></body></html>';
  assert(html.endsWith(end), 'Expected a tools/build.py snapshot');
  return html.slice(0, -end.length) + `
    window.market = {
      visit(i) {
        const stop = stops[i];
        travel(stop);
        if (Math.hypot(player.x - stop[2], player.z - stop[3]) > 1) throw Error('Missed stop ' + (i + 1));
      },
      get yaw() { return player.yaw; },
      light: setLight,
      place([x, z, yaw, pitch]) {
        if (!clear(x, z)) throw Error('Market path obstructed');
        Object.assign(player, { x, z, yaw, pitch });
        dirty = true;
      },
      get info() { return renderer.info; },
      next() { return new Promise(resolve => requestAnimationFrame(() => resolve(performance.now()))); }
    };
  ` + end;
}

async function test(browser, url) {
  const page = await browser.newPage({ viewport, offline: true, reducedMotion: 'reduce', hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push('HTTP attempt'); });
  page.on('websocket', () => errors.push('WebSocket attempt'));
  await page.goto(url, { timeout: 180000 });
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 240000 });
  console.log(await page.evaluate(() => {
    const gl = document.querySelector('#view').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  }));
  await page.keyboard.press('KeyH');
  if (capture) fs.mkdirSync(capture, { recursive: true });
  for (const mode of capture ? [0, 2, 1] : [0, 2]) {
    await page.evaluate(n => { market.visit(1); market.light(n); }, mode);
    if (capture) {
      for (const [i, view] of views.entries()) {
        await page.evaluate(async v => { market.place(v); await market.next(); }, view);
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(capture, mode + '-' + i + '.png') });
      }
      if (mode === 1) break;
      await page.evaluate(n => { market.visit(1); market.light(n); }, mode);
    }
    const report = await page.evaluate(async ({ start, route, steps }) => {
      const { info, next, place } = market;
      // Warm the shaders, then time without screenshots or Playwright round trips.
      for (let i = 0; i < route.length; i += steps) { place(route[i]); await next(); }
      place(start);
      for (let i = 0; i < 8; i++) await next();
      // Account for every pass, including shadow and reflection draws.
      info.autoReset = false;
      const gaps = [], segments = [];
      let previous = await next();
      for (const [i, point] of route.entries()) {
        if (!(i % steps)) info.reset();
        place(point);
        const now = await next();
        gaps.push(now - previous);
        previous = now;
        if ((i + 1) % steps === 0) {
          const { calls, triangles } = info.render;
          segments.push([Math.round(calls / steps), Math.round(triangles / steps)]);
        }
      }
      info.autoReset = true;
      gaps.sort((a, b) => a - b);
      const ms = p => gaps[Math.ceil(gaps.length * p) - 1].toFixed(1);
      return { frames: gaps.length, median: ms(0.5), p95: ms(0.95), segments };
    }, { start: keys[0], route, steps });
    console.log(mode ? 'Night' : 'Day', JSON.stringify(report));
    assert(report.segments.every(([calls, tris]) => calls > 0 && tris > 0));
  }

  await page.evaluate(() => market.light(0));
  const retained = [];
  const session = await page.context().newCDPSession(page);
  const touch = (type, x) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: x ? [{ x, y: 300 }] : [],
  });
  for (let pass = 0; pass < 3; pass++) {
    for (const stop of [1, 8, 1]) {
      await page.evaluate(i => market.visit(i), stop);
      if (stop === 8) {
        await page.setViewportSize({ width: 540, height: 960 });
        await page.evaluate(() => market.next());
        await page.setViewportSize(viewport);
      }
      await page.evaluate(() => market.next());
    }
    const heading = await page.evaluate(() => market.yaw);
    await touch('touchStart', 710);
    await touch('touchMove', 510);
    await touch('touchEnd');
    await page.evaluate(() => market.next());
    assert(Math.abs(await page.evaluate(() => market.yaw) - heading) > 0.5, 'Touch turn failed');
    retained.push(await page.evaluate(() => ({ ...market.info.memory })));
  }
  console.log('Retained after each return', retained);
  assert.deepEqual(retained[2], retained[1], 'Renderer resources did not settle');
  assert.deepEqual(errors, []);
}

(async () => {
  const html = instrument(fs.readFileSync(file, 'utf8'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'market-'));
  let browser;
  try {
    const tmp = path.join(dir, 'index.html');
    fs.writeFileSync(tmp, html);
    browser = await chromium.launch(metal ? { channel: 'chromium', args: ['--use-angle=metal'] }
      : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    console.log('Chromium', browser.version(), viewport, metal ? 'Metal requested' : 'SwiftShader requested');
    await test(browser, pathToFileURL(tmp).href);
  } finally {
    await browser?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
