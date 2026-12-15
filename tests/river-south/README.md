# Second Sumida approach: fixtures on land

```
python3 tools/build.py taito -o preview.html
node tests/river-south/fixtures.cjs preview.html
```

Issue #52. The mapped road from the junction at (-2.4, 223.9) runs through
(34.7, 246.4) and (57, 260) to the ward border at (71.4, 268.4), and only its
first 22 m are on land. This check runs
[../river-approach/fixtures.cjs](../river-approach/fixtures.cjs) against that
polyline: an instrumented copy of the build records every road surface (each
floor rectangle sampled along both long edges and the centre line), lamp, car
and signal; the area is unloaded via Shinobazu Pond and rebuilt twice; and
nothing within 13.5 m of the approach may stand in water or overhang the bank
by more than 0.5 m. It runs strictly, so a wet fixture anywhere in the area
loaded around the Sumida River stop also fails it, which covers the #47
approach too.

[`wards/taito/layers/river-approach.js`](../../wards/taito/layers/river-approach.js)
now takes each approach as a polyline from its inland junction. It measures
once per approach and road kind how far the road stays dry (its centre line
and both outer pavement edges, every 0.25 m), keeps that much, and draws the
wholly submerged segments with zero length, so they place nothing. The map,
water, collision, border and all other roads are unchanged, and the work runs
when a sector loads, never per frame.

## Results, 15 December 2026

| Approach | Dry length (centre / with pavements) | Fixtures over water before | After |
| --- | --- | --- | --- |
| #47, toward (211.8, 66.7) | 17.25 m / 17.0 m | 0 (fixed in 7fb6423) | 0 |
| #52, toward (71.4, 268.4) | 22.0 m / 22.0 m | 60 | 0 |

Before, on 2bdd424, the wet fixtures on this approach included lamps at
(20.0, 249.0), (45.6, 241.5) and (46.1, 264.9), signals at (36.3, 236.1) and
(33.1, 256.7) and a car at (29.3, 233.6), plus 54 road surfaces. After, the
approach keeps 24 surfaces, 2 lamps, 1 car and 1 signal, all on land, and the
whole loaded area has no wet fixtures. Not yet covered: an on-foot walk to this
bank and back like `tests/taito-seam/walk.cjs` does for #47.
