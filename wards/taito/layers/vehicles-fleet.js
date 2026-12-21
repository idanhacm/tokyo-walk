// Parked vehicles: one painted sheet, one material, and per model an
// instanced near version (within VEHICLE_NEAR m) and far version (drawn to
// VEHICLE_FAR m, and alone casting the shadow and the night reflection).
// car() in src/city.js records each placement; road() asks vehicleStreet()
// where cars, vans and motorbikes stand. Placements come from seeds and from
// the street plan made before any sector loads, so obstacles are the same
// whatever loads first.
const VEHICLE_NEAR = 60,
  VEHICLE_FAR = 205;
const vehicleFleet = {
  models: null,
  placed: new Map(),
  near: null,
  far: null,
  moved: false,
  planning: null,
};
// The sheet: albedo, and a second texture with grime (r), roughness (g),
// metalness (b) and where the body colour applies (a).
function vehicleSheet() {
  const S = 1024,
    make = () => {
      const c = document.createElement('canvas');
      c.width = c.height = S;
      return c.getContext('2d');
    };
  const alb = make(),
    rough = make(),
    metal = make(),
    grime = make(),
    mask = make();
  const rnd = random(90417),
    grey = (v) => {
      const n = Math.round(clamp(v, 0, 1) * 255);
      return 'rgb(' + n + ',' + n + ',' + n + ')';
    };
  for (const c of [grime, mask]) {
    c.fillStyle = '#000';
    c.fillRect(0, 0, S, S);
  }
  const cell = (name, albedo, r, m, paint = 0) => {
    const [x, y, w, h] = vehicleCells[name];
    alb.fillStyle = albedo;
    alb.fillRect(x, y, w, h);
    rough.fillStyle = grey(r);
    rough.fillRect(x, y, w, h);
    metal.fillStyle = grey(m);
    metal.fillRect(x, y, w, h);
    mask.fillStyle = grey(paint);
    mask.fillRect(x, y, w, h);
    return [x, y, w, h];
  };
  const dots = (ctx, x, y, w, h, n, size, style) => {
    ctx.fillStyle = style;
    for (let i = 0; i < n; i++) ctx.fillRect(x + rnd() * w, y + rnd() * h, size * (0.5 + rnd()), size * (0.5 + rnd()));
  };
  // Body paint: a clear coat, with road grime thrown up from below: a film
  // that fades out by half a metre up, fine spatter over it, and faint
  // drips under the window corners.
  {
    const [x, y, w, h] = cell('paint', '#f4f4f2', 0.24, 0, 1);
    const g = grime.createLinearGradient(0, y, 0, y + h * 0.26);
    g.addColorStop(0, 'rgb(215,215,215)');
    g.addColorStop(0.12, 'rgb(150,150,150)');
    g.addColorStop(0.45, 'rgb(48,48,48)');
    g.addColorStop(1, 'rgb(0,0,0)');
    grime.fillStyle = g;
    grime.fillRect(x, y, w, h * 0.26);
    for (let i = 0; i < 5200; i++) {
      const py = y + h * 0.24 * rnd() ** 2.2,
        a = 0.12 + 0.4 * rnd();
      grime.fillStyle = 'rgba(255,255,255,' + a * (1 - (py - y) / (h * 0.24)) + ')';
      grime.fillRect(x + rnd() * w, py, 1 + rnd(), 1 + rnd() * 2);
    }
    for (let i = 0; i < 50; i++) {
      grime.fillStyle = 'rgba(255,255,255,0.06)';
      const px = x + rnd() * w,
        py = y + h * (0.3 + rnd() * 0.22);
      grime.fillRect(px, py - 40 * rnd(), 1.5, 20 + 40 * rnd());
    }
    dots(alb, x, y, w, h, 9000, 1, 'rgba(0,0,0,0.025)');
    // Light scratches where hands, bags and doors meet the paint: round the
    // handles and along the sills, fine strokes that dull the clear coat.
    for (let i = 0; i < 70; i++) {
      const px = x + rnd() * w,
        py = y + h * (rnd() < 0.6 ? 0.4 + rnd() * 0.12 : 0.12 + rnd() * 0.1),
        a = (rnd() - 0.5) * 0.6,
        l = 4 + rnd() * 14;
      grime.strokeStyle = 'rgba(255,255,255,' + (0.1 + 0.15 * rnd()) + ')';
      grime.lineWidth = 0.6;
      grime.beginPath();
      grime.moveTo(px, py);
      grime.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
      grime.stroke();
    }
  }
  // Tinted glass: a dark mirror for the sky and the street.
  cell('glass', '#99a2aa', 0.03, 0.88);
  cell('trim', '#1b1c1e', 0.6, 0.0);
  cell('chrome', '#dfe2e5', 0.12, 1);
  cell('under', '#0c0c0d', 0.95, 0);
  cell('amber', '#c86a12', 0.08, 0.1);
  // The clear lens where a head lamp wraps round the corner, over a dark
  // housing and a bright reflector.
  cell('headPlain', '#4d565d', 0.04, 0.85);
  cell('tailPlain', '#8e1414', 0.1, 0.2);
  // Headlamp under a clear lens: a black bezel, two projector bowls in
  // chrome reflectors, a lamp strip along the bottom and the indicator at
  // the outer end.
  {
    const [x, y, w, h] = cell('head', '#1c2024', 0.06, 0.8);
    const g = alb.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#30363b');
    g.addColorStop(0.5, '#1a1e22');
    g.addColorStop(1, '#262b30');
    alb.fillStyle = g;
    alb.fillRect(x, y, w, h);
    for (const [cx, r] of [
      [0.2, 0.34],
      [0.47, 0.3],
    ]) {
      const px = x + w * cx,
        py = y + h * 0.44,
        R = h * r;
      const p = alb.createRadialGradient(px, py, 1, px, py, R);
      p.addColorStop(0, '#0d1013');
      p.addColorStop(0.42, '#3e4850');
      p.addColorStop(0.55, '#e3e9ee');
      p.addColorStop(0.8, '#9ba6af');
      p.addColorStop(1, '#5b656d');
      alb.fillStyle = p;
      alb.beginPath();
      alb.arc(px, py, R, 0, 2 * PI);
      alb.fill();
    }
    alb.fillStyle = '#c9d2d8';
    alb.fillRect(x + w * 0.62, y + h * 0.2, w * 0.18, h * 0.46);
    alb.fillStyle = '#f2f5f7';
    alb.fillRect(x + w * 0.06, y + h * 0.8, w * 0.76, h * 0.08);
    alb.fillStyle = '#c0711c';
    alb.fillRect(x + w * 0.84, y + h * 0.18, w * 0.13, h * 0.62);
    rough.fillStyle = grey(0.05);
    rough.fillRect(x, y, w, h);
  }
  // Tail lamp: a red lens over darker cells, a clear reversing lamp inboard.
  {
    // Tail lamp: a deep red lens over a reflector, a brighter core where
    // the lamps sit (a band along the middle, light guides along the edges),
    // fine ribs in the lens, and the white of the reversing lamp inboard.
    const [x, y, w, h] = cell('tail', '#8a1410', 0.08, 0.25);
    const g = alb.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#7a130f');
    g.addColorStop(0.5, '#5e0e0b');
    g.addColorStop(1, '#420908');
    alb.fillStyle = g;
    alb.fillRect(x, y, w, h);
    const core = alb.createLinearGradient(0, y + h * 0.32, 0, y + h * 0.68);
    core.addColorStop(0, 'rgba(214,40,28,0)');
    core.addColorStop(0.5, 'rgba(226,46,32,1)');
    core.addColorStop(1, 'rgba(214,40,28,0)');
    alb.fillStyle = core;
    alb.fillRect(x + w * 0.18, y + h * 0.32, w * 0.8, h * 0.36);
    alb.fillStyle = '#c8261b';
    alb.fillRect(x + w * 0.2, y + h * 0.12, w * 0.76, h * 0.07);
    alb.fillRect(x + w * 0.2, y + h * 0.81, w * 0.76, h * 0.06);
    for (let i = 4; i < w; i += 7) {
      alb.fillStyle = 'rgba(20,0,0,0.22)';
      alb.fillRect(x + i, y, 1.5, h);
    }
    for (let i = 8; i < h; i += 12) {
      alb.fillStyle = 'rgba(30,0,0,0.3)';
      alb.fillRect(x, y + i, w, 2);
    }
    alb.fillStyle = '#b7b9ba';
    alb.fillRect(x + 2, y + h * 0.3, w * 0.13, h * 0.4);
  }
  // Grille: dark horizontal slats.
  {
    const [x, y, w, h] = cell('grille', '#0f1011', 0.5, 0.3);
    for (let i = 4; i < h; i += 9) {
      alb.fillStyle = '#34373a';
      alb.fillRect(x, y + i, w, 3);
    }
  }
  // Number plates: a pressed aluminium panel with an embossed rim, two bolts
  // at the top (a sealing cap over the left one), the characters pressed in
  // and blurred past reading: a small line at the top (a place name and a
  // class number), a kana at the left and four large digits in two pairs.
  // White with green characters for private cars, yellow with black for kei
  // cars, green with white for commercial vehicles and black with yellow for
  // kei commercial ones; the plate a two-wheeler carries is the white one.
  const plate = (name, bg, ink, seed) => {
    const [x, y, w, h] = cell(name, bg, 0.42, 0.15),
      r = random(seed);
    alb.save();
    alb.beginPath();
    alb.rect(x, y, w, h);
    alb.clip();
    // The rim pressed up round the edge, and its shadow inside.
    alb.strokeStyle = 'rgba(255,255,255,0.28)';
    alb.lineWidth = 2;
    alb.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
    alb.strokeStyle = 'rgba(0,0,0,0.25)';
    alb.lineWidth = 1.5;
    alb.strokeRect(x + 5.5, y + 5.5, w - 11, h - 11);
    // The characters are drawn small and scaled up smooth, which blurs them
    // the same in every browser (no canvas filters).
    const q = 4,
      ink2 = document.createElement('canvas');
    ink2.width = w / q;
    ink2.height = h / q;
    const c2 = ink2.getContext('2d');
    c2.scale(1 / q, 1 / q);
    c2.fillStyle = ink;
    c2.strokeStyle = ink;
    c2.lineCap = 'round';
    const bar = (bx, by, bw, bh) => c2.fillRect(bx * w, by * h, bw * w, bh * h);
    // Top line, small: a few marks of a place name, a gap, three small
    // digits, merged into a soft line.
    const n = 2 + Math.floor(r() * 2);
    c2.globalAlpha = 0.75;
    for (let i = 0; i < n; i++) bar(0.29 + i * 0.085, 0.17 + 0.02 * r(), 0.062, 0.15);
    bar(0.31 + n * 0.085 + 0.04, 0.17, 0.15, 0.13);
    c2.globalAlpha = 1;
    // The kana: a loop at the left.
    c2.lineWidth = 0.03 * w;
    c2.beginPath();
    c2.arc(w * 0.11, h * 0.66, h * 0.1, 0.4 + r(), 5.4);
    c2.stroke();
    // Four large digits as two pairs with a dash between: the strokes of a
    // pressed figure each, a soft mark of the right size.
    c2.lineWidth = 0.034 * w;
    // Each figure a soft mark of strokes in no figure's shape: a frame
    // open on a random side with a stroke across it at a random height.
    const digit = (cx) => {
      const X = (u) => (cx + u * 0.1) * w,
        Y = (v) => (0.45 + v * 0.42) * h,
        open = Math.floor(r() * 4),
        across = 0.3 + 0.4 * r();
      const corners = [[0.15, 0], [0.85, 0], [0.85, 1], [0.15, 1]];
      c2.beginPath();
      for (let i = 0; i < 4; i++) {
        if (i === open) continue;
        const [a, b] = [corners[i], corners[(i + 1) % 4]];
        c2.moveTo(X(a[0]), Y(a[1]));
        c2.lineTo(X(b[0]), Y(b[1]));
      }
      c2.moveTo(X(0.15), Y(across));
      c2.lineTo(X(0.85), Y(across + 0.1 * (r() - 0.5)));
      c2.stroke();
    };
    for (const cx of [0.24, 0.37, 0.6, 0.73]) digit(cx);
    bar(0.5, 0.64, 0.05, 0.05);
    alb.imageSmoothingEnabled = true;
    alb.globalAlpha = 0.85;
    alb.drawImage(ink2, x, y, w, h);
    alb.globalAlpha = 1;
    // Bolts, the left one under a sealing cap.
    for (const [cx, rr, c] of [
      [0.16, 0.075, '#b9bbbd'],
      [0.84, 0.05, '#8d8f91'],
    ]) {
      alb.fillStyle = c;
      alb.beginPath();
      alb.arc(x + w * cx, y + h * 0.2, h * rr, 0, 2 * PI);
      alb.fill();
    }
    alb.restore();
    // A shade of road dust over the lower half.
    const gr = grime.createLinearGradient(0, y + h * 0.4, 0, y + h);
    gr.addColorStop(0, 'rgb(0,0,0)');
    gr.addColorStop(1, 'rgb(70,70,70)');
    grime.fillStyle = gr;
    grime.fillRect(x, y, w, h);
  };
  plate('plateW', '#e4e5df', '#1d4f30', 3101);
  plate('plateY', '#e2bb1c', '#151515', 3102);
  plate('plateG', '#1f5734', '#e9ebe6', 3103);
  plate('plateB', '#18191a', '#dcb424', 3104);
  plate('plate', '#e4e5df', '#1d4f30', 3105);
  cell('plateLamp', '#c9ccce', 0.05, 0.3);
  cell('ledHead', '#e6ecf0', 0.05, 0.15);
  cell('ledTail', '#d22a1e', 0.06, 0.15);
  // The vacancy sign: two characters ("vacant car") in red LED dots on black.
  {
    const [x, y, w, h] = cell('vacant', '#060606', 0.3, 0);
    const dw = 32,
      dh = 16,
      c = document.createElement('canvas');
    c.width = dw;
    c.height = dh;
    const t = c.getContext('2d');
    t.fillStyle = '#000';
    t.fillRect(0, 0, dw, dh);
    t.fillStyle = '#fff';
    t.textBaseline = 'middle';
    t.font = 'bold 15px sans-serif';
    t.fillText('空車', 1, dh / 2 + 1, 30);
    const px = t.getImageData(0, 0, dw, dh).data,
      sx = w / dw,
      sy = h / dh;
    for (let j = 0; j < dh; j++)
      for (let i = 0; i < dw; i++) {
        const on = px[(j * dw + i) * 4] > 110;
        alb.fillStyle = on ? '#ff3b26' : '#1a0c0a';
        alb.beginPath();
        alb.arc(x + (i + 0.5) * sx, y + (j + 0.5) * sy, Math.min(sx, sy) * (on ? 0.46 : 0.3), 0, 2 * PI);
        alb.fill();
      }
  }
  // Tread: circumferential grooves and sipes.
  {
    const [x, y, w, h] = cell('tread', '#1d1d1f', 0.88, 0);
    alb.fillStyle = '#0b0b0c';
    for (const f of [0.28, 0.5, 0.72]) alb.fillRect(x, y + h * f - 2, w, 4);
    for (let i = 0; i < w; i += 7) alb.fillRect(x + i, y + h * 0.1, 2, h * 0.16);
    alb.fillStyle = '#2b2b2d';
    alb.fillRect(x, y, w, 4);
    alb.fillRect(x, y + h - 4, w, 4);
  }
  cell('seat', '#141416', 0.42, 0);
  // The lower grille: a black honeycomb. The high stop lamp: a red lens.
  {
    const [x, y, w, h] = cell('honey', '#08090a', 0.55, 0.05);
    alb.fillStyle = '#25282b';
    for (let j = 0; j < h; j += 7)
      for (let i = (j / 7) % 2 ? 4 : 0; i < w; i += 8) {
        alb.beginPath();
        alb.arc(x + i + 4, y + j + 3.5, 2.6, 0, 2 * PI);
        alb.fill();
      }
    alb.fillStyle = '#08090a';
    for (let j = 0; j < h; j += 7)
      for (let i = (j / 7) % 2 ? 4 : 0; i < w; i += 8) {
        alb.beginPath();
        alb.arc(x + i + 4, y + j + 4.2, 1.9, 0, 2 * PI);
        alb.fill();
      }
  }
  cell('stop', '#8e1414', 0.1, 0.2);
  cell('roofLamp', '#e9dfc2', 0.25, 0);
  cell('cloth', '#d6d6d6', 0.72, 0);
  // The destination display: a route number and a generic place name
  // ("station front") in amber LED dots on black.
  {
    const [x, y, w, h] = cell('dest', '#060606', 0.3, 0);
    const dw = 96,
      dh = 16,
      c = document.createElement('canvas');
    c.width = dw;
    c.height = dh;
    const t = c.getContext('2d');
    t.fillStyle = '#000';
    t.fillRect(0, 0, dw, dh);
    t.fillStyle = '#fff';
    t.textBaseline = 'middle';
    t.font = 'bold 15px sans-serif';
    t.fillText('21', 2, dh / 2 + 1);
    t.font = 'bold 14px sans-serif';
    t.fillText('駅前', 34, dh / 2 + 1, 58);
    const px = t.getImageData(0, 0, dw, dh).data,
      sx = w / dw,
      sy = h / dh;
    for (let j = 0; j < dh; j++)
      for (let i = 0; i < dw; i++) {
        const on = px[(j * dw + i) * 4] > 110;
        alb.fillStyle = on ? '#ffa62e' : '#1a1410';
        alb.beginPath();
        alb.arc(x + (i + 0.5) * sx, y + (j + 0.5) * sy, Math.min(sx, sy) * (on ? 0.48 : 0.3), 0, 2 * PI);
        alb.fill();
      }
  }
  {
    const [x, y, w, h] = cell('engine', '#3a3c40', 0.45, 0.6);
    for (let i = 3; i < h; i += 7) {
      alb.fillStyle = '#1c1d20';
      alb.fillRect(x, y + i, w, 3);
    }
  }
  // Guard mesh behind a kei truck cab.
  {
    const [x, y, w, h] = cell('mesh', '#0e0e0f', 0.6, 0.2);
    alb.fillStyle = '#56595d';
    for (let i = 2; i < w; i += 10) alb.fillRect(x + i, y, 3, h);
    for (let i = 2; i < h; i += 16) alb.fillRect(x, y + i, w, 2);
  }
  // Drop sides of a truck bed: pressed horizontal ribs, body coloured.
  {
    const [x, y, w, h] = cell('bed', '#f0f0ee', 0.35, 0, 1);
    for (let i = 6; i < h; i += 14) {
      alb.fillStyle = 'rgba(0,0,0,0.22)';
      alb.fillRect(x, y + i, w, 2);
      alb.fillStyle = 'rgba(255,255,255,0.4)';
      alb.fillRect(x, y + i + 2, w, 2);
    }
    const g = grime.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgb(90,90,90)');
    g.addColorStop(1, 'rgb(10,10,10)');
    grime.fillStyle = g;
    grime.fillRect(x, y, w, h);
  }
  // Aluminium box panels with vertical ribs, joined every metre or so at a
  // post with a column of rivets, rows of rivets along the top and foot, and
  // panels of slightly different sheen.
  {
    const [x, y, w, h] = cell('box', '#c7cbcf', 0.36, 0.55);
    for (let i = 0; i < w; i += 64) {
      alb.fillStyle = 'rgba(255,255,255,' + (0.03 + 0.05 * rnd()) + ')';
      alb.fillRect(x + i, y, 64, h);
    }
    for (let i = 0; i < w; i += 16) {
      if (i % 64 === 0) continue;
      alb.fillStyle = '#9ea3a8';
      alb.fillRect(x + i, y, 3, h);
      alb.fillStyle = '#e3e6e9';
      alb.fillRect(x + i + 3, y, 2, h);
    }
    for (let i = 0; i < w; i += 64) {
      alb.fillStyle = '#8b9095';
      alb.fillRect(x + i, y, 2, h);
      alb.fillStyle = '#d9dde0';
      alb.fillRect(x + i + 2, y, 4, h);
      alb.fillStyle = '#7d8287';
      alb.fillRect(x + i + 6, y, 1, h);
      for (let j = 6; j < h; j += 13) {
        alb.fillStyle = '#7a7f84';
        alb.fillRect(x + i + 3, y + j + 1, 2.2, 2.2);
        alb.fillStyle = '#eef0f2';
        alb.fillRect(x + i + 3, y + j, 1.6, 1.4);
      }
    }
    for (const j of [5, h - 8])
      for (let i = 4; i < w; i += 9) {
        alb.fillStyle = '#7a7f84';
        alb.fillRect(x + i, y + j + 1, 2.2, 2.2);
        alb.fillStyle = '#eef0f2';
        alb.fillRect(x + i, y + j, 1.6, 1.4);
      }
    const g = grime.createLinearGradient(0, y, 0, y + h * 0.3);
    g.addColorStop(0, 'rgb(150,150,150)');
    g.addColorStop(1, 'rgb(0,0,0)');
    grime.fillStyle = g;
    grime.fillRect(x, y, w, h * 0.3);
  }
  // Wheel faces: tyre sidewall ring around alloy spokes, a steel wheel with
  // a cover, a black steel van wheel, and a two-wheeler's cast wheel.
  for (const name of ['alloy', 'steel', 'van', 'spoke']) {
    const [x, y, w] = cell(name, '#141415', 0.85, 0),
      cx = x + w / 2,
      cy = y + w / 2,
      R = w / 2 - 3;
    const disc = (ctx, r, style) => {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 2 * PI);
      ctx.fill();
    };
    const rim = name === 'spoke' ? 0.72 : 0.6;
    disc(alb, R, '#1a1a1b');
    disc(alb, R * 0.97, '#232325');
    alb.strokeStyle = '#2e2e30';
    alb.lineWidth = 2;
    alb.beginPath();
    alb.arc(cx, cy, R * 0.8, 0, 2 * PI);
    alb.stroke();
    disc(rough, R * rim, grey(name === 'van' ? 0.45 : 0.3));
    disc(metal, R * rim, grey(name === 'van' ? 0.3 : 0.9));
    // Moulded lettering round the sidewall in two arcs, glyphs of strokes
    // in no alphabet's shapes, so nothing reads; a size band in smaller
    // marks, and the bead line.
    if (name !== 'spoke') {
      const lr = random(4471 + name.length);
      for (const [a0, a1, hgt, rad] of [[-2.55, -0.6, 0.075, 0.83], [0.75, 2.4, 0.075, 0.83], [-0.45, 0.55, 0.04, 0.86], [2.6, 3.5, 0.04, 0.86]]) {
        let a = a0;
        while (a < a1) {
          const gw = (0.6 + 0.6 * lr()) * hgt * 0.6;
          alb.save();
          alb.translate(cx + Math.cos(a) * R * rad, cy + Math.sin(a) * R * rad);
          alb.rotate(a + PI / 2);
          alb.fillStyle = lr() < 0.5 ? '#3a3a3d' : '#343437';
          const W = R * gw,
            Hh = R * hgt,
            st = Math.max(1, R * 0.012);
          alb.fillRect(-W / 2, -Hh / 2, st, Hh);
          if (lr() < 0.7) alb.fillRect(-W / 2, -Hh / 2 + Hh * Math.floor(lr() * 3) * 0.45, W, st);
          if (lr() < 0.6) alb.fillRect(W / 2 - st, -Hh / 2, st, Hh * (0.5 + 0.5 * lr()));
          if (lr() < 0.3) alb.fillRect(-W / 2, Hh / 2 - st, W, st);
          alb.restore();
          a += (gw * 1.35) / rad + (lr() < 0.15 ? 0.08 : 0);
        }
      }
      alb.strokeStyle = '#2b2b2d';
      alb.lineWidth = 1.5;
      alb.beginPath();
      alb.arc(cx, cy, R * 0.68, 0, 2 * PI);
      alb.stroke();
    }
    if (name === 'alloy' || name === 'spoke') {
      disc(alb, R * rim, '#b9bec3');
      disc(alb, R * rim * 0.9, '#2a2c2f');
      if (name === 'alloy') {
        // The brake disc behind the spokes: a ground iron ring on its hat,
        // and the caliper over it.
        const g = alb.createRadialGradient(cx, cy, R * 0.18, cx, cy, R * rim * 0.84);
        g.addColorStop(0, '#3a3c3f');
        g.addColorStop(0.35, '#5e6266');
        g.addColorStop(0.7, '#7c8085');
        g.addColorStop(1, '#55585c');
        disc(alb, R * rim * 0.84, g);
        disc(alb, R * 0.3, '#2c2e31');
        disc(rough, R * rim * 0.84, grey(0.42));
        alb.fillStyle = '#1d1e20';
        alb.beginPath();
        alb.arc(cx, cy, R * rim * 0.86, -2.2, -1.2);
        alb.arc(cx, cy, R * rim * 0.55, -1.2, -2.2, true);
        alb.fill();
      }
      const spokes = name === 'alloy' ? 5 : 3;
      alb.fillStyle = '#c3c8cd';
      for (let i = 0; i < spokes; i++) {
        const a = (i * 2 * PI) / spokes;
        alb.save();
        alb.translate(cx, cy);
        alb.rotate(a);
        alb.beginPath();
        alb.moveTo(-R * 0.07, 0);
        alb.lineTo(-R * 0.1, R * rim * 0.9);
        alb.lineTo(R * 0.1, R * rim * 0.9);
        alb.lineTo(R * 0.07, 0);
        alb.fill();
        alb.restore();
      }
      disc(alb, R * 0.16, '#aeb3b8');
      disc(alb, R * 0.07, '#53575b');
    } else if (name === 'steel') {
      disc(alb, R * rim, '#a9aeb3');
      alb.fillStyle = '#4b4f53';
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6;
        alb.beginPath();
        alb.ellipse(cx + Math.cos(a) * R * 0.42, cy + Math.sin(a) * R * 0.42, R * 0.04, R * 0.1, a + PI / 2, 0, 2 * PI);
        alb.fill();
      }
      disc(alb, R * 0.2, '#c3c7cb');
    } else {
      disc(alb, R * rim, '#2c2e31');
      alb.fillStyle = '#111';
      for (let i = 0; i < 6; i++) {
        const a = (i * PI) / 3;
        alb.beginPath();
        alb.arc(cx + Math.cos(a) * R * 0.38, cy + Math.sin(a) * R * 0.38, R * 0.07, 0, 2 * PI);
        alb.fill();
      }
      disc(alb, R * 0.22, '#b4b8bc');
      disc(rough, R * 0.22, grey(0.3));
      disc(metal, R * 0.22, grey(0.8));
    }
    // Brake dust on the rim.
    disc(grime, R * rim, 'rgb(90,90,90)');
  }
  const a = alb.getImageData(0, 0, S, S).data,
    r = rough.getImageData(0, 0, S, S).data,
    m = metal.getImageData(0, 0, S, S).data,
    gm = grime.getImageData(0, 0, S, S).data,
    k = mask.getImageData(0, 0, S, S).data;
  const colour = new Uint8Array(S * S * 4),
    surface = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S * 4; i += 4) {
    colour[i] = a[i];
    colour[i + 1] = a[i + 1];
    colour[i + 2] = a[i + 2];
    colour[i + 3] = 255;
    surface[i] = gm[i];
    surface[i + 1] = r[i];
    surface[i + 2] = m[i];
    surface[i + 3] = k[i];
  }
  const texture = (data, srgb) => {
    const t = new T.DataTexture(data, S, S, T.RGBAFormat);
    t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  return [texture(colour, true), texture(surface, false)];
}
// The shared material. Each instance carries its paint colour and a finish
// (metalness of the paint, how dirty). The street's light field adds contact
// shade and lamp light as on every other surface (materials.js lightShader).
// Paint and glass are shaded in vehicles-shading.js: near versions (near)
// trace the cabin and mirror the street, driven ones (driver) seat a driver.
function vehicleMaterial(map, surface, far, { near = !far, driver = false, reach = 48 } = {}) {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    roughnessMap: surface,
    metalnessMap: surface,
    roughness: 1,
    metalness: 1,
  });
  const lod = { value: new T.Vector2(far ? VEHICLE_NEAR ** 2 : 0, far ? VEHICLE_FAR ** 2 : VEHICLE_NEAR ** 2) };
  m.userData.lod = lod;
  const lit = typeof localLighting === 'object',
    shaded = typeof vehicleShadingHead === 'function';
  m.onBeforeCompile = (shader) => {
    shader.uniforms.vehicleLod = lod;
    if (lit) {
      shader.uniforms.streetCenter = localLighting.center;
      shader.uniforms.lampPower = localLighting.amount;
      shader.uniforms.streetField = localLighting.field;
    }
    if (shaded) {
      shader.uniforms.vehicleLook = vehicleLook;
      shader.uniforms.vehicleRainOn = vehicleRain;
      if (near) Object.assign(shader.uniforms, vehicleCabinUniforms, (lit && vehicleStreetUniforms()) || {});
    }
    const cabin = shaded && near;
    shader.vertexShader =
      'attribute vec3 vehicleTint;\nattribute vec2 vehicleFinish;\nvarying vec3 vVehicleTint;\nvarying vec2 vVehicleFinish;\nvarying vec3 vVehicleSite;\nuniform vec2 vehicleLod;\n' +
      (cabin ? 'attribute float vehicleKind;\nvarying float vVehicleKind;\nvarying vec3 vVehicleLocal;\nvarying vec3 vVehicleEye;\nvarying vec2 vVehicleFwd;\n' : '') +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  vVehicleTint = vehicleTint;
  vVehicleFinish = vehicleFinish;
  #ifdef USE_INSTANCING
  mat4 vehicleW = modelMatrix * instanceMatrix;
  vec2 vehicleAway = vehicleW[3].xz - cameraPosition.xz;
  float vehicleD = dot(vehicleAway, vehicleAway);
  if (vehicleD < vehicleLod.x || vehicleD >= vehicleLod.y) gl_Position = vec4(0., 0., -2., 1.);
  #else
  mat4 vehicleW = modelMatrix;
  #endif
  vVehicleSite = (vehicleW * vec4(transformed, 1.)).xyz;` +
          (cabin
            ? `
  vVehicleKind = vehicleKind;
  vVehicleLocal = position;
  vVehicleEye = transpose(mat3(vehicleW)) * (cameraPosition - vehicleW[3].xyz);
  vVehicleFwd = normalize(vehicleW[0].xz);`
            : ''),
      );
    const body = shaded ? vehicleShadingBody(near, driver, reach) : '';
    shader.fragmentShader =
      'varying vec3 vVehicleTint;\nvarying vec2 vVehicleFinish;\nvarying vec3 vVehicleSite;\n' +
      (lit ? 'uniform vec2 streetCenter;\nuniform float lampPower;\nuniform sampler2D streetField;\n' : '') +
      shader.fragmentShader
        .replace('void main() {', (shaded ? vehicleShadingHead(near, lit) : '') + '\nvoid main() {')
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
  float vehiclePaint = texelRoughness.a;
  // Road dust the body carries in the blue of its vertex colour (paint only).
  float vehicleDustOn = vehiclePaint * step(.999, min(vColor.r, vColor.g)),
    vehicleDust = vehicleDustOn * clamp(1. - vColor.b, 0., .5) * 2. * vehicleLook.w;
  diffuseColor.b /= mix(1., max(vColor.b, .5), vehicleDustOn);
  float vehicleGrime = clamp(texelRoughness.r * vVehicleFinish.y + vehicleDust * (.3 + .7 * vVehicleFinish.y), 0., 1.);
  // The glass cell, sampled at one point (vehicleCells.glass).
  float vehicleGlass = step(abs(vMapUv.x - .5625) + abs(vMapUv.y - .0625), .004);
  // Lamp lenses (head, tail and the plain lenses): a clear cover that
  // mirrors the street over what lies behind it.
  float vehicleLens = step(.625, vMapUv.x) * step(vMapUv.x, .875) * step(.0625, vMapUv.y) * step(vMapUv.y, .125)
    + step(abs(vMapUv.y - .03125), .004) * (step(abs(vMapUv.x - .84375), .004) + step(abs(vMapUv.x - .90625), .004) + step(abs(vMapUv.x - .96875), .004))
    + step(abs(vMapUv.y - .78125), .004) * (step(abs(vMapUv.x - .53125), .004) + step(abs(vMapUv.x - .59375), .004));
  diffuseColor.rgb *= mix(vec3(1.), vVehicleTint, vehiclePaint);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .18, .155) * (.7 + .3 * diffuseColor.rgb), vehicleGrime * .85);
  metalnessFactor = mix(metalnessFactor, vVehicleFinish.x, vehiclePaint * (1. - vehicleGrime));
  // The paint's age, from the finish: older paint is duller and a little
  // faded towards grey.
  float vehicleAge = fract(vVehicleFinish.y * 7.31 + vVehicleTint.g * 3.7) * vehiclePaint * vehicleLook.w;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))) * 1.04, vehicleAge * .14);
  roughnessFactor = clamp(roughnessFactor + vehicleGrime * .5 + vehicleAge * .1, .04, 1.);
  ${shaded ? 'diffuseColor.rgb *= 1. - vehicleGlass;\n  metalnessFactor *= 1. - vehicleGlass;\n  roughnessFactor = mix(roughnessFactor, .05, vehicleGlass);\n  // Wet tyres in the rain: darker, with a sheen.\n  float vehicleTyre = step(.625, vMapUv.x) * step(vMapUv.x, .875) * step(.125, vMapUv.y) * step(vMapUv.y, .1875) * vehicleRainOn;\n  diffuseColor.rgb *= 1. - .35 * vehicleTyre;\n  roughnessFactor = mix(roughnessFactor, .32, vehicleTyre);' : ''}`,
        )
        .replace(
          '#include <opaque_fragment>',
          lit
            ? `${body}
  vec2 vehicleUV = (vVehicleSite.xz - streetCenter) / 96. + .5;
  vec3 vehicleField = texture2D(streetField, clamp(vehicleUV, 0., 1.)).rgb;
  float vehicleNearField = 1. - smoothstep(24., 35., distance(vVehicleSite.xz, cameraPosition.xz));
  // Low down the body sees the dark road and the shade under it, the more
  // so where it turns to face down.
  float vehicleLow = 1. - (.34 + .16 * clamp(-inverseTransformDirection(normal, viewMatrix).y, 0., 1.)) * exp(-max(vVehicleSite.y, 0.) * 2.9);
  float vehicleAO = mix(vehicleLow, mix(vehicleField.r, 1., .4), (1. - smoothstep(0., .75, vVehicleSite.y)) * vehicleNearField);
  float vehicleLamp = lampPower * .88 * vehicleNearField * vehicleField.g * exp(-abs(vVehicleSite.y - 2.5) * .38);
  outgoingLight = outgoingLight * mix(.26, 1., vehicleAO) + diffuseColor.rgb * (1. - metalnessFactor) * vec3(1., .49, .18) * vehicleLamp;
  #include <opaque_fragment>`
            : `${body}
  outgoingLight *= 1. - .3 * exp(-max(vVehicleSite.y, 0.) * 3.2);
  #include <opaque_fragment>`,
        );
    if (typeof canyonShader === 'function') canyonShader(shader, 'vVehicleSite');
  };
  m.customProgramCacheKey = () => 'vehicle' + (lit ? 1 : 0) + (near ? 'n' : 'f') + (driver ? 'd' : '');
  return m;
}
// Small two-wheelers cast too small a shadow to see from afar: the near
// shadow map (±49 m, redrawn every 12 m walked) draws only those that may
// stand within VEHICLE_SHADOW_REACH m of the walker until its next redraw,
// so every shadow within 60 m stays as it was. list: [distance, ...] sorted
// near to far when the instances were laid (refilled every 10 m walked);
// the far map, redrawn every 48 m, keeps them all.
const VEHICLE_SHADOW_REACH = 60 + 12 + 10 + 4;
function vehicleShadowReach(mesh, list) {
  let n = 0;
  while (n < list.length && list[n][0] < VEHICLE_SHADOW_REACH) n++;
  mesh.userData.shadowCount = Math.min(n, mesh.count);
  if (mesh.userData.shadowReach) return;
  mesh.userData.shadowReach = true;
  mesh.onBeforeShadow = (r, o, cam, shadowCam) => {
    o.userData.shadowKeep = o.count;
    if (shadowCam === sun.shadow.camera) o.count = o.userData.shadowCount;
  };
  mesh.onAfterShadow = (r, o) => (o.count = o.userData.shadowKeep);
}
function vehicleInstanced(geo, material, cap, far) {
  geo.setAttribute('vehicleTint', new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
  geo.setAttribute('vehicleFinish', new T.InstancedBufferAttribute(new Float32Array(cap * 2), 2));
  const mesh = new T.InstancedMesh(geo, material, cap);
  mesh.count = 0;
  mesh.visible = false;
  mesh.receiveShadow = true;
  mesh.castShadow = far;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  if (far) {
    if (typeof reflectWard === 'function') mesh.layers.enable(1);
    // The far version stands in for every car in the reflection capture.
    mesh.onBeforeRender = (r, s, cam) => {
      const main = cam === camera,
        at = vehicleFleet.at;
      material.userData.lod.value.set(main ? VEHICLE_NEAR ** 2 : 0, main ? VEHICLE_FAR ** 2 : 1e12);
      // Refill the instances every 10 m walked, after this frame is drawn.
      if (main && at && !vehicleFleet.pending && Math.hypot(player.x - at[0], player.z - at[1]) > 10) {
        vehicleFleet.pending = true;
        setTimeout(() => {
          vehicleFleet.pending = false;
          vehicleStream();
        }, 0);
      }
    };
  }
  scene.add(mesh);
  return mesh;
}
function vehicleReady() {
  if (vehicleFleet.models) return true;
  if (typeof T === 'undefined' || !renderer) return false;
  const [map, surface] = vehicleSheet();
  vehicleFleet.near = vehicleMaterial(map, surface, false);
  vehicleFleet.far = vehicleMaterial(map, surface, true);
  vehicleFleet.models = vehicleBuild();
  if (typeof vehicleShadowMesh === 'function') vehicleFleet.shadow = vehicleShadowMesh(480);
  for (const m of vehicleFleet.models) {
    if (typeof vehicleKindOf === 'function') vehicleKindOf(m.high, m.name);
    m.nearMesh = vehicleInstanced(m.high, vehicleFleet.near, m.spec.bike ? 96 : 48, false);
    m.farMesh = vehicleInstanced(m.low, vehicleFleet.far, m.spec.bike ? 320 : 256, true);
  }
  return true;
}
const vehicleIndex = (name) => vehicleFleet.models.findIndex((m) => m.name === name);
// Paint colours seen parked in Tokyo: mostly white, pearl, silver and black.
const vehiclePalettes = {
  car: [
    [0xf2f2ef, 0.04, 22], [0xe9e7df, 0.3, 14], [0xa9adb1, 0.7, 14], [0x15171a, 0.25, 14], [0x5c6166, 0.6, 6],
    [0x1f2d4a, 0.45, 5], [0x8c1c1c, 0.35, 4], [0xb8ab90, 0.5, 4], [0x4a2f2a, 0.4, 3], [0x2f4a3c, 0.4, 2], [0x8aa2b8, 0.4, 2],
  ],
  kei: [
    [0xf2f2ef, 0.04, 18], [0xe9e7df, 0.3, 12], [0xa9adb1, 0.7, 10], [0x15171a, 0.25, 10], [0xbfd8cf, 0.1, 6],
    [0xe8d3c8, 0.1, 5], [0xb7cde0, 0.15, 5], [0xeee0a6, 0.05, 4], [0x8a4b3a, 0.3, 3], [0xb3261e, 0.3, 3], [0x5b4a3e, 0.4, 3],
  ],
  work: [[0xf4f4f2, 0.03, 30], [0xeceae4, 0.06, 10], [0xb0b4b8, 0.65, 6], [0x23324c, 0.3, 1]],
  taxi: [[0x111214, 0.3, 8], [0x1d2440, 0.4, 6], [0xe2b72a, 0.1, 3], [0xd65a1e, 0.1, 2], [0x2d5a3e, 0.2, 2], [0x6b1f24, 0.3, 2], [0xf2f2ef, 0.05, 2]],
  bike: [[0xf2f2ef, 0.05, 6], [0x15171a, 0.2, 7], [0xb3261e, 0.3, 4], [0x23407a, 0.3, 3], [0xa9adb1, 0.7, 3], [0x6f7378, 0.3, 2], [0xd8cfb2, 0.1, 2], [0x8fb3c4, 0.2, 2]],
};
function vehiclePaint(model, rnd) {
  const name = vehicleFleet.models[model].name,
    list = vehiclePalettes[
      name === 'taxi' ? 'taxi' : name === 'scooter' || name === 'scooterBox' || name === 'motorbike' ? 'bike' : ['keiVan', 'van', 'keiTruck', 'boxTruck'].includes(name) ? 'work' : name === 'keiBox' ? 'kei' : 'car'
    ];
  let pick = rnd() * list.reduce((s, c) => s + c[2], 0);
  for (const [hex, metal, weight] of list) if ((pick -= weight) <= 0) return [hex, metal];
  return list[0].slice(0, 2);
}
// Records a vehicle in the current frame (origin at its middle, length
// along x, front +x). Repeated loads of a sector record the same key.
function vehiclePlace(model, seed, footprint) {
  const [u, v] = world(0, 0),
    c = frame[2],
    s = frame[3],
    id = Math.round(u * 20) + ',' + Math.round(v * 20);
  if (vehicleFleet.placed.has(id)) {
    if(footprint)vehicleFleet.placed.get(id).footprint=footprint;
    return;
  }
  const rnd = random(seed * 7919 + 17),
    [hex, metal] = vehiclePaint(model, rnd),
    tint = vehicleTint(hex),
    name = vehicleFleet.models[model].name,
    work = ['keiVan', 'van', 'keiTruck', 'boxTruck'].includes(name),
    dirt = clamp((work ? 0.45 : 0.12) + rnd() * (work ? 0.55 : 0.6), 0, 1);
  const matrix = new T.Matrix4().set(c, 0, -s, u, 0, 1, 0, -0.012, s, 0, c, v, 0, 0, 0, 1);
  vehicleFleet.placed.set(id, { u, v, model, footprint, matrix: matrix.elements.slice(), tint, finish: [metal, dirt] });
  vehicleFleet.moved = true;
}
// Fills each model's near and far instances from the placements around the
// player. Called after the city updates (every 25 m walked and on travel);
// the shaders pick near or far per frame by the camera's own distance.
function vehicleStream() {
  if (!vehicleFleet.models) return;
  const { x, z } = player,
    lists = vehicleFleet.models.map(() => [[], []]);
  // A hand prompt should only consider vehicles actually drawn up close.
  // Rebuild on travel/streaming, never scan previously visited streets per frame.
  const reachable=vehicleFleet.reachable??=[];
  reachable.length=0;
  for (const car of vehicleFleet.placed.values()) {
    if (car.taken || car.piloted) continue;
    const d = Math.hypot(car.u - x, car.v - z);
    if (d > VEHICLE_FAR + 14) continue;
    if (d < VEHICLE_NEAR + 14) {
      lists[car.model][0].push([d, car]);
      car.shadeSlot=undefined;
    }
    lists[car.model][1].push([d, car]);
  }
  const shade = vehicleFleet.shadow;
  let shaded = 0;
  vehicleFleet.models.forEach((m, i) => {
    // Contact shadows under the near ones.
    if (shade)
      for (const [d, car] of lists[i][0]) {
        if (d > VEHICLE_NEAR) continue;
        if (shaded >= shade.instanceMatrix.count) break;
        car.shadeSlot=shaded;
        vehicleShadowSet(shade, shaded++, car.matrix, 0, m.len, m.wid, vehicleHeights[m.name] || 1.5, 0);
      }
    for (const [mesh, list] of [
      [m.nearMesh, lists[i][0]],
      [m.farMesh, lists[i][1]],
    ]) {
      list.sort((a, b) => a[0] - b[0]);
      const n = Math.min(list.length, mesh.instanceMatrix.count),
        M = mesh.instanceMatrix.array,
        tint = mesh.geometry.attributes.vehicleTint,
        fin = mesh.geometry.attributes.vehicleFinish;
      for (let j = 0; j < n; j++) {
        const car = list[j][1];
        if(mesh===m.nearMesh) {
          car.slot=j;
          if(car.footprint) reachable.push(car);
        }
        M.set(car.matrix, j * 16);
        tint.array.set(car.tint, j * 3);
        fin.array.set(car.finish, j * 2);
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = tint.needsUpdate = fin.needsUpdate = true;
      if (n) mesh.computeBoundingSphere();
      if (mesh === m.farMesh && m.spec.bike) vehicleShadowReach(mesh, list);
    }
  });
  if (shade) vehicleShadowDone(shade, shaded);
  vehicleFleet.moved = false;
  vehicleFleet.at = [x, z];
  if (typeof vehicleStreetReady === 'function') vehicleStreetReady();
  dirty = true;
  if (typeof bicycleStream === 'function') bicycleStream();
}

// car(x, z, k, kind): kind names a model; without it (coin parking and the
// like) a car-sized model is chosen from k.
function vehicleCar(x, z, k, kind) {
  if (!vehicleReady()) return false;
  const [u, v] = world(x, z);
  let model = typeof kind === 'string' ? vehicleIndex(kind) : -1;
  if (model < 0) model = vehicleIndex(['keiBox', 'hatch', 'sedan', 'minivan', 'keiBox', 'keiVan', 'hatch', 'sedan', 'minivan', 'keiBox', 'van'][Math.abs(k * 7 + 3) % 11]);
  const m = vehicleFleet.models[model];
  if (stops.some(([, , a, b]) => Math.hypot(a - u, b - v) < 10 + m.len / 2)) return true;
  // Planning only (vehiclePlanned): note the footprint, place nothing.
  if (vehicleFleet.planning) {
    vehicleFleet.planning.push({ u, v, len: m.len, wid: m.wid });
    return true;
  }
  at(x, z, k % 2 ? 0 : PI, () => {
    const footprint=registering && obstacle(0,0,m.len+.08,m.wid+.08);
    vehiclePlace(model, Math.abs(Math.round(u * 13 + v * 7)) + k, footprint);
    // The taxi's roof lamp glows with the street's other lamps.
    if (m.name === 'taxi' && batch) {
      box(-0.43, 1.756, 0, 0.11, 0.16, 0.4, 0xfff2c8, 'glow');
    }
  });
  return true;
}
// A two-wheeler in the current frame, length along x. No obstacle: the caller
// registers one for a whole row.
function vehicleBike(x, z, yaw, seed, motor) {
  if (!vehicleReady() || vehicleFleet.planning) return;
  at(x, z, yaw, () => vehiclePlace(vehicleIndex(motor ? 'motorbike' : seed % 3 === 1 ? 'scooterBox' : 'scooter'), seed));
}
// A scooter of the street furniture plan (streets-furniture.js), drawn as
// the detailed model. Returns true when drawn.
function vehicleScooterItem(item) {
  if (!vehicleReady()) return false;
  vehicleBike(0, 0, 0, item.seed, item.seed % 5 === 0);
  return true;
}

// The street plan: where vehicles stand along a road segment. Reads only the
// ward-wide plans (kerb plan, footprints, map stops), never what other
// sectors registered, so every load places the same vehicles.
function vehicleFree(u, v, r, props = true) {
  if (stops.some(([, , a, b]) => Math.hypot(a - u, b - v) < 10 + r)) return false;
  if (typeof kerbBanned === 'function' && kerbBanned(u, v)) return false;
  if (typeof kerbBuilt === 'function' && kerbBuilt(u, v, r)) return false;
  if (props && typeof kerbTaken === 'function' && kerbTaken(u, v, r)) return false;
  if (typeof kerbWet === 'function' && kerbWet(u, v)) return false;
  return true;
}
// True where another road (not this one, nor one running alongside) meets.
function vehicleJunction(u, v, dx, dz, margin) {
  if (typeof kerb !== 'object' || !kerb.ready) return false;
  for (const [a, b, c, d, k] of kerb.roads.get(hash(u, v)) || []) {
    const l = Math.hypot(c - a, d - b) || 1;
    if (Math.abs(((c - a) * dx + (d - b) * dz) / l) > 0.9) continue;
    const t = clamp(((u - a) * (c - a) + (v - b) * (d - b)) / (l * l), 0, 1);
    if (Math.hypot(a + t * (c - a) - u, b + t * (d - b) - v) < widths[k] / 2 + margin) return true;
  }
  return false;
}
// A bus stop or crossing sign nearby keeps the kerb clear.
function vehicleKerbSign(u, v, r) {
  if (typeof kerb !== 'object' || !kerb.items) return false;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const item of kerb.items.get(hash(u + i * size, v + j * size, size)) || [])
        if ((item.type === 'busStop' || item.type === 'crossingSign' || item.type === 'stopSign' || item.type === 'mirror') && Math.hypot(item.u - u, item.v - v) < (item.type === 'busStop' ? r : r / 2)) return true;
  return false;
}
// The parked cars that road() places along the map segment (a, b)-(c, d)
// of rank k, as given in data.roads, from the same plan but placing nothing:
// [{ u, v, len, wid }]. Moving traffic (traffic-roads.js) drives round them.
const vehiclePlans = new Map();
function vehiclePlanned(a, b, c, d, k) {
  const key = a + ',' + b + ',' + c + ',' + d + ',' + k;
  let list = vehiclePlans.get(key);
  if (list) return list;
  list = [];
  if (!vehicleReady() || typeof kerb !== 'object' || !kerb.ready) return list;
  vehiclePlans.set(key, list);
  if (typeof landRoad === 'function') [a, b, c, d] = landRoad(a, b, c, d, k) ?? [a, b, c, d];
  const was = registering;
  vehicleFleet.planning = list;
  registering = false;
  try {
    segment(a, b, c, d, (len) => vehicleStreet(len, widths[k], k, a, b, c, d));
  } finally {
    vehicleFleet.planning = null;
    registering = was;
  }
  return list;
}
// Called by road() in the segment's frame (x along, z across, width w).
function vehicleStreet(len, w, k, a, b, c, d) {
  if (pavedPath(a, b) || pedestrianStreet(a, b) || pedestrianStreet(c, d) || k === 0) return;
  if (!vehicleReady()) return;
  const dx = (c - a) / len,
    dz = (d - b) / len,
    seed = Math.abs(Math.floor(a * 51 + b * 321)),
    shops = shoppingArea((a + c) / 2, (b + d) / 2);
  // Kerbside cars stand in the road, clear of the pavement's props.
  const fits = (x0, x1, z0, z1, r = 0.35, props = true) => {
    for (let x = x0; x <= x1 + 0.01; x += Math.min(0.9, Math.max(0.45, (x1 - x0) / 4)))
      for (const zz of [z0, z1, (z0 + z1) / 2]) {
        const [u, v] = world(x, zz);
        if (!vehicleFree(u, v, r, props) || vehicleJunction(u, v, dx, dz, 1.2)) return false;
      }
    return true;
  };
  if (k === 1) {
    // Narrow lanes: now and then a kei car or van against a wall.
    const rnd = random(seed * 31 + 7);
    if (len < 16 || rnd() > 0.2) return;
    const s = rnd() < 0.5 ? -1 : 1,
      kind = ['keiBox', 'keiVan', 'keiBox', 'hatch', 'keiTruck'][Math.floor(rnd() * 5)],
      m = vehicleFleet.models[vehicleIndex(kind)],
      x = (rnd() - 0.5) * (len - 12 - m.len),
      zc = s * (w / 2 - m.wid / 2 - 0.38);
    if (!fits(x - m.len / 2 - 0.3, x + m.len / 2 + 0.3, zc - (s * m.wid) / 2, zc + (s * m.wid) / 2 + s * 0.3)) return;
    car(x, zc, (rnd() < 0.5 ? 0 : 1) + 2 * Math.floor(rnd() * 1000), kind);
    return;
  }
  let parked = false;
  for (const s of [-1, 1]) {
    const rnd = random(seed * 17 + (s > 0 ? 5 : 11));
    // Cars keep to the left: on the z < 0 kerb they face +x.
    const facing = s < 0 ? 1 : 0;
    // A two-lane street seldom has cars along both kerbs.
    const chance = (k === 2 ? (shops ? 0.6 : 0.42) : k === 3 ? 0.62 : 0.5) * (parked && k === 2 ? 0.3 : 1);
    if (len > 14 && rnd() < chance) {
      parked = true;
      const end = k >= 3 ? 11 : 8;
      let x = -len / 2 + end + rnd() * 6;
      while (x < len / 2 - end) {
        const pick = rnd();
        const kind =
          k >= 3
            ? ['sedan', 'taxi', 'van', 'minivan', 'boxTruck', 'hatch', 'taxi', 'keiVan', 'sedan', 'van', 'boxTruck', 'minivan'][Math.floor(pick * 12)]
            : ['keiVan', 'keiBox', 'hatch', 'minivan', 'keiTruck', 'van', 'sedan', 'keiBox', 'keiVan', 'taxi'][Math.floor(pick * 10)];
        const m = vehicleFleet.models[vehicleIndex(kind)];
        if (x + m.len > len / 2 - end) break;
        const cx = x + m.len / 2,
          zc = s * (w / 2 - 0.27 - m.wid / 2 - rnd() * 0.08),
          [u, v] = world(cx, zc);
        // A gap for a driveway or hydrant now and then.
        if (rnd() < 0.22) {
          x += 4 + rnd() * 8;
          continue;
        }
        if (!vehicleKerbSign(u, v, 10) && fits(x, x + m.len, zc - (s * m.wid) / 2, zc + (s * m.wid) / 2, 0.25, false)) {
          const k2 = facing + 2 * Math.floor(rnd() * 1000);
          car(cx, zc + (rnd() - 0.5) * 0.04, k2, kind);
        }
        x += m.len + 0.9 + rnd() * (rnd() < 0.3 ? 9 : 2.5);
      }
    }
    // Motorbikes and scooters in a small row at the edge of a pavement
    // without guardrails.
    if (k === 2 && len > 20 && rnd() < (shops ? 0.4 : 0.16)) {
      const n = 2 + Math.floor(rnd() * 3),
        motor = [0, 1, 2, 3].map(() => rnd() < 0.3),
        gap = motor.slice(0, n).some((m) => m) ? 2.3 : 2.0,
        zc = s * (w / 2 + 0.5),
        x0 = (rnd() - 0.5) * (len - 16 - n * gap);
      const x1 = x0 + (n - 1) * gap;
      if (fits(x0 - 1.1, x1 + 1.1, zc - s * 0.36, zc + s * 0.36, 0.3)) {
        if (registering) obstacle(x0 + (x1 - x0) / 2, zc, x1 - x0 + 2.2, 0.8);
        for (let i = 0; i < n; i++)
          vehicleBike(x0 + i * gap, zc, (rnd() < 0.5 ? 0 : PI) + (rnd() - 0.5) * 0.12, seed + i * 31 + (s > 0 ? 7 : 0), motor[i]);
      }
    }
  }
}
