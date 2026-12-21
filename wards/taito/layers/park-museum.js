// The national museum at the north end of Ueno Park, after the halls of the
// early Shōwa years: a long two-storey block of pale tile on a granite
// plinth under a great hipped roof of grey tiles with deep eaves, a taller
// entrance pavilion at its centre with three doors up a flight of steps, and
// a forecourt with a round pool and its jet.
//
// The museum's frame: x along the front, z out from it (south-south-west).
const museumFrame = { x: -1821, z: -931, a: 0.52 },
  museumPool = { x: 0, z: 56, r: 8 };
// The forecourt pool joins the map's water before anything reads it, so that
// it is drawn, reflects and is walked round like the others.
(function museumPoolWater() {
  const { x, z, a } = museumFrame,
    c = Math.cos(a),
    s = Math.sin(a),
    ring = [];
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * 2 * PI,
      u = museumPool.x + (museumPool.r + 0.3) * Math.cos(t),
      v = museumPool.z + (museumPool.r + 0.3) * Math.sin(t);
    ring.push(x + c * u - s * v, z + s * u + c * v);
  }
  data.water.push([ring]);
})();
function parkMuseum() {
  const { x, z, a } = museumFrame;
  at(x, z, a, () => {
    museumHall();
    museumRoof(0, 0, 118 + 4.8, 40 + 4.8, 16.2, 10.5);
    museumRoof(0, 17, 34 + 3.6, 21 + 3.6, 18.2, 9);
    museumForecourt();
  });
  const c = Math.cos(a),
    s = Math.sin(a),
    [px, pz] = [x + c * museumPool.x - s * museumPool.z, z + s * museumPool.x + c * museumPool.z],
    jets = [[px, pz, 3.4]];
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * 2 * PI;
    jets.push([px + 3.3 * Math.cos(t), pz + 3.3 * Math.sin(t), 1.25]);
  }
  if (typeof parkFountain === 'function') parkFountain(jets, [px, pz, 10], [-s, c]);
}
// A window of the hall: dark glass in a stone surround with its sill and
// lintel, a mullion and a transom. v: the face of the wall.
function museumWindow(u, y, v, w, h) {
  const trim = 0xbeb8ac;
  wall(u, y, v + 0.02, w, h, 0x56616c, 'window');
  box(u, y - 0.2, v - 0.05, w + 0.56, 0.2, 0.32, trim);
  box(u, y + h, v - 0.05, w + 0.44, 0.34, 0.24, trim);
  for (const s of [-1, 1]) box(u + s * (w / 2 + 0.11), y, v - 0.05, 0.22, h, 0.22, trim);
  box(u, y, v + 0.02, 0.075, h, 0.07, dark);
  box(u, y + h * 0.72, v + 0.02, w, 0.075, 0.07, dark);
}
function museumHall(...args) {
  return cityPart('Museum', () => drawMuseumHall(...args));
}
function drawMuseumHall() {
  const body = 0xcdb99d,
    trim = 0xbeb8ac,
    granite = 0x8a8881,
    tiles = 0xffefda;
  box(0, 0, 0, 118, 16.2, 40, body);
  obstacle(0, 0, 118, 40);
  // Pale tile over the front and the ends, on a plinth of dark granite.
  wall(0, 1.2, 20.03, 118, 15, tiles, 'masonry', 15, 2);
  box(0, 0, 20.1, 118.6, 1.2, 0.5, granite);
  box(0, 7.35, 20.1, 118.4, 0.34, 0.3, trim);
  box(0, 15.4, 20.15, 118.8, 0.8, 0.56, trim);
  for (const s of [-1, 1])
    at(s * 59, 0, s * PI / 2 + PI, () => {
      wall(0, 1.2, 0.03, 40, 15, tiles, 'masonry', 5, 2);
      box(0, 0, 0.1, 40.6, 1.2, 0.5, granite);
      box(0, 7.35, 0.1, 40.4, 0.34, 0.3, trim);
      box(0, 15.4, 0.15, 40.8, 0.8, 0.56, trim);
      for (let k = -4; k <= 4; k++) {
        museumWindow(k * 4.1, 2.1, 0.1, 1.7, 4.4);
        museumWindow(k * 4.1, 8.9, 0.1, 1.7, 4.6);
      }
    });
  // Rows of tall windows either side of the pavilion, two storeys of them,
  // with pilasters between the bays.
  for (let j = -16; j <= 16; j++) {
    if (Math.abs(j) <= 5) continue;
    const u = j * 3.36;
    museumWindow(u, 2.1, 20.1, 1.7, 4.4);
    museumWindow(u, 8.9, 20.1, 1.7, 4.6);
    box(u + 1.68, 1.2, 20.12, 0.46, 14.2, 0.16, trim);
  }
  // The entrance pavilion, taller, standing forward of the front.
  box(0, 0, 18.6, 34, 18.2, 17.2, 0xc2ac90);
  wall(0, 1.2, 27.23, 34, 16.6, tiles, 'masonry', 4.4, 2.2);
  box(0, 0, 27.3, 34.6, 1.2, 0.5, granite);
  box(0, 17.3, 27.35, 34.8, 0.9, 0.6, trim);
  box(0, 7.9, 27.3, 34.4, 0.34, 0.3, trim);
  for (const s of [-1, 1]) {
    at(s * 17, 23.6, s * PI / 2 + PI, () => {
      wall(0, 1.2, 0.03, 7.2, 16.6, tiles, 'masonry', 1, 2.2);
      museumWindow(0, 9.6, 0.1, 1.8, 5.4);
    });
    // Quoins of stone at the pavilion's corners.
    box(s * 16.7, 1.2, 27.1, 0.9, 16.1, 0.5, trim);
  }
  for (let j = -2; j <= 2; j++) museumWindow(j * 4.6, 9.6, 27.3, 2.2, 5.6);
  // Three tall doors under stone heads.
  for (const u of [-5.6, 0, 5.6]) {
    box(u, 1.2, 27.25, 3.7, 5.7, 0.2, 0x272322);
    wall(u, 1.25, 27.38, 3.3, 4.5, 0x8c8682, 'door');
    box(u, 6.9, 27.3, 4.5, 0.55, 0.36, trim);
    for (const s of [-1, 1]) box(u + s * 2.05, 1.2, 27.3, 0.42, 5.7, 0.36, trim);
    luminaire(u, 27.6, 0.76, 3.8);
  }
  // The steps, the cheek walls beside them and the lamps at their foot.
  for (let j = 0; j < 8; j++) box(0, 0, 27.45 + j * 0.39, 24, 0.15 * (8 - j), 0.415, 0xc9c1b4);
  obstacle(0, 28.9, 24, 3.4);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) box(s * 11.72, 0, 27.55 + j * 0.78, 0.55, 1.97 - j * 0.34, 0.83, trim);
    lamp(s * 12.66, 30.4, true);
  }
}
// A hipped roof of grey tiles centred at (cx, cz) over w by d (its eaves),
// rising from y0 by rise, a little flatter at the eaves than near the ridge.
// The tiles run in courses down each face, the round eave tiles only along
// the eaves; ridge and hips under rolls of tile; a dark soffit and fascia
// under the eaves.
function museumRoof(cx, cz, w, d, y0, rise) {
  const run = Math.min(w, d) / 2,
    f = (t) => 0.55 * t + 0.45 * t * t,
    radii = [0, 0.75];
  for (let k = 1; k <= 6; k++) radii.push(0.75 + ((run - 0.75) * k) / 6);
  const ringAt = (r) => ({ x: w / 2 - r, z: d / 2 - r, y: y0 + rise * f(r / run) }),
    g = buf('kawara'),
    col = color(white);
  // A face of four corners [x, y, z] with their u, from v0 to v1.
  const face = (p, us, v0, v1) => {
    const n = g.p.length / 3;
    p.forEach(([x, y, z], i) => {
      g.p.push(...pos(cx + x, y, cz + z));
      g.c.push(col.r, col.g, col.b);
      g.u.push(us[i], i < 2 ? v0 : v1);
    });
    g.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (let k = 0; k < radii.length - 1; k++) {
    const A = ringAt(radii[k]),
      B = ringAt(radii[k + 1]),
      v0 = k ? 0.22 : 0,
      v1 = k ? 1 : 0.22,
      U = 2.7;
    for (const s of [-1, 1]) {
      face([[-A.x, A.y, s * A.z], [A.x, A.y, s * A.z], [B.x, B.y, s * B.z], [-B.x, B.y, s * B.z]], [-A.x / U, A.x / U, B.x / U, -B.x / U], v0, v1);
      face([[s * A.x, A.y, -A.z], [s * A.x, A.y, A.z], [s * B.x, B.y, B.z], [s * B.x, B.y, -B.z]], [-A.z / U, A.z / U, B.z / U, -B.z / U], v0, v1);
    }
  }
  // Rolls of tile along the hips and the ridge.
  const roll = (a, b) => {
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      l = Math.hypot(dx, dz) || 1,
      nx = (-dz / l) * 0.3,
      nz = (dx / l) * 0.3,
      lift = (p, side, up) => pos(cx + p[0] + nx * side, p[1] + up, cz + p[2] + nz * side);
    quad(lift(a, -1, 0.02), lift(b, -1, 0.02), lift(b, 0, 0.3), lift(a, 0, 0.3), 0x464854);
    quad(lift(a, 0, 0.3), lift(b, 0, 0.3), lift(b, 1, 0.02), lift(a, 1, 0.02), 0x464854);
  };
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (let k = 0; k < radii.length - 1; k++) {
        const A = ringAt(radii[k]),
          B = ringAt(radii[k + 1]);
        roll([sx * A.x, A.y, sz * A.z], [sx * B.x, B.y, sz * B.z]);
      }
  const top = ringAt(run);
  if (w >= d) roll([-top.x, top.y, 0], [top.x, top.y, 0]);
  else roll([0, top.y, -top.z], [0, top.y, top.z]);
  // The fascia along the eaves and the soffit back to the walls.
  const eave = ringAt(0),
    o = 2.4;
  for (const s of [-1, 1]) {
    quad(pos(cx - eave.x, y0, cz + s * eave.z), pos(cx + eave.x, y0, cz + s * eave.z), pos(cx + eave.x, y0 - 0.42, cz + s * eave.z), pos(cx - eave.x, y0 - 0.42, cz + s * eave.z), 0x3b3633);
    quad(pos(cx + s * eave.x, y0, cz - eave.z), pos(cx + s * eave.x, y0, cz + eave.z), pos(cx + s * eave.x, y0 - 0.42, cz + eave.z), pos(cx + s * eave.x, y0 - 0.42, cz - eave.z), 0x3b3633);
    quad(pos(cx - eave.x, y0 - 0.42, cz + s * eave.z), pos(cx + eave.x, y0 - 0.42, cz + s * eave.z), pos(cx + eave.x - o, y0 - 0.42, cz + s * (eave.z - o)), pos(cx - eave.x + o, y0 - 0.42, cz + s * (eave.z - o)), 0x57504a);
    quad(pos(cx + s * eave.x, y0 - 0.42, cz - eave.z), pos(cx + s * eave.x, y0 - 0.42, cz + eave.z), pos(cx + s * (eave.x - o), y0 - 0.42, cz + eave.z - o), pos(cx + s * (eave.x - o), y0 - 0.42, cz - eave.z + o), 0x57504a);
  }
}
// The forecourt: a round pool in a granite kerb on the axis of the steps,
// with its jets (parkMuseum()).
function museumForecourt() {
  const { x: px, z: pz, r } = museumPool,
    n = 36;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * 2 * PI,
      t1 = ((i + 1) / n) * 2 * PI,
      R = r + 0.35;
    segment(px + R * Math.cos(t0), pz + R * Math.sin(t0), px + R * Math.cos(t1), pz + R * Math.sin(t1), (len) => {
      box(0, 0, 0, len + 0.06, 0.39, 0.7, 0xc9c1b4);
      box(0, 0.39, 0, len + 0.1, 0.055, 0.86, i % 3 ? 0xbeb8ac : 0xbdb4a5);
    });
  }
  for (const [u, v, h] of [[0, 0, 3.4], ...Array.from({ length: 8 }, (_, i) => [3.3 * Math.cos((i / 8) * 2 * PI), 3.3 * Math.sin((i / 8) * 2 * PI), 1.25])])
    pole(px + u, -0.03, pz + v, h > 3 ? 0.11 : 0.06, 0.06, dark, 8, h > 3 ? 0.08 : 0.045);
}
