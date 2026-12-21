// Street fixtures at the Sumida River approach must stand on land.
//   node tests/river-approach/fixtures.cjs preview.html
// An instrumented copy of the build (written to a temporary folder) records
// what road(), lamp(), car(), signals() and floor() place, in world
// coordinates. The river sectors are unloaded by travelling to Shinobazu Pond. Travelling back to the
// Sumida River stop rebuilds the area, twice, and every fixture within reach
// of the recorded approach (wards/taito/seams/sumida.json) is checked against
// the ward's water polygons:
//   - lamp bases, cars and signal poles may not stand in water;
//   - road paving, curbs and paint may not reach more than TOLERANCE metres
//     past the bank (sampled along both edges and the centre line);
//   - the rebuild must record the same fixtures both times.
// Wet fixtures elsewhere are listed for information only.
const { chromium } = require('playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const path = require('path');

const seam = JSON.parse(fs.readFileSync(path.join(__dirname, '../../wards/taito/seams/sumida.json'), 'utf8'));
const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
const TOLERANCE = 0.5; // metres a surface may overhang the mapped bank
const c = seam.crossing_candidate;
// The approach to check, inland end first. Another check can pass a polyline
// as JSON in RIVER_APPROACH (tests/river-south does), and RIVER_STRICT=1 to
// also fail on wet fixtures anywhere in the loaded area.
const LINE = process.env.RIVER_APPROACH
    ? JSON.parse(process.env.RIVER_APPROACH)
    : [
        [c.inland_end.east_m, c.inland_end.south_m],
        [c.boundary_point.east_m, c.boundary_point.south_m],
      ],
  STRICT = process.env.RIVER_STRICT === '1',
  REACH = c.road_width_m / 2 + 4; // the road, its pavements and lamps

// The game runs as a module, so its functions cannot be wrapped from outside.
// Write a copy of the build with one recording call at the head of each
// placing function. A missing head fails loudly rather than passing.
const HOOKS = {
  'function road(a, b, c, d, k) {': "__rec('road+'); try { return __road(a, b, c, d, k); } finally { __rec('road-'); } } function __road(a, b, c, d, k) {",
  'function drawLamp(x, z, traditional = false) {': "__rec('lamp', world(x, z));",
  'function car(x, z, k, kind) {': "__rec('car', world(x, z));",
  'function drawSignals(x, z, side) {': "__rec('signal', world(x, z));",
  'function floor(x, y, z, w, d, tint, key, repeat = 1) {': "__rec('floor', x, z, w, d);",
};
function instrument(html) {
  for (const [head, call] of Object.entries(HOOKS)) {
    const n = html.split(head).length - 1;
    if (n !== 1) throw new Error(`Expected one "${head}" in the build, found ${n}`);
    html = html.replace(head, () => head + ' ' + call);
  }
  const rec = `
let __inRoad = 0;
function __rec(kind, ...a) {
  window.__tw ??= { data, inside, edges, placed: [] };
  if (kind === 'road+') return __inRoad++;
  if (kind === 'road-') return __inRoad--;
  if (kind !== 'floor') return window.__tw.placed.push({ kind, at: a[0] });
  if (!__inRoad) return;
  // Sample the rectangle's two long edges and centre line every 0.5 m.
  const [x, z, w, d] = a, pts = [];
  for (let s = -w / 2; s <= w / 2 + 1e-6; s += Math.max(0.5, w / 400))
    for (const t of [-d / 2, 0, d / 2]) pts.push(world(x + s, z + t));
  window.__tw.placed.push({ kind: 'surface', pts });
}
`;
  const open = '<script type="module">';
  if (!html.includes(open)) throw new Error('No module script in the build');
  return html.replace(open, () => open + rec);
}

// Whether p lies within REACH of the approach polyline.
function nearApproach(p) {
  for (let i = 1; i < LINE.length; i++) {
    const A = LINE[i - 1],
      B = LINE[i],
      dx = B[0] - A[0],
      dz = B[1] - A[1],
      L = Math.hypot(dx, dz);
    const t = ((p[0] - A[0]) * dx + (p[1] - A[1]) * dz) / L;
    if (t < -REACH || t > L + REACH) continue;
    const tc = Math.max(0, Math.min(L, t));
    if (Math.hypot(p[0] - (A[0] + (dx * tc) / L), p[1] - (A[1] + (dz * tc) / L)) <= REACH) return true;
  }
  return false;
}

async function travel(page, name) {
  await page.keyboard.press('KeyM');
  // The click handler rebuilds the destination synchronously. Hosted
  // software rendering can take over 30 s even after Playwright has
  // dispatched the click. Still require the requested location to appear.
  const timeout = 120000;
  await page.locator('#destinations button', { hasText: name }).first().click({ timeout });
  await page.waitForFunction((n) => document.querySelector('#location h1').textContent === n, name, { timeout });
}

async function rebuild(page) {
  await travel(page, 'Shinobazu Pond');
  await page.evaluate(() => (window.__tw.placed.length = 0));
  await travel(page, 'Sumida River');
  // Measure each record against the water: points in water, and how far the
  // deepest one lies from the bank.
  return page.evaluate((TOLERANCE) => {
    const { data, inside, edges } = window.__tw;
    const wetAt = (x, z) =>
      data.water.some(([outer, ...holes]) => inside(x, z, outer) && !holes.some((h) => inside(x, z, h)));
    const bankDistance = (x, z) => {
      let best = Infinity;
      for (const [outer, ...holes] of data.water)
        for (const ring of [outer, ...holes])
          edges(ring, (a, b, c, d) => {
            const L2 = (c - a) ** 2 + (d - b) ** 2,
              t = L2 ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / L2)) : 0;
            best = Math.min(best, Math.hypot(x - a - t * (c - a), z - b - t * (d - b)));
          }, true);
      return best;
    };
    return window.__tw.placed.map((r) => {
      const pts = r.pts || [r.at];
      const wet = pts.filter(([x, z]) => wetAt(x, z));
      const depth = wet.length ? Math.max(...wet.map(([x, z]) => bankDistance(x, z))) : 0;
      return { kind: r.kind, at: r.at || pts[Math.floor(pts.length / 2)], pts: r.pts, wet: wet.length, depth };
    });
  }, TOLERANCE);
}

(async () => {
  if (!file) throw new Error('usage: node tests/river-approach/fixtures.cjs preview.html');
  const browser = await chromium.launch();
  const problems = [],
    network = [];
  try {
    const context = await browser.newContext({ viewport: { width: 960, height: 600 } });
    await context.route(/^(https?|wss?):/, (route) => (network.push(route.request().url()), route.abort()));
    const page = await context.newPage();
    page.on('pageerror', (e) => problems.push(e.message));
    const copy = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'river-')), 'instrumented.html');
    fs.writeFileSync(copy, instrument(fs.readFileSync(file, 'utf8')));
    await page.goto(pathToFileURL(copy).href, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 480000 });
    const runs = [await rebuild(page), await rebuild(page)];
    const summary = runs.map((placed) => {
      const near = placed.filter((r) => (r.pts || [r.at]).some(nearApproach));
      const bad = near.filter((r) => (r.kind === 'surface' ? r.depth > TOLERANCE : r.wet));
      const elsewhere = placed.filter((r) => !near.includes(r) && r.wet && (r.kind !== 'surface' || r.depth > TOLERANCE));
      return { placed, near, bad, elsewhere };
    });
    summary.forEach((s, i) => {
      const count = (k) => s.near.filter((r) => r.kind === k).length;
      console.log(
        `Rebuild ${i + 1}: ${s.placed.length} fixtures placed, ${s.near.length} at the approach ` +
          `(${count('surface')} surfaces, ${count('lamp')} lamps, ${count('car')} cars, ${count('signal')} signals); ` +
          `${s.bad.length} over water there, ${s.elsewhere.length} over water elsewhere`,
      );
      for (const r of s.bad)
        console.log(
          `  ${r.kind} at (${r.at[0].toFixed(1)}, ${r.at[1].toFixed(1)})` +
            (r.kind === 'surface' ? `: ${r.wet} of ${r.pts.length} samples wet, up to ${r.depth.toFixed(1)} m past the bank` : ' stands in water'),
        );
    });
    const [one, two] = summary;
    if (!one.near.length) problems.push('Nothing was placed at the approach: the area was not rebuilt');
    const sig = (s) => JSON.stringify(s.near.map((r) => [r.kind, r.at.map((v) => v.toFixed(2))]));
    if (sig(one) !== sig(two)) problems.push('Rebuilding the area placed different fixtures at the approach');
    if (one.bad.length) problems.push(`${one.bad.length} fixtures stand over water at the Sumida approach`);
    if (STRICT && one.elsewhere.length) problems.push(`${one.elsewhere.length} fixtures stand over water elsewhere near the stop`);
    if (network.length) problems.push('Network attempts: ' + network.join(', '));
    await context.close();
  } finally {
    await browser.close();
  }
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('OK every fixture at the Sumida approach stands on land');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
