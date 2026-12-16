# Phone touch benchmark

This opt-in test measures pauses while walking and turning at Nakamise,
Shinobazu Pond and Kaminarimon. It runs outside CI. Install Playwright as
described in CONTRIBUTING.md, then run from the repository root.

```sh
python3 tools/build.py taito -o preview.html
node tests/mobile-route/bench.cjs preview.html
```

The default is three passes in headless Chromium with SwiftShader. On macOS,
add `--metal` to request GPU rendering. Check the printed renderer before
comparing runs. For the example below, use the following command with an
empty output directory outside the repository.

```sh
node tests/mobile-route/bench.cjs preview.html --metal --capture ../shots --json ../bench.json
```

Use `--passes 1 --scale 1` for a shorter run. Add `--fixture` to run one pass
on a temporary broken copy. The fixture must report movement after release,
a WebSocket attempt and a script error. The test intercepts socket construction
so even a browser that rejects the port before connecting reports the attempt.

## Route

Start with empty storage in a 390 × 844 portrait viewport at device scale 3.
Load time ends when the controls are available. This is touch emulation.
It does not measure a physical phone.

1. Tap the minimap and travel to Nakamise, then Shinobazu Pond, then
   Kaminarimon. At **each** stop, hold the stick forward for 2.5 seconds,
   release and swipe to turn. The minimap must change for each gesture and
   stay still after release. Each gesture must yield at least one interval
   between drawn frames. Script errors and HTTP or WebSocket attempts fail
   the run.
2. Before leaving the pond, rotate to landscape, tap the light control and
   return to portrait. Check the canvas size and touch targets in both
   orientations. The three gate visits cover golden hour, night and daylight.
3. After the gate walk, `--capture` saves `gate-1.jpg`, `gate-2.jpg` and
   `gate-3.jpg` with touch controls visible, one per pass. Tap Kaminarimon
   again on the map. Its title can stay the same while walking, so compare
   the minimap and heading arrow with the fresh spawn image. The capture
   and reset stay outside the timed leg. Keep captures and JSON out of Git.

## Reading the results

Travel includes the stop tap and the wait for the destination to draw.
The motion columns count intervals between animation frames with WebGL
draws during each gesture. They exclude the gap between gestures. Swipe
steps are sent about 80 ms apart, so a long gap can include time waiting
for input. The worst interval alone cannot establish a GPU stall. Idle
counts all animation frames for 1.5 seconds without input. The per-pass
summary pools the motion intervals across all three stops. Compare the
same legs on the same renderer and remember that lighting cycles each pass.

Sample from 16 December 2026 using headless Chromium 145.0.7632.6,
ANGLE Metal on Apple M4, scale 3. Load to controls took 3.08 s.
Times below are milliseconds. Each row covers the stick and swipe together.

| Pass | Stop | Travel | Drawn n | Median | p95 | Worst | Idle n | Idle median |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | Nakamise | 178 | 232 | 10.3 | 29.2 | 128.4 | 115 | 11.2 |
| 1 | Shinobazu Pond | 192 | 239 | 10.8 | 27.2 | 106.6 | 118 | 10.9 |
| 1 | Kaminarimon | 443 | 245 | 10.6 | 27.2 | 117.8 | 113 | 11.4 |
| 2 | Nakamise | 184 | 241 | 10.5 | 27.6 | 108.5 | 121 | 10.8 |
| 2 | Shinobazu Pond | 136 | 231 | 10.9 | 35.3 | 120.6 | 125 | 10.5 |
| 2 | Kaminarimon | 455 | 240 | 10.8 | 27.5 | 110.1 | 113 | 11.5 |
| 3 | Nakamise | 189 | 239 | 10.6 | 27.2 | 92.5 | 118 | 11.1 |
| 3 | Shinobazu Pond | 150 | 236 | 10.8 | 27.7 | 98.4 | 125 | 10.3 |
| 3 | Kaminarimon | 460 | 218 | 10.9 | 29.2 | 110.5 | 115 | 10.9 |

Pass 1 had a median of 10.6 ms and p95 of 27.2 ms across all three stops.
Pass 3 had a median of 10.8 ms and p95 of 27.2 ms. The old benchmark
accepted zero intervals at Kaminarimon. A temporary test with the gate
draws omitted and the last reset skipped reported both missing gestures
and the wrong spawn view. The normal run had no HTTP or WebSocket attempts.

## Physical phone check

Open a fresh copy of the offline game in airplane mode. Repeat the route
three times, including the stick and swipe at the gate and the final map
reset. Check for pauses, lingering movement, blocked controls and a shifted
spawn arrow. Use a remote browser performance recording for frame intervals.
Keep the recording private.
