# Taitō · 台東区

[Tracking issue #6](https://github.com/idanhacm/tokyo-walk/issues/6) covers the full ward. The playable baseline includes 16 stops. Its simplest test route is a straight walk from Kaminarimon through Nakamise and Hōzōmon toward the steps of Sensō-ji.

Coordinates are local metres east and south from 139.796641° E, 35.71067° N. The importer uses a uniform local scale for zoom-16 Web Mercator tiles. Streets, rail, water and buildings were clipped and simplified on 2026-12-14 using 61 GSI tiles and the 2020 administrative outline for 13106. Numeric geometry omits names and addresses. See the [data notices](../../NOTICE.md).

To refresh, install requests, numpy, shapely 2.1 or newer and mapbox-vector-tile in a separate Python environment. From an empty scratch directory, run `python3 /absolute/path/to/tools/geography.py taito --origin 139.796641 35.71067`. Keep this origin so landmarks stay aligned. It downloads source tiles into that directory and replaces this folder’s map.json. Review the diff and recheck every landmark against the new geometry. No download is needed for ordinary builds.

## Survey heights

After refreshing the base map, run tools/heights.py by absolute path from a scratch directory with NumPy, Shapely 2 and remotezip installed. The script reads the building files of the [2024 MLIT PLATEAU model](https://www.geospatial.jp/ckan/dataset/plateau-13106-taito-ku-2024), caches compressed CityGML locally and rewrites map.json. Keep that cache out of the repository. Run the importer again whenever footprints or their order change.

The 2026-12-14 import chose the polygon with the highest ratio of intersection area to union area for each footprint. A score of at least 0.50 gave 36,456 matches out of 40,468 footprints. The map stores measured height to 0.1 m and floor counts where available. The viewer estimates missing or implausible counts and assigns seeded heights to the 4,012 unmatched footprints. Neighboring buildings, redevelopment and footprints split differently by each source can cause mismatches. Hand-built landmark geometry replaces some mapped buildings. No address lookup is used.

## Street-level rendering

- **layers/materials.js** loads local texture sheets, grades the sky, lights shop windows and updates an area around the player with contact shadows and warm light from nearby fixtures.
- **layers/reflections.js** projects a lower-resolution mirrored scene onto water and evening paving. It reuses the image during small movements. Fine reflections can shift between updates.
- **layers/streets.js** builds nearby balcony rails, pipes, awnings, equipment, curbs, street markings and vehicles. **layers/gardens.js** covers the museum forecourt, pond, fountain and riverside. **landmarks.js** owns the market, temple structures and route integration.
- The art uses generic storefronts and repeated textures. The guardian figures are relief images behind screens. Trees use crossed transparent planes. The market is walkable between counters. Most other shop interiors are visual backdrops. Streets, street furniture and lighting are approximations.

![Shinobazu Pond at golden hour in the game](../../docs/shinobazu.jpg)

![Daylight view of Kuramae in the game](../../docs/kuramae.jpg)

## Verification

The December 2026 build was checked offline in Chromium 145 with WebGL 2. At 1440 × 900 the test visited all 16 stops and exercised walking, looking, map travel, help, HUD, light cycling and reset. At an emulated 390 × 844 it used touch movement, travel and the lighting controls. A separate collision test followed the central path from the first gate to the temple steps. No external request was needed.

A short 1280 × 800 hardware-accelerated walk on Apple M4 took 1.7 seconds to load and 1.26 seconds for 100 animation frames. These timings are specific to a warmed browser and one view. A previous run while profiling under other load was closer to 44 frames per second. Software rendering was too slow for comfortable navigation. Test on physical mobile devices before assuming comparable performance.
