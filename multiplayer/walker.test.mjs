// Run with: node --test multiplayer/walker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteWalker, wrap, DELAY } from './walker.mjs';
import { recording } from '../tests/remote-walker/recording.mjs';

// Replays the recording at 60 fps, delivering samples when they arrive.
function replay(walker, { deliveries }, until) {
  const frames = [];
  let next = 0,
    stale = 0;
  for (let now = 0; now <= until; now += 1 / 60) {
    while (next < deliveries.length && deliveries[next].arrive <= now)
      if (!walker.push(deliveries[next++].pose)) stale++;
    const s = walker.update(now);
    if (s) frames.push({ now, ...s });
  }
  return { frames, stale };
}

const rec = recording();
const end = rec.poses[rec.poses.length - 1].t + 1;

test('replay is deterministic', () => {
  const a = replay(new RemoteWalker(), rec, end).frames;
  const b = replay(new RemoteWalker(), recording(), end).frames;
  assert.deepEqual(a, b);
});

test('late and duplicate samples are ignored', () => {
  const { stale } = replay(new RemoteWalker(), rec, end);
  assert.ok(stale > 0, 'the recording includes stale deliveries');
});

test('movement is smooth while walking and never crosses buildings on travel', () => {
  const { frames } = replay(new RemoteWalker(), rec, end);
  let snaps = 0;
  for (let i = 1; i < frames.length; i++) {
    const d = Math.hypot(frames[i].x - frames[i - 1].x, frames[i].z - frames[i - 1].z);
    if (d > 5) {
      snaps++;
      // The only jump is the map travel, straight to the new spot.
      assert.ok(Math.abs(frames[i].z - -112) < 0.5, `unexpected jump at ${frames[i].now}`);
      continue;
    }
    assert.ok(d < 0.06, `step of ${d.toFixed(3)} m at ${frames[i].now.toFixed(2)} s`);
  }
  assert.equal(snaps, 1);
});

test('turning crosses the ±π seam the short way', () => {
  const { frames } = replay(new RemoteWalker(), rec, end);
  for (let i = 1; i < frames.length; i++) {
    if (Math.hypot(frames[i].x - frames[i - 1].x, frames[i].z - frames[i - 1].z) > 5) continue; // map travel
    const turn = Math.abs(wrap(frames[i].yaw - frames[i - 1].yaw));
    assert.ok(turn < 0.2, `yaw jumped ${turn.toFixed(3)} rad at ${frames[i].now.toFixed(2)} s`);
  }
  const seam = frames.filter((f) => Math.abs(f.yaw) > 3.1);
  assert.ok(seam.length > 0, 'the walker passes through yaw ±π');
});

test('no drift during a long pause and idle eases into walking', () => {
  const { frames } = replay(new RemoteWalker(), rec, end);
  const gap = rec.poses.findIndex((p, i) => i && p.t - rec.poses[i - 1].t > 10);
  const pauseStart = rec.poses[gap - 1].t + DELAY + 0.5;
  const paused = frames.filter((f) => f.now > pauseStart && f.now < pauseStart + 19);
  assert.ok(paused.length > 1000);
  for (const f of paused) {
    assert.equal(f.x, paused[0].x);
    assert.equal(f.z, paused[0].z);
    assert.equal(f.state, 'idle');
  }
  for (let i = 1; i < frames.length; i++)
    assert.ok(Math.abs(frames[i].motion - frames[i - 1].motion) < 0.2, `gait weight jumped at ${frames[i].now}`);
});
