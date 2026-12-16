# People

```
python3 tools/build.py taito -o preview.html
node tests/people/people.cjs preview.html
```

Pedestrians and cyclists walk Taitō's pavements, lanes, temple paths, the
market street and Ueno Park's paths
([../../wards/taito/layers/people-crowd.js](../../wards/taito/layers/people-crowd.js));
the figures are posed and skinned on the GPU
([people-body.js](../../wards/taito/layers/people-body.js)). The crowd moves
on the shared life clock (`lifeTime`, `lifeMovers` in `src/walk.js`), so with
"Moving people and traffic" unticked nobody moves.

The test writes an instrumented copy of the build to a temporary folder and
drives the crowd's own life mover and the game's own `step()`:

- **There.** By day, at Nakamise, Sensō-ji, Ameyoko, Ueno Park and Kuramae,
  at least a few people within 40 m of the walker and more within 150 m (most
  at Nakamise, fewest in the side streets).
- **Never inside anything.** Over 20 s of crowd time at each of those stops,
  checked every 2 s, nobody within 150 m stands where the walker could not:
  `clear()` (src/engine.js) at their feet, so not in a building, stall, wall,
  post or the water.
- **Never in the way.** The walker walks 6 s up Nakamise with W held, the
  crowd moving in between, and gets exactly as far as with the crowd gone
  (people are not obstacles); people walking the other way, ahead of the
  walker, keep more than 0.3 m off.
- **Still with life off.** With "Moving people and traffic" unticked the
  walker looks about with the arrow keys; between drawn frames nobody moves,
  turns or takes a step, nobody comes or goes, and the life clock stands still.

Page errors and any HTTP or WebSocket attempt fail the test.

On 16 December 2026 (SwiftShader, 640 × 360) it counted 134 people within
40 m of the walker at Nakamise (404 within 150 m), 100 at Sensō-ji, 34 at
Ameyoko, 50 at Ueno Park and 16 at Kuramae; people coming the other way up
Nakamise kept 0.58 m ahead of the walker.
