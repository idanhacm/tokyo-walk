// Massing: blocks that stand taller than their street allows step their top
// floors back behind a terrace, as the slant planes of the Japanese building
// rules make them do, so a street of mid-rise blocks shows the stepped tops of
// a real Tokyo street instead of a row of boxes. The footprint, and so every
// outline the walker meets, stays as mapped: only the floors above the
// terrace stand on a smaller ring (look.cut). house() and its layers draw the
// walls up to the terrace (facadeFace, parapet), the recessed walls above it
// with the window grid of the wall below, and the roof furniture on the
// recessed roof (buildingTop); the detail layer keeps its relief below the
// terrace (house() hands it the terrace as the top).

// The road rank (index into widths) the street a wall faces belongs to, or -1:
// the same test as streetFacing() (shop-kinds.js), from the wall's middle
// (mx, mz) out along its normal (nx, nz).
function massingStreet(mx, mz, nx, nz) {
  const outlines = typeof buildingOutlines === 'function' ? buildingOutlines() : null;
  for (const out of [2, 5, 8, 11]) {
    const u = mx + nx * out,
      v = mz + nz * out;
    for (const path of solids.get(hash(u, v)) || []) if (outlines && outlines.has(path) && inside(u, v, path)) return -1;
    let best = -1;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const [a, b, c, d, k] of sectors.get(hash(u + i * size, v + j * size, size))?.roads || []) {
          const t = clamp(((u - a) * (c - a) + (v - b) * (d - b)) / ((a - c) ** 2 + (b - d) ** 2 || 1), 0, 1);
          if (Math.hypot(a + t * (c - a) - u, b + t * (d - b) - v) < widths[k] * 0.5 + 1) best = Math.max(best, k);
        }
    if (best >= 0) return best;
  }
  return -1;
}
// How tall a block may rise at its street wall before it must step back: a
// slope of 1.5 over the street's width with its pavements and a little more.
const massingLimit = (k) => Math.max(9.5, 1.5 * (widths[k] + (k >= 2 ? 3.36 : 0) + 3));
// The footprint p with edge k moved in by dist[k] (edge k runs from corner
// k - 1 to corner k, normals[k] its outward normal), or null when that would
// fold it: moved corners must stay inside and every edge keep its direction.
function massingInset(p, normals, dist) {
  const n = p.length / 2,
    P = (k) => [p[((k + n) % n) * 2], p[((k + n) % n) * 2 + 1]],
    out = [];
  for (let k = 0; k < n; k++) {
    const [n1x, n1z] = normals[k],
      [n2x, n2z] = normals[(k + 1) % n],
      d1 = dist[k],
      d2 = dist[(k + 1) % n],
      [px, pz] = P(k);
    if (!d1 && !d2) {
      out.push(px, pz);
      continue;
    }
    const det = n1x * n2z - n1z * n2x;
    let ax, az;
    if (Math.abs(det) < 0.25) {
      if (Math.abs(d1 - d2) > 1e-6) return null;
      ax = -n1x * d1;
      az = -n1z * d1;
    } else {
      ax = (-d1 * n2z + d2 * n1z) / det;
      az = (-d2 * n1x + d1 * n2x) / det;
    }
    if (Math.hypot(ax, az) > 6) return null;
    out.push(px + ax, pz + az);
    // A corner that slides along an edge kept in place lies on the outline:
    // test it a little way in.
    if (!inside(px + ax - (n1x + n2x) * 0.03, pz + az - (n1z + n2z) * 0.03, p)) return null;
  }
  for (let k = 0; k < n; k++) {
    const [ax, az] = P(k - 1),
      [bx, bz] = P(k),
      qa = [out[((k - 1 + n) % n) * 2], out[((k - 1 + n) % n) * 2 + 1]],
      qb = [out[k * 2], out[k * 2 + 1]];
    const dx = qb[0] - qa[0],
      dz = qb[1] - qa[1];
    if ((bx - ax) * dx + (bz - az) * dz <= 0 || Math.hypot(dx, dz) < 1.5) return null;
  }
  return out;
}
function massingArea(p) {
  let area = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) area += p[j] * p[i + 1] - p[i] * p[j + 1];
  return Math.abs(area) / 2;
}
// The setback of a building, worked out once from its own stream: null, or
// the terrace height hs over its floors below, the floors k set back, the
// recessed ring q, each edge's inset d and the edges' middles (to find the
// edge of a wall frame).
function massingCut(b, look) {
  if (look.cut !== undefined) return look.cut;
  look.cut = null;
  const { p, floors: n, height: h } = b,
    count = p.length / 2;
  if (n < 5 || h < 15 || look.pitched || look.crown || count < 4 || count > 8 || look.area < 60) return null;
  const r = random((b.seed ^ 0x6d2b79f5) >>> 0);
  if (r() > 0.8) return null;
  const first = Math.min(3.55, (h / n) * 1.11),
    storey = (h - first) / (n - 1),
    mids = [],
    normals = [],
    ranks = [];
  let limit = Infinity;
  for (let k = 0; k < count; k++) {
    const ax = p[((k - 1 + count) % count) * 2],
      az = p[((k - 1 + count) % count) * 2 + 1],
      bx = p[k * 2],
      bz = p[k * 2 + 1],
      len = Math.hypot(ax - bx, az - bz) || 1,
      // house()'s wall frame runs from corner k to corner k - 1, +z out.
      c = (ax - bx) / len,
      s = (az - bz) / len;
    mids.push((ax + bx) / 2, (az + bz) / 2);
    normals.push([-s, c]);
    const rank = len > 3 ? massingStreet((ax + bx) / 2, (az + bz) / 2, -s, c) : -1;
    ranks.push(rank);
    if (rank >= 0) limit = Math.min(limit, massingLimit(rank));
  }
  if (!(h > limit + storey * 0.8)) return null;
  const k = clamp(Math.ceil((h - limit) / storey), 1, 3),
    low = n - k;
  if (low < (look.base ? 4 : 3)) return null;
  const d = 1.5 + 0.6 * (k - 1) + r() * 0.4,
    dist = ranks.map((rank) => (rank >= 0 && massingLimit(rank) < h - storey * 0.8 ? d : 0)),
    q = massingInset(p, normals, dist);
  if (!q) return null;
  const area = massingArea(q);
  if (area < Math.max(40, look.area * 0.45)) return null;
  return (look.cut = { hs: first + (low - 1) * storey, floors: low, k, q, d: dist, mids, area });
}
// The edge of the current wall frame (house() draws one per footprint edge).
function massingEdge(cut) {
  const [u, v] = world(0, 0),
    m = cut.mids;
  for (let i = 0; i < m.length; i += 2) if (Math.abs(m[i] - u) < 1e-3 && Math.abs(m[i + 1] - v) < 1e-3) return i / 2;
  return -1;
}
// The recessed wall over edge k in the current wall frame: [x0, x1, z].
function massingSpan(cut, k) {
  const n = cut.q.length / 2,
    local = (i) => {
      const dx = cut.q[i * 2] - frame[0],
        dz = cut.q[i * 2 + 1] - frame[1];
      return [dx * frame[2] + dz * frame[3], -dx * frame[3] + dz * frame[2]];
    },
    a = local(k),
    b = local((k - 1 + n) % n);
  return [a[0], b[0], (a[1] + b[1]) / 2];
}
