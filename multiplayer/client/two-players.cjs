// End-to-end shared walk: a local relay and two independent browser contexts.
//   node multiplayer/client/two-players.cjs preview.html [frames-folder]
// Checks solo mode makes no connection, both players see exactly one other
// walker, a stationary viewer sees the other move, and leaving, reconnecting
// and map travel leave no stale figures. Needs Playwright.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const file = path.resolve(process.argv[2] || 'preview.html');
const out = path.resolve(process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'two-players-')));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const { startRelay } = await import(pathToFileURL(path.resolve(__dirname, '../relay/server.mjs')).href);
  let relay = startRelay({ port: 0 });
  const port = await relay.ready;
  const url = `ws://127.0.0.1:${port}`;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const problems = [];
  fs.mkdirSync(out, { recursive: true });

  async function open(name) {
    const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(180000);
    const requests = [];
    page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
    page.on('request', (r) => !/^(file|data|blob):/.test(r.url()) && requests.push(r.url()));
    page.on('websocket', (ws) => requests.push(ws.url()));
    // CI renders in software, so a three-context run loads slowly.
    await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 240000 });
    return { name, ctx, page, requests };
  }
  const status = (p) => p.page.locator('#togetherStatus').textContent();
  const until = (p, text, ms = 60000) =>
    p.page
      .waitForFunction((t) => document.getElementById('togetherStatus').textContent.includes(t), text, { timeout: ms })
      .then(() => true, () => false);
  async function join(p, room = 'kaminarimon') {
    await p.page.keyboard.press('KeyJ');
    await p.page.fill('#relayUrl', url);
    await p.page.fill('#roomName', room);
    const started = Date.now();
    await p.page.click('#joinBtn');
    await until(p, `In room ${room}`);
    const ms = Date.now() - started;
    await p.page.click('#closeBtn');
    return ms;
  }
  const view = (p) => p.page.locator('#view').screenshot({ type: 'jpeg', quality: 70 });

  const a = await open('A');
  const b = await open('B');
  await sleep(1500);
  if (a.requests.length || b.requests.length) problems.push(`Solo mode connected: ${[...a.requests, ...b.requests]}`);

  const joinA = await join(a);
  const joinB = await join(b);
  const c = await open('C');
  await join(c, 'elsewhere');
  await a.page.keyboard.press('KeyJ');
  if (!(await until(a, 'with 1 other walker'))) problems.push(`A sees: ${await status(a)}`);
  await a.page.click('#closeBtn');
  await b.page.keyboard.press('KeyJ');
  if (!(await until(b, 'with 1 other walker'))) problems.push(`B sees: ${await status(b)}`);
  await b.page.click('#closeBtn');
  await c.page.keyboard.press('KeyJ');
  if (!(await until(c, 'with 0 other walkers'))) problems.push(`C in another room sees: ${await status(c)}`);
  await c.ctx.close();

  // B turns to face A's spawn view: both start at the same spot, so B steps
  // back to watch A walk north toward Nakamise while B stays still.
  await b.page.locator('#view').focus();
  await b.page.keyboard.down('KeyS');
  await sleep(2500);
  await b.page.keyboard.up('KeyS');
  await sleep(800);
  fs.writeFileSync(path.join(out, 'b-before.jpg'), await view(b));
  const before = await view(b);
  await a.page.locator('#view').focus();
  const sent = Date.now();
  await a.page.keyboard.down('KeyW');
  await sleep(2500);
  await a.page.keyboard.up('KeyW');
  await sleep(800);
  const after = await view(b);
  fs.writeFileSync(path.join(out, 'b-after.jpg'), after);
  fs.writeFileSync(path.join(out, 'a-after.jpg'), await view(a));
  if (Buffer.compare(before, after) === 0) problems.push('The idle viewer B did not see A move');

  // Map travel and reset on A; B keeps exactly one walker.
  await a.page.keyboard.press('KeyM');
  await a.page.locator('#destinations button').nth(1).click();
  await a.page.keyboard.press('KeyR');
  await sleep(1000);
  await b.page.keyboard.press('KeyJ');
  if (!(await until(b, 'with 1 other walker'))) problems.push(`After travel B sees: ${await status(b)}`);
  await b.page.click('#closeBtn');

  // A leaves: B sees nobody; A keeps its view and controls.
  await a.page.keyboard.press('KeyJ');
  await a.page.click('#leaveBtn');
  if (!(await until(a, 'Walking solo'))) problems.push('A did not return to solo');
  await a.page.click('#closeBtn');
  await b.page.keyboard.press('KeyJ');
  if (!(await until(b, 'with 0 other walkers'))) problems.push(`After A left B sees: ${await status(b)}`);
  await b.page.click('#closeBtn');

  // The relay restarts on the same port: B reconnects with a fresh identity.
  await relay.close();
  await b.page.keyboard.press('KeyJ');
  if (!(await until(b, 'Reconnecting'))) problems.push(`Relay loss shows: ${await status(b)}`);
  relay = startRelay({ port });
  await relay.ready;
  if (!(await until(b, 'In room kaminarimon', 60000))) problems.push(`B did not reconnect: ${await status(b)}`);
  await b.page.click('#closeBtn');
  await join(a);
  await b.page.keyboard.press('KeyJ');
  if (!(await until(b, 'with 1 other walker'))) problems.push(`After rejoin B sees: ${await status(b)}`);

  const frame = await b.page.evaluate(
    () =>
      new Promise((resolve) => {
        const t = [];
        const step = (now) => (t.push(now), t.length < 30 ? requestAnimationFrame(step) : resolve(t));
        requestAnimationFrame(step);
      }),
  );
  const frameMs = (frame[frame.length - 1] - frame[0]) / (frame.length - 1);
  console.log(`Join ${joinA} ms and ${joinB} ms, walk check ${Date.now() - sent} ms, frame ${frameMs.toFixed(1)} ms in software rendering`);
  console.log(`Frames in ${out}`);
  await browser.close();
  await relay.close();
  if (problems.length) {
    console.error('FAIL\n  ' + problems.join('\n  '));
    process.exit(1);
  }
  console.log('OK two players met, walked, travelled, left and reconnected');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
