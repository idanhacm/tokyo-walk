// The mapped road toward the Sumida crossing runs on over open water to the
// ward border (wards/taito/seams/sumida.json), but walkers stop at the bank
// and the map has no bridge deck. Draw only the part on land, so the paving,
// curbs, paint, lamps and signals end where a walker does. Only the listed
// approach is changed; every other road is drawn as mapped.
const riverApproaches = [[211.8, 66.7, 138.6, 14.4]]; // water end, inland end
const riverStep = 0.25; // metres between samples along the road

function riverWet(x, z) {
  return data.water.some(([outer, ...holes]) => inside(x, z, outer) && !holes.some((h) => inside(x, z, h)));
}
// Returns the dry part [a, b, c, d] of a listed approach, or null for any
// other road. The road keeps its inland end and stops at the first sample
// where its centre line or either outer edge (pavements included) is wet.
function landRoad(a, b, c, d, k) {
  const near = (x, z, X, Z) => Math.hypot(x - X, z - Z) < 0.5;
  const match = riverApproaches.find(
    ([x, z, X, Z]) => (near(a, b, x, z) && near(c, d, X, Z)) || (near(a, b, X, Z) && near(c, d, x, z)),
  );
  if (!match) return null;
  const [wx, wz, lx, lz] = match,
    len = Math.hypot(wx - lx, wz - lz),
    ux = (wx - lx) / len,
    uz = (wz - lz) / len,
    half = widths[k] / 2 + (k >= 2 ? 1.66 : 0);
  let dry = 0;
  for (let s = riverStep; s <= len; s += riverStep) {
    const x = lx + ux * s,
      z = lz + uz * s;
    if ([-half, 0, half].some((o) => riverWet(x - uz * o, z + ux * o))) break;
    dry = s;
  }
  // Keep the road's own direction, so its fixtures keep their sides.
  const [ex, ez] = [lx + ux * dry, lz + uz * dry];
  return near(a, b, wx, wz) ? [ex, ez, lx, lz] : [lx, lz, ex, ez];
}
