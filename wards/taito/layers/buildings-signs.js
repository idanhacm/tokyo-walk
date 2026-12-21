// Tenant signs on mixed-use buildings in shopping areas and along main roads.
// Each shop wall of such a building gets a seeded plan (tenantPlan): a stack
// of projecting box signs (one per storey), a long vertical sign or a tenant
// directory tower up the floors at one end, now and then a second long sign
// higher up at the other end, a fascia band over the shop, bands across the
// spandrels of the upper floors and big lettering stuck on upper-floor
// windows; and the odd billboard frame on the roof. All panels share one
// painted sheet ('signboard') that glows with the other signs at night; the
// window lettering is cut out of it by its alpha.
// Generic categories and invented names only: no real businesses, phone
// numbers or addresses.
const tenantTall = [
  'カラオケ', '歯科', '居酒屋', '美容室', '英会話', '不動産', '焼肉', '麻雀',
  '整体院', '学習塾', '眼科', '薬局', 'スナック', '中華料理', '喫茶', 'ネイル',
];
const tenantWide = ['カラオケ', '英会話教室', '不動産 賃貸', '歯科医院', '焼肉 ホルモン', '居酒屋 酒場', '学習塾', '中華料理'];
// Long vertical signs: a trade with a small line under it.
const tenantLong = [['居酒屋', '炭火焼'], ['カラオケ', '全室個室'], ['スナック', '夕月'], ['中華料理', '餃子']];
// Directory towers: the tenants of five floors, top floor first.
const tenantFloors = [
  ['麻雀', 'スナック', '英会話', '整体', '歯科'],
  ['バー', '美容室', 'ネイル', '学習塾', '内科'],
  ['囲碁', '鍼灸院', '税理士', '不動産', '眼科'],
  ['空室', '書道', '喫茶', '司法書士', '薬局'],
];
// Bands along the spandrel under an upper floor's windows.
const tenantBands = ['英会話スクール', '歯科クリニック', '整体・マッサージ', 'ネイルサロン', '司法書士事務所', '学習塾 個別指導', 'ダンス教室', '鍼灸 接骨院'];
// Lettering on window glass.
const tenantGlass = ['英会話', '歯科', 'スナック', '麻雀', '学習塾', 'ネイル', '美容室', 'BAR'];
const tenantInks = [
  ['#f6f2e6', '#c1271d'], ['#d42a1e', '#fff8e4'], ['#1d4c8a', '#ffffff'], ['#f4c20d', '#1c1c1c'],
  ['#1d7746', '#ffffff'], ['#151515', '#ffd347'], ['#ffffff', '#1d4c8a'], ['#e5691b', '#ffffff'],
  ['#6a2a79', '#fff0ff'], ['#fdfcf7', '#222222'], ['#0f6a78', '#fffbe9'], ['#a3191f', '#ffe9b8'],
];
const tenantGlassInks = ['#ffffff', '#ffe14a', '#ffffff', '#ff5a3c', '#ffffff', '#ffe9f2', '#7fd4ff', '#ffffff'];
// The sheet, 1024 × 2048 canvas pixels (y down): tall panels (128 × 256) in
// rows 0–512, wide ones (512 × 128) to 1024, long ones (128 × 512) to 1536,
// spandrel bands (512 × 60) to 1776 and window lettering (256 × 128, clear
// around the letters) from 1792.
const signboardW = 1024,
  signboardH = 2048;
function signboardSurface() {
  const sheet = paint(signboardW, signboardH, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    // The frame, the light of the tubes behind and the wear are the
    // shader's (signShader): a panel is the print alone.
    const panel = (x, y, w, h, [bg, fg], draw, rim = 7) => {
      c.fillStyle = bg;
      c.fillRect(x, y, w, h);
      if (rim) {
        c.strokeStyle = fg;
        c.globalAlpha = 0.55;
        c.lineWidth = 3;
        c.strokeRect(x + rim, y + rim, w - 2 * rim, h - 2 * rim);
        c.globalAlpha = 1;
      }
      c.fillStyle = fg;
      draw();
    };
    const vertical = (chars, x, y, step) =>
      chars.forEach((ch, j) => c.fillText(ch, x, y + (j - (chars.length - 1) / 2) * step));
    // Sixteen tall panels, 128 × 256.
    tenantTall.forEach((label, i) => {
      const x = (i % 8) * 128,
        y = Math.floor(i / 8) * 256,
        chars = [...label],
        step = Math.min(56, 218 / chars.length);
      panel(x, y, 128, 256, tenantInks[(i * 5) % tenantInks.length], () => {
        c.font = '900 ' + Math.min(92, step * 0.95) + 'px ' + font;
        vertical(chars, x + 64, y + 128, step);
      });
    });
    // Eight wide panels, 512 × 128.
    tenantWide.forEach((label, i) => {
      const x = (i % 2) * 512,
        y = 512 + Math.floor(i / 2) * 128;
      panel(x, y, 512, 128, tenantInks[(i * 7 + 3) % tenantInks.length], () => {
        c.font = '900 ' + Math.min(84, 440 / label.length) + 'px ' + font;
        c.fillText(label, x + 256, y + 68);
      });
    });
    // Four long vertical signs and four directory towers, 128 × 512.
    tenantLong.forEach(([label, line], i) => {
      const x = i * 128,
        y = 1024,
        chars = [...label],
        step = Math.min(92, 380 / chars.length),
        [bg, fg] = tenantInks[(i * 3 + 1) % tenantInks.length];
      panel(x, y, 128, 512, [bg, fg], () => {
        c.font = '900 ' + Math.min(96, step * 0.92) + 'px ' + font;
        vertical(chars, x + 64, y + 216, step);
        // A light strip with the small line across the foot.
        c.fillStyle = fg;
        c.fillRect(x + 10, y + 432, 108, 64);
        c.fillStyle = bg;
        c.font = '900 ' + Math.min(34, 100 / [...line].length) + 'px ' + font;
        c.fillText(line, x + 64, y + 465);
      });
    });
    tenantFloors.forEach((names, i) => {
      const x = 512 + i * 128,
        y = 1024;
      c.fillStyle = '#2d2e30';
      c.fillRect(x, y, 128, 512);
      names.forEach((name, j) => {
        const sy = y + 6 + j * 100,
          ink = tenantInks[(i * 5 + j * 7 + 2) % tenantInks.length];
        panel(x + 5, sy, 118, 94, ink, () => {
          c.font = '900 ' + Math.min(46, 108 / [...name].length) + 'px ' + font;
          c.fillText(name, x + 64, sy + 54);
          c.font = '700 17px ' + font;
          c.fillText(5 - j + 1 + 'F', x + 22, sy + 17);
        }, 0);
      });
    });
    // Eight spandrel bands, 512 × 60, with a floor tag at the left.
    tenantBands.forEach((label, i) => {
      const x = (i % 2) * 512,
        y = 1536 + Math.floor(i / 2) * 60,
        [bg, fg] = tenantInks[(i * 5 + 4) % tenantInks.length];
      panel(x, y, 512, 60, [bg, fg], () => {
        c.fillRect(x + 8, y + 8, 50, 44);
        c.fillStyle = bg;
        c.font = '900 30px ' + font;
        c.fillText(2 + (i % 4) + 'F', x + 33, y + 32);
        c.fillStyle = fg;
        c.font = '900 ' + Math.min(42, 400 / [...label].length) + 'px ' + font;
        c.fillText(label, x + 290, y + 32);
      }, 0);
    });
    c.fillStyle = '#3a3a3c';
    c.fillRect(0, 1776, signboardW, 16);
    // Window lettering: thick letters with a dark edge, clear between.
    c.clearRect(0, 1792, signboardW, signboardH - 1792);
    tenantGlass.forEach((label, i) => {
      const x = (i % 4) * 256,
        y = 1792 + Math.floor(i / 4) * 128,
        size = Math.min(104, 228 / [...label].length);
      c.font = '900 ' + size + 'px ' + font;
      c.lineJoin = 'round';
      c.strokeStyle = '#1b1b1e';
      c.lineWidth = 10;
      c.strokeText(label, x + 128, y + 66);
      c.fillStyle = tenantGlassInks[i];
      c.fillText(label, x + 128, y + 66);
      c.lineWidth = 3;
      c.strokeStyle = tenantGlassInks[i];
      c.strokeText(label, x + 128, y + 66);
    });
  });
  // The lettering is cut out by alpha; every panel is opaque.
  material('signboard', sheet, { alphaTest: 0.5 });
  signWrap(materials.signboard, 'signboard');
}
// UV rectangle [u, v, offset u, offset v] of a canvas rectangle of the sheet.
function signboardRect(x, y, w, h) {
  return [(w - 4) / signboardW, (h - 4) / signboardH, (x + 2) / signboardW, 1 - (y + h - 2) / signboardH];
}
// A tall (0–15) or wide (0–7) panel.
function signboardCell(i, wide) {
  if (wide) return signboardRect((i % 2) * 512, 512 + Math.floor(i / 2) * 128, 512, 128);
  return signboardRect((i % 8) * 128, Math.floor(i / 8) * 256, 128, 256);
}
// A long vertical sign (0–3) or directory tower (4–7), a spandrel band (0–7)
// and window lettering (0–7).
const signboardLong = (i) => signboardRect((i % 8) * 128, 1024, 128, 512),
  signboardBand = (i) => signboardRect((i % 2) * 512, 1536 + Math.floor((i % 8) / 2) * 60, 512, 60),
  signboardGlass = (i) => signboardRect((i % 4) * 256 + 6, 1792 + Math.floor((i % 8) / 4) * 128 + 6, 244, 116);
// The signs of one shop wall, from the building's own height and floors (the
// detail layer may be handed a lower top for a building with a setback). In
// the wall frame of house(): x along the wall, y up, z out to the street.
// keep lists the rectangles of wall [x0, x1, y0, y1] the signs cover, which
// the relief keeps clear of (wallClutter); glass the storeys and window
// picks for lettering.
function tenantPlan(w, h, first, floors, look, seed) {
  const r = random((seed ^ Math.round(w * 977)) >>> 0),
    top = look.cut ? look.cut.floors : floors,
    high = look.cut ? look.cut.hs : h,
    storey = (h - first) / Math.max(1, floors - 1),
    plan = { frame: r() < 0.5 ? 0xe9e7e0 : 0x303134, items: [], keep: [], glass: [] };
  if (top < 2 || storey < 2.2) return plan;
  const kind = r(),
    x = w / 2 - 0.42;
  if (top === 2 || kind < 0.45) {
    // A projecting stack, one double-sided box per upper storey.
    const count = Math.min(top - 1, 7),
      depth = 0.82 + r() * 0.28,
      start = Math.floor(r() * 16);
    plan.items.push({ type: 'stack', x, count, depth, start, joined: r() < 0.5 });
    plan.keep.push([x - 0.35, w / 2, first, first + count * storey]);
  } else {
    // A long sign or a directory tower from just over the shop.
    const dir = kind > 0.72,
      depth = dir ? 0.86 + r() * 0.2 : 0.74 + r() * 0.24,
      y0 = first + 0.32;
    let len = depth * 4 * (1.02 + r() * 0.22);
    len = Math.min(len, high - 0.35 - y0);
    if (len > depth * 3) {
      plan.items.push({ type: 'long', x, y0, len, depth, cell: dir ? 4 + Math.floor(r() * 4) : Math.floor(r() * 4) });
      plan.keep.push([x - 0.35, w / 2, y0 - 0.1, y0 + len + 0.15]);
    }
  }
  if (w > 8.5 && top >= 4 && r() < 0.4) {
    // A second long sign higher up at the other end, clear of the shop's
    // own sign and the drain pipe.
    const depth = 0.7 + r() * 0.2,
      y0 = Math.max(first + storey + 0.3, 6.6),
      len = Math.min(depth * 4 * (1 + r() * 0.2), high - 0.35 - y0),
      xl = -w / 2 + 0.62;
    if (len > depth * 3) {
      plan.items.push({ type: 'long', x: xl, y0, len, depth, cell: Math.floor(r() * 8) });
      plan.keep.push([-w / 2, xl + 0.35, y0 - 0.1, y0 + len + 0.15]);
    }
  }
  if (w > 5 && r() < 0.75) {
    // Fascia band above the shop front, clear of the corner signs: a
    // lightbox, a painted board or channel letters on the wall.
    const bw = Math.min(w * 0.6, 4.6),
      pick = r();
    const cell = Math.floor(r() * 8);
    plan.items.push({ type: pick < 0.22 ? 'letters' : pick < 0.34 ? 'neon' : 'fascia', bw, cell: pick < 0.22 || pick >= 0.34 ? cell : cell < 4 ? 2 : 7, painted: pick > 0.78 });
    plan.keep.push([-bw / 2 - 0.15, bw / 2 + 0.15, first, first + (pick < 0.34 ? 1.45 : 1.05)]);
  }
  // Bands under the windows of a few upper floors.
  if (top >= 3 && w > 4.5 && r() < 0.5) {
    const bw = Math.min(w - 2.2, 3.4 + r() * 2.6),
      bh = clamp(storey * 0.17, 0.44, 0.62),
      cx = (r() - 0.5) * Math.max(0, w - 2.2 - bw);
    for (let j = 2; j < Math.min(top, 5); j++)
      if (r() < 0.7) {
        const y = first + (j - 1) * storey + 0.08;
        plan.items.push({ type: 'band', cx, y, bw, bh, cell: Math.floor(r() * 8), lit: r() < 0.3 });
        plan.keep.push([cx - bw / 2 - 0.1, cx + bw / 2 + 0.1, y - 0.12, y + bh + 0.06]);
      }
  }
  // Lettering on the windows of up to three upper floors (drawn up close).
  if (r() < 0.7)
    for (let j = 1; j < Math.min(top, 5); j++)
      if (r() < 0.6) plan.glass.push({ storey: j, pick: r(), cell: Math.floor(r() * 8), two: r() < 0.35 });
  return plan;
}
// A projecting lightbox (袖看板) standing off the wall (wall frame: x along
// the wall, y up, z out) from z0 to z1 and y0 to y1, thick across x: the
// returns of its housing, a face on each side (or a vented metal back on one)
// in a frame of one of the signFrames, and the steel arms that hold it to plates on the wall, sometimes with the
// conduit that feeds it run down the wall to a junction box. panels: [key,
// uv, kind, seed, p0, p1], the faces up the box (one, or one per storey of a
// tenant stack). The face draws the frame round its edge (signShader).
function signBlade(x, y0, y1, z0, z1, thick, frame, panels, r) {
  const t = thick / 2,
    a = x - t,
    b = x + t,
    back = r() < 0.14,
    tint = signFrames[frame];
  quad(pos(a, y1, z0), pos(b, y1, z0), pos(b, y1, z1), pos(a, y1, z1), tint);
  quad(pos(a, y0, z1), pos(b, y0, z1), pos(b, y0, z0), pos(a, y0, z0), tint);
  quad(pos(a, y0, z1), pos(a, y1, z1), pos(b, y1, z1), pos(b, y0, z1), tint);
  quad(pos(a, y0, z0), pos(b, y0, z0), pos(b, y1, z0), pos(a, y1, z0), tint);
  for (const [key, [u, v, ou, ov], kind, seed, p0, p1] of panels) {
    const f = b + 0.002,
      g = a - 0.002;
    quad(pos(f, p0, z1), pos(f, p0, z0), pos(f, p1, z0), pos(f, p1, z1), white, key, u, v, ou, ov);
    signCode(key, z1 - z0, p1 - p0, kind, seed, frame);
    quad(pos(g, p0, z0), pos(g, p0, z1), pos(g, p1, z1), pos(g, p1, z0), white, key, u, v, ou, ov);
    signCode(key, z1 - z0, p1 - p0, back ? signKind.back : kind, seed + 0.37, frame);
  }
  // Arms of steel angle at the top and foot (and every 3 m between) to
  // plates bolted to the wall.
  const steel = r() < 0.5 ? 0x3b3d40 : tint,
    n = Math.max(2, Math.round((y1 - y0) / 3) + 1);
  for (let i = 0; i < n; i++) {
    const y = y0 + 0.12 + ((y1 - y0 - 0.24) * i) / (n - 1);
    box(x, y - 0.025, z0 / 2, 0.05, 0.05, z0 + 0.02, steel);
    quad(pos(x - 0.08, y - 0.1, 0.006), pos(x + 0.08, y - 0.1, 0.006), pos(x + 0.08, y + 0.06, 0.006), pos(x - 0.08, y + 0.06, 0.006), 0x4a4c4f);
  }
  if (r() < 0.55) {
    // Conduit from the foot of the box, along the arm and down the wall.
    const cx = x + (r() < 0.5 ? 1 : -1) * (t * 0.5),
      y = y0 + 0.2,
      low = Math.max(y0 - 0.6 - r() * 1.4, 2.6),
      grey = r() < 0.6 ? 0x8f9293 : 0xd9d6cf;
    box(cx, y - 0.012, z0 / 2, 0.026, 0.026, z0 + 0.01, grey);
    if (low < y - 0.3) {
      box(cx, low, 0.02, 0.026, y - low, 0.026, grey);
      box(cx, low - 0.16, 0.035, 0.12, 0.16, 0.07, 0xb9b8b2);
    }
  }
}
// A projecting sign of depth d out from the wall, faces on both sides, from
// y0 to y1 (the base's tenantBlade, now a lightbox).
function tenantBlade(x, y0, y1, d, frame, uv, thick = 0.2, r = random(7), kind = signKind.box) {
  frame = signFrameOf(frame, r);
  signBlade(x, y0 - 0.05, y1 + 0.05, 0.11, 0.17 + d, thick, frame, [['signboard', uv, kind, r(), y0 - 0.05, y1 + 0.05]], r);
}
// The vertical sign of a shop (house() in src/city.js), x along the wall: a
// lightbox over the shop front from 3.45 m, its picture one of the vertical
// sign layers.
function shopBlade(...args) {
  return cityPart('Sign', () => drawShopBlade(...args));
}
function drawShopBlade(x, k, seed) {
  const r = random((seed * 131 + Math.round(x * 97) + 17) >>> 0);
  signBlade(x, 3.42, 6.18, 0.1, 0.84, 0.17, Math.floor(r() * 4), [['signv' + k, [1, 1, 0, 0], r() < 0.2 ? signKind.painted : signKind.box, r(), 3.42, 6.18]], r);
}
// The frame of a lightbox on a building whose sign frames are light or dark
// (tenantPlan): mostly white or black, now and then silver or bronze.
function signFrameOf(tint, r) {
  const f = r();
  return f < 0.2 ? 0 : f < 0.3 ? 3 : tint === 0x303134 ? 2 : 1;
}
// Channel letters standing off the wall: the lit faces of the letters (cut
// out of the window lettering), with returns behind them down to the wall.
function signLetters(cx, cy, gw, cell, seed) {
  const [u, v, ou, ov] = signboardGlass(cell),
    gh = gw / 2.1,
    depth = 0.09,
    off = 0.04;
  for (let i = 0; i <= 3; i++) {
    const z = off + depth * (1 - i / 3);
    quad(pos(cx - gw / 2, cy - gh / 2, z), pos(cx + gw / 2, cy - gh / 2, z), pos(cx + gw / 2, cy + gh / 2, z), pos(cx - gw / 2, cy + gh / 2, z), white, 'signboard', u, v, ou, ov);
    signCode('signboard', gw, gh, i ? signKind.letterSide : signKind.letter, seed);
  }
}
// Signs for one shop wall, in the wall frame of house().
function tenantSigns(w, h, first, floors, look, seed) {
  const plan = tenantPlan(w, h, first, floors, look, seed),
    storey = (h - first) / Math.max(1, floors - 1),
    frame = plan.frame,
    r = random((seed ^ 0x5bd1e995 ^ Math.round(w * 131)) >>> 0);
  for (const it of plan.items) {
    if (it.type === 'stack' && it.joined) {
      // One box up the floors, a panel per storey, some blank.
      const y0 = first + 0.32,
        y1 = first + it.count * storey - 0.28,
        step = (y1 - y0) / it.count,
        panels = [];
      for (let i = 0; i < it.count; i++)
        panels.push(['signboard', signboardCell((it.start + i * 5) % 16, false), r() < 0.16 ? signKind.blank : signKind.box, r(), y0 + i * step, y0 + (i + 1) * step]);
      signBlade(it.x, y0, y1, 0.11, 0.17 + it.depth, 0.24, signFrameOf(frame, r), panels, r);
    } else if (it.type === 'stack')
      for (let i = 0; i < it.count; i++) {
        const y0 = first + i * storey + 0.32;
        tenantBlade(it.x, y0, y0 + storey - 0.6, it.depth, frame, signboardCell((it.start + i * 5) % 16, false), 0.2, r, r() < 0.1 ? signKind.blank : signKind.box);
      }
    else if (it.type === 'long') tenantBlade(it.x, it.y0, it.y0 + it.len, it.depth, frame, signboardLong(it.cell), 0.26, r);
    else if (it.type === 'fascia') {
      const [u, v, ou, ov] = signboardCell(it.cell, true),
        y0 = first + 0.12,
        y1 = y0 + 0.84,
        x0 = -it.bw / 2 - 0.06,
        x1 = it.bw / 2 + 0.06,
        d = it.painted ? 0.06 : 0.2,
        f = signFrameOf(frame, r);
      if (it.painted) box(0, y0, d / 2, x1 - x0, y1 - y0, d, frame);
      else box(0, y0, d / 2, x1 - x0, y1 - y0, d, signFrames[f]);
      quad(pos(x0, y0, d + 0.003), pos(x1, y0, d + 0.003), pos(x1, y1, d + 0.003), pos(x0, y1, d + 0.003), white, 'signboard', u, v, ou, ov);
      signCode('signboard', x1 - x0, y1 - y0, it.painted ? signKind.painted : signKind.box, r(), f);
    } else if (it.type === 'letters') {
      // Clear of the shop's eave below them.
      const gw = Math.min(it.bw * 0.9, 2.4);
      signLetters(0, first + 0.2 + gw / 4.2, gw, it.cell, r());
    }
    else if (it.type === 'neon') {
      // Neon on a black board hung on the wall.
      const [u, v, ou, ov] = signboardGlass(it.cell),
        gw = Math.min(it.bw * 0.7, 1.9),
        gh = gw / 2.1,
        y = first + 0.3 + gh / 2;
      box(0, y - gh / 2 - 0.06, 0.035, gw + 0.12, gh + 0.12, 0.07, 0x161618);
      quad(pos(-gw / 2 - 0.06, y - gh / 2 - 0.06, 0.072), pos(gw / 2 + 0.06, y - gh / 2 - 0.06, 0.072), pos(gw / 2 + 0.06, y + gh / 2 + 0.06, 0.072), pos(-gw / 2 - 0.06, y + gh / 2 + 0.06, 0.072), white, 'signboard', u, v, ou, ov);
      signCode('signboard', gw + 0.12, gh + 0.12, signKind.neon, r());
    }
    else if (it.type === 'band') {
      const [u, v, ou, ov] = signboardBand(it.cell),
        x0 = it.cx - it.bw / 2,
        x1 = it.cx + it.bw / 2;
      box(it.cx, it.y - 0.04, 0.04, it.bw + 0.08, it.bh + 0.08, 0.08, frame);
      quad(pos(x0, it.y, 0.085), pos(x1, it.y, 0.085), pos(x1, it.y + it.bh, 0.085), pos(x0, it.y + it.bh, 0.085), white, 'signboard', u, v, ou, ov);
      signCode('signboard', it.bw, it.bh, it.lit ? signKind.boxThin : signKind.painted, r());
    }
  }
}
// Lettering stuck on the upper-floor windows of a shop wall, in the detail
// layer (wallClutter): rect(bay) gives the painted window of each bay in bay
// space, keep the wall the signs cover.
function tenantGlassSigns(w, h, first, floors, look, seed, rect) {
  const plan = tenantPlan(w, h, first, floors, look, seed),
    storey = (h - first) / Math.max(1, floors - 1),
    bays = Math.max(1, Math.round(w / 3.6)),
    bw = w / bays;
  for (const g of plan.glass) {
    const k = Math.floor(g.pick * bays);
    for (const i of g.two && bays > 1 ? [k, (k + 1) % bays] : [k]) {
      const o = rect(i);
      if (!o) continue;
      const x0 = -w / 2 + (i + o[0]) * bw,
        x1 = -w / 2 + (i + o[2]) * bw,
        y0 = first + (g.storey - 1 + o[1]) * storey,
        y1 = first + (g.storey - 1 + o[3]) * storey,
        gw = Math.min(x1 - x0 - 0.16, (y1 - y0) * 0.62 * 2.1),
        gh = gw / 2.1,
        cx = (x0 + x1) / 2,
        cy = y0 + (y1 - y0) * 0.42;
      if (gw < 0.5 || plan.keep.some(([a, b, c, d]) => x1 > a && x0 < b && y1 > c && y0 < d)) continue;
      const [u, v, ou, ov] = signboardGlass(g.cell);
      quad(pos(cx - gw / 2, cy - gh / 2, 0.03), pos(cx + gw / 2, cy - gh / 2, 0.03), pos(cx + gw / 2, cy + gh / 2, 0.03), pos(cx - gw / 2, cy + gh / 2, 0.03), white, 'signboard', u, v, ou, ov);
    }
  }
}
// Billboard frame on a roof, facing the nearest main road.
function billboard(b, look, base) {
  const [a, c, d, e] = look.road,
    angle = Math.atan2(e - c, d - a),
    nx = -Math.sin(angle),
    nz = Math.cos(angle),
    facing = ((a + d) / 2 - b.x) * nx + ((c + e) / 2 - b.z) * nz > 0 ? angle : angle + PI;
  const bw = clamp(Math.sqrt(look.area) * 0.7, 5, 11),
    bh = bw / 4,
    lift = 1.1;
  const corners = [[-bw / 2, -0.8], [bw / 2, -0.8], [bw / 2, 0.3], [-bw / 2, 0.3]];
  if (!corners.every(([u, v]) => inside(...worldAt(b.x, b.z, facing, u, v), b.p))) return;
  const r = random(b.seed ^ 0x3c6ef372),
    [u, v, ou, ov] = signboardCell(Math.floor(r() * 8), true),
    steel = 0x4a4d51,
    y0 = base + lift,
    y1 = y0 + bh;
  at(b.x, b.z, facing, () => {
    for (let i = 0; i <= 3; i++) {
      const x = -bw / 2 + 0.3 + (i * (bw - 0.6)) / 3;
      strut([x, b.height, 0], [x, y1 + 0.1, 0], 0.14, steel);
      strut([x, b.height, -0.75], [x, y0 + bh * 0.6, -0.02], 0.1, steel);
    }
    strut([-bw / 2, y0 - 0.05, -0.05], [bw / 2, y0 - 0.05, -0.05], 0.12, steel);
    quad(pos(-bw / 2 - 0.08, y0 - 0.04, 0.084), pos(bw / 2 + 0.08, y0 - 0.04, 0.084), pos(bw / 2 + 0.08, y1 + 0.04, 0.084), pos(-bw / 2 - 0.08, y1 + 0.04, 0.084), white, 'signboard', u, v, ou, ov);
    signCode('signboard', bw + 0.16, bh + 0.08, signKind.box, r(), 2);
    box(0, y0 - 0.04, 0.02, bw + 0.16, bh + 0.08, 0.12, 0x2f3134);
    quad(pos(bw / 2 + 0.08, y0 - 0.04, -0.044), pos(-bw / 2 - 0.08, y0 - 0.04, -0.044), pos(-bw / 2 - 0.08, y1 + 0.04, -0.044), pos(bw / 2 + 0.08, y1 + 0.04, -0.044), white, 'signboard', u, v, ou, ov);
    signCode('signboard', bw + 0.16, bh + 0.08, signKind.back, r(), 2);
  });
}
