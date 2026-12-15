# Phone touch benchmark

An opt-in check of the pauses a phone player feels while travelling between a
dense market and reflective water. It is not part of CI and does not change the
game or `tools/smoke.cjs`.

```
python3 tools/build.py taito -o preview.html
node tests/mobile-route/bench.cjs preview.html            # 3 passes at device scale 3
node tests/mobile-route/bench.cjs preview.html --passes 1 --scale 1 --json bench.json
node tests/mobile-route/bench.cjs --fixture preview.html  # a broken copy must fail
```

Install Playwright first as described in CONTRIBUTING.md.

## What it does

The page opens with empty storage in a 390 × 844 portrait viewport with touch
input and a phone pixel ratio. This is **emulation in headless Chromium**, not a
phone. The load time runs until the touch stick is visible.

Each pass uses only visible controls. It taps the minimap and a stop to travel
from spawn to Nakamise, then to Shinobazu Pond, then back to the first stop. At
each destination it holds the stick forward for 2.5 s and swipes to look. After
release the minimap must stay still for 1.5 s. At the pond it rotates to
landscape and taps the light button, then returns to portrait. In every
orientation the canvas must fill the screen, and the stick, minimap and action
buttons must be on screen and topmost. Travelling back to the first stop is the
reset, and each pass must end there.

The run fails on a script error, a stuck control, an unreachable control, or any
HTTP or WebSocket attempt. `--fixture` builds a temporary copy that keeps the
stick held after release, opens a WebSocket and throws. It passes only if all
three are reported.

## Reading the table

- **travel ms**: from tapping a stop until the first frame is drawn there.
- **drawn n, median, p95, worst**: intervals between frames that WebGL drew while
  the stick or a swipe was active. The game draws only when something changes,
  so idle frames are left out of these columns.
- **idle n, idle median**: all animation frames during 1.5 s with no input,
  after the motion test.

Pass 1 and the last pass run on the same renderer, so compare those two
for regressions such as caches that grow during repeated travel. Numbers from
software rendering are only comparable on the same machine.

Sample on a 4-core cloud container, 15 December 2026: headless Chromium
158.0.8127.88, renderer ANGLE SwiftShader (software, no GPU), device scale 3.
Load to controls took 8.2 s.

| Pass | Leg | travel ms | drawn n | median | p95 | worst | idle median |
|---|---|---|---|---|---|---|---|
| 1 | Nakamise | 1528 | 16 | 767 | 967 | 967 | 17 |
| 1 | Shinobazu Pond | 2088 | 21 | 383 | 433 | 450 | 17 |
| 1 | Kaminarimon | 2078 | 0 | – | – | – | 17 |
| 3 | Nakamise | 1266 | 16 | 750 | 1050 | 1050 | 17 |
| 3 | Shinobazu Pond | 613 | 20 | 367 | 500 | 500 | 17 |
| 3 | Kaminarimon | 1829 | 0 | – | – | – | 17 |

The median motion interval was 575 ms in pass 1 and 558 ms in pass 3. The
first trip to the pond is slower than later ones because its buildings are
loaded then.

## The same check on a real phone

Open the offline build on the phone in airplane mode, from a clear browser
profile. Repeat the route above three times: map to Nakamise, stick and swipe,
map to Shinobazu Pond, stick and swipe, rotate, tap the light, rotate back, map
to the first stop. Note any pause you can feel while moving or after a tap. In
desktop Chrome remote debugging, a Performance recording of the phone tab shows
the same frame intervals. Keep recordings and traces out of Git.
