# Walking together

`client.mjs` is the optional shared-walk client in the game. The build inlines it with the protocol and walker modules. Solo play never opens a connection.

## Local two-window demo

1. Build: `python3 tools/build.py taito -o preview.html`.
2. Start the relay: `node multiplayer/relay/server.mjs`. Stop it with Ctrl+C.
3. Open `preview.html` in two browser windows (or two profiles). In each, press **J** or the people button, keep the relay `ws://127.0.0.1:8787` and room `kaminarimon`, and press **Join**.
4. Walk in one window and watch from the other. **Leave** returns to solo play at the same spot.

Only loopback relays are accepted until the owner approves public hosting (see [HOSTING.md](../HOSTING.md)). Room names use `a-z`, `0-9` and `-`. If the relay goes away, the client retries 3 times, then keeps walking solo. A hidden tab that was dropped reconnects when it becomes visible again. Every reconnect gets a fresh temporary ID, and no figure outlives its connection.

## Automated test

`node multiplayer/client/two-players.cjs preview.html [frames-folder]` starts a relay and opens three independent Chromium contexts. A and B join the same room, and C joins another. It checks that:

- solo mode made no request or WebSocket
- A and B each see exactly one other walker, and C sees none
- an idle B sees A walk toward Nakamise
- map travel and reset keep one figure
- leaving clears the figure
- a relay restart reconnects B
- a rejoin restores the pair

Last run in the cloud container, with software rendering: join in 78 ms (first) and 538 ms (second, while the first window was rendering). Frames took about 17 ms. Loopback relay latency is about 1 ms ([relay README](../relay/README.md)).
