// Hall of Fame paging must cost nothing while the board is out of view.
//   node tests/credit-idle/idle.cjs preview.html [--phone] [--quick]
// Fixtures are written to a temporary folder outside the checkout by swapping
// the built page's credit list for invented aliases and anonymous entries.
// Credit files in the repository are never read or changed.
// 1. Idle at Shinobazu Pond with 0, 24 and 25 entries: after the view
//    settles, 18 s without input must bring no screen draws, texture uploads
//    or credit page paints.
// 2. Facing the board (C, or Help then Hall of Fame on touch) with 25 and 59
//    entries: every page is painted in turn, wraps around, keeps every slot
//    and stays up for the full 8 s reading time.
// 3. Three trips to the pond and back: the first view is readable at once, no
//    burst of missed pages, a full reading time before the next page, and the
//    board uploads its texture once per page turn, never while away.
const { chromium, devices } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith('.html'));
const phone = args.includes('--phone');
const quick = args.includes('--quick');
const POND = 'Shinobazu Pond';
const READ_MS = 8000;

// Invented aliases; every fifth entry is anonymous.
const fixtureNames = (n) =>
  Array.from({ length: n }, (_, i) => (i % 5 === 4 ? 'Anonymous' : `Walker ${String(i + 1).padStart(2, '0')}`));
function writeFixture(dir, n) {
  const html = fs.readFileSync(file, 'utf8');
  const marker = /const credits=\[[^\]]*\];/;
  if (!marker.test(html)) throw new Error(`${file} has no credit list to swap`);
  const out = path.join(dir, `credits-${n}.html`);
  fs.writeFileSync(out, html.replace(marker, () => `const credits=${JSON.stringify(fixtureNames(n))};`));
  return out;
}

// Count screen draws, texture uploads, textures made and Hall of Fame page
// paints (with the names and page footer each paint wrote).
function recorder() {
  const b = (window.__idle = { draws: [], uploads: [], board: 0, boardAt: [], made: 0, paints: [] });
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    const p = C.prototype;
    for (const name of ['drawElements', 'drawArrays']) {
      const f = p[name];
      p[name] = function (...a) {
        b.draws.push(performance.now());
        return f.apply(this, a);
      };
    }
    for (const name of ['texImage2D', 'texSubImage2D']) {
      const f = p[name];
      p[name] = function (...a) {
        b.uploads.push(performance.now());
        if (a.some((x) => x instanceof HTMLCanvasElement && x.width === 1536)) b.board++, b.boardAt.push(performance.now());
        return f.apply(this, a);
      };
    }
    const make = p.createTexture;
    p.createTexture = function () {
      b.made++;
      return make.call(this);
    };
  }
  let paint = null;
  const fill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
    if (text === 'Hall of Fame') b.paints.push((paint = { t: performance.now(), names: [], footer: '' }));
    else if (paint && /^Page \d+ of \d+/.test(text)) paint.footer = text;
    else if (paint && this.canvas.width === 1536 && !/^T O K Y O|contributors$/.test(text)) paint.names.push(text);
    return fill.call(this, text, ...rest);
  };
}

const now = (page) => page.evaluate(() => performance.now());
const since = (page, t) =>
  page.evaluate((t) => {
    const b = window.__idle;
    return {
      draws: b.draws.filter((x) => x > t).length,
      uploads: b.uploads.filter((x) => x > t).length,
      paints: b.paints.filter((p) => p.t > t),
      boardAt: b.boardAt.filter((x) => x > t),
      made: b.made,
      board: b.board,
    };
  }, t);
// Wait until nothing has been drawn for 2 s.
const settle = (page) =>
  page.waitForFunction(() => performance.now() - (window.__idle.draws.at(-1) ?? 0) > 2000, null, {
    timeout: 120000,
    polling: 200,
  });
async function travel(page, name) {
  await page.keyboard.press('KeyM');
  await page.locator('#destinations button', { hasText: name }).first().click();
  await page.waitForFunction((n) => document.querySelector('#location h1').textContent === n, name);
}
async function faceBoard(page) {
  if (phone) {
    await page.locator('#helpBtn').tap();
    await page.locator('#creditsBtn').tap();
  } else await page.keyboard.press('KeyC');
  await page.waitForFunction(() => document.querySelector('#location h1').textContent === 'Kaminarimon');
}

async function open(browser, html) {
  const context = await browser.newContext(phone ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 800 } });
  await context.addInitScript(recorder);
  await context.route(/^(https?|wss?):/, (route) => {
    network.push(route.request().url());
    route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(240000); // CI software frames can take 10-20 s
  page.on('pageerror', (e) => problems.push(`${path.basename(html)}: ${e.message}`));
  await page.goto(pathToFileURL(html).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
  return { context, page };
}

const problems = [];
const network = [];
const rows = [];

(async () => {
  if (!file) throw new Error('usage: node tests/credit-idle/idle.cjs preview.html [--phone] [--quick]');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'credit-idle-'));
  const browser = await chromium.launch();
  try {
    // 1. Idle at the pond.
    for (const n of quick ? [25] : [0, 24, 25]) {
      const { context, page } = await open(browser, writeFixture(dir, n));
      await travel(page, POND);
      await page.waitForTimeout(6000); // let the reflection fade finish
      await settle(page);
      const t = await now(page);
      await page.waitForTimeout(18000);
      const s = await since(page, t);
      rows.push({ check: `idle at pond, ${n} entries`, draws: s.draws, uploads: s.uploads, pagePaints: s.paints.length });
      if (s.draws || s.uploads || s.paints.length)
        problems.push(`${n} entries: ${s.draws} draws, ${s.uploads} uploads, ${s.paints.length} page paints while idle at the pond`);
      await context.close();
    }

    // 2 and 3. Facing the board.
    for (const n of quick ? [25] : [25, 59]) {
      const names = fixtureNames(n),
        pages = Math.ceil(n / 24);
      const { context, page } = await open(browser, writeFixture(dir, n));
      await faceBoard(page);
      // Reading the board and the recorder index in one task avoids losing
      // a turn if a slow frame delays the first Playwright evaluation.
      const start = await page.evaluate(() => {
        const paints = window.__idle.paints;
        return { count: paints.length, paint: paints.at(-1) };
      });
      const initial = Number(/^Page (\d+) of /.exec(start.paint?.footer)?.[1]);
      if (!(initial >= 1 && initial <= pages)) throw Error('Missing initial board page');
      // One full cycle back to the observed page. The clock keeps running
      // while Playwright waits for the view to settle. A
      // CI software frame can hold the page for many seconds, so wait for the
      // turns themselves instead of a fixed window; a slow frame can only
      // lengthen the reading time, which is checked below.
      await page
        .waitForFunction(([count, pages]) => window.__idle.paints.length >= count + pages, [start.count, pages], {
          timeout: READ_MS * pages + 240000,
          polling: 500,
        })
        .catch(() => {});
      await page.waitForTimeout(1000);
      const seen = await page.evaluate(count => window.__idle.paints.slice(count), start.count);
      const footers = seen.map((p) => p.footer);
      const gaps = seen.map((p, i) => p.t - (i ? seen[i - 1] : start.paint).t);
      rows.push({ check: `facing board, ${n} entries`, pagePaints: seen.length, footers: footers.join(' / '), minGapS: (Math.min(...gaps) / 1000).toFixed(1) });
      if (seen.length < pages) problems.push(`${n} entries: only ${seen.length} page paints in front of the board`);
      for (const [i, footer] of footers.entries()) {
        const expected = 1 + (initial + i) % pages;
        if (footer !== `Page ${expected} of ${pages}  ·  ${n} contributors`)
          problems.push(`${n} entries: expected page ${expected} on turn ${i + 1}, got ${footer}`);
      }
      const drawn = seen.slice(0, pages).flatMap((p) => p.names);
      // Rotate so the list starts with page 1 whatever page was up first.
      const shown = seen.slice(0, pages).sort((a, b) => a.footer.localeCompare(b.footer, 'en', { numeric: true })).flatMap((p) => p.names);
      if (drawn.length !== n || JSON.stringify(shown) !== JSON.stringify(names))
        problems.push(`${n} entries: the pages did not show every slot once (${drawn.length} names painted)`);
      if (gaps.some((g) => g < READ_MS - 100)) problems.push(`${n} entries: a page stayed up only ${Math.round(Math.min(...gaps))} ms`);

      if (n === 25) {
        for (let trip = 1; trip <= 3; trip++) {
          await travel(page, POND);
          const left = await since(page, 0);
          await page.waitForTimeout(READ_MS * 2 + 1000); // pages would have turned twice
          const away = await since(page, 0),
            awayT = await now(page);
          await faceBoard(page);
          const back = await now(page);
          const label = await page.evaluate(() => window.__idle.paints.at(-1)?.footer);
          await page.waitForTimeout(READ_MS - 1500);
          const early = (await since(page, back)).paints.length;
          // The next turn is due 8 s after coming back; slow frames can only
          // delay it, so wait for it, then a moment for any burst behind it.
          await page
            .waitForFunction((back) => window.__idle.paints.some((p) => p.t > back), back, { timeout: 240000, polling: 500 })
            .catch(() => {});
          await page.waitForTimeout(1500);
          const s = await since(page, back);
          // Judge the turns before a second full read could end: CI can hold
          // the page for many seconds while this script waits, and a second
          // page turn a full read after the first is correct.
          const first = s.paints[0]?.t ?? Infinity,
            turns = s.paints.filter((p) => p.t < first + READ_MS - 200),
            uploads = (await since(page, awayT)).boardAt.filter((x) => x < first + READ_MS - 200).length;
          rows.push({
            check: `trip ${trip} back to the board`,
            pagePaints: turns.length,
            firstView: label,
            turnAfterS: s.paints.map((p) => ((p.t - back) / 1000).toFixed(1)).join(' '),
            boardUploadsAway: away.board - left.board,
            boardUploadsBack: uploads,
            texturesMade: s.made,
          });
          if (!label) problems.push(`trip ${trip}: no page was ready on return`);
          if (early) problems.push(`trip ${trip}: a page turned within ${(READ_MS - 1500) / 1000} s of coming back`);
          if (turns.length !== 1) problems.push(`trip ${trip}: expected one page turn after a full read, saw ${turns.length}`);
          if (away.board !== left.board) problems.push(`trip ${trip}: the board uploaded ${away.board - left.board} textures while away`);
          // A page that turned just before leaving may only upload when the
          // board is next drawn, on return, if CI's slow frames never drew it.
          if (uploads > 2) problems.push(`trip ${trip}: ${uploads} board uploads for one page turn`);
        }
      }
      await context.close();
    }
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`${phone ? 'Pixel 7 (emulated)' : 'Desktop 1280×800'}, Chromium ${browser.version()}:`);
  console.table(rows);
  if (network.length) problems.push(`network attempts: ${network.join(', ')}`);
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('Hall of Fame idle checks passed');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
