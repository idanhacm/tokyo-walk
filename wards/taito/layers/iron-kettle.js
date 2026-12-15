// The cast-iron kettle on the west tea stall's tasting counter (bay 9, see
// tea-stall.js), modelled so it reads as a kettle before its note is opened:
// a rounded body, an inset lid with a knob, an arched bail handle on two lugs
// and a short open spout. Original, unbranded geometry in the stall's batch.
// (x, z) is the kettle centre in the stall frame and y the counter surface.
function ironKettle(x, y, z) {
  const iron = 0x2f2b28,
    rim = 0x4b453e, // lid rim and spout lip catch a little more light
    bail = 0x3d3833;
  // Tube along a polyline with a round cross-section of `sides` faces.
  function tube(points, radius, tint, sides = 6) {
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay, az] = points[i],
        [bx, by, bz] = points[i + 1];
      let dx = bx - ax,
        dy = by - ay,
        dz = bz - az;
      const len = Math.hypot(dx, dy, dz);
      (dx /= len), (dy /= len), (dz /= len);
      // Two axes perpendicular to the segment.
      let ux = -dz,
        uy = 0,
        uz = dx;
      if (Math.hypot(ux, uz) < 1e-6) (ux = 1), (uz = 0);
      const ul = Math.hypot(ux, uy, uz);
      (ux /= ul), (uy /= ul), (uz /= ul);
      const vx = dy * uz - dz * uy,
        vy = dz * ux - dx * uz,
        vz = dx * uy - dy * ux;
      const ring = (cx, cy, cz, k, r) => {
        const a = (k * 2 * PI) / sides,
          c = Math.cos(a) * r,
          s = Math.sin(a) * r;
        return pos(cx + ux * c + vx * s, cy + uy * c + vy * s, cz + uz * c + vz * s);
      };
      const r0 = Array.isArray(radius) ? radius[i] : radius,
        r1 = Array.isArray(radius) ? radius[i + 1] : radius;
      for (let k = 0; k < sides; k++)
        quad(ring(ax, ay, az, k, r0), ring(ax, ay, az, k + 1, r0), ring(bx, by, bz, k + 1, r1), ring(bx, by, bz, k, r1), tint);
    }
  }
  // Body: a squat, rounded iron pot built from stacked tapered rings.
  const profile = [
    [0, 0.085],
    [0.012, 0.112],
    [0.035, 0.13],
    [0.065, 0.134],
    [0.095, 0.126],
    [0.118, 0.105],
    [0.132, 0.078],
  ];
  for (let i = 0; i < profile.length - 1; i++) {
    const [h0, r0] = profile[i],
      [h1, r1] = profile[i + 1];
    pole(x, y + h0, z, r0, h1 - h0, iron, 16, r1);
  }
  // Inset lid: a lighter rim ring, a shallow dome and a small knob.
  pole(x, y + 0.132, z, 0.078, 0.008, rim, 16, 0.074);
  pole(x, y + 0.14, z, 0.066, 0.012, iron, 16, 0.04);
  pole(x, y + 0.152, z, 0.012, 0.004, rim, 8, 0.012);
  pole(x, y + 0.156, z, 0.012, 0.016, rim, 8, 0.016);
  pole(x, y + 0.172, z, 0.018, 0.008, rim, 8, 0.006);
  // Bail handle: an arch across the lid in the x = const plane, on two lugs.
  const arch = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * PI;
    arch.push([x, y + 0.12 + Math.sin(a) * 0.1, z - Math.cos(a) * 0.118]);
  }
  tube(arch, 0.007, bail);
  for (const s of [-1, 1]) box(x, y + 0.1, z + s * 0.117, 0.022, 0.03, 0.016, iron);
  // Short spout on the +x side, tilted up, with a lighter open lip.
  tube(
    [
      [x + 0.115, y + 0.05, z],
      [x + 0.15, y + 0.07, z],
      [x + 0.178, y + 0.098, z],
    ],
    [0.026, 0.019, 0.015],
    iron,
  );
  tube(
    [
      [x + 0.178, y + 0.098, z],
      [x + 0.183, y + 0.104, z],
    ],
    0.016,
    rim,
  );
  pole(x + 0.183, y + 0.1, z, 0.008, 0.004, 0x0d0c0b, 6); // dark opening
}
