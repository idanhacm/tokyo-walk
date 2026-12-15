# Building a ward independently

Look up the slug and five-digit municipal code in [the catalog](../wards/catalog.json). Work inside `wards/<slug>/`. Each build selects one ward so contributors can work independently. Seamless travel between wards is a future integration goal.

## Files

- **map.json** holds geographic geometry. Use metres east (X) and south (Z) relative to one documented origin. Retain the real boundary. Document the source, date, origin, scale, license, clipping and simplifications in the ward folder. To generate a first map from the same GSI sources as Taitō, run `python3 /absolute/path/to/tools/geography.py SLUG` from an empty scratch directory. It needs network access plus requests, numpy, shapely 2.1+ and mapbox-vector-tile. It picks a central origin and prints it, so record that origin and pass it with `--origin LON LAT` on later refreshes.
- **scene.js** defines the settings below in the shared module scope. Replace the example origin and stop coordinates with verified positions. The first stop is the spawn. The Hall of Fame is 5.25 m behind it. Reserve a clear pedestrian area for both.
- **landmarks.js** defines `function landmarks() {}`. It may be `async`: `await loadPause()` between larger pieces lets the loading card repaint. Build geometry inside `combine(() => { ... })`. Use `at(x,z,yaw,callback)` for local coordinates and `obstacle(x,z,width,depth)` for solid objects. Define traversable openings explicitly. Register custom geometry before the map opens. To make a read-only object inspectable, call `inspectable({ x, z, nx, nz, label, title, text })` from landmarks(), with world coordinates, the outward normal of its readable face and an optional `range` in metres (default 3.5). A prompt appears only in front of the face while the player looks at it. E or a tap opens the text, and Escape returns the player to the same spot. See `wards/taito/layers/inspect.js`.
- **textures/** can contain local WebP and JPEG files. Use unique filename stems. A ward file takes precedence over a same-named shared texture. Include source and reuse terms in NOTICE.md. An optional attribution.html fragment adds a short ward-specific credit to the help footer.
- **layers/*.js** are optional feature files loaded in alphabetical order after landmarks.js and before the game starts. Give functions unique names. One integrator calls them inside landmarks(). Avoid top-level side effects. Use a separate branch and output name for each route.

## Minimal scene.js

```js
const stops = [['River walk', 'Waterfront', 0, 0, 0, 0.06]]
const markerOffsets = []
const parks = []
const mapFrame = [3000, 3000, 5]
function localSigns() {}
const reserveSite = (x, z) => false
const skipPlanting = (x, z) => false
const shoppingArea = (x, z) => false
const pavedPath = (x, z) => false
const pedestrianStreet = (x, z) => false
const localStop = (x, z) => null
```

A stop holds a title, caption, X, Z, clockwise yaw from north and pitch up, both in radians. Use plain text. Map coordinates are `(metres + offset) / scale` on a 1,200 × 1,200 canvas. Set mapFrame to the X and Z offsets followed by metres per pixel. Keep margins for pins. Use markerOffsets for label displacement. Each park is an ellipse described by X, Z, two radii and a candidate tree count.

Use reserveSite to suppress footprints replaced by custom landmarks. The other predicates control tree exclusion, frequent storefronts, paving and car exclusion. localStop returns a stop for a named area or null to use nearest-stop selection. localSigns can call sign() to make original, generic signs.

## Geometry

Use flat coordinate sequences such as `[x0,z0,x1,z1,x2,z2]`. Omit repeated closing vertices. Each map contains these arrays.

| Key | Shape |
| --- | --- |
| border | One outer ring |
| buildings | Rows starting with class 0 or 1 followed by a footprint ring |
| heights (optional) | One entry per building in the same order. Each entry is null for an estimate or [height in metres, above-ground floors]. Zero floors means unknown. |
| roads | Rows starting with width rank 0 through 4 followed by a polyline |
| rail | Polylines |
| water | Polygons with an outer ring followed by zero or more holes |

The present format supports one outer boundary. Coordinate a shared format change before adding a ward with disconnected islands. Avoid discarding outlying neighborhoods or drawing a straight walkable connection across water.

Run `python3 tools/check.py` followed by `python3 tools/build.py SLUG -o preview.html`. Open the result directly and test walking and map travel. The checker validates geometry and deterministic packaging. Rendering and route tests still require a browser.


## Optional rendering hooks

The Taitō layers demonstrate the hooks in the shared renderer. Each hook is optional. Define it once in a ward layer and keep it independent of the module loading order.

- configureWard() runs after texture loading. Like landmarks(), it may be `async` and `await loadPause()` between larger pieces. planWard() runs as a loading step of its own just before the first sectors load, for street plans that would otherwise be made when the first sector loads. illuminateWard(mode) updates the sky, exposure and materials. lightNeighborhood(x, z) updates the moving shadow area. reflectWard() runs before the main render.
- finishSurface(tint) can return a material key, vertex tint and repeat length in metres as a three-element array for plain quads.
- Ward geometry can define wardTree(x, z, height), vehicle(paint, cab, seed), luminaire(x, z, power, height) and streetDetail(length, width, rank, elevation). Street segments extend along local X.
- buildingDetail(width, height, firstFloorHeight, floors, façadeIndex, seed, shop) runs in a nearby wall’s local frame. Keep this layer decorative. It loads and unloads independently of permanent collision geometry.
- src/sky.js draws the sky, the haze and every ward building beyond the streamed sectors as plain massing, with a generated city past the border. wardDistricts() can return tower clusters as [x, z, radius, count, lowest, highest], wardSkylineClear(x, z) keeps generated blocks off a site, and wardSkyline(beacons) can add far landmarks and push red aviation lights as x, y, z triples.
