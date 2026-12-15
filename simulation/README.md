# Resident memory simulation

`residents.mjs` shows offline that fictional residents keep separate memories. There is no model, network, clock, storage or real person's data. Lines come from a small scripted set, chosen by a seeded generator.

```sh
node --test simulation/residents.test.mjs
node simulation/residents.test.mjs --transcript
```

- **Witnessing:** `observe()` gives a fictional event only to residents within 6 m. Others cannot recall it.
- **Sharing:** `talk(a, b, { share })` lets `a` tell only events it remembers. The listener stores them as *heard*, with the teller recorded. Small talk never mentions private events.
- **Bounds:** at most 16 memories per resident, oldest first out. Memories expire after 600 s or the event's own TTL. A conversation is capped at 4 turns of 3 s. It ends when the two are over 3 m apart, or after 15 s with nothing new.
- **Reproducibility:** the same seed and calls give the same transcript. A new world shares no state with an old one.

Sample transcript, with a tea seller and a visitor at Nakamise and a sweeper near Hōzōmon. They meet, part, the visitor and sweeper witness a kite at Hōzōmon, then they reunite:

```
   0 s  tea-seller  Hello again.
   3 s  visitor     The breeze from the river is nice.
   6 s  tea-seller  The lanterns look bright today.
   9 s  visitor     Take care.
 192 s  visitor     Hello again.
 195 s  tea-seller  The breeze from the river is nice.
 198 s  visitor     Did you hear? A paper kite got caught on the Hōzōmon roof and a child cheered when it fell free.
 201 s  tea-seller  See you around Nakamise.
Encounter: 4 turns (turn cap). Reunion: 4 turns (turn cap).
tea-seller: 5 memories
visitor: 5 memories
sweeper: 1 memories
```

## Shared room dialogue

`room-dialogue.mjs` generates each resident line once per room and delivers the same ordered lines to every listener within 8 m of either resident. Viewers in other rooms hear nothing. A late joiner gets only lines generated after joining: no history and no memories. The joiner cannot start a second conversation while one runs.

```sh
node --test simulation/room-dialogue.test.mjs
node simulation/room-dialogue.test.mjs --tables
```

A conversation stops at 4 lines, at a slow line (over 2.5 s), or when the last nearby listener leaves. A provider failure becomes a scripted line, and the talk continues. Once the room's call budget is spent, every line is scripted. The tests use a scripted provider that records each call with synthetic token counts. No real provider, key or account is involved.

| Spectators | Provider calls | Lines delivered | Wall time at 600 ms per line |
| --- | --- | --- | --- |
| 1 | 4 | 4 | 2.4 s |
| 2 | 4 | 8 | 2.4 s |
| 8 | 4 | 32 | 2.4 s |

The budget uses the hypothetical rates in `tools/resident_budget.py`: USD 1 per million input tokens, 0.25 cached and 4 output.

| One room-hour | Calls | USD per room-hour | USD per listener |
| --- | --- | --- | --- |
| Quiet: 1 listener, a talk every 5 minutes | 48 | 0.0096 | 0.0096 |
| Busy: 8 listeners, a talk every minute | 240 | 0.0491 | 0.0061 |

### Minimum server-side provider interface

`generate({ room, speaker, role, recent, memory, maxOutputTokens })` returns `{ text, inputTokens, cachedTokens, outputTokens, ms }`. It runs only on the server, holds the key there, and receives only the speaking resident's role, its own memories and the last 6 shared lines. It never receives viewer IDs, names, credits or chat.

### Owner choices before a live model trial

- Provider and model, and the per-room and global spending caps (`budgetCalls`).
- Acceptable line latency (`timeoutMs`) and whether a slow line ends the talk or falls back to a script.
- Whether lines are moderated or filtered before delivery, and how long, if at all, room logs are kept.
- Where the server runs. It goes with the relay hosting decision in [multiplayer/HOSTING.md](../multiplayer/HOSTING.md).

## One allowance shared by all rooms

`shared-budget.mjs` wraps the injected provider in a single call counter that
every room in a simulation shares. A slot is reserved before the provider is
awaited, so two rooms racing for the last slot never both reach it. A denied
turn gets the room's scripted failure line, heard once by every listener in
that room. Recreating a room keeps the count; only a new `sharedBudget()`
resets it. The wrapper keeps counters (attempted, admitted, denied, failed)
and never prompts, histories or listener IDs.

```
node --test simulation/shared-budget.test.mjs
node simulation/shared-budget.test.mjs --tables
```

With two rooms running twelve four-line conversations each, the fake got 80
calls and 16 scripted lines before (each room capped itself at 40). With a
shared allowance of 40 it gets 40 calls, and 56 turns are scripted.
