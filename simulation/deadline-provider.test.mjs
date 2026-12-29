// Run with: node --test simulation/deadline-provider.test.mjs
// Print before and after tables with: node simulation/deadline-provider.test.mjs --tables
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, ROOM_LIMITS, scriptedProvider, runConversation } from './room-dialogue.mjs';
import { sharedBudget } from './shared-budget.mjs';
import { deadlineProvider } from './deadline-provider.mjs';

const LIMIT = ROOM_LIMITS.timeoutMs;
// Lets every promise callback that is already due run. No time passes.
const flush = () => new Promise((resolve) => setImmediate(resolve));

// A clock that moves only when told to, running timers in order of time.
function fakeClock() {
  let now = 0,
    next = 1;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout(run, ms) {
      timers.set(next, { at: now + ms, run });
      return next++;
    },
    clearTimeout: (id) => timers.delete(id),
    get size() {
      return timers.size;
    },
    async advance(ms) {
      const end = now + ms;
      await flush();
      for (;;) {
        const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].run();
        await flush();
      }
      now = end;
    },
  };
}

// A fake whose replies are settled by the test. It claims to be instant.
const reply = (text = 'fictional line') => ({ text, inputTokens: 300, cachedTokens: 0, outputTokens: 12, ms: 0 });
function heldProvider({ cooperative = false } = {}) {
  const calls = [];
  return {
    calls,
    generate({ signal }) {
      return new Promise((resolve, reject) => {
        const call = { resolve, reject, signal };
        calls.push(call);
        if (cooperative) signal.addEventListener('abort', () => reject(signal.reason));
      });
    },
  };
}

function setup({ fake = heldProvider(), listeners = 1, allowance = 10, deadlineMs } = {}) {
  const clock = fakeClock();
  const deadline = deadlineProvider({ provider: fake, clock, deadlineMs });
  const budget = sharedBudget({ provider: deadline.provider, allowance });
  return { fake, clock, deadline, budget, room: stall(budget.provider, 'a', listeners) };
}
function stall(provider, id, listeners = 1) {
  const room = createRoom({ id, provider });
  room.addResident('tea-seller', { role: 'tea seller', x: -21.5, z: -112 });
  room.addResident('regular', { role: 'regular customer', x: -20, z: -112 });
  for (let i = 0; i < listeners; i++) room.join(`${id}-v${i}`, { x: -19 + (i % 4), z: -110 });
  return room;
}
const heard = (room, id, n) => Array.from({ length: n }, (_, i) => room.inbox(`${id}-v${i}`).length);
async function begin(room) {
  room.start('tea-seller', 'regular');
  const turn = { done: false };
  turn.line = room.step().then((line) => ((turn.done = true), line));
  await flush();
  return turn;
}
const idle = ({ clock, deadline }) => {
  assert.equal(clock.size, 0, 'no timer is left on the clock');
  assert.equal(deadline.pendingTimers, 0);
};

test('without a deadline a silent provider leaves the turn pending', async () => {
  const fake = heldProvider();
  const room = stall(sharedBudget({ provider: fake, allowance: 1 }).provider, 'a');
  const turn = await begin(room);
  await flush();
  assert.equal(turn.done, false);
  assert.equal(room.stats.timeouts, 0);
  fake.calls[0].resolve(reply());
  await turn.line;
});

test('an immediate reply is delivered and leaves no timer', async () => {
  const s = setup({ fake: scriptedProvider() });
  const turn = await begin(s.room);
  assert.equal((await turn.line).source, 'model');
  assert.deepEqual(s.room.stats.latencyMs, [0], 'the clock is used, not the 400 ms the fake reports');
  assert.deepEqual(s.deadline.counts, { started: 1, replied: 1, failed: 0, timedOut: 0 });
  assert.equal(s.deadline.inFlight, 0);
  idle(s);
});

test('a reply just before the limit counts; at the limit it is late', async () => {
  const early = setup();
  const a = await begin(early.room);
  await early.clock.advance(LIMIT - 1);
  early.fake.calls[0].resolve(reply());
  assert.equal((await a.line).text, 'fictional line');
  assert.deepEqual(early.room.stats.latencyMs, [LIMIT - 1]);
  idle(early);

  // The reply and the timer are due at the same moment, in either order.
  for (const replyFirst of [true, false]) {
    const s = setup();
    const answer = () => s.fake.calls[0].resolve(reply());
    if (replyFirst) s.clock.setTimeout(answer, LIMIT);
    const turn = await begin(s.room);
    if (!replyFirst) s.clock.setTimeout(answer, LIMIT);
    await s.clock.advance(LIMIT - 1);
    assert.equal(turn.done, false);
    await s.clock.advance(1);
    assert.equal(await turn.line, null);
    assert.equal(s.room.stats.timeouts, 1);
    assert.deepEqual(s.deadline.counts, { started: 1, replied: 0, failed: 0, timedOut: 1 });
    idle(s);
  }
});

for (const n of [1, 2, 8])
  test(`a reply that never comes ends the talk at the deadline with ${n} listeners`, async () => {
    const s = setup({ listeners: n });
    const talk = await begin(s.room);
    const conversation = s.room.conversation;
    await s.clock.advance(LIMIT);
    assert.equal(talk.done, true);
    assert.equal(await talk.line, null);
    assert.equal(conversation.ended, 'timeout');
    assert.equal(s.room.conversation, null);
    assert.equal(s.room.stats.timeouts, 1);
    assert.equal(s.room.stats.calls, 1, 'one call of the room budget');
    assert.deepEqual(s.budget.counts, { attempted: 1, admitted: 1, denied: 0, failed: 0 });
    assert.equal(s.fake.calls.length, 1, 'no retry');
    assert.deepEqual(heard(s.room, 'a', n), Array(n).fill(0));
    assert.equal(s.fake.calls[0].signal.aborted, true);
    assert.equal(s.deadline.inFlight, 1, 'a fake that ignores the signal is still working');
    idle(s);
  });

for (const late of ['resolve', 'reject'])
  test(`a late ${late} changes nothing in the next talk`, async () => {
    const s = setup({ listeners: 2 });
    const first = await begin(s.room);
    await s.clock.advance(LIMIT);
    await first.line;
    const second = await begin(s.room);
    const conversation = s.room.conversation;
    const before = structuredClone([s.room.stats, s.budget.counts, s.deadline.counts, s.room.log]);
    s.fake.calls[0][late](late === 'resolve' ? reply('too late') : new Error('too late'));
    await flush();
    assert.deepEqual([s.room.stats, s.budget.counts, s.deadline.counts, s.room.log], before);
    assert.equal(s.room.conversation, conversation);
    assert.equal(s.deadline.inFlight, 1, 'only the new call is left');
    assert.equal(s.clock.size, 1, "the new call's timer is untouched");
    s.fake.calls[1].resolve(reply('on time'));
    assert.equal((await second.line).text, 'on time');
    assert.deepEqual(heard(s.room, 'a', 2), [1, 1]);
    assert.equal(s.deadline.inFlight, 0);
    idle(s);
  });

test('a cooperative provider stops at the deadline', async () => {
  const s = setup({ fake: heldProvider({ cooperative: true }) });
  const turn = await begin(s.room);
  await s.clock.advance(LIMIT);
  assert.equal(await turn.line, null);
  assert.equal(s.deadline.inFlight, 0);
  assert.deepEqual(s.deadline.counts, { started: 1, replied: 0, failed: 0, timedOut: 1 });
  assert.equal(s.budget.counts.failed, 0, 'its rejection does not reach the allowance');
  idle(s);
});

test('a second room is unaffected by one that waits', async () => {
  const slow = setup();
  const other = stall(sharedBudget({ provider: scriptedProvider(), allowance: 4 }).provider, 'b', 2);
  const waiting = await begin(slow.room);
  const lines = await runConversation(other, 'tea-seller', 'regular');
  assert.equal(lines.length, 4);
  assert.equal(waiting.done, false);
  await slow.clock.advance(LIMIT);
  await waiting.line;
  assert.deepEqual(heard(other, 'b', 2), [4, 4]);
  assert.equal(other.stats.timeouts, 0);
});

test('two rooms sharing one deadline and allowance keep their own turns', async () => {
  const s = setup();
  const b = stall(s.budget.provider, 'b');
  const first = await begin(s.room);
  await s.clock.advance(1000);
  const second = await begin(b);
  s.fake.calls[1].resolve(reply('from b'));
  assert.equal((await second.line).text, 'from b');
  await s.clock.advance(LIMIT - 1000);
  assert.equal(await first.line, null);
  assert.equal(b.conversation.ended, null);
  assert.deepEqual(s.budget.counts, { attempted: 2, admitted: 2, denied: 0, failed: 0 });
  idle(s);
});

test('a rejection or a throw before the deadline keeps the scripted line', async () => {
  const thrower = { generate() { throw new Error('fictional fault'); } };
  for (const fake of [scriptedProvider({ failOn: [1] }), thrower]) {
    const s = setup({ fake });
    const line = await (await begin(s.room)).line;
    assert.equal(line.source, 'script (failure)');
    assert.equal(s.room.stats.timeouts, 0);
    assert.deepEqual(s.budget.counts, { attempted: 1, admitted: 1, denied: 0, failed: 1 });
    assert.deepEqual(s.deadline.counts, { started: 1, replied: 0, failed: 1, timedOut: 0 });
    idle(s);
  }
});

test('a denied call starts no timer', async () => {
  const s = setup({ allowance: 0 });
  const line = await (await begin(s.room)).line;
  assert.equal(line.source, 'script (failure)');
  assert.equal(s.deadline.counts.started, 0);
  idle(s);
});

test('a deadline shorter than the room limit still ends the talk', async () => {
  const s = setup({ deadlineMs: 100 });
  const turn = await begin(s.room);
  await s.clock.advance(100);
  assert.equal(await turn.line, null);
  assert.equal(s.room.stats.timeouts, 1);
  for (const deadlineMs of [0, -1, NaN, Infinity, 2 ** 31])
    assert.throws(() => deadlineProvider({ provider: s.fake, deadlineMs }), RangeError);
});

test('the real clock works without injection', async () => {
  const fake = heldProvider();
  const deadline = deadlineProvider({ provider: fake, deadlineMs: 20 });
  const room = stall(deadline.provider, 'a');
  assert.equal(await (await begin(room)).line, null);
  assert.equal(room.stats.timeouts, 1);
  assert.equal(deadline.pendingTimers, 0);
});

if (process.argv.includes('--tables')) {
  console.log('| Provider | Deadline | Listeners | Turn after 3,000 ms | Turn ended at | Calls | Delivered | Fallbacks | Timeouts | Timers left | In flight |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const [name, make] of [
    ['silent', () => heldProvider()],
    ['silent, stops when told', () => heldProvider({ cooperative: true })],
    ['fails at once', () => scriptedProvider({ failOn: [1] })],
    ['replies at once', () => scriptedProvider()],
  ])
    for (const guarded of [false, true])
      for (const n of name === 'silent' ? [1, 2, 8] : [1]) {
        const s = setup({ fake: make(), listeners: n });
        const room = guarded ? s.room : stall(sharedBudget({ provider: name === 'silent, stops when told' ? heldProvider() : s.fake, allowance: 10 }).provider, 'a', n);
        const turn = await begin(room);
        let ended = turn.done ? 0 : null;
        for (let ms = 100; ms <= 3000; ms += 100) {
          await s.clock.advance(100);
          if (turn.done) ended ??= ms;
        }
        const delivered = heard(room, 'a', n).reduce((a, b) => a + b, 0);
        console.log(
          `| ${name} | ${guarded ? LIMIT + ' ms' : 'none'} | ${n} | ${turn.done ? 'ended' : 'pending'} | ${ended === null ? '-' : ended + ' ms'} | ${room.stats.calls} | ` +
            `${delivered} | ${room.stats.fallbacks} | ${room.stats.timeouts} | ${s.clock.size} | ${guarded ? s.deadline.inFlight : turn.done ? 0 : 1} |`,
        );
      }
}
