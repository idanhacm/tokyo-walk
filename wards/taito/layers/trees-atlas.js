// One painted foliage sheet serves every tree, hedge and tuft, so each loaded
// sector draws all its leaves in a single call. Eight 512 px cells hold a leafy
// spray per species, a clipped azalea face, a ground-cover tuft and a dense
// leaf clump that distant crowns and crown interiors share. Each spray's twig
// enters at the bottom centre. A spray card spans about 1.3 m, so a texel is
// some 2.5 mm and a zelkova leaf about 20 texels long.
const leafCells = { zelkova: 0, ginkgo: 1, cherry: 2, camphor: 3, pine: 4, azalea: 5, tuft: 6, crown: 7 };
// A second sheet holds what the season needs beside the leaves (trees-season.js):
// a spray of bare twigs per deciduous species, a whole limb's twigs for
// distant bare crowns, and fallen leaves and petals to lay on the ground. A
// card reads it with its texture coordinates moved one sheet to the right
// (u from 1 to 2), so it shares the leaves' material and draw, and the
// shadow pass, which reads only the leaf sheet, finds nothing there.
const twigCells = { zelkova: 8, ginkgo: 9, cherry: 10, broom: 11, ginkgoFallen: 12, brownFallen: 13, petals: 14, ginkgoHeap: 15 };
// The mean colour of each cell's leaves (linear, 0 to 1), measured as the sheet
// is painted, so a distant crown can tint the shared clump to its species.
const leafMeans = [];
function paintFoliage() {
  const S = 512,
    canvas = document.createElement('canvas');
  canvas.width = S * 4;
  canvas.height = S * 2;
  let c = canvas.getContext('2d');
  const r = random(9011),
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
  // uses (lightness in steps of 4 %; tones are [hue, saturation] pairs: two
  // greens, a yellowing one and any the season adds) on a small sheet with
  // its shadow, and each leaf is set down with two drawImage calls.
  function stamps(variants, tones, gloss = 0) {
    const sheet = document.createElement('canvas'),
      k = tones.length;
    sheet.width = 14 * 72;
    sheet.height = (variants.length * k + 1) * 72;
    const g = sheet.getContext('2d');
    variants.forEach((v, vi) => {
      g.setTransform(64, 0, 0, 64, vi * 72 + 4, variants.length * k * 72 + 36);
      g.fillStyle = 'rgba(8,16,4,0.3)';
      g.fill(v.shape);
      tones.forEach(([h, sx], hi) => {
        for (let li = 0; li < 14; li++) {
          const l = 4 + li * 4;
          g.setTransform(64, 0, 0, 64, li * 72 + 4, (vi * k + hi) * 72 + 36);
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
    return { sheet, k, n: variants.length, mid: (tones[0][0] + tones[1][0]) / 2 };
  }
  // The greens every species has: two hues and one that has begun to yellow.
  const greens = (hue, sat, fan) => [[hue[0], sat], [hue[1], sat], [hue[0] - (fan ? 12 : 22), sat + 8]];
  // The tones a deciduous species adds through the year (indices 3 to 6):
  // fresh spring green, two autumn colours and dry brown, with the lightness
  // each takes over the green's.
  const seasonTones = {
    zelkova: [[72, 58, 11], [22, 64, 3], [34, 66, 8], [24, 34, -5]],
    ginkgo: [[74, 62, 13], [50, 90, 15], [62, 72, 9], [42, 58, 6]],
    cherry: [[28, 42, 3], [6, 62, 2], [24, 74, 8], [18, 38, -4]],
  };
  const seasonNeeds = typeof seasonSpecies === 'object' && (seasonTwigs || Object.values(seasonSpecies).some((st) => st.turn > 0 || st.fresh > 0)),
    tonesOf = (name, hue, sat, fan) => greens(hue, sat, fan).concat(seasonNeeds && seasonTones[name] ? seasonTones[name].map(([h, s]) => [h, s]) : []);
  // Today's share of each tone among a species' leaves: dry brown, the two
  // autumn colours (the second while turning) and fresh green.
  function seasonMix(name) {
    const st = typeof seasonSpecies === 'object' && seasonSpecies[name];
    if (!st) return null;
    const dry = Math.min(1, Math.max(0, st.turn - 1)),
      col = Math.min(1, st.turn) - dry,
      green = Math.max(0, 1 - col - dry),
      t = seasonTones[name],
      mix = [];
    let p = 0;
    for (const [w, i] of [[dry, 6], [col * col, 4], [col * (1 - col), 5], [green * st.fresh, 3]])
      if (w > 0.001) mix.push([(p += w), i, t[i - 3][2]]);
    return mix.length ? mix : null;
  }
  const kinds = {
    zelkova: stamps([blade(0.2, 0.36, 8, 5, 0.1), blade(0.18, 0.4, 9, 5, -0.12), blade(0.22, 0.34, 7, 4, 0.05)], tonesOf('zelkova', [80, 96], 44)),
    cherry: stamps([blade(0.25, 0.58, 11, 6, 0.08), blade(0.22, 0.62, 12, 6, -0.1), blade(0.27, 0.55, 10, 5, 0)], tonesOf('cherry', [88, 104], 37)),
    camphor: stamps([blade(0.23, 0.5, 0, 3, 0.06), blade(0.2, 0.46, 0, 3, -0.08), blade(0.25, 0.52, 0, 3, 0)], greens([76, 90], 48), 1),
    ginkgo: stamps([fan(true), fan(false), fan(true)], tonesOf('ginkgo', [70, 84], 54, true)),
    azalea: stamps([blade(0.27, 0.5, 0, 0, 0.05), blade(0.23, 0.45, 0, 0, -0.05), blade(0.3, 0.55, 0, 0, 0)], greens([94, 112], 37), 0.5),
    clump: stamps([blade(0.27, 0.5, 0, 0, 0.05), blade(0.23, 0.45, 0, 0, -0.05), blade(0.3, 0.55, 0, 0, 0)], greens([84, 100], 34)),
  };
  // A leaf len texels long from its stalk at (x, y), in the nearest painted
  // tone. Leaves wait in a queue: flush() lays the queue's shadows over what
  // is already painted, then the leaves themselves.
  const queue = [];
  function leaf(x, y, angle, len, st, h, l, yellow = false, hi = -1) {
    const k = len / 64,
      flip = r() < 0.5 ? 1 : -1;
    queue.push([
      st,
      Math.floor(r() * st.n),
      hi >= 0 ? hi : yellow ? 2 : h < st.mid ? 0 : 1,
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
        c.drawImage(st.sheet, v * 72, st.n * st.k * 72, 72, 72, -4, -36, 72, 72);
      }
    c.globalCompositeOperation = 'source-over';
    for (const [st, v, hi, li, cos, sin, flip, x, y] of queue) {
      c.setTransform(cos, sin, -sin * flip, cos * flip, x, y);
      c.drawImage(st.sheet, li * 72, (v * st.k + hi) * 72, 72, 72, -4, -36, 72, 72);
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
  // In a season of change a share of the leaves takes the season's tones
  // (o.mix: running shares, the tone and the lightness it adds).
  const tone = (o, rim, front) => {
    const yellow = r() < (o.yellow || 0.05),
      h = pick(o.hue);
    let l = pick(o.light) - (front ? 0 : 8) - (1 - rim) * 9 + (yellow ? 6 : 0),
      hi = -1;
    if (o.mix) {
      const u = r();
      for (const [p, i, dl] of o.mix)
        if (u < p) {
          hi = i;
          l += dl;
          break;
        }
    }
    return [h, l, yellow, hi];
  };
  // Cherry blossom: five-petalled flowers 3 cm across, pale pink to white,
  // drawn once in three tones and set down in clusters of three to five.
  const flowers = (() => {
    const sheet = document.createElement('canvas');
    sheet.width = 3 * 32;
    sheet.height = 32;
    const g = sheet.getContext('2d');
    [[350, 38, 95], [346, 48, 91], [342, 52, 86]].forEach(([h, s, l], i) => {
      const x = i * 32 + 16;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 2 * PI - PI / 2;
        g.fillStyle = hsl(h, s, l - 3 * (k % 2));
        g.beginPath();
        g.ellipse(x + Math.cos(a) * 6.5, 16 + Math.sin(a) * 6.5, 6, 4.8, a, 0, 2 * PI);
        g.fill();
      }
      g.fillStyle = hsl(h - 6, s + 15, l - 22);
      g.beginPath();
      g.arc(x, 16, 2.6, 0, 2 * PI);
      g.fill();
      g.fillStyle = hsl(50, 60, 62, 0.8);
      for (let k = 0; k < 6; k++) g.fillRect(x + Math.cos(k) * 3.2 - 0.6, 16 + Math.sin(k) * 3.2 - 0.6, 1.3, 1.3);
    });
    return sheet;
  })();
  function blossom(x, y, size) {
    const n = 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const a = r() * 2 * PI,
        d = size * (0.2 + 0.5 * r()),
        s = size * (0.75 + 0.35 * r()),
        fx = x + Math.cos(a) * d,
        fy = y + Math.sin(a) * d;
      c.globalAlpha = 0.35;
      c.fillStyle = '#3a2a2c';
      c.beginPath();
      c.arc(fx + 1.2, fy + 1.6, s * 0.42, 0, 2 * PI);
      c.fill();
      c.globalAlpha = 1;
      c.drawImage(flowers, Math.floor(r() * 3) * 32, 0, 32, 32, fx - s / 2, fy - s / 2, s, s);
    }
  }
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
                  [h, l, yellow, hi] = tone(o, rim, front);
                for (let k = 0; k < n; k++)
                  leaf(x, y, a + (k - (n - 1) / 2) * 0.62 + (r() - 0.5) * 0.4 + (r() < 0.5 ? 0 : PI * 0.15), pick(o.len) * taper * (o.size || 1), kinds.ginkgo, h, l + (r() - 0.5) * 7, yellow, hi);
                continue;
              }
              // Blossom opens on the spurs before the leaves.
              if (o.bloom && r() < o.bloom) {
                blossom(x, y, 11 + 4 * r());
                continue;
              }
              const side = Math.floor(d / o.gap) % 2 ? -1 : 1,
                angle = a + side * (o.angle + (r() - 0.5) * 0.7),
                [h, l, yellow, hi] = tone(o, rim, front);
              leaf(x, y, angle, pick(o.len) * taper * (front ? 1 : 1.08) * (o.size || 1), kinds[o.shape], h, l, yellow, hi);
            }
            if (i === path.length - 1) flush();
            // New growth at the tips: smaller, lighter leaves on the outermost twigs.
            if (front && i === path.length - 1 && !(o.mix && r() < o.thin)) {
              const [h, l, , hi] = tone(o, 1, true);
              leaf(x1, y1, a + (r() - 0.5) * 0.4, pick(o.len) * 0.8 * (o.size || 1), kinds[o.shape || 'ginkgo'], h - (o.flush || 0), l + 5 + (o.flush ? 8 : 0), false, hi);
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
  // The deciduous sprays take today's tones and leaf size, and thin as the
  // leaves fall or before they are all out: the painted density (dens, in
  // trees-season.js) and the share of cards in leaf together give a tree its
  // leaves, so a crown thins evenly rather than in whole sprays.
  const seasonal = (name, o) => {
    const st = typeof seasonSpecies === 'object' && seasonSpecies[name];
    if (!st || (st.cover >= 0.999 && st.turn <= 0 && st.fresh <= 0)) return o;
    const keep = (1 - o.gaps) * st.dens;
    return Object.assign(o, {
      mix: seasonMix(name),
      gaps: 1 - keep,
      thin: 1 - keep,
      size: st.size,
      bloom: st.bloom > 0 ? st.bloom / (st.bloom + st.leaf) : 0,
    });
  };
  spray(leafCells.zelkova, seasonal('zelkova', {
    shoots: 3, fan: 1.05, reach: 0.84, twigs: 14, side: 0.42, spread: 0.9, curl: 0.05, fork: 0.8, gap: 5.6, len: [12, 19], angle: 0.85, gaps: 0.12,
    shape: 'zelkova', hue: [80, 96], light: [29, 46], bark: '#5d5046',
  }));
  spray(leafCells.ginkgo, seasonal('ginkgo', {
    shoots: 3, fan: 0.8, reach: 0.84, twigs: 10, side: 0.44, spread: 0.95, curl: 0.03, fork: 0.7, gap: 10, len: [24, 34], angle: 1, gaps: 0.1,
    spur: true, hue: [70, 84], light: [34, 52], yellow: 0.03, bark: '#6b6155',
  }));
  spray(leafCells.cherry, seasonal('cherry', {
    shoots: 2, fan: 0.75, reach: 0.82, twigs: 11, side: 0.5, spread: 1.05, curl: 0.1, fork: 0.7, gap: 10, len: [28, 42], angle: 0.7, gaps: 0.1,
    shape: 'cherry', hue: [88, 104], light: [25, 41], yellow: 0.08, bark: '#4a3a3a',
  }));
  spray(leafCells.camphor, {
    shoots: 3, fan: 0.95, reach: 0.85, twigs: 14, side: 0.45, spread: 0.82, curl: 0.05, fork: 0.85, gap: 7.5, len: [19, 28], angle: 0.8, gaps: 0.06,
    shape: 'camphor', hue: [76, 90], light: [30, 48], gloss: 1, flush: 10, bark: '#58503f',
  });
  // Black pine: a branchlet that forks into shoots, each crowned with a tuft
  // of needles 10 to 15 cm long that fans up and out round a pale winter
  // bud, the older needles darker and lower down the shoot. The tufts stand
  // apart with sky between them, so a pad built of these cards (pineTree in
  // trees-grow.js) has a ragged, tufted outline, and its light tips stand
  // over the darker needles within.
  inCell(leafCells.pine, 6, (ox, oy) => {
    const cx = ox + S / 2,
      tufts = [],
      wood = [];
    // A shoot: a few steps of a twig, bending towards its aim.
    const shoot = (x, y, a, len, aim, steps = 5) => {
      const path = [[x, y, a]];
      for (let i = 0; i < steps; i++) {
        a += (aim - a) * 0.25 + (r() - 0.5) * 0.18;
        x += (Math.cos(a) * len) / steps;
        y += (Math.sin(a) * len) / steps;
        path.push([x, y, a]);
      }
      return path;
    };
    // The branchlet rises from the foot of the card and forks twice; every
    // shoot ends in a tuft, and the longer ones carry a side tuft too.
    const stem = shoot(cx, oy + S - 8, -PI / 2 + (r() - 0.5) * 0.2, S * 0.22, -PI / 2, 4);
    wood.push([stem, 5.5]);
    const [sx, sy] = stem[stem.length - 1];
    tufts.push([sx, sy - 4, -PI / 2 + (r() - 0.5) * 0.3, S * 0.28, 1]);
    for (let k = 0, n = 9; k < n; k++) {
      const f = k / (n - 1) - 0.5,
        from = stem[k % 2 ? 3 : 4],
        a = -PI / 2 + f * 2.9 + (r() - 0.5) * 0.25,
        len = S * (0.22 + 0.12 * r()) * (1 - 0.3 * Math.abs(f)),
        path = shoot(from[0], from[1], a, len, -PI / 2 + f * 1.4);
      wood.push([path, 3.2]);
      const [tx, ty, ta] = path[path.length - 1];
      tufts.push([tx, ty, ta, S * (0.21 + 0.07 * r()), 0.7 + 0.3 * (0.5 - Math.abs(f))]);
      if (len > S * 0.24 || r() < 0.4) {
        const [mx, my, ma] = path[2],
          side = r() < 0.5 ? -1 : 1;
        tufts.push([mx, my, ma + side * (0.6 + 0.4 * r()), S * (0.15 + 0.05 * r()), 0.45]);
      }
    }
    // Shrink the branchlet about its foot until every needle stays inside
    // the cell, so no card shows a cut edge.
    const fx = cx,
      fy = oy + S - 8,
      reach = (x, y, L) => Math.max(Math.abs(x - fx) + L * 1.05, fy - y + L * 1.05),
      k = Math.min(1, (S / 2 - 10) / Math.max(...tufts.map(([x, y, , L]) => Math.max(Math.abs(x - fx) + L, 0))), (S - 18) / Math.max(...tufts.map(([x, y, , L]) => reach(x, y, L))));
    for (const [path] of wood)
      for (const q of path) {
        q[0] = fx + (q[0] - fx) * k;
        q[1] = fy + (q[1] - fy) * k;
      }
    for (const t of tufts) {
      t[0] = fx + (t[0] - fx) * k;
      t[1] = fy + (t[1] - fy) * k;
      t[3] *= k;
    }
    for (const [path, w] of wood) stroke(path, w, '#3b3029');
    // The lower tufts lie behind and in shade, so paint them first and darker.
    tufts.sort((p, q) => q[1] - p[1]);
    const top = Math.min(...tufts.map((t) => t[1])),
      bottom = Math.max(...tufts.map((t) => t[1]));
    for (const [x, y, a, L, k] of tufts) {
      const up = 1 - (y - top) / Math.max(1, bottom - top),
        hue = pick([98, 116]),
        sat = pick([20, 30]),
        lit = 16 + 10 * up + 4 * k;
      // Needles in pairs from the last hand's breadth of the shoot, widest
      // spread at the bud and shorter at the sides of the fan.
      for (let n = 0; n < 96; n++) {
        const off = (r() + r() - 1) * 1.2,
          b = a + off,
          along = r(),
          x0 = x - Math.cos(a) * L * 0.3 * along,
          y0 = y - Math.sin(a) * L * 0.3 * along,
          l = L * (0.62 + 0.38 * r()) * (1 - 0.3 * Math.abs(off)),
          // Needles at the sides of the fan droop a little.
          bend = Math.sign(off) * (0.1 + 0.2 * r()),
          mx = x0 + Math.cos(b - bend) * l * 0.5,
          my = y0 + Math.sin(b - bend) * l * 0.5,
          ex = x0 + Math.cos(b) * l,
          ey = y0 + Math.sin(b) * l + Math.abs(off) * l * 0.12,
          old = along > 0.6;
        c.lineWidth = 1.35;
        c.strokeStyle = hsl(hue + (r() - 0.5) * 10, sat, lit - (old ? 5 : 0) + (r() - 0.5) * 5);
        c.beginPath();
        c.moveTo(x0, y0);
        c.lineTo(mx, my);
        c.stroke();
        // The outer half of a needle catches more light, and the newest are
        // a yellower green.
        const fresh = !old && r() < 0.35 + 0.3 * up;
        c.strokeStyle = hsl(fresh ? hue - 22 : hue - 6, sat + (fresh ? 10 : 4), lit + 8 + (fresh ? 7 : 0) + (r() - 0.5) * 6);
        c.beginPath();
        c.moveTo(mx, my);
        c.lineTo(ex, ey);
        c.stroke();
      }
      // The winter bud: a pale, scaly candle standing in the tuft.
      const bl = L * (0.14 + 0.08 * r());
      c.lineCap = 'round';
      c.lineWidth = 3;
      c.strokeStyle = hsl(32, 14, 44 + 10 * up);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * bl, y + Math.sin(a) * bl);
      c.stroke();
      c.lineWidth = 1.6;
      c.strokeStyle = hsl(36, 12, 66 + 8 * up);
      c.beginPath();
      c.moveTo(x + Math.cos(a) * bl * 0.3, y + Math.sin(a) * bl * 0.3);
      c.lineTo(x + Math.cos(a) * bl * 0.95, y + Math.sin(a) * bl * 0.95);
      c.stroke();
    }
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
  if (typeof seasonTwigs !== 'undefined' && seasonTwigs) canvas.twigs = paintTwigs();
  return canvas;

  // The season's sheet (twigCells): cells of 256 px, a spray card's 1.3 m at
  // 5 mm a texel. Twigs grow in internodes that zig-zag a little, with side
  // twigs at alternate nodes, thinning as they branch.
  function paintTwigs() {
    const S2 = 256,
      sheet = document.createElement('canvas');
    sheet.width = S2 * 4;
    sheet.height = S2 * 2;
    c = sheet.getContext('2d');
    const cellAt = (k, draw) => {
      const ox = (k % 4) * S2,
        oy = ((k >> 2) & 1) * S2;
      c.save();
      c.beginPath();
      c.rect(ox + 3, oy + 3, S2 - 6, S2 - 6);
      c.clip();
      draw(ox, oy);
      flush();
      c.restore();
      c.setTransform(1, 0, 0, 1, 0, 0);
    };
    function grow(o, x, y, a, len, w, depth, paths, knots) {
      const path = [[x, y]],
        seg = len / o.nodes;
      for (let i = 0; i < o.nodes; i++) {
        const side = i % 2 ? 1 : -1;
        a += side * o.zig + (r() - 0.5) * o.wobble;
        // Shoots turn up towards the light, and spreading ones out level.
        a += (o.aim - a) * o.rise;
        x += Math.cos(a) * seg;
        y += Math.sin(a) * seg;
        path.push([x, y]);
        const t = (i + 1) / o.nodes;
        if (depth > 0 && i < o.nodes - 1 && r() < o.branch * (1 - 0.25 * t))
          grow(o, x, y, a + side * (o.spread + (r() - 0.5) * 0.4), len * o.shrink * (1 - 0.35 * t), w * 0.64, depth - 1, paths, knots);
        if (o.knot && r() < o.knot * (depth < 2 ? 1 : 0.4)) knots.push([x, y, a + side * (0.8 + 0.6 * r()), depth]);
      }
      paths.push([path, w]);
    }
    // Bark from the base of each twig, lighter and warmer to its tip.
    function draw(paths, bark, tip) {
      paths.sort((p, q) => q[1] - p[1]);
      c.lineCap = 'round';
      for (const [path, w] of paths)
        for (let i = 1; i < path.length; i++) {
          const t = i / path.length;
          c.lineWidth = Math.max(1.15, w * (1 - 0.55 * t));
          c.strokeStyle = w < 1.6 && t > 0.5 ? tip : bark;
          c.beginPath();
          c.moveTo(path[i - 1][0], path[i - 1][1]);
          c.lineTo(path[i][0], path[i][1]);
          c.stroke();
        }
    }
    const twigSpray = (cell, o) =>
      cellAt(cell, (ox, oy) => {
        const paths = [],
          knots = [];
        for (let m = 0; m < o.shoots; m++) {
          const f = o.shoots > 1 ? m / (o.shoots - 1) - 0.5 : 0;
          grow(o, ox + S2 / 2 + f * 10, oy + S2 - 5, -PI / 2 + f * o.fan + (r() - 0.5) * 0.2, S2 * o.reach * (1 - 0.3 * Math.abs(f)), o.width, o.depth, paths, knots);
        }
        // Shrink the spray about its foot until it fits the cell, so no card
        // shows a cut edge.
        const bx = ox + S2 / 2,
          by = oy + S2 - 5;
        let k = 1;
        for (const [path] of paths)
          for (const [x, y] of path) k = Math.min(k, (S2 / 2 - 9) / Math.max(1, Math.abs(x - bx)), (S2 - 16) / Math.max(1, by - y));
        for (const [path] of paths)
          for (const p of path) {
            p[0] = bx + (p[0] - bx) * k;
            p[1] = by + (p[1] - by) * k;
          }
        for (const q of knots) {
          q[0] = bx + (q[0] - bx) * k;
          q[1] = by + (q[1] - by) * k;
        }
        draw(paths, o.bark, o.tip);
        // The last leaves of the year hang on, one here and there at a
        // twig's end: dry brown on the zelkova, yellow on the ginkgo.
        const st = o.last && typeof seasonSpecies === 'object' && seasonSpecies[o.last],
          last = st && st.cover < 0.45 ? Math.round(5 * Math.min(1, st.cover / 0.04)) : 0;
        const ends = paths.filter(([, w]) => w < 1.6);
        for (let k = 0; k < last && ends.length; k++) {
          const [path] = ends[Math.floor(r() * ends.length)],
            [x, y] = path[path.length - 1];
          leaf(x, y, PI / 2 + (r() - 0.5) * 1.4, (o.last === 'ginkgo' ? 16 : 13) + 6 * r(), kinds[o.last], 0, 24 + 16 * r(), false, o.last === 'ginkgo' ? (r() < 0.7 ? 4 : 6) : r() < 0.85 ? 6 : 5);
        }
        // Ginkgo spurs: short, thick and knobbed; cherry flower buds in clusters.
        for (const [x, y, a, depth] of knots) {
          if (o.spur) {
            const l = 3 + 3 * r();
            c.strokeStyle = o.tip;
            c.lineWidth = 2.4;
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
            c.stroke();
            c.fillStyle = o.bark;
            c.beginPath();
            c.arc(x + Math.cos(a) * l, y + Math.sin(a) * l, 1.6, 0, 2 * PI);
            c.fill();
          } else if (depth < 2) {
            c.fillStyle = o.bud;
            for (let k = 0, n = 1 + Math.floor(r() * 3); k < n; k++) {
              const b = a + (k - (n - 1) / 2) * 0.5;
              c.beginPath();
              c.ellipse(x + Math.cos(b) * 2.6, y + Math.sin(b) * 2.6, 1.7, 1.15, b, 0, 2 * PI);
              c.fill();
            }
          }
        }
      });
    // Painted light and neutral: each species tints its twigs with its bark.
    // Zelkova: a broom of fine, many-times-forked twigs all reaching up.
    twigSpray(twigCells.zelkova, {
      shoots: 3, fan: 0.6, reach: 0.5, width: 2.8, depth: 3, nodes: 6, zig: 0.17, wobble: 0.22, aim: -PI / 2, rise: 0.12, branch: 0.72, spread: 0.44, shrink: 0.66,
      bark: '#97918b', tip: '#a39a94', last: 'zelkova',
    });
    // Ginkgo: few stiff shoots angled up, studded with short spurs.
    twigSpray(twigCells.ginkgo, {
      shoots: 3, fan: 0.8, reach: 0.62, width: 3.4, depth: 3, nodes: 6, zig: 0.04, wobble: 0.07, aim: -PI / 2, rise: 0.05, branch: 0.45, spread: 0.72, shrink: 0.62, knot: 0.75, spur: true,
      bark: '#97918b', tip: '#aaa298', last: 'ginkgo',
    });
    // Cherry: spreading, dark twigs with clusters of flower buds on spurs.
    twigSpray(twigCells.cherry, {
      shoots: 3, fan: 1.2, reach: 0.52, width: 3.2, depth: 4, nodes: 5, zig: 0.1, wobble: 0.24, aim: -PI / 2, rise: 0.03, branch: 0.66, spread: 0.78, shrink: 0.64, knot: 0.4,
      bark: '#8f8686', tip: '#9a8c8a', bud: '#7a5a56',
    });
    // A whole limb's twigs for distant bare crowns, finer towards the rim.
    // Its strokes are fine, so from afar a bare crown is a light haze that the
    // sky shows through, with its limbs dark within it.
    twigSpray(twigCells.broom, {
      shoots: 4, fan: 1.05, reach: 0.5, width: 2.8, depth: 4, nodes: 6, zig: 0.14, wobble: 0.25, aim: -PI / 2, rise: 0.08, branch: 0.7, spread: 0.46, shrink: 0.66,
      bark: '#8a847e', tip: '#a39b93',
    });
    // Fallen leaves, lying flat: a drift of ginkgo, browns of zelkova and
    // cherry, cherry petals, and a dense heap of ginkgo swept to a kerb.
    const scatter = (cell, n, spread, put) =>
      cellAt(cell, (ox, oy) => {
        for (let i = 0; i < n; i++) {
          // Denser in the middle, with a ragged edge.
          const a = r() * 2 * PI,
            d = spread * Math.sqrt(-2 * Math.log(1 - 0.999 * r())) * (0.8 + 0.3 * Math.sin(a * 3 + 1)),
            x = ox + S2 / 2 + Math.cos(a) * d * S2,
            y = oy + S2 / 2 + Math.sin(a) * d * S2;
          if (Math.abs(x - ox - S2 / 2) > S2 / 2 - 22 || Math.abs(y - oy - S2 / 2) > S2 / 2 - 22) continue;
          put(x, y, r() * 2 * PI);
        }
      });
    scatter(twigCells.ginkgoFallen, 170, 0.2, (x, y, a) => {
      const u = r();
      leaf(x, y, a, 22 + 9 * r(), kinds.ginkgo, 0, 40 + 16 * r() - (u > 0.9 ? 14 : 0), false, u < 0.62 ? 4 : u < 0.8 ? 5 : 6);
    });
    // Leaves dry on the ground as on the tree: by December nearly all are
    // brown, and the red and amber ones a few among them (a drift of mostly
    // red leaves read as stains on the pavement).
    const dried = typeof seasonSpecies === 'object' ? Math.min(1, Math.max(0, (seasonSpecies.zelkova?.turn ?? 2) - 1)) : 1;
    scatter(twigCells.brownFallen, 210, 0.21, (x, y, a) => {
      const u = r(),
        cherry = r() < 0.35;
      leaf(x, y, a, (cherry ? 20 : 14) + 7 * r(), cherry ? kinds.cherry : kinds.zelkova, 0, 22 + 20 * r(), false, u < 0.55 + 0.4 * dried ? 6 : u < 0.8 + 0.17 * dried ? 4 : 5);
    });
    scatter(twigCells.petals, 520, 0.22, (x, y, a) => {
      c.fillStyle = hsl(342 + 8 * r(), 45 + 20 * r(), 84 + 10 * r());
      c.beginPath();
      c.ellipse(x, y, 2.2 + r(), 1.5 + 0.6 * r(), a, 0, 2 * PI);
      c.fill();
    });
    scatter(twigCells.ginkgoHeap, 430, 0.15, (x, y, a) => {
      const u = r();
      leaf(x, y, a, 20 + 8 * r(), kinds.ginkgo, 0, 36 + 18 * r() - (u > 0.85 ? 12 : 0), false, u < 0.6 ? 4 : u < 0.75 ? 5 : 6);
    });
    return sheet;
  }
}

// Upload the sheet with its own mipmaps. Each level keeps the share of opaque
// texels its cell had at full size, so distant crowns do not thin out, and
// clear texels take the colour of nearby leaves, so edges never fringe dark.
function foliageTexture(cut) {
  const canvas = paintFoliage();
  if (canvas.twigs) twigTexture = coverageTexture(canvas.twigs, cut, []);
  return coverageTexture(canvas, cut, leafMeans);
}
// The twig sheet's texture once painted (seasons with bare or part-bare trees).
let twigTexture = null;
function coverageTexture(canvas, cut, means) {
  const W = canvas.width,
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
    means[cell] = sum.map((v) => v / Math.max(1, n));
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
// The crowns' inner masses (crownLobe in trees-grow.js) are opaque and lit
// the same way, with less light through them: their material is made before
// the leaves', so they draw first, and a leaf card behind one is never shaded.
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
  const map = foliageTexture(0.5),
    core = new T.MeshLambertMaterial({ vertexColors: true, map });
  materials.crown = core;
  const m = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map,
    alphaTest: 0.5,
    alphaToCoverage: true,
  });
  m.shadowSide = T.DoubleSide;
  materials.foliage = m;
  // The mean brightness of each cell's leaves, for leafTurn below.
  const leafMean = { value: leafMeans.map((c) => Math.max(0.01, 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2])) };
  // The twig sheet, or a clear texel when no tree needs it today.
  if (!twigTexture) {
    twigTexture = new T.DataTexture(new Uint8Array(4), 1, 1);
    twigTexture.needsUpdate = true;
  }
  const twigMap = { value: twigTexture };
  for (const [mat, key] of [
    [core, 'crown'],
    [m, 'foliage'],
  ]) {
    if (typeof lightShader === 'function') lightShader(mat, key);
    const street = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader) => {
      street?.(shader);
      shader.uniforms.leafMean = leafMean;
      shader.uniforms.twigMap = twigMap;
      foliageShader(shader, key === 'crown');
    };
    mat.customProgramCacheKey = () => key;
  }
}
function foliageShader(shader, core) {
  shader.fragmentShader = 'uniform float leafMean[8];uniform sampler2D twigMap;\n' + shader.fragmentShader;
  if (!core)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `// Cards one sheet to the right read the season's twigs and fallen leaves.
    float leafLit = step(vMapUv.x, 1.);
    vec2 leafDx = dFdx(vMapUv), leafDy = dFdy(vMapUv);
    // One read: a card lies on one sheet or the other.
    vec4 sampledDiffuseColor;
    if (leafLit > .5) sampledDiffuseColor = textureGrad(map, vMapUv, leafDx, leafDy);
    else sampledDiffuseColor = textureGrad(twigMap, vMapUv - vec2(1., 0.), leafDx, leafDy);
    diffuseColor *= sampledDiffuseColor;`,
      )
      .replace(
        '#include <alphatest_fragment>',
        `if (leafLit > .5 || vMapUv.y < .5) {
    // A card seen edge on smears its leaves into streaks: it thins out as it
    // turns away, and the clump's other cards, set at other angles, fill in.
    // Leaves lying on the ground (the twig sheet's lower row) stay whole.
    vec3 across = cross(dFdx(vViewPosition), dFdy(vViewPosition));
    float span = length(across);
    float edgeOn = span > 0. ? abs(dot(across / span, normalize(vViewPosition))) : 1.;
    diffuseColor.a *= smoothstep(.16, .5, edgeOn);
    // A bare limb's broom stands for its twigs only from afar; close by, the
    // twig sprays and branches show instead.
    // From afar it is a thin haze the sky shows through, not a mass.
    if (leafLit < .5 && vMapUv.x > 1.75) diffuseColor.a *= smoothstep(10., 24., length(vViewPosition)) * .72;
    }
    #include <alphatest_fragment>`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
      );
  else
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `const float leafLit = 1.;
    vec4 sampledDiffuseColor = texture2D(map, vMapUv);
    diffuseColor *= sampledDiffuseColor;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
    #if NUM_HEMI_LIGHTS > 0
    {
    // Skylight through the leaves: seen from below against the sky a leaf
    // glows yellow-green, most where the crown is thin, at its sides and top.
    vec3 skyUp = hemisphereLights[ 0 ].direction;
    float looking = saturate( dot( - geometryViewDir, skyUp ) ), open = .4 + .6 * saturate( .5 + dot( geometryNormal, skyUp ) );
    reflectedLight.indirectDiffuse += hemisphereLights[ 0 ].skyColor * BRDF_Lambert( material.diffuseColor * vec3( 1.05, 1.4, .5 ) ) * ( .1 + .8 * looking ) * open * leafLit * ${core ? '.35' : '1.'};
    }
    #endif`,
    )
    .replace(
      '#include <lights_lambert_fragment>',
      `#include <lights_lambert_fragment>
    {
    // Sheen by species, from the cell the texel lies in, on the brighter leaves.
    vec2 cell = floor(vec2(vMapUv.x - 1. + leafLit, vMapUv.y) * vec2(4., 2.));
    float gloss = leafLit * (cell.y < .5 ? (cell.x > 2.5 ? 1. : cell.x > 1.5 ? .55 : .25) : (cell.x > .5 && cell.x < 1.5 ? .6 : .15));
    float bright = dot(diffuseColor.rgb, vec3(.3, .6, .1)) / max(.02, dot(vColor, vec3(.3, .6, .1)));
    material.specularStrength = gloss * smoothstep(.05, .2, bright)${core ? ' * .5' : ''};
    // How much brighter or darker this leaf is painted than its clump, which
    // stands for how squarely it is turned to the light. Bark and leaves on
    // the ground take no light through them; the inner crown little.
    leafTurn = leafLit * clamp(dot(sampledDiffuseColor.rgb, vec3(.3, .6, .1)) / leafMean[int(clamp(cell.x + 4. * cell.y, 0., 7.))] - 1., -.6, .8);
    leafThrough = leafLit${core ? ' * .4' : ''};
    }`,
    )
    .replace(
      '#include <lights_lambert_pars_fragment>',
      'float leafTurn = 0., leafThrough = 1.;\n' + T.ShaderChunk.lights_lambert_pars_fragment.replace(
        'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
        `float facing = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( ( facing + .3 ) / 1.3 ) * ( 1. + .7 * leafTurn );
	// Through the leaves: strongest looking into the sun, on the far side of the crown.
	float into = saturate( dot( - geometryViewDir, directLight.direction ) );
	float behind = ( .2 * into + .8 * into * into * into * into ) * ( .3 + .7 * saturate( .2 - facing ) );
	reflectedLight.directDiffuse += directLight.color * behind * .5 * leafThrough * BRDF_Lambert( material.diffuseColor * vec3( 1.1, 1.45, .45 ) );
	float sheen = pow( saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) ), 14. );
	reflectedLight.directDiffuse += directLight.color * sheen * material.specularStrength * .035;`,
      ),
    );
}
