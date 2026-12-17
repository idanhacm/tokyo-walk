// Road markings, painted per segment from the junction plan
// (roads-junctions.js): edge, centre and lane lines; crossings set back past
// the corners with stop lines on the approach side; lane arrows and the
// diamond "crossing ahead" marks; blue bicycle lanes with symbols on a few
// main roads; red anti-skid approaches; green belts along school lanes and
// coloured boxes at some lane junctions. Everything is 'lane' paint, and each
// mark carries its wear in its texture coordinates (see laneShader): crisp on
// main roads, worn through where the wheels run over it.
const roadsWhite = 0xf3eee0,
  roadsYellow = 0xedb848,
  roadsBlue = 0x3a69a3,
  roadsRed = 0x93402f,
  roadsGreen = 0x3d8f58,
  roadsArrowShapes = {
    S: [['s', 0, 0, 3.05, 0], ['h', 4.9, 0, 1, 0, 1.9, 0.42]],
    L: [['s', 0, 0, 2.25, 0], ['s', 2.2, -0.05, 2.95, 0.75], ['h', 3.9, 1.7, 0.7071, 0.7071, 1.35, 0.38]],
    SL: [['s', 0, 0, 3.05, 0], ['h', 4.9, 0, 1, 0, 1.9, 0.42], ['s', 1.3, 0, 2.15, 0.85], ['h', 3.1, 1.8, 0.7071, 0.7071, 1.35, 0.36]],
  };
// The texture v coordinate of paint with the given wear: 100 plus twice the
// wear in 32nds, leaving the unit above free for the edge fraction.
function roadsLevel(wear) {
  return 100 + 2 * Math.round(clamp(wear, 0, 1) * 32);
}
// Road text, painted as thermoplastic like the other marks. Its glyphs are
// drawn once into a sheet whose coverage ramps softly across each stroke's
// edge, so laneShader finds the edge at any distance; kana and kanji take a
// 64 by 128 cell, two-figure speed numbers 128 by 128 (two rows of a 1024
// by 256 sheet), and the quads that carry them stretch them along the road
// as painted for drivers.
const roadsGlyphList = ['止', 'ま', 'れ', '徐', '行', 'ス', 'ク', 'ー', 'ル', 'ゾ', 'ン', '通', '学', '路', '30', '40', '50'];
let roadsGlyphTexture = null;
function roadsGlyphCell(text) {
  let x = 0,
    y = 0;
  for (const t of roadsGlyphList) {
    const w = t.length > 1 ? 128 : 64;
    if (x + w > 1024) (x = 0), (y += 128);
    if (t === text) return [(x + 1.5) / 1024, 1 - (y + 126.5) / 256, (x + w - 1.5) / 1024, 1 - (y + 1.5) / 256];
    x += w;
  }
  return null;
}
function roadsGlyphSheet() {
  if (roadsGlyphTexture) return roadsGlyphTexture;
  const W = 1024,
    H = 256,
    canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let x = 0,
    y = 0;
  for (const t of roadsGlyphList) {
    const wide = t.length > 1,
      w = wide ? 128 : 64;
    if (x + w > W) (x = 0), (y += 128);
    c.save();
    c.translate(x + w / 2, y + 66);
    // Figures narrow and tall, characters a little narrower than their cell.
    c.scale(wide ? 0.92 : 1, wide ? 1.9 : 1.95);
    c.font = '900 ' + (wide ? 62 : 56) + 'px ' + font;
    // Painted strokes are bolder than type.
    c.lineWidth = wide ? 3 : 4;
    c.lineJoin = 'round';
    c.strokeStyle = '#fff';
    c.strokeText(t, 0, 0);
    c.fillText(t, 0, 0);
    c.restore();
    x += w;
  }
  // Soften every edge over a few texels (two box passes each way), bottom
  // row first as WebGL reads it.
  const px = c.getImageData(0, 0, W, H).data,
    a = new Float32Array(W * H),
    b = new Float32Array(W * H);
  for (let r = 0; r < H; r++)
    for (let i = 0, s = r * W * 4 + 3, d = (H - 1 - r) * W; i < W; i++) a[d + i] = px[s + i * 4] / 255;
  // Running five-texel sums, clamped at the ends: along each row, then down
  // every column at once, row by row.
  const sums = new Float32Array(W);
  const across = (src, dst) => {
    for (let r = 0; r < H; r++) {
      const o = r * W;
      let sum = 3 * src[o] + src[o + 1] + src[o + 2];
      for (let i = 0; i < W; i++) {
        dst[o + i] = sum * 0.2;
        sum += src[o + Math.min(W - 1, i + 3)] - src[o + Math.max(0, i - 2)];
      }
    }
  };
  const down = (src, dst) => {
    for (let i = 0; i < W; i++) sums[i] = 3 * src[i] + src[W + i] + src[2 * W + i];
    for (let r = 0; r < H; r++) {
      const o = r * W,
        add = Math.min(H - 1, r + 3) * W,
        sub = Math.max(0, r - 2) * W;
      for (let i = 0; i < W; i++) {
        dst[o + i] = sums[i] * 0.2;
        sums[i] += src[add + i] - src[sub + i];
      }
    }
  };
  for (let k = 0; k < 2; k++) {
    across(a, b);
    down(b, a);
  }
  const bytes = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) bytes[i] = Math.round(255 * Math.min(1, a[i]));
  const tex = new T.DataTexture(bytes, W, H, T.RedFormat, T.UnsignedByteType);
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  roadsGlyphTexture = tex;
  return tex;
}
// Lays a line of road text for a driver coming up the road: map(s, z) takes
// metres s along the approach (towards where the driver heads) and z to the
// driver's left into the segment's frame. The first character lies farthest
// on, so the text reads from the top as the driver sees it. Each glyph is w
// metres wide and l long, gap apart.
function roadsText(map, chars, w, l, gap, y, wear) {
  const n = chars.length,
    lv = 2 * Math.round(clamp(wear, 0, 1) * 32);
  for (let i = 0; i < n; i++) {
    const cell = roadsGlyphCell(chars[n - 1 - i]);
    if (!cell) continue;
    const [u0, v0, u1, v1] = cell,
      s0 = i * (l + gap),
      s1 = s0 + l,
      P = (s, z) => {
        const [x, zz] = map(s, z);
        return pos(x, y, zz);
      };
    quad(P(s0, w / 2), P(s0, -w / 2), P(s1, -w / 2), P(s1, w / 2), roadsWhite, 'lane', u1 - u0, v1 - v0, u0 + lv, 200 + v0);
  }
}
// The length of a line of n glyphs.
function roadsTextLength(n, l, gap) {
  return n * l + (n - 1) * gap;
}
// The stop marks the ward's street plan puts where lanes meet other roads
// (streets-furniture.js), on this segment: [local x of the stop line,
// item] for each. They are painted here as thermoplastic; the plan's own
// atlas cells for them are empty (streets-kit.js).
function roadsStopMarks(len) {
  if (!kerb.items) return [];
  const [mx, mz] = world(0, 0),
    fx = frame[2],
    fz = frame[3],
    out = [],
    seen = new Set();
  for (const t of [-len / 2, -len / 2 + 10, len / 2 - 10, len / 2]) {
    const [u, v] = world(t, 0);
    for (const item of kerb.items.get(hash(u, v, size)) || []) {
      if (item.type !== 'stopMark' || seen.has(item)) continue;
      seen.add(item);
      const lx = (item.u - mx) * fx + (item.v - mz) * fz,
        lz = -(item.u - mx) * fz + (item.v - mz) * fx,
        along = Math.cos(item.angle) * fx + Math.sin(item.angle) * fz;
      if (Math.abs(lz) < 0.6 && Math.abs(lx) <= len / 2 + 0.01 && Math.abs(along) > 0.98) out.push([lx, Math.sign(along), item]);
    }
  }
  return out;
}
// A quad or triangle of paint from local [x, z] corners. A quad's texture
// coordinates run from 0 to 1 from a to b and from a to d, so laneShader can
// soften its edges; a triangle stays at the middle throughout.
function roadsMark(P, y, tint, wear) {
  const [a, b, c, d] = P;
  if (d) quad(pos(a[0], y, a[1]), pos(b[0], y, b[1]), pos(c[0], y, c[1]), pos(d[0], y, d[1]), tint, 'lane', 1, 1, 0, roadsLevel(wear));
  else quad(pos(a[0], y, a[1]), pos(b[0], y, b[1]), pos(c[0], y, c[1]), pos(c[0], y, c[1]), tint, 'lane', 0, 0, 0.5, roadsLevel(wear) + 0.5);
}
function roadsRect(x0, x1, z0, z1, y, tint, wear) {
  if (x1 - x0 > 0.01 && z1 - z0 > 0.01) roadsMark([[x0, z1], [x1, z1], [x1, z0], [x0, z0]], y, tint, wear);
}
// A stroke from p to q, hw either side, or a triangle head, in a symbol
// space mapped to the segment by map(sx, sz).
function roadsStroke(map, p, q, hw, y, tint, wear) {
  const dx = q[0] - p[0],
    dz = q[1] - p[1],
    l = Math.hypot(dx, dz) || 1,
    nx = (-dz / l) * hw,
    nz = (dx / l) * hw;
  roadsMark([map(p[0] + nx, p[1] + nz), map(q[0] + nx, q[1] + nz), map(q[0] - nx, q[1] - nz), map(p[0] - nx, p[1] - nz)], y, tint, wear);
}
function roadsShape(map, parts, mirror, y, wear) {
  const m = mirror ? -1 : 1;
  for (const [kind, a, b, c, d, e, f] of parts)
    if (kind === 's') roadsStroke(map, [a, b * m], [c, d * m], 0.075, y, roadsWhite, wear);
    else {
      const bx = a - c * e,
        bz = (b - d * e) * m;
      roadsMark([map(a, b * m), map(bx - d * m * f, bz + c * f), map(bx + d * m * f, bz - c * f)], y, roadsWhite, wear);
    }
}
// A bicycle seen from the side, lying along the lane and stretched for the
// rider's eye (its top towards the direction of travel), and an arrow.
function roadsBicycle(map, y, wear) {
  const S = 0.85,
    up = 2.3,
    at = (px, py) => map(py * S * up, px * S),
    line = (a, b, c, d) => {
      const [p0, p1] = [at(a, b), at(c, d)];
      roadsStroke((x, z) => [x, z], p0, p1, 0.05, y, roadsWhite, wear);
    };
  for (const cx of [-0.5, 0.5])
    for (let i = 0; i < 12; i++) {
      const t0 = (i * PI) / 6,
        t1 = ((i + 1) * PI) / 6,
        ring = (t, r) => at(cx + r * Math.cos(t), 0.3 + r * Math.sin(t));
      roadsMark([ring(t0, 0.335), ring(t1, 0.335), ring(t1, 0.265), ring(t0, 0.265)], y, roadsWhite, wear);
    }
  line(-0.5, 0.3, -0.02, 0.3);
  line(-0.02, 0.3, -0.14, 0.66);
  line(-0.14, 0.62, 0.33, 0.62);
  line(-0.02, 0.3, 0.34, 0.58);
  line(0.34, 0.64, 0.5, 0.3);
  line(-0.14, 0.62, -0.5, 0.3);
  line(0.34, 0.62, 0.3, 0.76);
  line(0.2, 0.77, 0.38, 0.75);
  line(-0.27, 0.71, -0.03, 0.71);
  // The arrow ahead of the bicycle, pointing the way to ride.
  roadsStroke(map, [2.1, 0], [3.0, 0], 0.06, y, roadsWhite, wear);
  roadsMark([map(3.65, 0), map(3.0, 0.24), map(3.0, -0.24)], y, roadsWhite, wear);
}
// Whether paint across the road at z lies in a wheel track (as the asphalt
// shader places them).
function roadsInTrack(z, k) {
  const h = widths[k] / 2,
    laneW = k < 2 ? 2 * h : h / Math.max(1, k - 1),
    lx = k < 2 ? z : (Math.abs(z) % laneW) - laneW / 2;
  return Math.abs(Math.abs(lx) - 0.78) < 0.3;
}
// Transverse paint from z0 to z1 at x0..x1, split so the parts in the wheel
// tracks wear through faster.
function roadsAcross(x0, x1, z0, z1, k, y, tint, wear) {
  const cuts = [z0, z1],
    h = widths[k] / 2,
    laneW = h / Math.max(1, k - 1),
    centres = k < 2 ? [0] : [];
  for (let i = 0; k >= 2 && i < Math.max(1, k - 1); i++) centres.push((i + 0.5) * laneW, -(i + 0.5) * laneW);
  for (const centre of centres)
    for (const o of [-1.08, -0.48, 0.48, 1.08]) if (centre + o > z0 && centre + o < z1) cuts.push(centre + o);
  cuts.sort((p, q) => p - q);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const m = (cuts[i] + cuts[i + 1]) / 2;
    roadsRect(x0, x1, cuts[i], cuts[i + 1], y, tint, roadsInTrack(m, k) ? Math.min(1, wear + 0.45) : wear);
  }
}
function roadsBikeRoad(k, u, v) {
  return k >= 3 && roadsHash(Math.floor(u / 360), Math.floor(v / 360), 11) < 0.3;
}
// What the approach to a junction leads to: [left, straight, right] exits for
// traffic coming in along arm A (driving on the left).
function roadsExits(plan, A) {
  const out = [false, false, false];
  for (const B of plan.arms) {
    if (B === A) continue;
    const ahead = -(B.dx * A.dx + B.dz * A.dz),
      left = B.dx * -A.dz + B.dz * A.dx;
    if (ahead > 0.7) out[1] = true;
    else if (left > 0.35) out[0] = true;
    else if (left < -0.35) out[2] = true;
  }
  return out;
}
function roadsPaint(a, b, c, d, k, len, w, y) {
  const dx = (c - a) / len,
    dz = (d - b) / len,
    h = w / 2,
    yp = y + 0.008,
    yc = y + 0.004,
    seed = roadsSeed(a, b, c, d),
    ped = pedestrianStreet(a, b),
    base = k >= 3 ? 0.12 : k === 2 ? 0.25 : 0.35,
    vertex = (u, v) => kerb.vertices.has(kerbKey(u, v));
  // Each end: distances t from its vertex map to local x(t). Traffic coming
  // in keeps left: local +z towards the start (sign +1), -z towards the end.
  // A junction behind a bend still sets out its marks here, shifted.
  const ends = [roadsEnd(a, b, dx, dz, k), roadsEnd(c, d, -dx, -dz, k)].map((e, i) => {
    const sg = i ? -1 : 1,
      junction = !!e && e.plan.arms.length > 2,
      // Where two roads fork, each keeps its marks to its side of the line
      // halfway between them (slope: across per metre out from the vertex).
      slope = (c) => (junction && c?.type === 'mitre' ? c.slope : Infinity),
      sL = slope(e?.arm.cornerL),
      sR = slope(e?.arm.cornerR),
      edge = junction ? Math.max(sL < Infinity ? 0 : e.trimL, sR < Infinity ? 0 : e.trimR, 0) : 0,
      cross = junction && !ped ? e.cross : null,
      stop = junction && !ped && e.stop !== null && e.stop > -60 ? e.stop : null;
    return {
      e, sg, junction, cross, stop,
      x: (t) => sg * (-len / 2 + t),
      // Lines end at the stop line on the approach side, past the crossing
      // on the other side, else at the kerb line of the road across.
      app: Math.max(0, stop ?? (cross ? cross[1] + 0.3 : edge)),
      dep: Math.max(0, cross ? cross[1] + 0.3 : edge),
      fork: (z) => {
        const f = z * sg > 0 ? sL : sR;
        return f < Infinity ? Math.abs(z) / f + 0.3 - e.D : 0;
      },
      // Marks stay within the junction's reach, and short of a river bank.
      limit: Math.min(junction ? e.room : Infinity, vertex(...(i ? [a, b] : [c, d])) ? Infinity : len),
      mine: (t) => t >= 0 && t < len,
    };
  });
  // The run of a line at z (on side, +1 at local +z): from the start's end
  // of it to the end's.
  const [S, E] = ends,
    span = (side, z = 0) => [-len / 2 + Math.max(side > 0 ? S.app : S.dep, S.fork(z)), len / 2 - Math.max(side > 0 ? E.dep : E.app, E.fork(z))];
  if (k <= 1) return roadsLanePaint(ends, len, k, h, yp, yc, base);
  // Edge lines, and a blue bicycle lane inside them on a few main roads.
  const [mu, mv] = world(0, 0),
    bikes = roadsBikeRoad(k, mu, mv) && !ped;
  for (const side of [-1, 1]) {
    const [x0, x1] = span(side, side * (h - 0.245));
    roadsRect(x0, x1, side > 0 ? h - 0.395 : -h + 0.245, side > 0 ? h - 0.245 : -h + 0.395, yp, roadsWhite, base);
    // Repainted a little off the line it replaced, whose ghost still shows.
    if (roadsHash(mu + side, mv, 14) < 0.35) {
      const off = side * (roadsHash(mu, mv + side, 15) < 0.5 ? 0.11 : -0.13);
      roadsRect(x0, x1, (side > 0 ? h - 0.395 : -h + 0.245) + off, (side > 0 ? h - 0.245 : -h + 0.395) + off, yc, 0x9d998f, 0.7);
    }
    if (!bikes || x1 - x0 < 6) continue;
    // Traffic on this side runs towards -x (side +1) or +x; t from where it
    // enters this run, positions along local x.
    const ahead = -side,
      t0 = side > 0 ? len / 2 - x1 : x0 + len / 2,
      at = (t) => (side > 0 ? len / 2 - t : -len / 2 + t),
      zc = side * (h - 0.985);
    if (roadsHash(mu, mv, 12) < 0.65) {
      // Blue arrow feathers every 10 m along the left edge, pointing the way
      // to ride, with a bicycle on a blue panel every 40 m.
      for (let t = t0 + 2, i = 0; t < t0 + (x1 - x0) - 3; t += 10, i++) {
        const x = at(t);
        if (i % 4 === 1) {
          roadsRect(Math.min(x, x + ahead * 4.2), Math.max(x, x + ahead * 4.2), zc - 0.5, zc + 0.5, yc, roadsBlue, 0.3);
          roadsBicycle((sx, sz) => (side > 0 ? [x - 0.3 - sx, zc + sz] : [x + 0.3 + sx, zc - sz]), yp, 0.2);
        } else
          for (const e of [-1, 1]) roadsStroke((a, b) => [a, b], [x, zc + e * 0.38], [x + ahead * 1.1, zc], 0.11, yc, roadsBlue, 0.32);
      }
      continue;
    }
    roadsRect(x0 + 0.3, x1 - 0.3, side > 0 ? h - 1.55 : -h + 0.42, side > 0 ? h - 0.42 : -h + 1.55, yc, roadsBlue, 0.38);
    // Symbols every 24 m, facing the way traffic runs on this side.
    for (let t = t0 + 3; t < t0 + (x1 - x0) - 5; t += 24)
      roadsBicycle((sx, sz) => (side > 0 ? [len / 2 - t - sx, h - 0.985 + sz] : [-len / 2 + t + sx, -(h - 0.985) - sz]), yp, 0.15);
  }
  // Centre line: dashed white or solid yellow on two-lane roads, solid
  // yellow on wider ones, doubled on the widest. Dashes step from the start
  // of the mapped road.
  const row = roadsRow(a, b, c, d),
    phase = row ? (row[2] > 0 ? -len / 2 - row[1] : -len / 2 + row[1] - 5) : -len / 2;
  {
    const x0 = -len / 2 + S.app,
      x1 = len / 2 - E.app,
      dashed = row ? roadsHash(row[0], 0, 13) < 0.5 : seed % 2;
    if (k === 2 && dashed) roadsDashes(x0, x1, -0.075, 0.075, yp, roadsWhite, base + 0.1, phase);
    else if (k === 4) for (const z of [-0.2, 0.2]) roadsRect(x0, x1, z - 0.075, z + 0.075, yp, roadsYellow, base);
    else roadsRect(x0, x1, -0.075, 0.075, yp, roadsYellow, base + (k === 2 ? 0.1 : 0));
  }
  // Lane lines on roads of two or three lanes a side: 5 m dashes, solid for
  // the 20 m before a stop line.
  if (k >= 3) {
    const laneW = h / (k - 1);
    for (const side of [-1, 1]) {
      const A = side > 0 ? S : E,
        solid = A.stop !== null ? A.x(A.stop + 20) : null;
      for (let n = 1; n < k - 1; n++) {
        const z = side * n * laneW,
          [x0, x1] = span(side, z + side * 0.075);
        if (solid === null) roadsDashes(x0, x1, z - 0.075, z + 0.075, yp, roadsWhite, base + 0.05, phase);
        else if (side > 0) {
          roadsRect(x0, Math.min(x1, solid), z - 0.075, z + 0.075, yp, roadsWhite, base);
          roadsDashes(Math.max(x0, solid), x1, z - 0.075, z + 0.075, yp, roadsWhite, base + 0.05, solid);
        } else {
          roadsRect(Math.max(x0, solid), x1, z - 0.075, z + 0.075, yp, roadsWhite, base);
          roadsDashes(x0, Math.min(x1, solid), z - 0.075, z + 0.075, yp, roadsWhite, base + 0.05, solid);
        }
      }
    }
  }
  if (ped) return;
  // The speed limit in each lane leaving the start, on some long main roads.
  if (k >= 3 && len > 50 && roadsHash(mu, mv, 16) < 0.35) {
    const laneW = h / (k - 1),
      x0 = -len / 2 + S.dep + 8,
      limit = k === 4 && roadsHash(mu, mv, 17) < 0.4 ? '50' : '40';
    if (x0 + 6 < len / 2 - E.app)
      for (let i = 0; i < k - 1; i++) roadsText((s, z) => [x0 + s, -((i + 0.5) * laneW + z)], [limit], 1.6, 4, 0, yp, base + 0.08);
  }
  // Crossings, stop lines, anti-skid approaches, arrows and diamonds, each
  // drawn by the segment that holds its middle.
  for (const A of ends) {
    const { cross, stop, sg, x, e, limit, mine } = A;
    // How far across each side marks may reach at t metres out: to the
    // line halfway to the next arm where two roads fork (local -z, +z).
    const fork = (c) => (c?.type === 'mitre' ? c.slope : Infinity),
      reachL = e ? fork(e.arm.cornerL) : Infinity,
      reachR = e ? fork(e.arm.cornerR) : Infinity,
      [lo, hi] = sg > 0 ? [reachR, reachL] : [reachL, reachR],
      fits = (z, t) => (z > 0 ? z < t * hi : -z < t * lo);
    if (cross && mine((cross[0] + cross[1]) / 2) && cross[1] <= limit) {
      const n = Math.floor((w - 1.0 + 0.45) / 0.9),
        z0 = -((n - 1) * 0.9) / 2,
        [xa, xb] = [x(cross[0]), x(cross[1])].sort((p, q) => p - q);
      for (let i = 0; i < n; i++) {
        const z = z0 + i * 0.9;
        if (fits(z, cross[0] + e.D)) roadsRect(xa, xb, z - 0.225, z + 0.225, yp + 0.001, roadsWhite, roadsInTrack(z, k) ? Math.min(1, base + 0.5) : base);
      }
    }
    if (stop === null) continue;
    const app = sg,
      mid = k === 4 ? 0.3 : 0.1,
      // The approach side is the arm's left; a fork there keeps its paint
      // to the stop line.
      forked = e.arm.cornerL?.type === 'mitre';
    if (mine(stop + 0.22) && stop + 0.45 <= limit) {
      const [xa, xb] = [x(stop), x(stop + 0.45)].sort((p, q) => p - q),
        far = Math.min(h - 0.4, (stop + e.D) * (forked ? e.arm.cornerL.slope : Infinity) - 0.2);
      if (far > mid + 0.5) roadsAcross(xa, xb, app > 0 ? mid : -far, app > 0 ? far : -mid, k, yp + 0.001, roadsWhite, base);
    }
    if (forked) continue;
    // Red anti-skid paving on the approach to some junctions.
    const { V } = e.plan;
    if (roadsHash(V[0] + e.arm.dx, V[1] + e.arm.dz, 9) < 0.28) {
      const t0 = Math.max(stop + 0.6, 0),
        t1 = Math.min(stop + 24, limit - 1, len);
      if (t1 > t0 + 0.5 && stop + 24 < limit + 4) {
        const [ra, rb] = [x(t0), x(t1)].sort((p, q) => p - q);
        roadsRect(ra, rb, app > 0 ? mid + 0.1 : -h + 0.45, app > 0 ? h - 0.45 : -mid - 0.1, yc, roadsRed, 0.35);
      }
    }
    const laneW = k >= 3 ? h / (k - 1) : h,
      lanes = k >= 3 ? k - 1 : 1,
      symbol = (tTail, zc) => (sx, sz) => [x(tTail - sx), app * (zc + sz)];
    // Lane arrows a few metres back from the stop line.
    if (cross && k >= 3) {
      const [left, ahead, right] = roadsExits(e.plan, e.arm);
      for (const tip of [stop + 3.5, stop + 28])
        if (mine(tip + 2.45) && tip + 4.9 <= limit)
          for (let i = 0; i < lanes; i++) {
            const outer = i === lanes - 1,
              inner = i === 0,
              turnL = outer && left,
              turnR = !turnL && inner && right,
              kind = turnL || turnR ? (ahead ? 'SL' : 'L') : ahead || !left ? 'S' : 'L';
            roadsShape(symbol(tip + 4.9, (i + 0.5) * laneW), roadsArrowShapes[kind], turnR, yp, base + 0.1);
          }
    }
    // The diamond "crossing ahead" marks, 30 and 50 m before a crossing.
    if (cross && k <= 3)
      for (const t of [cross[1] + 30, cross[1] + 50]) {
        if (t + 1.5 > limit) break;
        if (!mine(t)) continue;
        for (let i = 0; i < lanes; i++) {
          const map = symbol(t, (i + 0.5) * laneW),
            P = [[-1.5, 0], [0, 0.75], [1.5, 0], [0, -0.75]];
          for (let j = 0; j < 4; j++) roadsStroke(map, P[j], P[(j + 1) % 4], 0.1, yp, roadsWhite, base + 0.1);
        }
      }
  }
}
// 5 m dashes with 5 m gaps from x0 to x1, in step with phase (local x).
function roadsDashes(x0, x1, z0, z1, y, tint, wear, phase) {
  for (let x = x0 + (((phase - x0) % 10) + 10) % 10 - 10; x < x1; x += 10) roadsRect(Math.max(x, x0), Math.min(x + 5, x1), z0, z1, y, tint, wear);
}
// Lanes: white edge lines on some, with a green belt for walkers along
// school routes, and a coloured box at some junctions of lanes.
function roadsLanePaint(ends, len, k, h, yp, yc, base) {
  const [S, E] = ends,
    // Lines run on through bends and stop short of junctions.
    x0 = -len / 2 + S.dep + (S.junction ? 0.5 : 0),
    x1 = len / 2 - E.dep - (E.junction ? 0.5 : 0);
  const [u, v] = world(0, 0),
    lined = k === 1 ? roadsHash(Math.floor(u / 120), Math.floor(v / 120), 4) : 1;
  if (k === 1 && x1 - x0 > 1) {
    if (lined < 0.4)
      for (const side of [-1, 1]) {
        const z = side * (h - 0.98);
        roadsRect(x0, x1, z - 0.06, z + 0.06, yp, roadsWhite, base);
        if (lined < 0.12) roadsRect(x0, x1, side > 0 ? h - 0.92 : -h + 0.42, side > 0 ? h - 0.42 : -h + 0.92, yc, roadsGreen, 0.4);
      }
  }
  // Road text on the lanes, centred, for a driver heading towards the start
  // (dir +1, moving -x, their left +z) or the end.
  const say = (chars, w, l, gap, dir, xFar, wear) => roadsText((s, z) => [xFar - dir * s, dir * z], chars, w, l, gap, yp, wear);
  // スクールゾーン along the school routes with green belts.
  if (k === 1 && lined < 0.12) {
    const L = roadsTextLength(7, 2, 0.3),
      dir = roadsHash(u, v, 18) < 0.5 ? 1 : -1;
    if (x1 - x0 > L + 6) say(['ス', 'ク', 'ー', 'ル', 'ゾ', 'ー', 'ン'], 1, 2, 0.3, dir, (dir * L) / 2, base - 0.05);
  } else if (k === 1 && x1 - x0 > 22 && roadsHash(u, v, 19) < 0.3) say(['30'], 1.4, 2.6, 0, -1, x0 + 4, base - 0.05);
  // 止まれ behind the stop line the street plan sets where a lane meets
  // another road, and 徐行 on some other approaches to junctions.
  const marks = roadsStopMarks(len);
  for (const [lx, dir, item] of marks) {
    const e = item.w / 2 - 0.15,
      room = (dir > 0 ? len / 2 - lx : lx + len / 2) - 1.6,
      l = Math.min(2.4, (room - 0.8) / 3);
    roadsRect(lx - 0.225, lx + 0.225, -e, e, yp, roadsWhite, base);
    if (l >= 1.3) say(['止', 'ま', 'れ'], Math.min(1.1, item.w * 0.26), l, 0.4, dir, lx + dir * (1.4 + roadsTextLength(3, l, 0.4)), base - 0.05);
  }
  for (const end of ends) {
    if (!end.junction || marks.some(([, dir]) => dir === end.sg)) continue;
    const V = end.sg > 0 ? world(-len / 2, 0) : world(len / 2, 0),
      L = roadsTextLength(2, 2.2, 0.4),
      t = end.dep + 2.5;
    if (roadsHash(V[0], V[1], 20) < 0.3 && t + L < len - 2) say(['徐', '行'], 1, 2.2, 0.4, end.sg, end.x(t + L), base);
  }
  for (const end of ends) {
    const { e, junction } = end;
    if (!junction || !e.own || e.plan.arms[0] !== e.arm || e.plan.arms.some((A) => A.k > 1)) continue;
    const { V, arms } = e.plan;
    if (roadsHash(V[0], V[1], 5) > 0.35) continue;
    // The box spans the junction square, set on its widest arm.
    const A = arms.reduce((p, q) => (q.k > p.k ? q : p)),
      along = Math.max(...arms.filter((B) => Math.abs(B.dx * A.dx + B.dz * A.dz) < 0.7).map((B) => B.h)),
      acrossH = Math.max(...arms.filter((B) => Math.abs(B.dx * A.dx + B.dz * A.dz) >= 0.7).map((B) => B.h));
    if (!isFinite(along) || !isFinite(acrossH)) continue;
    const yy = -0.017 + Math.max(...arms.map((B) => B.k)) * 0.003,
      P = (s, t) => [V[0] + A.dx * s - A.dz * t, yy + 0.004, V[1] + A.dz * s + A.dx * t],
      tint = roadsHash(V[0], V[1], 6) < 0.6 ? roadsRed : roadsGreen;
    quad(P(-along, acrossH), P(along, acrossH), P(along, -acrossH), P(-along, -acrossH), tint, 'lane', 1, 1, 0, roadsLevel(0.35));
    // White dots across each mouth that an arm leaves from.
    for (const [ux, uz, half, reach] of [[1, 0, acrossH, along], [-1, 0, acrossH, along], [0, 1, along, acrossH], [0, -1, along, acrossH]]) {
      const wx = A.dx * ux - A.dz * uz,
        wz = A.dz * ux + A.dx * uz;
      if (!arms.some((B) => B.dx * wx + B.dz * wz > 0.7)) continue;
      for (let s = -half + 0.3; s <= half - 0.3; s += 0.6) {
        const at = (p, q) => [V[0] + wx * p - wz * q, yy + 0.008, V[1] + wz * p + wx * q];
        quad(at(reach - 0.4, s - 0.15), at(reach - 0.1, s - 0.15), at(reach - 0.1, s + 0.15), at(reach - 0.4, s + 0.15), roadsWhite, 'lane', 1, 1, 0, roadsLevel(0.3));
      }
    }
  }
}
