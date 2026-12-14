# Remote walker replay

`multiplayer/walker.mjs` turns uneven pose samples into smooth motion for a remote player and builds a plain, faceless figure. It has no transport and is not yet wired into the game.

- `node --test multiplayer/walker.test.mjs` replays `recording.mjs` at 60 fps. The recording walks, stops, turns across the ±π seam, restarts, pauses for 20 s and map-travels to Nakamise, with jittered, late and duplicate deliveries. The tests check determinism, smooth steps, a single snap on travel, the short way across the seam, no drift while paused and no jump from idle to walking.
- `node tests/remote-walker/replay.cjs [folder]` needs Playwright. It serves the repository on 127.0.0.1, shows two walkers in `index.html`, saves frames at fixed replay times to a temporary folder outside the source tree, then removes and recreates the second walker ten times. It fails if any scene object or geometry is retained or if the first walker moves.

Last run: 31 scene objects and 18 geometries both before and after the ten recreations.

To watch by hand, run `python3 -m http.server` from the repository root and open `http://localhost:8000/tests/remote-walker/`.

Motion rules: samples are shown 150 ms late to absorb jitter. The shown pose eases toward the interpolated target. A jump over 12 m, or faster than 12 m/s, is map travel and snaps after the old spot is held. Past the newest sample the walker holds still and never extrapolates. Gait phase follows distance walked, with 1.4 m per cycle, and the legs settle to standing when idle.
