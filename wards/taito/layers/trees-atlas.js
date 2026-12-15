// One painted foliage sheet serves every tree, hedge and tuft, so each loaded
// sector draws all its leaves in a single call. Eight 512 px cells hold a leafy
// spray per species, a clipped azalea face, a ground-cover tuft and a dense
// crown mass for distant trees. Each spray's twig enters at the bottom centre.
const leafCells = { zelkova: 0, ginkgo: 1, cherry: 2, camphor: 3, pine: 4, azalea: 5, tuft: 6, crown: 7 };
function paintFoliage() {
  const S = 512,
    canvas = document.createElement('canvas');
  canvas.width = S * 4;
  canvas.height = S * 2;
  const c = canvas.getContext('2d'),
    r = random(9011),
    pick = ([a, b]) => a + (b - a) * r(),
    hsl = (h, s, l, a = 1) => 'hsla(' + h.toFixed(1) + ',' + s.toFixed(1) + '%,' + l.toFixed(1) + '%,' + a + ')';
  // A leaf points along +x from its stalk at the origin.
  function leaf(x, y, angle, len, wid, shape, h, s, l) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = hsl(h, s, l);
    c.beginPath();
    if (shape === 'fan') {
      // Ginkgo: a long stalk, then a notched fan with a wavy rim.
      c.moveTo(0, -0.6);
      c.lineTo(len * 0.42, -0.6);
      c.lineTo(len * 0.42, 0.6);
      c.lineTo(0, 0.6);
      c.fill();
      c.beginPath();
      c.moveTo(len * 0.4, 0);
      for (let i = 0; i <= 10; i++) {
        const a = -0.95 + (1.9 * i) / 10,
          notch = Math.abs(i - 5) < 1 ? 0.72 : 1,
          R = len * 0.6 * notch * (0.94 + 0.06 * Math.sin(i * 2.7));
        c.lineTo(len * 0.4 + Math.cos(a) * R, Math.sin(a) * R * (wid / len) * 1.9);
      }
      c.closePath();
    } else {
      const tip = shape === 'oval' ? 0.66 : 0.75;
      c.moveTo(0, 0);
      c.bezierCurveTo(len * 0.22, -wid * 1.05, len * tip, -wid * 0.92, len, 0);
      c.bezierCurveTo(len * tip, wid * 0.92, len * 0.22, wid * 1.05, 0, 0);
    }
    c.fill();
    if (len > 11 && shape !== 'fan') {
      // Sunlit upper half and a pale midrib.
      c.fillStyle = hsl(h - 4, s, Math.min(78, l + 9), 0.42);
      c.beginPath();
      c.moveTo(len * 0.08, 0);
      c.bezierCurveTo(len * 0.25, -wid * 0.95, len * 0.7, -wid * 0.8, len * 0.97, 0);
      c.closePath();
      c.fill();
      c.strokeStyle = hsl(h - 10, s * 0.7, Math.min(82, l + 16), 0.55);
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(len * 0.05, 0);
      c.lineTo(len * 0.9, 0);
      c.stroke();
    }
    c.restore();
  }
  function twigPath(x, y, angle, length, steps, bend) {
    const path = [[x, y, angle]];
    for (let i = 0; i < steps; i++) {
      angle += bend + (r() - 0.5) * 0.22;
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
      c.lineWidth = Math.max(0.8, width * (1 - (0.75 * i) / path.length));
      c.beginPath();
      c.moveTo(path[i - 1][0], path[i - 1][1]);
      c.lineTo(path[i][0], path[i][1]);
      c.stroke();
    }
  }
  // A spray: a main twig with alternate side twigs, leaves set along each.
  function spray(cell, o) {
    const ox = (cell % 4) * S,
      oy = Math.floor(cell / 4) * S;
    c.save();
    c.beginPath();
    c.rect(ox + 8, oy + 8, S - 16, S - 16);
    c.clip();
    const main = twigPath(ox + S / 2, oy + S - 12, -PI / 2 + (r() - 0.5) * 0.15, S * o.reach, 14, 0),
      twigs = [main];
    for (let k = 0; k < o.twigs; k++) {
      const t = 0.1 + (0.78 * k) / o.twigs + r() * 0.04,
        [x, y, a] = main[Math.floor(t * 14)],
        side = k % 2 ? 1 : -1,
        twig = twigPath(x, y, a + side * (o.spread + r() * 0.35), S * o.side * (1 - 0.55 * t) * (0.75 + 0.35 * r()), 7, -side * o.curl);
      twigs.push(twig);
      // Forked sub-twigs fill the spray out to a rounded outline.
      for (const j of [2, 4])
        if (r() < 0.8) {
          const [u, v, b] = twig[j];
          twigs.push(twigPath(u, v, b - side * (0.7 + r() * 0.4), S * o.side * 0.32 * (1 - 0.5 * t), 4, side * 0.05));
        }
    }
    for (const path of twigs)
      for (const p of path) {
        p[0] = Math.max(ox + 30, Math.min(ox + S - 30, p[0]));
        p[1] = Math.max(oy + 30, p[1]);
      }
    const place = (front) => {
      for (const path of twigs)
        for (let i = 1; i < path.length; i++) {
          const [x0, y0] = path[i - 1],
            [x1, y1, a] = path[i],
            seg = Math.hypot(x1 - x0, y1 - y0);
          for (let d = 0; d < seg; d += o.gap * (front ? 1 : 1.6)) {
            const f = d / seg,
              x = x0 + (x1 - x0) * f,
              y = y0 + (y1 - y0) * f,
              len = pick(o.len) * (front ? 1 : 1.12),
              // Leaves lighten towards the rim of the spray, away from its stem.
              rim = Math.min(1, Math.hypot(x - ox - S / 2, (y - oy - S) * 0.8) / (S * 0.62)),
              l = pick(o.light) - (front ? 0 : 9) - (1 - rim) * 7;
            for (const side of o.pairs ? [-1, 1] : [d % (o.gap * 2) < o.gap ? -1 : 1]) {
              const angle = a + side * (o.angle + (r() - 0.5) * 0.9),
                squash = 0.55 + 0.45 * r();
              if (o.cluster)
                for (let n = 0; n < o.cluster; n++)
                  leaf(x, y, angle + (n - (o.cluster - 1) / 2) * 0.55, len, len * o.ratio, o.shape, pick(o.hue), pick(o.sat), l + (r() - 0.5) * 8);
              else leaf(x, y, angle, len, len * o.ratio * squash, o.shape, pick(o.hue), pick(o.sat), l);
            }
          }
          if (front && i === path.length - 1) leaf(x1, y1, a, pick(o.len), pick(o.len) * o.ratio, o.shape, pick(o.hue), pick(o.sat), pick(o.light) + 4);
        }
    };
    place(false);
    for (const [k, path] of twigs.entries()) stroke(path, k ? 2.2 : 4.2, o.bark);
    place(true);
    c.restore();
  }
  spray(leafCells.zelkova, {
    reach: 0.86, twigs: 11, side: 0.52, spread: 0.85, curl: 0.04, gap: 7.5, len: [15, 24], ratio: 0.36, angle: 0.95,
    shape: 'leaf', hue: [78, 92], sat: [38, 52], light: [30, 46], bark: '#5b4a3c',
  });
  spray(leafCells.ginkgo, {
    reach: 0.84, twigs: 9, side: 0.48, spread: 0.9, curl: 0.02, gap: 15, len: [24, 34], ratio: 0.5, angle: 1.0,
    shape: 'fan', cluster: 3, hue: [72, 84], sat: [46, 60], light: [36, 52], bark: '#6a5e50',
  });
  spray(leafCells.cherry, {
    reach: 0.82, twigs: 9, side: 0.55, spread: 1.0, curl: 0.09, gap: 12, len: [30, 44], ratio: 0.36, angle: 0.75,
    shape: 'leaf', hue: [96, 112], sat: [30, 42], light: [22, 36], bark: '#4a3434',
  });
  spray(leafCells.camphor, {
    reach: 0.85, twigs: 12, side: 0.5, spread: 0.8, curl: 0.05, gap: 9, len: [22, 32], ratio: 0.42, angle: 0.85,
    shape: 'oval', hue: [76, 90], sat: [44, 60], light: [30, 50], bark: '#56503e',
  });
  // Black pine: needle bundles brushed outwards across a flat clipped pad.
  {
    const ox = 0,
      oy = S;
    c.save();
    c.beginPath();
    c.rect(ox + 8, oy + 8, S - 16, S - 16);
    c.clip();
    const tuft = (x, y, angle, len, lift) => {
      for (let n = 0; n < 26; n++) {
        const a = angle + (r() - 0.5) * 1.7,
          l = len * (0.6 + 0.4 * r());
        c.strokeStyle = hsl(pick([100, 122]), pick([24, 36]), pick([14, 26]) + lift);
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 - 3, x + Math.cos(a) * l, y + Math.sin(a) * l);
        c.stroke();
      }
    };
    stroke(twigPath(ox + S / 2, oy + S - 12, -PI / 2, S * 0.7, 10, 0), 5, '#3e342e');
    for (let pass = 0; pass < 3; pass++)
      for (let k = 0; k < 90; k++) {
        const a = -PI / 2 + (r() - 0.5) * 2.6,
          d = Math.sqrt(r()) * S * 0.4,
          x = ox + S / 2 + Math.cos(a) * d * 1.05,
          y = oy + S * 0.54 + Math.sin(a) * d * 0.95;
        tuft(x, y, a + (r() - 0.5) * 0.6, pick([30, 50]), pass * 6 + (1 - d / (S * 0.4)) * -4);
      }
    c.restore();
  }
  // Clipped azalea: opaque below a ragged top rim, tiling left to right.
  {
    const ox = S,
      oy = S;
    c.save();
    c.beginPath();
    c.rect(ox, oy, S, S);
    c.clip();
    c.fillStyle = hsl(104, 34, 13);
    c.fillRect(ox, oy + 70, S, S - 70);
    for (let n = 0; n < 5200; n++) {
      const y = 40 + r() ** 0.8 * (S - 40),
        x = r() * S,
        a = r() * 2 * PI,
        len = pick([11, 19]),
        l = pick([16, 30]) + (y < 120 ? 6 : 0) - (n < 1800 ? 7 : 0);
      for (const dx of [0, -S, S])
        if (x + dx > -24 && x + dx < S + 24) leaf(ox + x + dx, oy + y, a, len, len * 0.42, 'oval', pick([96, 112]), pick([34, 48]), l);
    }
    c.restore();
  }
  // Ophiopogon tuft: arching dark blades from one crown at the bottom centre.
  {
    const ox = 2 * S;
    c.save();
    c.beginPath();
    c.rect(ox + 8, S + 8, S - 16, S - 16);
    c.clip();
    for (let n = 0; n < 70; n++) {
      const a = -PI / 2 + (r() - 0.5) * 2.3,
        len = S * pick([0.45, 0.85]),
        x = ox + S / 2 + (r() - 0.5) * 40,
        y = 2 * S - 10;
      c.strokeStyle = hsl(pick([98, 118]), pick([28, 40]), pick([14, 30]));
      c.lineWidth = pick([3, 5.5]);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, y);
      const ex = x + Math.cos(a) * len,
        ey = y + Math.sin(a) * len * 0.8;
      c.quadraticCurveTo(x + Math.cos(a) * len * 0.3, y - len * 0.7, ex, Math.min(2 * S - 30, ey + len * 0.25 * Math.abs(Math.cos(a))));
      c.stroke();
    }
    c.restore();
  }
  // Dense crown mass for distant trees, neutral so each species tints it.
  {
    const ox = 3 * S + S / 2,
      oy = S + S / 2;
    c.fillStyle = hsl(96, 30, 22);
    c.beginPath();
    c.ellipse(ox, oy, S * 0.33, S * 0.33, 0, 0, 2 * PI);
    c.fill();
    for (let n = 0; n < 2600; n++) {
      const a = r() * 2 * PI,
        d = Math.sqrt(r()),
        R = S * 0.43 * (0.86 + 0.14 * Math.sin(a * 5 + 1.3)),
        x = ox + Math.cos(a) * d * R,
        y = oy + Math.sin(a) * d * R,
        top = (oy - y) / (S * 0.45);
      leaf(x, y, a + (r() - 0.5) * 1.2, pick([16, 26]), 7, 'leaf', pick([86, 100]), pick([30, 42]), 30 + 14 * top + 8 * d - (n < 900 ? 10 : 0));
    }
  }
  return canvas;
}

// Upload the sheet with its own mipmaps. Each level keeps the share of opaque
// texels its cell had at full size, so distant crowns do not thin out, and
// clear texels take the colour of nearby leaves, so edges never fringe dark.
function foliageTexture(cut) {
  const canvas = paintFoliage(),
    W = canvas.width,
    H = canvas.height,
    src = canvas.getContext('2d').getImageData(0, 0, W, H).data,
    levels = [];
  // Premultiplied levels, the first read straight from the canvas.
  let w = W,
    h = H,
    P = new Float32Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const a = src[i * 4 + 3] / 255;
    for (let k = 0; k < 3; k++) P[i * 4 + k] = (src[i * 4 + k] / 255) * a;
    P[i * 4 + 3] = a;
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
  // Coverage of each 4 × 2 cell at full size.
  const cover = (lv, cx, cy, scale) => {
    const cw = lv.w / 4,
      ch = lv.h / 2;
    let n = 0,
      hit = 0;
    for (let y = Math.floor(cy * ch); y < Math.floor((cy + 1) * ch); y++)
      for (let x = Math.floor(cx * cw); x < Math.floor((cx + 1) * cw); x++, n++)
        if (lv.P[(y * lv.w + x) * 4 + 3] * scale >= cut) hit++;
    return n ? hit / n : 0;
  };
  const target = [];
  for (let cell = 0; cell < 8; cell++) target.push(cover(levels[0], cell % 4, cell >> 2, 1));
  // Pull colour into clear texels from coarser levels, then pack bytes.
  const mipmaps = [];
  let F = null;
  for (let k = levels.length - 1; k >= 0; k--) {
    const { P, w, h } = levels[k],
      up = levels[k + 1],
      G = new Float32Array(w * h * 3),
      data = new Uint8Array(w * h * 4),
      scales = [];
    for (let cell = 0; cell < 8; cell++) {
      let s = 1;
      if (k && w >= 8) {
        // Search for the alpha gain that restores this cell's coverage.
        let lo = 1,
          hi = 6;
        for (let j = 0; j < 12; j++) {
          s = (lo + hi) / 2;
          if (cover(levels[k], cell % 4, cell >> 2, s) < target[cell]) lo = s;
          else hi = s;
        }
      }
      scales.push(s);
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          a = P[i * 4 + 3],
          cell = Math.min(3, Math.floor((x * 4) / w)) + (Math.floor((y * 2) / h) >= 1 ? 4 : 0);
        for (let c = 0; c < 3; c++) {
          const fill = F ? F[(Math.min(up.h - 1, y >> 1) * up.w + Math.min(up.w - 1, x >> 1)) * 3 + c] : a ? P[i * 4 + c] / a : 0;
          G[i * 3 + c] = P[i * 4 + c] + (1 - a) * fill;
          data[i * 4 + c] = Math.round(Math.min(1, G[i * 3 + c]) * 255);
        }
        data[i * 4 + 3] = Math.round(Math.min(1, a * scales[cell]) * 255);
      }
    F = G;
    levels[k].F = G;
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
// Lambert foliage with three changes: normals keep the outward crown direction
// on both faces of a card, light wraps a little round the crown, and leaves
// glow faintly when the sun is behind them.
function foliageMaterial() {
  if (materials.foliage) return;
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
  m.onBeforeCompile = (shader) => {
    street?.(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
      )
      .replace(
        '#include <lights_lambert_pars_fragment>',
        T.ShaderChunk.lights_lambert_pars_fragment.replace(
          'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
          `float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + .42 ) / 1.42 );
	float behind = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 4. );
	dotNL += .55 * behind;`,
        ),
      );
  };
  m.customProgramCacheKey = () => 'foliage';
}
