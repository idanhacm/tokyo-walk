// The second Sumida approach, farther south (#52): the road from the junction
// at (-2.4, 223.9) through (34.7, 246.4) and (57, 260) to (71.4, 268.4).
//   node tests/river-south/fixtures.cjs preview.html
// Runs tests/river-approach/fixtures.cjs against this polyline, strictly: no
// fixture anywhere in the area loaded around the Sumida River stop may stand
// in water, which also keeps the #47 approach covered.
const { spawnSync } = require('child_process');
const path = require('path');

const file = process.argv.slice(2).find((a) => a.endsWith('.html'));
if (!file) {
  console.error('Usage: node tests/river-south/fixtures.cjs preview.html');
  process.exit(2);
}
const line = [
  [-2.4, 223.9],
  [34.7, 246.4],
  [57, 260],
  [71.4, 268.4],
];
const run = spawnSync(process.execPath, [path.join(__dirname, '../river-approach/fixtures.cjs'), file], {
  stdio: 'inherit',
  env: { ...process.env, RIVER_APPROACH: JSON.stringify(line), RIVER_STRICT: '1' },
});
process.exit(run.status ?? 1);
