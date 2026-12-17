# Moving traffic and trains

```
python3 tools/build.py taito -o preview.html
node tests/traffic/traffic.cjs preview.html
```

The test writes an instrumented copy of the build to a temporary folder that
exposes the state of `wards/taito/layers/traffic-*.js` and `trains-*.js`; a
missing name fails the test instead of letting it pass silently. The movers
are stepped from the test at 1/15 s, so the result does not depend on how fast
the software renderer draws. Each spot gets a fresh page (640 x 400), which
keeps the software renderer's memory down.

1. Asakusabashi (-1086, 1482), Kuramae (-269, 738), Iriya (-1095, -1102) and
   Kappabashi (-756, -9), 40 s of traffic each. Every vehicle must stand on a
   mapped carriageway with its body inside the kerbs, keep left of the centre
   line (by up to 0.9 m over it only while easing round a parked car), overlap
   no other vehicle and no parked one, and never cross its stop line while its
   signal shows red. Each spot needs at least 20 vehicles and some of them
   held at a red light.
2. The walker stands in a lane of a two-lane or main road 34 m ahead of a
   vehicle: none may come within 0.3 m, the first must wait at least 10 s,
   and it must drive on once the walker steps back onto the pavement.
3. Ten minutes of trains: both bogies of every car drawn lie within 0.05 m of
   a mapped rail line, at rail height.
4. With "Moving people and traffic" unticked, walking, turning and travelling
   move nothing (life time, vehicles and trains stay as they were); ticked,
   the same walk moves them.

Any HTTP or WebSocket attempt fails the test. It takes about 4.5 minutes and is
not part of CI.

## Result, 17 December 2026

```
Asakusabashi: 102 vehicles on average (...); 5937 vehicle-steps held at red; OK
Kuramae: 78 vehicles on average (...); 7573 vehicle-steps held at red; OK
Iriya: 153 vehicles on average (...); 16273 vehicle-steps held at red; OK
Kappabashi: 166 vehicles on average (...); 13649 vehicle-steps held at red; OK
Walker in the lane: the keiBox stopped 4.7 m short and waited 23.0 s (closest any vehicle came: 1.50 m); drove on once the walker stepped away
Trains: 251 car positions checked, bogies at most 0.000 m from a mapped rail line
Ticked: walking for 8 s moved life on
Unticked: walking and travelling moved nothing (life time 0)
OK traffic keeps left on the carriageways, keeps apart, stops at red and for the walker; trains stay on the rails; unticked, nothing moves
```

Before the last fix, five vehicles a run crossed a stop line on red, all of
them 145 to 170 m from the spot. The two traced had joined at the edge of
their lane's reach at cruising speed a few metres short of a red light and
could not stop.
`trafficSpawn()` now lets a vehicle join only as fast as it can stop for a
light that is not green, or for the last car of the lane.
