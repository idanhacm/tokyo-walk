// Street life: what residents and shops put out in front of them, built to
// be looked at from a metre or two. Pots are turned on a lathe with a rolled
// rim, soil and a saucer, and hold plants of fanned leaf cards painted with
// real leaf outlines (aspidistra, aucuba, fern, pine, pansies, kale, mondo
// grass and the dead stalks every lane has in December); drinks machines
// have a lit display of dummies behind a door frame, buttons, a coin panel,
// a pick-up flap and a dusty plinth; A-boards have frames, hinges and a
// brace; garbage points are bags under a weighted net. Everything painted
// is one sheet and one material ('lifeAtlas', the house atlas's program),
// and the rest is the shared plain and iron materials, so a sector draws
// all of it in a call or two. Lit faces glow from a second sheet at night
// and light the ground through the light field (lifeFixture).
// The ward-wide plan (lifePlan) adds what stands by the kerb by street
// kind: garbage points at lane poles, cyclists' parking strips, post boxes
// and pavement works on main roads. Like the rest of the kerb plan it reads
// only footprints and road data, so it is the same whatever loads first.
const lifeW = 1024,
  lifeH = 1024;
const lifeCells = {
  aspidistra: [0, 0, 256, 256],
  aucuba: [256, 0, 256, 256],
  fern: [512, 0, 256, 256],
  pine: [768, 0, 256, 256],
  pansy: [0, 256, 256, 256],
  kale: [256, 256, 256, 256],
  grass: [512, 256, 256, 256],
  dry: [768, 256, 256, 256],
  vend0: [0, 512, 256, 320],
  vend1: [256, 512, 256, 320],
  vendSide: [512, 512, 128, 320],
  chalk: [640, 512, 128, 192],
  menu: [768, 512, 128, 192],
  poster: [896, 512, 128, 192],
  potSkin: [640, 704, 128, 128],
  soil: [768, 704, 128, 128],
  bag: [896, 704, 128, 128],
  net: [0, 832, 128, 128],
  styro: [128, 832, 128, 64],
  crate: [128, 896, 128, 64],
  card: [256, 832, 128, 64],
  bins: [256, 896, 128, 64],
  bills: [384, 832, 128, 128],
  post: [512, 832, 128, 128],
  arrow: [640, 832, 128, 64],
  stripes: [640, 896, 128, 32],
  stripesRed: [640, 928, 128, 32],
  gomi: [768, 832, 128, 128],
  vendPanel: [0, 960, 256, 64],
  fan: [384, 960, 64, 64],
  works: [896, 832, 128, 128],
  cycle: [448, 960, 64, 64],
};
// Texture coordinates [u0, v0, u1, v1] of a cell, inset against mip bleed;
// v0 is the cell's foot.
function lifeUV(name, g = 2) {
  const [x, y, w, h] = lifeCells[name];
  return [(x + g) / lifeW, 1 - (y + h - g) / lifeH, (x + w - g) / lifeW, 1 - (y + g) / lifeH];
}
// Painters, in cell pixels (y down). lit collects rectangles of the night sheet.
function lifeLeaf(c, x, y, a, len, wid, fill, light, peak = 0.45, teeth = 0) {
  // A blade along angle a from its stalk at (x, y), widest at peak.
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const n = 14,
    k = Math.log(0.5) / Math.log(peak),
    half = (t) => wid * 0.5 * Math.pow(Math.max(0, Math.sin(PI * Math.pow(t, k))), 0.8);
  c.beginPath();
  c.moveTo(0, 0);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    c.lineTo(t * len, -half(t) * (teeth && i % 2 ? 1.12 : 1));
  }
  for (let i = n; i >= 0; i--) c.lineTo((i / n) * len, half(i / n) * (teeth && i % 2 ? 1.12 : 1));
  c.fillStyle = fill;
  c.fill();
  // The half that takes the light, and the midrib.
  c.beginPath();
  c.moveTo(0, 0);
  for (let i = 1; i <= n; i++) c.lineTo((i / n) * len, -half(i / n) * 0.92);
  c.lineTo(len, 0);
  c.closePath();
  c.fillStyle = light;
  c.fill();
  c.strokeStyle = 'rgba(20,30,10,0.35)';
  c.lineWidth = Math.max(0.8, wid * 0.05);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(len * 0.96, 0);
  c.stroke();
  c.restore();
}
function lifeGrain(c, w, h, n, seed, light, dark, size = 2) {
  const r = random(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.5 ? light : dark;
    c.fillRect(r() * w, r() * h, 1 + r() * size, 1 + r() * size);
  }
}
const lifeGreen = (r, l = 0) => 'hsl(' + (88 + r() * 34).toFixed(0) + ',' + (32 + r() * 22).toFixed(0) + '%,' + (23 + l + r() * 13).toFixed(0) + '%)';
const lifePainters = {
  aspidistra(c, w, h, r) {
    // Long dark blades on stalks from the soil, arching out, some tips gone yellow.
    for (let i = 0; i < 15; i++) {
      const a = -PI / 2 + (r() - 0.5) * 1.9,
        len = 130 + r() * 110,
        stalk = len * 0.28,
        sx = w / 2 + Math.cos(a) * stalk,
        sy = h - 4 + Math.sin(a) * stalk;
      c.strokeStyle = '#3d5a2a';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(w / 2 + (r() - 0.5) * 10, h);
      c.lineTo(sx, sy);
      c.stroke();
      const g = lifeGreen(r, -2),
        tip = r() < 0.2;
      lifeLeaf(c, sx, sy, a + (a + PI / 2) * 0.35, len * 0.72, 26 + r() * 14, tip ? '#7d7a36' : g, tip ? '#9a9446' : lifeGreen(r, 6), 0.42);
    }
  },
  aucuba(c, w, h, r) {
    // A stemmed shrub of glossy toothed leaves in pairs, flecked with yellow.
    const stems = [];
    for (let i = 0; i < 6; i++) {
      let x = w / 2 + (r() - 0.5) * 30,
        y = h;
      const lean = (r() - 0.5) * 1.1,
        pts = [[x, y]];
      for (let j = 0; j < 5; j++) {
        x += Math.sin(lean) * 30 + (r() - 0.5) * 10;
        y -= 34 + r() * 10;
        pts.push([x, y]);
      }
      stems.push(pts);
      c.strokeStyle = '#4a5a2c';
      c.lineWidth = 4;
      c.beginPath();
      pts.forEach(([px, py], k) => (k ? c.lineTo(px, py) : c.moveTo(px, py)));
      c.stroke();
    }
    for (const pts of stems)
      for (let j = 1; j < pts.length; j++)
        for (const s of [-1, 1]) {
          const [px, py] = pts[j],
            a = -PI / 2 + s * (0.7 + r() * 0.6);
          lifeLeaf(c, px, py, a, 46 + r() * 26, 26 + r() * 8, lifeGreen(r, -4), lifeGreen(r, 8), 0.5, 1);
          for (let k = 0; k < 5; k++) {
            c.fillStyle = 'rgba(214,196,90,0.8)';
            c.fillRect(px + Math.cos(a) * (10 + r() * 34) + (r() - 0.5) * 8, py + Math.sin(a) * (10 + r() * 34) + (r() - 0.5) * 8, 2, 2);
          }
        }
  },
  fern(c, w, h, r) {
    // Fronds from the crown: a curved stalk with pinnae either side.
    for (let i = 0; i < 11; i++) {
      const a0 = -PI / 2 + (r() - 0.5) * 2.2,
        len = 120 + r() * 110,
        bend = (r() - 0.5) * 0.9 + Math.sign(a0 + PI / 2) * 0.5;
      let x = w / 2,
        y = h - 2,
        a = a0;
      const green = lifeGreen(r, 6),
        light = lifeGreen(r, 14);
      for (let j = 0; j < 22; j++) {
        const step = len / 22,
          nx = x + Math.cos(a) * step,
          ny = y + Math.sin(a) * step;
        c.strokeStyle = '#4b6a30';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(nx, ny);
        c.stroke();
        const p = 14 * Math.sin((PI * (j + 2)) / 24) + 3;
        if (j > 2)
          for (const s of [-1, 1]) lifeLeaf(c, nx, ny, a + s * 1.25, p, 5, green, light, 0.4);
        x = nx;
        y = ny;
        a += (bend / 22) * 1.6;
      }
    }
  },
  pine(c, w, h, r) {
    // A pot pine: a twisting trunk, branches and domed pads of needles.
    c.lineCap = 'round';
    const trunk = [[w / 2, h]];
    let x = w / 2,
      y = h;
    for (let j = 0; j < 6; j++) {
      x += (r() - 0.5) * 34 + (j % 2 ? 12 : -12);
      y -= 28 + r() * 8;
      trunk.push([x, y]);
    }
    c.strokeStyle = '#5a4030';
    trunk.forEach(([px, py], k) => {
      if (!k) return;
      c.lineWidth = 16 - k * 2;
      c.beginPath();
      c.moveTo(...trunk[k - 1]);
      c.lineTo(px, py);
      c.stroke();
    });
    const pads = [];
    for (let k = 2; k < trunk.length; k++) {
      const [px, py] = trunk[k],
        s = k % 2 ? 1 : -1,
        ex = px + s * (30 + r() * 40),
        ey = py - 6 - r() * 16;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(ex, ey);
      c.stroke();
      pads.push([ex, ey, 34 + r() * 18]);
    }
    pads.push([x, y - 8, 40]);
    for (const [px, py, s] of pads) {
      // Dark underside, then tufts of needles, lit on top.
      c.fillStyle = '#1f2f1a';
      c.beginPath();
      c.ellipse(px, py + 4, s, s * 0.42, 0, 0, 2 * PI);
      c.fill();
      for (let i = 0; i < 90; i++) {
        const t = r() * PI,
          d = Math.sqrt(r()),
          nx = px + Math.cos(t) * s * d * (r() < 0.5 ? -1 : 1),
          ny = py - Math.sin(t) * s * 0.5 * d + 4;
        c.strokeStyle = ny < py ? lifeGreen(r, 6) : lifeGreen(r, -4);
        c.lineWidth = 1.4;
        for (let k = 0; k < 3; k++) {
          const b = -PI / 2 + (r() - 0.5) * 1.6;
          c.beginPath();
          c.moveTo(nx, ny);
          c.lineTo(nx + Math.cos(b) * 9, ny + Math.sin(b) * 9);
          c.stroke();
        }
      }
    }
  },
  pansy(c, w, h, r) {
    // A low mound of round leaves with winter pansies held over it.
    for (let i = 0; i < 70; i++) {
      const a = -PI / 2 + (r() - 0.5) * 2.6,
        len = 26 + r() * 40,
        x = w / 2 + (r() - 0.5) * 60,
        y = h - 2;
      lifeLeaf(c, x, y - r() * 30, a, len, 20 + r() * 10, lifeGreen(r, 4), lifeGreen(r, 12), 0.6);
    }
    const hues = [[270, 45], [52, 85], [0, 0], [300, 35], [30, 80]];
    for (let i = 0; i < 13; i++) {
      const [hue, sat] = hues[Math.floor(r() * hues.length)],
        x = w / 2 + (r() - 0.5) * 170,
        y = h - 70 - r() * 80;
      c.strokeStyle = '#3f6a2c';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(w / 2 + (x - w / 2) * 0.4, h);
      c.lineTo(x, y + 8);
      c.stroke();
      for (let k = 0; k < 5; k++) {
        const t = (k / 5) * 2 * PI + 0.3;
        c.fillStyle = 'hsl(' + hue + ',' + sat + '%,' + (hue === 0 && sat === 0 ? 92 : 52 + (k > 2 ? 10 : 0)) + '%)';
        c.beginPath();
        c.ellipse(x + Math.cos(t) * 7, y + Math.sin(t) * 7, 9, 7, t, 0, 2 * PI);
        c.fill();
      }
      c.fillStyle = hue === 52 ? '#6a3a1a' : '#2a1a3a';
      c.beginPath();
      c.arc(x, y, 5, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#f2d24a';
      c.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
  },
  kale(c, w, h, r) {
    // An ornamental kale rosette: frilled leaves, cream and purple at the heart.
    for (let ring = 0; ring < 4; ring++)
      for (let i = 0; i < 9 - ring; i++) {
        const a = PI + (i / (8 - ring)) * PI + (r() - 0.5) * 0.3,
          len = 104 - ring * 22,
          y = h - 14 - ring * 12,
          fill = ring < 1 ? lifeGreen(r, 2) : ring < 2 ? '#9db08a' : ring < 3 ? '#d8d2c8' : '#b46a9a',
          light = ring < 1 ? lifeGreen(r, 10) : ring < 2 ? '#b8c8a8' : ring < 3 ? '#eee8e0' : '#cc86b2';
        lifeLeaf(c, w / 2, y, a, len, 56 - ring * 8, fill, light, 0.62, 1);
      }
    c.fillStyle = '#8a3a72';
    c.beginPath();
    c.ellipse(w / 2, h - 58, 22, 14, 0, 0, 2 * PI);
    c.fill();
  },
  grass(c, w, h, r) {
    // Mondo grass: a fountain of narrow dark blades.
    for (let i = 0; i < 120; i++) {
      const a = -PI / 2 + (r() - 0.5) * 2.4,
        len = 60 + r() * 150,
        x0 = w / 2 + (r() - 0.5) * 30;
      let x = x0,
        y = h,
        b = a;
      c.strokeStyle = r() < 0.1 ? '#8a8a4a' : lifeGreen(r, r() < 0.5 ? -6 : 4);
      c.lineWidth = 2 + r() * 2;
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 0; j < 8; j++) {
        x += (Math.cos(b) * len) / 8;
        y += (Math.sin(b) * len) / 8;
        b += (b < -PI / 2 ? -1 : 1) * 0.06;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  },
  dry(c, w, h, r) {
    // Last summer's plant: dry stalks and a few curled brown leaves.
    for (let i = 0; i < 9; i++) {
      let x = w / 2 + (r() - 0.5) * 30,
        y = h,
        a = -PI / 2 + (r() - 0.5) * 0.9;
      c.strokeStyle = ['#6b5a3e', '#857155', '#5a4a34'][i % 3];
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 0; j < 7; j++) {
        x += Math.cos(a) * 26;
        y += Math.sin(a) * 26;
        a += (r() - 0.5) * 0.4;
        c.lineTo(x, y);
        if (r() < 0.35) lifeLeaf(c, x, y, a + (r() < 0.5 ? 1.2 : -1.2), 16 + r() * 20, 7 + r() * 6, '#7a5e3a', '#957650', 0.5);
      }
      c.stroke();
    }
  },
  vend(c, w, h, r, k, lit) {
    // The display behind the glass: three tiers of dummies on white shelves,
    // a price tag and a button under each, lit from inside.
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f4f7f8');
    g.addColorStop(1, '#dfe6ea');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const tiers = 3,
      th = h / tiers,
      cols = k ? 9 : 8,
      cw = (w - 12) / cols;
    const labels = [['#2f7a3a', '#e8efe2'], ['#7a4a22', '#f0e2c8'], ['#1d4f9a', '#ffffff'], ['#c8322a', '#ffffff'], ['#f0c23a', '#3a2a1a'], ['#222226', '#c9a45a'], ['#e9eef2', '#2a6ab0'], ['#8a2c5c', '#f6e6f0'], ['#3a8ac8', '#ffffff']];
    for (let j = 0; j < tiers; j++) {
      const y0 = j * th,
        shelf = y0 + th * 0.72;
      for (let i = 0; i < cols; i++) {
        const x = 6 + i * cw + cw / 2,
          [body, band] = labels[(i * 5 + j * 3 + k * 2) % labels.length],
          can = (i + j + k) % 3 === 0,
          bh = can ? th * 0.42 : th * 0.56,
          bw = can ? cw * 0.62 : cw * 0.5;
        // Shadow, body, label band, shoulder and cap.
        c.fillStyle = 'rgba(0,0,0,0.12)';
        c.fillRect(x - bw / 2 + 2, shelf - bh + 2, bw, bh);
        c.fillStyle = body;
        c.fillRect(x - bw / 2, shelf - bh, bw, bh);
        c.fillStyle = band;
        c.fillRect(x - bw / 2, shelf - bh * 0.62, bw, bh * 0.3);
        c.fillStyle = body;
        c.fillRect(x - bw * 0.3, shelf - bh * 0.56, bw * 0.6, 2);
        if (!can) {
          c.fillStyle = '#ffffff55';
          c.fillRect(x - bw / 2 + 2, shelf - bh + 3, 2, bh - 6);
          c.fillStyle = body;
          c.beginPath();
          c.moveTo(x - bw / 2, shelf - bh);
          c.lineTo(x - bw * 0.18, shelf - bh - th * 0.08);
          c.lineTo(x + bw * 0.18, shelf - bh - th * 0.08);
          c.lineTo(x + bw / 2, shelf - bh);
          c.fill();
          c.fillStyle = ['#f4f4f0', '#2a5ab0', '#c8322a', '#f0c23a'][(i + j) % 4];
          c.fillRect(x - bw * 0.16, shelf - bh - th * 0.13, bw * 0.32, th * 0.06);
        } else {
          c.fillStyle = '#c9cdd0';
          c.fillRect(x - bw / 2, shelf - bh - 2, bw, 3);
        }
        // Tag and button.
        c.fillStyle = '#ffffff';
        c.fillRect(x - cw * 0.4, shelf + 4, cw * 0.8, th * 0.1);
        c.fillStyle = '#222';
        c.fillRect(x - cw * 0.22, shelf + 6, cw * 0.44, 2);
        c.fillStyle = (i + j) % 7 === 3 ? '#e8402a' : '#2a7ad8';
        c.fillRect(x - cw * 0.3, shelf + th * 0.16, cw * 0.6, th * 0.06);
        lit.push([x - cw * 0.3, shelf + th * 0.16, cw * 0.6, th * 0.06, (i + j) % 7 === 3 ? '#ff5a3a' : '#4aa0ff']);
      }
      c.fillStyle = '#c9d0d4';
      c.fillRect(0, shelf, w, 3);
      c.fillStyle = '#8f989e';
      c.fillRect(0, y0 + th - 3, w, 3);
    }
    // The glass catches a streak of the street.
    c.fillStyle = 'rgba(255,255,255,0.10)';
    c.beginPath();
    c.moveTo(w * 0.1, 0);
    c.lineTo(w * 0.34, 0);
    c.lineTo(w * 0.16, h);
    c.lineTo(0, h);
    c.fill();
    lit.push([0, 0, w, h, null]);
  },
  vendSide(c, w, h, r) {
    // A printed side wrap: a swirl of colour over the cabinet colour.
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#e8eef2');
    g.addColorStop(0.5, '#b9d8ee');
    g.addColorStop(1, '#2a6ab0');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.ellipse(w * (0.2 + r() * 0.6), h * (0.2 + r() * 0.6), 20 + r() * 40, 8 + r() * 20, r() * PI, 0, 2 * PI);
      c.fill();
    }
    lifeGrain(c, w, h, 600, 17, '#ffffff18', '#00000014');
    c.fillStyle = 'rgba(60,50,40,0.25)';
    c.fillRect(0, h - 26, w, 26);
  },
  chalk(c, w, h, r) {
    // A chalk menu in a timber frame.
    c.fillStyle = '#2b3530';
    c.fillRect(0, 0, w, h);
    lifeGrain(c, w, h, 900, 23, '#ffffff10', '#00000020');
    c.strokeStyle = 'rgba(240,236,224,0.25)';
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(10, 60);
    c.lineTo(w - 10, 40);
    c.stroke();
    c.font = '700 22px ' + font;
    c.textAlign = 'center';
    c.fillStyle = '#f2eee2';
    c.fillText('本日の', w / 2, 30);
    c.fillStyle = '#f5d27a';
    c.fillText('おすすめ', w / 2, 56);
    c.strokeStyle = '#ece6d6';
    c.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const y = 80 + i * 14;
      c.beginPath();
      c.moveTo(14, y);
      c.lineTo(14 + 40 + r() * 40, y + (r() - 0.5) * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(w - 34, y);
      c.lineTo(w - 14, y);
      c.stroke();
    }
    c.fillStyle = '#e88a8a';
    c.beginPath();
    c.arc(w - 24, h - 22, 9, 0, 2 * PI);
    c.fill();
  },
  menu(c, w, h, r) {
    // A printed menu with pictures of dishes under clear film.
    c.fillStyle = '#f4efe4';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#a8261b';
    c.fillRect(0, 0, w, 30);
    c.font = '900 18px ' + font;
    c.textAlign = 'center';
    c.fillStyle = '#fff4dc';
    c.fillText('ランチ', w / 2, 21);
    for (let i = 0; i < 4; i++) {
      const y = 38 + i * 37,
        g = c.createRadialGradient(34, y + 15, 2, 34, y + 15, 22);
      g.addColorStop(0, ['#e0a050', '#d86a3a', '#f0d890', '#b85a3a'][i]);
      g.addColorStop(1, '#5a3a2a');
      c.fillStyle = g;
      c.fillRect(10, y, 48, 31);
      c.fillStyle = '#3a2a22';
      c.fillRect(66, y + 6, 44, 4);
      c.fillRect(66, y + 16, 30, 3);
      c.fillStyle = '#a8261b';
      c.fillRect(66, y + 24, 22, 4);
    }
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(0, 0, w * 0.3, h);
  },
  poster(c, w, h, r, k, lit) {
    // A light-box board: a printed panel lit from behind.
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fbf6ea');
    g.addColorStop(1, '#efe4cc');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1f3a5a';
    c.fillRect(0, 0, w, 34);
    c.font = '900 20px ' + font;
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.fillText('営業中', w / 2, 24);
    // A photo of a bowl of noodles on a dark counter.
    c.fillStyle = '#3a2a20';
    c.fillRect(10, 44, w - 20, 92);
    c.fillStyle = '#1c1414';
    c.beginPath();
    c.ellipse(w / 2, 96, 50, 30, 0, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#7a1e16';
    c.beginPath();
    c.ellipse(w / 2, 92, 47, 24, 0, 0, 2 * PI);
    c.fill();
    const broth = c.createRadialGradient(w / 2 - 8, 86, 2, w / 2, 90, 42);
    broth.addColorStop(0, '#f2c27a');
    broth.addColorStop(1, '#b86a2a');
    c.fillStyle = broth;
    c.beginPath();
    c.ellipse(w / 2, 90, 41, 19, 0, 0, 2 * PI);
    c.fill();
    c.strokeStyle = '#f4dc9a';
    c.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.arc(w / 2 - 14 + r() * 20, 94 + r() * 6, 8 + r() * 10, PI * 1.1, PI * 1.9);
      c.stroke();
    }
    c.fillStyle = '#8a4a2a';
    c.beginPath();
    c.ellipse(w / 2 + 16, 86, 14, 8, 0.3, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#f6f0e6';
    c.beginPath();
    c.ellipse(w / 2 - 16, 84, 8, 6, 0, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#e0607a';
    c.fillRect(w / 2 - 18, 83, 4, 2);
    c.fillStyle = '#2f7a2a';
    for (let i = 0; i < 14; i++) c.fillRect(w / 2 - 6 + r() * 14, 92 + r() * 6, 3, 2);
    c.fillStyle = '#1e2a1a';
    c.fillRect(w / 2 + 2, 76, 8, 14);
    c.fillStyle = '#3a2a22';
    for (let i = 0; i < 3; i++) c.fillRect(16, 146 + i * 12, w - 32 - i * 18, 4);
    lit.push([0, 0, w, h, null]);
  },
  potSkin(c, w, h, r) {
    // A pot's skin round its side (u) and up it (v): grain, a darker foot,
    // salt bloom under the rim and water stains.
    c.fillStyle = '#d8d4cc';
    c.fillRect(0, 0, w, h);
    lifeGrain(c, w, h, 2400, 31, '#ffffff22', '#00000020', 2);
    const foot = c.createLinearGradient(0, h * 0.6, 0, h);
    foot.addColorStop(0, 'rgba(60,45,30,0)');
    foot.addColorStop(1, 'rgba(60,45,30,0.45)');
    c.fillStyle = foot;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const x = r() * w,
        len = 10 + r() * 50;
      const s = c.createLinearGradient(0, 12, 0, 12 + len);
      s.addColorStop(0, 'rgba(255,255,250,0.35)');
      s.addColorStop(1, 'rgba(255,255,250,0)');
      c.fillStyle = s;
      c.fillRect(x, 12, 3 + r() * 8, len);
    }
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(0, 0, w, 10);
    c.fillStyle = 'rgba(40,30,20,0.25)';
    c.fillRect(0, 10, w, 2);
  },
  soil(c, w, h, r) {
    c.fillStyle = '#3a2c22';
    c.fillRect(0, 0, w, h);
    lifeGrain(c, w, h, 2200, 41, '#6a5440', '#1a120c', 3);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = r() < 0.5 ? '#8a7a68' : '#b8aa94';
      c.beginPath();
      c.arc(r() * w, r() * h, 1 + r() * 2.5, 0, 2 * PI);
      c.fill();
    }
    for (let i = 0; i < 6; i++) {
      c.fillStyle = 'rgba(110,80,50,0.7)';
      c.beginPath();
      c.ellipse(r() * w, r() * h, 6, 2.5, r() * PI, 0, 2 * PI);
      c.fill();
    }
  },
  bag(c, w, h, r) {
    // Semi-clear city garbage bag: milky film, creases and what shows through.
    c.fillStyle = '#d9dcda';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      c.fillStyle = ['rgba(90,110,80,0.25)', 'rgba(150,120,80,0.25)', 'rgba(60,70,90,0.2)', 'rgba(220,180,120,0.25)'][i % 4];
      c.beginPath();
      c.ellipse(r() * w, r() * h, 6 + r() * 16, 4 + r() * 10, r() * PI, 0, 2 * PI);
      c.fill();
    }
    c.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.7)' : 'rgba(80,90,90,0.35)';
      c.beginPath();
      const x = r() * w,
        y = r() * h;
      c.moveTo(x, y);
      c.quadraticCurveTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 40, x + (r() - 0.5) * 60, y + (r() - 0.5) * 60);
      c.stroke();
    }
  },
  net(c, w, h, r) {
    // Knotted mesh, cut out by the alpha test.
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#3f82d0';
    c.lineWidth = 1.7;
    for (let i = -h; i < w + h; i += 16) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + h, h);
      c.moveTo(i + h, 0);
      c.lineTo(i, h);
      c.stroke();
    }
    c.fillStyle = '#2f64a8';
    for (let i = -h; i < w + h; i += 16) for (let y = 0; y < h; y += 16) c.fillRect(i + y / 2 - 1, y - 1, 2.5, 2.5);
  },
  styro(c, w, h, r) {
    // The side of a styrofoam box: beads, a moulded lip and grime.
    c.fillStyle = '#f2f1ec';
    c.fillRect(0, 0, w, h);
    lifeGrain(c, w, h, 1500, 51, '#ffffff', '#00000012', 1.5);
    c.fillStyle = '#d9d8d0';
    c.fillRect(0, 0, w, 6);
    const g = c.createLinearGradient(0, h * 0.5, 0, h);
    g.addColorStop(0, 'rgba(90,80,60,0)');
    g.addColorStop(1, 'rgba(90,80,60,0.35)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  },
  crate(c, w, h, r) {
    // A plastic bottle crate's side: ribs, a hand hole and scuffs.
    c.fillStyle = '#c9a032';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#a88220';
    for (let x = 4; x < w; x += 12) c.fillRect(x, 8, 5, h - 14);
    c.fillStyle = '#5a4610';
    c.beginPath();
    c.ellipse(w / 2, 16, 18, 6, 0, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#e0bc52';
    c.fillRect(0, 0, w, 4);
    lifeGrain(c, w, h, 300, 61, '#ffffff22', '#00000022');
  },
  card(c, w, h, r) {
    // Flattened cardboard: corrugated brown, printed panel, tape.
    c.fillStyle = '#b08a5a';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(80,55,30,0.18)';
    for (let x = 0; x < w; x += 4) c.fillRect(x, 0, 1, h);
    c.fillStyle = '#d6c6a8';
    c.fillRect(0, h * 0.42, w, 8);
    c.fillStyle = 'rgba(60,40,20,0.6)';
    c.fillRect(16, 10, 40, 6);
    c.fillRect(16, 20, 26, 4);
    lifeGrain(c, w, h, 300, 71, '#ffffff14', '#00000018');
  },
  bins(c, w, h, r) {
    // Labels of the recycling bins beside a machine: cans, and bottles.
    c.fillStyle = '#e9eaea';
    c.fillRect(0, 0, w, h);
    c.font = '900 17px ' + font;
    c.textAlign = 'center';
    for (const [x, label, ink] of [
      [w / 4, 'かん', '#2a6ab0'],
      [(3 * w) / 4, 'ペット', '#d0602a'],
    ]) {
      c.fillStyle = ink;
      c.fillRect(x - w / 4 + 4, 6, w / 2 - 8, 26);
      c.fillStyle = '#ffffff';
      c.fillText(label, x, 25);
    }
    c.fillStyle = '#26282a';
    c.fillRect(8, 40, w / 2 - 16, 16);
    c.fillRect(w / 2 + 8, 40, w / 2 - 16, 16);
  },
  bills(c, w, h, r) {
    // Pasted bills and stickers on a pole, half torn, sun-faded.
    c.fillStyle = '#b8b4aa';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      const x = r() * w * 0.8,
        y = r() * h * 0.8,
        bw = 20 + r() * 40,
        bh = 24 + r() * 40;
      c.fillStyle = ['#f4f0e4', '#f6e88a', '#e6f0f4', '#f8d6d0', '#ffffff'][i % 5];
      c.fillRect(x, y, bw, bh);
      c.fillStyle = ['#c8322a', '#2a4a8a', '#222', '#2f7a3a'][i % 4];
      c.fillRect(x + 3, y + 4, bw - 6, 5);
      c.fillStyle = 'rgba(40,40,40,0.6)';
      for (let j = y + 13; j < y + bh - 3; j += 5) c.fillRect(x + 3, j, (bw - 6) * (0.4 + r() * 0.6), 2);
      if (r() < 0.4) {
        c.fillStyle = '#b8b4aa';
        c.beginPath();
        c.moveTo(x + bw, y + bh * 0.4);
        c.lineTo(x + bw * 0.5, y + bh);
        c.lineTo(x + bw, y + bh);
        c.fill();
      }
    }
    lifeGrain(c, w, h, 700, 81, '#ffffff1a', '#0000001e');
  },
  post(c, w, h, r) {
    // A pillar post box's face: red, a slot under a hood, a blank plate.
    c.fillStyle = '#c42a22';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#7a1612';
    c.fillRect(20, 30, w - 40, 12);
    c.fillStyle = '#e04a3a';
    c.fillRect(16, 24, w - 32, 6);
    c.fillStyle = '#f4f2ea';
    c.fillRect(34, 62, w - 68, 34);
    c.fillStyle = '#9a9a96';
    c.fillRect(40, 70, w - 80, 3);
    c.fillRect(40, 78, w - 90, 3);
    c.fillRect(40, 86, w - 84, 3);
    lifeGrain(c, w, h, 500, 91, '#ffffff16', '#0000001a');
  },
  arrow(c, w, h, r, k, lit) {
    // A works arrow board: amber lamps in a chevron on black.
    c.fillStyle = '#141416';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f0a020';
    for (let i = 0; i < 9; i++) {
      for (const [x, y] of [[20 + i * 10, h / 2], [w - 34 - Math.abs(i - 4) * 6, h / 2 - (i - 4) * 5.5]]) {
        c.beginPath();
        c.arc(x, y, 3.2, 0, 2 * PI);
        c.fill();
      }
    }
    lit.push([0, 0, w, h, null]);
  },
  stripes(c, w, h) {
    c.fillStyle = '#f2c22e';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1c1b1d';
    for (let i = -2; i < 10; i++) {
      c.beginPath();
      c.moveTo(i * 24, h);
      c.lineTo(i * 24 + 12, h);
      c.lineTo(i * 24 + 12 + h, 0);
      c.lineTo(i * 24 + h, 0);
      c.fill();
    }
  },
  stripesRed(c, w, h) {
    c.fillStyle = '#f4f2ea';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#c8322a';
    for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 16, h);
  },
  gomi(c, w, h, r) {
    // A garbage point's notice board: the collection days, generic.
    c.fillStyle = '#f4f2ea';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2f7a3a';
    c.fillRect(0, 0, w, 30);
    c.font = '900 18px ' + font;
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.fillText('集積所', w / 2, 22);
    c.font = '700 14px ' + font;
    c.fillStyle = '#2a2a2a';
    for (const [y, t] of [[52, '可燃 月・木'], [74, '資源 水'], [96, '不燃 第2土']]) c.fillText(t, w / 2, y);
    c.fillStyle = '#c8322a';
    c.fillRect(10, 108, w - 20, 10);
  },
  vendPanel(c, w, h, r, k, lit) {
    // The lower door: a coin slot and note slot, a change display and the
    // return lever beside the pick-up flap.
    c.fillStyle = '#d6d8d8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1c1c1e';
    c.fillRect(w - 70, 8, 26, 14);
    lit.push([w - 68, 10, 22, 10, '#ff4a2a']);
    c.fillStyle = '#5a5e62';
    c.fillRect(w - 38, 8, 6, 18);
    c.fillRect(w - 70, 30, 30, 5);
    c.fillStyle = '#8f9396';
    c.beginPath();
    c.arc(w - 22, 40, 7, 0, 2 * PI);
    c.fill();
    c.fillStyle = '#26282a';
    c.fillRect(16, 26, w - 120, 30);
    c.fillStyle = '#3a3c3e';
    c.fillRect(18, 28, w - 124, 10);
    lifeGrain(c, w, h, 300, 101, '#ffffff22', '#00000018');
  },
  fan(c, w, h) {
    // An outdoor unit's fan behind its round grille.
    c.fillStyle = '#e4e2dc';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2a2c2e';
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.44, 0, 2 * PI);
    c.fill();
    c.strokeStyle = '#c8c8c4';
    c.lineWidth = 1.2;
    for (let rr = 4; rr < w * 0.44; rr += 4) {
      c.beginPath();
      c.arc(w / 2, h / 2, rr, 0, 2 * PI);
      c.stroke();
    }
    for (let i = 0; i < 8; i++) {
      c.beginPath();
      c.moveTo(w / 2, h / 2);
      c.lineTo(w / 2 + Math.cos((i * PI) / 4) * w * 0.44, h / 2 + Math.sin((i * PI) / 4) * w * 0.44);
      c.stroke();
    }
  },
  works(c, w, h, r) {
    // A works notice: an apology board with a bowing figure, generic.
    c.fillStyle = '#f4f2ea';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f2c22e';
    c.fillRect(0, 0, w, 34);
    c.font = '900 20px ' + font;
    c.textAlign = 'center';
    c.fillStyle = '#1c1b1d';
    c.fillText('工事中', w / 2, 25);
    c.fillStyle = '#2a4a8a';
    c.beginPath();
    c.arc(40, 62, 9, 0, 2 * PI);
    c.fill();
    c.fillRect(32, 72, 16, 34);
    c.font = '700 13px ' + font;
    c.fillStyle = '#2a2a2a';
    c.fillText('ご迷惑を', 88, 70);
    c.fillText('おかけします', 84, 90);
    c.fillStyle = '#c8322a';
    c.fillRect(8, h - 16, w - 16, 8);
  },
  cycle(c, w, h) {
    // A cycle parking sign: white bicycle on blue.
    c.fillStyle = '#1d5aa6';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    for (const x of [20, 44]) {
      c.beginPath();
      c.arc(x, 40, 9, 0, 2 * PI);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(20, 40);
    c.lineTo(30, 26);
    c.lineTo(44, 40);
    c.moveTo(30, 26);
    c.lineTo(28, 20);
    c.stroke();
  },
};
function lifeMaterials() {
  if (materials.lifeAtlas) return;
  const lit = [];
  const map = paint(lifeW, lifeH, (c) => {
    for (const [name, [x, y, w, h]] of Object.entries(lifeCells)) {
      c.save();
      c.translate(x, y);
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      const painter = lifePainters[name.replace(/\d$/, '')],
        k = Number(name.slice(-1)) || 0,
        cellLit = [];
      if (painter) painter(c, w, h, random(500 + x * 7 + y * 13), k, cellLit);
      for (const [lx, ly, lw, lh, colour] of cellLit) lit.push([name, lx, ly, lw, lh, colour]);
      c.restore();
    }
  });
  // The night sheet: lit displays, boards and buttons, black elsewhere.
  const glow = paint(lifeW, lifeH, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, lifeW, lifeH);
    for (const [name, x, y, w, h, colour] of lit) {
      const [cx, cy] = lifeCells[name];
      if (colour) {
        c.fillStyle = colour;
        c.fillRect(cx + x, cy + y, w, h);
      } else c.drawImage(map.image, cx + x, cy + y, w, h, cx + x, cy + y, w, h);
    }
  });
  glow.colorSpace = T.SRGBColorSpace;
  material('lifeAtlas', map, { alphaTest: 0.5, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0 });
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
}
// Lit displays read by day as well, brighter at dusk and full at night.
function lifeLights(n) {
  if (materials.lifeAtlas) materials.lifeAtlas.emissiveIntensity = [0.32, 0.75, 1.3][n];
}
// A fixture that only lights the light field around it (the ground and the
// foot of the walls), not a glow sprite or a point light (lightRecentre in
// materials.js skips fixtures flagged so).
function lifeFixture(x, z, power, height) {
  if (typeof fixtures !== 'object') return;
  const [u, v] = world(x, z);
  fixtures.set(Math.round(u * 5) + ',' + Math.round(v * 5), [u, v, power, height, 1]);
}

// Geometry. lifeMesh appends vertices (corners P, texture coordinates U and a
// colour, or one per corner) and triangles I to the batch of key, into its
// typed arrays (as quad() writes) or its plain arrays once something has
// reached into them.
function lifeMesh(key, P, U, col, I) {
  const g = buf(key),
    n = g.vertices,
    each = Array.isArray(col);
  if (!g.a) {
    g.room(P.length, I.length);
    const { p, c, u, i } = g.f;
    for (let k = 0; k < P.length; k++) {
      const o = (n + k) * 3,
        t = (n + k) * 2,
        q = P[k],
        cc = each ? col[k] : col;
      p[o] = q[0];
      p[o + 1] = q[1];
      p[o + 2] = q[2];
      c[o] = cc.r;
      c[o + 1] = cc.g;
      c[o + 2] = cc.b;
      u[t] = U[k][0];
      u[t + 1] = U[k][1];
    }
    for (let k = 0; k < I.length; k++) i[g.x + k] = I[k] + n;
    g.v = n + P.length;
    g.x += I.length;
    return;
  }
  for (let k = 0; k < P.length; k++) {
    const cc = each ? col[k] : col;
    g.p.push(P[k][0], P[k][1], P[k][2]);
    g.c.push(cc.r, cc.g, cc.b);
    g.u.push(U[k][0], U[k][1]);
  }
  for (const k of I) g.i.push(k + n);
}
// A solid of revolution about local y at (x, z), its profile [radius, y, v]
// from the foot up, n sides, sharing its corners so it shades round. With a
// cell, u runs once round and v up the profile. The seam faces local -z.
function lifeLathe(x, z, prof, n, tint, key = 'plain', cell = null, squash = 1) {
  const [u0, v0, u1, v1] = cell ? lifeUV(cell) : [0, 0, 0, 0],
    P = [],
    U = [],
    I = [],
    col = color(tint);
  for (const [r, y, v] of prof)
    for (let i = 0; i <= n; i++) {
      const a = -PI / 2 + (i / n) * 2 * PI;
      P.push(pos(x + Math.cos(a) * r, y, z + Math.sin(a) * r * squash));
      U.push([u0 + ((u1 - u0) * i) / n, v0 + (v1 - v0) * v]);
    }
  for (let j = 0; j + 1 < prof.length; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i,
        b = a + n + 1;
      I.push(a, b + 1, a + 1, a, b, b + 1);
    }
  lifeMesh(key, P, U, col, I);
}
// A flat disc facing up at height y, mapped flat from a cell.
function lifeDisc(x, y, z, r, n, tint, key = 'plain', cell = null) {
  const [u0, v0, u1, v1] = cell ? lifeUV(cell) : [0, 0, 0, 0],
    P = [pos(x, y, z)],
    U = [[(u0 + u1) / 2, (v0 + v1) / 2]],
    I = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * PI;
    P.push(pos(x + Math.cos(a) * r, y, z + Math.sin(a) * r));
    U.push([(u0 + u1) / 2 + (Math.cos(a) * (u1 - u0)) / 2, (v0 + v1) / 2 + (Math.sin(a) * (v1 - v0)) / 2]);
    I.push(0, 1 + ((i + 1) % n), 1 + i);
  }
  lifeMesh(key, P, U, color(tint), I);
}
// A quad of a cell (or the part cut = [x0, y0, x1, y1] of it, y up) on four
// local corners from its bottom left, anticlockwise seen from the front.
function lifeQuad(a, b, c, d, cell, tint = white, cut = null) {
  const [u0, v0, u1, v1] = lifeUV(cell),
    [x0, y0, x1, y1] = cut || [0, 0, 1, 1],
    U0 = u0 + (u1 - u0) * x0,
    U1 = u0 + (u1 - u0) * x1,
    V0 = v0 + (v1 - v0) * y0,
    V1 = v0 + (v1 - v0) * y1;
  lifeMesh('lifeAtlas', [pos(...a), pos(...b), pos(...c), pos(...d)], [[U0, V0], [U1, V0], [U1, V1], [U0, V1]], color(tint), [0, 1, 2, 0, 2, 3]);
}
// A picture facing local +z at z, from (x0, y0) to (x1, y1).
function lifePanel(x0, y0, x1, y1, z, cell, tint, cut) {
  lifeQuad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], cell, tint, cut);
}
// A plant of fanned leaf cards rooted at (x, y, z): each card leans out by
// tilt from the stem, round the plant, so it reads as a plant from the side
// and from above. size is its height in metres.
const lifePlantLook = {
  aspidistra: [5, 0.32, 0.95],
  aucuba: [4, 0.22, 1],
  fern: [5, 0.5, 1.1],
  pine: [2, 0.08, 1],
  pansy: [5, 0.95, 1.25],
  kale: [5, 1.05, 1.1],
  grass: [4, 0.3, 1.05],
  dry: [3, 0.18, 0.8],
};
function lifePlant(x, y, z, size, species, r, tint = white) {
  const [k, tilt, wide] = lifePlantLook[species],
    turn = r() * 2 * PI,
    col = color(tint);
  for (let i = 0; i < k; i++) {
    const a = turn + (i / k) * 2 * PI + (r() - 0.5) * 0.5,
      t = tilt * (0.8 + r() * 0.4),
      h = size * (0.82 + r() * 0.3),
      w = h * wide,
      ox = Math.cos(a),
      oz = Math.sin(a),
      // The card's up leans out; its width runs round the plant.
      ux = Math.sin(t) * ox,
      uy = Math.cos(t),
      uz = Math.sin(t) * oz,
      tx = -oz,
      tz = ox,
      bx = x + ox * size * 0.04,
      bz = z + oz * size * 0.04;
    const [u0, v0, u1, v1] = lifeUV(species),
      P = [
        pos(bx - (tx * w) / 2, y, bz - (tz * w) / 2),
        pos(bx + (tx * w) / 2, y, bz + (tz * w) / 2),
        pos(bx + (tx * w) / 2 + ux * h, y + uy * h, bz + (tz * w) / 2 + uz * h),
        pos(bx - (tx * w) / 2 + ux * h, y + uy * h, bz - (tz * w) / 2 + uz * h),
      ];
    // Every other card shows the sheet mirrored, so no two read alike.
    const flip = i % 2;
    lifeMesh('lifeAtlas', P, [[flip ? u1 : u0, v0], [flip ? u0 : u1, v0], [flip ? u0 : u1, v1], [flip ? u1 : u0, v1]], col, [0, 1, 2, 0, 2, 3]);
  }
}
// Pot finishes: [tint, kind] where kind shapes the pot.
const lifePotKinds = [
  [0xc0704a, 'clay'],
  [0xb5643e, 'clay'],
  [0xa86a4a, 'clay'],
  [0x2e2e30, 'plastic'],
  [0x8a4a30, 'plastic'],
  [0x3a5a8a, 'glazed'],
  [0x5a3a2a, 'glazed'],
  [0x6a7a5a, 'glazed'],
  [0xe8e6e0, 'plastic'],
  [0xc88a5a, 'clay'],
];
// A pot of top radius R and height H at (x, z) standing at y, with soil, an
// optional saucer and a plant. kind picks the finish (lifePotKinds).
function lifePot(...args) {
  return cityPart('Planter', () => drawLifePot(...args));
}
function drawLifePot(x, z, R, H, kind, plant, r, y = 0, saucer = true) {
  const [tint, shape] = lifePotKinds[kind % lifePotKinds.length],
    n = R > 0.14 ? 12 : R > 0.08 ? 10 : 8,
    foot = shape === 'glazed' ? 0.86 : 0.72,
    rim = shape === 'plastic' ? 1.04 : 1.09;
  if (saucer && shape !== 'glazed')
    lifeLathe(x, z, [[R * foot * 1.02, y, 0], [R * foot * 1.2, y + 0.006, 0.05], [R * foot * 1.26, y + 0.03, 0.2], [R * foot * 1.2, y + 0.032, 0.22]], n, shape === 'clay' ? 0xb86a44 : tint, 'lifeAtlas', 'potSkin');
  const lift = saucer && shape !== 'glazed' ? 0.008 : 0;
  lifeLathe(
    x,
    z,
    [
      [R * foot, y + lift, 0],
      [R * (foot + (1 - foot) * 0.5), y + lift + H * 0.42, 0.42],
      [R, y + lift + H * 0.8, 0.8],
      [R * rim, y + lift + H * 0.82, 0.83],
      [R * rim, y + lift + H, 0.97],
      [R * (rim - 0.07), y + lift + H, 1],
      [R * (rim - 0.1), y + lift + H * 0.9, 1],
    ],
    n,
    tint,
    'lifeAtlas',
    'potSkin',
  );
  lifeDisc(x, y + lift + H * 0.9, z, R * (rim - 0.1), n, 0xffffff, 'lifeAtlas', 'soil');
  if (plant) lifePlant(x, y + lift + H * 0.88, z, plant[1], plant[0], r);
}
// A plant's height for a pot of top radius 1.
const lifePlantSize = { aspidistra: 3.6, aucuba: 3.8, fern: 2.8, pansy: 1.7, kale: 1.4, grass: 2.4, pine: 3.2, dry: 2.8 };
// A plant and its height for a pot of top radius R: shrubs and foliage in
// the big pots, winter bedding in the small ones, and some left to die back.
function lifePickPlant(R, r) {
  const roll = r(),
    list = R > 0.11 ? ['aspidistra', 'aspidistra', 'aucuba', 'aucuba', 'fern', 'grass', 'pine', 'dry', 'kale'] : ['pansy', 'pansy', 'kale', 'grass', 'dry', 'fern', 'aspidistra'],
    species = list[Math.floor(roll * list.length)];
  return r() < 0.05 ? null : [species, R * lifePlantSize[species] * (0.85 + r() * 0.35)];
}
// A tube of n sides from local a to b, radius r0 at a and r1 at b, open at
// both ends (bars, handles, spouts, umbrella stems).
function lifeTube(a, b, r0, r1, n, tint, key = 'plain') {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l = Math.hypot(...d) || 1,
    e = d.map((x) => x / l),
    h = Math.abs(e[1]) > 0.9 ? [1, 0, 0] : [e[2], 0, -e[0]],
    hl = Math.hypot(...h),
    s = h.map((x) => x / hl),
    o = [e[1] * s[2] - e[2] * s[1], e[2] * s[0] - e[0] * s[2], e[0] * s[1] - e[1] * s[0]],
    P = [],
    U = [],
    I = [];
  for (const [c, r] of [[a, r0], [b, r1]])
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 * PI,
        cs = Math.cos(t) * r,
        sn = Math.sin(t) * r;
      P.push(pos(c[0] + s[0] * cs + o[0] * sn, c[1] + s[1] * cs + o[1] * sn, c[2] + s[2] * cs + o[2] * sn));
      U.push([0, 0]);
    }
  for (let i = 0; i < n; i++) I.push(i, i + 1, i + n + 2, i, i + n + 2, i + n + 1);
  lifeMesh(key, P, U, color(tint), I);
}
// A box with a cell on its four sides (cut to keep its proportions on the
// ends) and another, or none, on top.
function lifeBox(x, y, z, w, h, d, side, top, tint = white) {
  const a = x - w / 2,
    b = x + w / 2,
    f = z + d / 2,
    k = z - d / 2,
    t = y + h,
    end = [0, 0, Math.min(1, d / w), 1];
  lifeQuad([a, y, f], [b, y, f], [b, t, f], [a, t, f], side, tint);
  lifeQuad([b, y, k], [a, y, k], [a, t, k], [b, t, k], side, tint);
  lifeQuad([b, y, f], [b, y, k], [b, t, k], [b, t, f], side, tint, end);
  lifeQuad([a, y, k], [a, y, f], [a, t, f], [a, t, k], side, tint, end);
  if (top) lifeQuad([a, t, f], [b, t, f], [b, t, k], [a, t, k], top, tint);
}

// Pots along local x from x0 to x1 in a strip of depth d about z = 0 (+z to
// the street): a row of pots of all sizes against the back, small ones set
// in front of the gaps, and now and then a styrofoam box of greens, a
// watering can or a bucket among them.
function lifePots(x0, x1, d, r, extras = true) {
  let x = x0;
  while (x < x1 - 0.14) {
    const roll = r();
    if (extras && roll < 0.12 && x1 - x > 0.6) {
      const w = 0.46 + r() * 0.1,
        dd = Math.min(d - 0.06, 0.34);
      lifeStyro(x + w / 2, -d / 2 + dd / 2 + 0.03, w, dd, 0.2 + r() * 0.06, r);
      x += w + 0.05;
      continue;
    }
    if (extras && roll < 0.17) {
      lifeCan(x + 0.12, d / 2 - 0.13, r);
      x += 0.28;
      continue;
    }
    if (extras && roll < 0.2) {
      lifeBucket(x + 0.14, -d / 2 + 0.16, r);
      x += 0.3;
      continue;
    }
    // A big pot against the back and now and then a small one in front of
    // the gap after it, spilling towards the lane.
    const R = Math.min(d / 2 - 0.02, x1 - x > 0.5 ? 0.12 + r() * 0.1 : 0.08 + r() * 0.05),
      z = -d / 2 + R;
    lifePot(x + R, z, R, R * (1 + r() * 0.45), Math.floor(r() * 10), lifePickPlant(R, r), r);
    if (R > 0.11 && r() < 0.6) {
      const q = 0.06 + r() * 0.035;
      lifePot(x + 2 * R, z + R + q * 0.6, q, q * 1.2, Math.floor(r() * 10), lifePickPlant(q, r), r);
    }
    x += R * 2 + 0.03;
  }
}
// A styrofoam fish box turned planter: greens in a row in the soil.
function lifeStyro(...args) {
  return cityPart('Crate', () => drawLifeStyro(...args));
}
function drawLifeStyro(x, z, w, d, h, r) {
  lifeBox(x, 0, z, w, h, d, 'styro', null);
  lifeQuad([x - w / 2 + 0.02, h - 0.03, z + d / 2 - 0.02], [x + w / 2 - 0.02, h - 0.03, z + d / 2 - 0.02], [x + w / 2 - 0.02, h - 0.03, z - d / 2 + 0.02], [x - w / 2 + 0.02, h - 0.03, z - d / 2 + 0.02], 'soil');
  const sp = ['kale', 'pansy', 'grass', 'dry', 'fern', 'pansy'][Math.floor(r() * 6)];
  for (let i = 0; i < 3; i++) lifePlant(x + (i - 1) * w * 0.3, h - 0.03, z + (r() - 0.5) * 0.06, 0.14 + r() * 0.08 + (sp === 'dry' ? 0.12 : 0), sp, r);
}
// A plastic watering can, its spout and rose turned anyhow.
function lifeCan(...args) {
  return cityPart('Can', () => drawLifeCan(...args));
}
function drawLifeCan(x, z, r) {
  const tint = [0x2f8a4a, 0x2a6ab0, 0xe07a2a, 0xd8d6cf][Math.floor(r() * 4)];
  at(x, z, r() * 2 * PI, () => {
    lifeLathe(0, 0, [[0.08, 0, 0], [0.092, 0.02, 0], [0.092, 0.19, 0], [0.066, 0.24, 0], [0.03, 0.25, 0], [0, 0.25, 0]], 8, tint);
    lifeTube([0.07, 0.05, 0], [0.29, 0.29, 0], 0.014, 0.011, 5, tint);
    lifeTube([0.28, 0.28, 0], [0.31, 0.31, 0], 0.022, 0.032, 6, tint);
    lifeTube([-0.088, 0.06, 0], [-0.05, 0.32, 0], 0.012, 0.012, 4, tint);
    lifeTube([-0.05, 0.32, 0], [0.04, 0.26, 0], 0.012, 0.012, 4, tint);
  });
}
// A bucket with its wire handle.
function lifeBucket(...args) {
  return cityPart('Bucket', () => drawLifeBucket(...args));
}
function drawLifeBucket(x, z, r) {
  const tint = [0x3a6a9a, 0x9aa0a4, 0x2f6a3a, 0xc8c4b8][Math.floor(r() * 4)];
  lifeLathe(x, z, [[0.1, 0, 0], [0.125, 0.25, 0], [0.13, 0.26, 0], [0.118, 0.26, 0], [0.094, 0.02, 0]], 10, tint);
  lifeDisc(x, 0.02, z, 0.095, 10, 0x34383a);
  at(x, z, r() * PI, () => {
    lifeTube([-0.125, 0.22, 0], [0, 0.34, 0], 0.005, 0.005, 3, 0x8f9396);
    lifeTube([0, 0.34, 0], [0.125, 0.22, 0], 0.005, 0.005, 3, 0x8f9396);
  });
}
// An umbrella stand of a few closed umbrellas (clear vinyl, black, navy).
function lifeUmbrellas(x, z, r) {
  lifeLathe(x, z, [[0.13, 0, 0], [0.13, 0.42, 0], [0.12, 0.42, 0], [0.12, 0.05, 0]], 10, [0x8f9396, 0x3a3c3e, 0x6a4a32][Math.floor(r() * 3)]);
  for (let i = 0, n = 2 + Math.floor(r() * 4); i < n; i++) {
    const a = r() * 2 * PI,
      lean = 0.06 + r() * 0.08,
      ox = Math.cos(a) * 0.06,
      oz = Math.sin(a) * 0.06,
      tint = [0xdfe6e8, 0xdfe6e8, 0x1e1e22, 0x24304a, 0x7a2a2a][Math.floor(r() * 5)],
      top = [x + ox + Math.cos(a) * lean, 0.86, z + oz + Math.sin(a) * lean];
    lifeTube([x + ox * 0.5, 0.03, z + oz * 0.5], [x + ox + Math.cos(a) * lean * 0.6, 0.58, z + oz + Math.sin(a) * lean * 0.6], 0.008, 0.045, 6, tint);
    lifeTube([x + ox + Math.cos(a) * lean * 0.6, 0.58, z + oz + Math.sin(a) * lean * 0.6], top, 0.045, 0.012, 6, tint);
    lifeTube(top, [top[0], top[1] + 0.1, top[2]], 0.014, 0.014, 4, 0x2a2420);
  }
}

// A city garbage bag on the ground or on others, tied at the top.
function lifeBag(...args) {
  return cityPart('Bag', () => drawLifeBag(...args));
}
function drawLifeBag(x, z, s, r, tint, y = 0) {
  lifeLathe(x, z, [[0.06 * s, y, 0], [0.19 * s, y + 0.03 * s, 0.12], [0.24 * s, y + 0.16 * s, 0.45], [0.2 * s, y + 0.31 * s, 0.75], [0.08 * s, y + 0.4 * s, 0.92], [0.025 * s, y + 0.45 * s, 1]], 7, tint, 'lifeAtlas', 'bag', 0.72 + r() * 0.2);
  lifeTube([x, y + 0.44 * s, z], [x + 0.06 * s, y + 0.54 * s, z + 0.02 * s], 0.022 * s, 0.006, 3, tint);
  lifeTube([x, y + 0.44 * s, z], [x - 0.05 * s, y + 0.52 * s, z - 0.03 * s], 0.02 * s, 0.006, 3, tint);
}
// A garbage point against the wall: bags heaped under a weighted net, and
// the collection notice on a stake. Spans x ±w/2 and z ±d/2, +z to the street.
function lifeGarbage(w, d, r) {
  const n = 4 + Math.floor(r() * 5),
    bagTint = () => [0xffffff, 0xf3f4f0, 0xe6eef4, 0xf4eed8][Math.floor(r() * 4)];
  for (let i = 0; i < n; i++) {
    const s = 0.8 + r() * 0.35;
    lifeBag((i / Math.max(1, n - 1) - 0.5) * (w - 0.55) + (r() - 0.5) * 0.12, (r() - 0.5) * (d - 0.5), s, r, bagTint());
  }
  for (let i = 0, m = Math.floor(r() * 3); i < m; i++) lifeBag((r() - 0.5) * (w - 0.7), (r() - 0.5) * 0.2, 0.75 + r() * 0.2, r, bagTint(), 0.26);
  // The net, draped from a ridge over the heap to a weighted hem.
  const net = [0x3a78d0, 0xe2b83a, 0x3a9a5a, 0x3a78d0][Math.floor(r() * 4)],
    x0 = -w / 2,
    x1 = w / 2,
    z0 = -d / 2,
    z1 = d / 2,
    ix0 = x0 + 0.22,
    ix1 = x1 - 0.22,
    iz0 = z0 + 0.2,
    iz1 = z1 - 0.2,
    top = 0.5 + r() * 0.08;
  lifeQuad([ix0, top, iz1], [ix1, top, iz1], [ix1, top, iz0], [ix0, top, iz0], 'net', net);
  lifeQuad([x0, 0.02, z1], [x1, 0.02, z1], [ix1, top, iz1], [ix0, top, iz1], 'net', net);
  lifeQuad([x1, 0.02, z0], [x0, 0.02, z0], [ix0, top, iz0], [ix1, top, iz0], 'net', net);
  lifeQuad([x1, 0.02, z1], [x1, 0.02, z0], [ix1, top, iz0], [ix1, top, iz1], 'net', net, [0, 0, 0.7, 1]);
  lifeQuad([x0, 0.02, z0], [x0, 0.02, z1], [ix0, top, iz1], [ix0, top, iz0], 'net', net, [0, 0, 0.7, 1]);
  const hem = (a, b) => lifeTube(a, b, 0.018, 0.018, 4, net);
  hem([x0, 0.02, z1], [x1, 0.02, z1]);
  hem([x1, 0.02, z1], [x1, 0.02, z0]);
  hem([x0, 0.02, z0], [x0, 0.02, z1]);
  // The notice on its stake at the back corner.
  pole(x1 - 0.06, 0, z0 + 0.04, 0.02, 1.02, 0x8f9396, 5);
  lifePanel(x1 - 0.24, 0.66, x1 + 0.12, 1.02, z0 + 0.065, 'gomi');
}

// A drinks machine at local x facing +z, on a dusty plinth. The city layer
// builds the cabinet: plinth, door frame, flap housing and kick plate, and a
// glowing stand-in for the display; the detail layer puts the painted front
// over it: the lit display of dummies with their buttons, the coin panel, the
// pick-up flap, a lit header and a printed wrap on an outer side (side -1 or
// 1, or 0). k picks the cabinet colour and the display.
const lifeVendZ = 0.33;
function lifeVending(x, k, side, detail) {
  const body = [0xb8312a, 0xeeece4, 0x2a5a96, 0x2f3a34, 0xeeece4][k % 5],
    trim = [0x8a2420, 0xb9b8b2, 0x1d3f6b, 0x1f2622, 0x9a9890][k % 5],
    zf = lifeVendZ,
    y0 = 0.92,
    y1 = 1.74,
    hw = 0.41;
  at(x, 0, 0, () => {
    if (detail) {
      registerMachine(0, zf + .072, hw * 2, zf + .018);
      wall(0, y0, zf + .012, hw * 2, y1 - y0, white, 'drinks');
      wall(0, y0, zf + .018, hw * 2, y1 - y0, white, 'clearPane');
      lifePanel(-0.44, 0.52, 0.44, 0.74, zf + 0.004, 'vendPanel');
      lifeQuad([-0.3, 0.2, zf + 0.072], [0.3, 0.2, zf + 0.072], [0.3, 0.38, zf + 0.06], [-0.3, 0.38, zf + 0.06], 'vendPanel', 0x55585c, [0.05, 0.05, 0.4, 0.5]);
      lifePanel(-0.44, 1.8, 0.44, 1.88, zf + 0.004, 'vendPanel', white, [0.62, 0.72, 0.98, 0.96]);
      if (side) {
        const sx = side * 0.503;
        lifeQuad([sx, 0.08, side * zf], [sx, 0.08, -side * zf], [sx, 1.88, -side * zf], [sx, 1.88, side * zf], 'vendSide');
      }
      return;
    }
    box(0, 0, 0.03, 1.08, 0.06, 0.76, 0x8e8a80);
    box(0, 0.06, 0, 1.0, 1.84, 0.66, body);
    box(0, y1, zf + 0.025, 0.94, 0.12, 0.05, trim);
    box(0, y0 - 0.07, zf + 0.025, 0.94, 0.07, 0.05, trim);
    for (const s of [-1, 1]) box(s * (hw + 0.03), y0 - 0.07, zf + 0.025, 0.06, y1 - y0 + 0.19, 0.05, trim);
    // The display as it reads from afar, just behind the painted one.
    box(0, y0, zf - 0.01, hw * 2, y1 - y0, 0.012, 0xd2e2eb, 'glow');
    box(0, 0.16, zf, 0.7, 0.26, 0.07, 0x2c2b33);
    box(0, .165, zf + .092, .7, .025, .14, 0x979c9e);
    box(0, 0.06, zf - 0.02, 0.98, 0.08, 0.045, 0x26262a);
  });
}
// A pair of machines (a 'vending' kerb item) in either layer; by night the
// pair lights the ground in front of it through the light field.
function lifeVendingPair(item, detail) {
  lifeVending(-0.53, item.seed % 5, -1, detail);
  lifeVending(0.53, (item.seed >> 3) % 5, 1, detail);
  if (!detail) lifeFixture(0, 0.9, 0.42, 1.5);
}
// Recycling bins for cans and bottles beside a machine pair, at local x.
function lifeBins(x, r) {
  for (const s of [0, 1]) {
    const bx = x + (s - 0.5) * 0.4;
    box(bx, 0, 0, 0.38, 0.86, 0.4, 0xe9eaea);
    lifePanel(bx - 0.19, 0.5, bx + 0.19, 0.84, 0.201, 'bins', white, [s * 0.5, 0.2, s * 0.5 + 0.5, 1]);
    box(bx, 0.86, 0, 0.4, 0.05, 0.42, s ? 0xd0602a : 0x2a6ab0);
    lifeDisc(bx, 0.912, 0.04, 0.07, 10, 0x1e1e20);
  }
  if (r() < 0.5) lifeTube([x + 0.12, 0.9, 0.14], [x + 0.13, 0.96, 0.15], 0.03, 0.03, 6, [0xc4352a, 0x3a7a3a, 0xd8d6cf][Math.floor(r() * 3)]);
}
// An A-board: two framed panels hinged at the top, held by a spreader either
// side. kind 0 a chalk menu, 1 a printed menu, 2 a light box lit from inside.
function lifeBoard(...args) {
  return cityPart('Sign', () => drawLifeBoard(...args));
}
function drawLifeBoard(kind, r) {
  const cell = ['chalk', 'menu', 'poster'][kind],
    frame = kind === 2 ? 0xe4e2dc : [0x6b4a32, 0x2a2a2c, 0x8a6a48][Math.floor(r() * 3)],
    H = 0.98,
    foot = 0.22,
    head = 0.035,
    hw = 0.26,
    zf = (y, s) => s * (foot + ((head - foot) * y) / H);
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) lifeTube([e * hw, 0, zf(0, s)], [e * hw, H, zf(H, s)], 0.018, 0.018, 4, frame);
    lifeTube([-hw, 0.11, zf(0.11, s)], [hw, 0.11, zf(0.11, s)], 0.016, 0.016, 4, frame);
    lifeTube([-hw, H - 0.02, zf(H - 0.02, s)], [hw, H - 0.02, zf(H - 0.02, s)], 0.02, 0.02, 4, frame);
    const y0 = 0.13,
      y1 = H - 0.05,
      a = s > 0 ? -hw + 0.02 : hw - 0.02,
      b = -a;
    lifeQuad([a, y0, zf(y0, s)], [b, y0, zf(y0, s)], [b, y1, zf(y1, s)], [a, y1, zf(y1, s)], cell);
  }
  for (const e of [-1, 1]) {
    box(e * 0.15, H - 0.035, 0, 0.06, 0.05, 0.09, 0x8f9396);
    lifeTube([e * (hw - 0.012), 0.42, zf(0.42, -1)], [e * (hw - 0.012), 0.42, zf(0.42, 1)], 0.006, 0.006, 3, 0x8f9396);
  }
  if (kind === 2) lifeFixture(0, 0, 0.16, 0.9);
}
// A pillar post box: red, with a hood over each slot and a blank plate.
function lifePostBox(...args) {
  return cityPart('Mailbox', () => drawLifePostBox(...args));
}
function drawLifePostBox() {
  box(0, 0, 0, 0.46, 0.06, 0.46, 0x5a5c5e);
  box(0, 0.06, 0, 0.42, 1.08, 0.4, 0xc8231c);
  lifePanel(-0.2, 0.5, 0.2, 1.06, 0.201, 'post');
  box(0, 1.14, 0, 0.46, 0.06, 0.44, 0xb01f18);
  lifeLathe(0, 0, [[0.22, 1.2, 0], [0.2, 1.24, 0], [0.12, 1.27, 0], [0, 1.28, 0]], 10, 0xb01f18);
  for (const y of [0.98, 0.86]) box(0, y, 0.21, 0.3, 0.03, 0.05, 0xa81c16);
}
// A row of n bicycles in a steel rack along local x, a cycle parking sign
// at one end.
function lifeCycleRack(n, r) {
  const L = n * 0.6,
    steel = 0x9a9ea2;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.6;
    if (r() < 0.82) at(x, 0, -PI / 2 + (r() - 0.5) * 0.08, () => (typeof bicycleAt === 'function' ? bicycleAt(0, 0, 0) : 0));
    // The front-wheel slot: two hoops on a rail.
    for (const e of [-0.05, 0.05]) lifeTube([x + e, 0.02, 0.38], [x + e, 0.32, 0.48], 0.008, 0.008, 3, steel);
  }
  box(0, 0, 0.42, L, 0.03, 0.06, steel);
  box(0, 0, -0.5, L, 0.03, 0.06, steel);
  pole(L / 2 + 0.2, 0, 0.4, 0.025, 2.05, 0x8f9396, 6);
  lifePanel(L / 2 + 0.02, 1.62, L / 2 + 0.38, 1.98, 0.43, 'cycle');
}

// Kerb items of this file's own kinds (lifePlan), drawn by furnitureDraw.
function lifeDraw(item, r) {
  switch (item.type) {
    case 'lifeBins':
      lifeBins(0, r);
      return;
    case 'lifePost':
      at(0, 0, PI, lifePostBox);
      return;
    case 'lifeCycles':
      lifeCycleRack(item.n, r);
      return;
  }
}
// The ward-wide plan of this file's kerb items, run after the street
// furniture has taken its spots (kerbPlanning in streets-kit.js): recycling
// bins beside the machine pairs, and on main roads post boxes and cyclists'
// parking strips along the kerb where the pavement is wide enough to leave a
// clear walk along the shop fronts. Each road has its own random stream, so
// the plan is the same whatever loads first; it yields between roads.
function* lifePlan() {
  if (!kerb.items) return;
  const machines = [];
  for (const list of kerb.items.values()) for (const item of list) if (item.type === 'vending') machines.push(item);
  for (const item of machines) {
    const r = random(item.seed + 77),
      c = Math.cos(item.angle),
      s = Math.sin(item.angle),
      at2 = (a, b) => [item.u + c * a - s * b, item.v + s * a + c * b];
    for (const e of r() < 0.5 ? [1, -1] : [-1, 1]) {
      const x = e * 1.52,
        z = -0.14,
        spots = [[x - 0.42, z - 0.22], [x + 0.42, z - 0.22], [x - 0.42, z + 0.22], [x + 0.42, z + 0.22], [x, z]].map(([a, b]) => at2(a, b));
      if (!spots.every(([u, v]) => kerbOpen(u, v, 0.06, item.row ?? -1))) continue;
      for (const [u, v] of spots) kerbTake(u, v, 0.22);
      furnitureItem(...at2(x, z), item.angle, 'lifeBins', true, [0.82, 0.44], { seed: Math.floor(r() * 1e6) });
      break;
    }
  }
  yield;
  for (const [row, [k, ...p]] of data.roads.entries()) {
    if (k < 3) continue;
    const rnd = random(row * 7321 + 11);
    edges(p, (a, b, c, d) => {
      const len = Math.hypot(c - a, d - b);
      if (len < 18 || pavedPath(a, b) || pedestrianStreet(a, b)) return;
      const dx = (c - a) / len,
        dz = (d - b) / len,
        seg = [(a + c) / 2, (b + d) / 2, dx, dz],
        w = widths[k],
        angle = Math.atan2(dz, dx),
        [cu, cv] = furnitureAt(seg, 0, 0);
      if (kerbBanned(cu, cv)) return;
      const shops = shoppingArea(cu, cv),
        crossings = typeof roadsCrossSpans === 'function' ? roadsCrossSpans(a, b, c, d, k) : [];
      for (const s of [-1, 1]) {
        const roll = rnd(),
          type = roll < (shops ? 0.34 : 0.18) ? 'lifeCycles' : roll < (shops ? 0.46 : 0.3) ? 'lifePost' : null,
          n = 5 + Math.floor(rnd() * 8),
          shift = rnd() - 0.5;
        if (!type) continue;
        const W = type === 'lifeCycles' ? n * 0.6 + 0.5 : 0.5,
          D = type === 'lifeCycles' ? 1.4 : 0.5,
          x = shift * Math.max(0, len - W - 18);
        if (crossings.some(([p0, q0]) => x + W / 2 > p0 - 2 && x - W / 2 < q0 + 2)) continue;
        // A walk of 1.6 m at least between the item and the building line.
        const zc = w / 2 + 0.45 + D / 2;
        if ([x - W / 2, x, x + W / 2].some((q) => furnitureWall(seg, q, s, w / 2 + 0.1, zc + D / 2 + 1.6) !== null)) continue;
        const spots = [];
        for (let i = -W / 2; i <= W / 2 + 0.01; i += 0.45) for (const j of [-D / 2, 0, D / 2]) spots.push([x + i, zc + j]);
        for (const j of [-D / 2, D / 2]) spots.push([x + W / 2, zc + j]);
        if (!spots.every(([q, t]) => kerbOpen(...furnitureAt(seg, q, s * t), 0.1, row))) continue;
        for (let i = -W / 2; i <= W / 2 + 0.01; i += 0.5) kerbTake(...furnitureAt(seg, x + i, s * zc), Math.max(0.3, D / 2));
        furnitureItem(...furnitureAt(seg, x, s * zc), angle + (s > 0 ? PI : 0), type, true, [W, D], { seed: Math.floor(rnd() * 1e6), n });
      }
    });
    yield;
  }
}
