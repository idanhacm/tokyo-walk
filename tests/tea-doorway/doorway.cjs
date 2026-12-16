// The Nakamise tea stall's entrance posts are solid; its opening is not.
//   node tests/tea-doorway/doorway.cjs preview.html
// Positions come from the stall's local frame (as in tests/tea-kettle): +z
// faces the lane, the inner posts stand at (±1.1, -0.26) and the outer posts
// at (±2.35, 0.15). An instrumented copy of the build (in a temporary folder)
// exposes the game's own clear() test; all movement is ordinary walking.
//  1. clear() is false at each post and true across the opening, on the
//     curtain line and on the sill; the opening width is reported.
//  2. Walking head-on and diagonally into each inner post, from the lane and
//     from inside, never puts the walker inside the post (sliding past it is
//     fine), and S backs out.
//  3. A walk from the lane through the opening to the counter and back.
//  4. A saved spot at a post centre loads beside the post, not inside it.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const path = require('path');

const file = process.argv.slice(2).find((a) => a.endsWith('.html'));

function frame(...steps) {
  let f = [0, 0, 1, 0];
  for (const [x, z, a] of steps) {
    const [u, v] = [f[0] + f[2] * x - f[3] * z, f[1] + f[3] * x + f[2] * z];
    f = [u, v, f[2] * Math.cos(a) - f[3] * Math.sin(a), f[3] * Math.cos(a) + f[2] * Math.sin(a)];
  }
  return (x, z) => [f[0] + f[2] * x - f[3] * z, f[1] + f[3] * x + f[2] * z];
}
const tea = frame([-24.3, -52, 0.076], [-3.86, -61, -Math.PI / 2]);
// The stall's local x axis in world coordinates, for testing the post footprint.
const AXIS = (() => {
  const [a, b] = [tea(0, 0), tea(1, 0)];
  return [b[0] - a[0], b[1] - a[1]];
})();
const POST_HALF = 0.07; // the inner posts are 0.14 m square
const POSTS = [-1, 1].map((s) => ({ name: s < 0 ? 'left inner post' : 'right inner post', s, at: tea(s * 1.1, -0.26) }));
const OUTER = [-1, 1].map((s) => tea(s * 2.35, 0.15));
const LANE = tea(0, 1.6),
  INSIDE = tea(-0.35, -1.6);
// World to the stall's local frame, using the post axis.
const local = (p) => {
  const o = tea(0, 0),
    dx = p[0] - o[0],
    dz = p[1] - o[1];
  return [dx * AXIS[0] + dz * AXIS[1], -dx * AXIS[1] + dz * AXIS[0]];
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const heading = (a, b) => ((Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI + 360) % 360;
const fmt = (p) => p.map((v) => v.toFixed(2)).join(', ');

function instrument(html) {
  const head = 'function teaStall() {';
  if (html.split(head).length !== 2) throw new Error('Expected one teaStall() in the build');
  return html.replace(head, () => head + ' window.__clear = clear;');
}
async function where(page) {
  return page.evaluate(() => {
    dispatchEvent(new Event('pagehide'));
    const key = Object.keys(localStorage).find((k) => /^tokyo-walk:\d+$/.test(k));
    const p = JSON.parse(localStorage.getItem(key));
    return [p.x, p.z];
  });
}
async function place(page, at, deg) {
  await page.evaluate((h) => (location.hash = h), `#at=${at[0].toFixed(2)},${at[1].toFixed(2)},${Math.round(deg)}`);
  await page.waitForFunction(
    ([x, z]) => {
      dispatchEvent(new Event('pagehide'));
      const key = Object.keys(localStorage).find((k) => /^tokyo-walk:\d+$/.test(k));
      const p = JSON.parse(localStorage.getItem(key));
      return Math.hypot(p.x - x, p.z - z) < 0.6;
    },
    at,
    { timeout: 120000, polling: 100 },
  );
}
// Hold a key inside the page until the player stops moving or `ms` of game
// time passes. Game time counts each frame as the game does, capped at a
// quarter second, so a slow software-rendered frame on CI does not end the
// walk early.
// Returns where it ended and how close it came to `watch`. With arrive set,
// it also stops on reaching `watch` (within 0.15 m, or once it starts to
// move away within 1 m of it).
const hold = (page, code, ms, watch, arrive = false) =>
  page.evaluate(
    ([code, ms, watch, arrive, axis, half]) =>
      new Promise((resolve) => {
        const key = Object.keys(localStorage).find((k) => /^tokyo-walk:\d+$/.test(k));
        const pos = () => (dispatchEvent(new Event('pagehide')), JSON.parse(localStorage.getItem(key)));
        const send = (type) => dispatchEvent(new KeyboardEvent(type, { code, key: code }));
        let prev = performance.now(),
          played = 0;
        let last = pos(),
          still = 0,
          closest = Infinity,
          entered = false;
        send('keydown');
        const step = (now) => {
          played += Math.min(now - prev, 250);
          prev = now;
          const p = pos();
          const d = Math.hypot(p.x - watch[0], p.z - watch[1]),
            was = Math.hypot(last.x - watch[0], last.z - watch[1]);
          closest = Math.min(closest, d);
          // The walker's centre inside the post's own square footprint.
          const lx = (p.x - watch[0]) * axis[0] + (p.z - watch[1]) * axis[1],
            lz = -(p.x - watch[0]) * axis[1] + (p.z - watch[1]) * axis[0];
          if (Math.abs(lx) < half && Math.abs(lz) < half) entered = true;
          still = Math.hypot(p.x - last.x, p.z - last.z) < 0.002 ? still + 1 : 0;
          last = p;
          const arrived = arrive && (d < 0.15 || (d > was && d < 1));
          if (!arrived && still < 10 && played < ms) return requestAnimationFrame(step);
          send('keyup');
          resolve({ at: [p.x, p.z], closest, entered });
        };
        requestAnimationFrame(step);
      }),
    [code, ms, watch, arrive, AXIS, POST_HALF],
  );

(async () => {
  if (!file) {
    console.error('Usage: node tests/tea-doorway/doorway.cjs preview.html');
    process.exit(2);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tea-doorway-'));
  const copy = path.join(dir, 'doorway.html');
  fs.writeFileSync(copy, instrument(fs.readFileSync(file, 'utf8')));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const problems = [],
    log = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
    // 4. A saved spot at the right inner post's centre, on the first load only.
    await ctx.addInitScript((spot) => {
      if (sessionStorage.getItem('planted')) return;
      sessionStorage.setItem('planted', '1');
      localStorage.setItem('tokyo-walk:13106', JSON.stringify({ x: spot[0], z: spot[1], yaw: -1.5, pitch: 0, mode: 0 }));
    }, POSTS[1].at);
    const page = await ctx.newPage();
    page.setDefaultTimeout(240000);
    page.on('pageerror', (e) => problems.push(`Uncaught: ${e.message}`));
    page.on('websocket', (w) => problems.push(`WebSocket: ${w.url()}`));
    await page.route('**/*', (r) =>
      /^(file|data|blob):/.test(r.request().url()) ? r.continue() : (problems.push(`Network: ${r.request().url()}`), r.abort()),
    );
    await page.goto(pathToFileURL(copy).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
    await page.waitForFunction(() => typeof window.__clear === 'function');
    const resumed = await where(page);
    const gap = dist(resumed, POSTS[1].at);
    log.push(`Saved spot at the right inner post resumed at ${fmt(resumed)}, ${gap.toFixed(2)} m from its centre`);
    if (gap < 0.2) problems.push(`A saved spot at a post centre resumed inside the post (${gap.toFixed(2)} m)`);

    // 1. Probes with the game's own clear().
    const clear = (p) => page.evaluate(([x, z]) => window.__clear(x, z), p);
    for (const p of POSTS) if (await clear(p.at)) problems.push(`clear() is true at the ${p.name} (${fmt(p.at)})`);
    for (const p of OUTER) if (await clear(p)) problems.push(`clear() is true at the outer post (${fmt(p)})`);
    for (const [label, z] of [['opening', -0.26], ['curtain', -0.168], ['sill', 0.1]])
      for (let x = -0.6; x <= 0.61; x += 0.2)
        if (!(await clear(tea(x, z)))) problems.push(`clear() is false in the ${label} at local (${x.toFixed(1)}, ${z})`);
    let open = 0;
    for (let x = -1.1; x <= 1.1001; x += 0.02) if (await clear(tea(x, -0.26))) open += 0.02;
    log.push(`Clear width between the inner posts, for a walker 0.21 m in radius: ${open.toFixed(2)} m`);

    // 2. Head-on and diagonal approaches to each inner post, from both sides.
    for (const p of POSTS) {
      const s = p.s;
      for (const [label, from, toward] of [
        ['head-on from the lane', tea(s * 1.1, 1.3), p.at],
        // The left counter stands 0.2 m behind the left post, so start beside it.
        ['from inside', s > 0 ? tea(1.1, -1.1) : tea(-0.55, -1.0), p.at],
        ['diagonal from the lane', tea(s * 0.2, 1.1), tea(s * 1.9, -1.6)],
        ['diagonal from inside', tea(s * 0.3, -1.3), tea(s * 1.7, 0.9)],
      ]) {
        await place(page, from, heading(from, toward));
        const went = await hold(page, 'KeyW', 3000, p.at);
        const back = await hold(page, 'KeyS', 700, p.at);
        const moved = dist(back.at, went.at);
        log.push(`${p.name}, ${label}: closest ${went.closest.toFixed(2)} m, stopped at ${fmt(went.at)}, backed out ${moved.toFixed(2)} m`);
        // The game tests five points 0.21 m apart around the walker, so a
        // walker can come within about 0.1 m of a thin post's centre at its
        // corners; it must never stand inside the post or pass through it.
        if (went.entered) problems.push(`${p.name}, ${label}: walked into the post`);
        if (moved < 0.2) problems.push(`${p.name}, ${label}: could not back out`);
      }
    }

    // 3. Through the middle of the opening to the counter and back out.
    for (const [label, from, to] of [['in', LANE, INSIDE], ['out', INSIDE, LANE]]) {
      await place(page, from, heading(from, tea(0, -0.26)));
      await hold(page, 'KeyW', 6000, tea(0, -0.26), true);
      const mid = await where(page);
      await place(page, mid, heading(mid, to));
      const end = (await hold(page, 'KeyW', 6000, to, true)).at;
      log.push(`Walk ${label} through the opening ended ${dist(end, to).toFixed(2)} m from the target`);
      if (dist(end, to) > 0.8) problems.push(`Walking ${label} through the opening stopped ${dist(end, to).toFixed(2)} m short`);
    }
    await ctx.close();
  } catch (e) {
    problems.push(`Run failed: ${e.message.split('\n')[0]}`);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(log.join('\n'));
  if (problems.length) {
    console.error('FAIL\n  ' + problems.join('\n  '));
    process.exit(1);
  }
  console.log('OK the tea stall posts are solid and its opening is clear');
})();
