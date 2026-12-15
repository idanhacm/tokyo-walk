// Run with: node --test simulation/shared-budget.test.mjs
// Print before and after tables with: node simulation/shared-budget.test.mjs --tables
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, scriptedProvider, runConversation } from './room-dialogue.mjs';
import { sharedBudget, BudgetSpent } from './shared-budget.mjs';

const stall = { x: -21.5, z: -112 }; // Nakamise, ward 13106 metres east and south
const spot = (i) => ({ x: -19 + (i % 4), z: -110 - Math.floor(i / 4) });
function nakamise(provider, id, { listeners = 1, limits } = {}) {
  const room = createRoom({ id, provider, limits });
  room.addResident('tea-seller', { role: 'tea seller', ...stall });
  room.addResident('regular', { role: 'regular customer', x: -20, z: -112 });
  for (let i = 0; i < listeners; i++) room.join(`${id}-v${i}`, spot(i));
  return room;
}
// A fake that really waits, so calls from two rooms overlap in time.
function delayedProvider(ms, options) {
  const inner = scriptedProvider(options);
  return {
    calls: inner.calls,
    async generate(request) {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return inner.generate(request);
    },
  };
}
const sources = (lines) => lines.map((l) => l.source);

test('two busy rooms racing for the last of three slots: exactly three calls reach the fake', async () => {
  const fake = delayedProvider(5);
  const budget = sharedBudget({ provider: fake, allowance: 3 });
  const a = nakamise(budget.provider, 'a');
  const b = nakamise(budget.provider, 'b');
  a.start('tea-seller', 'regular');
  b.start('tea-seller', 'regular');
  await Promise.all([a.step(), b.step()]); // two slots, in parallel
  assert.equal(budget.remaining, 1);
  const [la, lb] = await Promise.all([a.step(), b.step()]); // race for the last one
  assert.deepEqual(sources([la, lb]).sort(), ['model', 'script (failure)']);
  assert.equal(fake.calls.length, 3);
  assert.deepEqual(budget.counts, { attempted: 4, admitted: 3, denied: 1, failed: 0 });
  await Promise.all([a.step(), b.step()]);
  assert.equal(fake.calls.length, 3, 'no retries or hidden calls');
  assert.deepEqual(budget.counts, { attempted: 6, admitted: 3, denied: 3, failed: 0 });
});

test('a zero allowance never reaches the fake and every turn is scripted', async () => {
  const fake = scriptedProvider();
  const budget = sharedBudget({ provider: fake, allowance: 0 });
  const lines = await runConversation(nakamise(budget.provider, 'a'), 'tea-seller', 'regular');
  assert.deepEqual(sources(lines), Array(4).fill('script (failure)'));
  assert.equal(fake.calls.length, 0);
  assert.deepEqual(budget.counts, { attempted: 4, admitted: 0, denied: 4, failed: 0 });
  await assert.rejects(budget.provider.generate({}), BudgetSpent);
  assert.throws(() => sharedBudget({ provider: fake, allowance: -1 }), RangeError);
});

test('a rejected call spends its slot once and is not retried', async () => {
  const fake = scriptedProvider({ failOn: [2] });
  const budget = sharedBudget({ provider: fake, allowance: 3 });
  const lines = await runConversation(nakamise(budget.provider, 'a'), 'tea-seller', 'regular');
  assert.deepEqual(sources(lines), ['model', 'script (failure)', 'model', 'script (failure)']);
  assert.equal(fake.calls.length, 3);
  assert.deepEqual(budget.counts, { attempted: 4, admitted: 3, denied: 1, failed: 1 });
});

test('a room joining midway shares what is left; recreating a room does not reset it', async () => {
  const budget = sharedBudget({ provider: delayedProvider(1), allowance: 6 });
  await runConversation(nakamise(budget.provider, 'a'), 'tea-seller', 'regular');
  assert.equal(budget.remaining, 2);
  const late = await runConversation(nakamise(budget.provider, 'b'), 'tea-seller', 'regular');
  assert.deepEqual(sources(late), ['model', 'model', 'script (failure)', 'script (failure)']);
  const again = await runConversation(nakamise(budget.provider, 'a'), 'tea-seller', 'regular');
  assert.ok(again.every((l) => l.source === 'script (failure)'), 'a recreated room gets no fresh allowance');
  assert.equal(budget.counts.admitted, 6);
  const fresh = sharedBudget({ provider: scriptedProvider(), allowance: 6 });
  const reset = await runConversation(nakamise(fresh.provider, 'a'), 'tea-seller', 'regular');
  assert.ok(reset.every((l) => l.source === 'model'), 'only a fresh simulation resets the limit');
});

for (const listeners of [1, 2, 8]) {
  test(`${listeners} listener(s): one shared fallback line per denied turn, nothing crosses rooms`, async () => {
    const fake = scriptedProvider();
    const budget = sharedBudget({ provider: fake, allowance: 2 });
    const a = nakamise(budget.provider, 'a', { listeners });
    const b = nakamise(budget.provider, 'b', { listeners });
    const linesA = await runConversation(a, 'tea-seller', 'regular');
    const linesB = await runConversation(b, 'tea-seller', 'regular');
    assert.equal(budget.counts.denied, 6);
    assert.equal(fake.calls.length, 2);
    for (const [room, lines] of [[a, linesA], [b, linesB]]) {
      assert.equal(room.stats.calls, 4, 'each turn is dispatched once, whatever the audience');
      for (let i = 0; i < listeners; i++) {
        const inbox = room.inbox(`${room.id}-v${i}`);
        assert.deepEqual(inbox, lines, 'every listener hears the same lines once');
        assert.ok(inbox.every((l) => l.room === room.id));
      }
    }
    assert.equal(linesB.filter((l) => l.source === 'script (failure)').length, 4);
    for (const request of fake.calls) {
      assert.ok(!JSON.stringify(request).includes('-v'), 'the provider never sees listener IDs');
      assert.equal(request.room, 'a');
    }
  });
}

test('the room limit and turn cap still apply under a larger shared allowance', async () => {
  const budget = sharedBudget({ provider: scriptedProvider(), allowance: 10 });
  const room = nakamise(budget.provider, 'a', { limits: { budgetCalls: 2 } });
  const lines = await runConversation(room, 'tea-seller', 'regular');
  assert.equal(lines.length, 4);
  assert.equal(room.conversation, null);
  assert.deepEqual(sources(lines), ['model', 'model', 'script (budget)', 'script (budget)']);
  assert.deepEqual(budget.counts, { attempted: 2, admitted: 2, denied: 0, failed: 0 });
});

test('the wrapper keeps counters only', () => {
  const budget = sharedBudget({ provider: scriptedProvider(), allowance: 1 });
  assert.deepEqual(Object.keys(budget).sort(), ['allowance', 'counts', 'provider', 'remaining']);
  assert.ok(Object.values(budget.counts).every(Number.isInteger));
});

// Tables: 12 four-line conversations in each of two rooms, one listener each.
const RATES = { input: 1, cached: 0.25, output: 4 }; // hypothetical USD per million tokens
async function fixture(name, { rooms, conversations, listeners, allowance }) {
  const fake = scriptedProvider({ delayMs: 600 });
  const budget = allowance === undefined ? null : sharedBudget({ provider: fake, allowance });
  const list = [...Array(rooms).keys()].map((i) => nakamise(budget ? budget.provider : fake, `room${i}`, { listeners }));
  for (let c = 0; c < conversations; c++) for (const r of list) await runConversation(r, 'tea-seller', 'regular');
  const sum = (k) => list.reduce((n, r) => n + (Array.isArray(r.stats[k]) ? r.stats[k].reduce((a, b) => a + b, 0) : r.stats[k]), 0);
  const usd = ((sum('inputTokens') - sum('cachedTokens')) * RATES.input + sum('cachedTokens') * RATES.cached + sum('outputTokens') * RATES.output) / 1e6;
  return {
    fixture: name,
    allowance: allowance ?? 'per room only (40 each)',
    attempted: budget ? budget.counts.attempted : sum('calls'),
    admitted: fake.calls.length,
    denied: budget ? budget.counts.denied : 0,
    fallbackLines: sum('fallbacks'),
    simulatedLatencyS: (sum('latencyMs') / 1000).toFixed(1),
    tokens: sum('inputTokens') + sum('outputTokens'),
    hypotheticalUsd: usd.toFixed(4),
  };
}

if (process.argv.includes('--tables')) {
  const busy = { rooms: 2, conversations: 12, listeners: 8 };
  const quiet = { rooms: 2, conversations: 3, listeners: 1 };
  console.log('Two Taitō rooms, scripted fake at 600 ms per line, room limit 40 calls:');
  console.table([
    await fixture('quiet, before', quiet),
    await fixture('quiet, shared 40', { ...quiet, allowance: 40 }),
    await fixture('busy, before', busy),
    await fixture('busy, shared 40', { ...busy, allowance: 40 }),
  ]);
}
