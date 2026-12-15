# Nakamise sign lighting

For #56, run with Playwright and Chromium. The optional last argument saves
the 832 × 468 PNGs outside the game.

```sh
python3 tools/build.py taito -o preview.html
node tests/sign-light/sign.cjs preview.html shots
node tests/tea-kettle/kettle.cjs preview.html
```

Start directly at `#at=-21.9,-113,274` in west bay 9. The signs are created
after the first daylight setup. If their first draw uses a shader without
an emissive map, the next lighting change can illuminate the whole panel
uniformly. A saved night start sets the map before drawing. Travelling
via the map with Rich effects off can also hide the bug.

The test measures the 95th minus the 5th percentile of 8-bit luma inside
each painted rectangle, excluding borders. A spread below 60 flags a
washout. This leaves room for font differences while separating the broken
panels (under 31 at sunset) from readable ones (over 130). A night spread
that shifts by more than 20 after travel or reload also fails. Check the
actual letters visually since the spread alone cannot verify the text.

The test reads material versions and renderer counts from a temporary
in-memory response. It compares cycles two and three after the first
reflection and lighting warmup. First-switch time includes keyboard input,
drawing and waiting for idle, and varies with browser and machine load.
It rejects script errors, external requests and WebSocket attempts.

## Observed at walking height

Chromium 145 with Metal at scale 1, against 0fda93f. Values are left / right
luma spreads with Rich effects on.

| View | Before | After |
| --- | --- | --- |
| Fresh day | 149 / 149 | 149 / 149 |
| Golden hour | 30 / 29 | 175 / 176 |
| Night | 4 / 5 | 189 / 188 |
| Return to day | 99 / 99 | 164 / 164 |
| Night after travel | 4 / 5 | 189 / 188 |
| Saved night | 189 / 188 | 189 / 188 |

The counter tag rose from 29 to 149. The west Kaminarimon board stayed
at 164. With Rich effects off, direct-start night rose from 4 / 5 to
177 / 178. The existing canvas artwork, palette and light levels are
unchanged. No new assets. The curtain is still flat and the lettering
looks stretched across the fabric.

Three cycles settled at 32 programs and 104 textures with Rich effects,
46 and 92 without (previously 47 and 92). No sign material version
changed during the cycles. No HTTP or WebSocket attempts were observed.

On an Apple M4, alternating builds in A B B A order, walk from
`#at=-17.3,-112.7,274` to x = −25.06 m and back to −17.45 m with W and S
in daylight, switch to golden hour then night and repeat the walk. First
switch to idle took 65 and 56 ms before, 64 and 66 ms after. Median and
95th percentile animation frame intervals were 10.9 and 26.7 ms before
(1,883 intervals), 10.7 and 26.5 ms after (1,905 intervals). Differences
are small relative to run variation. The offline build grew by 154 bytes.
