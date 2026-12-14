// Run with: node --test multiplayer/protocol.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from './protocol.mjs';

const TAITO = 13106;
// Spawn and second stop from wards/taito/scene.js (metres east, south; yaw clockwise from north).
const kaminarimon = { x: -25.61, z: -34.9, yaw: 0.076, pitch: 0.197 };
const nakamise = { x: -24.3 - (-112 + 52) * 0.076, z: -112, yaw: 0.076, pitch: 0.05 };

test('join and welcome round-trip without identities', () => {
  const j = P.decode(P.join(TAITO, 'kaminarimon-1'));
  assert.deepEqual(j, { ok: true, msg: { v: 1, t: 'join', ward: TAITO, room: 'kaminarimon-1' } });
  const w = P.decode(P.welcome(TAITO, 'kaminarimon-1', 'p2', [{ id: 'p1', seq: 4, pose: P.quantize(kaminarimon) }]));
  assert.equal(w.ok, true);
  assert.equal(w.msg.peers[0].pose.x, -25.61);
});

test('Kaminarimon and Nakamise poses round-trip at wire precision', () => {
  for (const pose of [kaminarimon, nakamise]) {
    const { ok, msg } = P.decode(P.move(7, pose, 'p1'));
    assert.equal(ok, true);
    assert.ok(Math.abs(msg.x - pose.x) <= 0.005);
    assert.ok(Math.abs(msg.z - pose.z) <= 0.005);
    assert.ok(Math.abs(msg.yaw - pose.yaw) <= 0.0005);
    assert.ok(Math.abs(msg.pitch - pose.pitch) <= 0.0005);
  }
  assert.equal(P.decode(P.move(1, nakamise)).msg.x, -19.74);
});

test('a movement message is small', () => {
  const bytes = Buffer.byteLength(P.move(123456, { x: -1979.123, z: 1482.456, yaw: -2.0312, pitch: 0.11 }, 'p3k9'));
  assert.ok(bytes <= 96, `move is ${bytes} bytes`);
  console.log(`# relayed move: ${bytes} bytes`);
});

test('yaw wraps so equivalent headings encode the same', () => {
  const a = P.quantize({ x: 0, z: 0, yaw: -0.1 });
  const b = P.quantize({ x: 0, z: 0, yaw: 2 * Math.PI - 0.1 });
  assert.equal(a.yaw, b.yaw);
  assert.equal(P.decode(P.move(1, { x: 0, z: 0, yaw: Math.PI })).ok, true);
});

test('unknown versions, types, oversize and invalid numbers are rejected', () => {
  const reason = (obj) => P.decode(typeof obj === 'string' ? obj : JSON.stringify(obj)).reason;
  assert.equal(reason({ v: 2, t: 'move', seq: 1, x: 0, z: 0, yaw: 0, pitch: 0 }), 'version');
  assert.equal(reason({ v: 1, t: 'chat', text: 'hi' }), 'type');
  assert.equal(reason('{"v":1,'), 'json');
  assert.equal(reason('x'.repeat(P.MAX_BYTES + 1)), 'size');
  for (const bad of [
    { x: 1e9 },
    { x: '1' },
    { yaw: 7 },
    { pitch: 2 },
    { seq: -1 },
    { seq: 1.5 },
    { seq: 2 ** 31 },
    { name: 'someone' },
  ])
    assert.equal(reason({ v: 1, t: 'move', seq: 1, x: 0, z: 0, yaw: 0, pitch: 0, ...bad }), 'invalid', JSON.stringify(bad));
  // JSON cannot carry NaN or Infinity; they arrive as null and are rejected.
  assert.equal(reason('{"v":1,"t":"move","seq":1,"x":null,"z":0,"yaw":0,"pitch":0}'), 'invalid');
  assert.throws(() => P.move(1, { x: NaN, z: 0, yaw: 0 }));
  assert.equal(reason({ v: 1, t: 'join', ward: 99999, room: 'a' }), 'invalid');
  assert.equal(reason({ v: 1, t: 'join', ward: TAITO, room: 'Has Spaces' }), 'invalid');
});

test('two peers converge on the last valid pose despite duplicates and reordering', () => {
  const samples = [
    P.move(1, kaminarimon, 'p1'),
    P.move(2, { ...kaminarimon, z: -60 }, 'p1'),
    P.move(3, { ...kaminarimon, z: -90 }, 'p1'),
    P.move(4, nakamise, 'p1'),
  ].map((t) => P.decode(t).msg);
  const a = new P.Peers(),
    b = new P.Peers();
  for (const m of samples) a.apply(m);
  for (const m of [samples[0], samples[3], samples[2], samples[3], samples[1], samples[0]]) b.apply(m);
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.deepEqual(b.pose('p1'), P.quantize(nakamise));
  // Leaving and rejoining: the relay assigns a new ID and the sequence starts again.
  b.apply(P.decode(P.leave('p1')).msg);
  assert.equal(b.pose('p1'), null);
  b.apply(P.decode(P.move(1, kaminarimon, 'p4')).msg);
  assert.deepEqual(b.pose('p4'), P.quantize(kaminarimon));
  // Presence drops peers the relay no longer lists.
  a.apply(P.decode(P.presence([])).msg);
  assert.deepEqual(a.snapshot(), {});
});
