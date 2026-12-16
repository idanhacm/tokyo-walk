# Post-processing buffers

```
python3 tools/build.py taito -o preview.html
node tests/post-resources/resources.cjs preview.html
```

Issue #54. With Rich effects on, [`src/post.js`](../../src/post.js) draws
through a full-size view target and a chain of bloom down/up targets (12
render targets in all at 390×844). Turning Rich effects off used to switch to
the direct draw but kept every target, so a phone that turned effects off to
save memory still held them. `renderView()` now calls `postRelease()` on the
direct path, which disposes the targets and clears the uniforms that sampled
them; turning effects back on rebuilds them on the next frame.

The check writes an instrumented copy of the build (hooks on `postTarget`,
`postSetup` and `renderView`), runs it at phone size and:

1. starts with Rich effects off and checks no target is allocated;
2. turns effects on (12 live targets), then off (0 live targets) and compares
   `renderer.info.memory.textures`;
3. repeats on/off five times and checks the texture count stays stable;
4. rotates to landscape with effects on and checks the view target follows
   the drawing buffer, then takes a photo and checks it is not blank;
5. reloads with float render targets unavailable and checks the fallback
   allocates nothing and marks post-processing as failed.

Any script error, HTTP request or WebSocket attempt fails it.

Texture counts include the city's own textures, so they move as the ward
grows; what matters is the gap between on and off.

| | effects on | effects off | 5 on/off cycles |
|---|---|---|---|
| before (0fda93f) | 12 targets, 121 textures | 12 targets still held, 125 textures | 125 / 125 |
| after | 12 targets, 140 textures | 0 targets, 128 textures | 142 / 130, stable |
