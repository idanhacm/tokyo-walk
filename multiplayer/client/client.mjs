// Opt-in shared walk for the game. Nothing here runs until the player presses
// Join: solo play makes no connection, request or permission prompt.
// Networking stays on loopback until the owner approves public hosting.
import * as P from '../protocol.mjs';
import { RemoteWalker, createFigure, poseFigure, disposeFigure } from '../walker.mjs';

export const DEFAULT_URL = 'ws://127.0.0.1:8787';
const SEND_HZ = 10;
const KEEPALIVE_S = 4;
const RETRIES = 3;

// Only loopback relays are allowed for now.
export function loopback(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'ws:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
  } catch {
    return false;
  }
}

// The game may draw other walkers as its own people: window.tokyoFigure,
// { create(color, id) -> object or null, pose(object, state) -> changed,
// dispose(object) } (wards/taito/layers/people-remote.js). Without it, or if
// it declines, they are the plain figure from walker.mjs.
function figures() {
  const own = globalThis.tokyoFigure;
  return own && ['create', 'pose', 'dispose'].every((k) => typeof own[k] === 'function') ? own : null;
}
function attempt(make) {
  try {
    return make() || null;
  } catch (err) {
    console.warn('Shared walk: plain figure instead', err);
    return null;
  }
}

const colors = [0x5b7d8c, 0x9a6b4f, 0x6f8a52, 0x8b5d7e, 0xa38a3d, 0x4f6fa3, 0x9b4f4f];
const colorFor = (id) => colors[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % colors.length];

// options: { T, scene, ward, url, room, pose: () => {x,z,yaw,pitch}, status: (text, joined) => {} }
export function createSession(options) {
  const { T, scene, ward, url, room, pose, status } = options;
  if (!loopback(url)) throw new Error('Only a relay on this computer (ws://127.0.0.1) is allowed for now');
  if (!/^[a-z0-9-]{1,32}$/.test(room)) throw new Error('Room names use 1 to 32 of a-z, 0-9 and -');
  const remotes = new Map(); // id -> { walker, figure }
  let ws = null,
    id = null,
    seq = 0,
    lastSent = null,
    lastSentAt = -Infinity,
    leaving = false,
    retries = 0,
    joinedAt = 0,
    joinMs = null;
  const now = () => performance.now() / 1000;

  const announce = () =>
    id && status(`In room ${room} with ${remotes.size} other walker${remotes.size === 1 ? '' : 's'}`, true);
  const drop = (peer) => {
    const r = remotes.get(peer);
    if (!r) return;
    if (r.own) r.own.dispose(r.figure);
    else disposeFigure(r.figure);
    remotes.delete(peer);
    announce();
  };
  const dropAll = () => [...remotes.keys()].forEach(drop);
  const remote = (peer) => {
    if (peer === id) return null;
    let r = remotes.get(peer);
    if (!r) {
      const own = figures(),
        made = own && attempt(() => own.create(colorFor(peer), peer));
      r = { walker: new RemoteWalker(), figure: made || createFigure(T, colorFor(peer)), own: made ? own : null };
      scene.add(r.figure);
      remotes.set(peer, r);
      announce();
    }
    return r;
  };

  function connect() {
    const started = performance.now();
    status('Connecting…', false);
    ws = new WebSocket(url);
    ws.onopen = () => ws.send(P.join(ward, room));
    ws.onmessage = (e) => {
      const result = P.decode(e.data);
      if (!result.ok) return;
      const m = result.msg;
      if (m.t === 'welcome') {
        id = m.id;
        seq = 0;
        lastSent = null;
        retries = 0;
        joinedAt = now();
        joinMs = Math.round(performance.now() - started);
        dropAll();
        for (const p of m.peers) remote(p.id)?.walker.push({ t: now(), ...p.pose });
        announce();
      } else if (m.t === 'move') remote(m.id)?.walker.push({ t: now(), x: m.x, z: m.z, yaw: m.yaw });
      else if (m.t === 'leave') drop(m.id);
      else if (m.t === 'presence') for (const peer of remotes.keys()) if (!m.peers.includes(peer)) drop(peer);
      else if (m.t === 'error' && (m.reason === 'full' || m.reason === 'version')) {
        leaving = true;
        status(m.reason === 'full' ? 'That room is full' : 'The relay speaks another version', false);
      }
    };
    ws.onclose = () => {
      dropAll();
      id = null;
      if (leaving) return;
      if (retries++ < RETRIES) {
        status('Relay lost. Reconnecting…', false);
        setTimeout(() => !leaving && connect(), 1000 * retries);
      } else status('Relay unavailable. Still walking solo.', false);
    };
  }
  connect();

  return {
    get id() {
      return id;
    },
    get joinMs() {
      return joinMs;
    },
    get peers() {
      return [...remotes.keys()];
    },
    // Call once per frame. Sends the local pose when it changed (at most
    // 10 Hz, plus a keepalive) and animates remote walkers. Returns true when
    // a remote figure changed so the caller can render.
    frame() {
      const t = now();
      if (id && ws.readyState === 1) {
        const p = pose();
        const changed =
          !lastSent ||
          Math.hypot(p.x - lastSent.x, p.z - lastSent.z) > 0.02 ||
          Math.abs(P.wrapYaw(p.yaw - lastSent.yaw)) > 0.005 ||
          Math.abs(p.pitch - lastSent.pitch) > 0.01;
        if ((changed && t - lastSentAt >= 1 / SEND_HZ) || t - lastSentAt >= KEEPALIVE_S) {
          ws.send(P.move(++seq, p));
          lastSent = { ...p };
          lastSentAt = t;
        }
      }
      let moved = false;
      for (const r of remotes.values()) {
        const state = r.walker.update(t);
        if (!state) continue;
        if (r.own) {
          if (r.own.pose(r.figure, state)) moved = true;
          continue;
        }
        const before = r.figure.position.x + r.figure.position.y + r.figure.position.z + r.figure.rotation.y;
        poseFigure(r.figure, state);
        if (before !== r.figure.position.x + r.figure.position.y + r.figure.position.z + r.figure.rotation.y) moved = true;
      }
      return moved || t - joinedAt < 0.5;
    },
    // After a hidden tab returns, reconnect if the relay dropped us meanwhile.
    resume() {
      if (!leaving && ws && ws.readyState === 3 && retries >= RETRIES) {
        retries = 0;
        connect();
      }
    },
    leave() {
      leaving = true;
      if (ws?.readyState === 1) ws.send(P.leave());
      ws?.close();
      dropAll();
      status('Walking solo', false);
    },
  };
}
