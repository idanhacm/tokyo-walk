# Pond reflection fade

`fade.cjs` checks the reflection cross-fade at Shinobazu Pond, offline:

```
python3 tools/build.py taito -o preview.html
node tests/pond-reflection/fade.cjs preview.html
```

Every animation frame is stamped with whether WebGL drew to the screen or into
the reflection's 512 × 320 render target. The test unticks "Rich effects":
with them on, every frame draws the view into a target first (src/post.js).
The reflection itself works the same either way. The test checks the
following:

- **Fade while still.** A key is held only until one frame refreshes the
  reflection, then released. Frames must keep drawing until the 220 ms fade
  ends. Drawing must then stop: the last 1.5 s of a 6 s wait must draw
  nothing, which leaves room for CI frames that take over a second. This runs in daylight, golden hour
  and night.
- **Snaps.** After a light change, three round trips by map between Nakamise and
  the pond, or a change to portrait, drawing must stop at once. Each of these
  replaces the reflection rather than fading from the old place.
- **Render targets.** The round trips must create no new framebuffers.
- **Benchmark.** A slow pan, a short step and a rapid drag turn print drawn
  frames, reflection updates, and the median and p95 interval between drawn
  frames.

Before the fix, `tick()` in src/walk.js cleared `dirty` after `reflectWard()`
asked for another frame. A fade then froze part-way as soon as the player
stopped, and finished only on the next movement. On 15 December 2026, with
SwiftShader at 960 × 540, the old build drew 0 frames after release in all three
light modes. The new build drew 1–2 frames and stopped drawing 480–580 ms after
release. Software frames take 200–300 ms here, so the fade spans one or two of
them. The slow pan refreshed the reflection on 10 of 13 frames with a median
interval of 283 ms. The short step refreshed it on none of 7 frames (183 ms),
and the rapid turn on 6 of 18 (200 ms).

Since 15 December 2026 (evening) a device that draws faster than 20 frames a
second captures the reflection again after every 5 cm of walking and shows
each capture at once, because reprojecting an older capture is exact for a
turn but drags reflected lights behind a step and then jumps. Software
rendering stays on the 62 cm steps and the fade above, so this test still
covers them. Stars are left out of the capture, and water and wet streets
widen their highlights where the ripples change faster than a pixel.

Since 16 December 2026 the frame pace that picks between the two counts only
frames drawn back to back, each up to a quarter second. CI's software WebGL
queues some frames in 17 ms and then waits seconds for the next; the old pace
skipped every gap over 0.2 s, took CI for a fast device and left no fade to
test. Fade frames are now counted by frame stamp from two after the release
(the release frame itself drew with the key down), not from when the script
asks, which CI could delay past the fade.

CI still failed that way on 0388559 (refreshing frame 17 ms, no fade frames):
averaged, a few 17 ms frames between stalls of seconds still read as fast. A
long frame now sets the pace at once and it eases back over about twenty quick
frames, so a device that stalls every few frames stays on the fade.

CI then failed the daylight fade on ac73a57 alone (golden hour and night
faded): which path the game took still depended on the run's timing. The test
now holds the game's animation frames at least 60 ms apart, as on a slow
device, so the reflection always takes the 62 cm steps and the fade this test
covers. Frame stamps and the release poll still run on every display frame.
The benchmark rows therefore report intervals of 60 ms or more.

CI failed all three fades on 46713d2 (refreshing frame 17 ms, no fade frames,
and every drawn frame counted as a reflection update). The volumetric clouds
(src/clouds.js) march into half-resolution targets on every frame, Rich
effects or not, so the first frame after the key went down already looked
like a refresh and the key came up before the reflection had moved. Only
draws into the reflection's own 512 × 320 target now count as a refresh;
shadow map and cloud passes do not.
