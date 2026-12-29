// Check that street props leave the way into walk-in shops open.
//   node tests/shop-approach/approach.cjs preview.html [--metal]
// See README.md here.
const { chromium, devices } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith('.html'));
if (!file) {
  console.error('Usage: node tests/shop-approach/approach.cjs preview.html [--metal]');
  process.exit(2);
}
// The rooms whose doors were shut, by their key in storeRooms.
const SHOPS = {
  '-2124,-159': 'books',
  '-493,1009': 'mart',
  '-1097,1187': 'tea',
  '-523,1312': 'tea',
  '141,1714': 'tea',
  '-2554,342': 'izakaya',
};
// Props near Kaminarimon that shut no door, as [type, east, south]: they stay.
const CONTROLS = [['bikes', -98.6, -100.05], ['planters', -131.44, -108.27]];
const OUT = 2.2,
  IN = 1.1;

const end = '</script></body></html>';
function instrument() {
  const html = fs.readFileSync(file, 'utf8');
  if (!html.endsWith(end)) throw new Error('Expected a tools/build.py snapshot');
  return (
    html.slice(0, -end.length) +
    `
window.approach = {
  go(i) { travel(stops[i]); return [player.x, player.z]; },
  rooms(x, z, r) {
    return [...storeRooms.values()].filter((o) => Math.hypot(o.at[0] - x, o.at[1] - z) < r)
      .map(({ key, kind, bw, d, door, at }) => ({ key, kind, bw, d, door, at }));
  },
  // Clear samples across the door, half a metre outside, every 5 cm.
  scan({ at: [u, v, c, s], door: [a, b] }) {
    const hits = {};
    let best = 0, run = 0;
    for (let i = 0; a + i * .05 <= b + 1e-9; i++) {
      const x = a + i * .05, contact = {};
      if (clear(u + c * x - s * .5, v + s * x + c * .5, .21, contact)) best = Math.max(best, ++run);
      else {
        const name = contact.path?.part?.name || 'other';
        run = 0;
        hits[name] = (hits[name] || 0) + 1;
      }
    }
    return { clear: best, hits };
  },
  place(x, z, yaw) { Object.assign(player, { x, z, yaw, pitch: 0 }); updateCity(); dirty = true; return clear(x, z); },
  // Hold W for the given number of quarter-second steps.
  walk(n) { keys.add('KeyW'); for (let i = 0; i < n; i++) step(.25); keys.delete('KeyW'); return [player.x, player.z]; },
  where: () => [player.x, player.z],
  // The front of a room beside its door, every 5 cm along the glass itself:
  // how many points are open. Goods outside stand 0.2 m off and do not count.
  gaps({ at: [u, v, c, s], door, bw }) {
    let open = 0, n = 0;
    for (let x = door[1] + .1; x < bw / 2 - .15; x += .05, n++) if (clear(u + c * x - s * .04, v + s * x + c * .04, .01)) open++;
    return { open, n };
  },
  // Solid furniture inside a room, and how much of it can be walked through.
  furniture(key) {
    const { at: [u, v, c, s] } = storeRooms.get(key);
    const solid = (storePlans.get(key) || []).filter((it) => it.solid && it.w > .25 && it.d > .25);
    return { solid: solid.length, open: solid.filter((it) => clear(u + c * it.x - s * it.z, v + s * it.x + c * it.z)).length };
  },
  props() {
    return [...kerb.items.values()].flat().filter((i) => furnitureKinds[i.type]).map((i) => [i.type, +i.u.toFixed(2), +i.v.toFixed(2), i.row]);
  },
  // Props near a point whose footprint is missing from the collision map or
  // elsewhere, and props standing on a road's surface.
  amiss(x, z, r) {
    const out = [];
    for (const i of [...kerb.items.values()].flat()) {
      if (!furnitureKinds[i.type] || Math.hypot(i.u - x, i.v - z) > r) continue;
      if (i.solid && !(solids.get(hash(i.u, i.v)) || []).some((p) => p.length === 8 && Math.abs((p[0] + p[4]) / 2 - i.u) < .01 &&
        Math.abs((p[1] + p[5]) / 2 - i.v) < .01 && Math.abs(Math.hypot(p[2] - p[0], p[3] - p[1]) - i.solid[0]) < .01)) out.push(i.type + ' without its footprint');
      const [W, D] = furnitureKinds[i.type], c = Math.cos(i.angle), s = Math.sin(i.angle);
      if ([[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].some(([a, b]) =>
        kerbOnRoad(i.u + (c * a * W - s * b * D) / 2, i.v + (s * a * W + c * b * D) / 2, i.row))) out.push(i.type + ' on a road');
    }
    return out;
  },
};
${end}`
  );
}
const world = ({ at: [u, v, c, s] }, x, z) => [u + c * x - s * z, v + s * x + c * z];
const local = ({ at: [u, v, c, s] }, [x, z]) => [c * (x - u) + s * (z - v), -s * (x - u) + c * (z - v)];
const yawIn = (room) => Math.atan2(room.at[3], room.at[2]);

(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'shop-approach-'));
  const ward = path.join(temp, 'ward.html');
  fs.writeFileSync(ward, instrument());
  const url = pathToFileURL(ward).href;
  const browser = await chromium.launch({ args: [args.includes('--metal') ? '--use-angle=metal' : '--enable-unsafe-swiftshader'] });
  const bad = [];
  const open = async (options) => {
    const page = await (await browser.newContext(options)).newPage();
    page.setDefaultTimeout(300000);
    page.on('pageerror', (e) => bad.push(`uncaught: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && bad.push(`console: ${m.text().slice(0, 200)}`));
    page.on('websocket', (w) => bad.push(`WebSocket: ${w.url()}`));
    page.on('request', (r) => /^(file|data|blob):/.test(r.url()) || bad.push(`network: ${r.url()}`));
    await page.goto(url);
    await page.waitForSelector('#loading', { state: 'hidden' });
    return page;
  };
  const call = (page, name, ...rest) => page.evaluate(([n, a]) => window.approach[n](...a), [name, rest]);

  // Walk in at the middle of the way the props leave, out again, against the
  // glass, and along the pavement past the door.
  let tried = 0; // walks at the glass
  async function visit(page, room) {
    const { clear, hits } = await call(page, 'scan', room);
    const say = [`${room.key.padEnd(11)} ${room.kind.padEnd(7)} clear at ${clear} of ${Math.floor((room.door[1] - room.door[0]) / 0.05 + 1e-6) + 1} samples`];
    if (Object.keys(hits).length) say.push(`beside it ${Object.keys(hits).join(', ')}`);
    const mid = (room.door[0] + room.door[1]) / 2,
      yaw = yawIn(room);
    const from = async (x, z, turn, steps) => {
      const free = await call(page, 'place', ...world(room, x, z), yaw + turn);
      return { free, at: local(room, await call(page, 'walk', steps)) };
    };
    const inward = await from(mid, OUT, 0, 24);
    say.push(`in ${(-inward.at[1]).toFixed(2)} m`);
    if (!clear) bad.push(`${room.key} (${room.kind}): no way to its door past ${Object.keys(hits).join(', ')}`);
    if (!inward.free) bad.push(`${room.key}: something stands ${OUT} m outside its door`);
    if (-inward.at[1] < IN) bad.push(`${room.key}: walking in stopped ${inward.at[1].toFixed(2)} m from the glass`);
    else {
      const outward = await from(mid, -Math.min(1, -inward.at[1] - 0.1), Math.PI, 5);
      say.push(`out ${outward.at[1].toFixed(2)} m`);
      if (outward.at[1] < OUT - 0.2 || Math.abs(outward.at[0] - mid) > 0.1) bad.push(`${room.key}: walking out ended at ${outward.at.map((n) => n.toFixed(2))}`);
    }
    // The glass beside the door is solid all along. Walk at it too, where the
    // goods in front leave a place to start between them and the glass.
    const { open: gap, n } = await call(page, 'gaps', room);
    if (gap || n < 20) bad.push(`${room.key}: the glass is open at ${gap} of ${n} points`);
    for (let x = room.door[1] + 0.45; x < room.bw / 2 - 0.35; x += 0.05)
      if (await call(page, 'place', ...world(room, x, 0.4), yaw)) {
        const stop = (await from(x, 0.4, 0, 12)).at[1];
        tried++;
        say.push(`glass holds at ${stop.toFixed(2)} m`);
        if (stop < 0.2) bad.push(`${room.key}: walked through the glass`);
        break;
      }
    const inside = await call(page, 'furniture', room.key);
    say.push(`${inside.solid} solid pieces inside`);
    if (!inside.solid) bad.push(`${room.key}: the room is not furnished`);
    if (inside.open) bad.push(`${room.key}: ${inside.open} pieces of furniture can be walked through`);
    const along = [];
    for (const side of [-1, 1]) {
      const end = (await from(mid, OUT, (side * Math.PI) / 2, 6)).at;
      along.push(Math.abs(end[0] - mid));
    }
    say.push(`along the pavement ${along.map((n) => n.toFixed(1)).join(' and ')} m`);
    if (Math.min(...along) < 1) bad.push(`${room.key}: the pavement is blocked ${Math.min(...along).toFixed(2)} m from its door`);
    return say.join(', ');
  }

  try {
    const page = await open({ viewport: { width: 640, height: 360 } });
    const seen = {};
    const survey = async (label) => {
      const lines = [];
      for (const [stop, name] of [[12, 'Iriya'], [0, 'Kaminarimon']]) {
        const [x, z] = await call(page, 'go', stop);
        const rooms = (await call(page, 'rooms', x, z, 150)).sort((a, b) => (a.key < b.key ? -1 : 1));
        const shut = [];
        for (const room of rooms) if (!(await call(page, 'scan', room)).clear) shut.push(`${room.key} (${room.kind})`);
        lines.push(`${name}: ${rooms.length} walk-in shops within 150 m, ${shut.length} with a shut door`, ...rooms.map((r) => r.key));
        if (label) console.log(lines.find((l) => l.startsWith(name)));
        if (rooms.length < 10) bad.push(`only ${rooms.length} shops near ${name}`);
        for (const s of shut) if (!SHOPS[s.split(' ')[0]]) bad.push(`${s} near ${name} is shut`);
        lines.push(...(await call(page, 'amiss', x, z, 150)));
        for (const a of await call(page, 'amiss', x, z, 150)) bad.push(`near ${name}: ${a}`);
      }
      const near = await call(page, 'rooms', ...(await call(page, 'where')), 200);
      for (const [key, kind] of Object.entries(SHOPS)) {
        const room = near.find((r) => r.key === key);
        if (!room || room.kind !== kind) {
          bad.push(`the ${kind} shop ${key} is gone`);
          continue;
        }
        lines.push(await visit(page, room));
        if (label) console.log('  ' + lines.at(-1));
      }
      lines.push(JSON.stringify(await call(page, 'props')));
      return lines.join('\n');
    };
    seen.first = await survey(true);
    if (!tried) bad.push('no shop left a place to walk at its glass');
    const props = JSON.parse(seen.first.split('\n').at(-1));
    for (const [type, u, v] of CONTROLS)
      if (!props.some((p) => p[0] === type && Math.hypot(p[1] - u, p[2] - v) < 0.02)) bad.push(`the ${type} at ${u}, ${v} should not have moved`);
    const counts = {};
    for (const [type] of props) counts[type] = (counts[type] || 0) + 1;
    console.log(`Kerb props in the ward: ${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(', ')}`);
    for (let i = 0; i < 2; i++) {
      await call(page, 'go', 11); // Yanaka
      if ((await survey(false)) !== seen.first) bad.push(`round trip ${i + 1} by way of Yanaka changed a shop, a prop or a walk`);
    }
    console.log('Two round trips by way of Yanaka compared');
    await page.context().close();

    // The bookshop again, with a thumb on the touch stick.
    const { defaultBrowserType, ...phone } = devices['iPhone 13'];
    const touch = await open(phone);
    await call(touch, 'go', 0);
    const book = (await call(touch, 'rooms', ...(await call(touch, 'where')), 200)).find((r) => r.key === '-2124,-159');
    await call(touch, 'place', ...world(book, (book.door[0] + book.door[1]) / 2, OUT), yawIn(book));
    const pad = await touch.locator('#pad').boundingBox();
    if (!pad) bad.push('the touch stick is hidden');
    else {
      const cdp = await touch.context().newCDPSession(touch),
        x = pad.x + pad.width / 2,
        y = pad.y + pad.height / 2;
      const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await send('touchStart', [{ x, y }]);
      await send('touchMove', [{ x, y: y - 40 }]);
      let depth = OUT;
      // Until inside, or until two seconds pass without getting nearer.
      for (let still = 0; depth > -IN && still < 20; ) {
        await touch.waitForTimeout(100);
        const now = local(book, await call(touch, 'where'))[1];
        still = now < depth - 0.01 ? 0 : still + 1;
        depth = Math.min(depth, now);
      }
      await send('touchEnd', []);
      console.log(`Touch stick into the bookshop: ${(-depth).toFixed(2)} m behind the glass`);
      if (depth > -IN) bad.push(`the touch stick stopped ${depth.toFixed(2)} m from the bookshop's glass`);
    }
  } finally {
    await browser.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
  if (bad.length) {
    console.error('FAIL\n  ' + [...new Set(bad)].join('\n  '));
    process.exit(1);
  }
  console.log('OK the way into every shop is open');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
