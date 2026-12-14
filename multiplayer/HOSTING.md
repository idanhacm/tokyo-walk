# Public hosting decision brief

Shared walks work locally on loopback. Taking them public is the owner's decision. Nothing has been provisioned, and no key or account exists. This brief summarizes what #34 measured and what a host must provide.

## What the relay needs

- A long-lived WebSocket endpoint over TLS (`wss://`), so a static page host is not enough. The relay is one small Node process with all state in memory. It needs no database and no disk.
- Traffic is about 1.9 KB/s out per room of 2 moving walkers and 52 KB/s per full room of 8, at 10 Hz. That works out to roughly 6.7 MB and 187 MB per room-hour. Outbound grows with N × (N − 1), so room size matters more than room count. Idle walkers send nothing but a keepalive every 4 seconds.
- CPU is negligible at these rates. A single small instance should hold many rooms. Bandwidth (egress) is the cost to watch.

## Choices for the owner

1. **Stay local:** keep it loopback-only, as now. There is no cost and no exposure, and people must share a computer or a LAN tunnel.
2. **One small always-on instance:** run the relay behind a TLS proxy and add an origin allowlist, per-IP connection limits and a cap on rooms. Set a monthly egress budget alert before launch.
3. **A managed WebSocket or edge platform:** less to operate, but pricing is per message or connection-minute. Recalculate with the message rates above, at about 10 messages per second per moving walker.

## Before opening it up

- Change `loopback()` in `client.mjs` and the bind check in `relay/server.mjs` together, and only for the chosen host.
- Add an abuse budget: connections per IP, rooms per instance and a global message ceiling. Shut down gracefully when the budget is exceeded.
- Keep the privacy rules in [PROTOCOL.md](PROTOCOL.md): temporary IDs, no names, no chat and no stored positions. Don't log poses.
