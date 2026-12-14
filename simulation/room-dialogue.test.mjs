// Run with: node --test simulation/room-dialogue.test.mjs
// Print latency, call and budget tables with: node simulation/room-dialogue.test.mjs --tables
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, scriptedProvider, runConversation, ROOM_LIMITS } from './room-dialogue.mjs';

const stall = { x: -21.5, z: -112 }; // Nakamise, ward 13106 metres east and south
function nakamise(provider, id = 'nakamise', limits) {
  const room = createRoom({ id, provider, limits });
  room.addResident('tea-seller', { role: 'tea seller', ...stall });
  room.addResident('regular', { role: 'regular customer', x: -20, z: -112 });
  return room;
}
const spot = (i) => ({ x: -19 + (i % 4), z: -110 - Math.floor(i / 4) });

test('nearby viewers share identical ordered lines; another room hears nothing', async () => {
  const provider = scriptedProvider();
  const a = nakamise(provider);
  const other = nakamise(provider, 'kappabashi');
  a.join('v1', spot(0));
  a.join('v2', spot(1));
  other.join('v3', spot(0));
  await runConversation(a, 'tea-seller', 'regular');
  assert.equal(a.inbox('v1').length, ROOM_LIMITS.turns);
  assert.deepEqual(a.inbox('v1'), a.inbox('v2'));
  assert.deepEqual(a.inbox('v1').map((l) => l.turn), [0, 1, 2, 3]);
  assert.equal(other.inbox('v3').length, 0);
});

test('a midway joiner gets later lines only and cannot start a second conversation', async () => {
  const room = nakamise(scriptedProvider());
  room.join('v1', spot(0));
  room.start('tea-seller', 'regular');
  await room.step();
  await room.step();
  room.join('late', spot(1));
  assert.equal(room.start('regular', 'tea-seller'), false);
  while (room.conversation) await room.step();
  assert.deepEqual(room.inbox('late').map((l) => l.turn), [2, 3]);
});

test('one generated response per turn for 1, 2 and 8 spectators', async () => {
  for (const n of [1, 2, 8]) {
    const provider = scriptedProvider();
    const room = nakamise(provider);
    for (let i = 0; i < n; i++) room.join(`v${i}`, spot(i));
    const lines = await runConversation(room, 'tea-seller', 'regular');
    assert.equal(provider.calls.length, lines.length, `${n} spectators`);
    assert.equal(lines.length, ROOM_LIMITS.turns);
  }
});

test('stops at the room limit, on timeout and when the last listener leaves', async () => {
  const capped = nakamise(scriptedProvider(), 'r', { budgetCalls: 2 });
  capped.join('v', spot(0));
  const lines = await runConversation(capped, 'tea-seller', 'regular');
  assert.deepEqual(lines.map((l) => l.source), ['model', 'model', 'script (budget)', 'script (budget)']);
  assert.equal(capped.stats.calls, 2);

  const slow = nakamise(scriptedProvider({ slowOn: [2] }));
  slow.join('v', spot(0));
  slow.start('tea-seller', 'regular');
  while (slow.conversation) await slow.step();
  assert.equal(slow.log.length, 1);
  assert.equal(slow.stats.timeouts, 1);

  const leaving = nakamise(scriptedProvider());
  leaving.join('v', spot(0));
  leaving.start('tea-seller', 'regular');
  await leaving.step();
  leaving.move('v', { x: -60, z: -200 }); // walks out of earshot
  const c = leaving.conversation;
  assert.equal(await leaving.step(), null);
  assert.equal(c.ended, 'no listeners');
  assert.equal(leaving.stats.calls, 1);
});

test('a provider failure falls back to a scripted line and the talk continues', async () => {
  const room = nakamise(scriptedProvider({ failOn: [2] }));
  room.join('v', spot(0));
  const lines = await runConversation(room, 'tea-seller', 'regular');
  assert.deepEqual(lines.map((l) => l.source), ['model', 'script (failure)', 'model', 'model']);
});

test('the provider never receives viewer identities', async () => {
  const provider = scriptedProvider();
  const room = nakamise(provider);
  room.join('viewer-secret-id', spot(0));
  await runConversation(room, 'tea-seller', 'regular');
  assert.ok(!JSON.stringify(provider.calls).includes('viewer-secret-id'));
});

// --- Tables ------------------------------------------------------------------
// Hypothetical USD per million tokens, matching tools/resident_budget.py.
const RATES = { input: 1, cached: 0.25, output: 4 };
const usd = (s) =>
  ((s.inputTokens - s.cachedTokens) * RATES.input + s.cachedTokens * RATES.cached + s.outputTokens * RATES.output) / 1e6;

async function session(name, spectators, conversations) {
  const provider = scriptedProvider({ delayMs: 600 });
  const room = nakamise(provider, name, { budgetCalls: 1000 });
  for (let i = 0; i < spectators; i++) room.join(`v${i}`, spot(i));
  for (let i = 0; i < conversations; i++) await runConversation(room, 'tea-seller', 'regular');
  const delivered = [...Array(spectators).keys()].reduce((n, i) => n + room.inbox(`v${i}`).length, 0);
  return { name, spectators, conversations, calls: room.stats.calls, delivered, usd: usd(room.stats), perSpectator: usd(room.stats) / spectators };
}

if (process.argv.includes('--tables')) {
  const rows = [];
  for (const n of [1, 2, 8]) rows.push(await session(`${n} spectator${n > 1 ? 's' : ''}`, n, 1));
  console.log('One conversation, scripted provider at 600 ms per line:');
  console.table(rows.map(({ spectators, calls, delivered }) => ({ spectators, providerCalls: calls, linesDelivered: delivered, wallTimeS: (calls * 0.6).toFixed(1) })));
  const quiet = await session('Quiet hour (1 listener, 1 talk per 5 min)', 1, 12);
  const busy = await session('Busy hour (8 listeners, 1 talk per min)', 8, 60);
  console.log('Budget for one room-hour:');
  console.table([quiet, busy].map((r) => ({ session: r.name, calls: r.calls, usdRoomHour: r.usd.toFixed(4), usdPerListener: r.perSpectator.toFixed(4) })));
}
