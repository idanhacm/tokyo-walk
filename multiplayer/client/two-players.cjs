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
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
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
    // CI renders in software and the three pages load at once, sharing the
    // runner's cores, so one load can take several minutes.
    await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded', timeout: 480000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
    return { name, ctx, page, requests };
  }
  const status = (p) => p.page.locator('#togetherStatus').textContent();
  // Relay status changes from socket events. Poll it independently of
  // animation frames, which stall when three software views redraw at once.
  const until = (p, text, ms = 60000) =>
    p.page
      .waitForFunction((t) => document.getElementById('togetherStatus').textContent.includes(t), text, { timeout: ms, polling: 250 })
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

  // Load the three pages side by side: each load is minutes of software
  // rendering on CI, and the pages do not depend on each other until they join.
  const t0 = Date.now(),
    phase = (what) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s  ${what}`);
  const [a, b, c] = await Promise.all([open('A'), open('B'), open('C')]);
  phase('three pages loaded');
  await sleep(1500);
  const solo = [...a.requests, ...b.requests, ...c.requests];
  if (solo.length) problems.push(`Solo mode connected: ${solo}`);

  const joinA = await join(a);
  const joinB = await join(b);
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
  phase('joined rooms');

  // B turns to face A's spawn view: both start at the same spot, so B steps
  // back to watch A walk north toward Nakamise while B stays still.
  await b.page.locator('#view').focus();
  await b.page.keyboard.down('KeyS');
  await sleep(2500);
  await b.page.keyboard.up('KeyS');
  await sleep(800);
  // In CI's software renderer each page takes seconds to draw a frame: A sends
  // its new pose a frame after it moves, and B draws it a frame or two after it
  // arrives. So B's view is taken once it has come to rest (two views alike),
  // and again until it changes, rather than after fixed sleeps. A's own view is
  // taken only when a frames folder is given.
  let before = await view(b);
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    const again = await view(b);
    if (Buffer.compare(before, again) === 0) break;
    before = again;
  }
  fs.writeFileSync(path.join(out, 'b-before.jpg'), before);
  await a.page.locator('#view').focus();
  const sent = Date.now();
  await a.page.keyboard.down('KeyW');
  await sleep(2500);
  await a.page.keyboard.up('KeyW');
  let after = before;
  for (let i = 0; i < 20 && Buffer.compare(before, after) === 0; i++) {
    await sleep(1000);
    after = await view(b);
  }
  fs.writeFileSync(path.join(out, 'b-after.jpg'), after);
  if (process.argv[3]) fs.writeFileSync(path.join(out, 'a-after.jpg'), await view(a));
  if (Buffer.compare(before, after) === 0) problems.push('The idle viewer B did not see A move');
  phase('B watched A walk');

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

  phase('travelled and left');
  // The relay restarts on the same port: B reconnects with a fresh identity.
  // B's client tries three times over about six seconds. In CI's software
  // renderer that can all happen between two of the test's looks at the page,
  // so B keeps a log of every status it shows, and the relay comes back at
  // once instead of after the test has seen "Reconnecting".
  await b.page.evaluate(() => {
    const el = document.getElementById('togetherStatus');
    window.statusLog = [el.textContent];
    new MutationObserver(() => window.statusLog.push(el.textContent)).observe(el, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  await relay.close();
  relay = startRelay({ port });
  await relay.ready;
  await b.page.keyboard.press('KeyJ');
  const back = await b.page
    .waitForFunction(
      () => {
        const lost = window.statusLog.findIndex((s) => s.includes('Reconnecting'));
        return lost >= 0 && window.statusLog.slice(lost + 1).some((s) => s.includes('In room kaminarimon'));
      },
      null,
      { timeout: 120000, polling: 250 },
    )
    .then(() => true, () => false);
  if (!back) {
    const log = await b.page.evaluate(() => window.statusLog);
    if (!log.some((s) => s.includes('Reconnecting'))) problems.push(`Relay loss shows: ${log.join(' / ')}`);
    else problems.push(`B did not reconnect: ${log.join(' / ')}`);
  }
  await b.page.click('#closeBtn');
  await join(a);
  await b.page.keyboard.press('KeyJ');
  if (!(await until(b, 'with 1 other walker'))) problems.push(`After rejoin B sees: ${await status(b)}`);

  phase('reconnected');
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
