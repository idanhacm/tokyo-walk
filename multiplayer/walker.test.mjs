// Run with: node --test multiplayer/walker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteWalker, wrap, DELAY, MAX_DELAY } from './walker.mjs';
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

// A walker heading east at 1.4 m/s, sampled every `gap` seconds, with the
// samples arriving on time. Returns the displayed frames at 60 fps.
function straight(gap, seconds, walker = new RemoteWalker()) {
  const frames = [];
  let next = 0;
  for (let now = 0; now <= seconds; now += 1 / 60) {
    while (next * gap <= now) walker.push({ t: next * gap, x: next++ * gap * 1.4, z: 0, yaw: Math.PI / 2 });
    frames.push({ now, ...walker.update(now), delay: walker.delay });
  }
  return frames;
}

test('a distant walker sampled once a second glides instead of halting and lurching', () => {
  const frames = straight(1, 20).filter((f) => f.now > 8);
  const steps = frames.slice(1).map((f, i) => f.x - frames[i].x);
  const stalled = steps.filter((d) => d < 0.002).length;
  assert.equal(stalled, 0, `${stalled} of ${steps.length} frames stood still mid-walk`);
  assert.ok(Math.max(...steps) < 0.05, `largest step ${Math.max(...steps).toFixed(3)} m in one frame`);
  assert.ok(frames.every((f) => f.state === 'walk'), 'the legs keep walking');
  assert.ok(Math.abs(frames.at(-1).delay - 1.25) < 0.01, `playback delay ${frames.at(-1).delay}`);
});

test('a near walker keeps the short delay; pauses do not lengthen it', () => {
  assert.ok(straight(0.1, 5).every((f) => f.delay === DELAY));
  // Two bursts of 10 Hz movement separated by an 8 s pause.
  const w = new RemoteWalker();
  for (let now = 0, t = 0; now <= 14; now += 1 / 60) {
    while (t <= now && (t < 3 || t > 11)) w.push({ t, x: t, z: 0, yaw: 0 }), (t = +(t + 0.1).toFixed(1));
    if (t >= 3 && t <= 11 && now > 11) t = 11.1;
    w.update(now);
    assert.ok(w.delay <= DELAY + 1e-9, `delay grew to ${w.delay} at ${now.toFixed(2)} s`);
  }
});

test('the playback clock never runs backward while the delay changes', () => {
  // 10 Hz for 4 s (a near walker), then 1 Hz (it moved away), then 10 Hz again.
  const times = [];
  for (let t = 0; t < 4; t += 0.1) times.push(+t.toFixed(1));
  for (let t = 4; t < 14; t += 1) times.push(t);
  for (let t = 14; t <= 18; t += 0.1) times.push(+t.toFixed(1));
  const w = new RemoteWalker();
  let next = 0,
    shown = -Infinity,
    most = 0;
  for (let now = 0; now <= 18; now += 1 / 60) {
    while (next < times.length && times[next] <= now) w.push({ t: times[next], x: times[next++] * 1.4, z: 0, yaw: Math.PI / 2 });
    w.update(now);
    assert.ok(now - w.delay >= shown - 1e-9, `playback rewound at ${now.toFixed(2)} s`);
    shown = now - w.delay;
    most = Math.max(most, w.delay);
  }
  assert.ok(most > 1 && most <= MAX_DELAY, `largest delay ${most}`);
  assert.ok(w.delay < 0.2, `the delay shrinks again once samples are frequent (${w.delay})`);
});
