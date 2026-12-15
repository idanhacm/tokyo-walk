// Measures relay traffic for simulated walkers on loopback.
//   node multiplayer/relay/bench.mjs [seconds=10] [rate=10]
// Each walker moves continuously and sends at the given rate. The last two
// rows split 8 walkers into two groups 400 m apart, with and without the
// relay's interest management. Reports
// messages and bytes (WebSocket frames included) seen by the relay, and
// loopback latency from send to receipt by another walker.
import * as P from '../protocol.mjs';
import { startRelay } from './server.mjs';

const seconds = Number(process.argv[2] ?? 10),
  rate = Number(process.argv[3] ?? 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(walkers, groups = 1, options = {}) {
  const relay = startRelay({ port: 0, ...options });
  const port = await relay.ready;
  const sent = new Map(),
    latencies = [];
  const clients = await Promise.all(
    Array.from({ length: walkers }, async (_, i) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}`);
      await new Promise((r) => (ws.onopen = r));
      const c = { ws, seq: 0, i };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.t === 'welcome') c.id = m.id;
        if (m.t === 'move' && i === 0) {
          const t = sent.get(m.id + ':' + m.seq);
          if (t) latencies.push(performance.now() - t);
        }
      };
      ws.send(P.join(13106, 'bench'));
      return c;
    }),
  );
  await sleep(200);
  const before = relay.traffic();
  const start = performance.now();
  let tick = 0;
  while (performance.now() - start < seconds * 1000) {
    tick++;
    for (const c of clients) {
      c.seq++;
      // Four-digit coordinates and a varying heading give realistic sizes.
      const pose = { x: -1979.37 + c.i * 1.13 + (c.i % groups) * 400 + tick * 0.14, z: 1482.61 - tick * 0.07, yaw: -2.031 + (tick % 50) * 0.01, pitch: 0.11 };
      sent.set(c.id + ':' + c.seq, performance.now());
      c.ws.send(P.move(c.seq, pose));
    }
    await sleep(1000 / rate);
  }
  await sleep(300);
  const elapsed = (performance.now() - start) / 1000;
  const after = relay.traffic();
  for (const c of clients) c.ws.close();
  await relay.close();
  latencies.sort((a, b) => a - b);
  const d = (k) => after[k] - before[k];
  return {
    walkers,
    groups,
    thinning: options.nearMetres === 0 ? 'off' : 'on',
    rateHz: rate,
    inMsgPerS: +(d('messagesIn') / elapsed).toFixed(1),
    outMsgPerS: +(d('messagesOut') / elapsed).toFixed(1),
    inBytesPerS: Math.round(d('bytesIn') / elapsed),
    outBytesPerS: Math.round(d('bytesOut') / elapsed),
    outMBPerRoomHour: +((d('bytesOut') / elapsed) * 3600 / 1e6).toFixed(1),
    dropped: d('dropped'),
    thinned: d('thinned'),
    medianLatencyMs: +latencies[latencies.length >> 1].toFixed(2),
    p95LatencyMs: +latencies[Math.floor(latencies.length * 0.95)].toFixed(2),
  };
}

// Groups stand 400 m apart: walkers in the same group are within the relay's
// near distance, walkers in different groups are not.
const rows = [];
for (const n of [2, 8]) rows.push(await run(n));
rows.push(await run(8, 2, { nearMetres: 0 }));
rows.push(await run(8, 2));
console.table(rows);
