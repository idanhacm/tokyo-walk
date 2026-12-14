// Deterministic capture of two remote walkers. From the repository root:
//   node tests/remote-walker/replay.cjs [output-folder]
// Serves the repository on 127.0.0.1 only, replays the recording at fixed
// times, saves JPEG frames outside the source tree and checks object counts.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const out = path.resolve(process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'remote-walker-')));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => !r.url().startsWith(base) && !r.url().startsWith('data:') && problems.push(`Request ${r.url()}`));
  await page.goto(`${base}/tests/remote-walker/index.html`);
  await page.waitForFunction(() => window.ready);
  fs.mkdirSync(out, { recursive: true });
  const shots = { walk: 2, stopped: 4.6, turning: 5.6, seam: 6.4, restart: 7.4, paused: 15, travel: 29.2 };
  for (let t = 0; t <= 30; t += 1 / 30) {
    await page.evaluate((now) => stepTo(now), t);
    for (const [name, at] of Object.entries(shots))
      if (Math.abs(t - at) < 1 / 60) await page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 80 });
  }
  await page.evaluate(() => stepTo(30));
  const before = await page.evaluate(() => objects());
  const other = await page.evaluate(() => poseOf(0));
  for (let i = 0; i < 10; i++) await page.evaluate(() => (recreate(), stepTo(30)));
  const after = await page.evaluate(() => objects());
  if (JSON.stringify(other) !== JSON.stringify(await page.evaluate(() => poseOf(0))))
    problems.push('Recreating walker 2 changed walker 1 ' + JSON.stringify(other) + JSON.stringify(await page.evaluate(() => poseOf(0))));
  if (before.objects !== after.objects || before.geometries !== after.geometries)
    problems.push(`Retained objects grew from ${JSON.stringify(before)} to ${JSON.stringify(after)}`);
  console.log(`Objects before ${JSON.stringify(before)}, after 10 recreations ${JSON.stringify(after)}`);
  console.log(`Frames saved in ${out}`);
  await browser.close();
  server.close();
  if (problems.length) {
    console.error('FAIL\n  ' + problems.join('\n  '));
    process.exit(1);
  }
  console.log('OK two walkers replayed deterministically');
})().catch((e) => {
  console.error(e);
  server.close();
  process.exit(1);
});
