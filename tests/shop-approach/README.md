# The way into a shop

`approach.cjs` checks that bicycles, planters and other kerb props leave open
shop doors open, offline:

```
python3 tools/build.py taito -o preview.html
node tests/shop-approach/approach.cjs preview.html           # software rendering
node tests/shop-approach/approach.cjs preview.html --metal   # on a Mac
```

The street's props are planned once, before any building is made, so the plan
did not know where doors would be. At six of 239 walk-in shops near
Kaminarimon a prop shut the door. The plan now works out each lot's rooms with
`storeForecast()` in `shop-kinds.js`, which takes the steps `house()` will take.
A prop within a metre of the wall that would shut a door slides along the wall,
up to 3 m, to a place clear of the way straight in through the middle, or is
left out. Recycling bins beside a vending machine keep off a door too.

The test runs on a temporary copy of the ward and checks the following:

- **Every door** within 150 m of Iriya and Kaminarimon has a clear sample half a
  metre outside, taken every 5 cm as `clear()` sees it.
- **The six shops**, by key: W walks straight in from 2.2 m outside to at least
  1.1 m behind the glass, and out again on the same line. The glass beside the
  door is solid every 5 cm, and W does not get through it where the goods in
  front leave a place to start. The rooms are furnished, the furniture is
  solid, and the pavement is clear for a metre each way.
- **Props** near both stops stand with every corner off other roads, and with
  their footprint where they are drawn. A bicycle rack and a planter that shut no door stay put.
- **Return.** Two round trips by way of Yanaka give the same shops, props and
  walks.
- **Touch.** The touch stick walks into the bookshop on an emulated iPhone 13.

On 29 December 2026, on 841a303 plus the change, 848 of 31,729 kerb items in the
ward slid and 17 were left out. The rest stand where they stood. A prop that
narrows a door but leaves a gap of 0.55 m or more is not moved.
