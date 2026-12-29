// Run with: node --test simulation/residents.test.mjs
// Print the sample transcript with: node simulation/residents.test.mjs --transcript
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, LIMITS } from './residents.mjs';

// Fictional fixture near Nakamise (ward 13106 metres east, south).
function fixture(seed = 42) {
  const w = createWorld({ seed });
  w.add('tea-seller', { role: 'tea seller', x: -21.5, z: -112 });
  w.add('visitor', { role: 'visitor', x: -19.7, z: -112 });
  w.add('sweeper', { role: 'street sweeper', x: -41, z: -309 });
  return w;
}

function story(w) {
  // Encounter.
  const first = w.talk('tea-seller', 'visitor');
  // Apart: the visitor walks to Hōzōmon and sees something the seller cannot.
  w.move('visitor', -45, -310);
  w.advance(60);
  const kite = w.observe('A paper kite got caught on the Hōzōmon roof and a child cheered when it fell free.', { x: -44, z: -311 });
  w.advance(120);
  const beforeShare = { seller: w.recall('tea-seller', kite), visitor: w.recall('visitor', kite), sweeper: w.recall('sweeper', kite) };
  // Reunion: the visitor returns and explicitly shares the event.
  w.move('visitor', -19.7, -112);
  const reunion = w.talk('visitor', 'tea-seller', { share: [kite] });
  return { first, reunion, kite, beforeShare };
}

test('private events stay with witnesses until explicitly shared', () => {
  const w = fixture();
  const { kite, beforeShare } = story(w);
  assert.equal(beforeShare.seller, null);
  assert.equal(beforeShare.visitor.kind, 'saw');
  assert.equal(beforeShare.sweeper.kind, 'saw', 'the sweeper stood near Hōzōmon and also saw it');
  const heard = w.recall('tea-seller', kite);
  assert.equal(heard.kind, 'heard');
  assert.equal(heard.from, 'visitor');
});

test('a resident cannot share what it never saw', () => {
  const w = fixture();
  const secret = w.observe('A fictional busker tuned a shamisen behind the stalls.', { x: -21, z: -113 });
  w.move('sweeper', -22, -114);
  const before = w.transcript.length;
  w.talk('sweeper', 'tea-seller', { share: [secret] }); // sweeper was away and cannot tell it
  w.move('visitor', -40, -200);
  assert.equal(w.recall('sweeper', secret), null);
  assert.ok(w.transcript.slice(before).every((l) => !l.text.includes('shamisen') || l.who === 'tea-seller'));
});

test('memories expire and history stays bounded', () => {
  const w = fixture();
  const e = w.observe('A short fictional rain shower passed.', { x: -20, z: -112, ttl: 30 });
  assert.ok(w.recall('visitor', e));
  w.advance(31);
  assert.equal(w.recall('visitor', e), null);
  for (let i = 0; i < 100; i++) w.observe(`Fictional moment ${i}`, { x: -20, z: -112 });
  assert.equal(w.memorySize('visitor'), LIMITS.memory);
});

// The event is seen at 0 s with a 10 s life and told on the third line, at 6 s.
function toldShower() {
  const w = createWorld({ seed: 42 });
  w.add('witness', { role: 'visitor', x: 0, z: 0 });
  w.add('friend', { role: 'tea seller', x: 20, z: 0 });
  const event = w.observe('A short fictional rain shower passed.', { x: 0, z: 0, ttl: 10 });
  w.move('friend', 1, 0);
  const told = [];
  w.talk('witness', 'friend', {
    share: [event],
    walk: (turn) => {
      told.push([w.time, w.recall('friend', event)?.kind ?? null, w.memories('friend').length]);
      return turn;
    },
  });
  return { w, event, told };
}

test('telling an event keeps its original expiry', () => {
  const { w, event, told } = toldShower();
  // After each line: told by 9 s, and gone with the witness's own memory at 10 s.
  assert.deepEqual(told, [[3, null, 0], [6, null, 0], [9, 'heard', 1], [12, null, 0]]);
  assert.equal(w.recall('witness', event), null);
  // Neither side keeps the telling itself: only the three other lines are left.
  assert.equal(w.memorySize('witness') + w.memorySize('friend'), 3);
});

test('a heard event ends exactly at the original deadline', () => {
  const w = createWorld({ seed: 42 });
  w.add('witness', { role: 'visitor', x: 0, z: 0 });
  w.add('friend', { role: 'tea seller', x: 7, z: 0 });
  const event = w.observe('A fictional lantern was lit.', { x: 0, z: 0, ttl: 20 });
  w.move('friend', 1, 0);
  w.talk('witness', 'friend', { share: [event] }); // told at 6 s, over at 12 s
  w.advance(7.5);
  assert.equal(w.recall('friend', event).expires, 20);
  assert.deepEqual(w.memories('friend'), ['A fictional lantern was lit.']);
  w.advance(0.5); // 20 s
  assert.equal(w.recall('friend', event), null);
  assert.deepEqual(w.memories('friend'), []);
});

// The witness tells the friend, who tells the third resident, all in reach of
// one another only when they talk. The second talk starts at 12 s and its
// telling line is due at 18 s.
function relay(ttl) {
  const w = createWorld({ seed: 42 });
  w.add('witness', { role: 'visitor', x: 0, z: 0 });
  w.add('friend', { role: 'tea seller', x: 20, z: 0 });
  w.add('third', { role: 'street sweeper', x: 40, z: 0 });
  const event = w.observe('A fictional drum was heard.', { x: 0, z: 0, ttl });
  assert.equal(w.recall('friend', event), null);
  w.move('friend', 1, 0);
  w.talk('witness', 'friend', { share: [event] });
  const heard = w.recall('friend', event);
  w.move('third', 2, 0);
  let third = null;
  w.talk('friend', 'third', { share: [event], walk: (turn) => turn === 3 && (third = w.recall('third', event)) });
  return { w, event, heard, third, tellings: w.transcript.filter((l) => l.text.includes('drum')).length };
}

test('retelling a heard event adds no time', () => {
  const { w, event, heard, third, tellings } = relay(30);
  assert.equal(heard.kind, 'heard');
  assert.equal(third.kind, 'heard');
  assert.equal(third.from, 'friend');
  assert.equal(third.expires, 30);
  assert.equal(tellings, 2);
  assert.equal(w.time, 24);
  w.advance(6); // the original deadline
  for (const id of ['witness', 'friend', 'third']) {
    assert.equal(w.recall(id, event), null);
    assert.deepEqual(w.memories(id), []);
  }
});

test('a heard event cannot be retold at its original deadline', () => {
  const { w, event, heard, third, tellings } = relay(18);
  assert.equal(heard.kind, 'heard', 'still remembered when the second talk starts');
  assert.equal(third, null);
  assert.equal(w.recall('third', event), null);
  assert.equal(tellings, 1);
  // A second more and the telling line still passes it on.
  assert.equal(relay(19).tellings, 2);
});

test('conversations stop at the turn cap, out of range and when idle', () => {
  const w = fixture();
  assert.deepEqual(w.talk('tea-seller', 'visitor'), { turns: LIMITS.turns, reason: 'turn cap' });
  const far = w.talk('tea-seller', 'sweeper');
  assert.deepEqual(far, { turns: 0, reason: 'out of range' });
  const leaving = w.talk('tea-seller', 'visitor', { walk: (turn) => turn === 1 && w.move('visitor', -19.7, -120) });
  assert.deepEqual(leaving, { turns: 1, reason: 'out of range' });
  const quiet = createWorld({ seed: 1, limits: { turns: 20 } });
  quiet.add('a', { role: 'tea seller', x: 0, z: 0 });
  quiet.add('b', { role: 'visitor', x: 1, z: 0 });
  const r = quiet.talk('a', 'b');
  assert.equal(r.reason, 'idle');
  assert.ok(r.turns < 20);
});

test('fixed fixtures reproduce exactly and resets are independent', () => {
  const a = fixture(),
    b = fixture();
  story(a);
  story(b);
  assert.deepEqual(a.transcript, b.transcript);
  const fresh = fixture();
  assert.equal(fresh.transcript.length, 0);
  assert.equal(fresh.memorySize('tea-seller'), 0);
  story(fresh);
  assert.deepEqual(fresh.transcript, a.transcript, 'a reset world replays identically');
});

if (process.argv.includes('--transcript')) {
  const w = fixture();
  const { first, reunion } = story(w);
  for (const l of w.transcript) console.log(`${String(l.t).padStart(4)} s  ${l.who.padEnd(10)}  ${l.text}`);
  console.log(`\nEncounter: ${first.turns} turns (${first.reason}). Reunion: ${reunion.turns} turns (${reunion.reason}).`);
  for (const id of ['tea-seller', 'visitor', 'sweeper']) console.log(`${id}: ${w.memorySize(id)} memories`);
}
