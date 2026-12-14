// A deterministic recorded walk near Kaminarimon (ward 13106 coordinates):
// walk north up the gate axis, stop, turn across the ±π seam, restart south,
// pause for 20 s, then map-travel to Nakamise. Arrival times carry seeded
// jitter and some samples arrive late (out of order) or twice.
export function recording(seed = 7) {
  let r = seed;
  const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const poses = [];
  let t = 0,
    x = -25.6,
    z = -34.9,
    yaw = 0.076;
  const add = () => poses.push({ t: +t.toFixed(3), x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(3) });
  for (let i = 0; i < 40; i++, t += 0.1) {
    x += Math.sin(yaw) * 0.14;
    z -= Math.cos(yaw) * 0.14;
    add();
  }
  for (let i = 0; i < 10; i++, t += 0.1) add(); // stop
  for (let i = 0; i < 10; i++, t += 0.1) {
    yaw += (3.0 - 0.076) / 10; // turn around on the spot
    add();
  }
  for (let i = 0; i < 6; i++, t += 0.1) {
    yaw = ((yaw + 0.06 + Math.PI) % (2 * Math.PI)) - Math.PI; // turn through the seam
    add();
  }
  for (let i = 0; i < 20; i++, t += 0.1) {
    x += Math.sin(yaw) * 0.14;
    z -= Math.cos(yaw) * 0.14;
    add();
  }
  t += 20; // long pause with no samples
  x = -19.74;
  z = -112; // map travel to Nakamise
  yaw = 0.076;
  add();
  for (let i = 0; i < 10; i++) {
    t += 0.1;
    z -= 0.14;
    add();
  }
  // Network delivery: jittered arrival, a few late and duplicate packets.
  const deliveries = [];
  poses.forEach((p, i) => {
    deliveries.push({ arrive: p.t + 0.03 + rand() * 0.09 + (i % 17 === 5 ? 0.35 : 0), pose: p });
    if (i % 11 === 3) deliveries.push({ arrive: p.t + 0.2, pose: p });
  });
  deliveries.sort((a, b) => a.arrive - b.arrive);
  return { poses, deliveries };
}
