# Shared walker protocol, version 1

This defines how two or more walkers in one room agree on where each other stands and which way they face. It covers the messages only. The relay, its hosting and the in-game avatars are separate tasks ([#34](https://github.com/idanhacm/tokyo-walk/issues/34), [#35](https://github.com/idanhacm/tokyo-walk/issues/35), [#30](https://github.com/idanhacm/tokyo-walk/issues/30)). [protocol.mjs](protocol.mjs) implements it without Three.js, a transport, timers or storage. Run its tests with `node --test multiplayer/protocol.test.mjs`.

## Coordinates and units

Poses use the ward frame from [docs/ward-format.md](../docs/ward-format.md) and `wards/<slug>/scene.js`. Taitō is ward **13106**.

| Field | Meaning | Unit and precision | Valid range |
| --- | --- | --- | --- |
| `x` | East of the ward origin | metres, 0.01 | ±20,000 |
| `z` | South of the ward origin | metres, 0.01 | ±20,000 |
| `yaw` | Heading, clockwise from north | radians, 0.001, wrapped to (−π, π] | ±π |
| `pitch` | Look up (+) or down (−) | radians, 0.001 | −1.45 to 1.46, matching the camera clamp |
| `seq` | Sender's sample counter | integer, strictly increasing per peer | 0 to 2³¹ − 1 |

Senders quantize before encoding, so every receiver stores identical numbers. At this precision the error is at most 5 mm in position and 0.03° in angle.

## Messages

Every message is a single JSON object of at most **1,024 bytes** in UTF-8, with `v` (version) and `t` (type). Unknown fields are rejected, so no names, chat or stored identifiers can ride along.

| Type | Direction | Fields | Purpose |
| --- | --- | --- | --- |
| `join` | client → relay | `ward`, `room` | Ask to enter a room. `room` is 1–32 characters of `a-z`, `0-9` and `-`. No account or name is sent. |
| `welcome` | relay → client | `ward`, `room`, `id`, `peers` | Assign a temporary peer ID (`p` followed by 1–11 base-36 characters) and list the other peers, each with their last `seq` and `pose`. A room holds at most 8 peers. |
| `move` | both | `seq`, `x`, `z`, `yaw`, `pitch`, and `id` when relayed | A client sends its pose without `id`. The relay adds the sender's `id` before forwarding. |
| `presence` | relay → client | `peers` | The IDs currently in the room. Receivers drop any peer not listed. |
| `leave` | both | `id` when relayed | A client leaves. The relay forwards it with the leaving peer's `id`. |
| `error` | relay → client | `reason` | One of `version`, `invalid`, `size` or `full`. |

Example of two walkers meeting at Kaminarimon:

```
A → relay  {"v":1,"t":"join","ward":13106,"room":"kaminarimon-1"}
relay → A  {"v":1,"t":"welcome","ward":13106,"room":"kaminarimon-1","id":"p1","peers":[]}
A → relay  {"v":1,"t":"move","seq":1,"x":-25.61,"z":-34.9,"yaw":0.076,"pitch":0.197}
B → relay  {"v":1,"t":"join","ward":13106,"room":"kaminarimon-1"}
relay → B  {"v":1,"t":"welcome","ward":13106,"room":"kaminarimon-1","id":"p2","peers":[{"id":"p1","seq":1,"pose":{"x":-25.61,"z":-34.9,"yaw":0.076,"pitch":0.197}}]}
relay → A  {"v":1,"t":"presence","peers":["p1","p2"]}
A → relay  {"v":1,"t":"move","seq":2,"x":-19.74,"z":-112,"yaw":0.076,"pitch":0.05}
relay → B  {"v":1,"t":"move","id":"p1","seq":2,"x":-19.74,"z":-112,"yaw":0.076,"pitch":0.05}
```

## Receiving rules

- **Unknown version:** drop the message. A relay answers a client with `error` `version` and closes the connection. Version 2 will use a new `v` and must not reuse fields with a different meaning.
- **Invalid or oversized:** drop it. Invalid covers non-finite or out-of-range numbers, malformed IDs, unknown fields and non-integer sequence numbers. JSON cannot carry NaN or Infinity, so they arrive as `null` and fail. A relay may answer with `error` `invalid` or `size`.
- **Stale or duplicate:** for each peer, keep the highest `seq` seen and ignore any `move` with an equal or lower one. Every receiver then converges on the same last valid pose, whatever the delivery order.
- **Gaps in `seq`:** a relay may skip moves for receivers far from the sender (interest management), so sequence numbers can jump. Receivers keep the highest one seen, as above; nothing needs to be re-requested.
- **New session:** a rejoining client receives a new temporary ID, so its sequence starts again at 0 without colliding with the old one. IDs are never stored and never reused within a room's lifetime.

## Update rate and traffic

Send `move` at up to **10 Hz** while the pose changes by more than 2 cm or 0.005 rad, plus one sample when movement stops. A standing walker sends nothing. The relay sends `presence` when membership changes and every 5 seconds, and drops a client that is silent for 15 seconds. The client should send its current pose at least every 5 seconds as a keepalive.

A relayed `move` measured **94 bytes** in the worst case tested (four-digit coordinates, negative yaw, a 6-character sequence number and a 4-character ID). Most are 75 to 90 bytes. At 10 Hz that is under 1 KB/s of payload per moving walker to each listener, before transport framing. A room of 8 continuously moving walkers delivers at most about 7.5 KB/s to each client.

## Privacy

The protocol carries game coordinates only. It has no account names, chat, credits, device identifiers or real-world location. Temporary IDs exist only while a client is connected. Nothing here requires a service, key or network call to test.
