# Seams with neighbouring wards

A seam record marks where a Taitō walk can approach a neighbouring ward today,
so a future cross-ward walk has a precise handoff point. It changes nothing in
the game: no ward is added, no boundary moves and no crossing opens.

## Every major road at the border

[border.json](border.json) lists the 24 roads 12.8 m or 19 m wide that meet the
Taitō border, clockwise from north of the ward centre. Each entry has its
compass direction, its local and geographic coordinates, and whether a walker
can follow it to the border today:

- **Walkable to the border (17).** These are on the north, west and south
  sides.
- **Stops at open water (5).** These are on the east and south-east sides. The
  walk ends 26 to 79 m short of the border.
- **Segment lies on open water (2).** The clipped segment is entirely on the
  river.

Each status covers only the clipped segment that touches the border. It uses
the same model as the game: the ward border, open water and building
footprints. Street furniture is not included. Neighbouring wards are not named,
and the far side of every point is unverified. A future seam can start from
one of these points and get a detailed record like the Sumida one below.

## Sumida River crossing

[sumida.json](sumida.json) records the approach from stop 6, Sumida River.

- **Crossing candidate.** A 19 m road (kind 4) runs 90 m from the riverside
  street to the ward border, which it meets at 211.8 m east, 66.7 m south. That
  is 139.7989842° E, 35.7100708° N. It is a **clipped line**, not a walkable
  connection. Over the river the map has the road line but no bridge deck, and
  the game treats open water as solid. Two other roads of the same kind meet
  the border within 700 m and are listed as alternatives.
- **Last reachable point.** 152.6 m east, 24.4 m south, after 17.2 m along the
  road. The next step is open water. It is 72.7 m short of the border.
- **Viewpoint.** 144.5 m east, 18.6 m south, facing 125.5°. It is 10 m inland of
  the last reachable point and looks along the crossing.
- **Walk from the stop.** Three points from stop 6 to the viewpoint, clear of
  building footprints.
- **Uncertainty.** The deck height is unknown, because the map has no elevation
  for the crossing. Street furniture is not in the map; the in-game walk checks
  it. The far side is in Sumida (#7), outside Taitō, and is **unverified**.

[sumida.svg](sumida.svg) is an annotated plan drawn from the same geometry.
[sumida-edge.jpg](sumida-edge.jpg) is the eye-level view from the last reachable
point at 960 × 540 in daylight. It shows the road markings carried over the
water and the river wall at the border.

### Coordinates and sources

Local metres are east and south of 139.796641° E, 35.71067° N. They are zoom-16
Web Mercator tile units multiplied by one scale, 496.519552 m per tile unit, as
in `tools/geography.py`. Round trips through the projection agree to better than
a micrometre. The rounded stored coordinates agree to under 0.5 m. Local metres
match ground distance to within 0.05% here. The gaps to the border are measured
in the map. They are separate from projection error.

The geometry comes from the GSI Vector Tile Experiment, zoom 16. It was clipped
and simplified on 2026-12-14 to the 2020 outline of ward 13106. See
[NOTICE.md](../../../NOTICE.md) for terms and attribution. The map stores no
names or addresses. The crossing is identified by geometry alone.

### Reproduce

From the repository root:

```
python3 tests/taito-seam/seam.py --check      # record and plan match map.json
python3 -m unittest discover -s tests/taito-seam -p test_seam.py
python3 tools/build.py taito -o preview.html
node tests/taito-seam/walk.cjs preview.html   # walk out and back in the game
```

`seam.py --write` regenerates the record, the plan and the border list after a
map refresh.
`test_seam.py` checks the following:

- projection round trips;
- that swapped east and south axes are caught;
- that an endpoint moved 5 m inland no longer counts as on the border;
- that a staging point 30 m past the border is rejected as outside the ward;
- that the step past the last reachable point is open water.

`walk.cjs` travels to stop 6 by the map and walks the recorded route with W. It
uses a spot link at the player's own position only to set each heading. Then
it walks toward the crossing until the game stops the player. On 2026-12-15 the
walk stopped 0.2–0.4 m from the recorded point, and it returned to the stop
with no network requests. Add `--capture edge.jpg` to save the eye-level view.
