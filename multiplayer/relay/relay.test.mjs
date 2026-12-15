// Run with: node --test multiplayer/relay/relay.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import * as P from '../protocol.mjs';
import { startRelay } from './server.mjs';

const kaminarimon = { x: -25.61, z: -34.9, yaw: 0.076, pitch: 0.197 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const c = { ws, inbox: [], closed: false };
  ws.onmessage = (e) => c.inbox.push(JSON.parse(e.data));
  ws.onclose = () => (c.closed = true);
  c.open = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  c.send = (text) => ws.send(text);
  c.wait = async (pred, ms = 2000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) {
      const hit = c.inbox.find(pred);
      if (hit) return hit;
    }
    throw new Error('Timed out waiting for a message');
  };
  c.join = async (room) => {
    await c.open;
    c.send(P.join(13106, room));
    c.id = (await c.wait((m) => m.t === 'welcome')).id;
    return c;
  };
  return c;
}

test('rooms isolate poses and presence; IDs are relay-assigned', async () => {
  const relay = startRelay({ port: 0 });
  const port = await relay.ready;
  const a = await client(port).join('gate');
  const b = await client(port).join('gate');
  const c = await client(port).join('other');
  assert.notEqual(a.id, b.id);
  await a.wait((m) => m.t === 'presence' && m.peers.includes(b.id));
  a.send(P.move(1, kaminarimon));
  const seen = await b.wait((m) => m.t === 'move');
  assert.equal(seen.id, a.id);
  assert.equal(seen.x, kaminarimon.x);
  b.send(P.move(1, { ...kaminarimon, x: -20 }));
  await a.wait((m) => m.t === 'move' && m.id === b.id);
  await sleep(100);
  assert.ok(c.inbox.every((m) => m.t === 'welcome' || (m.t === 'presence' && m.peers.length === 1)));
  assert.ok(!a.inbox.some((m) => m.t === 'move' && m.id === a.id), 'no echo to sender');
  // A late joiner receives the last poses in its welcome.
  const d = await client(port).join('gate');
  const welcome = d.inbox.find((m) => m.t === 'welcome');
  assert.deepEqual(welcome.peers.map((p) => p.id).sort(), [a.id, b.id].sort());
  for (const x of [a, b, c, d]) x.ws.close();
  await relay.close();
});

test('malformed, spoofed, stale, oversized and out-of-room messages are refused', async () => {
  const relay = startRelay({ port: 0 });
  const port = await relay.ready;
  const a = client(port);
  await a.open;
  a.send(P.move(1, kaminarimon)); // before join
  await a.wait((m) => m.t === 'error' && m.reason === 'invalid');
  a.send('{"v":9,"t":"join","ward":13106,"room":"x"}');
  await a.wait((m) => m.t === 'error' && m.reason === 'version');
  a.send('not json');
  await a.join('gate');
  const b = await client(port).join('gate');
  a.send(JSON.stringify({ v: 1, t: 'move', id: b.id, seq: 1, ...kaminarimon })); // spoofed ID
  a.send(P.move(5, kaminarimon));
  a.send(P.move(5, kaminarimon)); // duplicate
  a.send(P.move(3, kaminarimon)); // stale
  await sleep(150);
  assert.equal(b.inbox.filter((m) => m.t === 'move').length, 1);
  assert.equal(a.inbox.filter((m) => m.t === 'error').length, 6);
  a.send('x'.repeat(P.MAX_BYTES + 10)); // oversized frame closes the connection
  await b.wait((m) => m.t === 'leave' && m.id === a.id);
  assert.ok(relay.stats.rejected >= 6);
  b.ws.close();
  await relay.close();
});

test('updates are rate-limited per client', async () => {
  const relay = startRelay({ port: 0, moveRate: 10, moveBurst: 5 });
  const port = await relay.ready;
  const a = await client(port).join('gate');
  const b = await client(port).join('gate');
  for (let i = 1; i <= 60; i++) a.send(P.move(i, { ...kaminarimon, z: -34.9 - i * 0.01 }));
  await sleep(300);
  const got = b.inbox.filter((m) => m.t === 'move').length;
  assert.ok(got >= 5 && got <= 10, `forwarded ${got} of 60 burst moves`);
  assert.ok(relay.stats.dropped >= 50);
  a.ws.close();
  b.ws.close();
  await relay.close();
});

test('distant walkers get thinned moves, then the final pose; near walkers get every move', async () => {
  const relay = startRelay({ port: 0, moveRate: 100, moveBurst: 100, nearMetres: 60, farMs: 1000, presenceMs: 400 });
  const port = await relay.ready;
  const a = await client(port).join('walk');
  const near = await client(port).join('walk');
  const far = await client(port).join('walk');
  near.send(P.move(1, { ...kaminarimon, x: -20 }));
  far.send(P.move(1, { ...kaminarimon, x: 400 }));
  await sleep(100);
  for (let i = 1; i <= 20; i++) {
    a.send(P.move(i, { ...kaminarimon, z: -34.9 - i * 0.1 }));
    await sleep(20);
  }
  await near.wait((m) => m.t === 'move' && m.id === a.id && m.seq === 20);
  const nearSeqs = near.inbox.filter((m) => m.t === 'move' && m.id === a.id).map((m) => m.seq);
  assert.deepEqual(nearSeqs, [...Array(20).keys()].map((i) => i + 1), 'a near walker gets every move in order');
  const farFirst = far.inbox.filter((m) => m.t === 'move' && m.id === a.id).map((m) => m.seq);
  assert.deepEqual(farFirst, [1], 'a distant walker gets one move per second');
  const final = await far.wait((m) => m.t === 'move' && m.id === a.id && m.seq === 20, 2500);
  assert.equal(final.z, +(-34.9 - 2).toFixed(2), 'the final pose arrives with the next presence round');
  assert.ok(relay.stats.thinned >= 18);
  // Walking up to the group restores full-rate updates.
  far.send(P.move(2, { ...kaminarimon, x: -24 }));
  await sleep(100);
  far.inbox.length = 0;
  for (let i = 21; i <= 25; i++) a.send(P.move(i, kaminarimon));
  await far.wait((m) => m.t === 'move' && m.id === a.id && m.seq === 25);
  assert.equal(far.inbox.filter((m) => m.t === 'move' && m.id === a.id).length, 5);
  for (const c of [a, near, far]) c.ws.close();
  await relay.close();
});

test('interest management can be turned off', async () => {
  const relay = startRelay({ port: 0, moveRate: 100, moveBurst: 100, nearMetres: 0 });
  const port = await relay.ready;
  const a = await client(port).join('walk');
  const far = await client(port).join('walk');
  far.send(P.move(1, { ...kaminarimon, x: 900 }));
  await sleep(100);
  for (let i = 1; i <= 5; i++) a.send(P.move(i, kaminarimon));
  await far.wait((m) => m.t === 'move' && m.id === a.id && m.seq === 5);
  assert.equal(far.inbox.filter((m) => m.t === 'move').length, 5);
  assert.equal(relay.stats.thinned, 0);
  a.ws.close();
  far.ws.close();
  await relay.close();
});

test('abrupt disconnect, idle cleanup, full rooms and a clean rejoin', async () => {
  const relay = startRelay({ port: 0, idleMs: 300, presenceMs: 100 });
  const port = await relay.ready;
  const a = await client(port).join('gate');
  // A raw socket that completes the handshake, joins, then vanishes.
  const raw = net.connect(port, '127.0.0.1');
  await new Promise((r) => raw.on('connect', r));
  raw.write(
    'GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n',
  );
  const text = Buffer.from(P.join(13106, 'gate'));
  raw.write(Buffer.concat([Buffer.from([0x81, 0x80 | text.length, 0, 0, 0, 0]), text]));
  const ghost = await a.wait((m) => m.t === 'presence' && m.peers.length === 2);
  raw.destroy();
  await a.wait((m) => m.t === 'leave' && ghost.peers.includes(m.id) && m.id !== a.id);
  // A silent client is dropped after idleMs; a keepalive move keeps a alive.
  const quiet = await client(port).join('gate');
  for (let i = 1; i <= 6; i++) {
    a.send(P.move(i, kaminarimon));
    await sleep(100);
  }
  await a.wait((m) => m.t === 'leave' && m.id === quiet.id);
  assert.equal(a.closed, false);
  // Rejoin gets a fresh ID and sequence starts again.
  const again = await client(port).join('gate');
  assert.notEqual(again.id, quiet.id);
  again.send(P.move(1, kaminarimon));
  await a.wait((m) => m.t === 'move' && m.id === again.id && m.seq === 1);
  // Room capacity.
  const crowd = [];
  for (let i = 0; i < P.MAX_PEERS; i++) crowd.push(await client(port).join('busy'));
  const extra = client(port);
  await extra.open;
  extra.send(P.join(13106, 'busy'));
  await extra.wait((m) => m.t === 'error' && m.reason === 'full');
  for (const c of [a, again, ...crowd]) c.ws.close();
  await relay.close();
  assert.equal(relay.rooms.size, 0);
});

test('refuses to bind beyond loopback', () => {
  assert.throws(() => startRelay({ host: '0.0.0.0' }));
});
