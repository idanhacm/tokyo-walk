// Empty ground: the lots, yards and corners that no building, road, park or
// water covers, and the strip under the elevated railway. Without this layer
// they show the ward's dusty base concrete (the 42 m tiles in prepare()).
//
// Plan. Each 88 m sector tile gets a 0.5 m raster of what covers the ground,
// made only from map data and the footprints and landmarks fixed before any
// sector loads, so it is the same whatever loads first. From every road
// segment, probes walk out from the back of the pavement into open ground on
// each side until they meet a building, another road, water or ground nearer
// another road, which gives a depth for every metre of frontage. Rectangles
// under that depth profile become lots, and each lot's size, depth and
// neighbours choose what it is: coin parking, residents' parking under a
// canopy, a gravel lot, a vacant lot behind a rope, a side yard between two
// buildings, a bicycle strip or a concrete apron. Under the viaduct, each bay
// between two bents is a bicycle park, a fenced store or an oil-stained floor.
//
// Layers. lotsSector (city layer, called from cityWork) raises canopies and
// registers every solid item while the sector registers. lotsDetail (detail
// layer) lays the ground and its paint and draws cars, machines, fences,
// bicycles, yard clutter and weeds (lots-draw.js): further off, the lots are
// too small to tell from the base ground. Both read the same seeded plan,
// cached per road segment side and per rail segment.
const lotsGrid = 88,
  lotsStep = 0.5,
  lotsCells = 176,
  // Open ground further than this from the back of the pavement is left as
  // it is: such ground is a block's hidden interior.
  lotsReach = 26,
  lotsY = -0.045;
const lotsBit = { solid: 1, road: 2, wet: 4, park: 8, out: 16, deck: 32, ban: 64, keep: 128 };
const lots = { still: null, tiles: new Map(), fronts: new Map(), decks: new Map(), last: null, waters: null, shore: null };

// A ring filled into a tile's raster by cell centres, with the same even-odd
// rule as inside() in src/engine.js. clear takes the bit off instead.
function lotsFill(t, ring, bit, clear = false) {
  // Only edges that reach the tile's rows can cross them.
  const top = t.z0,
    bottom = t.z0 + lotsGrid,
    near = [];
  let minZ = Infinity,
    maxZ = -Infinity;
  for (let i = 0, k = ring.length - 2; i < ring.length; k = i, i += 2) {
    const za = ring[i + 1],
      zb = ring[k + 1];
    if (Math.max(za, zb) < top || Math.min(za, zb) > bottom) continue;
    near.push(ring[i], za, ring[k], zb);
    minZ = Math.min(minZ, za, zb);
    maxZ = Math.max(maxZ, za, zb);
  }
  const N = lotsCells,
    j0 = Math.max(0, Math.ceil((minZ - t.z0) / lotsStep - 0.5)),
    j1 = Math.min(N - 1, Math.floor((maxZ - t.z0) / lotsStep - 0.5)),
    xs = [];
  for (let j = j0; j <= j1; j++) {
    const z = t.z0 + (j + 0.5) * lotsStep;
    xs.length = 0;
    for (let e = 0; e < near.length; e += 4) {
      const za = near[e + 1],
        zb = near[e + 3];
      if (za > z !== zb > z) xs.push(near[e] + ((z - za) * (near[e + 2] - near[e])) / (zb - za));
    }
    xs.sort((a, b) => a - b);
    for (let n = 0; n + 1 < xs.length; n += 2) {
      const i0 = Math.max(0, Math.ceil((xs[n] - t.x0) / lotsStep - 0.5)),
        i1 = Math.min(N - 1, Math.floor((xs[n + 1] - t.x0) / lotsStep - 0.5));
      for (let i = i0; i <= i1; i++) {
        if (clear) t.flag[j * N + i] &= ~bit;
        else t.flag[j * N + i] |= bit;
      }
    }
  }
}
// 8 m cells crossed by a shoreline, with their neighbours: the same cells
// kerbNearShore (streets-kit.js) keeps free of poles and props.
function lotsNearShore(u, v) {
  if (!lots.shore) {
    lots.shore = new Set();
    for (const rings of data.water)
      for (const ring of rings)
        edges(
          ring,
          (a, b, c, d) => {
            const n = Math.ceil(Math.hypot(c - a, d - b) / 4) || 1;
            for (let i = 0; i <= n; i++) lots.shore.add(hash(a + ((c - a) * i) / n, b + ((d - b) * i) / n, 8));
          },
          true,
        );
  }
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (lots.shore.has(hash(u + i * 8, v + j * 8, 8))) return true;
  return false;
}
// Ground the ward keeps as it is: the temple ways, Ueno's paths, reserved
// sites and the Kaminarimon approach (the same places kerbBanned skips).
function lotsBanned(u, v) {
  return (
    pedestrianStreet(u, v) ||
    pavedPath(u, v) ||
    reserveSite(u, v) ||
    skipPlanting(u, v) ||
    Math.hypot(u - stops[0][2], v - stops[0][3]) < 70 ||
    (v < 0 && v > -500 && Math.abs(u - axis(v)) < 34)
  );
}
// The deck of every rail segment: from -L to R across its line, as the
// viaduct layer builds it (2 m each side without it).
function lotsDeckWidth(a, b, c, d) {
  if (typeof viaductPlan === 'function') {
    const p = viaductPlan(a, b, c, d);
    return [p.L, p.R, p];
  }
  return [1.62, 1.62, null];
}
function lotsTile(tx, tz) {
  const id = tx * 100000 + tz;
  let t = lots.tiles.get(id);
  if (t) return t;
  // Footprints and landmarks only: obstacles come and go with sectors.
  if (!lots.still) lots.still = new Set(fixedSolids);
  const N = lotsCells,
    x0 = tx * lotsGrid,
    z0 = tz * lotsGrid;
  t = { tx, tz, x0, z0, flag: new Uint8Array(N * N), own: new Int16Array(lotsGrid * lotsGrid).fill(-2), segs: [], near: [] };
  lots.tiles.set(id, t);
  const flag = t.flag,
    X1 = x0 + lotsGrid,
    Z1 = z0 + lotsGrid,
    over = (minX, minZ, maxX, maxZ, m = 0) => maxX > x0 - m && minX < X1 + m && maxZ > z0 - m && minZ < Z1 + m;
  // Outside the ward border; most tiles lie wholly inside it.
  let crossed = false;
  edges(data.border, (a, b, c, d) => {
    if (!crossed && Math.max(a, c) >= x0 && Math.min(a, c) <= X1 && Math.max(b, d) >= z0 && Math.min(b, d) <= Z1) crossed = true;
  }, true);
  if (crossed) {
    lotsFill(t, data.border, lotsBit.out);
    for (let i = 0; i < flag.length; i++) flag[i] ^= lotsBit.out;
  } else if (!inside(x0 + 44, z0 + 44, data.border)) flag.fill(lotsBit.out);
  const seen = new Set();
  for (let i = Math.floor(x0 / 16); i <= Math.floor(X1 / 16); i++)
    for (let j = Math.floor(z0 / 16); j <= Math.floor(Z1 / 16); j++)
      for (const p of solids.get(i * 10000 + j) || [])
        if (lots.still.has(p) && !seen.has(p)) {
          seen.add(p);
          lotsFill(t, p, lotsBit.solid);
        }
  if (!lots.waters)
    lots.waters = data.water.map(([outer, ...holes]) => {
      const xs = outer.filter((_, i) => !(i % 2)),
        zs = outer.filter((_, i) => i % 2);
      return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), outer, holes];
    });
  for (const [a, b, c, d, outer, holes] of lots.waters)
    if (over(a, b, c, d)) {
      lotsFill(t, outer, lotsBit.wet);
      for (const h of holes) lotsFill(t, h, lotsBit.wet, true);
    }
  for (const [px, pz, pa, pb] of parks)
    if (over(px - pa, pz - pb, px + pa, pz + pb))
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const u = x0 + (i + 0.5) * lotsStep,
            v = z0 + (j + 0.5) * lotsStep;
          if (((u - px) / pa) ** 2 + ((v - pz) / pb) ** 2 < 1) flag[j * N + i] |= lotsBit.park;
        }
  // Reserved ground: sampled at the corners of 4 m blocks, then metre by
  // metre in blocks where the corners disagree or a neighbour has some.
  const M = 23,
    corner = new Uint8Array(M * M);
  let any = false;
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) if ((corner[j * M + i] = lotsBanned(x0 + i * 4, z0 + j * 4) ? 1 : 0)) any = true;
  if (any)
    for (let bj = 0; bj < 22; bj++)
      for (let bi = 0; bi < 22; bi++) {
        const k = bj * M + bi,
          n = corner[k] + corner[k + 1] + corner[k + M] + corner[k + M + 1];
        let near = n > 0;
        for (let j = Math.max(0, bj - 1); j <= Math.min(M - 1, bj + 2) && !near; j++)
          for (let i = Math.max(0, bi - 1); i <= Math.min(M - 1, bi + 2) && !near; i++) near = corner[j * M + i] === 1;
        if (!near) continue;
        for (let j = bj * 8; j < bj * 8 + 8; j += 2)
          for (let i = bi * 8; i < bi * 8 + 8; i += 2)
            if (n === 4 || lotsBanned(x0 + (i + 1) * lotsStep, z0 + (j + 1) * lotsStep)) {
              const c = j * N + i;
              flag[c] |= lotsBit.ban;
              flag[c + 1] |= lotsBit.ban;
              flag[c + N] |= lotsBit.ban;
              flag[c + N + 1] |= lotsBit.ban;
            }
      }
  // No solid props within 10 m of a map stop or in a shoreline cell.
  for (const [, , sx, sz] of stops)
    if (over(sx, sz, sx, sz, 10))
      for (let j = Math.max(0, Math.floor((sz - 10 - z0) / lotsStep)); j <= Math.min(N - 1, Math.floor((sz + 10 - z0) / lotsStep)); j++)
        for (let i = Math.max(0, Math.floor((sx - 10 - x0) / lotsStep)); i <= Math.min(N - 1, Math.floor((sx + 10 - x0) / lotsStep)); i++)
          if (Math.hypot(x0 + (i + 0.5) * lotsStep - sx, z0 + (j + 0.5) * lotsStep - sz) < 10) flag[j * N + i] |= lotsBit.keep;
  for (let i = 0; i < 11; i++)
    for (let j = 0; j < 11; j++) {
      if (!lotsNearShore(x0 + i * 8 + 4, z0 + j * 8 + 4)) continue;
      for (let b = j * 16; b < Math.min(N, j * 16 + 16); b++) for (let a = i * 16; a < Math.min(N, i * 16 + 16); a++) flag[b * N + a] |= lotsBit.keep;
    }
  // Roads with their pavements, and the segments that may own ground here.
  const near = (cx, cz) => {
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const s = sectors.get(hash(cx + i * lotsGrid, cz + j * lotsGrid, lotsGrid));
        if (s) for (const r of s[near.kind]) near.fn(r);
      }
  };
  const roads = [];
  near.kind = 'roads';
  near.fn = (r) => roads.push(r);
  near(x0 + 44, z0 + 44);
  // An end that meets no other road stops square just past its end, as
  // road() draws it; elsewhere the pavement edge turns round the corner.
  // Only roads near the tile can meet an end that matters to it.
  const local = roads.filter(([a, b, c, d]) => over(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), 16)),
    meets = (r, x, z) =>
    local.some((o) => {
      if (o === r) return false;
      const [a, b, c, d, k] = o,
        f = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1);
      return Math.hypot(a + f * (c - a) - x, b + f * (d - b) - z) < widths[k] / 2 + 0.6;
    });
  for (const r of roads) {
    const [a, b, c, d, k] = r,
      rr = widths[k] / 2 + (k >= 2 ? 1.68 : 0.15);
    if (!over(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), rr + lotsReach + 2)) continue;
    t.segs.push(r);
    if (!over(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), rr + 1)) continue;
    // Row by row, the span of a rectangle along the segment, squared off
    // just past an open end, with a disc on each end that meets a road.
    const len = Math.hypot(c - a, d - b) || 1,
      ux = (c - a) / len,
      uz = (d - b) / len,
      // Ends beyond the tile's reach keep their round shape: it cannot show.
      eA = over(a, b, a, b, rr + 1) && !meets(r, a, b) ? 0.4 : 0,
      eB = over(c, d, c, d, rr + 1) && !meets(r, c, d) ? 0.4 : 0,
      ends = [eA ? null : [a, b], eB ? null : [c, d]].filter(Boolean),
      ax = a - ux * eA,
      az = b - uz * eA,
      bx = c + ux * eB,
      bz = d + uz * eB,
      corner = [
        [ax - uz * rr, az + ux * rr],
        [bx - uz * rr, bz + ux * rr],
        [bx + uz * rr, bz - ux * rr],
        [ax + uz * rr, az - ux * rr],
      ],
      j0 = Math.max(0, Math.floor((Math.min(b, d) - rr - 0.5 - z0) / lotsStep)),
      j1 = Math.min(N - 1, Math.floor((Math.max(b, d) + rr + 0.5 - z0) / lotsStep));
    for (let j = j0; j <= j1; j++) {
      const z = z0 + (j + 0.5) * lotsStep;
      let lo = Infinity,
        hi = -Infinity;
      for (let q = 0; q < 4; q++) {
        const [px, pz] = corner[q],
          [qx, qz] = corner[(q + 1) % 4];
        if (pz > z !== qz > z) {
          const x = px + ((z - pz) * (qx - px)) / (qz - pz);
          if (x < lo) lo = x;
          if (x > hi) hi = x;
        }
      }
      for (const [ex, ez] of ends) {
        const h2 = rr * rr - (z - ez) ** 2;
        if (h2 > 0) {
          const h = Math.sqrt(h2);
          if (ex - h < lo) lo = ex - h;
          if (ex + h > hi) hi = ex + h;
        }
      }
      if (lo > hi) continue;
      const i0 = Math.max(0, Math.ceil((lo - x0) / lotsStep - 0.5)),
        i1 = Math.min(N - 1, Math.floor((hi - x0) / lotsStep - 0.5));
      for (let i = i0; i <= i1; i++) flag[j * N + i] |= lotsBit.road;
    }
  }
  // The viaduct deck.
  near.kind = 'rail';
  near.fn = ([a, b, c, d]) => {
    const len = Math.hypot(c - a, d - b);
    if (len < 0.3 || !over(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), 12)) return;
    // Row by row, the span of the deck's rectangle.
    const [L, R] = lotsDeckWidth(a, b, c, d),
      dx = (c - a) / len,
      dz = (d - b) / len,
      h = len / 2 + 0.1,
      mx = (a + c) / 2,
      mz = (b + d) / 2,
      p = (al, ac) => [mx + dx * al - dz * ac, mz + dz * al + dx * ac],
      corner = [p(-h, -L - 0.15), p(h, -L - 0.15), p(h, R + 0.15), p(-h, R + 0.15)],
      zs = corner.map(([, z]) => z),
      j0 = Math.max(0, Math.floor((Math.min(...zs) - z0) / lotsStep)),
      j1 = Math.min(N - 1, Math.floor((Math.max(...zs) - z0) / lotsStep));
    for (let j = j0; j <= j1; j++) {
      const z = z0 + (j + 0.5) * lotsStep;
      let lo = Infinity,
        hi = -Infinity;
      for (let q = 0; q < 4; q++) {
        const [px, pz] = corner[q],
          [qx, qz] = corner[(q + 1) % 4];
        if (pz > z !== qz > z) {
          const x = px + ((z - pz) * (qx - px)) / (qz - pz);
          if (x < lo) lo = x;
          if (x > hi) hi = x;
        }
      }
      if (lo > hi) continue;
      const i0 = Math.max(0, Math.ceil((lo - x0) / lotsStep - 0.5)),
        i1 = Math.min(N - 1, Math.floor((hi - x0) / lotsStep - 0.5));
      for (let i = i0; i <= i1; i++) flag[j * N + i] |= lotsBit.deck;
    }
  };
  near(x0 + 44, z0 + 44);
  return t;
}
function lotsTileAt(u, v) {
  const tx = Math.floor(u / lotsGrid),
    tz = Math.floor(v / lotsGrid),
    l = lots.last;
  if (l && l.tx === tx && l.tz === tz) return l;
  return (lots.last = lotsTile(tx, tz));
}
function lotsFlag(u, v) {
  const t = lotsTileAt(u, v),
    i = Math.min(lotsCells - 1, Math.floor((u - t.x0) / lotsStep)),
    j = Math.min(lotsCells - 1, Math.floor((v - t.z0) / lotsStep));
  return t.flag[j * lotsCells + i];
}
// The road segment whose pavement edge is nearest to the 1 m cell at (u, v),
// worked out when first asked.
function lotsOwner(u, v) {
  const t = lotsTileAt(u, v),
    i = Math.min(lotsGrid - 1, Math.floor(u - t.x0)),
    j = Math.min(lotsGrid - 1, Math.floor(v - t.z0)),
    n = j * lotsGrid + i;
  let o = t.own[n];
  if (o === -2) {
    const x = t.x0 + i + 0.5,
      z = t.z0 + j + 0.5,
      edge = ([a, b, c, d, k], x, z) => {
        const f = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1);
        return Math.hypot(a + f * (c - a) - x, b + f * (d - b) - z) - widths[k] / 2 - (k >= 2 ? 1.68 : 0.15);
      },
      // The segments that can own anything in this 8 m block.
      bk = Math.floor(j / 8) * 11 + Math.floor(i / 8);
    if (!t.near[bk]) {
      const cx = t.x0 + Math.floor(i / 8) * 8 + 4,
        cz = t.z0 + Math.floor(j / 8) * 8 + 4;
      t.near[bk] = [];
      t.segs.forEach((g, m) => edge(g, cx, cz) < lotsReach + 4 + 5.7 && t.near[bk].push(m));
    }
    let best = lotsReach + 4;
    o = -1;
    for (const m of t.near[bk]) {
      const g = edge(t.segs[m], x, z);
      if (g < best) {
        best = g;
        o = m;
      }
    }
    t.own[n] = o;
  }
  return o < 0 ? null : t.segs[o];
}
// Anything but open ground, for probes and props.
const lotsHard = lotsBit.solid | lotsBit.road | lotsBit.wet | lotsBit.park | lotsBit.out | lotsBit.deck | lotsBit.ban;

// The lots on one side (s = -1 or 1) of a road segment [a, b, c, d, k],
// in the segment's own order. Cached; the same in either layer.
function lotsFront(r, s) {
  let pair = lots.fronts.get(r);
  if (!pair) lots.fronts.set(r, (pair = [null, null]));
  const slot = s < 0 ? 0 : 1;
  if (pair[slot]) return pair[slot];
  const list = (pair[slot] = []);
  const [a, b, c, d, k] = r,
    len = Math.hypot(c - a, d - b);
  if (len < 3 || pavedPath(a, b) || pedestrianStreet(a, b)) return list;
  const dx = (c - a) / len,
    dz = (d - b) / len,
    mx = (a + c) / 2,
    mz = (b + d) / 2,
    w = widths[k],
    e0 = w / 2 + (k >= 2 ? 1.68 : 0.15),
    n = Math.floor(len),
    start = -n / 2 + 0.5,
    spot = (x, z) => [mx + dx * x - dz * s * z, mz + dz * x + dx * s * z],
    depth = new Float32Array(n),
    why = new Uint8Array(n);
  // why: 1 a building, 2 a road, 3 water, park, border or reserved ground,
  // 4 the deck, 5 ground nearer another road, 6 the reach.
  for (let i = 0; i < n; i++) {
    const x = start + i;
    let z = e0 + 0.25,
      stop = 6;
    for (; z < e0 + lotsReach; z += lotsStep) {
      const [u, v] = spot(x, z),
        f = lotsFlag(u, v);
      if (f & lotsHard) {
        stop = f & lotsBit.solid ? 1 : f & lotsBit.road ? 2 : f & lotsBit.deck ? 4 : 3;
        break;
      }
      if (lotsOwner(u, v) !== r) {
        stop = 5;
        break;
      }
    }
    depth[i] = z - 0.25 - e0;
    why[i] = stop;
  }
  // Rectangles under the depth profile, best first, each anchored on the
  // frontage. Parking-sized rectangles score above shallow strips.
  const rects = [];
  const pick = (lo, hi) => {
    let best = null;
    for (let i = lo; i <= hi; i++) {
      let m = Infinity;
      for (let j = i; j <= hi && j - i < 48; j++) {
        m = Math.min(m, depth[j]);
        if (m < 0.35) break;
        const W = j - i + 1,
          D = Math.min(m, 22),
          score = W * D * (W >= 5 && D >= 5.2 ? 1.7 : D >= 2.5 ? 1 : D >= 1 ? 0.5 : 0.3);
        if (!best || score > best.score) best = { i, j, D, score };
      }
    }
    if (!best || best.score < 1) return;
    rects.push(best);
    pick(lo, best.i - 1);
    pick(best.j + 1, hi);
  };
  pick(0, n - 1);
  rects.sort((p, q) => p.i - q.i);
  // Every probe that found open ground belongs to the nearest rectangle, so
  // the whole frontage gets a surface even where it is deeper or ragged.
  const owner = new Int16Array(n).fill(-1);
  for (const [m, q] of rects.entries()) for (let i = q.i; i <= q.j; i++) owner[i] = m;
  for (let i = 0; i < n; i++) {
    if (owner[i] >= 0 || depth[i] < 0.3) continue;
    let best = -1,
      gap = 4;
    for (const [m, q] of rects.entries()) {
      const g = i < q.i ? q.i - i : i - q.j;
      if (g < gap) (gap = g), (best = m);
    }
    owner[i] = best;
  }
  const angle = Math.atan2(dz, dx) + (s > 0 ? 0 : PI),
    seed0 = Math.abs(Math.floor(a * 97 + b * 31 + c * 13 + d * 7)) + (s > 0 ? 7 : 0);
  for (const [m, q] of rects.entries()) {
    // Lot frame: origin on the frontage line at the middle of the lot, x
    // along the street (reversed on the near side), z into the lot.
    const xc = start + (q.i + q.j) / 2,
      [u, v] = spot(xc, e0),
      W = q.j - q.i + 1,
      cols = [];
    let first = n,
      last = -1;
    for (let i = 0; i < n; i++)
      if (owner[i] === m) {
        first = Math.min(first, i);
        last = Math.max(last, i);
      }
    for (let i = first; i <= last; i++) {
      if (owner[i] !== m) continue;
      // Cover past a wall's foot, so the edge hides under the building.
      const x = (start + i - xc) * (s > 0 ? 1 : -1);
      cols.push([x, depth[i], why[i]]);
    }
    if (s < 0) cols.reverse();
    const sideOf = (i) => (i < 0 || i >= n ? 2 : depth[i] < 0.6 ? why[i] : 0);
    const lo = sideOf(first - 1),
      hi = sideOf(last + 1),
      span = why.slice(q.i, q.j + 1),
      // A building wall at the back within 12 m faces this street (see
      // streetFacing in shop-kinds.js), so it may have shop fronts and doors.
      street = [...span].some((y, k) => y === 1 && depth[q.i + k] < 12),
      backWall = span.filter((y) => y === 1).length > span.length * 0.5;
    const lot = {
      u,
      v,
      angle,
      W,
      D: q.D,
      k,
      cols,
      seed: (seed0 * 131 + m * 977 + q.i * 7) >>> 0,
      // Left and right as seen from the street: what stops the lot there.
      left: s > 0 ? lo : hi,
      right: s > 0 ? hi : lo,
      backWall,
      street,
      front: [u, v],
    };
    lotsChoose(lot);
    list.push(lot);
  }
  return list;
}
// What a lot is, from its size, depth and neighbours.
function lotsChoose(lot) {
  const r = random(lot.seed),
    roll = r(),
    { W, D } = lot,
    shops = shoppingArea(lot.u, lot.v),
    walled = lot.left === 1 && lot.right === 1;
  lot.clear = 0.3;
  if (D < 1) lot.type = 'strip';
  else if (W < 5 && D >= 2.5 && W >= 1 && (walled || D > W * 1.4)) lot.type = 'yard';
  // The forecourt of a building that faces the street: kept open to its
  // doors, with things only at its sides.
  else if (lot.street) lot.type = W >= 2.5 && D >= 1.2 ? 'apron' : 'strip';
  else if (W >= 5 && D >= 5.4) {
    if (roll < (shops ? 0.6 : 0.48)) lot.type = 'coin';
    else if (roll < 0.64 && W <= 16 && D < 10) lot.type = 'carport';
    else if (roll < 0.86) lot.type = 'gravel';
    else lot.type = 'vacant';
  } else if (W >= 2.5 && D >= 2.2) lot.type = roll < (shops ? 0.55 : 0.35) ? 'bikes' : 'strip';
  else lot.type = 'strip';
  // Along the Ameyoko market the ground stays paved and clear.
  if (typeof marketStreet === 'function' && marketStreet(lot.u, lot.v, marketStreets.ameyoko, 14)) {
    lot.type = 'strip';
    lot.ground = 2;
  }
  lot.items = [];
  lotsLayout(lot, r);
}
// The world point of a spot in a lot's frame.
function lotsWorld(lot, x, z) {
  const c = Math.cos(lot.angle),
    s = Math.sin(lot.angle);
  return [lot.u + c * x - s * z, lot.v + s * x + c * z];
}
// A spot where a solid item may stand: open ground, owned by nothing else
// the plan knows (kerb props, poles) and away from map stops and shores.
function lotsFree(lot, x, z, r = 0.3) {
  for (const [p, q] of [
    [0, 0],
    [r, 0],
    [-r, 0],
    [0, r],
    [0, -r],
  ]) {
    const [u, v] = lotsWorld(lot, x + p, z + q),
      f = lotsFlag(u, v);
    if (f & (lotsHard | lotsBit.keep)) return false;
    if (typeof kerbTaken === 'function' && kerb.ready && kerbTaken(u, v, 0.1)) return false;
  }
  return true;
}
// Lay out a lot's items in its frame (x along the street, z into the lot).
// Solid items become obstacles; canopies are drawn with the city layer.
function lotsLayout(lot, r) {
  const { W, D, items } = lot,
    add = (item) => items.push(item),
    free = (x, z, rad) => lotsFree(lot, x, z, rad),
    // A car parked with its length along z, nose in or out.
    park = (x, z, a) => {
      const [u, v] = lotsWorld(lot, x, z);
      if (stops.some(([, , p, q]) => Math.hypot(p - u, q - v) < 10)) return false;
      const ca = Math.cos(a),
        sa = Math.sin(a);
      for (const [p, q] of [
        [0, 0],
        [1.9, 0.75],
        [-1.9, 0.75],
        [1.9, -0.75],
        [-1.9, -0.75],
      ])
        if (!free(x + ca * p - sa * q, z + sa * p + ca * q, 0.05)) return false;
      let k = Math.floor(r() * 997);
      if (k % 4 === 2) k++;
      add({ kind: 'car', x, z, a, k, solid: [4.14, 1.72] });
      return true;
    };
  if (lot.type === 'coin' || lot.type === 'gravel' || lot.type === 'carport') {
    const bay = lot.type === 'gravel' ? 2.6 : 2.5,
      n = Math.floor((W - 0.5) / bay),
      depthIn = D - lot.clear,
      rows = depthIn >= 16.5 && W >= 10 ? 2 : 1,
      back = depthIn >= 7 ? depthIn - 5 : 0.3,
      x0 = -(n * bay) / 2,
      busy = 0.4 + r() * 0.4;
    lot.bays = [];
    for (let row = 0; row < rows; row++) {
      const z0 = row === 0 ? back : 0.4,
        // The front row leaves an entrance 5 m wide at one end.
        skip = row === 1 ? (r() < 0.5 ? [0, 1] : [n - 2, n - 1]) : [];
      for (let i = 0; i < n; i++) {
        if (skip.includes(i)) continue;
        const x = x0 + (i + 0.5) * bay;
        lot.bays.push([x, z0, row]);
      }
    }
    lot.bay = bay;
    for (const [x, z0, row] of lot.bays) {
      const cz = z0 + 2.5;
      // Wheel stops at the inner end of each bay.
      const stopZ = row === 0 ? z0 + 4.25 : z0 + 0.75;
      if (lot.type !== 'carport') add({ kind: 'stopper', x, z: stopZ, gravel: lot.type === 'gravel' });
      const taken = r() < busy && park(x, cz, PI / 2 + (r() < 0.5 ? 0 : PI));
      if (lot.type === 'coin') add({ kind: 'flap', x, z: row === 0 ? z0 + 2.1 : z0 + 2.9, up: taken });
    }
    if (lot.type === 'coin') {
      // The pay machine and the sign stand at one end of the frontage.
      const end = r() < 0.5 ? -1 : 1,
        mx = end * (W / 2 - 0.45),
        mz = Math.min(0.75, Math.max(0.5, back - 0.6));
      if (free(mx, mz, 0.35)) add({ kind: 'machine', x: mx, z: mz, a: PI, solid: [0.6, 0.5] });
      const sx = -end * (W / 2 - 0.3);
      if (free(sx, 0.35, 0.15)) add({ kind: 'sign', x: sx, z: 0.35, solid: [0.16, 0.16] });
    }
    if (lot.type === 'carport' && lot.bays.length) {
      const xs = lot.bays.map(([x]) => x),
        z0 = lot.bays[0][1];
      const c = { kind: 'canopy', x0: Math.min(...xs) - bay / 2 - 0.1, x1: Math.max(...xs) + bay / 2 + 0.1, z0: z0 - 0.2, z1: z0 + 5.4, tint: r() < 0.5 ? 0 : 1, city: true },
        n = Math.max(2, Math.ceil((c.x1 - c.x0) / 5) + 1);
      // The posts stand along the back, clear of stops and kerb furniture.
      let ok = true;
      for (let i = 0; i < n && ok; i++) ok = free(c.x0 + 0.1 + ((c.x1 - c.x0 - 0.2) * i) / (n - 1), c.z1 - 0.15, 0.1);
      if (ok) add(c);
    }
    if (lot.type === 'gravel') lotsFence(lot, r, 'rope');
  } else if (lot.type === 'vacant') lotsFence(lot, r, r() < 0.5 ? 'rope' : 'mesh');
  else if (lot.type === 'bikes') {
    const zr = Math.min(D - lot.clear, 2.1),
      count = Math.floor((W - 0.8) / 0.62);
    if (zr >= 1.9 && count >= 2) {
      const x0 = -(count * 0.62) / 2 + 0.31;
      add({ kind: 'rack', x0: x0 - 0.3, x1: x0 + (count - 1) * 0.62 + 0.3, z: zr - 0.25 });
      const row = [];
      for (let i = 0; i < count; i++) if (r() < 0.75) row.push(x0 + i * 0.62);
      if (row.length && row.every((x) => free(x, zr / 2, 0.2)))
        add({ kind: 'bikes', row, z: zr - 0.95, seed: Math.floor(r() * 1e6), solid: [row[row.length - 1] - row[0] + 0.7, 1.7], x: (row[0] + row[row.length - 1]) / 2, sz: zr - 0.95 });
    }
  } else if (lot.type === 'apron') {
    if (r() < 0.7) add({ kind: 'drain', x0: -W / 2 + 0.2, x1: W / 2 - 0.2, z: 0.3 });
    // Pots or a bicycle against a side wall, clear of the middle.
    for (const e of [-1, 1]) {
      const wall = (e < 0 ? lot.left : lot.right) === 1,
        x = e * (W / 2 - 0.35);
      if (!wall || W < 4 || D < 2.4) continue;
      const pick = r();
      if (pick < 0.4) add({ kind: 'pots', x, z: 0.9, n: 1 + Math.floor(r() * 3), seed: Math.floor(r() * 1e6) });
      else if (pick < 0.65 && D >= 3.2 && W >= 6 && lotsFree(lot, x - e * 0.1, 1.6, 0.3)) add({ kind: 'bike', x: x - e * 0.05, z: 1.5, a: PI / 2 + (r() - 0.5) * 0.3, seed: Math.floor(r() * 1e6), solid: [1.7, 0.5] });
    }
  } else if (lot.type === 'yard') lotsYard(lot, r);
  // Weeds where the ground meets walls, fences and the corners of the lot.
  lotsWeeds(lot, r);
}
// A fence round the open sides of a lot: a low rope on stakes or chain-link
// mesh on posts, with a gap at the frontage of a parking lot.
function lotsFence(lot, r, kind) {
  const { W, D, items } = lot,
    back = Math.min(D, ...lot.cols.filter(([x]) => Math.abs(x) < W / 2).map(([, d]) => d)) - 0.25,
    lines = [];
  if (kind === 'mesh' || lot.type === 'vacant') lines.push([-W / 2 + 0.25, 0.3, W / 2 - 0.25, 0.3]);
  if (lot.left !== 1) lines.push([-W / 2 + 0.25, 0.3, -W / 2 + 0.25, back]);
  if (lot.right !== 1) lines.push([W / 2 - 0.25, 0.3, W / 2 - 0.25, back]);
  if (!lot.backWall) lines.push([-W / 2 + 0.25, back, W / 2 - 0.25, back]);
  for (const [x0, z0, x1, z1] of lines) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1.2) continue;
    // A gravel parking lot is open along its frontage.
    if (lot.type === 'gravel' && z0 === 0.3 && z1 === 0.3) continue;
    let ok = true;
    for (let t = 0; t <= len && ok; t += 0.8) ok = lotsFree(lot, x0 + ((x1 - x0) * t) / len, z0 + ((z1 - z0) * t) / len, 0.05);
    if (ok) items.push({ kind: 'fence', x0, z0, x1, z1, type: kind, solid: true });
  }
}
// A side yard between two buildings: gravel or old concrete, and what
// people keep there, close to the street where it shows.
function lotsYard(lot, r) {
  const { W, D, items } = lot,
    reach = Math.min(D - 0.3, 8);
  lot.ground = r() < 0.55 ? 1 : 2;
  if (W < 1.15) return;
  // Air-conditioner condensers along one wall, a hose reel, a rain barrel,
  // a bicycle near the front, pots.
  const side = r() < 0.5 ? -1 : 1,
    wx = side * (W / 2 - 0.22);
  let z = 1.2 + r() * 1.5;
  for (let n = 0; n < 3 && z < reach - 0.4; n++) {
    const pick = r();
    if (W >= 1.6 && pick < 0.45 && lotsFree(lot, wx - side * 0.2, z, 0.2)) {
      items.push({ kind: 'condenser', x: wx - side * 0.17, z, a: side > 0 ? -PI / 2 : PI / 2, solid: [0.82, 0.34] });
      z += 1.3;
    } else if (pick < 0.65 && lotsFree(lot, wx - side * 0.1, z, 0.15)) {
      items.push({ kind: 'barrel', x: wx - side * 0.1, z, solid: [0.5, 0.5] });
      z += 0.9;
    } else if (pick < 0.8) {
      items.push({ kind: 'reel', x: wx - side * 0.12, z, a: side > 0 ? -PI / 2 : PI / 2 });
      z += 0.8;
    } else {
      items.push({ kind: 'pots', x: wx - side * 0.12, z, n: 2 + Math.floor(r() * 3), seed: Math.floor(r() * 1e6) });
      z += 1.1;
    }
  }
  // A bicycle at the mouth of a wider yard, on the same side, so the other
  // side stays a path.
  if (W >= 2.2 && r() < 0.55 && lotsFree(lot, wx - side * 0.25, 0.75, 0.3)) items.push({ kind: 'bike', x: wx - side * 0.25, z: 0.85, a: PI / 2 + (r() - 0.5) * 0.3, seed: Math.floor(r() * 1e6), solid: [1.7, 0.5] });
  else if (r() < 0.5) items.push({ kind: 'pots', x: wx - side * 0.08, z: 0.3 + r() * 0.4, n: 1 + Math.floor(r() * 2), seed: Math.floor(r() * 1e6) });
}
// Weed tufts along the walls and fences of a lot and in its corners; moss
// where the ground stays damp at a wall's foot.
function lotsWeeds(lot, r) {
  const { W, D, items } = lot,
    wild = lot.type === 'vacant' ? 1.1 : lot.type === 'gravel' || lot.type === 'yard' ? 0.6 : lot.type === 'strip' ? 0.45 : 0.3,
    back = Math.min(D, 12);
  if (D < 1) return;
  const line = (x0, z0, x1, z1, wall) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    for (let t = r() * 2; t < len; t += (0.6 + r() * 2.4) / wild) {
      const f = t / len,
        off = r() * 0.25;
      const nx = (z1 - z0) / len,
        nz = -(x1 - x0) / len;
      items.push({ kind: 'weed', x: x0 + (x1 - x0) * f + nx * off, z: z0 + (z1 - z0) * f + nz * off, s: 0.2 + r() * r() * 0.9, cell: r() < 0.15 ? 1 : r() < 0.5 ? 2 : 0 });
    }
    if (wall) items.push({ kind: 'moss', x0, z0, x1, z1 });
  };
  // Open sides grow weeds only on rough ground: paved forecourts run on
  // into the next lot and are walked over.
  const rough = lot.type === 'gravel' || lot.type === 'vacant' || lot.type === 'yard' || lot.type === 'carport';
  if (lot.left === 1) line(-W / 2 + 0.05, back, -W / 2 + 0.05, 0.2, true);
  else if (rough) line(-W / 2 + 0.15, back, -W / 2 + 0.15, 0.4, false);
  if (lot.right === 1) line(W / 2 - 0.05, 0.2, W / 2 - 0.05, back, true);
  else if (rough) line(W / 2 - 0.15, 0.4, W / 2 - 0.15, back, false);
  if (lot.backWall && !lot.street && D < 14) line(W / 2 - 0.1, D - 0.05, -W / 2 + 0.1, D - 0.05, true);
  if (lot.type === 'vacant')
    for (let i = 0; i < W * D * 0.06; i++) items.push({ kind: 'weed', x: (r() - 0.5) * (W - 0.6), z: 0.5 + r() * (D - 1), s: 0.3 + r() * 0.8, cell: r() < 0.2 ? 1 : Math.floor(r() * 2) * 2 });
}

// Under the viaduct: for each bay between two bents, on each side of the
// track, a band from the column line to the deck edge (or to the midline
// with the next track). Bays of parallel tracks share bent numbers, so they
// take the same use across one deck.
function lotsDeck(rail) {
  if (lots.decks.has(rail)) return lots.decks.get(rail);
  const list = [];
  lots.decks.set(rail, list);
  const [a, b, c, d] = rail,
    len = Math.hypot(c - a, d - b);
  if (len < 4) return list;
  const [L, R, plan] = lotsDeckWidth(a, b, c, d);
  if (!plan || !plan.bents.length) return list;
  const dx = (c - a) / len,
    dz = (d - b) / len,
    mx = (a + c) / 2,
    mz = (b + d) / 2,
    angle = Math.atan2(dz, dx),
    spot = (x, z) => [mx + dx * x - dz * z, mz + dz * x + dx * z],
    xs = [-len / 2, ...plan.bents.map((bent) => bent.x), len / 2];
  for (let i = 1; i < xs.length; i++) {
    const xa = xs[i - 1],
      xb = xs[i],
      bw = xb - xa;
    if (bw < 4) continue;
    const n = Math.floor(((xa + xb) / 2 + a * dx + b * dz + len / 2) / 12);
    for (const s of [-1, 1]) {
      const deck = s < 0 ? L : R;
      if (deck < 1.2) continue;
      // The open depth of each metre of the bay, from the column line out to
      // the deck edge, in band order: a road or a wall reaching in under the
      // deck cuts it short.
      const depth = [];
      for (let x = 0.5; x < bw - 0.01; x += 1) {
        const ax = s > 0 ? xa + x : xb - x;
        let open = deck;
        for (let q = 0.3; q < deck - 0.05; q += 0.25)
          if (lotsFlag(...spot(ax, s * q)) & (lotsHard & ~lotsBit.deck)) {
            open = Math.max(0, q - 0.25);
            break;
          }
        depth.push([x - bw / 2, open]);
      }
      const full = depth.every(([, q]) => q >= deck),
        e = Math.min(...depth.map(([, q]) => q)),
        outer = full && plan.outer.includes(s);
      if (depth.filter(([, q]) => q >= 0.6).length < 3) continue;
      const [cu0, cv0] = spot((xa + xb) / 2, s * deck * 0.5);
      if (typeof marketStreet === 'function' && marketStreet(cu0, cv0, marketStreets.ameyoko, 22)) continue;
      const infill = plan.infill.find((it) => it.s === s && Math.abs(it.x0 - xa) < 0.5 && Math.abs(it.x1 - xb) < 0.5),
        [cu, cv] = spot((xa + xb) / 2, 0),
        hsh = Math.abs(Math.floor(Math.sin(n * 12.9898 + Math.floor(cu / 60) * 78.233 + Math.floor(cv / 60) * 37.719) * 43758.5453)),
        roll = (hsh % 1000) / 1000,
        // Bays behind an infill wall face it; the outer face is its apron.
        type = infill || e < 1.2 ? 'floor' : roll < 0.4 ? 'bikes' : roll < 0.62 && outer ? 'store' : 'floor',
        [u, v] = spot((xa + xb) / 2, 0),
        colA = plan.bents.find((bent) => Math.abs(bent.x - xa) < 0.01)?.column,
        colB = plan.bents.find((bent) => Math.abs(bent.x - xb) < 0.01)?.column,
        // In band order: the band frame of the near side runs backwards.
        cols = s > 0 ? [colA, colB] : [colB, colA];
      const band = { u, v, angle: angle + (s > 0 ? 0 : PI), bw, e, deck, depth, s, n, type, outer, cols, seed: (hsh * 31 + i * 7 + (s > 0 ? 1 : 0)) >>> 0, items: [] };
      lotsBand(band);
      list.push(band);
    }
  }
  return list;
}
// Items of one band, in its frame: x along the track centred on the bay, z
// from the column line out to the deck edge.
function lotsBand(band) {
  const { bw, e, items, type } = band,
    r = random(band.seed),
    keep = (x, z) => {
      const c = Math.cos(band.angle),
        s = Math.sin(band.angle),
        [u, v] = [band.u + c * x - s * z, band.v + s * x + c * z];
      return !(lotsFlag(u, v) & lotsBit.keep);
    },
    x0 = -bw / 2 + 0.6,
    x1 = bw / 2 - 0.6;
  if (type === 'bikes' && e >= 1.9) {
    const row = [];
    for (let x = x0 + 0.3; x < x1 - 0.2; x += 0.6) if (r() < 0.7) row.push(x);
    if (row.length > 2 && keep(0, e / 2) && keep(x0, e / 2) && keep(x1, e / 2)) {
      items.push({ kind: 'bikes', row, z: 0.5 + 0.95, seed: Math.floor(r() * 1e6), solid: [row[row.length - 1] - row[0] + 0.7, 1.7], x: (row[0] + row[row.length - 1]) / 2, sz: 1.45, flip: true });
      items.push({ kind: 'rack', x0, x1, z: 0.65 });
    }
    items.push({ kind: 'bayLines', x0, x1, z0: 0.5, z1: Math.min(e - 0.1, 2.4), step: 0.6 });
  } else if (type === 'store' && keep(0, e - 0.2) && keep(x0, e - 0.2) && keep(x1, e - 0.2)) {
    items.push({ kind: 'fence', x0: -bw / 2 + 0.45, z0: e - 0.12, x1: bw / 2 - 0.45, z1: e - 0.12, type: 'mesh', solid: true, tall: true });
    for (let i = 0; i < 4; i++) if (r() < 0.7) items.push({ kind: 'crate', x: x0 + r() * (x1 - x0), z: 0.6 + r() * Math.max(0.1, e - 1.6), w: 0.8 + r() * 0.5, h: 0.4 + r() * 0.8, d: 0.6 + r() * 0.4, tint: Math.floor(r() * 4), solid: true });
  } else if (e >= 1.2) {
    if (r() < 0.6) items.push({ kind: 'hatch', x: (r() - 0.5) * (bw - 4), z: e / 2, w: 2 + r() * 2, d: Math.min(1.6, e - 0.6) });
    if (r() < 0.35 && keep(0, e / 2)) items.push({ kind: 'cones', x: (r() - 0.5) * (bw - 3), z: e * 0.6, n: 1 + Math.floor(r() * 3) });
  }
  // A lamp on every second column, facing the band.
  if (band.cols[0] && band.n % 2 === 0) items.push({ kind: 'lamp', x: -bw / 2, z: 0.45 });
}

// Hooks from updateCity: the city layer, while the sector registers, and
// the detail layer near the player. Generators: updateCity runs them
// through, and while you walk they yield after each road and rail (cityWork
// in src/city.js).
function* lotsSector(s) {
  for (const r of s.roads) {
    for (const side of [-1, 1]) for (const lot of lotsFront(r, side)) lotsItems(lot, false);
    yield;
  }
  for (const rail of s.rail) {
    for (const band of lotsDeck(rail)) lotsItems(band, false);
    yield;
  }
}
function* lotsDetail(s) {
  for (const r of s.roads) {
    for (const side of [-1, 1]) for (const lot of lotsFront(r, side)) lotsItems(lot, true);
    yield;
  }
  for (const rail of s.rail) {
    for (const band of lotsDeck(rail)) lotsItems(band, true);
    yield;
  }
}
// Registers the solid items of a lot or band in the city layer, and hands
// each item to the drawing layer. The ground is laid with the detail layer:
// from further off, lots are too small to tell from the base ground.
function lotsItems(lot, detail) {
  at(lot.u, lot.v, lot.angle, () => {
    if (detail) {
      if (lot.bw === undefined && typeof lotsGround === 'function') lotsGround(lot);
      if (lot.bw !== undefined && typeof lotsDeckGround === 'function') lotsDeckGround(lot);
    }
    for (const it of lot.items) {
      if (!detail && registering && it.solid) lotsBlock(it);
      if (typeof lotsDraw === 'function') lotsDraw(lot, it, detail);
    }
  });
}
function lotsBlock(it) {
  if (it.kind === 'fence') {
    const len = Math.hypot(it.x1 - it.x0, it.z1 - it.z0);
    at((it.x0 + it.x1) / 2, (it.z0 + it.z1) / 2, Math.atan2(it.z1 - it.z0, it.x1 - it.x0), () => obstacle(0, 0, len, 0.12));
  } else if (it.kind === 'bikes') obstacle(it.x, it.sz, ...it.solid);
  else if (it.kind === 'crate') obstacle(it.x, it.z, it.w, it.d);
  else at(it.x, it.z, it.a || 0, () => obstacle(0, 0, ...it.solid));
}
