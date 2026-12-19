// Street furniture: one painted atlas and a ward-wide placement plan.
// The plan is made once, before the first sector registers anything, from
// footprints, landmarks and road data only, so every prop lands in the same
// place whatever order the player loads the city in.
const kerbCells = {
  guard: [0, 0, 128, 128],
  wheel: [0, 128, 128, 128],
  ad0: [128, 0, 128, 256],
  ad1: [256, 0, 128, 256],
  ad2: [384, 0, 128, 256],
  ad3: [512, 0, 128, 256],
  stop: [640, 0, 128, 128],
  noParking: [768, 0, 128, 128],
  speed: [896, 0, 128, 128],
  crossing: [640, 128, 128, 128],
  walkers: [768, 128, 128, 128],
  mirror: [896, 128, 128, 128],
  nobori0: [0, 256, 128, 256],
  nobori1: [128, 256, 128, 256],
  nobori2: [256, 256, 128, 256],
  nobori3: [384, 256, 128, 256],
  board: [512, 256, 128, 128],
  busStop: [640, 256, 128, 128],
  net: [768, 256, 128, 128],
  mirrorBack: [896, 256, 128, 128],
  timetable: [512, 384, 128, 128],
  solid: [640, 384, 128, 128],
  foliage: [768, 384, 128, 128],
  stopText: [0, 512, 128, 384],
  speedText: [128, 512, 128, 256],
  shutter: [256, 512, 128, 256],
  fence: [384, 512, 128, 128],
  grate: [512, 512, 128, 128],
  treeGrate: [640, 512, 128, 128],
  hydrant: [768, 512, 128, 128],
  vent: [896, 512, 128, 128],
  kerbJoint: [384, 640, 128, 128],
  tactileDots: [512, 640, 128, 128],
};
const kerb = {
  ready: false,
  still: new Set(),
  info: new Map(),
  roads: new Map(),
  rails: new Map(),
  vertices: new Map(),
  taken: new Map(),
  poles: new Map(),
  spans: new Map(),
  junctions: new Map(),
};
function kerbAtlas() {
  if (materials.streetKit) return;
  const ink = '#ffffff',
    jp = font,
    rnd = random(7741);
  const atlas = paint(1024, 1024, (c) => {
    const cell = (name, draw) => {
      const [x, y, w, h] = kerbCells[name];
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.translate(x, y);
      draw(w, h);
      c.restore();
    };
    const disc = (r, fill) => {
      c.beginPath();
      c.arc(64, 64, r, 0, 2 * PI);
      c.fillStyle = fill;
      c.fill();
    };
    const text = (t, x, y, size, fill, weight = 900) => {
      c.font = weight + ' ' + size + 'px ' + jp;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = fill;
      c.fillText(t, x, y);
    };
    const stand = (x, y, s) => {
      // A simple walking figure for pictograms.
      c.beginPath();
      c.arc(x, y - 22 * s, 7 * s, 0, 2 * PI);
      c.fill();
      c.lineWidth = 7 * s;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, y - 12 * s);
      c.lineTo(x - 2 * s, y + 6 * s);
      c.lineTo(x - 10 * s, y + 24 * s);
      c.moveTo(x - 2 * s, y + 6 * s);
      c.lineTo(x + 8 * s, y + 24 * s);
      c.moveTo(x - 12 * s, y + 2 * s);
      c.lineTo(x, y - 8 * s);
      c.lineTo(x + 11 * s, y + 1 * s);
      c.stroke();
    };
    cell('guard', (w, h) => {
      c.fillStyle = '#f2c22e';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1c1b1d';
      for (let i = -4; i < 8; i++) {
        c.beginPath();
        c.moveTo(i * 32, h);
        c.lineTo(i * 32 + 16, h);
        c.lineTo(i * 32 + 16 + h, 0);
        c.lineTo(i * 32 + h, 0);
        c.fill();
      }
      for (let i = 0; i < 900; i++) {
        c.fillStyle = rnd() < 0.5 ? '#00000014' : '#ffffff10';
        c.fillRect(rnd() * w, rnd() * h, 2, 2);
      }
    });
    cell('wheel', () => {
      c.strokeStyle = '#18181a';
      c.lineWidth = 9;
      c.beginPath();
      c.arc(64, 64, 58, 0, 2 * PI);
      c.stroke();
      c.strokeStyle = '#a9adb1';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(64, 64, 52, 0, 2 * PI);
      c.stroke();
      c.lineWidth = 1.6;
      for (let i = 0; i < 18; i++) {
        const a = (i * PI) / 9;
        c.beginPath();
        c.moveTo(64 + Math.cos(a) * 6, 64 + Math.sin(a) * 6);
        c.lineTo(64 + Math.cos(a + 0.5) * 52, 64 + Math.sin(a + 0.5) * 52);
        c.stroke();
      }
      disc(8, '#7e8286');
    });
    [
      ['ad0', '#1d5f9e', '歯科医院', 'この先50m'],
      ['ad1', '#2f7b45', '学習塾', '駅前すぐ'],
      ['ad2', '#d0602a', '整骨院', '右へ30m'],
      ['ad3', '#f4efe2', '不動産', '賃貸・売買'],
    ].forEach(([name, bg, title, note], i) =>
      cell(name, (w, h) => {
        const fg = i === 3 ? '#20314f' : '#ffffff';
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
        c.fillStyle = i === 3 ? '#c8302a' : '#ffffffd0';
        c.fillRect(0, 10, w, 7);
        c.fillRect(0, h - 17, w, 7);
        const n = title.length;
        for (let j = 0; j < n; j++) text(title[j], w / 2, 46 + j * (150 / n), Math.min(40, 150 / n), fg);
        c.save();
        c.translate(w / 2, h - 48);
        c.scale(0.55, 1);
        text(note, 0, 0, 22, fg, 700);
        c.restore();
        c.fillStyle = fg;
        c.beginPath();
        c.moveTo(w / 2 - 16, h - 28);
        c.lineTo(w / 2 + 16, h - 28);
        c.lineTo(w / 2, h - 20);
        c.fill();
      }),
    );
    cell('stop', () => {
      const tri = (inset, fill) => {
        c.beginPath();
        c.moveTo(4 + inset * 1.7, 10 + inset);
        c.lineTo(124 - inset * 1.7, 10 + inset);
        c.lineTo(64, 118 - inset * 2);
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      };
      tri(0, '#ffffff');
      tri(6, '#c8211f');
      text('止まれ', 64, 40, 27, ink);
    });
    cell('noParking', () => {
      disc(60, '#ffffff');
      disc(56, '#c9282a');
      disc(45, '#1d5aa6');
      c.strokeStyle = '#c9282a';
      c.lineWidth = 11;
      c.beginPath();
      c.moveTo(32, 32);
      c.lineTo(96, 96);
      c.stroke();
    });
    cell('speed', () => {
      disc(60, '#ffffff');
      disc(56, '#c9282a');
      disc(43, '#ffffff');
      c.save();
      c.translate(64, 66);
      c.scale(0.8, 1.1);
      text('30', 0, 0, 52, '#1d4f9e');
      c.restore();
    });
    cell('crossing', () => {
      c.fillStyle = '#ffffff';
      c.fillRect(2, 2, 124, 124);
      c.fillStyle = '#1f5cad';
      c.fillRect(7, 7, 114, 114);
      c.beginPath();
      c.moveTo(64, 14);
      c.lineTo(116, 108);
      c.lineTo(12, 108);
      c.closePath();
      c.fillStyle = '#ffffff';
      c.fill();
      c.fillStyle = '#1b1b1d';
      for (let i = 0; i < 4; i++) c.fillRect(30 + i * 19, 96, 11, 8);
      c.strokeStyle = c.fillStyle;
      stand(64, 72, 0.95);
    });
    cell('walkers', () => {
      disc(60, '#ffffff');
      disc(55, '#1d5aa6');
      c.fillStyle = c.strokeStyle = '#ffffff';
      stand(50, 64, 1.05);
      stand(80, 74, 0.72);
    });
    cell('mirror', () => {
      disc(62, '#e96f1c');
      const g = c.createLinearGradient(0, 12, 0, 116);
      g.addColorStop(0, '#dbe9f5');
      g.addColorStop(0.45, '#a9bccb');
      g.addColorStop(0.52, '#6c6f72');
      g.addColorStop(1, '#3d3f43');
      disc(53, g);
      c.globalAlpha = 0.35;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(46, 40, 22, 11, -0.6, 0, 2 * PI);
      c.fill();
      c.globalAlpha = 1;
      c.fillStyle = '#5a5d60';
      c.fillRect(20, 62, 88, 3);
    });
    cell('mirrorBack', () => {
      disc(62, '#e96f1c');
      disc(54, '#59595b');
      c.strokeStyle = '#3c3c3e';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(64, 64, 30, 0, 2 * PI);
      c.stroke();
    });
    [
      ['nobori0', '#c9262b', '営業中', '#ffffff'],
      ['nobori1', '#1f4f9a', 'ランチ', '#ffffff'],
      ['nobori2', '#f1c232', '生ビール', '#1c1a1a'],
      ['nobori3', '#2d7a3a', 'やきとり', '#ffffff'],
    ].forEach(([name, bg, label, fg]) =>
      cell(name, (w, h) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, w, 22);
        c.fillStyle = bg;
        c.fillRect(0, 24, w, 4);
        c.fillStyle = '#fff8e8';
        for (let y = 36; y < h; y += 40) c.fillRect(0, y, 9, 14);
        const n = label.length;
        for (let j = 0; j < n; j++) text(label[j], w / 2 + 4, 52 + j * (190 / n), Math.min(70, 190 / n), fg);
      }),
    );
    cell('board', (w, h) => {
      c.fillStyle = '#7a5434';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#21302a';
      c.fillRect(8, 8, w - 16, h - 16);
      c.save();
      c.translate(w / 2, 0);
      c.scale(0.8, 1);
      text('本日の', 0, 30, 22, '#f4efe2', 700);
      text('おすすめ', 0, 56, 22, '#f8d37a', 700);
      c.restore();
      c.strokeStyle = '#e8e2d2aa';
      c.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(20, 76 + i * 11);
        c.lineTo(52 + rnd() * 52, 76 + i * 11);
        c.stroke();
      }
    });
    cell('busStop', () => {
      disc(62, '#ffffff');
      disc(57, '#2b7a4b');
      disc(46, '#ffffff');
      c.fillStyle = '#2b7a4b';
      c.fillRect(38, 46, 52, 30);
      c.fillStyle = '#ffffff';
      c.fillRect(43, 51, 42, 11);
      disc(0, '#fff');
      text('バス', 64, 92, 20, '#2b7a4b');
    });
    cell('net', (w, h) => {
      c.strokeStyle = '#2f8a4c';
      c.lineWidth = 3;
      for (let i = -h; i < w + h; i += 14) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + h, h);
        c.moveTo(i + h, 0);
        c.lineTo(i, h);
        c.stroke();
      }
    });
    cell('timetable', (w, h) => {
      c.fillStyle = '#f5f3ec';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#2b7a4b';
      c.fillRect(0, 0, w, 18);
      c.fillStyle = '#5b5d63';
      for (let y = 26; y < h - 6; y += 9)
        for (let x = 8; x < w - 8; x += 14) if (rnd() < 0.7) c.fillRect(x, y, 9, 3);
    });
    // The stop line and 止まれ of the plan's stop marks are painted with the
    // other markings (roadsStopMarks in roads-paint.js), so these cells stay
    // empty and the alpha test drops the plan's quads.
    cell('solid', () => {});
    cell('foliage', (w, h) => {
      for (let i = 0; i < 260; i++) {
        const x = 14 + rnd() * (w - 28),
          y = 10 + rnd() * (h - 20),
          d = Math.hypot((x - w / 2) / w, (y - h * 0.62) / h);
        if (d > 0.42) continue;
        c.fillStyle = ['#3f6b2c', '#55823a', '#6f9a45', '#2f5323', '#86ad55'][Math.floor(rnd() * 5)];
        c.beginPath();
        c.ellipse(x, y, 4 + rnd() * 5, 2 + rnd() * 3, rnd() * PI, 0, 2 * PI);
        c.fill();
      }
    });
    cell('stopText', () => {});
    // Roller shutter: pressed steel slats with a bottom rail and grime.
    cell('shutter', (w, h) => {
      c.fillStyle = '#c3c7c9';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < h - 10; y += 7) {
        c.fillStyle = '#8b9093';
        c.fillRect(0, y + 5, w, 2);
        c.fillStyle = '#e4e7e8';
        c.fillRect(0, y, w, 1);
      }
      const g = c.createLinearGradient(0, h * 0.55, 0, h);
      g.addColorStop(0, '#00000000');
      g.addColorStop(1, '#3a332a55');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#5d6164';
      c.fillRect(0, h - 10, w, 10);
      c.fillRect(w / 2 - 9, h - 22, 18, 6);
      for (let i = 0; i < 500; i++) {
        c.fillStyle = rnd() < 0.5 ? '#00000012' : '#ffffff14';
        c.fillRect(rnd() * w, rnd() * h, 2, 1);
      }
    });
    // Chain-link mesh; the gaps are cut out by the alpha test.
    cell('fence', (w, h) => {
      c.strokeStyle = '#a3a9ad';
      c.lineWidth = 2.2;
      for (let i = -h; i < w + h; i += 16) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + h, h);
        c.moveTo(i + h, 0);
        c.lineTo(i, h);
        c.stroke();
      }
    });
    // A steel drain grate: bearing bars in a frame.
    cell('grate', (w, h) => {
      c.fillStyle = '#4a4744';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#121112';
      for (let x = 12; x < w - 10; x += 9) c.fillRect(x, 10, 5, h - 20);
      c.fillStyle = '#4a4744';
      for (let y = 10; y < h - 10; y += 36) c.fillRect(10, y, w - 20, 3);
      c.strokeStyle = '#6c6965';
      c.lineWidth = 3;
      c.strokeRect(5, 5, w - 10, h - 10);
    });
    // A cast-iron tree grate with the trunk hole cut out.
    cell('treeGrate', (w, h) => {
      c.fillStyle = '#34302d';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#141212';
      c.lineWidth = 4;
      for (let r = 22; r < 64; r += 9) {
        for (let i = 0; i < 24; i++) {
          const a0 = (i / 24) * 2 * PI + (r % 2) * 0.1;
          c.beginPath();
          c.arc(64, 64, r, a0, a0 + 0.17);
          c.stroke();
        }
      }
      c.strokeStyle = '#57514b';
      c.lineWidth = 3;
      c.strokeRect(3, 3, w - 6, h - 6);
      c.globalCompositeOperation = 'destination-out';
      disc(17, '#000');
      c.globalCompositeOperation = 'source-over';
    });
    // The red fire-hydrant marker plate.
    cell('hydrant', () => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#c8211f';
      c.fillRect(6, 6, 116, 116);
      c.save();
      c.translate(64, 64);
      c.scale(0.8, 1);
      text('消火栓', 0, 0, 40, '#ffffff');
      c.restore();
    });
    // Louvred door of a pad-mounted transformer, with a warning sticker.
    cell('vent', (w, h) => {
      c.fillStyle = '#7f8b80';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#5d675e';
      for (let y = 14; y < 70; y += 8) c.fillRect(14, y, w - 28, 4);
      c.fillStyle = '#9aa69b';
      for (let y = 18; y < 70; y += 8) c.fillRect(14, y, w - 28, 1);
      c.fillStyle = '#f2c22e';
      c.beginPath();
      c.moveTo(64, 80);
      c.lineTo(82, 112);
      c.lineTo(46, 112);
      c.closePath();
      c.fill();
      c.fillStyle = '#1c1b1d';
      c.beginPath();
      c.moveTo(66, 88);
      c.lineTo(58, 101);
      c.lineTo(64, 101);
      c.lineTo(61, 109);
      c.lineTo(70, 96);
      c.lineTo(64, 96);
      c.closePath();
      c.fill();
      c.strokeStyle = '#4c554d';
      c.lineWidth = 3;
      c.strokeRect(4, 4, w - 8, h - 8);
    });
    // Kerb stone face: pale concrete with dark joints at the cell edges.
    cell('kerbJoint', (w, h) => {
      c.fillStyle = '#d4cfc6';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) {
        c.fillStyle = rnd() < 0.5 ? '#00000014' : '#ffffff18';
        c.fillRect(rnd() * w, rnd() * h, 2, 2);
      }
      c.fillStyle = '#6f6a63';
      c.fillRect(0, 0, 3, h);
      c.fillRect(w - 2, 0, 2, h);
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#00000000');
      g.addColorStop(1, '#2a241c40');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    // Four yellow warning blocks (30 cm, 5 by 5 raised dots each), worn and
    // grimy at the joints.
    cell('tactileDots', (w, h) => {
      c.fillStyle = '#c3913a';
      c.fillRect(0, 0, w, h);
      for (let bx = 0; bx < 2; bx++)
        for (let by = 0; by < 2; by++) {
          const x0 = bx * 64,
            y0 = by * 64;
          c.fillStyle = rnd() < 0.5 ? '#c99a3e' : '#bd8c36';
          c.fillRect(x0 + 1, y0 + 1, 62, 62);
          for (let i = 0; i < 5; i++)
            for (let j = 0; j < 5; j++) {
              const x = x0 + 6.4 + i * 12.8,
                y = y0 + 6.4 + j * 12.8;
              for (const [dx, dy, r, fill] of [[1, 1.2, 4.2, '#8a6527'], [0, 0, 4, '#e8b748'], [-1, -1, 2, '#fbe28f']]) {
                c.beginPath();
                c.arc(x + dx, y + dy, r, 0, 2 * PI);
                c.fillStyle = fill;
                c.fill();
              }
            }
        }
      c.fillStyle = '#7d5f2a';
      for (const v of [0, 63, 127]) {
        c.fillRect(v, 0, 2, h);
        c.fillRect(0, v, w, 2);
      }
      for (let i = 0; i < 500; i++) {
        c.fillStyle = rnd() < 0.6 ? '#3a2a1418' : '#ffffff14';
        c.fillRect(rnd() * w, rnd() * h, 2, 2);
      }
    });
    cell('speedText', (w, h) => {
      c.save();
      c.translate(w / 2, h / 2);
      c.scale(1, 2.6);
      text('30', 0, 3, 88, '#f4f2ea');
      c.restore();
    });
  });
  material('streetKit', atlas, { alphaTest: 0.5 });
  if (typeof lightShader === 'function') lightShader(materials.streetKit, 'streetKit');
}
// Texture coordinates of one atlas cell, inset to keep mipmaps from bleeding.
function kerbUV(name) {
  const [x, y, w, h] = kerbCells[name],
    g = 2;
  return [(x + g) / 1024, 1 - (y + h - g) / 1024, (x + w - g) / 1024, 1 - (y + g) / 1024];
}
function kerbQuad(a, b, c, d, name, key = 'streetKit', tint = white) {
  const [u0, v0, u1, v1] = kerbUV(name);
  quad(a, b, c, d, tint, key, u1 - u0, v1 - v0, u0, v0);
}
// A flat picture facing local +z, in the current frame.
function kerbPanel(x, y, z, w, h, name, tint) {
  kerbQuad(pos(x - w / 2, y, z), pos(x + w / 2, y, z), pos(x + w / 2, y + h, z), pos(x - w / 2, y + h, z), name, 'streetKit', tint);
}
// A sleeve that wraps one atlas cell once around a pole; turn picks the facing.
function kerbSleeve(x, y, z, r, h, name, turn = 0, n = 8) {
  const [u0, v0, u1, v1] = kerbUV(name);
  for (let j = 0; j < n; j++) {
    const ring = (i, H) => {
      const a = turn + (i * 2 * PI) / n;
      return pos(x + Math.sin(a) * r, H, z + Math.cos(a) * r);
    };
    const f = (u1 - u0) / n;
    quad(ring(j, y), ring(j + 1, y), ring(j + 1, y + h), ring(j, y + h), white, 'streetKit', f, v1 - v0, u0 + f * j, v0);
  }
}
// World-space tests. Only the snapshot of footprints and landmarks taken
// before any sector loads, plus the plan's own props, count as occupied.
// The snapshot's outlines in each 16 m cell, in the order of solids, kept
// once the snapshot is taken (it does not change after).
const kerbStill = new Map();
function kerbStillIn(id) {
  let list = kerbStill.get(id);
  if (!list) {
    list = (solids.get(id) || []).filter((p) => kerb.still.has(p));
    if (kerb.ready) kerbStill.set(id, list);
  }
  return list;
}
function kerbCellsAround(u, v, r) {
  const ids = new Set([hash(u, v), hash(u - r, v - r), hash(u + r, v - r), hash(u + r, v + r), hash(u - r, v + r)]);
  if (ids.size === 1) return kerbStillIn(hash(u, v));
  const found = new Set();
  for (const id of ids) for (const p of kerbStillIn(id)) found.add(p);
  return found;
}
// The bounds (x0, z0, x1, z1) of an outline, a millimetre wider all round:
// a point outside them is outside the outline (inside() is false there), so
// a test against them spares inside() for all but the outlines a point is
// near. Bounds of the snapshot's outlines in a cell, in kerbStillIn's order,
// are kept with its list.
function kerbBounds(paths) {
  const box = [];
  for (let n = 0; n < paths.length; n++) {
    const p = paths[n];
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      if (p[i] < x0) x0 = p[i];
      if (p[i] > x1) x1 = p[i];
      if (p[i + 1] < z0) z0 = p[i + 1];
      if (p[i + 1] > z1) z1 = p[i + 1];
    }
    box.push(x0 - 1e-3, z0 - 1e-3, x1 + 1e-3, z1 + 1e-3);
  }
  return box;
}
const kerbStillBox = new Map();
// Whether an outline of the snapshot holds the point, or with r one of the
// four points r away along the axes, looking in the 16 m cells of the point
// and of the corners r away (each cell once; an outline in two cells may be
// tested twice, which gives the same answer).
function kerbBuilt(u, v, r = 0) {
  const c0 = hash(u, v),
    c1 = hash(u - r, v - r),
    c2 = hash(u + r, v - r),
    c3 = hash(u + r, v + r),
    c4 = hash(u - r, v + r);
  return (
    kerbBuiltIn(c0, u, v, r) ||
    (c1 !== c0 && kerbBuiltIn(c1, u, v, r)) ||
    (c2 !== c0 && c2 !== c1 && kerbBuiltIn(c2, u, v, r)) ||
    (c3 !== c0 && c3 !== c1 && c3 !== c2 && kerbBuiltIn(c3, u, v, r)) ||
    (c4 !== c0 && c4 !== c1 && c4 !== c2 && c4 !== c3 && kerbBuiltIn(c4, u, v, r))
  );
}
function kerbBuiltIn(id, u, v, r) {
  const list = kerbStillIn(id);
  if (!list.length) return false;
  let box = kerbStillBox.get(id);
  if (!box || box.length !== list.length * 4) {
    box = kerbBounds(list);
    if (kerb.ready) kerbStillBox.set(id, box);
  }
  const R = Math.abs(r);
  for (let n = 0, b = 0; n < list.length; n++, b += 4) {
    if (u + R < box[b] || u - R > box[b + 2] || v + R < box[b + 1] || v - R > box[b + 3]) continue;
    const p = list[n];
    if (
      inside(u, v, p) ||
      (r &&
        (inside(u - r, v, p) || inside(u + r, v, p) || inside(u, v - r, p) || inside(u, v + r, p)))
    )
      return true;
  }
  return false;
}
// Water or land, remembered per 8 m cell where no shoreline comes near
// (kerbNearShore), since all of such a cell is one or the other.
const kerbWetCells = new Map();
function kerbWet(u, v) {
  const id = hash(u, v, 8);
  let wet = kerbWetCells.get(id);
  if (wet !== undefined) return wet;
  // Only the waters whose outer ring's bounds hold the point can hold it.
  const box = kerbWaterBox || (kerbWaterBox = kerbBounds(data.water.map((rings) => rings[0])));
  wet = false;
  for (let w = 0, b = 0; w < data.water.length && !wet; w++, b += 4) {
    if (u < box[b] || u > box[b + 2] || v < box[b + 1] || v > box[b + 3]) continue;
    const rings = data.water[w];
    if (!inside(u, v, rings[0])) continue;
    wet = true;
    for (let i = 1; i < rings.length; i++) if (inside(u, v, rings[i])) wet = false;
  }
  if (!kerbNearShore(u, v)) kerbWetCells.set(id, wet);
  return wet;
}
let kerbWaterBox = null;
// In the ward or not, remembered as kerbWet is, per 8 m cell where the
// border comes near neither it nor its neighbours (kerbNearBorder): the
// border then stays more than 6 m from all of the cell, which is wholly in
// or out.
const kerbWardCells = new Map();
function kerbInWard(u, v) {
  const id = hash(u, v, 8);
  let into = kerbWardCells.get(id);
  if (into !== undefined) return into;
  into = inside(u, v, data.border);
  if (!kerbNearBorder(u, v)) kerbWardCells.set(id, into);
  return into;
}
let kerbBorder = null;
function kerbNearBorder(u, v) {
  if (!kerbBorder) {
    kerbBorder = new Set();
    edges(
      data.border,
      (a, b, c, d) => {
        const n = Math.ceil(Math.hypot(c - a, d - b) / 4) || 1;
        for (let i = 0; i <= n; i++) kerbBorder.add(hash(a + ((c - a) * i) / n, b + ((d - b) * i) / n, 8));
      },
      true,
    );
  }
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) if (kerbBorder.has(hash(u + i * 8, v + j * 8, 8))) return true;
  return false;
}
// 8 m cells crossed by a mapped shoreline. Embankment walks and canal edges
// keep their open views, so no poles or kerb props stand within a cell of them.
let kerbShore = null;
function kerbNearShore(u, v) {
  if (!kerbShore) {
    kerbShore = new Set();
    for (const rings of data.water)
      for (const ring of rings)
        edges(
          ring,
          (a, b, c, d) => {
            const n = Math.ceil(Math.hypot(c - a, d - b) / 4) || 1;
            for (let i = 0; i <= n; i++) kerbShore.add(hash(a + ((c - a) * i) / n, b + ((d - b) * i) / n, 8));
          },
          true,
        );
  }
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) if (kerbShore.has(hash(u + i * 8, v + j * 8, 8))) return true;
  return false;
}
function kerbBanned(u, v) {
  return (
    !kerbInWard(u, v) ||
    pedestrianStreet(u, v) ||
    pavedPath(u, v) ||
    reserveSite(u, v) ||
    skipPlanting(u, v) ||
    Math.hypot(u - stops[0][2], v - stops[0][3]) < 70 ||
    (v < 0 && v > -500 && Math.abs(u - axis(v)) < 34) ||
    // Keep the first view from every map stop clear of poles and props.
    stops.some(([, , x, z]) => Math.hypot(u - x, v - z) < 9) ||
    kerbNearShore(u, v) ||
    parks.some(([x, z, a, b]) => ((u - x) / a) ** 2 + ((v - z) / b) ** 2 < 1)
  );
}
// The widest radius taken so far: the reach of kerbTaken's look round.
let kerbTakenReach = 0;
function kerbTake(u, v, r) {
  const id = hash(u, v, 4);
  if (!kerb.taken.has(id)) kerb.taken.set(id, []);
  kerb.taken.get(id).push([u, v, r]);
  if (r > kerbTakenReach) kerbTakenReach = r;
}
const kerbNone = [];
// A spot taken within r of (u, v), in the 4 m cells around it. A cell holds
// the spots of its own square, so one wholly beyond reach of every taken
// radius is passed over unread.
function kerbTaken(u, v, r) {
  const reach = r + kerbTakenReach + 1e-6;
  for (let i = -1; i <= 1; i++) {
    const x0 = Math.floor((u + i * 4) / 4) * 4;
    if (u + reach < x0 || u - reach > x0 + 4) continue;
    for (let j = -1; j <= 1; j++) {
      const z0 = Math.floor((v + j * 4) / 4) * 4;
      if (v + reach < z0 || v - reach > z0 + 4) continue;
      for (const [x, z, R] of kerb.taken.get(hash(u + i * 4, v + j * 4, 4)) || kerbNone)
        if (Math.hypot(x - u, z - v) < r + R) return true;
    }
  }
  return false;
}
// The widest road surface that covers this point, other than the given row.
function kerbOnRoad(u, v, row = -1, margin = 0) {
  for (const [a, b, c, d, k, r] of kerb.roads.get(hash(u, v)) || []) {
    if (r === row) continue;
    const t = clamp(((u - a) * (c - a) + (v - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1);
    if (Math.hypot(a + t * (c - a) - u, b + t * (d - b) - v) < widths[k] / 2 + margin) return true;
  }
  return false;
}
// A spot a solid prop of radius r may stand on.
function kerbNearRail(u, v, r) {
  for (const [a, b, c, d] of kerb.rails.get(hash(u, v)) || []) {
    const t = clamp(((u - a) * (c - a) + (v - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1);
    if (Math.hypot(a + t * (c - a) - u, b + t * (d - b) - v) < r) return true;
  }
  return false;
}
function kerbOpen(u, v, r, row = -1, margin = 0) {
  return (
    !kerbBanned(u, v) &&
    !kerbNearRail(u, v, 2.7) &&
    !kerbBuilt(u, v, r) &&
    !kerbTaken(u, v, r) &&
    !kerbOnRoad(u, v, row, margin) &&
    !kerbWet(u, v)
  );
}
const kerbKey = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10);
function kerbPlan() {
  for (const _ of kerbPlanning());
}
// The plan in pieces. The loader makes it as a step of its own (planWard)
// and pauses at each yield; streetSector() makes it in one go if the first
// sector loads without it.
function* kerbPlanning() {
  if (kerb.ready) return;
  kerb.ready = true;
  for (const paths of solids.values()) for (const p of paths) kerb.still.add(p);
  for (const s of sectors.values()) for (const b of s.buildings) kerb.info.set(b.p, b);
  data.roads.forEach(([k, ...p], row) => {
    edges(p, (a, b, c, d) => {
      const m = widths[k] / 2 + 2;
      for (let x = Math.floor((Math.min(a, c) - m) / 16); x <= Math.floor((Math.max(a, c) + m) / 16); x++)
        for (let z = Math.floor((Math.min(b, d) - m) / 16); z <= Math.floor((Math.max(b, d) + m) / 16); z++) {
          const id = x * 10000 + z;
          if (!kerb.roads.has(id)) kerb.roads.set(id, []);
          kerb.roads.get(id).push([a, b, c, d, k, row]);
        }
    });
    for (let i = 0; i < p.length; i += 2) {
      const key = kerbKey(p[i], p[i + 1]);
      if (!kerb.vertices.has(key)) kerb.vertices.set(key, []);
      kerb.vertices.get(key).push([row, k, i]);
    }
  });
  for (const p of data.rail)
    edges(p, (a, b, c, d) => {
      for (let x = Math.floor((Math.min(a, c) - 4) / 16); x <= Math.floor((Math.max(a, c) + 4) / 16); x++)
        for (let z = Math.floor((Math.min(b, d) - 4) / 16); z <= Math.floor((Math.max(b, d) + 4) / 16); z++) {
          const id = x * 10000 + z;
          if (!kerb.rails.has(id)) kerb.rails.set(id, []);
          kerb.rails.get(id).push([a, b, c, d]);
        }
    });
  // Lamps and signals from road() keep their sidewalk spots.
  for (const s of sectors.values())
    for (const [a, b, c, d, k] of s.roads) {
      if (k < 2 || pavedPath(a, b)) continue;
      const len = Math.hypot(c - a, d - b),
        w = widths[k];
      segment(a, b, c, d, () => {
        if (len > 18) for (const side of [-1, 1]) kerbTake(...world(side * len * 0.24, side * (w * 0.5 + 0.33)), 0.45);
        if (k >= 3 && len > 21) kerbTake(...world(-len * 0.5 + 4, w * 0.5 + 0.12), 0.6);
        if (k >= 3 && len > 32) kerbTake(...world(len * 0.5 - 4, -w * 0.5 - 0.12), 0.6);
      });
    }
  yield;
  if (typeof utilityPlan === 'function') utilityPlan();
  yield;
  if (typeof furniturePlan === 'function') yield* furniturePlan();
  if (typeof lifePlan === 'function') yield* lifePlan();
}
// Called by the loader just before the first sector loads, so the plan sees
// the same footprints and landmarks as it would from streetSector().
async function planWard() {
  kerbAtlas();
  for (const _ of kerbPlanning()) await loadPause();
}
// The other roads meeting the start (at = 0) or end of a polyline.
function kerbJoin(p, row, end) {
  const i = end ? p.length - 2 : 0;
  return (kerb.vertices.get(kerbKey(p[i], p[i + 1])) || []).filter(([r]) => r !== row);
}
function kerbAdd(map, u, v, item) {
  const id = hash(u, v, size);
  if (!map.has(id)) map.set(id, []);
  map.get(id).push(item);
}
// Hooks called by updateCity for each sector: the city layer, then the
// shorter-range detail layer. Generators: updateCity runs them through, and
// while you walk they yield between their layers (cityWork in src/city.js).
function* streetSector(s) {
  kerbAtlas();
  kerbPlan();
  const id = hash(s.x, s.z, size);
  if (typeof utilityPoles === 'function') utilityPoles(id);
  yield;
  if (typeof furnitureSector === 'function') furnitureSector(id, false);
  yield;
  if (typeof edgeExtras === 'function') edgeExtras(s, false);
}
function* streetSectorDetail(s) {
  const id = hash(s.x, s.z, size);
  if (typeof utilityWires === 'function') utilityWires(id);
  yield;
  if (typeof furnitureSector === 'function') furnitureSector(id, true);
  yield;
  if (typeof viaductDetail === 'function') viaductDetail(s);
  yield;
  if (typeof edgeDetail === 'function') edgeDetail(s);
}
