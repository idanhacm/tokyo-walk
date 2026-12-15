// Mapped roads toward Sumida River crossings run on over open water to the
// ward border, but walkers stop at the bank and the map has no bridge deck.
// Draw only the part on land, so the paving, curbs, paint, lamps, cars and
// signals end where a walker does. Only the listed approaches change; every
// other road is drawn as mapped. Each approach is a polyline from its inland
// junction to the water, matching the map's road segments.
const riverApproaches = [
  [[138.6, 14.4], [211.8, 66.7]], // #47, toward the border at (211.8, 66.7)
  [[-2.4, 223.9], [34.7, 246.4], [57, 260], [71.4, 268.4]], // #52, farther south
];
const riverStep = 0.25; // metres between samples along the road
const riverDry = new Map(); // approach index and road kind -> dry metres from the inland end

function riverWet(x, z) {
  return data.water.some(([outer, ...holes]) => inside(x, z, outer) && !holes.some((h) => inside(x, z, h)));
}
// How far a road of kind k stays dry along an approach, measured from its
// inland end: the first sample where its centre line or either outer edge
// (pavements included) is in water. Computed once per approach and kind.
function riverDryLength(index, k) {
  const key = index + ':' + k;
  if (riverDry.has(key)) return riverDry.get(key);
  const line = riverApproaches[index],
    half = widths[k] / 2 + (k >= 2 ? 1.66 : 0);
  let dry = 0,
    walked = 0;
  outer: for (let i = 1; i < line.length; i++) {
    const [x0, z0] = line[i - 1],
      [x1, z1] = line[i],
      len = Math.hypot(x1 - x0, z1 - z0),
      ux = (x1 - x0) / len,
      uz = (z1 - z0) / len;
    for (let s = i === 1 ? 0 : riverStep; s <= len + 1e-9; s += riverStep) {
      const x = x0 + ux * s,
        z = z0 + uz * s;
      if ([-half, 0, half].some((o) => riverWet(x - uz * o, z + ux * o))) break outer;
      dry = walked + s;
    }
    walked += len;
  }
  riverDry.set(key, dry);
  return dry;
}
// Returns the dry part [a, b, c, d] of a road segment on a listed approach
// (a zero-length segment when it is wholly over water), or null for any
// other road. The segment keeps its own direction, so its fixtures keep their
// sides, and its inland end where that end is dry.
function landRoad(a, b, c, d, k) {
  const near = (x, z, [X, Z]) => Math.hypot(x - X, z - Z) < 0.5;
  for (let n = 0; n < riverApproaches.length; n++) {
    const line = riverApproaches[n];
    let from = 0;
    for (let i = 1; i < line.length; i++) {
      const p = line[i - 1],
        q = line[i],
        len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const forward = near(a, b, p) && near(c, d, q),
        backward = near(a, b, q) && near(c, d, p);
      if (forward || backward) {
        const keep = Math.max(0, Math.min(len, riverDryLength(n, k) - from)),
          e = [p[0] + ((q[0] - p[0]) * keep) / len, p[1] + ((q[1] - p[1]) * keep) / len];
        return forward ? [p[0], p[1], e[0], e[1]] : [e[0], e[1], p[0], p[1]];
      }
      from += len;
    }
  }
  return null;
}
