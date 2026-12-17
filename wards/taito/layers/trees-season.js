// Seasons: the trees, lawns and lotus follow the date in Tokyo, as the sky
// does (cloudDay in src/clouds.js). ?date=YYYY-MM-DD in the address pins a
// date for comparing pictures; ?sky= keeps pinning the weather on its own.
// Everything here is decided once at load: the foliage sheet is painted for
// the date (trees-atlas.js), each deciduous tree keeps the share of its leaf
// cards that its own calendar leaves it and carries painted twigs on the
// rest (trees-grow.js), fallen leaves lie where the trees drop them and are
// swept, the lawns go straw-coloured while the zoysia sleeps
// (grassShader) and the lotus in Shinobazu Pond grows, flowers and dies
// back to a field of brown stalks (surfaces-water.js).
const seasonDate = (() => {
  const asked = /[?&]date=(\d{4})-(\d{1,2})-(\d{1,2})/.exec(typeof location === 'object' ? location.search : '');
  let y, m, d;
  if (asked) [y, m, d] = asked.slice(1).map(Number);
  else {
    const t = new Date(Date.now() + 9 * 3600000);
    [y, m, d] = [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
  }
  // Day of the year as in a common year, so a date keeps its day in leap years.
  const doy = Math.min(365, Math.round((Date.UTC(2001, m - 1, d) - Date.UTC(2001, 0, 1)) / 86400000) + 1);
  return { y, m, d, doy: doy > 0 ? doy : 1 };
})();
const seasonStep = (a, b, t) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
// The calendar of each deciduous species in Tokyo, in days of the year: leaf
// buds break (out[0]) and leaves reach full size (out[1]); colour turns
// (turn[0] to turn[1]) and then dries brown over dry days; the leaves fall
// (fall[0] to fall[1]) and lie on the ground for ground days more as they are
// swept. Somei-yoshino cherries bloom before their leaves (bloom: first
// flowers, full bloom, petals falling, last petals).
const seasonKinds = {
  zelkova: { out: [93, 128], turn: [314, 336], dry: 14, fall: [326, 357], ground: 24 },
  ginkgo: { out: [101, 136], turn: [312, 330], dry: 20, fall: [334, 353], ground: 22 },
  cherry: { out: [94, 120], turn: [283, 312], dry: 12, fall: [298, 336], ground: 16, bloom: [83, 89, 96, 103] },
};
// A species on day t: cover is the share of its spray cards in leaf (or in
// flower), size the size of its leaves, turn its autumn colour from 0 (green)
// through 1 (full colour) to 2 (dry brown), fresh the pale green of new
// leaves, bloom the cherry's flowers, ground the leaves lying beneath it and
// petals the fallen blossom.
function seasonAt(name, t) {
  const k = seasonKinds[name];
  if (!k) return { cover: 1, size: 1, turn: 0, fresh: 0, bloom: 0, ground: 0, petals: 0 };
  // Leaves on the ground linger into January.
  const late = t < 60 ? t + 365 : t,
    out = seasonStep(k.out[0], k.out[0] + 14, t),
    fall = 1 - seasonStep(k.fall[0], k.fall[1], late),
    leaf = out * fall,
    bloom = k.bloom ? seasonStep(k.bloom[0], k.bloom[1], t) * (1 - seasonStep(k.bloom[2], k.bloom[3], t)) : 0;
  return {
    cover: Math.max(leaf, bloom),
    leaf,
    size: 0.3 + 0.7 * seasonStep(k.out[0], k.out[1], t),
    turn: seasonStep(k.turn[0], k.turn[1], late) + seasonStep(k.turn[1], k.turn[1] + k.dry, late),
    fresh: 1 - seasonStep(k.out[0] + 6, k.out[1] + 18, t),
    bloom,
    ground: seasonStep(k.fall[0], k.fall[0] + 10, late) * (1 - seasonStep(k.fall[1], k.fall[1] + k.ground, late)),
    petals: k.bloom ? seasonStep(k.bloom[2] - 2, k.bloom[2] + 2, t) * (1 - seasonStep(k.bloom[3] + 2, k.bloom[3] + 9, t)) : 0,
  };
}
// Each species today. dens is how full its sprays are painted: as the leaves
// thin a tree keeps more cards, each with fewer leaves (cover / dens of
// them), so its last leaves are spread through the crown.
const seasonSpecies = Object.fromEntries(
  Object.keys(seasonKinds).map((name) => {
    const st = seasonAt(name, seasonDate.doy);
    st.dens = Math.max(0.25, Math.sqrt(st.cover));
    return [name, st];
  }),
);
// Whether any tree stands bare or part bare today, so the twig sheet is needed.
const seasonTwigs = Object.values(seasonSpecies).some((s) => s.cover < 0.999 || s.ground > 0 || s.petals > 0);
// One tree's own calendar: a few days either way, and street trees planted in
// paving by warm walls keep their leaves up to ten days longer and break bud
// a few days sooner. Its own seeded sequence, so its shape stays the same.
function treeSeason(name, X, Z, planted) {
  if (!seasonKinds[name]) return null;
  const S = random(Math.abs(Math.floor(X * 53 + Z * 97)) + 5),
    street = planted && !parks.some(([x, z, a, b]) => ((X - x) / a) ** 2 + ((Z - z) / b) ** 2 < 1),
    shift = (S() - 0.5) * 9,
    warm = street ? S() * 10 : 0,
    t = seasonDate.doy,
    // Autumn runs late by the walls, spring early.
    own = seasonAt(name, t > 200 ? t - shift - warm : t - shift + warm * 0.4),
    species = seasonSpecies[name];
  // How far this tree's colour runs ahead of (positive) or behind its
  // species', for a tint over the painted leaves: greener or browner.
  own.ahead = Math.max(-1, Math.min(1, own.turn - species.turn));
  own.rand = S;
  own.street = street;
  return own;
}
// Lawns of zoysia: green from late April, straw from late November.
const seasonLawn = seasonStep(98, 132, seasonDate.doy) * (1 - seasonStep(304, 338, seasonDate.doy));
// Lotus in Shinobazu Pond: young pads (grow), standing leaves (leaf), flowers
// (bloom), browning (brown) and the dead winter stalks (dead), each 0 to 1.
const seasonLotus = (() => {
  const t = seasonDate.doy,
    grow = seasonStep(110, 150, t),
    brown = seasonStep(262, 312, t),
    dead = Math.max(seasonStep(300, 330, t), 1 - seasonStep(95, 140, t));
  return { grow, leaf: grow * (1 - seasonStep(300, 325, t)), bloom: seasonStep(186, 198, t) * (1 - seasonStep(226, 242, t)), brown, dead };
})();
// The nearest road edge within reach of a point: a point on it, the edge's
// direction and the way out of the road, or null.
function seasonKerb(X, Z, reach) {
  let best = null;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const [a, b, c, d, k] of sectors.get(hash(X + i * size, Z + j * size, size))?.roads || []) {
        const L2 = (c - a) ** 2 + (d - b) ** 2;
        if (L2 < 1) continue;
        const t = clamp(((X - a) * (c - a) + (Z - b) * (d - b)) / L2, 0, 1),
          px = a + t * (c - a),
          pz = b + t * (d - b),
          dist = Math.hypot(X - px, Z - pz),
          edge = dist - widths[k] / 2;
        if (edge < 0.3 || edge > reach || (best && edge > best.edge)) continue;
        const L = Math.sqrt(L2),
          ox = (X - px) / dist,
          oz = (Z - pz) / dist;
        best = { edge, x: px + (ox * widths[k]) / 2, z: pz + (oz * widths[k]) / 2, dx: (c - a) / L, dz: (d - b) / L, ox, oz };
      }
  return best;
}
// Leaves where a tree drops them: a scatter under the crown, thicker round
// the trunk, and, under street trees, a drift swept against the kerb, where
// the wind and the sweepers leave them. Each is a flat card of the twig
// sheet's lower row lying a centimetre above the ground, in the leaves' batch.
function fallenLeaves(X, Z, name, season, A, girth, planted) {
  const leaves = buf('foliage'),
    S = season.rand,
    petals = season.petals || 0,
    amount = Math.max(season.ground, petals);
  if (amount < 0.04) return;
  const scatter = name === 'ginkgo' ? twigCells.ginkgoFallen : petals > season.ground ? twigCells.petals : twigCells.brownFallen,
    heap = name === 'ginkgo' ? twigCells.ginkgoHeap : scatter,
    tint = color(0xf0ece4);
  let lift = 0.011;
  const lay = (x, z, s, cell) => {
    const a = S() * 2 * PI,
      c = (Math.cos(a) * s) / 2,
      d = (Math.sin(a) * s) / 2,
      n0 = leaves.p.length / 3,
      cx = (cell % 4) + 4,
      u0 = cx / 4 + 0.003,
      u1 = (cx + 1) / 4 - 0.003,
      lit = 0.82 + 0.3 * S();
    // Each card a little above the last, so overlapping ones never fight.
    lift = lift > 0.02 ? 0.011 : lift + 0.0006;
    leaves.p.push(x - c + d, lift, z - d - c, x + c + d, lift, z + d - c, x + c - d, lift, z + d + c, x - c - d, lift, z - d + c);
    for (let k = 0; k < 4; k++) {
      leaves.n.push(0, 1, 0);
      leaves.c.push(tint.r * lit, tint.g * lit, tint.b * lit);
    }
    leaves.u.push(u0, 0.997, u1, 0.997, u1, 0.503, u0, 0.503);
    leaves.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
  };
  if (!leaves.n) leaves.n = [];
  const kerb = planted ? seasonKerb(X, Z, 6) : null,
    // Leaves spread as far again as the crown, more of them downwind (the
    // breeze is from the south-south-east, wind.js); pavements under street
    // trees are swept, park ground keeps more.
    reach = Math.max(3, A * 1.5),
    under = Math.round(amount * (kerb ? 7 : 14) * Math.min(2.2, reach / 3));
  for (let i = 0; i < under; i++) {
    const a = S() * 2 * PI,
      d = reach * Math.sqrt(S());
    lay(X + Math.cos(a) * d - 0.12 * d, Z + Math.sin(a) * d - 0.33 * d, 0.7 + 0.6 * S(), scatter);
  }
  // Round the trunk, in the pit or on the grass at its foot.
  for (let i = 0, n = Math.round(1 + 2.5 * amount); i < n; i++) {
    const a = S() * 2 * PI,
      d = girth + 0.15 + 0.35 * S();
    lay(X + Math.cos(a) * d, Z + Math.sin(a) * d, 0.75 + 0.35 * S(), i ? scatter : heap);
  }
  if (!kerb) return;
  // A drift along the kerb, in the gutter and against it on the pavement.
  const span = Math.min(7, A * 1.4 + 1.5);
  for (let t = -span; t < span; t += 0.42 + 0.3 * S()) {
    if (S() > amount * 1.2) continue;
    const off = (S() - 0.65) * 0.55,
      x = kerb.x + kerb.dx * t - kerb.ox * off,
      z = kerb.z + kerb.dz * t - kerb.oz * off;
    lay(x, z, 0.5 + 0.35 * S() * (1 - Math.abs(t) / span), S() < 0.5 ? heap : scatter);
  }
}
