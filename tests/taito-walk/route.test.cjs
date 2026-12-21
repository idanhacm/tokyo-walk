const test = require('node:test');
const assert = require('node:assert/strict');
const { points, pose, track } = require('./route.cjs');
const { instrument } = require('./instrument.cjs');
test('12 cameras and a ten-minute path with no jumps or shortcuts', () => {
  const route = track(points);
  const names = points.map((p) => p.name).filter(Boolean);
  assert.equal(names.length, 12);
  assert.equal(new Set(names).size, 12);
  assert.equal(route.at(-1).at, 600);
  assert.equal(route.at(-1).name, 'sensoji');
  let last = pose(route, 0);
  for (let k = 1; k <= 36000; k++) {
    const v = pose(route, k / 60);
    assert.ok(Math.hypot(v.x - last.x, v.z - last.z) < 2.64 / 60);
    assert.ok(Math.abs(Math.sin((v.yaw - last.yaw) / 2)) < .07);
    last = v;
  }
  for (const v of route) {
    const at = pose(route, v.at);
    assert.ok(Math.hypot(v.x - at.x, v.z - at.z) < 1e-6);
  }
});
test('instrument only the private copy and fail closed if the entry changes', () => {
  assert.throws(() => instrument(''), /one game entry/);
  assert.throws(() => instrument('start().catch(start().catch('), /one game entry/);
  const source = 'start().catch(console.error)';
  const result = instrument(source);
  assert.ok(result.endsWith(source));
  assert.doesNotThrow(() => new Function(result));
});
