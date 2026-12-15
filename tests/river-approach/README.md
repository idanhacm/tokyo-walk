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

The fix (keeping the street on land at the bank) is tracked in issue #47.
Until it lands the test fails, so it is not yet part of CI.
