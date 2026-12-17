// Drawing for the lots planned in lots-plan.js: two painted atlases,
// carport canopies (city layer), and the ground surfaces, bay paint, cars,
// machines, signs, fences, bicycles, yard clutter and weeds (detail layer).
//
// lotGround: four tileable ground cells (asphalt, gravel, broom-finished
// concrete with saw cuts and oil stains, packed earth with weeds) in one
// 1024² sheet. Each quad carries its cell in the texture v coordinate
// (cell × 1000 + v), and the shader repeats the cell inside the sheet, so
// one material and one draw call cover every surface of a sector.
// lotKit: small painted parts with cut-out edges (weeds, moss, chain-link,
// the pay machine's face, the lit "P" sign, wheels, grates, tarp, crates).
const lotsCellsKit = {
  sign: [0, 0, 128, 128],
  machine: [128, 0, 128, 256],
  weed0: [256, 0, 128, 128],
  weed1: [384, 0, 128, 128],
  weed2: [512, 0, 128, 128],
  moss: [640, 0, 384, 64],
  board: [640, 64, 128, 64],
  mesh: [0, 128, 128, 128],
  wheel: [256, 128, 128, 128],
  grate: [384, 128, 128, 128],
  tarp: [512, 128, 128, 128],
  pallet: [640, 128, 128, 128],
  crate: [768, 128, 128, 128],
  ribs: [896, 128, 128, 128],
  lid: [0, 256, 128, 128],
};
// Small props: plain colours that cast no shadow.
const lotsKey = 'lotProp';
// Metres per repeat of each ground cell.
const lotsRepeat = [4, 2.5, 4, 3];
const lotsWet = {
  get value() {
    return [0, 0.3, 1][mode];
  },
};
function lotsMaterials() {
  const r = random(0x1075),
    S = 512;
  // Specks of aggregate written straight into the pixels of one cell,
  // wrapping at its edges.
  const speck = (c, x0, y0, n, cols, size = 2) => {
    const img = c.getImageData(x0, y0, S, S),
      d = img.data,
      rgb = cols.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    for (let i = 0; i < n; i++) {
      const [R, G, B] = rgb[Math.floor(r() * rgb.length)],
        w = Math.max(1, Math.round(size * (0.5 + r()))),
        x = Math.floor(r() * S),
        y = Math.floor(r() * S);
      for (let b = 0; b < w; b++)
        for (let a = 0; a < w; a++) {
          const k = ((((y + b) % S) * S + ((x + a) % S)) * 4);
          d[k] = R;
          d[k + 1] = G;
          d[k + 2] = B;
        }
    }
    c.putImageData(img, x0, y0);
  };
  // Draws in one cell, clipped to it, with the cell's origin at (0, 0).
  const cell = (c, x0, y0, fn) => {
    c.save();
    c.beginPath();
    c.rect(x0, y0, S, S);
    c.clip();
    c.translate(x0, y0);
    fn();
    c.restore();
  };
  // Calls fn at (x, y), and again across each cell edge it comes within e
  // of, so the cell tiles without seams.
  const dup = (x, y, e, fn) => {
    for (const dx of x < e ? [0, S] : x > S - e ? [0, -S] : [0]) for (const dy of y < e ? [0, S] : y > S - e ? [0, -S] : [0]) fn(x + dx, y + dy);
  };
  const blob = (c, x, y, rad, rgba) =>
    dup(x, y, rad, (x, y) => {
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba);
      g.addColorStop(1, rgba.replace(/[\d.]+\)$/, '0)'));
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, 2 * rad, 2 * rad);
    });
  // A wandering hairline crack of n steps.
  const crack = (c, n, step, turn) => {
    const pts = [];
    let x = r() * S,
      y = r() * S,
      a = r() * PI * 2;
    pts.push([x, y]);
    for (let k = 0; k < n; k++) {
      a += (r() - 0.5) * turn;
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      pts.push([x, y]);
    }
    dup(pts[0][0], pts[0][1], n * step, (x, y) => {
      c.beginPath();
      for (const [px, py] of pts) c.lineTo(px - pts[0][0] + x, py - pts[0][1] + y);
      c.stroke();
    });
  };
  const ground = paint(1024, 1024, (c) => {
    // 0 asphalt: fine dark aggregate, a few sealed cracks and oil drips.
    c.fillStyle = '#4d4c4b';
    c.fillRect(0, 0, S, S);
    speck(c, 0, 0, 26000, ['#5d5b58', '#3c3b3b', '#6d6a66', '#424141', '#7a7672'], 1.6);
    cell(c, 0, 0, () => {
      for (let i = 0; i < 9; i++) blob(c, r() * S, r() * S, 30 + r() * 70, `rgba(28,27,27,${0.12 + r() * 0.16})`);
      for (let i = 0; i < 5; i++) blob(c, r() * S, r() * S, 40 + r() * 80, `rgba(140,136,128,${0.05 + r() * 0.06})`);
      c.strokeStyle = 'rgba(22,22,22,.55)';
      c.lineWidth = 2;
      for (let i = 0; i < 3; i++) crack(c, 30, 6, 0.8);
    });
    // 1 gravel: crushed stone over a dark bed.
    c.fillStyle = '#77726b';
    c.fillRect(S, 0, S, S);
    cell(c, S, 0, () => {
      // Sixty-four stones drawn once on a sheet, then stamped about.
      const tones = ['#a8a298', '#bcb5aa', '#948f87', '#cdc6ba', '#878279', '#b0a694', '#c2bbb0', '#9d958a'],
        sheet = document.createElement('canvas'),
        sc = sheet.getContext('2d');
      sheet.width = sheet.height = 256;
      for (let j = 0; j < 64; j++) {
        const x = (j % 8) * 32 + 16,
          y = Math.floor(j / 8) * 32 + 16,
          s = 2.5 + r() * 5.5,
          a = r() * PI,
          flat = 0.55 + r() * 0.35,
          n = 5 + Math.floor(r() * 3),
          rim = [];
        for (let k = 0; k < n; k++) rim.push(s * (0.65 + r() * 0.4));
        for (const [ox, oy, fill] of [
          [0.9, 1.2, 'rgba(40,38,34,.4)'],
          [0, 0, tones[Math.floor(r() * tones.length)]],
        ]) {
          sc.fillStyle = fill;
          sc.beginPath();
          for (let k = 0; k < n; k++) {
            const t = a + (k / n) * 2 * PI;
            sc.lineTo(x + ox + Math.cos(t) * rim[k], y + oy + Math.sin(t) * rim[k] * flat * 1.3);
          }
          sc.fill();
        }
        sc.fillStyle = 'rgba(255,255,250,.18)';
        sc.fillRect(x - s * 0.3, y - s * 0.35, s * 0.5, 1);
      }
      for (let i = 0; i < 5600; i++) {
        const j = Math.floor(r() * 64);
        dup(r() * S, r() * S, 12, (x, y) => c.drawImage(sheet, (j % 8) * 32, Math.floor(j / 8) * 32, 32, 32, x - 16, y - 16, 32, 32));
      }
      for (let i = 0; i < 6; i++) blob(c, r() * S, r() * S, 40 + r() * 90, `rgba(50,44,36,${0.1 + r() * 0.12})`);
    });
    // 2 concrete: broom finish, saw cuts on the cell edges and across the
    // middle, hairline cracks and oil stains.
    c.fillStyle = '#a7a39b';
    c.fillRect(0, S, S, S);
    speck(c, 0, S, 22000, ['#b4b0a8', '#9a968e', '#aeaaa2', '#8f8b84', '#bdb9b1'], 1.4);
    cell(c, 0, S, () => {
      c.fillStyle = 'rgba(80,76,70,.05)';
      for (let y = 0; y < S; y += 3 + r() * 3) c.fillRect(0, y, S, 1);
      for (let i = 0; i < 8; i++) blob(c, r() * S, r() * S, 50 + r() * 100, `rgba(${r() < 0.5 ? '70,66,60' : '240,236,226'},${0.05 + r() * 0.06})`);
      for (let i = 0; i < 7; i++) {
        const x = r() * S,
          y = r() * S;
        blob(c, x, y, 14 + r() * 40, `rgba(32,30,28,${0.22 + r() * 0.2})`);
        blob(c, x + (r() - 0.5) * 30, y + (r() - 0.5) * 30, 8 + r() * 16, `rgba(24,22,22,${0.2 + r() * 0.2})`);
      }
      c.strokeStyle = 'rgba(50,48,44,.6)';
      c.lineWidth = 1;
      for (let i = 0; i < 4; i++) crack(c, 24, 5, 1.1);
      c.fillStyle = 'rgba(48,46,42,.8)';
      for (const p of [0, S / 2]) {
        c.fillRect(p, 0, 3, S);
        c.fillRect(0, p, S, 3);
      }
      c.fillStyle = 'rgba(255,255,250,.25)';
      for (const p of [0, S / 2]) {
        c.fillRect(p + 3, 0, 1, S);
        c.fillRect(0, p + 3, S, 1);
      }
    });
    // 3 packed earth with pebbles, tufts of grass and dry leaves.
    c.fillStyle = '#76695a';
    c.fillRect(S, S, S, S);
    speck(c, S, S, 16000, ['#85786a', '#6a5e50', '#8e8476', '#5f5548', '#9b9284'], 2);
    cell(c, S, S, () => {
      for (let i = 0; i < 10; i++) blob(c, r() * S, r() * S, 40 + r() * 90, `rgba(${r() < 0.5 ? '60,52,42' : '150,140,120'},${0.1 + r() * 0.1})`);
      const oval = (cols, a0, a1, b0, b1, count) => {
        for (let i = 0; i < count; i++) {
          const fill = cols[Math.floor(r() * cols.length)],
            ra = a0 + r() * a1,
            rb = b0 + r() * b1,
            a = r() * PI;
          dup(r() * S, r() * S, ra + 1, (x, y) => {
            c.fillStyle = fill;
            c.beginPath();
            c.ellipse(x, y, ra, rb, a, 0, 2 * PI);
            c.fill();
          });
        }
      };
      oval(['#9c968c', '#7f796f', '#b0a99c'], 2, 4, 1.5, 3, 700);
      c.lineWidth = 1.5;
      for (let i = 0; i < 46; i++) {
        const blades = [],
          n = 12 + r() * 30;
        for (let k = 0; k < n; k++) {
          const a = r() * PI * 2,
            l = 4 + r() * 12;
          blades.push(['#56702f', '#6d8a3a', '#47602a', '#7f9a48', '#8c8a4a'][Math.floor(r() * 5)], (r() - 0.5) * 8, (r() - 0.5) * 8, Math.cos(a) * l, Math.sin(a) * l);
        }
        dup(r() * S, r() * S, 18, (x, y) => {
          for (let k = 0; k < blades.length; k += 5) {
            c.strokeStyle = blades[k];
            c.beginPath();
            c.moveTo(x + blades[k + 1], y + blades[k + 2]);
            c.lineTo(x + blades[k + 3], y + blades[k + 4]);
            c.stroke();
          }
        });
      }
      oval(['#8a6a3c', '#a07d45', '#6f5434'], 3, 3, 1.5, 1.5, 160);
    });
  });
  ground.generateMipmaps = true;
  surface('lotGround', ground, 0.93);
  ground.anisotropy = 4;
  materials.lotGround.userData.noShadow = true;
  // The lots lie 4 cm over the ward's base ground. Pulled forward in depth
  // they win over it cleanly far off, where the two would otherwise fight
  // and show both; bay paint ('lane') is pulled further still.
  Object.assign(materials.lotGround, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  // The kit: cut-out parts, and a night map lighting the sign and screen.
  const lit = [];
  const kit = paint(1024, 1024, (c) => {
    const cell = (name, draw) => {
      const [x, y, w, h] = lotsCellsKit[name];
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.translate(x, y);
      draw(w, h);
      c.restore();
    };
    cell('sign', (w, h) => {
      c.fillStyle = '#f4f4f0';
      c.beginPath();
      c.roundRect(2, 2, w - 4, h - 4, 14);
      c.fill();
      c.fillStyle = '#1d4fa0';
      c.beginPath();
      c.roundRect(9, 9, w - 18, h - 18, 10);
      c.fill();
      // The letter P, drawn as shapes so no font is involved.
      c.fillStyle = '#ffffff';
      c.fillRect(38, 26, 16, 78);
      c.beginPath();
      c.moveTo(54, 26);
      c.lineTo(70, 26);
      c.arc(70, 50, 24, -PI / 2, PI / 2);
      c.lineTo(54, 74);
      c.lineTo(54, 60);
      c.lineTo(70, 60);
      c.arc(70, 50, 10, PI / 2, -PI / 2, true);
      c.lineTo(54, 40);
      c.closePath();
      c.fill();
      // At night the face glows in its own colours, so the P stays clear.
      lit.push(['sign', 9, 9, w - 18, h - 18, null]);
    });
    cell('machine', (w, h) => {
      c.fillStyle = '#d9d7d0';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#e3b52a';
      c.fillRect(0, 6, w, 20);
      c.fillStyle = '#20303a';
      c.fillRect(18, 38, w - 36, 46);
      c.fillStyle = '#5fb7c9';
      c.fillRect(24, 44, w - 48, 34);
      lit.push(['machine', 24, 44, w - 48, 34, '#9ad8e8']);
      c.fillStyle = '#4b4f55';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) c.fillRect(30 + j * 24, 96 + i * 16, 18, 11);
      c.fillStyle = '#2c2f33';
      c.fillRect(30, 170, 66, 8);
      c.fillRect(30, 186, 30, 18);
      c.fillRect(70, 186, 26, 6);
      c.fillStyle = '#a7aaae';
      c.fillRect(0, 214, w, 3);
      c.fillStyle = '#c9c7bf';
      c.fillRect(10, 222, w - 20, 26);
    });
    for (let n = 0; n < 3; n++)
      cell('weed' + n, (w, h) => {
        const greens = n === 2 ? ['#8a8452', '#9d9160', '#76703f', '#a8996a', '#6c6a44'] : ['#4c6230', '#5a7138', '#3f5229', '#687c42', '#73804a', '#5f6a3c'];
        const blades = n === 1 ? 26 : 40;
        for (let i = 0; i < blades; i++) {
          const x = w / 2 + (r() - 0.5) * w * 0.5,
            top = h * (n === 1 ? 0.15 : 0.05) + r() * h * 0.5,
            bend = (r() - 0.5) * w * 0.5;
          c.strokeStyle = greens[Math.floor(r() * greens.length)];
          c.lineWidth = n === 1 ? 5 : 2.5;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(x, h);
          c.quadraticCurveTo(x + bend * 0.3, (h + top) / 2, x + bend, top);
          c.stroke();
        }
        if (n === 1)
          for (let i = 0; i < 5; i++) {
            c.fillStyle = r() < 0.5 ? '#d9bf3c' : '#e6e2d4';
            c.beginPath();
            c.arc(w / 2 + (r() - 0.5) * w * 0.4, h * 0.2 + r() * h * 0.3, 3.5, 0, 2 * PI);
            c.fill();
          }
      });
    cell('moss', (w, h) => {
      for (let i = 0; i < 2600; i++) {
        const x = r() * w,
          fall = Math.pow(r(), 1.8) * h;
        c.fillStyle = ['#3f4a2a', '#56603a', '#4a4334', '#5d6a3c', '#33382a', '#6a6448'][Math.floor(r() * 6)];
        c.beginPath();
        c.arc(x, fall, 1.5 + r() * 3.5, 0, 2 * PI);
        c.fill();
      }
    });
    cell('board', (w, h) => {
      c.fillStyle = '#f2efe6';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d4fa0';
      c.fillRect(0, 0, 40, h);
      c.fillStyle = '#c7c3b8';
      for (let i = 0; i < 4; i++) c.fillRect(50, 10 + i * 12, 60 - i * 8, 5);
    });
    cell('mesh', (w, h) => {
      // Welded wire mesh: uprights every 10 cm, rails every 20 cm, and a
      // stiffening fold near the top.
      c.fillStyle = '#9ba2a7';
      for (let x = 3; x < w; x += 12.8) c.fillRect(x, 0, 2.6, h);
      for (let y = 4; y < h; y += 16) c.fillRect(0, y, w, 2.6);
      c.fillRect(0, 14, w, 4);
    });
    cell('wheel', (w, h) => {
      c.translate(w / 2, h / 2);
      c.strokeStyle = '#161618';
      c.lineWidth = 9;
      c.beginPath();
      c.arc(0, 0, 58, 0, 2 * PI);
      c.stroke();
      c.strokeStyle = '#a9adb1';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, 52, 0, 2 * PI);
      c.stroke();
      c.lineWidth = 1.5;
      for (let i = 0; i < 18; i++) {
        const a = (i * PI) / 9;
        c.beginPath();
        c.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
        c.lineTo(Math.cos(a + 0.5) * 52, Math.sin(a + 0.5) * 52);
        c.stroke();
      }
      c.fillStyle = '#7e8286';
      c.beginPath();
      c.arc(0, 0, 8, 0, 2 * PI);
      c.fill();
    });
    cell('grate', (w, h) => {
      c.fillStyle = '#4a4744';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#121112';
      for (let x = 10; x < w - 8; x += 9) c.fillRect(x, 12, 5, h - 24);
      c.strokeStyle = '#6c6965';
      c.lineWidth = 4;
      c.strokeRect(4, 4, w - 8, h - 8);
    });
    cell('tarp', (w, h) => {
      c.fillStyle = '#2f6fb3';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        const y = r() * h;
        c.fillStyle = r() < 0.5 ? 'rgba(10,30,60,.25)' : 'rgba(200,230,255,.18)';
        c.fillRect(0, y, w, 3 + r() * 8);
      }
      c.strokeStyle = '#d9d9d2';
      c.lineWidth = 3;
      c.strokeRect(2, 2, w - 4, h - 4);
    });
    cell('pallet', (w, h) => {
      c.fillStyle = '#4a3a28';
      c.fillRect(0, 0, w, h);
      for (let y = 4; y < h; y += 26) {
        c.fillStyle = ['#b08a5a', '#a07c4e', '#bf9a68'][Math.floor(r() * 3)];
        c.fillRect(0, y, w, 18);
        c.fillStyle = 'rgba(60,40,20,.3)';
        for (let i = 0; i < 6; i++) c.fillRect(r() * w, y + r() * 16, 10 + r() * 30, 1);
      }
    });
    cell('crate', (w, h) => {
      c.fillStyle = '#2a64a8';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#18406e';
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) c.fillRect(10 + i * 19, 30 + j * 26, 12, 16);
      c.fillStyle = '#3b7cc4';
      c.fillRect(0, 0, w, 14);
    });
    cell('lid', (w, h) => {
      // A cast-iron lid in its frame, for meters, valves and cable pits:
      // raised bars in a checker, two lifting slots and a little rust.
      c.fillStyle = '#353433';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#4b4946';
      c.fillRect(9, 9, w - 18, h - 18);
      for (let y = 15; y < h - 16; y += 9)
        for (let x = 15; x < w - 16; x += 9) {
          const across = ((x + y) / 9) % 2 < 1;
          c.fillStyle = '#625f5b';
          c.fillRect(x, y, across ? 6 : 2, across ? 2 : 6);
          c.fillStyle = '#2d2c2b';
          c.fillRect(x + 1, y + (across ? 2 : 6), across ? 6 : 2, 1);
        }
      c.fillStyle = '#1b1a1a';
      for (const x of [26, w - 38]) c.fillRect(x, h / 2 - 3, 12, 6);
      for (let i = 0; i < 6; i++) {
        const x = r() * w,
          y = r() * h,
          g = c.createRadialGradient(x, y, 0, x, y, 10 + r() * 22);
        g.addColorStop(0, 'rgba(112,70,40,.32)');
        g.addColorStop(1, 'rgba(112,70,40,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }
      c.strokeStyle = '#1e1d1c';
      c.lineWidth = 2;
      c.strokeRect(8, 8, w - 16, h - 16);
    });
    cell('ribs', (w, h) => {
      // Corrugated sheet seen from below or above: light and dark ribs.
      for (let x = 0; x < w; x += 16) {
        const g = c.createLinearGradient(x, 0, x + 16, 0);
        g.addColorStop(0, '#8c9294');
        g.addColorStop(0.5, '#c9cdcd');
        g.addColorStop(1, '#7b8183');
        c.fillStyle = g;
        c.fillRect(x, 0, 16, h);
      }
    });
  });
  const glow = paint(1024, 1024, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 1024, 1024);
    for (const [name, x, y, w, h, colour] of lit) {
      const [cx, cy] = lotsCellsKit[name];
      if (!colour) c.drawImage(kit.image, cx + x, cy + y, w, h, cx + x, cy + y, w, h);
      else {
        c.fillStyle = colour;
        c.fillRect(cx + x, cy + y, w, h);
      }
    }
  });
  glow.colorSpace = T.SRGBColorSpace;
  material('lotKit', kit, { alphaTest: 0.5, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0.2 });
  kit.wrapS = kit.wrapT = T.ClampToEdgeWrapping;
  materials.lotKit.userData.noShadow = true;
  // Small props in plain colours, kept out of the shadow and reflection passes.
  material(lotsKey);
  materials[lotsKey].userData.noShadow = true;
}
function lotsLights(n) {
  if (materials.lotKit) materials.lotKit.emissiveIntensity = [0.25, 0.8, 1.45][n];
}
// The ground material repeats each atlas cell itself: lightShader (from
// configureWard) has set its own onBeforeCompile by the time the first
// sector loads, so this adds to it then, with a program of its own.
function lotsGroundShader() {
  const m = materials.lotGround;
  if (!m || m.userData.lotsShader) return;
  m.userData.lotsShader = true;
  const base = m.onBeforeCompile,
    detail = typeof surfaceTextures !== 'undefined' && surfaceTextures.detail;
  m.onBeforeCompile = (shader, renderer) => {
    if (base) base.call(m, shader, renderer);
    shader.uniforms.lotsWet = lotsWet;
    if (detail) shader.uniforms.lotsDetail = { value: detail };
    shader.fragmentShader =
      'uniform float lotsWet;\n' +
      (detail ? 'uniform sampler2D lotsDetail;\n' : '') +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `{
      float cell = floor((vMapUv.y + 500.) / 1000.);
      vec2 local = vec2(vMapUv.x, vMapUv.y - cell * 1000.);
      vec2 base = vec2(mod(cell, 2.) * .5, .5 - floor(cell / 2.) * .5);
      vec2 span = local * (.5 - 16. / 1024.);
      vec2 uv = base + 8. / 1024. + fract(local) * (.5 - 16. / 1024.);
      diffuseColor *= textureGrad(map, uv, dFdx(span), dFdy(span));
      ${
        detail
          ? `vec4 gWide = texture2D(lotsDetail, mat2(.8, .6, -.6, .8) * site.xz * .00252);
      diffuseColor.rgb *= 1. + .22 * (gWide.r * 2. - 1.);`
          : ''
      }
      diffuseColor.rgb *= 1. - .42 * lotsWet;
    }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
    roughnessFactor = mix(roughnessFactor, .38, lotsWet * .7);`,
        );
  };
  m.customProgramCacheKey = () => 'lotGround';
  m.needsUpdate = true;
}
// A ground quad in the current frame from (x0, z0) to (x1, z1), at height y,
// with ground cell g and a texture offset.
function lotsSurface(x0, z0, x1, z1, y, g, tint, ou = 0, ov = 0) {
  const R = lotsRepeat[g];
  quad(pos(x0, y, z1), pos(x1, y, z1), pos(x1, y, z0), pos(x0, y, z0), tint, 'lotGround', (x1 - x0) / R, (z0 - z1) / R, x0 / R + ou, z1 / R + ov + g * 1000);
}
const lotsGroundOf = { coin: 0, gravel: 1, carport: 2, vacant: 3, bikes: 2, apron: 2, strip: 1 };
// Detail layer, in the lot's frame: the surface over every metre of
// frontage the lot owns, tucked under the pavement edge and under walls.
function lotsGround(lot) {
  lotsGroundShader();
  const r = random(lot.seed ^ 0x5bd1e995),
    // A strip in front of a building that faces the street is paved; loose
    // gravel and earth keep to the sides and backs.
    g = lot.ground ?? (lot.type === 'strip' && lot.street ? 2 : lot.type === 'vacant' && r() < 0.4 ? 1 : lot.type === 'strip' && r() < 0.4 ? 3 : lotsGroundOf[lot.type]),
    tint = [0xffffff, 0xf4f1ea, 0xe9e6e0, 0xfaf6ee][Math.floor(r() * 4)],
    ou = r() * 7,
    ov = r() * 7,
    cols = lot.cols;
  lot.ground = g;
  for (let i = 0; i < cols.length; ) {
    const [x, d, why] = cols[i],
      deep = d + (why === 1 ? 0.45 : 0.02);
    let j = i + 1;
    while (j < cols.length && Math.abs(cols[j][0] - cols[j - 1][0] - 1) < 0.01 && Math.abs(cols[j][1] + (cols[j][2] === 1 ? 0.45 : 0.02) - deep) < 0.01) j++;
    let x0 = x - 0.5,
      x1 = cols[j - 1][0] + 0.5;
    if (i === 0 && lot.left === 1) x0 -= 0.45;
    if (j === cols.length && lot.right === 1) x1 += 0.45;
    if (deep > 0.2) lotsSurface(x0, -0.12, x1, deep, lotsY, g, tint, ou, ov);
    i = j;
  }
  // Bay paint: white lines between the bays of a parking lot.
  if (lot.bays && lot.type !== 'carport') {
    const rows = new Map();
    for (const [x, z0, row] of lot.bays) {
      if (!rows.has(row)) rows.set(row, []);
      rows.get(row).push([x, z0, row]);
    }
    for (const list of rows.values()) {
      const z0 = list[0][1];
      for (const [x] of list)
        for (const e of [-1, 1]) {
          const lx = x + (e * lot.bay) / 2;
          if (e < 0 && list.some(([X]) => Math.abs(X + lot.bay - x) < 0.01)) continue;
          floor(lx, lotsY + 0.006, z0 + 2.5, 0.11, 5, 0xf3eee0, 'lane');
        }
      if (lot.type === 'coin') {
        // The far end of each bay, away from the side cars come in from.
        const xs = list.map(([x]) => x);
        floor((Math.min(...xs) + Math.max(...xs)) / 2, lotsY + 0.006, z0 + (list[0][2] ? 0.05 : 4.95), Math.max(...xs) - Math.min(...xs) + lot.bay, 0.11, 0xf3eee0, 'lane');
      }
    }
  }
}
// Detail layer, in a band's frame under the viaduct: cast concrete floor over
// the open depth of each metre, past the deck edge where it is open to it.
function lotsDeckGround(band) {
  lotsGroundShader();
  const r = random(band.seed ^ 0x2545f491),
    tint = [0xf6f3ee, 0xe8e5de, 0xdedbd4][Math.floor(r() * 3)],
    ou = r() * 5,
    ov = r() * 5,
    { depth, deck, bw } = band,
    // Where something cuts in, the floor stops along one straight edge.
    cut = Math.min(...depth.map(([, q]) => (q >= 0.5 ? q : deck))),
    edge = (q) => (q >= deck ? deck : q >= 0.5 ? cut : 0);
  for (let i = 0; i < depth.length; ) {
    const q = edge(depth[i][1]);
    let j = i + 1;
    while (j < depth.length && edge(depth[j][1]) === q) j++;
    if (q >= 0.5) lotsSurface(i === 0 ? -bw / 2 : depth[i][0] - 0.5, -0.02, j === depth.length ? bw / 2 : depth[j - 1][0] + 0.5, q >= deck ? deck + 0.35 : q + 0.05, lotsY - 0.004, 2, tint, ou, ov);
    i = j;
  }
}
function lotsFace(x0, y0, x1, y1, z, name, tint = white) {
  const [cx, cy, cw, ch] = lotsCellsKit[name],
    u0 = (cx + 1) / 1024,
    u1 = (cx + cw - 1) / 1024,
    v0 = 1 - (cy + ch - 1) / 1024,
    v1 = 1 - (cy + 1) / 1024;
  quad(pos(x0, y0, z), pos(x1, y0, z), pos(x1, y1, z), pos(x0, y1, z), tint, 'lotKit', u1 - u0, v1 - v0, u0, v0);
}
// A flat cut-out lying on the ground along a line, w wide, on its left.
function lotsDecal(x0, z0, x1, z1, w, name, y = lotsY + 0.014) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  if (len < 0.2) return;
  const nx = -(z1 - z0) / len,
    nz = (x1 - x0) / len,
    [cx, cy, cw, ch] = lotsCellsKit[name],
    u0 = (cx + 1) / 1024,
    u1 = (cx + cw - 1) / 1024,
    v0 = 1 - (cy + ch - 1) / 1024,
    v1 = 1 - (cy + 1) / 1024;
  for (let t = 0; t < len - 0.01; t += 3) {
    const t1 = Math.min(len, t + 3),
      f0 = t / len,
      f1 = t1 / len,
      ax = x0 + (x1 - x0) * f0,
      az = z0 + (z1 - z0) * f0,
      bx = x0 + (x1 - x0) * f1,
      bz = z0 + (z1 - z0) * f1,
      uw = ((u1 - u0) * (t1 - t)) / 3;
    quad(pos(ax, y, az), pos(bx, y, bz), pos(bx + nx * w, y, bz + nz * w), pos(ax + nx * w, y, az + nz * w), white, 'lotKit', uw, v1 - v0, u0, v0);
  }
}
// A square iron lid of half-width a lying at height y in the current frame,
// for streets-edge.js as well as the lots.
function lotsLid(x, z, a, y) {
  const [cx, cy, cw, ch] = lotsCellsKit.lid;
  quad(pos(x - a, y, z + a), pos(x + a, y, z + a), pos(x + a, y, z - a), pos(x - a, y, z - a), white, 'lotKit', (cw - 2) / 1024, (ch - 2) / 1024, (cx + 1) / 1024, 1 - (cy + ch - 1) / 1024);
}
// A disc of radius r and width w turning about the local x axis.
function lotsDisc(x, y, z, rad, w, tint, n = 10) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * PI,
      b = ((i + 1) / n) * 2 * PI,
      p = (t, s) => pos(x + s, y + Math.sin(t) * rad, z + Math.cos(t) * rad);
    quad(p(a, -w / 2), p(b, -w / 2), p(b, w / 2), p(a, w / 2), tint, lotsKey);
    for (const s of [-w / 2, w / 2]) quad(p(a, s), p(b, s), pos(x + s, y, z), pos(x + s, y, z), tint, lotsKey);
  }
}
// A thin bar as box() would place it, drawn as two crossed quads: from a
// step away it reads the same at a third of the triangles.
function lotsRod(x, y, z, w, h, d, tint) {
  const a = x - w / 2,
    b = x + w / 2,
    l = z - d / 2,
    n = z + d / 2,
    t = y + h,
    m = y + h / 2;
  if (w >= h && w >= d) {
    quad(pos(a, y, z), pos(b, y, z), pos(b, t, z), pos(a, t, z), tint, lotsKey);
    quad(pos(a, m, l), pos(b, m, l), pos(b, m, n), pos(a, m, n), tint, lotsKey);
  } else if (h >= d) {
    quad(pos(a, y, z), pos(b, y, z), pos(b, t, z), pos(a, t, z), tint, lotsKey);
    quad(pos(x, y, l), pos(x, y, n), pos(x, t, n), pos(x, t, l), tint, lotsKey);
  } else {
    quad(pos(x, y, l), pos(x, y, n), pos(x, t, n), pos(x, t, l), tint, lotsKey);
    quad(pos(a, m, l), pos(b, m, l), pos(b, m, n), pos(a, m, n), tint, lotsKey);
  }
}
// A city bicycle with its length along z, wheels and frame.
function lotsBike(x, z, r) {
  const paint = [0xd9d6cf, 0x2a2c30, 0x9fb4c6, 0xb5332b, 0xe9dcc0, 0x5f7a5a, 0xc9b98a][Math.floor(r() * 7)];
  at(x, z, PI / 2 + (r() - 0.5) * 0.12, () => {
    if (typeof bicycleAt === 'function' && bicycleAt(0, 0, 0)) return;
    for (const p of [-0.52, 0.52]) at(p, 0, 0, () => lotsFace(-0.33, 0.02, 0.33, 0.68, 0, 'wheel'));
    lotsRod(-0.18, 0.33, 0, 0.72, 0.03, 0.03, paint);
    lotsRod(0.02, 0.62, 0, 0.62, 0.03, 0.03, paint);
    lotsRod(-0.12, 0.33, 0, 0.03, 0.55, 0.03, paint);
    box(-0.12, 0.86, 0, 0.22, 0.05, 0.09, 0x1d1d1f, lotsKey);
    lotsRod(0.48, 0.33, 0, 0.03, 0.62, 0.03, paint);
    lotsRod(0.48, 0.94, 0, 0.03, 0.03, 0.5, 0x2a2a2d);
    // A front basket of wire mesh.
    if (r() < 0.7) {
      const t = r() < 0.6 ? 0x5d6064 : 0xe2e4e6,
        y0 = 0.66,
        y1 = 0.9;
      for (const e of [0.57, 0.83]) at(e, 0, PI / 2, () => lotsFace(-0.16, y0, 0.16, y1, 0, 'mesh', t));
      for (const e of [-0.16, 0.16]) lotsFace(0.57, y0, 0.83, y1, e, 'mesh', t);
      quad(pos(0.57, y0, -0.16), pos(0.83, y0, -0.16), pos(0.83, y0, 0.16), pos(0.57, y0, 0.16), t, lotsKey);
    }
  });
}
// Every item of a lot or band, in its frame. Canopies are drawn while the
// city layer builds; the rest wait for the detail layer.
function lotsDraw(lot, it, detail) {
  const city = it.kind === 'canopy';
  if (city === detail) return;
  const r = random((lot.seed ^ Math.floor(it.x0 ?? it.x ?? 0) * 7919 ^ Math.floor((it.z0 ?? it.z ?? 0) * 31)) >>> 0);
  switch (it.kind) {
    case 'car':
      at(it.x, it.z, it.a, () => car(0, 0, it.k));
      return;
    case 'stopper':
      for (const e of [-0.55, 0.55]) box(it.x + e, lotsY, it.z, 0.62, 0.12, 0.15, it.gravel ? 0xbdb4a5 : 0xd6ab2a, lotsKey);
      return;
    case 'flap':
      box(it.x, lotsY, it.z, 0.46, 0.05, 1.02, 0x55585c, lotsKey);
      if (it.up) quad(pos(it.x - 0.2, 0.05, it.z + 0.42), pos(it.x + 0.2, 0.05, it.z + 0.42), pos(it.x + 0.2, 0.3, it.z - 0.12), pos(it.x - 0.2, 0.3, it.z - 0.12), 0xd9a52a, lotsKey);
      else box(it.x, lotsY + 0.05, it.z, 0.36, 0.015, 0.8, 0xd9a52a, lotsKey);
      return;
    case 'machine':
      at(it.x, it.z, it.a, () => {
        box(0, lotsY, 0, 0.62, 0.12, 0.5, 0x8e8b84, lotsKey);
        box(0, 0.07, 0, 0.56, 1.33, 0.44, 0xd9d7d0, lotsKey);
        box(0, 1.4, 0.02, 0.62, 0.06, 0.52, 0x9a9c9e, lotsKey);
        lotsFace(-0.25, 0.25, 0.25, 1.32, 0.222, 'machine');
      });
      return;
    case 'sign':
      at(it.x, it.z, 0, () => {
        pole(0, lotsY, 0, 0.045, 2.95, 0x8e9399, 8, 0.045, lotsKey);
        box(0, 2.05, 0, 0.1, 0.72, 0.72, 0x9fa3a7, lotsKey);
        at(0, 0, PI / 2, () => {
          lotsFace(-0.33, 2.08, 0.33, 2.74, 0.052, 'sign');
          at(0, 0, PI, () => lotsFace(-0.33, 2.08, 0.33, 2.74, 0.052, 'sign'));
        });
        box(0, 1.45, 0, 0.06, 0.32, 0.48, 0x9fa3a7, lotsKey);
        at(0, 0, PI / 2, () => {
          lotsFace(-0.22, 1.47, 0.22, 1.75, 0.032, 'board');
          at(0, 0, PI, () => lotsFace(-0.22, 1.47, 0.22, 1.75, 0.032, 'board'));
        });
        if (typeof luminaire === 'function') luminaire(0, 0, 0.32, 2.4);
      });
      return;
    case 'fence':
      lotsFenceDraw(it);
      return;
    case 'canopy': {
      const { x0, x1, z0, z1 } = it,
        steel = it.tint ? 0x8d6f5a : 0x9ea4a6,
        h0 = 2.45,
        h1 = 2.2;
      // Posts along the back, beams forward, a corrugated roof sloping
      // to the front.
      const n = Math.max(2, Math.ceil((x1 - x0) / 5) + 1);
      for (let i = 0; i < n; i++) {
        const x = x0 + 0.1 + ((x1 - x0 - 0.2) * i) / (n - 1);
        box(x, lotsY, z1 - 0.15, 0.1, h0, 0.1, steel);
        box(x, h0 - 0.12, (z0 + z1) / 2, 0.08, 0.12, z1 - z0, steel);
        if (registering) obstacle(x, z1 - 0.15, 0.14, 0.14);
      }
      box((x0 + x1) / 2, h0 - 0.12, z1 - 0.15, x1 - x0, 0.12, 0.1, steel);
      const roof = (y) => {
        quad(pos(x0, y + h1, z0), pos(x1, y + h1, z0), pos(x1, y + h0, z1), pos(x0, y + h0, z1), it.tint ? 0x7d8a86 : 0xb2b8b8);
      };
      roof(0.02);
      roof(0.05);
      const len = Math.hypot(z1 - z0, h0 - h1);
      for (let x = x0; x < x1 - 0.01; x += 1)
        for (const y of [0.051, 0.019]) {
          const X = Math.min(x1, x + 1),
            [u0, v0, u1, v1] = [(896 + 1) / 1024, 1 - (128 + 127) / 1024, (896 + 127) / 1024, 1 - (128 + 1) / 1024];
          quad(pos(x, y + h1, z0), pos(X, y + h1, z0), pos(X, y + h0, z1), pos(x, y + h0, z1), it.tint ? 0xa0b2aa : white, 'lotKit', ((u1 - u0) * (X - x)) / 1, ((v1 - v0) * len) / 2, u0, v0);
        }
      return;
    }
    case 'bikes':
      for (const x of it.row) lotsBike(x, it.z, r);
      return;
    case 'bike':
      at(it.x, it.z, it.a - PI / 2, () => lotsBike(0, 0, r));
      return;
    case 'rack':
      lotsRod((it.x0 + it.x1) / 2, 0.3, it.z, it.x1 - it.x0, 0.04, 0.04, 0x8e9399);
      for (let x = it.x0; x <= it.x1 + 0.01; x += Math.max(0.6, (it.x1 - it.x0) / Math.max(1, Math.round((it.x1 - it.x0) / 1.8)))) lotsRod(x, lotsY, it.z, 0.04, 0.34, 0.04, 0x8e9399);
      return;
    case 'condenser':
      at(it.x, it.z, it.a, () => {
        box(0, lotsY, 0, 0.84, 0.1, 0.34, 0x9a9790, lotsKey);
        box(0, 0.06, 0, 0.8, 0.58, 0.3, 0xd6d2c9, lotsKey);
        if (materials.compressor) wall(-0.1, 0.1, 0.152, 0.5, 0.5, white, 'compressor');
        box(0.3, 0.3, -0.2, 0.05, 0.05, 0.2, 0xe8e4da, lotsKey);
        box(0.3, 0.3, -0.28, 0.06, 1.4, 0.06, 0xe8e4da, lotsKey);
      });
      return;
    case 'barrel':
      pole(it.x, lotsY, it.z, 0.25, 0.86, 0x3c6c94, 10, 0.24, lotsKey);
      pole(it.x, 0.81, it.z, 0.26, 0.05, 0x2f5878, 10, 0.26, lotsKey);
      box(it.x, 0.1, it.z + 0.24, 0.06, 0.06, 0.06, 0x8a8f93, lotsKey);
      return;
    case 'reel':
      // A hose reel on a light stand: two posts with feet and a handle,
      // and a drum wound with green hose.
      at(it.x, it.z, it.a, () => {
        for (const e of [-0.15, 0.15]) {
          box(e, lotsY, 0, 0.025, 0.56, 0.025, 0xd5d2ca, lotsKey);
          box(e, lotsY, 0, 0.03, 0.025, 0.3, 0xd5d2ca, lotsKey);
        }
        box(0, 0.52, 0, 0.3, 0.025, 0.025, 0xd5d2ca, lotsKey);
        lotsDisc(0, 0.3, 0, 0.13, 0.22, 0x2f6b34);
        for (const e of [-0.12, 0.12]) lotsDisc(e, 0.3, 0, 0.16, 0.012, 0xd5d2ca);
      });
      return;
    case 'pots':
      if (typeof homePot !== 'function') return;
      for (let i = 0; i < it.n; i++) homePot(it.x + (r() - 0.5) * 0.2, it.z + i * 0.38, 0.8 + r() * 0.6, Math.floor(r() * 4), [0x9a5a3a, 0x3d3a38, 0xb8b2a6, 0x7c4a33][Math.floor(r() * 4)]);
      return;
    case 'weed': {
      const h = 0.1 + it.s * 0.36,
        w = h * 1.2;
      at(it.x, it.z, r() * PI, () => {
        lotsFace(-w / 2, lotsY, w / 2, lotsY + h, 0, 'weed' + it.cell);
        at(0, 0, PI / 2, () => lotsFace(-w / 2, lotsY, w / 2, lotsY + h, 0, 'weed' + it.cell));
      });
      return;
    }
    case 'moss':
      lotsDecal(it.x0, it.z0, it.x1, it.z1, 0.38, 'moss');
      return;
    case 'drain': {
      box((it.x0 + it.x1) / 2, lotsY, it.z, it.x1 - it.x0, 0.012, 0.3, 0x8f8b84, lotsKey);
      for (let x = it.x0; x < it.x1 - 0.3; x += 0.5) {
        const [cx, cy, cw, ch] = lotsCellsKit.grate;
        quad(pos(x, lotsY + 0.016, it.z + 0.1), pos(x + 0.48, lotsY + 0.016, it.z + 0.1), pos(x + 0.48, lotsY + 0.016, it.z - 0.1), pos(x, lotsY + 0.016, it.z - 0.1), white, 'lotKit', (cw - 2) / 1024, (ch - 2) / 1024, (cx + 1) / 1024, 1 - (cy + ch - 1) / 1024);
      }
      return;
    }
    case 'bayLines':
      for (let x = it.x0; x <= it.x1 + 0.01; x += it.step) floor(x, lotsY + 0.006, (it.z0 + it.z1) / 2, 0.07, it.z1 - it.z0, 0xf3eee0, 'lane');
      floor((it.x0 + it.x1) / 2, lotsY + 0.006, it.z1, it.x1 - it.x0, 0.08, 0xf3eee0, 'lane');
      return;
    case 'hatch': {
      // A yellow keep-clear box with diagonal stripes.
      const { x, z, w, d } = it,
        col = 0xe6b93a;
      for (const [p, q, W, D] of [
        [x, z - d / 2, w, 0.1],
        [x, z + d / 2, w, 0.1],
        [x - w / 2, z, 0.1, d],
        [x + w / 2, z, 0.1, d],
      ])
        floor(p, lotsY + 0.006, q, W, D, col, 'lane');
      for (let t = -w / 2 + 0.5; t < w / 2; t += 0.6)
        at(x + t, z, PI / 4, () => floor(0, lotsY + 0.007, 0, Math.min(d, w / 2 - Math.abs(t) + 0.3) * 1.2, 0.08, col, 'lane'));
      return;
    }
    case 'crate': {
      const tint = it.tint;
      if (tint === 0) {
        box(it.x, lotsY, it.z, it.w, it.h, it.d, 0xa07c4e, lotsKey);
        at(it.x, it.z, 0, () => {
          lotsFace(-it.w / 2, lotsY, it.w / 2, lotsY + it.h, it.d / 2 + 0.005, 'pallet');
          at(0, 0, PI, () => lotsFace(-it.w / 2, lotsY, it.w / 2, lotsY + it.h, it.d / 2 + 0.005, 'pallet'));
        });
      } else if (tint === 1) {
        box(it.x, lotsY, it.z, it.w, it.h, it.d, 0x2a64a8, lotsKey);
        at(it.x, it.z, 0, () => {
          lotsFace(-it.w / 2, lotsY, it.w / 2, lotsY + it.h, it.d / 2 + 0.005, 'crate');
          at(0, 0, PI, () => lotsFace(-it.w / 2, lotsY, it.w / 2, lotsY + it.h, it.d / 2 + 0.005, 'crate'));
        });
      } else {
        box(it.x, lotsY, it.z, it.w, it.h, it.d, tint === 2 ? 0x2f6fb3 : 0x6d6f66, lotsKey);
        if (tint === 2)
          at(it.x, it.z, 0, () => {
            lotsFace(-it.w / 2 - 0.01, lotsY, it.w / 2 + 0.01, lotsY + it.h + 0.01, it.d / 2 + 0.01, 'tarp');
            at(0, 0, PI, () => lotsFace(-it.w / 2 - 0.01, lotsY, it.w / 2 + 0.01, lotsY + it.h + 0.01, it.d / 2 + 0.01, 'tarp'));
          });
      }
      return;
    }
    case 'cones':
      for (let i = 0; i < it.n; i++) {
        const x = it.x + i * 0.55;
        box(x, lotsY, it.z, 0.36, 0.03, 0.36, 0x2b2b2d, lotsKey);
        pole(x, lotsY + 0.03, it.z, 0.14, 0.66, 0xe0562a, 8, 0.025, lotsKey);
        pole(x, 0.33, it.z, 0.105, 0.14, 0xf2f1ea, 8, 0.075, lotsKey);
      }
      return;
    case 'lamp':
      at(it.x, it.z, 0, () => {
        box(0, 3.2, 0.06, 0.18, 0.12, 0.3, 0xd9dadb, lotsKey);
        box(0, 3.19, 0.06, 0.14, 0.012, 0.26, cream, 'glow');
        box(0, 3.3, -0.06, 0.05, 0.05, 0.12, 0x8d9195, lotsKey);
        if (typeof luminaire === 'function') luminaire(0, 0.4, 0.55, 3.1);
      });
      return;
  }
}
// A fence along a line: chain-link on posts (tall under the viaduct), or a
// low rope between stakes.
function lotsFenceDraw(it) {
  const { x0, z0, x1, z1 } = it,
    len = Math.hypot(x1 - x0, z1 - z0);
  at((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, x1 - x0), () => {
    if (it.type === 'mesh') {
      const h = it.tall ? 1.85 : 1.2,
        n = Math.max(1, Math.round(len / 2.4)),
        p = len / n;
      for (let i = 0; i <= n; i++) box(-len / 2 + i * p, lotsY, 0, 0.05, h + 0.05, 0.05, 0x8a9094, lotsKey);
      lotsRod(0, lotsY + h, 0, len, 0.04, 0.04, 0x8a9094);
      // Welded mesh, one atlas cell per metre or so of each panel.
      const [cx, cy, cw, ch] = lotsCellsKit.mesh;
      for (let i = 0; i < n; i++) {
        const xa = -len / 2 + i * p + 0.03,
          xb = xa + p - 0.06,
          m = Math.max(1, Math.round((xb - xa) / 1.1));
        for (let j = 0; j < m; j++) {
          const a = xa + ((xb - xa) * j) / m,
            b = xa + ((xb - xa) * (j + 1)) / m;
          quad(pos(a, lotsY + 0.06, 0), pos(b, lotsY + 0.06, 0), pos(b, lotsY + h, 0), pos(a, lotsY + h, 0), white, 'lotKit', (cw - 2) / 1024, (ch - 2) / 1024, (cx + 1) / 1024, 1 - (cy + ch - 1) / 1024);
        }
      }
    } else {
      const n = Math.max(1, Math.round(len / 1.8)),
        p = len / n,
        rope = it.type === 'chain' ? 0x3a3a3c : 0xe8d33a;
      for (let i = 0; i <= n; i++) {
        box(-len / 2 + i * p, lotsY, 0, 0.05, 0.62, 0.05, 0xe9e6dc, lotsKey);
        box(-len / 2 + i * p, lotsY + 0.5, 0, 0.055, 0.08, 0.055, 0xc8322a, lotsKey);
      }
      for (const y of [0.55, 0.3]) lotsRod(0, lotsY + y, 0, len, 0.02, 0.02, rope);
    }
  });
}
