# Hall of Fame idle check

```
python3 tools/build.py taito -o preview.html
node tests/credit-idle/idle.cjs preview.html            # desktop 1280×800
node tests/credit-idle/idle.cjs preview.html --phone    # emulated Pixel 7, Help → Hall of Fame by touch
node tests/credit-idle/idle.cjs preview.html --quick    # 25 entries only
```

The Hall of Fame pages through its names every 8 seconds. It used to do that
on a timer whether or not anyone could see it, and each page turn redrew the
whole view. Now a page turns only while the board is within 90 metres and
inside the camera's view, and coming back to the board restarts the 8 second
reading time.

The test writes fixture builds to a temporary folder by swapping the built
page's credit list for invented aliases (`Walker 01`, …) with every fifth entry
anonymous. Credit files in the repository are never read or changed. It
checks:

1. Idle at Shinobazu Pond with 0, 24 and 25 entries, after the reflection fade
   settles: 18 seconds with no screen draws, texture uploads or page paints.
2. Facing the board with 25 and 59 entries (a final partial page): every page
   is painted in turn, wraps to page 1, shows every slot once and stays up for
   at least 8 seconds. The test waits for the page turns rather than a fixed
   window, since a CI software frame can hold the page for many seconds.
3. Three trips to the pond and back: a page is ready on arrival, the next page
   turns only after a full read (no burst of missed pages), and the board
   uploads no texture while away and at most one per page turn (plus one
   deferred from a turn just before leaving, on slow CI frames). Turns and
   uploads are counted by their own timestamps up to just before a second
   full read after the first turn: CI can hold the page for many seconds
   while the script waits, and on ac73a57 it saw the correct next turn too.

Any HTTP or WebSocket attempt fails the test.

## Results, 15 December 2026

Headless Chromium 158 with SwiftShader, 25 entries, 18 seconds still at the
pond after the fade settles:

| Build | Screen draws | Page paints |
| --- | --- | --- |
| Before (7240433) | 381 | 3 |
| After | 0 | 0 |

On both desktop (1280×800) and an emulated Pixel 7, every page change in
front of the board came 8.0 to 8.5 seconds after the last, and pages turned
8.2 to 8.4 seconds after each return. The board's layout, location, controls
and reading time are unchanged; the bundle grows by about 1 KB.
