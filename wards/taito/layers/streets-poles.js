// Concrete distribution poles (電柱) and the sagging lines between them.
// Each road feature gets a line of poles along one side. End poles snap to a
// pole already standing at the junction, so lines run on around corners.
// Poles stand in the city layer; wires, insulators and sleeves are detail.
const utilityIndex = new Map();
function utilityNear(u, v, r) {
  let best = null,
    gap = r;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const p of utilityIndex.get(hash(u + i * 8, v + j * 8, 8)) || []) {
        const d = Math.hypot(p.x - u, p.z - v);
        if (d < gap) (gap = d), (best = p);
      }
  return best;
}
function utilityPlan() {
  data.roads.forEach(([k, ...p], row) => {
    const rnd = random(row * 7919 + 17);
    if ((k === 4 && rnd() < 0.7) || (k === 3 && rnd() < 0.35) || (k === 2 && rnd() < 0.15)) return;
    const segs = [];
    let L = 0;
    edges(p, (a, b, c, d) => {
      const l = Math.hypot(c - a, d - b);
      if (l > 0.01) segs.push([a, b, c, d, L, l]);
      L += l;
    });
    if (L < 9 || !segs.length) return;
    const margin = (end) => {
      const j = kerbJoin(p, row, end);
      return j.length ? Math.max(...j.map(([, r]) => widths[r] / 2)) + 1.1 : 1.6;
    };
    const m0 = margin(false),
      m1 = margin(true),
      span = L - m0 - m1;
    if (span < 0) return;
    const n = span < 7 ? 0 : Math.max(1, Math.round(span / (25 + rnd() * 9)));
    const side0 = rnd() < 0.5 ? -1 : 1,
      w = widths[k],
      off = k < 2 ? w / 2 - 0.2 : w / 2 + 0.34;
    const line = [];
    for (let i = 0; i <= n; i++) {
      const s = n ? m0 + (span * i) / n : m0 + span / 2;
      const [a, b, c, d, s0, l] = segs.find(([, , , , s0, l]) => s <= s0 + l + 1e-6) || segs[segs.length - 1];
      const f = clamp((s - s0) / l, 0, 1),
        dx = (c - a) / l,
        dz = (d - b) / l,
        px = a + (c - a) * f,
        pz = b + (d - b) * f;
      let spot = i === 0 || i === n ? utilityNear(px, pz, 6.5) : null;
      if (!spot)
        for (const [side, shift] of [
          [side0, 0],
          [-side0, 0],
          [side0, 2.5],
          [side0, -2.5],
          [-side0, 2.5],
          [-side0, -2.5],
        ]) {
          const u = px - dz * side * off + dx * shift,
            v = pz + dx * side * off + dz * shift;
          if (!kerbOpen(u, v, 0.34, row)) continue;
          const r = random(Math.abs(Math.floor(u * 73 + v * 191)) + 5);
          spot = {
            x: u,
            z: v,
            yaw: Math.atan2(dz, dx),
            side,
            k,
            h: 10.4 + r() * 1.5,
            hv: r() < 0.86,
            transformer: r() < (k < 2 ? 0.3 : 0.42) ? (r() < 0.3 ? 2 : 1) : 0,
            guard: r() < (k < 2 ? 0.72 : 0.36),
            ad: r() < 0.42 ? Math.floor(r() * 4) : -1,
            lamp: k < 2 && r() < 0.5,
            sign: r() < 0.2 ? ['noParking', 'speed', 'walkers'][Math.floor(r() * 3)] : null,
            seed: Math.floor(r() * 1e6),
          };
          kerbTake(u, v, 0.42);
          kerbAdd(kerb.poles, u, v, spot);
          const id = hash(u, v, 8);
          if (!utilityIndex.has(id)) utilityIndex.set(id, []);
          utilityIndex.get(id).push(spot);
          break;
        }
      if (spot && line[line.length - 1] !== spot) line.push(spot);
    }
    for (let i = 1; i < line.length; i++) {
      const A = line[i - 1],
        B = line[i],
        len = Math.hypot(B.x - A.x, B.z - A.z);
      // Lines never pass through a railway viaduct.
      let clash = false;
      for (let f = 0; f <= 1 && !clash; f += 2 / len) clash = kerbNearRail(A.x + (B.x - A.x) * f, A.z + (B.z - A.z) * f, 2.2);
      if (len > 3 && len < 52 && !clash) kerbAdd(kerb.spans, (A.x + B.x) / 2, (A.z + B.z) / 2, [A, B, k]);
    }
  });
}
const utilitySteel = 0x9ea2a6,
  utilityLine = 0x232226;
function utilityPoles(id) {
  for (const p of kerb.poles.get(id) || [])
    at(p.x, p.z, p.yaw, () => {
      if (registering) obstacle(0, 0, 0.42, 0.42);
      const road = -p.side;
      pole(0, -0.06, 0, 0.19, p.h + 0.06, 0xbdb4a5, 8, 0.115);
      if (p.hv) {
        box(0, p.h - 1.0, 0, 0.09, 0.09, 1.95, utilitySteel, 'iron');
        box(0, p.h - 1.33, 0.32, 0.05, 0.05, 0.62, utilitySteel, 'iron');
      }
      box(0, p.h - 2.55, 0, 0.08, 0.08, 1.15, utilitySteel, 'iron');
      box(0, 6.72, 0, 0.07, 0.06, 0.62, utilitySteel, 'iron');
      if (p.transformer) {
        box(0.2, p.h - 3.05, 0, 0.26, 0.1, 0.16, utilitySteel, 'iron');
        box(0.2, p.h - 4.15, 0, 0.26, 0.1, 0.16, utilitySteel, 'iron');
        pole(0.5, p.h - 4.35, 0, 0.27, 1.2, 0xa9aeb1, 6, 0.27, 'iron');
        if (p.transformer > 1) pole(-0.5, p.h - 4.2, 0, 0.22, 0.98, 0xa9aeb1, 6, 0.22, 'iron');
      }
      if (p.lamp) {
        box(0, 4.98, road * 0.48, 0.05, 0.05, 0.9, utilitySteel, 'iron');
        box(0, 4.9, road * 0.95, 0.19, 0.08, 0.44, 0xd9dadb, 'iron');
        box(0, 4.885, road * 0.95, 0.15, 0.02, 0.36, cream, 'glow');
        luminaire(0, road * 0.95, 0.62, 4.85);
      }
      if (p.sign) box(0, 3.17, road * 0.14, 0.05, 0.05, 0.24, utilitySteel, 'iron');
    });
}
// Where a pole slot sits in the world: z across the crossarm, at height y.
function utilitySlot(p, z, y) {
  return [p.x - Math.sin(p.yaw) * z, y, p.z + Math.cos(p.yaw) * z];
}
// A line sagging between two points, drawn as a crossed ribbon so it shows
// from every side. Lines are a few segments per span.
function utilityWire(A, B, sag, t, n = 6, tint = utilityLine) {
  const dx = B[0] - A[0],
    dz = B[2] - A[2],
    L = Math.hypot(dx, dz) || 1,
    px = (-dz / L) * t * 0.5,
    pz = (dx / L) * t * 0.5,
    h = t * 0.5;
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const f = i / n,
      P = [A[0] + dx * f, A[1] + (B[1] - A[1]) * f - sag * 4 * f * (1 - f), A[2] + dz * f];
    if (prev) {
      quad([prev[0], prev[1] - h, prev[2]], [P[0], P[1] - h, P[2]], [P[0], P[1] + h, P[2]], [prev[0], prev[1] + h, prev[2]], tint);
      quad([prev[0] - px, prev[1], prev[2] - pz], [P[0] - px, P[1], P[2] - pz], [P[0] + px, P[1], P[2] + pz], [prev[0] + px, prev[1], prev[2] + pz], tint);
    }
    prev = P;
  }
}
// The first building a level ray from a pole meets, within reach.
function utilityWall(u, v, dx, dz, reach) {
  for (let d = 2.4; d < reach; d += 0.4) {
    const x = u + dx * d,
      z = v + dz * d;
    for (const p of kerbCellsAround(x, z, 0))
      if (kerb.info.has(p) && inside(x, z, p)) return [x - dx * 0.12, z - dz * 0.12, kerb.info.get(p).height];
    if (kerbOnRoad(x, z, -1, -0.5) && d > 14) return null;
  }
  return null;
}
function utilityWires(id) {
  for (const [A, B] of kerb.spans.get(id) || []) {
    const L = Math.hypot(B.x - A.x, B.z - A.z),
      flip = Math.cos(A.yaw - B.yaw) < 0 ? -1 : 1,
      n = L > 16 ? 6 : 4,
      sway = 0.9 + (A.seed % 7) * 0.05;
    const run = (z, a, b, t, sag) => utilityWire(utilitySlot(A, z, a), utilitySlot(B, z * flip, b), sag * L * sway, t, n);
    if (A.hv && B.hv) for (const z of [-0.85, 0.35, 0.85]) run(z, A.h - 0.86, B.h - 0.86, 0.028, 0.0105);
    for (const z of [-0.45, 0.45]) run(z, A.h - 2.43, B.h - 2.43, 0.032, 0.0135);
    run(0.27, 6.86, 6.86, 0.06, 0.019);
    if ((A.seed + B.seed) % 3) run(-0.27, 6.86, 6.86, 0.045, 0.023);
    if ((A.seed + B.seed) % 4 === 1) run(0.12, 6.25, 6.25, 0.036, 0.026);
  }
  for (const p of kerb.poles.get(id) || []) {
    at(p.x, p.z, p.yaw, () => {
      const r = random(p.seed),
        road = -p.side;
      if (p.hv) for (const z of [-0.85, 0.35, 0.85]) box(0, p.h - 0.955, z, 0.09, 0.12, 0.09, 0xe9e6de);
      if (p.sign)
        at(0, road * 0.26, -PI / 2, () => {
          kerbPanel(0, 2.9, 0.012, 0.62, 0.62, p.sign);
          kerbPanel(0, 2.9, 0, 0.62, 0.62, p.sign, 0x3c3e40);
        });
      for (const z of [-0.45, 0.45]) box(0, p.h - 2.51, z, 0.07, 0.09, 0.07, 0xe9e6de);
      if (p.transformer) {
        for (const z of [-0.09, 0.09]) box(0.5 + z, p.h - 3.1, 0, 0.045, 0.16, 0.045, 0xe9e6de);
        box(0.5, p.h - 3.18, 0, 0.36, 0.035, 0.36, 0x8e9396, 'iron');
      }
      // Step bolts, alternating sides up to the crossarms.
      for (let y = 2.55, i = 0; y < p.h - 2.9; y += 0.43, i++) {
        const s = i % 2 ? 1 : -1;
        quad(pos(0, y, s * 0.09), pos(0, y, s * 0.31), pos(0, y + 0.028, s * 0.31), pos(0, y + 0.028, s * 0.09), 0x3a3a3c);
        quad(pos(-0.014, y + 0.014, s * 0.09), pos(-0.014, y + 0.014, s * 0.31), pos(0.014, y + 0.014, s * 0.31), pos(0.014, y + 0.014, s * 0.09), 0x3a3a3c);
      }
      if (p.guard) kerbSleeve(0, -0.02, 0, 0.205, 1.86, 'guard');
      if (p.ad >= 0) kerbSleeve(0, 2.05, 0, 0.19, 1.6, 'ad' + p.ad, p.side > 0 ? 0 : PI);
      // A closure where the telecom cable meets the pole.
      if (r() < 0.6) pole(1.1, 6.72, 0.27, 0.075, 0.3, 0x1d1d20, 6);
    });
    // Service drops to the nearest walls on either side of the street.
    if (!p.drops) {
      p.drops = [];
      const r = random(p.seed + 3),
        nx = -Math.sin(p.yaw),
        nz = Math.cos(p.yaw),
        ax = Math.cos(p.yaw),
        az = Math.sin(p.yaw);
      for (const s of [-1, 1]) {
        if (r() < 0.25) continue;
        const lean = (r() - 0.5) * 1.2;
        const dx = nx * s + ax * lean,
          dz = nz * s + az * lean,
          l = Math.hypot(dx, dz);
        const hit = utilityWall(p.x, p.z, dx / l, dz / l, 17);
        if (hit) p.drops.push([hit[0], Math.min(hit[2] - 0.45, 3.9 + r() * 2.4), hit[1], r() < 0.5 ? 0.45 : -0.45]);
      }
    }
    for (const [x, y, z, slot] of p.drops) {
      const A = utilitySlot(p, slot, p.h - 2.43),
        L = Math.hypot(x - A[0], z - A[2]);
      if (y < 2.6) continue;
      utilityWire(A, [x, y, z], 0.016 * L + 0.12, 0.022, 4);
      box(x, y - 0.06, z, 0.07, 0.12, 0.07, 0x3a3a3c, 'iron');
    }
  }
}
// Main roads get tall LED cobra-head lamps leaning over the carriageway.
function wardLamp(x, z, traditional) {
  if (traditional) return false;
  const toward = z > 0 ? -1 : 1;
  if (registering) obstacle(x, z, 0.3, 0.3);
  at(x, z, 0, () => {
    pole(0, 0, 0, 0.2, 0.5, 0x6d7174, 8, 0.12, 'iron');
    pole(0, 0, 0, 0.095, 6.6, 0x9ea2a6, 8, 0.07, 'iron');
    box(0, 6.52, toward * 0.62, 0.07, 0.07, 1.3, 0x9ea2a6, 'iron');
    box(0, 6.6, toward * 0.22, 0.05, 0.26, 0.05, 0x9ea2a6, 'iron');
    box(0, 6.42, toward * 1.42, 0.3, 0.13, 0.66, 0xc9ccce, 'iron');
    box(0, 6.405, toward * 1.42, 0.24, 0.02, 0.5, cream, 'glow');
    luminaire(0, toward * 1.42, 0.82, 6.3);
  });
  return true;
}
