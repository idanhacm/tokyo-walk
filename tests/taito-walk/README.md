# Kaminarimon to Sensō-ji

This offline regression uses one route, the west tea stall and 12 named cameras. At walking speed it covers 1,083 m in ten simulated minutes, from the gate to the temple, back and out again. The analog stick follows the same coordinates at any frame rate. Collision, footsteps, streaming and camera movement run in the game. A deviation above 24 cm fails the profile.

Use Node 22+ and the same Playwright Chromium as the other browser tests. From the repository root run

```sh
python3 tools/build.py
python3 tools/check.py --snapshot
node --test tests/ground-samplers/probe.test.cjs tests/taito-walk/route.test.cjs
node tools/check-street.mjs
node tools/check-map-pack.mjs
node tests/taito-walk/run.cjs index.html captures --limit16
node tests/taito-walk/run.cjs index.html timings --profile
node tests/taito-walk/run.cjs index.html phone --profile --phone
```

Each run instruments a temporary copy. The shipped HTML keeps the original game entry point. The date is fixed at 2026-12-21. The reference run freezes moving life before startup, retaining the game's location and light seeds, and emits matched day, golden hour and rainy night PNGs. Each lighting run starts fresh. Weather is pinned for each run. The optional profile plays the rainy night walk with moving life enabled. It keeps screenshots outside the timing loop. The mobile viewport is an emulation and cannot predict thermal throttling on a phone.

Use `--limit16` to request the 16-unit graphics path on larger GPUs. The test measures the active sampler elements after linking, including arrays. It checks submitted draws and shader errors. Pass `--metal` on macOS for a native Metal check and inspect the reported GPU. Neither a forced capability nor a software renderer proves driver compatibility.

Profile JSON includes browser, renderer, viewport, load time, motion intervals, peak draw and triangle counts, and per-second samples. Pass totals separate shadow, glass, ground/water and primary view with postprocessing. Live geometry and texture counts and the optional JavaScript heap estimate are not GPU byte measurements. Ten preflight cycles check that disabling Rich effects releases the glass and bloom targets. Compare the same resolution and graphics settings on the same device.

## Wider release checks

```sh
node tools/smoke.cjs --full index.html
node tests/pin-resume/pin.cjs index.html --only=desktop,touch
node tests/pin-resume/pin.cjs index.html --only=saves,blocked
node tests/frame-draws/draws.cjs index.html
node tests/post-resources/resources.cjs index.html
node tests/people/people.cjs index.html
```

Retest the earliest saved build under identical conditions when a material changes. Inspect both an oblique shop window and a door from the street, and watch for a reflection switching to the wrong building when entering the market.

## Street interactions

Run `node tools/check-street.mjs` before the browser walk. It uses the actual Three.js geometry and action code with a stand-in renderer. It covers moving glass, the two door tracks, a blocked doorway, hand contact, three overlapping targets, occupied seats, a save and reload while seated, the single tea tin, and loose objects on tile and asphalt. It repeats the checks with reduced motion. The instrumented walk also checks that landmark lamps clear the mouths of recycling bins.

For a visual check, use a fresh solo save. Repeat with sound enabled and in rain.

1. At Kaminarimon turn around and find the drink machines beside the Hall of Fame. Pick up the small carton, drop it and look down. The carton should settle without rolling. A full can should bounce differently from an empty one. Pick the can back up and verify its label and tab.
2. Take the can to Sumida River. Face a bench with a blue-banded bin, sit and reload. Drink and reload again. Check that the tab stays open and a second drink is unavailable. Stand, face the bin from the path and recycle. Confirm the can leaves the hand and stays gone after a reload.
3. At Nakamise face a sliding door from both sides. Close it while someone is passing. Approach the pull with empty hands, then with a drink. The hand should follow a nearby pull when free. The door should reopen if the threshold is occupied.
4. Set a personal map pin. Pick up the tea beside the tasting cups, turn the label, lower the tin and put it back. Take it a second time. Check that your pin survives. Deliver the tin to the east fan stall, read the note and reload. There should be one tin on the destination tray and none at the original counter.
5. Repeat with site storage blocked. The same actions should work for the session. A reload starts a fresh session.

Loose objects are session-only. The saved drink records whether it is full or empty. Sitting restores only if the saved standing point is near the same bench and the seat is available. During a tea transfer the last completed handoff owns the tin.
