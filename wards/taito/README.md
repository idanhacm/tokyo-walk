# Taitō · 台東区

[Tracking issue #6](https://github.com/idanhacm/tokyo-walk/issues/6) covers the full ward. The playable baseline includes 16 stops. Its simplest test route is a straight walk from Kaminarimon through Nakamise and Hōzōmon toward the steps of Sensō-ji.

Coordinates are local metres east and south from 139.796641° E, 35.71067° N. The importer uses a uniform local scale for zoom-16 Web Mercator tiles. Streets, rail, water and buildings were clipped and simplified on 2026-12-14 using 61 GSI tiles and the 2020 administrative outline for 13106. Numeric geometry omits names and addresses. See the [data notices](../../NOTICE.md).

To refresh, install requests, numpy, shapely 2.1 or newer and mapbox-vector-tile in a separate Python environment. From an empty scratch directory, run `python3 /absolute/path/to/tools/geography.py taito --origin 139.796641 35.71067`. Keep this origin so landmarks stay aligned. It downloads source tiles into that directory and replaces this folder’s map.json. Review the diff and recheck every landmark against the new geometry. No download is needed for ordinary builds.

## Survey heights

After refreshing the base map, run tools/heights.py by absolute path from a scratch directory with NumPy, Shapely 2 and remotezip installed. The script reads the building files of the [2024 MLIT PLATEAU model](https://www.geospatial.jp/ckan/dataset/plateau-13106-taito-ku-2024), caches compressed CityGML locally and rewrites map.json. Keep that cache out of the repository. Run the importer again whenever footprints or their order change.

The 2026-12-14 import chose the polygon with the highest ratio of intersection area to union area for each footprint. A score of at least 0.50 gave 36,456 matches out of 40,468 footprints. The map stores measured height to 0.1 m and floor counts where available. The viewer estimates missing or implausible counts and assigns seeded heights to the 4,012 unmatched footprints. Neighboring buildings, redevelopment and footprints split differently by each source can cause mismatches. Hand-built landmark geometry replaces some mapped buildings. No address lookup is used.

## Street-level rendering

- **layers/materials.js** loads local texture sheets, grades the sky, lights shop windows and updates an area around the player with contact shadows and warm light from nearby fixtures. The storefront pictures and vertical signs come from two texture arrays, one draw each per sector, and lit solids skip the faces of boxes and building walls whose plane the camera stands behind (closedFaceCull; the faces carry their plane from closing() in src/engine.js). Nakamise is one batch per material.
- **layers/reflections.js** projects a lower-resolution mirrored scene onto water and evening paving. It reuses the image during small movements. Fine reflections can shift between updates.
- **layers/streets.js** builds nearby balcony rails, pipes, awnings, equipment, curbs, street markings and vehicles. **layers/gardens.js** covers the museum forecourt, pond, fountain and riverside. **landmarks.js** owns the market, temple structures and route integration.
- **src/post.js** tone-maps every view through a curve that keeps hues as highlights roll off, with or without Rich effects. With them on it adds ambient occlusion from the view's depth, light shafts from a low sun, natural colour per light and a camera's finish: a faint lens veil by day, a glow round bright lights at night, slight colour fringes toward the edges, a vignette and fine grain. With Rich effects on the eye adapts: the exposure follows the brightness of the view within a range around each light's own, opening over about a second in a shaded lane or a shop and closing faster toward a bright sky; a travel or a light change sets it at once. A second, coarser sun shadow map covers 150 m around the player (src/engine.js), so distant buildings shade the streets. Each shadow map keeps a half-size record of the nearest and farthest depth under every lookup's soft filter, so a point wholly in sun or in shadow reads one texel.
- **layers/surfaces-facades.js** gives the painted façades relief from a normal map and a wall colour per building, with soot under the top edge, streaks below the sills, tone that varies across a wall and ageing near the ground; some small old buildings are clad in rusting corrugated steel. Window glass is drawn in the shader: each pane slightly tilted and bowed, reflecting the sky and, with Rich effects on, the street and the buildings across it, in front of open drapes, lace, drawn curtains, blinds or frosted glass. **layers/buildings-roofs.js** puts penthouses, braced water tanks and lightning rods on flat roofs, and a small tank or hatch on low buildings; about half the flat-roofed blocks have a cornice, and most rooftop sign frames carry a tenant's panel. **layers/buildings-massing.js** steps the top floors of blocks taller than their street allows back behind a railed terrace, within the unchanged outline. **layers/buildings-signs.js** hangs projecting signs on each storey of mixed-use buildings, long vertical signs, tenant directories with floor tags, bands under the windows and lettering on upper-floor glass, all invented trades that light up at night. Mansion balconies and open corridors stand a metre out from the wall (**layers/towers-relief.js**), and a building takes another wall type when its neighbour has the same one. **layers/buildings-relief.js** adds window frames and sills, balconies, condensers, fire escapes and roof equipment near the player. **layers/streets-viaduct.js** builds the elevated railway as a concrete rigid-frame viaduct, and **layers/streets-edge.js** adds kerbs, gutters, grates, tree pits and kerbside fixtures.
- **layers/lots-plan.js** finds the open ground that no building, road, park or water covers, and **layers/lots-draw.js** dresses it as coin parking with bays, stoppers and a pay machine, residents' parking under carports, gravel and roped-off vacant lots, side yards with clutter and weeds, and concrete floors with bicycle parks under the viaduct. **layers/towers-systems.js** gives blocks of six floors and up a façade system (balconies or open corridors on flats, curtain walls, ribbon windows or panels on offices, a glazed base on main roads), painted in **towers-cells.js** with near relief from **towers-relief.js**; at night their windows light per building. **layers/vehicles-models.js** and **vehicles-fleet.js** park cars, kei cars and vans, trucks, taxis, scooters and motorbikes, detailed within 60 m and simpler out to 205 m, with blank plates and no badges. Car bodies are smooth lofts: a tucked sill, doors that bulge to a shoulder crease, glass flush in a roof that leans in, wheel arches cut in with a rolled lip, and lamp clusters, grilles, shut lines, handles, mirrors and wipers cast onto the skin; the taxi is the tall kind with a cream roof lamp. **layers/roads-junctions.js** rounds kerbs at each junction and **roads-paint.js** marks crossings, stop lines, arrows, blue bicycle lanes and worn paint; kerbs drop at the crossings. **layers/surfaces-ground.js** surfaces the roads as grey aggregate asphalt with fresh and bleached stretches, polished wheel paths, sealed patches and trench cuts, tar-filled cracks and grit along the kerb; markings are grainy, worn paint, and bare ground is a gravel yard. **src/sky.js** draws the clear sky, the sun or moon and the cirrus in one pass that covers the screen, and **src/clouds.js** marches volumetric cumulus and altocumulus through 3D noise drawn on the GPU at load, lit by the sun through the cloud (with a silver lining toward it and light scattered many times inside), by the sky above and, at night, by the city's glow below. The cumulus are heaped domes with flat, darker bases at a common height, their billows carved only into the skin and only where a billow spans a few pixels. The Tokyo date picks the day's sky: fair cumulus on half the days, cumulus under altocumulus and cirrus, broken stratocumulus, or cirrus over a few small cumulus (`?sky=fair`, `alto`, `strato`, `cirrus` or a day number in the address pins one), and the drifting field starts where every stop stands in sunshine. The clouds are marched at half resolution, a quarter of the pixels each frame, and settle over a few frames when the view rests; the water's reflection reuses them. They shade the city: a map of the sunlight that passes the cloud layer, 512 texels over 16 km, is marched on the GPU when the light changes or after a travel and stays there, and every lit material dims the sun by it where the point's ray toward the sun crosses the cloud base. With Rich effects on, when frames run late while the view moves, it draws at a slightly lower resolution and returns to full resolution once it rests.
- Life moves on a clock that runs while you walk or look around and rests two minutes after you stop (lifeStep in src/walk.js); "Moving people and traffic" in Help stops it. **layers/people-body.js** builds original, generic figures in three levels of detail, posed on the GPU: a walk with heel strike and arm swing, standing, browsing, a phone, a kimono step and pedalling a city bike, with varied clothes, rounded bags and masks, generic sculpted faces, strand hair, fingered hands and fabric relief; the levels of detail cross-fade with a dither. The crowd dresses for December: wool coats, down jackets and tailored jackets over shirts and ties, scarves, knit hats, hoods and collars, gloves and boots, elders with sticks, walkers or trolleys, tourists with cameras or suitcases, children in puffers, and umbrellas at night, many of them clear vinyl. Each person keeps their own stride and arm swing, hands reach pockets, handles or a child's hand, heads turn toward the walker, the shops or a friend, and friends talk with their hands. **layers/people-crowd.js** walks them along pavements, lane edges, Nakamise, Ameyoko and the temple and park paths, more of them where and when a real crowd would be; they step aside for you and never block the way. **layers/people-places.js** gives them the zebra crossings, where they wait at the kerb on red and cross together on green, benches and the fountain rims at Ueno to sit on, and stall fronts to queue at. **layers/traffic-roads.js** lays left-hand lanes, turns and signal plans on the road graph, **traffic-cars.js** drives cars, generic taxis, vans, trucks, buses and two-wheelers that follow, turn, stop at red lights and wait for anyone in their path, stop short of a zebra while someone crosses it, and light their brake lamps when they slow or stand, **traffic-lights.js** lights the signals, lamps and headlight pools, and **trains-viaduct.js** runs generic stainless commuter trains over the viaduct every two to three minutes each way; they stop at Okachimachi and Asakusabashi with their doors open, show passengers and lit insides, and come and go out of sight at the ends of the line. **layers/vehicles-shading.js** gives vehicles clear-coat paint and glass that reflects the sky and the street over a simple cabin, with a driver in moving ones, and soft contact shadows; moving cars steer their front wheels and blink before they turn. **layers/wind.js** sways trees, shrubs, curtains, banners, lanterns and laundry in a gusty breeze on the GPU. **src/sky.js** raises a far city beyond the streamed blocks, from houses and apartment slabs to podium towers, with lit windows and blinking red aviation lights at night, and **layers/sky-tower.js** draws the broadcast tower as an open lattice.
- The art uses generic storefronts and repeated textures. The guardian figures are relief images behind screens. Trees grow limbs and branches that end in many small fanned sprays of leaves with gaps between them, so the sky shows through a ragged crown; the sun glows through the leaves when it is behind them, sky light comes through from below, bark has relief, cherries spread wide and black pines carry pads of tufts. The market is walkable between counters. Most other shop interiors are visual backdrops. Streets, street furniture and lighting are approximations.

![Shinobazu Pond at golden hour in the game](../../docs/shinobazu.jpg)

![Daylight view of Kuramae in the game](../../docs/kuramae.jpg)

## Verification

The December 2026 build was checked offline in Chromium 145 with WebGL 2. At 1440 × 900 the test visited all 16 stops and exercised walking, looking, map travel, help, HUD, light cycling and reset. At an emulated 390 × 844 it used touch movement, travel and the lighting controls. A separate collision test followed the central path from the first gate to the temple steps. No external request was needed.

A short 1280 × 800 hardware-accelerated walk on Apple M4 took 1.7 seconds to load and 1.26 seconds for 100 animation frames. These timings are specific to a warmed browser and one view. A previous run while profiling under other load was closer to 44 frames per second. Software rendering was too slow for comfortable navigation. Test on physical mobile devices before assuming comparable performance.

### Automated checks, 15 December 2026

Every push runs these checks offline in headless Chromium with software
WebGL (SwiftShader). A check fails on any script error, HTTP request or
WebSocket attempt.

| Check | What it covers |
| --- | --- |
| `tools/smoke.cjs --full` | All 16 stops at 1440 × 900: stop search, photo, on-foot guide, light, reset, Hall of Fame and gamepad. Then map travel, stick, light and photo on an emulated iPhone 13. |
| `tools/smoke.cjs --self-test` | A deliberately broken copy must fail. |
| `tests/pin-resume/` | A street pin on the guide survives a reload, clears cleanly, and bad saved pins are rejected. |
| `tests/tea-kettle/` | The tea stall kettle prompt with E and Escape, gamepad and touch. No stray prompts. The gate signs still work. |
| `tests/pond-reflection/` | Pond reflection fades finish while standing still. Travel, light and aspect changes snap. |
| `tests/taito-seam/` | The walk from the Sumida River stop ends at the recorded water edge and returns. The seam records match the map. |
| `tests/river-approach/` | Paving, curbs, paint, lamps, cars and signals on the Sumida approach stand on land, the same after unloading and reloading the area. |
| `tests/walk-in/` | You can walk into shops near Iriya and Kaminarimon through the door and back out, but not through the glass, the walls or solid furniture. The shops are the same whatever loads first. |
| `tests/frame-draws/` | The frame time display's draw and triangle counts match WebGL's, on desktop and phone. |
| `tests/credit-idle/` | The Hall of Fame pages only while in view: no drawing at the pond, every page shown for 8 s in front of the board. |
| `multiplayer/client/two-players.cjs` | Two local players meet through the loopback relay. |
| `node --test` on `multiplayer/` and `simulation/` | Protocol, relay (rooms, limits, distant-walker thinning), remote walker motion, resident memories, shared dialogue and the shared call allowance. |

The last two checks need no GPU, but they are slow. The pin check takes about
20 minutes on GitHub's runners.

`node tools/perf.cjs` gave these results on a 4-core cloud container at
960 × 540 in software rendering:

- **Load.** 8.0 s.
- **Frame time.** The median frame at a stop was 500 ms, from 183 ms at Yanaka
  to 817 ms at Nakamise.
- **Reflections.** The reflection pass adds 215–678 offscreen draws per frame,
  but only near water: Sensō-ji and the pagoda (temple ponds), Sumida River,
  Shinobazu Pond, Ueno Park, the National Museum and Kuramae.

`tests/mobile-route/bench.cjs` is not part of CI. It measures phone-sized touch
travel between Nakamise and Shinobazu Pond.

These numbers come from software rendering and only compare one build with
another. They do not show how the game feels on real hardware.

Known gaps:

- No physical phone has been tested since the hardware run above.
- The roads that cross the Sumida stop at open water, because the map has no
  bridge decks (see [seams](seams/README.md)).
- Street furniture collision is only checked in the game, not in the seam
  survey.
