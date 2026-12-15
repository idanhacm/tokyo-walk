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
// the general goods layer: Kappabashi Kitchen Town and the Ameyoko lane.
const kitchenTown = (x, z) => Math.abs(x + 736) < 35 && z > -720 && z < 160;
const ameyokoLane = (x, z) => Math.abs(x + 1980) < 30 && z > -260 && z < 330;
// Runs in buildingDetail's wall frame for a shop edge: each bay in turn, in
// its own frame centred on the bay. Each hook is optional.
function shopBayDetail(w, first, seed) {
  const n = shopBays(w);
  for (let i = 0; i < n; i++)
    at(((i + 0.5) * w) / n - w * 0.5, 0, 0, () => {
      const bw = w / n,
        picture = shopPicture(seed, i),
        [u, v] = world(0, 0);
      if (typeof shopFrontBay === 'function') shopFrontBay(bw, first, picture, seed + i);
      const market = kitchenTown(u, v) ? 'kitchen' : ameyokoLane(u, v) ? 'ameyoko' : null;
      if (market) {
        if (typeof marketBay === 'function') marketBay(bw, first, picture, seed + i, market);
      } else if (typeof shopGoodsBay === 'function') shopGoodsBay(bw, first, picture, seed + i);
    });
}
