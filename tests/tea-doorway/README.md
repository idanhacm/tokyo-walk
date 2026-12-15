# Tea stall doorway

```
python3 tools/build.py taito -o preview.html
node tests/tea-doorway/doorway.cjs preview.html
```

Issue #53. The west Nakamise tea stall (bay 9) is framed by two lacquered
inner posts at local (±1.1, -0.26) and two red outer posts at (±2.35, 0.15).
They were drawn but had no collision, so a walker could stand inside them.
[`wards/taito/layers/tea-stall.js`](../../wards/taito/layers/tea-stall.js) now
registers each post with `obstacle()` at its visible size (0.14 m square inner,
0.17 × 0.2 m outer). The curtain, sill, counter, kettle and signs are unchanged,
and so is the shared collision code.

The check writes an instrumented copy of the build to a temporary folder
that exposes the game's own `clear()`, then:

1. probes `clear()` at all four post centres (must be blocked) and across the
   opening, the curtain line and the sill (must be clear), and reports the
   clear width between the inner posts;
2. walks head-on and diagonally at each inner post from the lane and from
   inside: the walker's centre must never enter the post's square footprint
   (sliding past is fine), and S must back out;
3. walks from the lane through the middle of the opening to the counter and
   back;
4. loads a saved spot planted at the right inner post's centre and checks
   the game's safe placement moved the walker out of it.

Any script error, HTTP request or WebSocket attempt fails it.

## Results, 15 December 2026

| | Before (2bdd424) | After |
| --- | --- | --- |
| `clear()` at the four post centres | true | false |
| Saved spot at a post centre resumes | inside the post (0.00 m) | 0.50 m away |
| Walker centre inside a post during the approaches | yes (left post, head-on) | never |
| Clear width between the inner posts | 2.22 m | 1.78 m |

The 1.78 m is the width a walker's centre can use: the posts are 2.06 m
apart inside, less the 0.21 m walker radius on each side, give or take the
probe spacing. The tea kettle check (`tests/tea-kettle/kettle.cjs`), which
walks in and out by keyboard, touch and gamepad, still passes.

Remaining, not changed here: the game tests five points 0.21 m apart around
the walker, so near a thin post's corner a walker can come within about
0.1 m of its centre. That belongs to the shared collision code.
