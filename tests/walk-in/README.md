# Walk-in shops

```
python3 tools/build.py taito -o preview.html
node tests/walk-in/enter.cjs preview.html
```

Most open shop bays have a real room behind the glass
([../../wards/taito/layers/shop-kinds.js](../../wards/taito/layers/shop-kinds.js),
`storeRoom`): the shell and glass come from `store-rooms.js`, the furniture from
`store-retail.js` (tea, mart, books, florist, bakery) and `store-dining.js`
(ramen, cafe, izakaya). The room is cut out of the building's solid outline
(`opening` in `src/engine.js`); the glass beside the door and solid furniture
are obstacles.

The test writes an instrumented copy of the build to a temporary folder and
moves the player with the game's own `step()` while W is held. Near Iriya and
Kaminarimon, for the nearest shop of up to five kinds with a free doorstep:

- walking straight in from just outside the door reaches at least 1.1 m behind
  the glass (every room keeps its entry clear), and walking back out reaches
  the pavement;
- walking at the glass beside the door stops in front of it;
- walking at the side wall from inside stops inside the room;
- the middle of every solid piece of furniture is not walkable.

A second page reaches Iriya by way of Yanaka, so the sectors load in another
order, and must find the same shops. Page errors and any HTTP or WebSocket
attempt fail the test.
