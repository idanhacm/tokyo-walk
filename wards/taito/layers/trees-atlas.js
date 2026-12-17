// One painted foliage sheet serves every tree, hedge and tuft, so each loaded
// sector draws all its leaves in a single call. Eight 512 px cells hold a leafy
// spray per species, a clipped azalea face, a ground-cover tuft and a dense
// leaf clump that distant crowns and crown interiors share. Each spray's twig
// enters at the bottom centre. A spray card spans about 1.3 m, so a texel is
// some 2.5 mm and a zelkova leaf about 20 texels long.
const leafCells = { zelkova: 0, ginkgo: 1, cherry: 2, camphor: 3, pine: 4, azalea: 5, tuft: 6, crown: 7 };
// The mean colour of each cell's leaves (linear, 0 to 1), measured as the sheet
// is painted, so a distant crown can tint the shared clump to its species.
const leafMeans = [];
function paintFoliage() {
  const S = 512,
    canvas = document.createElement('canvas');
  canvas.width = S * 4;
  canvas.height = S * 2;
  const c = canvas.getContext('2d'),
    r = random(9011),
    pick = ([a, b]) => a + (b - a) * r(),
    hsl = (h, s, l, a = 1) => 'hsla(' + h.toFixed(1) + ',' + s.toFixed(1) + '%,' + Math.max(2, Math.min(90, l)).toFixed(1) + '%,' + a + ')';
  // Unit leaf outlines along +x from the stalk at the origin to the tip at 1:
  // the blade, its upper half (which takes the light), the midrib and the
  // side veins. peak is where the blade is widest; teeth serrate the margin.
  function blade(ratio, peak, teeth, veinPairs, curl = 0) {
    const n = teeth ? teeth * 2 + 3 : 16,
      k = Math.log(0.5) / Math.log(peak),
      width = (t) => ratio * Math.pow(Math.max(0, Math.sin(PI * Math.pow(t, k))), 0.72) * (1 - 0.3 * t ** 4),
      pts = [];
    for (let i = 0; i <= n; i++) {
      let t = i / n,
        w = width(t);
      if (teeth && i % 2 && t > 0.12 && t < 0.93) {
        w *= 1.09;
        t += 0.35 / n;
      }
      // A slight sideways curl, as a leaf seldom lies dead straight.
      pts.push([t, w, curl * Math.sin(PI * t) * ratio]);
    }
    const shape = new Path2D(),
      half = new Path2D(),
      rib = new Path2D(),
      veins = new Path2D();
    shape.moveTo(0, 0);
    half.moveTo(0, 0);
    for (const [t, w, d] of pts) {
      shape.lineTo(t, d - w);
      half.lineTo(t, d - w);
    }
    for (let i = pts.length - 1; i >= 0; i--) shape.lineTo(pts[i][0], pts[i][2] + pts[i][1]);
    shape.closePath();
    for (let i = pts.length - 1; i >= 0; i--) half.lineTo(pts[i][0], pts[i][2]);
    half.closePath();
    rib.moveTo(0, 0);
    for (const [t, , d] of pts) if (t < 0.94) rib.lineTo(t, d);
    for (let j = 1; j <= veinPairs; j++) {
      const t = 0.08 + (0.8 * j) / (veinPairs + 1),
        w = width(t) * 0.86,
        d = curl * Math.sin(PI * t) * ratio;
      for (const side of [-1, 1]) {
        veins.moveTo(t, d);
        veins.quadraticCurveTo(t + w * 0.45, d + side * w * 0.55, t + w * 0.95, d + side * w * 0.9);
      }
    }
    const glint = new Path2D();
    glint.ellipse(0.48, -ratio * 0.32, 0.3, ratio * 0.16, 0.05, 0, 2 * PI);
    return { shape, half, rib, veins, glint };
  }
  // Ginkgo: a long stalk and a notched fan with fine radiating veins.
  function fan(notch) {
    const shape = new Path2D(),
      half = new Path2D(),
      rib = new Path2D(),
      veins = new Path2D(),
      R = 0.56,
      x0 = 0.42;
    rib.moveTo(0, 0);
    rib.lineTo(x0 + 0.02, 0);
    shape.moveTo(x0, 0);
    half.moveTo(x0, 0);
    for (let i = 0; i <= 16; i++) {
      const a = -1.02 + (2.04 * i) / 16,
        cut = notch && Math.abs(i - 8) < 1.5 ? 0.62 + 0.25 * Math.abs(i - 8) : 1,
        rr = R * cut * (0.95 + 0.05 * Math.sin(i * 2.3)),
        p = [x0 + Math.cos(a) * rr, Math.sin(a) * rr];
      shape.lineTo(...p);
      if (i <= 8) half.lineTo(...p);
      if (i % 3 === 1) {
        veins.moveTo(x0 + 0.02, 0);
        veins.lineTo(x0 + Math.cos(a) * rr * 0.96, Math.sin(a) * rr * 0.96);
      }
    }
    shape.closePath();
    half.closePath();
    return { shape, half, rib, veins, fan: true };
  }
  // Every outline of a species is painted once, 64 px long, in each tone it
  // uses (lightness in steps of 4 %, two hues and a yellowing one) on a small
  // sheet with its shadow, and each leaf is set down with two drawImage calls.
  function stamps(variants, hue, sat, gloss = 0) {
    const sheet = document.createElement('canvas'),
      hues = [hue[0], hue[1], hue[0] - (variants[0].fan ? 12 : 22)];
    sheet.width = 14 * 72;
    sheet.height = (variants.length * 3 + 1) * 72;
    const g = sheet.getContext('2d');
    variants.forEach((v, vi) => {
      g.setTransform(64, 0, 0, 64, vi * 72 + 4, variants.length * 3 * 72 + 36);
      g.fillStyle = 'rgba(8,16,4,0.3)';
      g.fill(v.shape);
      hues.forEach((h, hi) => {
        const sx = hi === 2 ? sat + 8 : sat;
        for (let li = 0; li < 14; li++) {
          const l = 4 + li * 4;
          g.setTransform(64, 0, 0, 64, li * 72 + 4, (vi * 3 + hi) * 72 + 36);
          g.fillStyle = hsl(h, sx, l);
          g.fill(v.shape);
          g.fillStyle = hsl(h - 4, sx * 0.95, l + 8 + 4 * gloss, 0.5);
          g.fill(v.half);
          g.lineWidth = 1.2 / 64;
          g.strokeStyle = hsl(h + 6, sx, l - 9, 0.5);
          g.stroke(v.shape);
          g.lineWidth = (v.fan ? 1.8 : 1.2) / 64;
          g.strokeStyle = hsl(h - 10, sx * 0.6, l + 15, v.fan ? 0.8 : 0.55);
          g.stroke(v.rib);
          g.lineWidth = 0.9 / 64;
          g.strokeStyle = hsl(h - 8, sx * 0.7, l + (v.fan ? 7 : 11), 0.32);
          g.stroke(v.veins);
          if (gloss && v.glint) {
            g.fillStyle = 'rgba(250,255,235,' + (0.18 * gloss).toFixed(3) + ')';
            g.fill(v.glint);
          }
        }
      });
    });
    return { sheet, hues, n: variants.length };
  }
  const kinds = {
    zelkova: stamps([blade(0.2, 0.36, 8, 5, 0.1), blade(0.18, 0.4, 9, 5, -0.12), blade(0.22, 0.34, 7, 4, 0.05)], [80, 96], 44),
    cherry: stamps([blade(0.25, 0.58, 11, 6, 0.08), blade(0.22, 0.62, 12, 6, -0.1), blade(0.27, 0.55, 10, 5, 0)], [88, 104], 37),
    camphor: stamps([blade(0.23, 0.5, 0, 3, 0.06), blade(0.2, 0.46, 0, 3, -0.08), blade(0.25, 0.52, 0, 3, 0)], [76, 90], 48, 1),
    ginkgo: stamps([fan(true), fan(false), fan(true)], [70, 84], 54),
    azalea: stamps([blade(0.27, 0.5, 0, 0, 0.05), blade(0.23, 0.45, 0, 0, -0.05), blade(0.3, 0.55, 0, 0, 0)], [94, 112], 37, 0.5),
    clump: stamps([blade(0.27, 0.5, 0, 0, 0.05), blade(0.23, 0.45, 0, 0, -0.05), blade(0.3, 0.55, 0, 0, 0)], [84, 100], 34),
  };
  // A leaf len texels long from its stalk at (x, y), in the nearest painted
  // tone. Leaves wait in a queue: flush() lays the queue's shadows over what
  // is already painted, then the leaves themselves.
  const queue = [];
  function leaf(x, y, angle, len, st, h, l, yellow = false) {
    const k = len / 64,
      flip = r() < 0.5 ? 1 : -1;
    queue.push([
      st,
      Math.floor(r() * st.n),
      yellow ? 2 : h < (st.hues[0] + st.hues[1]) / 2 ? 0 : 1,
      Math.max(0, Math.min(13, Math.round((l - 4) / 4))),
      Math.cos(angle) * k,
      Math.sin(angle) * k,
      flip,
      x,
      y,
      len,
    ]);
    if (queue.length > 23) flush();
  }
  function flush() {
    c.globalCompositeOperation = 'source-atop';
    for (const [st, v, , , cos, sin, flip, x, y, len] of queue)
      if (len > 7) {
        c.setTransform(cos, sin, -sin * flip, cos * flip, x + len * 0.08 + 1, y + len * 0.1 + 1.5);
        c.drawImage(st.sheet, v * 72, st.n * 3 * 72, 72, 72, -4, -36, 72, 72);
      }
    c.globalCompositeOperation = 'source-over';
    for (const [st, v, hi, li, cos, sin, flip, x, y] of queue) {
      c.setTransform(cos, sin, -sin * flip, cos * flip, x, y);
      c.drawImage(st.sheet, li * 72, (v * 3 + hi) * 72, 72, 72, -4, -36, 72, 72);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    queue.length = 0;
  }
  function twigPath(x, y, angle, length, steps, bend) {
    const path = [[x, y, angle]];
    for (let i = 0; i < steps; i++) {
      angle += bend + (r() - 0.5) * 0.26;
      x += (Math.cos(angle) * length) / steps;
      y += (Math.sin(angle) * length) / steps;
      path.push([x, y, angle]);
    }
    return path;
  }
  function stroke(path, width, color) {
    c.strokeStyle = color;
    c.lineCap = 'round';
    for (let i = 1; i < path.length; i++) {
      c.lineWidth = Math.max(0.7, width * (1 - (0.7 * i) / path.length));
      c.beginPath();
      c.moveTo(path[i - 1][0], path[i - 1][1]);
      c.lineTo(path[i][0], path[i][1]);
      c.stroke();
    }
  }
  // Clip drawing to one cell, a few texels in from its edge.
  function inCell(cell, inset, draw) {
    const ox = (cell % 4) * S,
      oy = Math.floor(cell / 4) * S;
    c.save();
    c.beginPath();
    c.rect(ox + inset, oy + inset, S - 2 * inset, S - 2 * inset);
    c.clip();
    draw(ox, oy);
    flush();
    c.restore();
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  // Light and hue for one leaf: outer leaves of a spray are sunnier and the
  // ones behind its twigs darker; a few have begun to yellow.
  const tone = (o, rim, front) => {
    const yellow = r() < (o.yellow || 0.05);
    return [pick(o.hue), pick(o.light) - (front ? 0 : 8) - (1 - rim) * 9 + (yellow ? 6 : 0), yellow];
  };
  // A spray: a few shoots fanning out from the twig at the foot of the cell,
  // each with alternate side twigs and leaves set along every one, so the
  // spray is a rounded, ragged mass of leaves with gaps, not a single frond.
  function spray(cell, o) {
    inCell(cell, 6, (ox, oy) => {
      const twigs = [],
        shoots = o.shoots || 1;
      for (let m = 0; m < shoots; m++) {
        const fan = shoots > 1 ? (m / (shoots - 1) - 0.5) * o.fan : 0,
          lead = Math.abs(fan) < 0.01,
          main = twigPath(ox + S / 2, oy + S - 10, -PI / 2 + fan + (r() - 0.5) * 0.15, S * o.reach * (lead ? 1 : 0.62 + 0.2 * r()), 14, -fan * 0.03),
          count = Math.round((o.twigs * (lead ? 1 : 0.7)) / Math.sqrt(shoots));
        twigs.push(main);
        for (let k = 0; k < count; k++) {
          const t = 0.12 + (0.8 * k) / count + r() * 0.04,
            [x, y, a] = main[Math.floor(t * 14)],
            side = (k + m) % 2 ? 1 : -1,
            twig = twigPath(x, y, a + side * (o.spread + r() * 0.35), S * o.side * (1 - 0.5 * t) * (0.6 + 0.5 * r()) * (lead ? 1 : 0.8), 7, -side * o.curl);
          twigs.push(twig);
          // Forked sub-twigs fill the spray out to a rounded, ragged outline.
          for (const j of [2, 4, 5])
            if (r() < o.fork) {
              const [u, v, b] = twig[j];
              twigs.push(twigPath(u, v, b - side * (0.6 + r() * 0.5), S * o.side * 0.36 * (1 - 0.45 * t), 4, side * 0.05));
            }
        }
      }
      // Keep whole leaves inside the cell, so no spray shows a cut edge.
      const margin = 12 + o.len[1];
      for (const path of twigs)
        for (const p of path) {
          p[0] = Math.max(ox + margin, Math.min(ox + S - margin, p[0]));
          p[1] = Math.max(oy + margin, p[1]);
        }
      const place = (front) => {
        for (const path of twigs)
          for (let i = 1; i < path.length; i++) {
            const [x0, y0] = path[i - 1],
              [x1, y1, a] = path[i],
              seg = Math.hypot(x1 - x0, y1 - y0),
              // Leaves shrink towards the tip of each twig.
              taper = 1 - (0.3 * i) / path.length;
            for (let d = 0; d < seg; d += o.gap * (front ? 1 : 1.5)) {
              const f = d / seg,
                x = x0 + (x1 - x0) * f,
                y = y0 + (y1 - y0) * f,
                rim = Math.min(1, Math.hypot(x - ox - S / 2, (y - oy - S * 0.55) * 1.1) / (S * 0.5));
              // A few leaves are missing, eaten or shed, so light gets through.
              if (r() < (o.gaps || 0)) continue;
              if (o.spur) {
                // Ginkgo: short spurs, each with a whorl of fans on long stalks.
                if (r() > 0.55) continue;
                const n = 3 + Math.floor(r() * 3),
                  [h, l, yellow] = tone(o, rim, front);
                for (let k = 0; k < n; k++)
                  leaf(x, y, a + (k - (n - 1) / 2) * 0.62 + (r() - 0.5) * 0.4 + (r() < 0.5 ? 0 : PI * 0.15), pick(o.len) * taper, kinds.ginkgo, h, l + (r() - 0.5) * 7, yellow);
                continue;
              }
              const side = Math.floor(d / o.gap) % 2 ? -1 : 1,
                angle = a + side * (o.angle + (r() - 0.5) * 0.7),
                [h, l, yellow] = tone(o, rim, front);
              leaf(x, y, angle, pick(o.len) * taper * (front ? 1 : 1.08), kinds[o.shape], h, l, yellow);
            }
            if (i === path.length - 1) flush();
            // New growth at the tips: smaller, lighter leaves on the outermost twigs.
            if (front && i === path.length - 1) {
              const [h, l] = tone(o, 1, true);
              leaf(x1, y1, a + (r() - 0.5) * 0.4, pick(o.len) * 0.8, kinds[o.shape || 'ginkgo'], h - (o.flush || 0), l + 5 + (o.flush ? 8 : 0));
            }
          }
      };
      place(false);
      flush();
      for (const [k, path] of twigs.entries()) stroke(path, k % 8 ? 2 : 3.5, o.bark);
      place(true);
      flush();
    });
  }
  spray(leafCells.zelkova, {
    shoots: 3, fan: 1.05, reach: 0.84, twigs: 14, side: 0.42, spread: 0.9, curl: 0.05, fork: 0.8, gap: 5.6, len: [12, 19], angle: 0.85, gaps: 0.12,
    shape: 'zelkova', hue: [80, 96], light: [29, 46], bark: '#5d5046',
  });
  spray(leafCells.ginkgo, {
    shoots: 3, fan: 0.8, reach: 0.84, twigs: 10, side: 0.44, spread: 0.95, curl: 0.03, fork: 0.7, gap: 10, len: [24, 34], angle: 1, gaps: 0.1,
    spur: true, hue: [70, 84], light: [34, 52], yellow: 0.03, bark: '#6b6155',
  });
  spray(leafCells.cherry, {
    shoots: 2, fan: 0.75, reach: 0.82, twigs: 11, side: 0.5, spread: 1.05, curl: 0.1, fork: 0.7, gap: 10, len: [28, 42], angle: 0.7, gaps: 0.1,
    shape: 'cherry', hue: [88, 104], light: [25, 41], yellow: 0.08, bark: '#4a3a3a',
  });
  spray(leafCells.camphor, {
    shoots: 3, fan: 0.95, reach: 0.85, twigs: 14, side: 0.45, spread: 0.82, curl: 0.05, fork: 0.85, gap: 7.5, len: [19, 28], angle: 0.8, gaps: 0.06,
    shape: 'camphor', hue: [76, 90], light: [30, 48], gloss: 1, flush: 10, bark: '#58503f',
  });
  // Black pine: a flat cloud of needle shoots over a short stem, dark below
  // and lighter on top, where pale new shoots (candles) stand up.
  inCell(leafCells.pine, 6, (ox, oy) => {
    const cx = ox + S / 2,
      cy = oy + S * 0.5,
      shoot = (x, y, angle, len, light) => {
        const h = pick([104, 124]),
          s = pick([20, 32]);
        for (let n = 0; n < 26; n++) {
          const a = angle + (r() - 0.5) * 2,
            l = len * (0.55 + 0.45 * r()),
            sag = 2 + 4 * r();
          c.strokeStyle = hsl(h + (r() - 0.5) * 8, s + 4, pick([13, 25]) + light + (n > 19 ? 7 : 0));
          c.lineWidth = 1.3;
          c.beginPath();
          c.moveTo(x, y);
          c.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 - sag, x + Math.cos(a) * l, y + Math.sin(a) * l);
          c.stroke();
        }
        if (light > 10 && r() < 0.45) {
          c.strokeStyle = hsl(60 + 12 * r(), 20, 40 + light * 0.5);
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + Math.cos(angle) * len * 0.2, y - len * 0.32);
          c.stroke();
        }
      };
    stroke(twigPath(cx, oy + S - 10, -PI / 2, S * 0.44, 8, 0), 6, '#3a302a');
    c.fillStyle = hsl(118, 26, 9);
    c.beginPath();
    c.ellipse(cx, cy + S * 0.01, S * 0.33, S * 0.12, 0, 0, 2 * PI);
    c.fill();
    const shoots = [];
    for (let k = 0; k < 330; k++) {
      const a = r() * 2 * PI,
        d = Math.sqrt(r()),
        x = cx + Math.cos(a) * d * S * 0.41,
        y = cy + Math.sin(a) * d * S * (Math.sin(a) > 0 ? 0.13 : 0.22);
      shoots.push([x, y, (cy - y) / (S * 0.2), d]);
    }
    // Lowest first, so the lit top shoots lie over the shaded ones.
    shoots.sort((p, q) => p[2] - q[2]);
    for (const [x, y, up, d] of shoots) shoot(x, y, Math.atan2((y - cy) * 1.6 - S * 0.05, x - cx), pick([30, 50]) * (0.8 + 0.3 * d), 9 * up + 4 * d);
  });
  // Clipped azalea: opaque below a ragged top rim, tiling left to right.
  inCell(leafCells.azalea, 0, (ox, oy) => {
    c.fillStyle = hsl(104, 32, 10);
    c.fillRect(ox, oy + 72, S, S - 72);
    for (let n = 0; n < 3900; n++) {
      const y = 40 + r() ** 0.8 * (S - 40),
        x = r() * S,
        a = r() * 2 * PI,
        len = pick([11, 19]),
        deep = n < 1300,
        l = pick([15, 29]) + (y < 120 ? 6 : 0) - (deep ? 8 : 0),
        h = pick([94, 112]),
        yellow = r() < 0.04;
      for (const dx of [0, -S, S])
        if (x + dx > -20 && x + dx < S + 20) leaf(ox + x + dx, oy + y, a, len, kinds.azalea, h, l, yellow);
    }
  });
  // Ophiopogon tuft: arching dark blades from one crown at the bottom centre.
  inCell(leafCells.tuft, 6, (ox, oy) => {
    for (let n = 0; n < 80; n++) {
      const a = -PI / 2 + (r() - 0.5) * 2.3,
        len = S * pick([0.42, 0.85]),
        x = ox + S / 2 + (r() - 0.5) * 40,
        y = oy + S - 10,
        h = pick([96, 118]),
        l = pick([12, 28]),
        ex = x + Math.cos(a) * len,
        ey = Math.min(oy + S - 30, y + Math.sin(a) * len * 0.8 + len * 0.25 * Math.abs(Math.cos(a))),
        mx = x + Math.cos(a) * len * 0.3,
        my = y - len * 0.7;
      c.lineCap = 'round';
      for (const [w, dl, alpha] of [[pick([3.5, 6]), 0, 1], [1.2, 12, 0.6]]) {
        c.strokeStyle = hsl(h, pick([26, 38]), l + dl, alpha);
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(mx, my, ex, ey);
        c.stroke();
      }
    }
  });
  // A dense clump of small leaves, neutral so each species tints it: the
  // distant crowns are built of these, and crown interiors use it darker.
  inCell(leafCells.crown, 4, (ox, oy) => {
    const cx = ox + S / 2,
      cy = oy + S / 2,
      lobes = [0, 1, 2, 3, 4, 5, 6, 7].map(() => [r() * 2 * PI, 0.08 + 0.14 * r()]),
      radius = (a) => Math.min(S * 0.4, S * 0.33 * lobes.reduce((m, [b, k]) => m + k * Math.max(0, Math.cos(a - b)) ** 8, 0.86));
    c.fillStyle = hsl(92, 30, 18);
    c.beginPath();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 2 * PI;
      c.lineTo(cx + Math.cos(a) * radius(a) * 0.8, cy + Math.sin(a) * radius(a) * 0.8);
    }
    c.fill();
    const spots = [];
    for (let n = 0; n < 1700; n++) {
      const a = r() * 2 * PI,
        d = Math.sqrt(r());
      spots.push([a, d, radius(a) * (1.02 + 0.1 * r())]);
    }
    spots.sort((p, q) => p[1] - q[1]);
    for (const [a, d, R] of spots)
      leaf(cx + Math.cos(a) * d * R, cy + Math.sin(a) * d * R, a + (r() - 0.5) * 1.6, pick([15, 24]), kinds.clump, pick([84, 100]), 22 + 18 * d + (r() - 0.5) * 9, r() < 0.04);
  });
  // Fine grain and the shade deep in each spray, painted only over leaves.
  const grain = document.createElement('canvas');
  grain.width = grain.height = 96;
  const g = grain.getContext('2d');
  for (let y = 0; y < 96; y += 2)
    for (let x = 0; x < 96; x += 2) {
      const v = r();
      g.fillStyle = v < 0.5 ? 'rgba(0,10,0,' + (0.22 * (0.5 - v)).toFixed(3) + ')' : 'rgba(255,255,220,' + (0.16 * (v - 0.5)).toFixed(3) + ')';
      g.fillRect(x, y, 2, 2);
    }
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = c.createPattern(grain, 'repeat');
  c.fillRect(0, 0, S * 4, S * 2);
  for (const cell of [0, 1, 2, 3, 4]) {
    const x = (cell % 4) * S + S / 2,
      y = Math.floor(cell / 4) * S + S * (cell === 7 ? 0.5 : 0.62),
      shade = c.createRadialGradient(x, y, 0, x, y, S * 0.5);
    shade.addColorStop(0, 'rgba(6,14,4,0.26)');
    shade.addColorStop(0.55, 'rgba(6,14,4,0.09)');
    shade.addColorStop(1, 'rgba(6,14,4,0)');
    c.fillStyle = shade;
    c.fillRect(x - S / 2, y - S * 0.62, S, S);
  }
  c.globalCompositeOperation = 'source-over';
  return canvas;
}

// Upload the sheet with its own mipmaps. Each level keeps the share of opaque
// texels its cell had at full size, so distant crowns do not thin out, and
// clear texels take the colour of nearby leaves, so edges never fringe dark.
function foliageTexture(cut) {
  const canvas = paintFoliage(),
    W = canvas.width,
    H = canvas.height,
    S = W / 4,
    src = canvas.getContext('2d').getImageData(0, 0, W, H).data,
    cells = (w, h, fn) => {
      for (let cell = 0; cell < 8; cell++) fn(cell, ((cell % 4) * w) / 4, ((cell >> 2) * h) / 2, w / 4, h / 2);
    };
  // The mean leaf colour of each cell in linear light, and its coverage.
  const target = [],
    edge = Math.ceil(cut * 255);
  cells(W, H, (cell, x0, y0) => {
    const sum = [0, 0, 0];
    let n = 0,
      hit = 0;
    for (let y = y0; y < y0 + S; y++)
      for (let x = x0, i = (y * W + x0) * 4; x < x0 + S; x++, i += 4)
        if (src[i + 3] >= edge) {
          hit++;
          if (!(x & 3) && !(y & 3)) {
            for (let k = 0; k < 3; k++) sum[k] += (src[i + k] / 255) ** 2.2;
            n++;
          }
        }
    leafMeans[cell] = sum.map((v) => v / Math.max(1, n));
    target[cell] = hit / (S * S);
  });
  // Premultiplied levels below the first, the second read from the bytes.
  const levels = [{ w: W, h: H }];
  let w = W >> 1,
    h = H >> 1,
    P = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      for (const j of [(2 * y * W + 2 * x) * 4, (2 * y * W + 2 * x + 1) * 4, ((2 * y + 1) * W + 2 * x) * 4, ((2 * y + 1) * W + 2 * x + 1) * 4]) {
        const a = src[j + 3] / 255;
        P[o] += (src[j] / 255) * a;
        P[o + 1] += (src[j + 1] / 255) * a;
        P[o + 2] += (src[j + 2] / 255) * a;
        P[o + 3] += a;
      }
      for (let k = 0; k < 4; k++) P[o + k] /= 4;
    }
  levels.push({ P, w, h });
  while (w > 1 || h > 1) {
    const w2 = Math.max(1, w >> 1),
      h2 = Math.max(1, h >> 1),
      Q = new Float32Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++)
      for (let x = 0; x < w2; x++) {
        const x0 = Math.min(w - 1, 2 * x),
          x1 = Math.min(w - 1, 2 * x + 1),
          y0 = Math.min(h - 1, 2 * y) * w,
          y1 = Math.min(h - 1, 2 * y + 1) * w,
          o = (y * w2 + x) * 4;
        for (let k = 0; k < 4; k++)
          Q[o + k] = (P[(y0 + x0) * 4 + k] + P[(y0 + x1) * 4 + k] + P[(y1 + x0) * 4 + k] + P[(y1 + x1) * 4 + k]) / 4;
      }
    levels.push({ P: Q, w: w2, h: h2 });
    P = Q;
    w = w2;
    h = h2;
  }
  // The alpha gain that restores a cell's coverage at a level: walk its
  // alpha histogram down from opaque until the target share is reached.
  const gain = (lv) => {
    const out = [1, 1, 1, 1, 1, 1, 1, 1];
    if (lv.w < 8) return out;
    cells(lv.w, lv.h, (cell, x0, y0, cw, ch) => {
      const hist = new Uint32Array(256);
      for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) hist[Math.min(255, Math.round(lv.P[(y * lv.w + x) * 4 + 3] * 255))]++;
      let want = target[cell] * cw * ch,
        b = 255;
      for (; b > 0 && want > 0; b--) want -= hist[b];
      out[cell] = Math.min(6, Math.max(1, cut / Math.max(1 / 255, (b + 1) / 255)));
    });
    return out;
  };
  // Pull colour into clear texels from coarser levels, then pack bytes.
  const mipmaps = [];
  let F = null,
    up = null;
  for (let k = levels.length - 1; k >= 0; k--) {
    const lv = levels[k],
      { w, h } = lv,
      data = new Uint8Array(w * h * 4),
      G = k ? new Float32Array(w * h * 3) : null,
      scales = k ? gain(lv) : null;
    for (let y = 0; y < h; y++) {
      const row = Math.floor((y * 2) / h) >= 1 ? 4 : 0,
        fy = up ? Math.min(up.h - 1, y >> 1) * up.w : 0;
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          f = up ? (fy + Math.min(up.w - 1, x >> 1)) * 3 : 0;
        if (k) {
          const a = lv.P[i * 4 + 3];
          for (let c = 0; c < 3; c++) {
            const fill = F ? F[f + c] : a ? lv.P[i * 4 + c] / a : 0;
            G[i * 3 + c] = lv.P[i * 4 + c] + (1 - a) * fill;
            data[i * 4 + c] = Math.round(Math.min(1, G[i * 3 + c]) * 255);
          }
          data[i * 4 + 3] = Math.round(Math.min(1, a * scales[row + Math.min(3, Math.floor((x * 4) / w))]) * 255);
        } else {
          const a = src[i * 4 + 3] / 255;
          for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(src[i * 4 + c] * a + (1 - a) * 255 * F[f + c]);
          data[i * 4 + 3] = src[i * 4 + 3];
        }
      }
    }
    F = G;
    up = lv;
    mipmaps[k] = { data, width: w, height: h };
  }
  const texture = new T.DataTexture(mipmaps[0].data, W, H, T.RGBAFormat, T.UnsignedByteType);
  texture.mipmaps = mipmaps;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
// Lambert foliage with four changes: normals keep the outward crown direction
// on both faces of a card; light wraps a little round the crown; sun through
// the leaves glows yellow-green where the crown stands against it (only where
// the shadow map lets the sun reach the leaf); and waxy leaves (camphor most,
// cherry and azalea less) catch a soft sheen on their lighter leaves.
function foliageMaterial() {
  if (materials.foliage) return;
  // Bark takes relief from its own picture: its dark furrows read as
  // hollows where the light grazes the trunk.
  const bark = materials.bark_willow_02;
  if (bark?.map && !bark.bumpMap) {
    bark.bumpMap = bark.map;
    bark.bumpScale = 3;
    bark.needsUpdate = true;
  }
  const m = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map: foliageTexture(0.5),
    alphaTest: 0.5,
    alphaToCoverage: true,
  });
  m.shadowSide = T.DoubleSide;
  materials.foliage = m;
  if (typeof lightShader === 'function') lightShader(m, 'foliage');
  const street = m.onBeforeCompile;
  // The mean brightness of each cell's leaves, for leafTurn below.
  const leafMean = { value: leafMeans.map((c) => Math.max(0.01, 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2])) };
  m.onBeforeCompile = (shader) => {
    street?.(shader);
    shader.uniforms.leafMean = leafMean;
    shader.fragmentShader = 'uniform float leafMean[8];\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <alphatest_fragment>',
        `{
    // A card seen edge on smears its leaves into streaks: it thins out as it
    // turns away, and the clump's other cards, set at other angles, fill in.
    vec3 across = cross(dFdx(vViewPosition), dFdy(vViewPosition));
    float span = length(across);
    float edgeOn = span > 0. ? abs(dot(across / span, normalize(vViewPosition))) : 1.;
    diffuseColor.a *= smoothstep(.16, .5, edgeOn);
    }
    #include <alphatest_fragment>`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
    #if NUM_HEMI_LIGHTS > 0
    {
    // Skylight through the leaves: seen from below against the sky a leaf
    // glows yellow-green, most where the crown is thin, at its sides and top.
    vec3 skyUp = hemisphereLights[ 0 ].direction;
    float looking = saturate( dot( - geometryViewDir, skyUp ) ), open = .4 + .6 * saturate( .5 + dot( geometryNormal, skyUp ) );
    reflectedLight.indirectDiffuse += hemisphereLights[ 0 ].skyColor * BRDF_Lambert( material.diffuseColor * vec3( 1.05, 1.4, .5 ) ) * ( .1 + .8 * looking ) * open;
    }
    #endif`,
      )
      .replace(
        '#include <lights_lambert_fragment>',
        `#include <lights_lambert_fragment>
    {
    // Sheen by species, from the cell the texel lies in, on the brighter leaves.
    vec2 cell = floor(vMapUv * vec2(4., 2.));
    float gloss = cell.y < .5 ? (cell.x > 2.5 ? 1. : cell.x > 1.5 ? .55 : .25) : (cell.x > .5 && cell.x < 1.5 ? .6 : .15);
    float bright = dot(diffuseColor.rgb, vec3(.3, .6, .1)) / max(.02, dot(vColor, vec3(.3, .6, .1)));
    material.specularStrength = gloss * smoothstep(.05, .2, bright);
    // How much brighter or darker this leaf is painted than its clump, which
    // stands for how squarely it is turned to the light.
    leafTurn = clamp(dot(sampledDiffuseColor.rgb, vec3(.3, .6, .1)) / leafMean[int(cell.x + 4. * cell.y)] - 1., -.6, .8);
    }`,
      )
      .replace(
        '#include <lights_lambert_pars_fragment>',
        'float leafTurn = 0.;\n' + T.ShaderChunk.lights_lambert_pars_fragment.replace(
          'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
          `float facing = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( ( facing + .3 ) / 1.3 ) * ( 1. + .7 * leafTurn );
	// Through the leaves: strongest looking into the sun, on the far side of the crown.
	float into = saturate( dot( - geometryViewDir, directLight.direction ) );
	float behind = ( .2 * into + .8 * into * into * into * into ) * ( .3 + .7 * saturate( .2 - facing ) );
	reflectedLight.directDiffuse += directLight.color * behind * .5 * BRDF_Lambert( material.diffuseColor * vec3( 1.1, 1.45, .45 ) );
	float sheen = pow( saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) ), 14. );
	reflectedLight.directDiffuse += directLight.color * sheen * material.specularStrength * .035;`,
        ),
      );
  };
  m.customProgramCacheKey = () => 'foliage';
}
