// Walk into shops and out again, through the door and not through the glass.
//   node tests/walk-in/enter.cjs preview.html
// An instrumented copy of the build (written to a temporary folder) exposes
// the walk-in rooms (storeRooms in wards/taito/layers/shop-kinds.js) and
// moves the player with the game's own step() and the W key, a quarter of a
// second at a time. Near Iriya and Kaminarimon it checks, for shops of
// several kinds:
//   - walking straight in from 0.9 m in front of the door gets at least
//     1.1 m behind the glass (the entry of every room is kept clear), and
//     walking back out reaches the pavement again;
//   - walking at the glass beside the door stops in front of it;
//   - walking at a side wall from inside stops inside the room;
//   - no point inside a solid piece of furniture is walkable.
// A second page reaches Iriya by way of Yanaka, so the sectors load in another
// order; the rooms near Iriya must be the same. Errors and any HTTP or
// WebSocket attempt fail the test.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
assert(file, 'Usage: node tests/walk-in/enter.cjs preview.html');
const end = '</script></body></html>';
let html = fs.readFileSync(file, 'utf8');
assert(html.endsWith(end), 'Expected a tools/build.py snapshot');
html =
  html.slice(0, -end.length) +
  `
window.walkIn = {
  go(i) { travel(stops[i]); return [player.x, player.z]; },
  rooms(x, z, r) {
    return [...storeRooms.values()]
      .filter((room) => Math.hypot(room.at[0] - x, room.at[1] - z) < r)
      .map((room) => ({ key: room.key, kind: room.kind, w: room.w, d: room.d, bw: room.bw, door: room.door, at: room.at,
        solids: (storePlans.get(room.key) || []).filter((it) => it.solid).map((it) => [it.x, it.z, it.w, it.d]) }));
  },
  place(x, z, yaw) { Object.assign(player, { x, z, yaw, pitch: 0 }); updateCity(); dirty = true; return clear(x, z); },
  // Hold W for the given number of quarter-second steps.
  walk(n) { keys.add('KeyW'); for (let i = 0; i < n; i++) step(0.25); keys.delete('KeyW'); return [player.x, player.z]; },
  clear: (x, z) => clear(x, z),
};
</script></body></html>`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'walk-in-'));
const copy = path.join(dir, 'walk-in.html');
fs.writeFileSync(copy, html);

const local = (room, x, z) => {
  const [u, v, c, s] = room.at;
  return [c * (x - u) + s * (z - v), -s * (x - u) + c * (z - v)];
};
const world = (room, x, z) => {
  const [u, v, c, s] = room.at;
  return [u + c * x - s * z, v + s * x + c * z];
};
const yawIn = (room) => Math.atan2(room.at[3], room.at[2]);

async function open(browser) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.setDefaultTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => !r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:') && errors.push('Request to ' + r.url()));
  page.on('websocket', (w) => errors.push('WebSocket to ' + w.url()));
  await page.goto(pathToFileURL(copy).href);
  await page.waitForSelector('#loading', { state: 'hidden' });
  return { page, errors };
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const { page, errors } = await open(browser);
  const keysNear = {};
  for (const [stop, name] of [[12, 'Iriya'], [0, 'Kaminarimon']]) {
    const [x, z] = await page.evaluate((i) => walkIn.go(i), stop);
    const rooms = await page.evaluate(([x, z]) => walkIn.rooms(x, z, 150), [x, z]);
    keysNear[name] = rooms.map((r) => r.key).sort();
    const kinds = [...new Set(rooms.map((r) => r.kind))];
    console.log(`${name}: ${rooms.length} shops you can enter within 150 m (${kinds.join(', ')})`);
    assert(rooms.length >= 10, `Expected walk-in shops near ${name}`);
    const sorted = rooms.sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - z) - Math.hypot(b.at[0] - x, b.at[1] - z));
    // The nearest room of each kind, up to five kinds, whose doorstep is free
    // (a street sign or bicycle can stand in front of a door).
    let checked = 0;
    for (const kind of kinds) {
      if (checked === 5) break;
      let room, mid, out;
      for (const r of sorted.filter((r) => r.kind === kind)) {
        const m = (r.door[0] + r.door[1]) / 2;
        for (const o of [0.9, 0.6, 1.3])
          if (!out && (await page.evaluate(([x, z, y]) => walkIn.place(x, z, y), [...world(r, m, o), yawIn(r)]))) [room, mid, out] = [r, m, o];
        if (room) break;
      }
      if (!room) continue;
      checked++;
      // Straight in through the door.
      await page.evaluate(([x, z, y]) => walkIn.place(x, z, y), [...world(room, mid, out), yawIn(room)]);
      let [, depth] = local(room, ...(await page.evaluate(() => walkIn.walk(24))));
      const reached = -depth;
      assert(reached >= 1.1, `${name} ${room.kind} ${room.key}: only ${reached.toFixed(2)} m behind the glass`);
      // And back out.
      await page.evaluate(([x, z, y]) => walkIn.place(x, z, y), [...world(room, mid, -Math.min(1, reached - 0.1)), yawIn(room) + Math.PI]);
      [, depth] = local(room, ...(await page.evaluate(() => walkIn.walk(12))));
      assert(depth > 0.5, `${name} ${room.kind} ${room.key}: could not walk back out (${depth.toFixed(2)} m)`);
      // Into the glass beside the door, where it is wide enough to try.
      const gx = room.bw / 2 - 0.5;
      if (gx - room.door[1] > 0.6) {
        await page.evaluate(([x, z, y]) => walkIn.place(x, z, y), [...world(room, gx, 0.9), yawIn(room)]);
        const [, g] = local(room, ...(await page.evaluate(() => walkIn.walk(12))));
        assert(g > 0.2, `${name} ${room.kind} ${room.key}: walked through the glass (${g.toFixed(2)} m)`);
      }
      // At the left wall from inside the entry, which is kept clear.
      await page.evaluate(([x, z, y]) => walkIn.place(x, z, y), [...world(room, mid, -0.8), yawIn(room) - Math.PI / 2]);
      const [side] = local(room, ...(await page.evaluate(() => walkIn.walk(12))));
      assert(side > -room.w / 2, `${name} ${room.kind} ${room.key}: walked through the side wall (${side.toFixed(2)})`);
      // Inside solid furniture nothing is walkable.
      for (const [sx, sz, sw, sd] of room.solids)
        if (sw > 0.25 && sd > 0.25)
          assert(!(await page.evaluate(([x, z]) => walkIn.clear(x, z), world(room, sx, sz))), `${name} ${room.kind} ${room.key}: furniture at ${sx.toFixed(2)}, ${sz.toFixed(2)} is walkable`);
      console.log(`  ${room.kind.padEnd(8)} ${room.w.toFixed(1)} × ${room.d.toFixed(1)} m: in ${reached.toFixed(2)} m, out, glass and wall hold, ${room.solids.length} solid pieces`);
    }
    assert(checked >= 3, `Only ${checked} shops near ${name} could be tried`);
  }
  assert.deepEqual(errors, [], 'Page errors or network attempts');
  await page.close();
  // Reach Iriya by way of Yanaka: the same rooms, whatever loaded first.
  const second = await open(browser);
  await second.page.evaluate(() => walkIn.go(11));
  const [x, z] = await second.page.evaluate(() => walkIn.go(12));
  const again = (await second.page.evaluate(([x, z]) => walkIn.rooms(x, z, 150), [x, z])).map((r) => r.key).sort();
  assert.deepEqual(again, keysNear.Iriya, 'The shops near Iriya changed with the loading order');
  assert.deepEqual(second.errors, [], 'Page errors or network attempts');
  console.log(`Iriya by way of Yanaka: the same ${again.length} shops`);
  await browser.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('Walk-in shops OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
