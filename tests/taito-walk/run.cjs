// node tests/taito-walk/run.cjs index.html output [--profile] [--phone] [--metal] [--limit16]
const { chromium } = require('playwright');
const { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { points } = require('./route.cjs');
const { instrument } = require('./instrument.cjs');
const { installGroundProbe, checkGround } = require('../ground-samplers/probe.cjs');
const [file, output, ...args] = process.argv.slice(2);
const profile = args.includes('--profile'), phone = args.includes('--phone');
const viewport = phone ? { width: 390, height: 844 } : { width: 1920, height: 1080 };
const light = ['day', 'dusk', 'rain-night'];
async function run(browser, url, i) {
  const ctx = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: 1 });
  const problems = [];
  try {
    await ctx.addInitScript(installGroundProbe, args.includes('--limit16') ? 16 : null);
    await ctx.addInitScript(() => {
      localStorage.setItem('tokyo-walk:look', JSON.stringify({ speed: 1, life: false, clock: false, bob: false, rich: true }));
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(480000);
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    page.on('websocket', (w) => problems.push('Socket ' + w.url()));
    await page.route('**/*', (r) => {
      if (/^(file|data|blob):/.test(r.request().url())) return r.continue();
      problems.push('Unexpected network ' + r.request().url());
      return r.abort();
    });
    const start = Date.now();
    await page.goto(url + '?date=2026-12-21&weather=' + (i === 2 ? 'rain' : 'fair'), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#loading', { state: 'hidden' });
    const result = { browser: browser.version(), viewport, coldLoadMs: Date.now() - start, light: light[i] };
    result.gpu = await page.evaluate(() => {
      const gl = document.getElementById('view').getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    });
    async function settle(from) {
      await page.waitForFunction((n) => window.__walk.frames > n, from, { polling: 100 });
      // Require consecutive unchanged frame counters. A sleeping scene has
      // finished both reflection slots, exposure and streamed city work.
      for (let pass = 0; pass < 120; pass++) {
        const state = await page.evaluate(() => window.__walk.state);
        await page.waitForTimeout(250);
        if (await page.evaluate((f) => f === window.__walk.frames, state.frames)) return state;
      }
      throw Error('Camera did not settle');
    }
    const snapshot = async (p) => settle(await page.evaluate(([v, l]) => window.__walk.snapshot(v, l), [p, i]));
    if (profile) {
      await snapshot(points[0]);
      result.effects = [];
      for (let cycle = 0; cycle < 10; cycle++) {
        for (const on of [false, true]) {
          const state = await settle(await page.evaluate((value) => window.__walk.toggle(value), on));
          if (!on && (state.post || state.glass)) throw Error('Effects retained a target after release');
          result.effects.push(state);
        }
      }
      const off = result.effects.filter((_, j) => j % 2 === 0);
      if (off.at(-1).textures > off[1].textures) throw Error('Live textures increased after warm-up');
      await page.evaluate(() => window.__walk.begin());
      await page.waitForFunction(() => !!(window.__walk.done || window.__walk.failure), null, { timeout: 3600000, polling: 1000 });
      const failure = await page.evaluate(() => window.__walk.failure);
      if (failure) throw Error(failure);
      const { gaps, ...rest } = await page.evaluate(() => window.__walk.done);
      gaps.sort((a, b) => a - b);
      if (gaps.length < 2) throw Error('No rendered motion intervals');
      result.profile = { ...rest, samples: gaps.length,
        medianMs: gaps[Math.floor(gaps.length / 2)], p95Ms: gaps[Math.ceil(gaps.length * .95) - 1], worstMs: gaps.at(-1) };
    } else {
      result.reference = {};
      for (const p of points.filter((p) => p.name)) {
        result.reference[p.name] = await snapshot(p);
        await page.locator('#view').screenshot({ path: join(output, light[i] + '-' + p.name + '.png') });
      }
    }
    result.materials = checkGround(await page.evaluate(() => window.__streetGL), ['paving', 'asphalt']);
    if (problems.length) throw Error(problems.join('\n'));
    const name = (profile ? 'profile-' : 'reference-') + light[i] + '.json';
    writeFileSync(join(output, name), JSON.stringify(result, null, 2) + '\n');
    console.log(name, result.gpu, result.materials);
  } finally {
    await ctx.close();
  }
}
async function main() {
  if (!file || !output) throw Error('Pass a ward HTML file and an output folder');
  mkdirSync(output, { recursive: true });
  const dir = mkdtempSync(join(tmpdir(), 'taito-route-'));
  let browser;
  try {
    const copy = join(dir, 'walk.html');
    writeFileSync(copy, instrument(readFileSync(resolve(file), 'utf8')));
    browser = await chromium.launch({ args: args.includes('--metal') ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader'] });
    for (const mode of profile ? [2] : [0, 1, 2]) await run(browser, pathToFileURL(copy).href, mode);
  } finally {
    await browser?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
