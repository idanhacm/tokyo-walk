# People

```
python3 tools/build.py taito -o preview.html
node tests/people/people.cjs preview.html
```

Pedestrians and cyclists walk Taitō's pavements, lanes, temple paths, the
market street and Ueno Park's paths
([../../wards/taito/layers/people-crowd.js](../../wards/taito/layers/people-crowd.js)),
wait and cross at signalised zebras, sit on benches and the fountain's rim
and queue at shops
([people-places.js](../../wards/taito/layers/people-places.js)); the figures
are posed and skinned on the GPU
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
  walker, keep more than 0.3 m off. Right after each travel nobody stands
  within 3 m in front of the walker (and a metre either side).
- **Crossings.** By the Kappabashi junction, over 90 s of crowd time, at
  least three groups wait at the kerb of a signalised zebra and at least
  three cross; nobody steps off unless their walk light is green (the road
  they cross has red in the junction's signal plan, traffic-roads.js), and
  nobody on the carriageway walks more than 0.5 m beyond the stripes.
- **Seated.** At Ueno Park at least six people sit on benches and the
  fountain's rim, in the seated pose, at a seat's height (0.4 to 0.7 m),
  their feet where the walker could stand, and over 20 s of crowd time none
  of them moves.
- **Together.** At Ueno Park, over 30 s of crowd time sampled every half
  second, at least ten groups of two or three walk together, some of them
  talking, never more than 2.4 m between two of a group; at least two
  families walk with a child, and side by side the child holds the parent's
  hand (at least 90 % of the time): both hands reach for one point (within
  a centimetre), within arm's reach of each one's shoulder (6 cm to spare),
  the two less than 1.1 m apart.
- **Still with life off.** With "Moving people and traffic" unticked the
  walker looks about with the arrow keys; between drawn frames nobody moves,
  turns or takes a step, nobody comes or goes, and the life clock stands still.

Page errors and any HTTP or WebSocket attempt fail the test.

On 17 December 2026 (SwiftShader, 640 × 360) it counted 154 people within
40 m of the walker at Nakamise (435 within 150 m), 90 at Sensō-ji, 109 at
Ameyoko, 60 at Ueno Park and 10 at Kuramae; people coming the other way up
Nakamise kept 0.60 m ahead of the walker; at Kappabashi 14 groups waited at
a zebra and 18 crossed in 90 s, none on red, at most 0.03 m beyond the
stripes; 23 people sat at Ueno Park; 107 groups walked together there (92
talking, at most 1.39 m between two of a group), and 17 children held a
parent's hand 891 of 898 times side by side, 0.74 m apart.
