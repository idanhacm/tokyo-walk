# Sumida River approach: fixtures on land

```
python3 tools/build.py taito -o preview.html
node tests/river-approach/fixtures.cjs preview.html
```

The mapped road from the inland junction at (138.6, 14.4) runs on over the
river polygon to the ward border at (211.8, 66.7)
([../../wards/taito/seams/sumida.json](../../wards/taito/seams/sumida.json)).
Walkers stop at the bank, but the street used to be drawn all the way out.

The test writes an instrumented copy of the build to a temporary folder. One
recording call at the head of `road()`, `lamp()`, `car()`, `signals()` and
`floor()` logs what each places, in world coordinates; if any of those heads
changes, the test fails instead of passing silently. It unloads the river
sectors by travelling to Shinobazu Pond, travels back to the Sumida River stop
twice, and checks every fixture within 13.5 m of the approach against the
ward's water polygons:

- lamp bases, cars and signal poles may not stand in water;
- road paving, curbs and paint, sampled every 0.5 m along both long edges and
  the centre line, may not reach more than 0.5 m past the bank;
- both rebuilds must place the same fixtures.

Wet fixtures elsewhere in the loaded area are counted for information only.
Any HTTP or WebSocket attempt fails the test.

## Baseline, 15 December 2026 (27ff270)

```
Rebuild 1: 2999 fixtures placed, 87 at the approach (83 surfaces, 2 lamps, 0 cars, 2 signals); 57 over water there, 62 over water elsewhere
  signal at (214.1, 56.5) stands in water
  lamp at (187.1, 61.1) stands in water
  lamp at (163.3, 20.0) stands in water
  ... 54 road surfaces up to 7.5 m past the bank
```

## After the fix

The same layer also stops the second approach farther south; see
[../river-south/](../river-south/). `RIVER_APPROACH` (a JSON polyline, inland
end first) and `RIVER_STRICT=1` let another check reuse this script.

[`wards/taito/layers/river-approach.js`](../../wards/taito/layers/river-approach.js)
stops this one mapped road where its centre line or either outer pavement
edge first meets water, sampled every 0.25 m from the inland junction. The
road now runs 17.0 m from (138.6, 14.4) instead of 90 m; the centre line
alone stays dry for 17.25 m and the walker stops 17.2 m along it. `road()` in
`src/city.js` asks the ward's `landRoad()` hook before laying a road, once
per sector load, never per frame. Every other road, the map, the water, the
border and the collision limit are unchanged.

```
Rebuild 1: 2950 fixtures placed, 38 at the approach (38 surfaces, 0 lamps, 0 cars, 0 signals); 0 over water there, 62 over water elsewhere
Rebuild 2: 2950 fixtures placed, 38 at the approach (38 surfaces, 0 lamps, 0 cars, 0 signals); 0 over water there, 62 over water elsewhere
OK every fixture at the Sumida approach stands on land
```

The 17 m road is too short for street lamps (18 m) or traffic signals (21 m),
so none are placed on it; the junction's own lamps are on other roads. The
seam walk (`node tests/taito-seam/walk.cjs preview.html --capture edge.jpg`)
still reaches the recorded edge and returns, and its view from the edge now
shows open water with no paving or lamps standing in it. CI runs this test
with the seam walk.
