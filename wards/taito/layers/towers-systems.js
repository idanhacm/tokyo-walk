// Taitō's mid- and high-rise blocks (six floors and up): which façade system
// a block wears, chosen once from its own random stream by its height,
// footprint and street. Mansions (apartment blocks) show balconies to the
// street and their open corridors to the back; offices stand in curtain
// walls, ribbon windows or ALC panels; on a main road a block may stand on
// a clad, glazed two-storey base and step back its top floor behind a
// terrace. Roofs get lift overruns, louvred plant screens and empty sign
// frames. The cells are painted in towers-cells.js; facadeLook and
// facadeFace (buildings-facades.js) and buildingTop (buildings-roofs.js)
// call in here.

// The older cell a tower system stands in for, for the house and street
// layers, which plan doors and balconies from the first nine cells.
const towerProxy = {
  balcony: 'beige',
  railing: 'beige',
  corridor: 'beige',
  office: 'curtain',
  ribbon: 'curtain',
  banded: 'mosaic',
  lobby: 'curtain',
};
function towerSystem(b, area, road, busy) {
  const t = random((b.seed ^ 0x7f4a7c15) >>> 0),
    pick = (list) => list[Math.floor(t() * list.length)],
    n = b.floors;
  let longest = 0;
  edges(b.p, (a, c, d, e) => (longest = Math.max(longest, Math.hypot(d - a, e - c))), true);
  // Offices gather on main roads and on deep plots; mansions everywhere else.
  const office = t() < (road ? (area > 300 ? 0.62 : 0.46) : busy ? 0.34 : area > 600 ? 0.26 : 0.12),
    kind = office
      ? pick(['office', 'office', 'ribbon', 'ribbon', 'curtain', 'brown', 'banded', 'alc', 'office', 2])
      : pick(['balcony', 'balcony', 'railing', 'railing', 'beige', 'banded', 'mosaic', 'grey', n < 10 ? 'stained' : 'balcony', 'railing', 1]),
    mansion = ['balcony', 'railing', 'beige'].includes(kind),
    tones = typeof facadeTones === 'object' ? facadeTones.lobby : [0x5b5957, 0xa59e95, 0x7d6259];
  const extra = {
    tower: true,
    // A long back wall of a mansion is its open corridor; short side walls
    // have punched windows in the same tile.
    back: mansion && t() < 0.8 ? facadeCell.corridor : -1,
    side: mansion ? pick([facadeCell.banded, facadeCell.mosaic, facadeCell.grey]) : -1,
    base: road && typeof kind === 'string' && t() < (office ? 0.8 : 0.5) ? pick(tones) : 0,
    // Off the main roads the street storey alone is clad.
    foot: 0,
    crown: null,
  };
  if (!extra.base && typeof kind === 'string' && t() < 0.7) extra.foot = pick(tones);
  // A recessed top floor behind a terrace on some of the taller blocks.
  if (typeof kind === 'string' && n >= 7 && area >= 140 && longest < 70 && t() < 0.45) {
    const inset = 1.3 + t() * 1.2,
      ring = towerInset(b.p, inset);
    if (ring) extra.crown = { ring, inset };
  }
  extra.screen = office || area > 500 ? t() < 0.7 : t() < 0.25;
  extra.frame = busy && t() < 0.35;
  // A stair and lift core standing out of some corridor walls (towerCore).
  extra.core = extra.back >= 0 && t() < 0.65 ? pick([0xc9c4ba, 0xb3afa6, 0xd9d4ca, 0xa39f98]) : 0;
  extra.towerSeed = b.seed;
  return { kind, extra, office };
}
// An expressed stair and lift core on a mansion's open-corridor wall: a
// blank shaft standing out of the corridors, with a steel door at its foot
// and a slot window at each landing, rising a storey above the roof. It is
// built in house()'s wall frame from the building's own seed, only where
// the ground in front is clear of buildings, roads, shorelines and map
// stops, and it registers itself as an obstacle like any wall.
function towerCore(look, w, h, first, floors) {
  const seed = look.towerSeed,
    [u0, v0] = world(0, 0),
    id = Math.round(u0 * 10) + ':' + Math.round(v0 * 10);
  // One core a building: the first wall in its outline order that has room.
  if (w < 8 || floors < 6 || (look.coreWall && look.coreWall !== id)) return;
  const cw = 2.6 + ((seed >> 5) % 3) * 0.4,
    d = 1.5 + ((seed >> 7) % 3) * 0.25,
    x = w >= 10.5 ? ((seed >> 3) & 1 ? 1 : -1) * (w / 2 - cw / 2 - 1.6) : 0;
  for (let s = x - cw / 2 - 0.3; s <= x + cw / 2 + 0.31; s += 0.5)
    for (let z = 0.3; z <= d + 1.4; z += 0.4) {
      const [u, v] = world(s, z);
      if (!inside(u, v, data.border) || nearRoad(u, v)) return;
      if (typeof kerbNearShore === 'function' && kerbNearShore(u, v)) return;
      for (const path of solids.get(hash(u, v)) || []) if (fixedSolids.has(path) && inside(u, v, path)) return;
    }
  const [u, v] = world(x, d / 2);
  if (stops.some((stop) => Math.hypot(stop[2] - u, stop[3] - v) < 12)) return;
  look.coreWall = id;
  const top = h + 2.5 + ((seed >> 9) % 3) * 0.35,
    storey = (h - first) / (floors - 1);
  box(x, 0, (d - 0.3) / 2, cw, top, d + 0.3, look.core);
  box(x, top, (d - 0.3) / 2, cw + 0.12, 0.15, d + 0.42, 0xe4e0d8);
  wall(x, 0, d + 0.012, 0.95, 2.1, 0x7b8086);
  for (let j = 0; j < floors - 1; j++) wall(x, first + (j + 0.45) * storey, d + 0.012, 0.5, 0.9, 0x4d5660);
  if (registering) obstacle(x, d / 2, cw, d);
}
// Whether the wall of the current frame faces a street (shop walls always do).
function towerFront(shop) {
  return shop || typeof streetFacing !== 'function' || streetFacing();
}
// The atlas cell a tower shows on the wall of the current frame.
function towerFaceCell(look, w, front) {
  if (!look.tower || look.cell < 0 || front) return look.cell;
  if (w >= 7.5 && look.back >= 0) return look.back;
  return look.side >= 0 ? look.side : look.cell;
}
// The footprint moved in by d on every edge (mitred corners), or null when
// that would fold it: each new corner must stay inside, each edge keep its
// direction, and enough roof must remain to stand on.
function towerInset(p, d) {
  const n = p.length / 2,
    pt = (i) => [p[((i + n) % n) * 2], p[((i + n) % n) * 2 + 1]];
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = pt(i),
      [c, e] = pt(i + 1);
    area += a * e - c * b;
  }
  const sign = area > 0 ? 1 : -1,
    out = [];
  for (let i = 0; i < n; i++) {
    const [ax, az] = pt(i - 1),
      [bx, bz] = pt(i),
      [cx, cz] = pt(i + 1),
      l1 = Math.hypot(bx - ax, bz - az),
      l2 = Math.hypot(cx - bx, cz - bz);
    if (l1 < 0.5 || l2 < 0.5) return null;
    // Inward normals of the edges into and out of this corner.
    const n1 = [(-(bz - az) / l1) * sign, ((bx - ax) / l1) * sign],
      n2 = [(-(cz - bz) / l2) * sign, ((cx - bx) / l2) * sign],
      k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    if (k < 0.3) return null;
    out.push(bx + (d * (n1[0] + n2[0])) / k, bz + (d * (n1[1] + n2[1])) / k);
  }
  let inner = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = [out[i * 2], out[i * 2 + 1]],
      [c, e] = [out[((i + 1) % n) * 2], out[((i + 1) % n) * 2 + 1]],
      [pa, pb] = pt(i),
      [pc, pe] = pt(i + 1);
    if (!inside(a, b, p) || (c - a) * (pc - pa) + (e - b) * (pe - pb) <= 0) return null;
    inner += a * e - c * b;
  }
  return Math.abs(inner) / 2 > Math.max(60, Math.abs(area) / 2 * 0.35) ? out : null;
}
// The recessed top floor: glazed walls in the tower's cell, a roof and a
// coping. Returns the roof it leaves to stand on.
function towerCrown(b, look) {
  const { ring } = look.crown,
    h = b.height,
    storey = clamp((h - 3.4) / Math.max(1, b.floors - 1), 2.7, 3.4),
    top = h + storey,
    ox = Math.max(0, look.cell) * 64;
  edges(
    ring,
    (a, c, d, e) =>
      segment(d, e, a, c, (w) => {
        const [u, v] = world(0, 0),
          oy = look.oy + (Math.abs(Math.round(u * 3 + v * 7)) % 7) * 4;
        quad(pos(-w / 2, h, 0), pos(w / 2, h, 0), pos(w / 2, top, 0), pos(-w / 2, top, 0), look.tint, 'facadeMix', Math.max(0.5, Math.round(w / 3.6) / 2), 0.5, ox, oy);
        parapet(w, top, look);
      }),
    true,
  );
  horizontal([ring], top, look.roof);
  return { h: top, p: ring };
}
// A louvred screen round rooftop plant: four sides of the shutter part of
// the utility cell, on a steel frame, in the roof frame of buildingTop.
function towerScreen(x, y, w, d, h) {
  const sides = [
    [x, d / 2, 0, w],
    [x, -d / 2, PI, w],
    [x + w / 2, 0, -PI / 2, d],
    [x - w / 2, 0, PI / 2, d],
  ];
  for (const [sx, sz, yaw, len] of sides)
    at(sx, sz, yaw, () =>
      quad(pos(-len / 2, y, 0), pos(len / 2, y, 0), pos(len / 2, y + h, 0), pos(-len / 2, y + h, 0), 0xd4d6d4, 'facadeMix', Math.max(1, Math.round(len / 3)) * 0.992, 0.49 * (h / 2.4), 8 * 64 + 0.004, 0.505),
    );
  box(x, y + h, 0, w + 0.1, 0.08, d + 0.1, 0x6a6e72);
}
// An empty sign frame on the roof, facing the nearest main road: a steel
// lattice and a blank panel, as many stand between tenants.
function towerSignFrame(b, look, base) {
  const road = look.road;
  if (!road) return;
  const [a, c, d, e] = road,
    angle = Math.atan2(e - c, d - a),
    nx = -Math.sin(angle),
    nz = Math.cos(angle),
    facing = ((a + d) / 2 - b.x) * nx + ((c + e) / 2 - b.z) * nz > 0 ? angle : angle + PI,
    bw = clamp(Math.sqrt(look.area) * 0.5, 4, 8),
    bh = 1.6 + (b.seed % 3) * 0.4,
    y0 = base + 0.9,
    y1 = y0 + bh,
    steel = 0x55595d;
  const corners = [[-bw / 2, -1.1], [bw / 2, -1.1], [bw / 2, 0.2], [-bw / 2, 0.2]];
  if (!corners.every(([u, v]) => inside(...worldAt(b.x, b.z, facing, u, v), b.p))) return;
  at(b.x, b.z, facing, () => {
    for (let i = 0; i <= 2; i++) {
      const x = -bw / 2 + 0.25 + (i * (bw - 0.5)) / 2;
      strut([x, b.height, 0], [x, y1 + 0.05, 0], 0.12, steel);
      strut([x, b.height, -1.0], [x, y0 + bh * 0.55, -0.03], 0.09, steel);
    }
    for (const y of [y0, (y0 + y1) / 2, y1]) strut([-bw / 2, y, -0.04], [bw / 2, y, -0.04], 0.08, steel);
    // The face, with three lamps on arms over it: a tenant's panel on most
    // frames (lit at night with the other signs), weathered blank on the rest.
    const r = random((b.seed ^ 0x51ed270b) >>> 0);
    if (typeof signboardCell === 'function' && r() < 0.6) {
      const [u, v, ou, ov] = signboardCell(Math.floor(r() * 8), true);
      quad(pos(-bw / 2, y0, 0.06), pos(bw / 2, y0, 0.06), pos(bw / 2, y1, 0.06), pos(-bw / 2, y1, 0.06), white, 'signboard', u, v, ou, ov);
    } else quad(pos(-bw / 2, y0, 0.06), pos(bw / 2, y0, 0.06), pos(bw / 2, y1, 0.06), pos(-bw / 2, y1, 0.06), [0xe4e5e1, 0xd7d9d6, 0xcfd3d4][b.seed % 3]);
    box(0, y0 - 0.06, 0.02, bw + 0.14, 0.06, 0.1, 0x3e4145);
    box(0, y1, 0.02, bw + 0.14, 0.06, 0.1, 0x3e4145);
    for (let i = 0; i < 3; i++) {
      const x = -bw / 2 + ((i + 0.5) * bw) / 3;
      strut([x, y1 + 0.02, 0.05], [x, y1 + 0.35, 0.7], 0.04, steel);
      box(x, y1 + 0.28, 0.72, 0.28, 0.1, 0.16, 0x3e4145);
    }
  });
}
