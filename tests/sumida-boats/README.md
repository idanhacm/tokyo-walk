# Boats on the Sumida

`turns.cjs` checks that boats round the river's bends smoothly and that their
wakes stay astern, offline:

```
python3 tools/build.py taito -o preview.html
node tests/sumida-boats/turns.cjs preview.html           # software rendering
node tests/sumida-boats/turns.cjs preview.html --metal   # on a Mac
```

A boat's lane is made of straight runs of about 25 m. Its heading was that of
the run it was on, so at each knot the hull turned at once and the wake, laid
from the stern, jumped sideways. The heading is now that of the chord between
the points 15 m behind and ahead along the lane. Places, speeds and times are
the same, and a pose still depends on the time alone.

The test opens a temporary copy of the ward that hands over its boats, and
places them in one task, so no frame moves them in between. It checks the
following:

- **Every knot.** On the four lanes in use, a step across each interior knot at
  15 and 60 Hz, and every 1/15 s step of the whole run with both ends, turns at
  most 0.5 degrees.
- **The drawn bus.** At knots 78 and 51 of lane 0.38 it reads the bus's
  instance matrix and the wake's inputs. The wake's origin moves at most 0.5 m
  in 1/15 s.
- **Bows and wakes.** All six runs, up and down the river, point the way they
  move, and each wake starts at its own boat's stern.
- **Due west.** On a made-up lane that crosses 180 degrees the heading does not
  jump. No lane on this river gets there.
- **Water.** Every 5 m, the lane is on the water. Points of the hull outside
  the river's outline are counted and printed.
- **Return.** The same moment gives the same poses after two trips to the pond.

On 28 December 2026, on 841a303, 335 of 584 knots turned over 0.5 degrees in a
step, at most 4.41, and the wake origin moved up to 1.12 m. With the change the
most is 0.07 degrees and 0.31 m, which is the bus's own way in 1/15 s.
