// People on Taitō's streets: there, never inside anything, never in the way,
// and still when "Moving people and traffic" is off.
//   node tests/people/people.cjs preview.html
// An instrumented copy of the build (written to a temporary folder) exposes
// the crowd (wards/taito/layers/people-crowd.js), clear() and the game's own
// step() and life mover. It checks:
//   - by day there are people about Nakamise, Sensō-ji and Ameyoko, near
//     the walker and further off;
//   - over 20 s of crowd time at each of those stops, and at Ueno Park and a
//     side street, nobody stands where the walker could not (clear() at
//     their feet: buildings, stalls, walls, street furniture, water);
//   - the walker walks 6 s up Nakamise through the crowd at full walking
//     pace (2.64 m/s), as far as with the crowd gone (people are not
//     obstacles), and people coming the other way step aside;
//   - with "Moving people and traffic" unticked, nobody moves, turns or
//     takes a step between drawn frames while the walker looks about, and
//     the life clock stands still.
// Errors and any HTTP or WebSocket attempt fail the test.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
assert(file, 'Usage: node tests/people/people.cjs preview.html');
const end = '</script></body></html>';
let html = fs.readFileSync(file, 'utf8');
assert(html.endsWith(end), 'Expected a tools/build.py snapshot');
html =
  html.slice(0, -end.length) +
  `
window.people = {
  go(i) { travel(stops[i]); placeCamera(); dirty = true; return [player.x, player.z, stops[i][0]]; },
  // Everyone shown, as [x, z, heading, phase, height].
  all() { return crowd.members.filter((m) => m.on).map((m) => [m.x, m.z, m.h, m.phase, m.data[0]]); },
  count(r) { return crowd.members.filter((m) => m.on && Math.hypot(m.x - player.x, m.z - player.z) < r).length; },
  // People standing where the walker could not, within r of the walker.
  inside(r) {
    return crowd.members.filter((m) => m.on && Math.hypot(m.x - player.x, m.z - player.z) < r && !clear(m.x, m.z))
      .map((m) => [+m.x.toFixed(2), +m.z.toFixed(2), m.agent.place, m.agent.members.length]);
  },
  // Crowd time, in steps of dt, as the life mover takes it.
  run(seconds, dt = 1 / 30) {
    const mover = lifeMovers.find((m) => m.people);
    for (let t = 0; t < seconds; t += dt) mover.move(dt, (lifeTime.value += dt));
  },
  place(x, z, yaw) { Object.assign(player, { x, z, yaw, pitch: 0 }); updateCity(); placeCamera(); dirty = true; return clear(x, z); },
  // Walk with W for n quarter seconds, the crowd moving in between;
  // the closest anyone walking toward the walker came, ahead of them.
  walk(n, withCrowd) {
    const mover = lifeMovers.find((m) => m.people);
    let closest = Infinity;
    keys.add('KeyW');
    for (let i = 0; i < n * 2; i++) {
      step(0.125);
      placeCamera();
      if (withCrowd) for (let k = 0; k < 4; k++) mover.move(1 / 32, (lifeTime.value += 1 / 32));
      const fx = Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      for (const m of crowd.members) {
        if (!m.on || m.agent.state !== 0 || Math.sin(m.h) * fx - Math.cos(m.h) * fz > -0.7) continue;
        const dx = m.x - player.x, dz = m.z - player.z;
        if (dx * fx + dz * fz > 0) closest = Math.min(closest, Math.hypot(dx, dz));
      }
    }
    keys.delete('KeyW');
    return [player.x, player.z, closest];
  },
  empty() { for (const a of crowd.agents) if (a.on) crowdDrop(a); crowdLists(); },
  get time() { return lifeTime.value; },
  get at() { return [player.x, player.z, player.yaw]; },
  untick() { const box = document.getElementById('movingLife'); box.checked = false; box.onchange(); return look.life; },
};
</script></body></html>`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'people-'));
const copy = path.join(dir, 'people.html');
fs.writeFileSync(copy, html);

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.setDefaultTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => !/^(file|data|blob):/.test(r.url()) && errors.push('Request to ' + r.url()));
  page.on('websocket', (w) => errors.push('WebSocket to ' + w.url()));
  await page.goto(pathToFileURL(copy).href);
  await page.waitForSelector('#loading', { state: 'hidden' });
  const frames = (n) => page.evaluate((n) => new Promise((done) => { let i = 0; const f = () => (++i >= n ? done() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

  // People about the busy stops by day, and nobody inside anything.
  for (const [stop, near, far] of [[1, 25, 60], [3, 20, 50], [7, 12, 40], [9, 2, 10], [14, 1, 10]]) {
    const [x, z, name] = await page.evaluate((i) => people.go(i), stop);
    await frames(3);
    const n40 = await page.evaluate(() => people.count(40)),
      n150 = await page.evaluate(() => people.count(150));
    console.log(`${name}: ${n40} people within 40 m, ${n150} within 150 m`);
    assert(n40 >= near, `${name}: expected at least ${near} people within 40 m, found ${n40}`);
    assert(n150 >= far, `${name}: expected at least ${far} people within 150 m, found ${n150}`);
    let worst = [];
    for (let t = 0; t < 20; t += 2) {
      await page.evaluate(() => people.run(2));
      const bad = await page.evaluate(() => people.inside(150));
      if (bad.length > worst.length) worst = bad;
    }
    assert(!worst.length, `${name}: people where the walker could not stand: ${JSON.stringify(worst.slice(0, 6))}`);
    console.log(`  20 s of crowd time: nobody inside a building, stall, wall or the water`);
  }

  // Up Nakamise through the crowd, then the same walk with the crowd gone.
  const start = await page.evaluate(() => { people.go(1); return people.at; });
  await page.evaluate(([x, z, yaw]) => people.place(x, z, yaw), start);
  const [x1, z1, closest] = await page.evaluate(() => people.walk(24, true));
  await page.evaluate(() => people.empty());
  await page.evaluate(([x, z, yaw]) => people.place(x, z, yaw), start);
  const [x2, z2] = await page.evaluate(() => people.walk(24, false));
  const crowded = Math.hypot(x1 - start[0], z1 - start[1]),
    alone = Math.hypot(x2 - start[0], z2 - start[1]);
  console.log(`Nakamise: walked ${crowded.toFixed(2)} m through the crowd, ${alone.toFixed(2)} m with it gone; people coming the other way kept ${closest.toFixed(2)} m ahead`);
  assert(alone > 2.64 * 6 * 0.99, `The walk up Nakamise itself was blocked (${alone.toFixed(2)} m)`);
  assert(Math.abs(crowded - alone) < 0.05, 'The crowd held the walker up');
  assert(closest > 0.3, `Someone walked into the walker (${closest.toFixed(2)} m)`);

  // "Moving people and traffic" off: look about; nobody moves.
  await page.evaluate(() => people.go(1));
  await frames(3);
  assert.equal(await page.evaluate(() => people.untick()), false);
  await frames(2);
  const before = await page.evaluate(() => [people.all(), people.time]);
  await page.locator('#view').focus();
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    await page.keyboard.down(key);
    await frames(4);
    await page.keyboard.up(key);
  }
  await page.waitForTimeout(1500);
  await frames(3);
  const after = await page.evaluate(() => [people.all(), people.time]);
  assert(before[0].length > 20, 'Expected people at Nakamise');
  assert.equal(after[0].length, before[0].length, 'People came or went with life off');
  const moved = before[0].filter((p, i) => p.some((v, k) => v !== after[0][i][k]));
  assert(!moved.length, `${moved.length} of ${before[0].length} people moved with life off`);
  assert.equal(after[1], before[1], 'The life clock ran with life off');
  console.log(`Life off: ${before[0].length} people stood still while the walker looked about`);

  assert(!errors.length, 'Page errors:\n' + [...new Set(errors)].join('\n'));
  console.log('People OK');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
