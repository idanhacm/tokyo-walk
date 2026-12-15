// Tenant signs on mixed-use buildings in shopping areas and along main roads:
// a stack of projecting box signs (one per storey), a fascia band over the
// shop, and the odd billboard frame on the roof. All panels share one painted
// sheet ('signboard') that glows with the other signs at night.
// Generic categories only: no business names, numbers or addresses.
const tenantTall = [
  'カラオケ', '歯科', '居酒屋', '美容室', '英会話', '不動産', '焼肉', '麻雀',
  '整体院', '学習塾', '眼科', '薬局', 'スナック', '中華料理', '喫茶', 'ネイル',
];
const tenantWide = ['カラオケ', '英会話教室', '不動産 賃貸', '歯科医院', '焼肉 ホルモン', '居酒屋 酒場', '学習塾', '中華料理'];
const tenantInks = [
  ['#f6f2e6', '#c1271d'], ['#d42a1e', '#fff8e4'], ['#1d4c8a', '#ffffff'], ['#f4c20d', '#1c1c1c'],
  ['#1d7746', '#ffffff'], ['#151515', '#ffd347'], ['#ffffff', '#1d4c8a'], ['#e5691b', '#ffffff'],
  ['#6a2a79', '#fff0ff'], ['#fdfcf7', '#222222'], ['#0f6a78', '#fffbe9'], ['#a3191f', '#ffe9b8'],
];
function signboardSurface() {
  const sheet = paint(1024, 1024, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const panel = (x, y, w, h, [bg, fg], draw) => {
      c.fillStyle = bg;
      c.fillRect(x, y, w, h);
      const g = c.createLinearGradient(x, y, x + w, y);
      g.addColorStop(0, '#0000002a');
      g.addColorStop(0.15, '#00000000');
      g.addColorStop(0.85, '#00000000');
      g.addColorStop(1, '#0000002a');
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
      c.strokeStyle = fg;
      c.globalAlpha = 0.55;
      c.lineWidth = 3;
      c.strokeRect(x + 7, y + 7, w - 14, h - 14);
      c.globalAlpha = 1;
      c.fillStyle = fg;
      draw();
      c.fillStyle = '#3a3a3c';
      c.fillRect(x, y, w, 4);
      c.fillRect(x, y + h - 4, w, 4);
    };
    // Sixteen tall panels, 128 × 256, in the upper half.
    tenantTall.forEach((label, i) => {
      const x = (i % 8) * 128,
        y = Math.floor(i / 8) * 256,
        chars = [...label],
        step = Math.min(56, 218 / chars.length);
      panel(x, y, 128, 256, tenantInks[(i * 5) % tenantInks.length], () => {
        c.font = '900 ' + Math.min(92, step * 0.95) + 'px ' + font;
        chars.forEach((ch, j) => c.fillText(ch, x + 64, y + 128 + (j - (chars.length - 1) / 2) * step));
      });
    });
    // Eight wide panels, 512 × 128, in the lower half.
    tenantWide.forEach((label, i) => {
      const x = (i % 2) * 512,
        y = 512 + Math.floor(i / 2) * 128;
      panel(x, y, 512, 128, tenantInks[(i * 7 + 3) % tenantInks.length], () => {
        c.font = '900 ' + Math.min(84, 440 / label.length) + 'px ' + font;
        c.fillText(label, x + 256, y + 68);
      });
    });
  });
  material('signboard', sheet);
}
// UV rectangle [u, v, offset u, offset v] of a tall (0–15) or wide (0–7) panel.
function signboardCell(i, wide) {
  const k = 2 / 1024;
  if (wide) return [0.5 - 2 * k, 0.125 - 2 * k, (i % 2) * 0.5 + k, 0.5 - (Math.floor(i / 2) + 1) * 0.125 + k];
  return [0.125 - 2 * k, 0.25 - 2 * k, (i % 8) * 0.125 + k, 1 - (Math.floor(i / 8) + 1) * 0.25 + k];
}
// Signs for one shop wall, in the wall frame of house().
function tenantSigns(w, h, first, floors, look, seed) {
  const r = random(seed ^ Math.round(w * 977)),
    storey = (h - first) / Math.max(1, floors - 1),
    frame = r() < 0.5 ? 0xe9e7e0 : 0x303134;
  if (floors > 2 && storey > 2.2) {
    // A projecting stack, one double-sided box per upper storey.
    const xs = w / 2 - 0.42,
      count = Math.min(floors - 1, 7),
      start = Math.floor(r() * 16);
    for (let i = 0; i < count; i++) {
      const y0 = first + i * storey + 0.32,
        y1 = y0 + storey - 0.6,
        [u, v, ou, ov] = signboardCell((start + i * 5) % 16, false);
      box(xs, y0 - 0.05, 0.56, 0.2, y1 - y0 + 0.1, 0.96, frame);
      quad(pos(xs + 0.106, y0, 1.0), pos(xs + 0.106, y0, 0.12), pos(xs + 0.106, y1, 0.12), pos(xs + 0.106, y1, 1.0), white, 'signboard', u, v, ou, ov);
      quad(pos(xs - 0.106, y0, 0.12), pos(xs - 0.106, y0, 1.0), pos(xs - 0.106, y1, 1.0), pos(xs - 0.106, y1, 0.12), white, 'signboard', u, v, ou, ov);
    }
  }
  if (w > 5 && r() < 0.75) {
    // Fascia band above the shop front, clear of the corner signs.
    const bw = Math.min(w * 0.6, 4.6),
      [u, v, ou, ov] = signboardCell(Math.floor(r() * 8), true);
    box(0, first + 0.12, 0.03, bw + 0.12, 0.84, 0.06, frame);
    const y0 = first + 0.16,
      y1 = y0 + 0.76;
    quad(pos(-bw / 2, y0, 0.065), pos(bw / 2, y0, 0.065), pos(bw / 2, y1, 0.065), pos(-bw / 2, y1, 0.065), white, 'signboard', u, v, ou, ov);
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
    quad(pos(-bw / 2, y0, 0.09), pos(bw / 2, y0, 0.09), pos(bw / 2, y1, 0.09), pos(-bw / 2, y1, 0.09), white, 'signboard', u, v, ou, ov);
    box(0, y0 - 0.04, 0.02, bw + 0.16, bh + 0.08, 0.12, 0x2f3134);
  });
}
