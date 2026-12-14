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
