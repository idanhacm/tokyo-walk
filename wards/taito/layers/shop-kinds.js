// Shared by the shop layers. Every shop edge of a building is split into bays
// in house() (src/city.js), and each bay shows one storefront picture. This
// file says which picture and kind each bay has and where its door is, so the
// storefront, goods and market layers agree without knowing about each other.
//
// Pictures 0..8 are the cells of storefronts.webp, read left to right and top
// to bottom; 9..15 reuse 0..6 (configureWard in materials.js).
const shopKindNames = ['tea', 'ramen', 'mart', 'cafe', 'izakaya', 'books', 'florist', 'bakery', 'shutter'];
function shopKind(picture) {
  return shopKindNames[picture % 9];
}
// The storefront picture of bay i on a building edge, as house() picks it:
// the second draw of random(seed) chooses k, and bay i shows (k + 7i) mod 16.
function shopPicture(seed, i) {
  const draw = random(seed);
  draw();
  return (Math.floor(draw() * 16) + i * 7) % 16;
}
function shopBays(w) {
  return Math.max(1, Math.round(w / 5.6));
}
// The door of a bay in its local x, with the bay centred on 0 and the street
// at +z: the left-hand end as seen from the street, 0.15 m in from the edge.
// (house() can stand a vending machine at the right-hand end of an edge.)
function shopDoor(bw) {
  const d = Math.min(1.1, bw * 0.4);
  return [-bw / 2 + 0.15, -bw / 2 + 0.15 + d];
}
// Market streets, where the market layer stocks the shop fronts instead of
// the general goods layer: within 21 m of the centre line of Kappabashi-dōri,
// and within 9 m of the Ameyoko lane beside the elevated line south of Ueno
// (centre lines from the roads in map.json).
const marketStreets = {
  kitchen: [-694.2, -478.1, -698.9, -423.3, -705.1, -358.9, -709.2, -334, -717.7, -287.6, -724.6, -248.6,
    -729.8, -222.5, -736.4, -188.1, -743.4, -146.7, -747.3, -117.6, -751.5, -55.5, -754.7, -18.7, -759.2, 39.9,
    -762.6, 107.1, -764.3, 140.2],
  ameyoko: [-1994.8, 315.5, -1984.4, 260, -1978.5, 221.3, -1977.6, 196.1, -1979.1, 167.8, -1983.7, 133.2,
    -1995.6, 55, -1998.7, 32.7],
};
function marketStreet(x, z, line, r) {
  for (let i = 2; i < line.length; i += 2) {
    const [a, b, c, d] = line.slice(i - 2, i + 2),
      t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1);
    if (Math.hypot(a + t * (c - a) - x, b + t * (d - b) - z) < r) return true;
  }
  return false;
}
const kitchenTown = (x, z) => marketStreet(x, z, marketStreets.kitchen, 21);
const ameyokoLane = (x, z) => marketStreet(x, z, marketStreets.ameyoko, 9);
// True when the wall of the current frame looks onto a road: walking out 2 to
// 11 m from its middle reaches a road (nearRoad in src/city.js) before any
// other building. house() puts shops only on such walls, and the house layer
// puts front doors there. Only building outlines stop the walk: obstacles are
// registered sector by sector, so they would make the answer depend on the
// order in which sectors load.
let streetOutlines = null;
function streetFacing() {
  if (!streetOutlines) {
    streetOutlines = new Set();
    for (const s of sectors.values()) for (const b of s.buildings) streetOutlines.add(b.p);
  }
  for (const out of [2, 5, 8, 11]) {
    const [u, v] = world(0, out);
    for (const path of solids.get(hash(u, v)) || [])
      if (streetOutlines.has(path) && inside(u, v, path)) return false;
    if (nearRoad(u, v)) return true;
  }
  return false;
}
// Calls fn(bw, picture, bay, market, vend) for each bay of a shop edge, in a
// frame centred on the bay (local x along the wall, +z towards the street).
// bay is the seed for that bay, market is 'kitchen', 'ameyoko' or null, and
// vend is true when house() stands a vending machine (1.04 m wide, 0.64 m
// deep) at the right-hand end of the bay, centred on x = bw / 2 - 0.67, z = 0.39.
function eachShopBay(w, seed, fn) {
  const n = shopBays(w);
  for (let i = 0; i < n; i++)
    at(((i + 0.5) * w) / n - w * 0.5, 0, 0, () => {
      const [u, v] = world(0, 0),
        market = kitchenTown(u, v) ? 'kitchen' : ameyokoLane(u, v) ? 'ameyoko' : null;
      fn(w / n, shopPicture(seed, i), seed + i, market, seed % 5 === 0 && w > 5.5 && i === n - 1);
    });
}
// The picture house() puts on the shop bay centred at x of the wall frame.
// Market bays show the mart variant, a stock room of shelves, whatever trade
// the market layer gives their open front.
function shopWallPicture(x, picture) {
  const [u, v] = world(x, 0);
  return typeof marketBay === 'function' && (kitchenTown(u, v) || ameyokoLane(u, v)) ? 11 : picture;
}
// Runs in buildingDetail's wall frame for a shop edge (detail layer, within
// 121 m). Every hook is optional. A market bay is left wholly to marketBay,
// which can call shopFrontBay(bw, first, picture, bay, true, vend) for an open
// front.
function shopBayDetail(w, first, seed) {
  eachShopBay(w, seed, (bw, picture, bay, market, vend) => {
    if (market && typeof marketBay === 'function') return marketBay(bw, first, picture, bay, market, vend);
    if (typeof shopFrontBay === 'function') shopFrontBay(bw, first, picture, bay, false, vend);
    if (typeof shopGoodsBay === 'function') shopGoodsBay(bw, first, picture, bay, vend);
  });
}
// Runs in house()'s wall frame in the city layer, once per edge, only while a
// sector registers its obstacles. The detail layer cannot register obstacles,
// so a layer that puts something solid in front of a wall registers it here
// with obstacle(x, z, w, d), placed by the same seeded plan it draws from.
function edgeBlocks(w, h, first, floors, f, seed, shop) {
  if (!shop) {
    if (typeof homeBlocks === 'function') homeBlocks(w, h, first, floors, f, seed);
    return;
  }
  eachShopBay(w, seed, (bw, picture, bay, market, vend) => {
    if (market && typeof marketBay === 'function') {
      if (typeof marketBlocks === 'function') marketBlocks(bw, first, picture, bay, market, vend);
    } else if (typeof goodsBlocks === 'function') goodsBlocks(bw, first, picture, bay, vend);
  });
}
// Material and light hooks for the detail layers, called by configureWard and
// illuminateWard in materials.js. A material made here also gets lightShader.
function detailMaterials() {
  for (const make of [
    typeof roomMaterials === 'function' && roomMaterials,
    typeof frontMaterials === 'function' && frontMaterials,
    typeof goodsMaterials === 'function' && goodsMaterials,
    typeof homeMaterials === 'function' && homeMaterials,
    typeof marketMaterials === 'function' && marketMaterials,
  ])
    if (make) make();
}
function detailLights(n) {
  for (const light of [
    typeof roomLights === 'function' && roomLights,
    typeof frontLights === 'function' && frontLights,
    typeof goodsLights === 'function' && goodsLights,
    typeof homeLights === 'function' && homeLights,
    typeof marketLights === 'function' && marketLights,
  ])
    if (light) light(n);
}
