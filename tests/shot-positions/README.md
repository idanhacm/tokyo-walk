# Screenshot positions

`positions.cjs` checks that `tools/shots.cjs` photographs the spot each
filename names, offline:

```
python3 tools/build.py taito -o preview.html
node tests/shot-positions/positions.cjs preview.html                    # software rendering: about 2 minutes for a short case
node tests/shot-positions/positions.cjs preview.html --metal --jobs 4   # on a Mac, about half a minute
node tests/shot-positions/positions.cjs preview.html --only=mixed,race  # some of the cases
```

`--tool other.cjs` checks another copy of the tool, such as an older one.

The tool asks for a spot by setting the page's `#at=` link. After a map stop
the last link could still be in the address, and setting the same link again
fires no `hashchange`, so the walker stayed at the stop. The tool now clears
the link, waits for the game to see that, and then asks. It also reads the
position back before each picture and stops with an error if the spot was not
reached. A blocked spot still moves the walker to the nearest clear ground,
and the output says how far.

The test runs the tool on temporary copies of the ward that expose the walker
and camera. `trace.cjs` notes both at each screenshot, independently of the
tool's own check. The walker must be within 0.2 m and 1 degree of the spot, or
of the stop in the ward's list, in the light the filename names. The camera
must face the same way, at the walker's eye or up to 6 m straight behind. Every case also checks the filenames, the image size, that one
page served the whole run and that nothing used the network.

- **mixed** visits stop 9 and Bentendō's doors, 87 m away, in all three lights,
  with the game's periodic save off. The last link must still be in the address
  at the stop.
- **saves** repeats that with the save running constantly. A save clears a link
  the walker has left, which hid the fault at some timings.
- **race** saves just as the game hears of a new link. Clearing the link and
  setting it in one step fails here.
- **night** takes only the doors, at night, in a fresh browser.
- **repeat** takes one spot across the three lights.
- **spots** takes two spots in two lights with `--plain` and `--hud`.
- **stops** takes the default route in daylight.
- **ignored** uses a copy of the ward that follows each link only once. The
  tool must fail and name the spot, without saving the wrong view.

On 28 December 2026, on 841a303 with Chromium 153, the tool before this change
photographed the doors from stop 9, 87.0 m away, at golden hour and night.
