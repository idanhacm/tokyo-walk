// Development relay for shared walks. Loopback only, rooms in memory, no
// accounts, no storage. Speaks multiplayer/PROTOCOL.md over WebSocket.
//
// Start:  node multiplayer/relay/server.mjs [--port 8787]
// Stop:   Ctrl+C (SIGINT) or SIGTERM. Every room is discarded on exit.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import * as P from '../protocol.mjs';
import { accept } from './ws.mjs';

export const DEFAULTS = {
  host: '127.0.0.1',
  port: 8787,
  idleMs: 15000, // drop a client silent this long
  presenceMs: 5000, // repeat presence this often
  moveRate: 10, // moves per second per client, steady state
  moveBurst: 5, // extra moves allowed in a burst
  // Interest management: walkers within nearMetres get every move; farther
  // ones get at most one move per farMs from each sender, and a withheld
  // final pose is delivered with the next presence round. 0 disables it.
  nearMetres: 60,
  farMs: 1000,
};

export function startRelay(options = {}) {
  const o = { ...DEFAULTS, ...options };
  if (!['127.0.0.1', '::1', 'localhost'].includes(o.host)) throw new Error('The development relay binds to loopback only');
  const rooms = new Map(); // room -> Map(id -> client)
  const stats = { messagesIn: 0, messagesOut: 0, bytesIn: 0, bytesOut: 0, dropped: 0, rejected: 0, thinned: 0 };
  const server = createServer((req, res) => res.writeHead(426, { 'content-type': 'text/plain' }).end('WebSocket only\n'));

  const send = (client, text) => {
    if (!client.ws.open) return;
    client.ws.send(text);
    stats.messagesOut++;
  };
  const broadcast = (room, text, except) => {
    for (const c of rooms.get(room)?.values() ?? []) if (c !== except) send(c, text);
  };
  // Sends a mover's latest pose to the rest of its room, thinning updates to
  // walkers more than nearMetres away. Moves to near walkers are never held.
  const forward = (mover, now) => {
    const text = P.move(mover.seq, mover.pose, mover.id);
    for (const c of rooms.get(mover.room)?.values() ?? []) {
      if (c === mover) continue;
      const far = o.nearMetres > 0 && c.pose && Math.hypot(c.pose.x - mover.pose.x, c.pose.z - mover.pose.z) > o.nearMetres;
      if (far && now - (mover.farSent.get(c) ?? -Infinity) < o.farMs) {
        mover.withheld.add(c);
        stats.thinned++;
        continue;
      }
      mover.farSent.set(c, now);
      mover.withheld.delete(c);
      send(c, text);
    }
  };
  // Delivers withheld poses that are at least farMs old, so a distant walker
  // who stopped is shown where they stopped by the next presence round.
  const flush = (mover, now) => {
    for (const c of mover.withheld) {
      if (c.room !== mover.room) mover.withheld.delete(c);
      else if (now - (mover.farSent.get(c) ?? -Infinity) >= o.farMs) {
        send(c, P.move(mover.seq, mover.pose, mover.id));
        mover.farSent.set(c, now);
        mover.withheld.delete(c);
      }
    }
  };
  const presence = (room) => {
    const members = rooms.get(room);
    if (members) broadcast(room, P.presence([...members.keys()]));
  };
  const newId = (members) => {
    let id;
    do id = 'p' + randomBytes(5).toString('hex').slice(0, 7);
    while (members.has(id));
    return id;
  };
  const leave = (client) => {
    if (!client.room) return;
    const members = rooms.get(client.room);
    members.delete(client.id);
    for (const c of members.values()) c.farSent.delete(client), c.withheld.delete(client);
    broadcast(client.room, P.leave(client.id));
    presence(client.room);
    if (!members.size) rooms.delete(client.room);
    client.room = null;
  };

  server.on('upgrade', (req, socket, head) => {
    const ws = accept(req, socket, P.MAX_BYTES, head);
    if (!ws) return;
    const client = {
      ws,
      id: null,
      room: null,
      ward: null,
      seq: -1,
      pose: null,
      tokens: o.moveBurst,
      refill: Date.now(),
      seen: Date.now(),
      farSent: new Map(), // recipient -> when it last got a move from this client
      withheld: new Set(), // recipients whose latest move from this client was thinned
    };
    const fail = (reason) => {
      stats.rejected++;
      send(client, P.encode({ t: 'error', reason }));
    };
    ws.on('oversize', () => {
      stats.rejected++;
    });
    ws.on('message', (text) => {
      stats.messagesIn++;
      client.seen = Date.now();
      const result = P.decode(text);
      if (!result.ok) return fail(result.reason === 'version' ? 'version' : result.reason === 'size' ? 'size' : 'invalid');
      const m = result.msg;
      if (m.t === 'join') {
        if (client.room) return fail('invalid');
        const members = rooms.get(m.room) ?? new Map();
        if (members.size >= P.MAX_PEERS) {
          fail('full');
          return ws.close(1008);
        }
        rooms.set(m.room, members);
        client.id = newId(members);
        client.room = m.room;
        client.ward = m.ward;
        const peers = [...members.values()].filter((c) => c.pose).map((c) => ({ id: c.id, seq: c.seq, pose: c.pose }));
        members.set(client.id, client);
        send(client, P.welcome(m.ward, m.room, client.id, peers));
        presence(m.room);
        return;
      }
      if (!client.room) return fail('invalid');
      if (m.t === 'move') {
        // Clients never choose their own ID, and sequence numbers only rise.
        if (m.id !== undefined || m.seq <= client.seq) return fail('invalid');
        const now = Date.now();
        client.tokens = Math.min(o.moveBurst, client.tokens + ((now - client.refill) / 1000) * o.moveRate);
        client.refill = now;
        if (client.tokens < 1) {
          stats.dropped++;
          return;
        }
        client.tokens--;
        const { seq, x, z, yaw, pitch } = m;
        client.seq = seq;
        client.pose = { x, z, yaw, pitch };
        forward(client, now);
        return;
      }
      if (m.t === 'leave') {
        leave(client);
        return ws.close(1000);
      }
      fail('invalid'); // welcome, presence and error are relay-to-client only
    });
    ws.on('close', () => {
      stats.bytesIn += ws.bytesIn;
      stats.bytesOut += ws.bytesOut;
      leave(client);
      clients.delete(client);
    });
    clients.add(client);
  });

  const clients = new Set();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const c of clients) if (now - c.seen > o.idleMs) c.ws.closed();
    for (const c of clients) if (c.room) flush(c, now);
    for (const room of rooms.keys()) presence(room);
  }, o.presenceMs);
  timer.unref();

  const ready = new Promise((resolve) => server.listen(o.port, o.host, resolve));
  return {
    ready: ready.then(() => server.address().port),
    stats,
    rooms,
    // Live byte counters include clients that are still connected.
    traffic() {
      let bytesIn = stats.bytesIn,
        bytesOut = stats.bytesOut;
      for (const c of clients) {
        bytesIn += c.ws.bytesIn;
        bytesOut += c.ws.bytesOut;
      }
      return { ...stats, bytesIn, bytesOut };
    },
    close() {
      clearInterval(timer);
      for (const c of clients) c.ws.close(1001);
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const i = process.argv.indexOf('--port');
  const relay = startRelay(i > 0 ? { port: Number(process.argv[i + 1]) } : {});
  relay.ready.then((port) => console.log(`Tokyo Walk relay on ws://127.0.0.1:${port} (Ctrl+C to stop)`));
  const stop = () => relay.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
