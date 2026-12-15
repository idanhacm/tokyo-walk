# Development relay

A loopback-only relay for trying shared walks on one computer without hosting. It speaks [the shared walker protocol](../PROTOCOL.md) over WebSocket, keeps rooms in memory and has no dependencies beyond Node 22.

```sh
node multiplayer/relay/server.mjs            # ws://127.0.0.1:8787
node multiplayer/relay/server.mjs --port 9000
```

Stop it with Ctrl+C (or SIGTERM). Rooms, IDs and poses disappear when it stops. The relay refuses to bind to anything other than loopback. Public hosting, accounts, chat and spending decisions are left to the owner.

## Behaviour

- **Identity:** the relay assigns each connection a random temporary ID in `welcome`. Clients cannot set or spoof an ID. A rejoin gets a new ID and a fresh sequence.
- **Rooms:** moves, presence and leaves go only to the sender's room, at most 8 walkers, and never echo to the sender. A late joiner gets the last known pose of each peer in `welcome`.
- **Limits:** frames over 1,024 bytes close the connection. Malformed, unknown-version, spoofed, duplicate or stale messages get an `error` and are not forwarded. Moves are limited to 10 per second per client, with a burst of 5; excess moves are dropped silently.
- **Interest management:** walkers within 60 metres of a mover get every one of its moves. Walkers farther away get at most one move per second from that mover, and if the latest move was held back it is delivered with the next presence round (every 5 seconds), so a distant walker who stops is shown where they stopped. Moving closer restores full-rate updates at once. `startRelay({ nearMetres: 0 })` turns this off.
- **Cleanup:** an abrupt disconnect or 15 seconds of silence removes the walker and tells the room with `leave` and `presence`. Presence repeats every 5 seconds.

## Tests

`node --test multiplayer/relay/relay.test.mjs` starts real relays on random loopback ports with three or more clients. It checks room isolation (A and B see each other while C in another room sees neither), relay-assigned IDs, malformed and spoofed input, rate limiting, interest management (every move to a near walker, one a second and then the final pose to a distant one, full rate again on approach, and turning it off), oversized frames, abrupt disconnects, idle cleanup, full rooms and a clean rejoin.

## Traffic

`node multiplayer/relay/bench.mjs 10 10` simulates walkers moving continuously and sending at 10 Hz for 10 seconds. Byte counts include WebSocket framing as seen by the relay. Measured on loopback in the development container on 2026-12-14:

| Walkers | Moves in/s | Messages out/s | Bytes in/s | Bytes out/s | Outbound per room-hour | Median / p95 latency |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | 19.3 | 19.7 | 1,613 | 1,866 | 6.7 MB | 0.36 / 0.75 ms |
| 8 | 77.1 | 541 | 6,449 | 51,807 | 186.5 MB | 1.01 / 1.98 ms |

With 8 walkers in two groups of 4 standing 400 m apart (15 December 2026, same container), interest management halves what the relay sends, because each walker now gets full-rate moves only from the 3 walkers near them:

| Walkers | Interest management | Messages out/s | Bytes out/s | Outbound per room-hour | Moves held back |
| --- | --- | --- | --- | --- | --- |
| 8 in 2 groups | off | 541 | 51,819 | 186.5 MB | 0 |
| 8 in 2 groups | on | 264 | 25,281 | 91.0 MB | 2,880 in 10 s |

When everyone stands together nothing changes: the 8-walker row above is the same with it on.

Loopback latency excludes real network delay. Expect tens of milliseconds between real players. The receiving client already buffers 150 ms ([walker.mjs](../walker.mjs)). For a distant walker sending one move a second it buffers 1.25 s instead, so the figure keeps walking smoothly between sparse moves; before this, it stood still for about 60% of frames and then lurched forward.

What scales: outbound moves grow with **N × (N − 1) × rate**, because each move goes to every other walker. Each relayed move is about 90 bytes plus a 2-byte frame header. Inbound grows with N × rate. These figures assume every walker moves all the time at the full 10 Hz. Real players stand still part of the time and send nothing then, so they would use less. Halving the rate halves the traffic. The relay's interest management (above) already lowers the rate to distant walkers; a larger room would still need a host to decide on limits.
