# Nakamise display bounds

This opt-in experiment for #44 compares the 50 m market batches with
per-shop batches for lacquerware, rice crackers and textiles. The smaller
bounds let Three.js skip stock outside the camera frustum. Every visible
material in a separate batch also costs a draw call.

Use the Playwright installation in CONTRIBUTING.md. The default uses
SwiftShader. On a Mac, add `--metal` to both runs and check the renderer
printed by Chromium. Use separate empty directories for captures.

```sh
python3 tools/build.py taito -o preview.html
out=$(mktemp -d)
node tests/market-draws/route.cjs preview.html --capture "$out/block"
node tests/market-draws/route.cjs preview.html --local --capture "$out/shop"
```

Both commands instrument a temporary copy. Only `--local` wraps the three
display functions with `combine()` before they request buffers. The source,
offline build and existing fan batches stay intact. Omit `--capture` for timing
alone. Alternate the order on repeat runs and avoid other GPU loads.

## Reading the report

The camera follows eight segments at eye height from stop 2. The test uses
fixed positions per frame so a slower build covers the same ground. It checks
clearance at each sample. Each pair in `segments` gives the mean draw calls and
triangles per frame, including shadow and reflection passes. The test resets
Three.js counters once per segment and samples frame intervals in the page.
Metal uses 40 steps per segment and software uses six. Compare like with like.
The orientation change and touch swipe use Chromium emulation. The test fails
on script errors, HTTP or WebSocket attempts, blocked paths, a failed turn
or resource counts that change between the second and third returns.

Capture names use lighting mode (0 day, 1 golden hour, 2 night) and view
number. Views 0–8 follow the path below. Views 9 and 10 look inside the
textile and rice-cracker shops. Screenshots run outside the timing loop.

## Result on 8b2d3e1

Keep the existing batches. The extra calls on the street outweighed the
case for splitting the stock. The motion tests showed no consistent win.

Chromium 145, Apple M4 Metal, 960 × 540. One daylight pass produced the
following counts including offscreen work.

| Segment | Block calls | Shop calls | Block triangles | Shop triangles |
| --- | ---: | ---: | ---: | ---: |
| Approach | 796 | 895 | 825,439 | 818,913 |
| Turn west | 762 | 806 | 725,442 | 695,114 |
| Enter | 786 | 789 | 612,698 | 581,703 |
| Look left | 849 | 851 | 591,052 | 545,562 |
| Face back wall | 846 | 848 | 589,872 | 544,981 |
| Back out | 771 | 772 | 598,526 | 567,713 |
| Turn south | 927 | 941 | 696,130 | 655,505 |
| Walk south | 913 | 943 | 663,895 | 647,292 |

A separate timing replay used the same waypoints without draw counters,
with two day/night pairs per load. Loading block, shop, shop, block gave
2,560 intervals per build. The average changed by just 0.01 ms.

| Grouping | Median | p95 | Mean | Over 20 ms |
| --- | ---: | ---: | ---: | ---: |
| Block | 10.5 ms | 26.1 ms | 11.96 ms | 6.25% |
| Shop | 10.7 ms | 25.9 ms | 11.95 ms | 6.37% |

An earlier replay with an abrupt heading reset at the start of each pass
gave 10.6 / 24.3 ms median / p95 for the block and 10.5 / 25.1 ms per shop.
Splitting just the lacquerware on that replay gave 10.6 / 25.6 ms against
10.6 / 25.4 ms for its control. The replay above starts facing north.

One `tools/perf.cjs` sweep per build with `--width 960 --height 540 --frames 12`
on SwiftShader put the Nakamise median at 822 ms for the block and 662 ms
per shop. The slowest frame rose from 1,137 to 1,167 ms. The median across
all 16 stop medians rose from 360 to 400 ms. This short software run turns
for a fixed frame count, so timings also affect which angles get sampled.

All three market–pond–market trips ended at 1,390 geometries for the block
and 1,520 per shop, with 104 textures each. All 11 daylight views matched
pixel for pixel. In the golden hour and night views, small lighting differences
remained. The keyboard approaches and retreats showed no missing or doubled
shelves. The printed rear shelves still look flat at close range. The trial
added 184 bytes. The shipped offline file stays at 16,833,582 bytes.
