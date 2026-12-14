# Source and reuse notices

The root MIT license covers original project code. Keep third-party notices and review the relevant source terms when reusing data or assets.

- **Three.js r180** is distributed under its [MIT license](vendor/LICENSE). The builder embeds both library modules and redirects their local import to a bundled module.
- **Street, railway, water and building geometry** is adapted from the [Geospatial Information Authority of Japan Vector Tile Experiment](https://github.com/gsi-cyberjapan/gsimaps-vector-experiment) (国土地理院ベクトルタイル提供実験), experimental_bvmap at zoom 16. See the [GSI terms and source attribution guidance](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html). The importer clips, reprojects, simplifies and rounds coordinates for rendering.
- **Administrative boundary** is derived from [MLIT National Land Numerical Information](https://nlftp.mlit.go.jp/ksj/) via [JapanCityGeoJson 2020](https://github.com/niiyz/JapanCityGeoJson). The game uses a simplified outline for municipal area 13106. See [ward notes](wards/taito/README.md).
- **Sky and surface textures** are adapted from [Poly Haven](https://polyhaven.com/license) CC0 materials. They cover sky, asphalt, grass, concrete, willow bark and wooden planks. Canopies, signage, lantern lettering, paving and windows are generated in the viewer.
- **Landmark references** include [Sensō-ji’s Hōzōmon guide](https://www.senso-ji.jp/guide/guide03.html) and [GO TOKYO’s Ameyoko guide](https://www.gotokyo.org/en/spot/71/). Structures and storefronts are artistic reconstructions. The screenshot is from the game.
