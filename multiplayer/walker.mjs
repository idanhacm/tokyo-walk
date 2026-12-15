// Smooth display of a remote walker from uneven pose samples.
// Pure motion logic plus an optional figure built with an injected Three.js
// module, so it stays independent of transport and of the main game.
//
// Samples are { t, x, z, yaw }: seconds, metres east and south of the ward
// origin, and clockwise yaw from north in radians (as in multiplayer/PROTOCOL.md).

export const DELAY = 0.15; // seconds behind the newest sample, to absorb jitter
// A relay sends distant walkers about one move a second. Playback then runs
// further behind (1.25 × the usual gap between samples, up to MAX_DELAY) so
// the walker glides between sparse samples instead of halting and lurching.
// Gaps longer than MAX_DELAY are pauses, not a slower rate, and are ignored.
export const MAX_DELAY = 1.5;
const GAPS = 5; // recent sample gaps considered
export const TELEPORT_METRES = 12; // a jump larger than this is map travel
export const TELEPORT_SPEED = 12; // metres per second no walker reaches on foot
export const STRIDE = 1.4; // metres per full gait cycle (two steps)
const BUFFER = 32;

export function wrap(a) {
  a %= 2 * Math.PI;
  if (a <= -Math.PI) a += 2 * Math.PI;
  if (a > Math.PI) a -= 2 * Math.PI;
  return a;
}
const lerp = (a, b, k) => a + (b - a) * k;
const lerpAngle = (a, b, k) => wrap(a + wrap(b - a) * k);
const approach = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
// Like approach, but lands exactly once within 1 mm so a paused walker is still.
const settle = (from, to, rate, dt) => (Math.abs(to - from) < 0.001 ? to : approach(from, to, rate, dt));

export class RemoteWalker {
  constructor() {
    this.samples = [];
    this.phase = 0; // gait cycle position in [0, 1)
    this.motion = 0; // 0 idle, 1 full walk; eased so idle -> walk never jumps
    this.turning = 0;
    this.last = null; // last displayed pose
    this.time = null;
    this.delay = DELAY; // eased toward wanted() in update()
  }

  // The playback delay the recent sample rate calls for.
  wanted() {
    const s = this.samples,
      gaps = [];
    for (let i = s.length - 1; i > 0 && gaps.length < GAPS; i--) {
      const g = s[i].t - s[i - 1].t;
      if (g <= MAX_DELAY && !s[i].jump) gaps.push(g);
    }
    if (!gaps.length) return this.delay;
    gaps.sort((a, b) => a - b);
    return Math.min(MAX_DELAY, Math.max(DELAY, gaps[gaps.length >> 1] * 1.25));
  }

  // Adds a sample. Returns false for stale, duplicate or invalid samples.
  push({ t, x, z, yaw }) {
    if (![t, x, z, yaw].every(Number.isFinite)) return false;
    const newest = this.samples[this.samples.length - 1];
    if (newest && t <= newest.t) return false;
    const sample = { t, x, z, yaw: wrap(yaw), jump: false };
    if (newest) {
      const d = Math.hypot(x - newest.x, z - newest.z);
      sample.jump = d > TELEPORT_METRES || d / (t - newest.t) > TELEPORT_SPEED;
    }
    this.samples.push(sample);
    if (this.samples.length > BUFFER) this.samples.shift();
    return true;
  }

  // Interpolated target pose at a render time, without side effects.
  target(now) {
    const s = this.samples;
    if (!s.length) return null;
    const at = now - this.delay;
    if (at <= s[0].t) return { ...s[0], speed: 0 };
    for (let i = 1; i < s.length; i++) {
      if (at > s[i].t) continue;
      const a = s[i - 1],
        b = s[i];
      // Map travel: hold the old spot until the new sample time, then snap.
      if (b.jump) return { ...a, speed: 0 };
      const k = (at - a.t) / (b.t - a.t);
      return {
        x: lerp(a.x, b.x, k),
        z: lerp(a.z, b.z, k),
        yaw: lerpAngle(a.yaw, b.yaw, k),
        speed: Math.hypot(b.x - a.x, b.z - a.z) / (b.t - a.t),
      };
    }
    // Past the newest sample: hold still rather than extrapolate and drift.
    return { ...s[s.length - 1], speed: 0 };
  }

  // Advances the displayed state to render time now (seconds).
  update(now) {
    const dt = this.time === null ? 0 : Math.max(0, Math.min(0.25, now - this.time));
    // Change the delay gradually: playback slows to half speed while the delay
    // grows and runs at 1.5× while it shrinks, so it never rewinds or skips.
    const change = this.wanted() - this.delay;
    this.delay += Math.max(-0.5 * dt, Math.min(0.5 * dt, change));
    const goal = this.target(now);
    if (!goal) return null;
    this.time = now;
    const prev = this.last;
    const snapped = !prev || Math.hypot(goal.x - prev.x, goal.z - prev.z) > TELEPORT_METRES;
    const turnRate = prev && dt > 0 ? Math.abs(wrap(goal.yaw - prev.yaw)) / dt : 0;
    const walking = goal.speed > 0.15 ? Math.min(1, goal.speed / 1.4) : 0;
    this.motion = snapped ? 0 : approach(this.motion, walking, 8, dt);
    this.turning = snapped ? 0 : approach(this.turning, Math.min(1, turnRate / 2), 10, dt);
    // Ease the shown pose toward the target so late packets do not cause a hop.
    this.last = snapped
      ? { x: goal.x, z: goal.z, yaw: goal.yaw }
      : {
          x: settle(prev.x, goal.x, 14, dt),
          z: settle(prev.z, goal.z, 14, dt),
          yaw:
            Math.abs(wrap(goal.yaw - prev.yaw)) < 0.001
              ? goal.yaw
              : wrap(prev.yaw + wrap(goal.yaw - prev.yaw) * (1 - Math.exp(-14 * dt))),
        };
    const moved = prev && !snapped ? Math.hypot(this.last.x - prev.x, this.last.z - prev.z) : 0;
    this.phase = (this.phase + moved / STRIDE) % 1;
    // Settle the legs to a standing pose when idle instead of freezing mid-step.
    if (this.motion < 0.05 && walking === 0) this.phase = approach(this.phase, this.phase < 0.5 ? 0 : 1, 6, dt) % 1;
    const state = this.motion > 0.2 ? 'walk' : this.turning > 0.2 ? 'turn' : 'idle';
    return { ...this.last, speed: goal.speed, phase: this.phase, motion: this.motion, turning: this.turning, state };
  }
}

// --- Figure -----------------------------------------------------------------
// A plain, original, faceless figure about 1.7 m tall built from primitives.
// Pass the Three.js module in so this file never imports it itself.

export function createFigure(T, color = 0x5b7d8c) {
  const group = new T.Group();
  const skin = new T.MeshLambertMaterial({ color: 0xc9a07e });
  const cloth = new T.MeshLambertMaterial({ color });
  const dark = new T.MeshLambertMaterial({ color: 0x2b2f33 });
  const geometries = [];
  const mesh = (geometry, material) => {
    geometries.push(geometry);
    return new T.Mesh(geometry, material);
  };
  const limb = (length, radius, material) => {
    const pivot = new T.Group();
    const m = mesh(new T.CylinderGeometry(radius, radius * 0.85, length, 8), material);
    m.position.y = -length / 2;
    pivot.add(m);
    return pivot;
  };
  const torso = mesh(new T.CylinderGeometry(0.17, 0.14, 0.6, 10), cloth);
  torso.position.y = 1.2;
  const head = mesh(new T.SphereGeometry(0.11, 14, 10), skin);
  head.position.y = 1.6;
  const legs = [-1, 1].map((s) => {
    const hip = limb(0.86, 0.065, dark);
    hip.position.set(s * 0.09, 0.86, 0); // sole rests at y = 0 when standing
    const foot = mesh(new T.BoxGeometry(0.09, 0.05, 0.22), dark);
    foot.position.set(0, -0.86 + 0.025, -0.05);
    hip.add(foot);
    return hip;
  });
  const arms = [-1, 1].map((s) => {
    const shoulder = limb(0.62, 0.045, cloth);
    shoulder.position.set(s * 0.21, 1.46, 0);
    return shoulder;
  });
  group.add(torso, head, ...legs, ...arms);
  group.userData = { legs, arms, torso, head, geometries, materials: [skin, cloth, dark] };
  return group;
}

// Applies a displayed state from RemoteWalker.update() to a figure.
// Game yaw is clockwise from north and the figure faces -Z, so the Three.js
// rotation is the negated yaw, matching the camera in src/walk.js.
export function poseFigure(figure, state) {
  const { legs, arms, torso, head } = figure.userData;
  figure.position.set(state.x, 0, state.z);
  figure.rotation.y = -state.yaw;
  const swing = Math.sin(state.phase * 2 * Math.PI) * 0.5 * state.motion;
  legs[0].rotation.x = swing;
  legs[1].rotation.x = -swing;
  arms[0].rotation.x = -swing * 0.8;
  arms[1].rotation.x = swing * 0.8;
  // Keep the planted foot on the ground: lower the body slightly mid-stride.
  const drop = 0.86 * (1 - Math.cos(Math.abs(swing)));
  figure.position.y = -drop;
  // A small lean and head turn distinguish turning on the spot from idling.
  torso.rotation.z = head.rotation.z = (state.turning || 0) * 0.08;
  head.rotation.y = (state.turning || 0) * 0.25;
}

export function disposeFigure(figure) {
  figure.removeFromParent();
  for (const g of figure.userData.geometries) g.dispose();
  for (const m of figure.userData.materials) m.dispose();
}
