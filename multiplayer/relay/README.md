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
- **Cleanup:** an abrupt disconnect or 15 seconds of silence removes the walker and tells the room with `leave` and `presence`. Presence repeats every 5 seconds.

## Tests

`node --test multiplayer/relay/relay.test.mjs` starts real relays on random loopback ports with three or more clients. It checks room isolation (A and B see each other while C in another room sees neither), relay-assigned IDs, malformed and spoofed input, rate limiting, oversized frames, abrupt disconnects, idle cleanup, full rooms and a clean rejoin.

## Traffic

`node multiplayer/relay/bench.mjs 10 10` simulates walkers moving continuously and sending at 10 Hz for 10 seconds. Byte counts include WebSocket framing as seen by the relay. Measured on loopback in the development container on 2026-12-14:

| Walkers | Moves in/s | Messages out/s | Bytes in/s | Bytes out/s | Outbound per room-hour | Median / p95 latency |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | 19.3 | 19.7 | 1,613 | 1,866 | 6.7 MB | 0.36 / 0.75 ms |
| 8 | 77.1 | 541 | 6,449 | 51,807 | 186.5 MB | 1.01 / 1.98 ms |

Loopback latency excludes real network delay. Expect tens of milliseconds between real players. The receiving client already buffers 150 ms ([walker.mjs](../walker.mjs)).

What scales: outbound moves grow with **N × (N − 1) × rate**, because each move goes to every other walker. Each relayed move is about 90 bytes plus a 2-byte frame header. Inbound grows with N × rate. These figures assume every walker moves all the time at the full 10 Hz. Real players stand still part of the time and send nothing then, so they would use less. Halving the rate halves the traffic. Above 8 walkers, a host would need interest management, such as forwarding only nearby walkers or lowering the rate with distance, rather than a bigger room.
