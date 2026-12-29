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
function buildingOutlines() {
  if (!streetOutlines) {
    streetOutlines = new Set();
    for (const s of sectors.values()) for (const b of s.buildings) streetOutlines.add(b.p);
  }
  return streetOutlines;
}
function streetFacing() {
  buildingOutlines();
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
// the market layer gives their open front; with rooms-interiors.js they take
// picture numbers of their own (roomMarketPictures), drawn with the mart
// picture, so the room behind is a kitchenware shop at Kappabashi and a stock
// room at Ameyoko.
function shopWallPicture(x, picture) {
  const [u, v] = world(x, 0);
  if (typeof marketBay !== 'function') return picture;
  const market = kitchenTown(u, v) ? 'kitchen' : ameyokoLane(u, v) ? 'ameyoko' : null;
  if (!market) return picture;
  return typeof roomMarketPictures === 'object' && layerKeys.has('shop' + roomMarketPictures[market]) ? roomMarketPictures[market] : 11;
}
// Runs in buildingDetail's wall frame for a shop edge (detail layer, within
// 121 m). Every hook is optional. A market bay is left wholly to marketBay,
// which can call shopFrontBay(bw, first, picture, bay, true, vend) for an open
// front.
function shopBayDetail(w, first, seed) {
  eachShopBay(w, seed, (bw, picture, bay, market, vend) => {
    if (market && typeof marketBay === 'function') return marketBay(bw, first, picture, bay, market, vend);
    const room = storeRooms.get(storeKeyHere()) || null;
    if (typeof shopFrontBay === 'function') shopFrontBay(bw, first, picture, bay, false, vend, room);
    if (typeof shopGoodsBay === 'function') shopGoodsBay(bw, first, picture, bay, vend);
    if (room) storeFurnish(room);
    else {
      const display = storeCases.get(storeKeyHere());
      if (display) caseGoods(display);
    }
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
    typeof storeMaterials === 'function' && storeMaterials,
    typeof retailMaterials === 'function' && retailMaterials,
    typeof diningMaterials === 'function' && diningMaterials,
    typeof viaductMaterials === 'function' && viaductMaterials,
    typeof lotsMaterials === 'function' && lotsMaterials,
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
    typeof storeLights === 'function' && storeLights,
    typeof retailLights === 'function' && retailLights,
    typeof diningLights === 'function' && diningLights,
    typeof lotsLights === 'function' && lotsLights,
  ])
    if (light) light(n);
}

// Walk-in shops. Most open shop bays are rooms you can walk into. While
// house() (src/city.js) builds a shop edge it asks storeRoom() about each bay;
// for a bay that gets a room it draws the room's shell and glass (storeShell,
// store-rooms.js) instead of the flat storefront picture, and while the
// sector registers it cuts the room out of the building's solid outline
// (opening in src/engine.js) and blocks the glass beside the door and the
// furniture (storeBlocks). The detail layer then draws the shop front with
// its door open (shopFrontBay) and the furniture (storeFurnish).
//
// A room is described in the bay frame of eachShopBay: x along the wall with
// the bay centred on 0, +z out to the street, y up.
//   key            where the bay is, the same in both layers
//   kind, picture  as shopKind(picture); bay is the seed of the bay
//   bw             the bay width
//   w, d, h        the inside: x from -w/2 to w/2, z from -d to 0, y 0 to h
//   door           [x0, x1], the door opening in the front at z = 0, open up
//                  to doorTop; glass fills the rest of the front up to head
//   head, doorTop  from frontFrame (shop-fronts.js); a bulkhead closes the
//                  front from head up to the ceiling
//   first          the storey height of the building
// The glass stands at z = 0.04, inside the shop front frame. Furniture keeps
// clear of the entry, x from door[0] - 0.1 to door[1] + 0.2 and z from -1.4
// to 0, and leaves an aisle at least 0.9 m wide from it to every part of the
// room a visitor should reach. Things lower than 1 m keep 0.15 m off the glass.
const storeKinds = ['tea', 'ramen', 'mart', 'cafe', 'izakaya', 'books', 'florist', 'bakery'],
  storeRetailKinds = ['tea', 'mart', 'books', 'florist', 'bakery'],
  // The depth each trade would like, in metres; shallower buildings get less.
  storeDepth = { tea: 5, ramen: 6, mart: 8, cafe: 6.5, izakaya: 6.5, books: 7, florist: 4.5, bakery: 5.5 },
  storeRooms = new Map(), storeCases = new Map();
function storeKeyHere() {
  const [u, v] = world(0, 0);
  return Math.round(u * 20) + ',' + Math.round(v * 20);
}
// In house()'s frame for one bay (centred on 0): the bay's room, or null when
// the bay keeps its painted storefront. taken lists the guards (room.guard:
// a room grown by 0.3 m, and 0.6 m at the back) of rooms already cut into
// other walls of this building, so rooms on two walls never meet. Bays of one
// wall sit side by side with a 0.24 m partition between their rooms.
function storeRoom(p, bw, first, picture, bay, taken, displayOnly = false) {
  const kind = shopKind(picture),
    [u, v] = world(0, 0);
  if (!storeKinds.includes(kind) || first < 2.9 || bw < 2.8 || kitchenTown(u, v) || ameyokoLane(u, v)) return null;
  // Other buildings and landmarks (fixedSolids in src/engine.js) must keep
  // out of the room and of the way in from the street.
  const w = bw - 0.24,
    free = (x, z) => {
      const [a, b] = world(x, z);
      for (const path of solids.get(hash(a, b)) || [])
        if (path !== p && fixedSolids.has(path) && inside(a, b, path)) return false;
      return true;
    },
    fits = (x, z) => {
      const [a, b] = world(x, z);
      return inside(a, b, p) && !taken.some((ring) => inside(a, b, ring)) && free(x, z);
    },
    mid = (shopDoor(bw)[0] + shopDoor(bw)[1]) / 2;
  if (displayOnly) return storeCase(bw, first, picture, bay, fits);
  for (const [x, z] of [[mid, 0.45], [mid - 0.35, 0.9], [mid + 0.35, 0.9], [mid, 1.5], [mid, 2.2]])
    if (!free(x, z) || inside(...world(x, z), p)) return null;
  let depth = 0;
  for (let d = storeDepth[kind]; d >= 3; d -= 0.5) {
    // The walls and a margin behind the back wall must be inside too.
    const back = d + 0.3,
      nx = Math.ceil(bw / 0.5),
      nz = Math.ceil(back / 0.5);
    let ok = true;
    for (let i = 0; i <= nx && ok; i++)
      for (let j = 0; j <= nz && ok; j++) ok = fits(-bw / 2 + 0.02 + ((bw - 0.04) * i) / nx, -0.05 - ((back - 0.05) * j) / nz);
    if (ok) {
      depth = d;
      break;
    }
  }
  if (!depth) return null;
  const front = typeof frontFrame === 'function' ? frontFrame(bw, first, picture, bay) : { head: 2.3, doorTop: 2.05 },
    h = clamp(first - 0.28, Math.max(2.55, front.head + 0.12), 3.2),
    // at is the bay frame in the world, [x, z, cos, sin] as used by at().
    room = { key: storeKeyHere(), kind, picture, bay, bw, w, d: depth, h, door: shopDoor(bw), head: front.head, doorTop: front.doorTop, first, at: [...frame] };
  room.guard = [...world(-bw / 2 - 0.3, 0.3), ...world(bw / 2 + 0.3, 0.3), ...world(bw / 2 + 0.3, -depth - 0.6), ...world(-bw / 2 - 0.3, -depth - 0.6)];
  storeRooms.set(room.key, room);
  return room;
}
// The room storeRoom() would make here, leaving storeRooms as it was.
function storeProbe(...bay) {
  const key = storeKeyHere(),
    known = storeRooms.get(key),
    room = storeRoom(...bay);
  if (known) storeRooms.set(key, known);
  else storeRooms.delete(key);
  return room;
}
// The walk-in rooms a building will have, for the street plan, which is made
// before any sector and so before house() registers them. It takes house()'s
// steps in the same order, with the same draws from the building's seed: a
// room for each bay of a shop wall, and the space one open home takes up
// (openResidence in open-homes.js).
const storeForecasts = new Map();
function storeForecast({ x, z, p, height, floors, seed }) {
  let rooms = storeForecasts.get(p);
  if (rooms) return rooms;
  storeForecasts.set(p, (rooms = []));
  const rand = random(seed),
    first = floors === 1 ? height : Math.min(3.55, (height / floors) * 1.11),
    taken = [];
  let housed = typeof openResidence !== 'function' || typeof facadeLook !== 'function' || first < 2.9 || seed % 3 === 0;
  rand();
  const k = Math.floor(rand() * 16);
  edges(
    p,
    (a, b, c, d) =>
      segment(c, d, a, b, (w) => {
        const shop = w > 3.3 && (rand() < 0.48 || shoppingArea(x, z)) && streetFacing();
        if (!shop) {
          if (housed || w < 4.7 || w > 16 || !streetFacing()) return;
          const home = storeProbe(p, Math.min(w, 6.4), first, 3, seed, taken);
          if (!home || home.d < 4) return;
          taken.push(home.guard);
          housed = true;
          return;
        }
        const n = shopBays(w),
          found = [];
        for (let i = 0; i < n; i++)
          at(((i + 0.5) * w) / n - w * 0.5, 0, 0, () => {
            const room = storeProbe(p, w / n, first, (k + i * 7) % 16, seed + i, taken);
            if (room) found.push(room);
          });
        rooms.push(...found);
        taken.push(...found.map((room) => room.guard));
        if (w > 4.5) rand();
      }),
    true,
  );
  return rooms;
}
// Every door the walls of an outline could hold, whether or not a shop opens
// there: a quick first look before the forecast.
const storeDoorSpots = new Map();
function storeDoorsMaybe(p) {
  let spots = storeDoorSpots.get(p);
  if (spots) return spots;
  storeDoorSpots.set(p, (spots = []));
  edges(
    p,
    (a, b, c, d) =>
      segment(c, d, a, b, (w) => {
        const n = shopBays(w);
        if (w > 3.3) for (let i = 0; i < n; i++) at(((i + 0.5) * w) / n - w * 0.5, 0, 0, () => spots.push({ at: [...frame], door: shopDoor(w / n) }));
      }),
    true,
  );
  return spots;
}
// How something solid with these corners (world x, z pairs) stands to a door:
// 2 shutting it, within a metre of the wall with no gap for a walker, who is
// 0.42 m across; 1 in the way straight in through its middle from 2.2 m out;
// 0 clear of that way.
const STORE_REACH = 2.45;
function storeDoorBlock({ at: [u, v, c, s], door: [a, b] }, corners) {
  const xs = corners.map(([x, z]) => c * (x - u) + s * (z - v)),
    zs = corners.map(([x, z]) => -s * (x - u) + c * (z - v)),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    z0 = Math.min(...zs),
    mid = (a + b) / 2;
  if (z0 > STORE_REACH || Math.max(...zs) < 0) return 0;
  if (z0 < 1 && Math.max(x0 - a, b - x1) < 0.55) return 2;
  return x0 < mid + 0.3 && x1 > mid - 0.3 ? 1 : 0;
}
// A shallow, sealed display fits many tapered lots where a full room
// would go through the neighbouring wall. Keep the building solid there.
function storeCase(bw, first, picture, bay, fits) {
  for (const d of [.91, .57]) {
    const w=bw-.68;
    let ok=true;
    for(let i=0;i<=Math.ceil(w/.4) && ok;i++) {
      const x=-w/2+w*i/Math.ceil(w/.4);
      for(const z of [-.06,-d/2,-d-.08]) if(!fits(x,z)) { ok=false; break; }
    }
    if(!ok) continue;
    const display = {display:true,at:[...frame],kind:shopKind(picture),bay,w,bw,d,first,
      head:frontFrame(bw,first,picture,bay).head,
      guard:[...world(-w/2-.1,.1),...world(w/2+.1,.1),...world(w/2+.1,-d-.15),...world(-w/2-.1,-d-.15)]};
    storeCases.set(storeKeyHere(),display);
    return display;
  }
  return null;
}
function caseGoods({w,d,kind,bay,head}) {
  const stock={
    tea:['tins','teaBoxes'],ramen:['noodles','bottles'],mart:['snacks','sundries','bottles'],
    cafe:['tins','cakes'],izakaya:['bottles','tins'],books:['oldSpines','spines','mags'],
    florist:['leaves','flowers'],bakery:['breads','cakes','bagged']
  };
  const r=random(bay*413+79);
  at(-w/2+.015,-d+.02,0,()=>retailShelves(w-.03,.25,head-.1,6,stock[kind],0x634533,0xaa764e,0xdbb682,r));
  // A stepped front row, with real silhouettes and gaps at grazing angles.
  for (let i=0;i<2;i++) {
    const span=w*.45, x=(i-.5)*w*.49, top=.72+i*.18;
    box(x,.03,-.156,span,top-.03,.22,0x754530);
    box(x,top,-.156,span+.04,.033,.235,0xe2b783);
    const n=Math.floor(span/.24);
    for(let j=0;j<n;j++) {
      const cx=x+((j+.5)/n-.5)*span, y=top+.033;
      const tint=[0x265851,0xa6422a,0xd6b875,0x233751,0xdbb992][Math.floor(r()*5)];
      const h=.12+r()*.16;
      if (kind==='books' || kind==='bakery' || j%3) {
        box(cx,y,-.15,.162,h,.13,tint);
        box(cx,y+h*.33,-.081,.124,.063,.008,0xf9edcd);
      } else {
        pole(cx,y,-.15,.075,h,tint,8,.053);
        pole(cx,y+h,-.15,.055,.025,0xb38a46,8);
      }
    }
  }
}
// The furniture of a room, as boxes in the bay frame ({ x, z, w, d, solid }
// and whatever the drawing needs), from the retail or dining layer. The plan
// is seeded by the bay, so both layers get the same one.
const storePlans = new Map();
function storePlan(room) {
  if (!storePlans.has(room.key)) {
    const plan = storeRetailKinds.includes(room.kind)
      ? typeof retailPlan === 'function' && retailPlan(room)
      : typeof diningPlan === 'function' && diningPlan(room);
    storePlans.set(room.key, plan || []);
  }
  return storePlans.get(room.key);
}
// City layer, while the sector registers: solid furniture becomes obstacles.
function storeBlocks(room) {
  for (const it of storePlan(room)) {
    if (it.solid) obstacle(it.x, it.z, it.w, it.d);
    if (it.t==='bar' || it.t==='counter' || it.t==='register') {
      at(...it.f, () => {
        if (it.t==='bar') {
          // The front quarter metre of the solid plan represents stools.
          const top=it.kind==='ramen' ? .97 : it.kind==='cafe' ? 1.02 : 1;
          sampleAt((it.len/2-.12)*it.open,it.W+it.C-.066,0,false,top,.38);
        } else if(it.len>.6) {
          sampleAt(it.len-.105,it.dep-.043,room.kind==='tea'?1:2,false,it.h);
        }
      });
    }
  }
}
// Detail layer: the furniture and goods inside.
function storeFurnish(room) {
  const plan = storePlan(room);
  if (storeRetailKinds.includes(room.kind)) {
    if (typeof retailRoom === 'function') retailRoom(room, plan);
  } else if (typeof diningRoom === 'function') diningRoom(room, plan);
}
