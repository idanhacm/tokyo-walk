// Tokyo Walk multiplayer protocol, version 1. See PROTOCOL.md.
// Pure data handling: no Three.js, no transport, no timers, no storage.

export const VERSION = 1;
export const MAX_BYTES = 1024;
export const MAX_PEERS = 8;
export const MAX_SEQ = 2 ** 31 - 1;
// Coordinates are local metres east (x) and south (z) of the ward origin.
// The largest ward spans well under 20 km, so anything outside is invalid.
export const MAX_METRES = 20000;
export const PITCH = [-1.45, 1.46];
export const TYPES = ['join', 'welcome', 'move', 'presence', 'leave', 'error'];

const ROOM = /^[a-z0-9-]{1,32}$/;
const PEER = /^p[0-9a-z]{1,11}$/;
const WARDS = [13101, 13123];

const round = (n, step) => Math.round(n / step) * step;
const fixed = (n, digits) => Number(n.toFixed(digits));

// Wrap yaw to (-π, π] so 359° and -1° encode identically.
export function wrapYaw(yaw) {
  let a = yaw % (2 * Math.PI);
  if (a <= -Math.PI) a += 2 * Math.PI;
  if (a > Math.PI) a -= 2 * Math.PI;
  return a;
}

// Quantize to the wire precision: 1 cm for position, 0.001 rad for angles.
export function quantize({ x, z, yaw, pitch = 0 }) {
  return {
    x: fixed(round(x, 0.01), 2),
    z: fixed(round(z, 0.01), 2),
    yaw: fixed(wrapYaw(yaw), 3),
    pitch: fixed(Math.min(PITCH[1], Math.max(PITCH[0], pitch)), 3),
  };
}

function validPose(p) {
  return (
    p !== null &&
    typeof p === 'object' &&
    [p.x, p.z, p.yaw, p.pitch].every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    Math.abs(p.x) <= MAX_METRES &&
    Math.abs(p.z) <= MAX_METRES &&
    Math.abs(p.yaw) <= Math.PI + 5e-4 &&
    p.pitch >= PITCH[0] &&
    p.pitch <= PITCH[1]
  );
}
const validWard = (w) => Number.isInteger(w) && w >= WARDS[0] && w <= WARDS[1];
const validSeq = (s) => Number.isInteger(s) && s >= 0 && s <= MAX_SEQ;
const exactKeys = (m, keys) => Object.keys(m).every((k) => keys.includes(k));

// Field rules per message type. Unknown fields are rejected so that names,
// chat or identifiers cannot ride along unnoticed.
const RULES = {
  join: (m) => exactKeys(m, ['v', 't', 'ward', 'room']) && validWard(m.ward) && ROOM.test(m.room),
  welcome: (m) =>
    exactKeys(m, ['v', 't', 'ward', 'room', 'id', 'peers']) &&
    validWard(m.ward) &&
    ROOM.test(m.room) &&
    PEER.test(m.id) &&
    Array.isArray(m.peers) &&
    m.peers.length < MAX_PEERS &&
    m.peers.every(
      (p) => p && exactKeys(p, ['id', 'seq', 'pose']) && PEER.test(p.id) && validSeq(p.seq) && validPose(p.pose),
    ),
  move: (m) =>
    exactKeys(m, ['v', 't', 'id', 'seq', 'x', 'z', 'yaw', 'pitch']) &&
    (m.id === undefined || PEER.test(m.id)) &&
    validSeq(m.seq) &&
    validPose(m),
  presence: (m) =>
    exactKeys(m, ['v', 't', 'peers']) &&
    Array.isArray(m.peers) &&
    m.peers.length <= MAX_PEERS &&
    m.peers.every((id) => PEER.test(id)),
  leave: (m) => exactKeys(m, ['v', 't', 'id']) && (m.id === undefined || PEER.test(m.id)),
  error: (m) => exactKeys(m, ['v', 't', 'reason']) && ['version', 'invalid', 'size', 'full'].includes(m.reason),
};

// Returns { ok: true, msg } or { ok: false, reason } where reason is one of
// size, json, version, type or invalid. Receivers drop anything not ok; a relay
// may answer a client with an error message carrying a matching reason.
export function decode(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BYTES) return { ok: false, reason: 'size' };
  let m;
  try {
    m = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'json' };
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { ok: false, reason: 'invalid' };
  if (m.v !== VERSION) return { ok: false, reason: 'version' };
  if (!TYPES.includes(m.t)) return { ok: false, reason: 'type' };
  if (!RULES[m.t](m)) return { ok: false, reason: 'invalid' };
  return { ok: true, msg: m };
}

// Serializes a message after checking it would be accepted by decode().
export function encode(msg) {
  const text = JSON.stringify({ v: VERSION, ...msg });
  const result = decode(text);
  if (!result.ok) throw new Error(`Refusing to encode ${msg.t}: ${result.reason}`);
  return text;
}

export const join = (ward, room) => encode({ t: 'join', ward, room });
export const move = (seq, pose, id) => encode({ t: 'move', ...(id ? { id } : {}), seq, ...quantize(pose) });
export const leave = (id) => encode({ t: 'leave', ...(id ? { id } : {}) });
export const presence = (peers) => encode({ t: 'presence', peers });
export const welcome = (ward, room, id, peers) => encode({ t: 'welcome', ward, room, id, peers });

// Tracks the last valid pose of each remote peer. Duplicate and reordered
// samples are ignored by sequence number, so every receiver converges on the
// same pose regardless of delivery order. A peer that rejoins gets a new
// temporary ID from the relay and therefore starts a fresh sequence.
export class Peers {
  constructor() {
    this.peers = new Map();
  }
  // Applies a decoded welcome, move, presence or leave. Returns true when the
  // visible state changed.
  apply(msg) {
    if (msg.t === 'welcome') {
      this.peers.clear();
      for (const p of msg.peers) this.peers.set(p.id, { seq: p.seq, pose: p.pose });
      return true;
    }
    if (msg.t === 'move' && msg.id) {
      const last = this.peers.get(msg.id);
      if (last && msg.seq <= last.seq) return false;
      const { x, z, yaw, pitch } = msg;
      this.peers.set(msg.id, { seq: msg.seq, pose: { x, z, yaw, pitch } });
      return true;
    }
    if (msg.t === 'presence') {
      let changed = false;
      for (const id of [...this.peers.keys()])
        if (!msg.peers.includes(id)) changed = this.peers.delete(id) || changed;
      return changed;
    }
    if (msg.t === 'leave' && msg.id) return this.peers.delete(msg.id);
    return false;
  }
  pose(id) {
    return this.peers.get(id)?.pose ?? null;
  }
  snapshot() {
    return Object.fromEntries([...this.peers].map(([id, p]) => [id, p.pose]));
  }
}
