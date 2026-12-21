// Eye positions in survey metres. Keep all reference shots on the playable
// path. The two extra points are the turn into the stall and the way out.
const axis = (z) => -24.3 - (z + 52) * .076;
const yaw = .076;
const tea = (depth) => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [-24.3 + c * (-3.86 + depth) + 61 * s, -52 + s * (-3.86 + depth) - 61 * c];
};
const points = [
  ['gate', -25.61, -34.9, yaw, .197],
  ['glass-corner', axis(-46), -46, 1.56, -.06],
  ['lanterns', axis(-70), -70, yaw, .15],
  ['market', axis(-106), -106, yaw, .045],
  ['', ...tea(3.86), yaw - Math.PI / 2, 0],
  ['tea-door', ...tea(1.65), yaw - Math.PI / 2, -.09],
  ['tea-interior', ...tea(-1.5), yaw - .4, -.24],
  ['', ...tea(3.86), yaw, 0],
  ['north-shops', axis(-148), -148, -.46, .045],
  ['shop-glass', axis(-206), -206, .78, 0],
  ['arcade', axis(-261), -261, yaw, -.1],
  ['hozomon', axis(-311), -311, yaw, .215],
  ['pagoda', axis(-362), -362, -1.34, .35],
  ['sensoji', 3.4, -384, .08, .157],
].map(([name, x, z, yaw, pitch]) => ({ name, x, z, yaw, pitch }));

// Three legs of the same walk. Turn at both ends and finish at the temple.
// The clock is in simulation seconds, so low FPS never causes a teleport.
function track(points) {
  let distance = 0;
  const path = [], reverse = [...points].reverse();
  for (const leg of [points, reverse.slice(1), points.slice(1)]) {
    for (const p of leg) {
      const last = path.at(-1);
      if (last) distance += Math.hypot(p.x - last.x, p.z - last.z);
      path.push({ ...p, distance });
    }
  }
  return path.map((p) => ({ ...p, at: p.distance / distance * 600 }));
}
function pose(path, seconds) {
  const j = path.findIndex((p) => p.at > seconds);
  if (j < 1) return { ...path.at(j === 0 ? 0 : -1) };
  const a = path[j - 1], b = path[j], f = (seconds - a.at) / (b.at - a.at);
  const heading = Math.atan2(b.x - a.x, a.z - b.z);
  const turn = (from, to, t) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;
  const enter = Math.min(1, (seconds - a.at) / .45);
  const exit = Math.min(1, (b.at - seconds) / .45);
  return {
    x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f,
    yaw: turn(b.yaw, turn(a.yaw, heading, enter), exit),
    pitch: a.pitch * (1 - f) + b.pitch * f,
  };
}
module.exports = { points, track, pose };
