# Frame time readout draw counts

"Show frame time" (Help) reports the draw calls and triangles of the last
drawn frame. Until this fix it showed only the main view, because three.js
reset its counters on every `render()` call, so the shadow map update and the
reflection capture were left out. The counters now reset once per drawn tick,
at the start of `shadow()` in src/engine.js, so the readout covers every pass.

```
python3 tools/build.py taito -o preview.html
node tests/frame-draws/draws.cjs preview.html            # 960 × 540
node tests/frame-draws/draws.cjs preview.html --phone    # emulated iPhone 13
```

A wrapper that exists only in the test counts WebGL draws per animation frame,
both on screen and into render targets. After each pass the view goes still,
and the readout must match the last drawn frame: calls exactly, and triangles
within display rounding.

Results on 15 December 2026, at 960 × 540 in headless Chromium with software
WebGL. "Before" is the readout on 4942eb6; WebGL figures are from the fixed
build:

| Pass | Readout before | Readout now | WebGL (on screen + offscreen) |
| --- | --- | --- | --- |
| Stop 2 Nakamise, arrival | 761 draws · 918k | 1384 draws · 1816k | 1384 (761 + 623) |
| Stop 9 pond, arrival | 131 · 60k | 346 · 126k | 346 (131 + 215) |
| Pond, golden hour | 131 · 60k | 301 · 112k | 301 (131 + 170) |
| Frame reusing the reflection | matched | 347 · 131k | 347 (347 + 0) |
| After a photo | matched | 344 · 130k | 344 (344 + 0) |
| After 3 map round trips | 131 · 60k | 346 · 126k | 346 (131 + 215) |

Toggling the readout off and on draws only the two frames for opening and
closing Help. The readout still says "Still" when nothing moves. The emulated
iPhone 13 run matches in every pass as well.
