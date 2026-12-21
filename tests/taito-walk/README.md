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
