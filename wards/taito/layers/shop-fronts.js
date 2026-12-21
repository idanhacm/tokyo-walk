// Shop fronts: a built frame for every shop bay, by kind (shop-kinds.js).
// shopFrontBay() runs in the bay frame of shopBayDetail(): x along the wall
// with the bay centred on 0, +z out to the street, y up, and the shop glass
// (the bay picture, or the room behind it) at z = 0. Parts stand on the wall
// within 0.3 m, except awnings, eaves and lanterns overhead. Signs, shutter
// slats, lattice, timber grain, awning canvas, noren, tiles and lanterns are
// cells of one painted sheet and one material, 'frontAtlas', so a sector
// draws all its fronts in one call. Lattice is cut out by alphaTest, and a
// second sheet with only the box signs and paper lanterns makes those glow.
// Generic trades only: no business names, logos, numbers or addresses.
const frontSerif = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';
// [label, board, ink, serif, lit]: three per kind, then the market trades
// for open stall fronts. A lit sign is a box sign that glows at night; the
// others are painted boards under a pair of lamps.
const frontSigns = {
  tea: [['日本茶', '#2a231d', '#e6cf96', 1, 0], ['茶舗', '#24382c', '#f1e4c2', 1, 0], ['銘茶', '#efe6d2', '#2b2622', 1, 0]],
  ramen: [['らーめん', '#b3261c', '#fff4dc', 0, 1], ['中華そば', '#f3ede0', '#a8261b', 1, 1], ['ラーメン', '#f0bf2e', '#b5231a', 0, 1]],
  mart: [['MART 24', '#f6f7f4', '#2d6150', 0, 1], ['コンビニ', '#ffffff', '#2c4a74', 0, 1], ['24H ストア', '#fbfaf5', '#7a3b2a', 0, 1]],
  cafe: [['喫茶', '#2b2421', '#efe2c8', 1, 0], ['珈琲', '#ece3d3', '#4b2e22', 1, 1], ['COFFEE', '#1f2c2b', '#e6d9bc', 1, 0]],
  izakaya: [['酒処', '#1d1a19', '#f1e8d6', 1, 0], ['居酒屋', '#76201a', '#fff0d8', 0, 1], ['やきとり', '#eee5cf', '#1f1a17', 1, 0]],
  books: [['古書', '#e8e3d5', '#1f2a36', 1, 1], ['書店', '#243649', '#f3f0e6', 0, 1], ['BOOKS 古本', '#f4f2ec', '#3a2e27', 0, 1]],
  florist: [['生花', '#f5f2e9', '#2e5b39', 0, 1], ['フラワー', '#3b6948', '#f6f2e4', 0, 1], ['花', '#ebe0cd', '#7a3848', 1, 0]],
  bakery: [['ベーカリー', '#f2e4cc', '#6a391e', 0, 1], ['BAKERY', '#56321f', '#f4e5c9', 1, 0], ['パン', '#fff8ec', '#9e4f2b', 0, 1]],
  shutter: [['金物', '#d6d0c2', '#3a3a3a', 0, 0], ['履物', '#cbc2ab', '#5a2b1f', 1, 0], ['呉服', '#e2dacb', '#2b2b42', 1, 0]],
  kitchen: [['食器', '#f3efe6', '#20314a', 0, 1], ['厨房用品', '#1f3a5a', '#ffffff', 0, 1], ['包丁', '#2b2b2b', '#f3e2b5', 1, 1]],
  ameyoko: [['鮮魚', '#1b4f8a', '#ffffff', 0, 1], ['乾物', '#f3e9d3', '#5a2a1a', 1, 1], ['青果', '#2f6a3a', '#fff8e6', 0, 1]],
};
const frontSignOrder = Object.keys(frontSigns);
// Pixel rectangles on the 1024 × 1024 sheet. The 33 signs fill the top 11
// rows, three to a row; timber grain and the strip below hold the rest.
const frontRects = {
  shutter: [0, 768, 256, 256],
  lattice: [256, 768, 96, 256],
  awning: [352, 768, 288, 48],
  kawara: [352, 960, 288, 64],
  noren: [640, 768, 160, 96],
  open: [640, 960, 128, 32],
  closed: [640, 992, 128, 32],
  notice: [768, 960, 48, 64],
  menu: [816, 960, 48, 64],
  sticker: [896, 960, 64, 32],
  lantern: [960, 768, 64, 85],
  grain: [342, 704, 340, 64],
  grainUp: [683, 704, 340, 64],
};
// UV rectangle [u, v, offset u, offset v] of a pixel rectangle, inset so
// mipmaps do not bleed in from the neighbours.
function frontCell(px, py, pw, ph, inset = 2) {
  const s = 1024;
  return [(pw - 2 * inset) / s, (ph - 2 * inset) / s, (px + inset) / s, 1 - (py + ph - inset) / s];
}
function frontRect(name, i = 0) {
  const [x, y, w, h] = frontRects[name];
  if (name === 'awning') return [x, y + i * 48, w, h];
  if (name === 'noren') return [x + (i % 2) * 160, y + Math.floor(i / 2) * 96, w, h];
  if (name === 'lantern') return [x, y + i * 85, w, h];
  return [x, y, w, h];
}
function frontSignRect(kind, i) {
  let n = 0;
  for (const k of frontSignOrder) {
    if (k === kind) break;
    n += frontSigns[k].length;
  }
  n += i % frontSigns[kind].length;
  return [(n % 3) * 341, Math.floor(n / 3) * 64, 341, 64];
}
function frontSheet() {
  const rnd = random(8317);
  return paint(1024, 1024, (c) => {
    // Opaque everywhere but the lattice, so mipmaps cut no holes in the edges.
    c.fillStyle = '#8a8580';
    c.fillRect(0, 0, 1024, 1024);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const text = (label, x, y, w, h, ink, serif, weight = 900) => {
      let size = h;
      c.font = weight + ' ' + size + 'px ' + (serif ? frontSerif : font);
      const wide = c.measureText(label).width;
      c.save();
      c.translate(x, y);
      if (wide > w) c.scale(w / wide, 1);
      c.fillStyle = ink;
      c.fillText(label, 0, 0);
      c.restore();
    };
    // Sign boards: plain board colour to the edges, so a board can be widened
    // with its own colour on both sides of the lettering.
    for (const kind of frontSignOrder)
      frontSigns[kind].forEach(([label, board, ink, serif], i) => {
        const [x, y, w, h] = frontSignRect(kind, i);
        c.fillStyle = board;
        c.fillRect(x, y, w, h);
        const g = c.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, '#ffffff14');
        g.addColorStop(0.5, '#ffffff00');
        g.addColorStop(1, '#00000018');
        c.fillStyle = g;
        c.fillRect(x, y, w, h);
        text(label, x + w / 2, y + h * 0.54, w * 0.8, h * 0.66, ink, serif);
      });
    // Roller shutter: galvanised slats, each lit from above, with grime low down.
    {
      const [x, y, w, h] = frontRects.shutter;
      c.fillStyle = '#9da2a5';
      c.fillRect(x, y, w, h);
      for (let j = 0; j < h; j += 8) {
        const g = c.createLinearGradient(0, y + j, 0, y + j + 8);
        g.addColorStop(0, '#d9dddf');
        g.addColorStop(0.35, '#b3b8bb');
        g.addColorStop(0.8, '#8d9296');
        g.addColorStop(1, '#55595d');
        c.fillStyle = g;
        c.fillRect(x, y + j, w, 8);
      }
      for (let i = 0; i < 70; i++) {
        c.fillStyle = rnd() < 0.5 ? '#3b302815' : '#ffffff10';
        c.fillRect(x + rnd() * w, y + rnd() * h * 0.4, 1 + rnd() * 3, h * (0.3 + rnd() * 0.7));
      }
      const g = c.createLinearGradient(0, y + h * 0.7, 0, y + h);
      g.addColorStop(0, '#2a201800');
      g.addColorStop(1, '#2a201855');
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
    }
    // Timber grain, along a rail and (turned) up a post or stile.
    for (const [name, up] of [
      ['grain', false],
      ['grainUp', true],
    ]) {
      const [x, y, w, h] = frontRects[name];
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.fillStyle = '#c9a789';
      c.fillRect(x, y, w, h);
      for (let i = 0; i < 46; i++) {
        const t = rnd(),
          shade = rnd() < 0.5 ? '#6b452c' : '#e8cbb0';
        c.globalAlpha = 0.12 + rnd() * 0.18;
        c.fillStyle = shade;
        if (up) c.fillRect(x + t * w, y, 1 + rnd() * 3, h);
        else c.fillRect(x, y + t * h, w, 1 + rnd() * 2);
      }
      c.globalAlpha = 1;
      c.restore();
    }
    // Lattice (koshi): square timber bars with gaps cut out by alphaTest.
    {
      const [x, y, w, h] = frontRects.lattice;
      c.clearRect(x, y, w, h);
      for (let i = 0; i < w; i += 12) {
        c.fillStyle = '#4b3327';
        c.fillRect(x + i + 2, y, 7, h);
        c.fillStyle = '#6a4a38';
        c.fillRect(x + i + 2, y, 2, h);
      }
      for (const v of [0, 0.5, 1]) {
        c.fillStyle = '#41291f';
        c.fillRect(x, y + Math.min(h - 8, v * h - 4), w, 8);
      }
    }
    // Awning canvas: four stripe colourways.
    [
      ['#b33a2e', '#f2ebdf'],
      ['#2e5c45', '#eee8da'],
      ['#2a3450', '#ebe5d6'],
      ['#7a4a2d', '#efe1c6'],
    ].forEach(([a, b], i) => {
      const [x, y, w, h] = frontRect('awning', i);
      for (let s = 0; s < w; s += 18) {
        c.fillStyle = (s / 18) % 2 ? b : a;
        c.fillRect(x + s, y, 18, h);
      }
      c.fillStyle = '#00000014';
      for (let j = 0; j < h; j += 6) c.fillRect(x, y + j, w, 1);
    });
    // Roof tiles for the small eave over a tea shop front.
    {
      const [x, y, w, h] = frontRects.kawara;
      c.fillStyle = '#4a4c52';
      c.fillRect(x, y, w, h);
      for (let i = 0; i < w; i += 16) {
        const g = c.createLinearGradient(x + i, 0, x + i + 16, 0);
        g.addColorStop(0, '#2c2e33');
        g.addColorStop(0.45, '#7d8089');
        g.addColorStop(1, '#34363b');
        c.fillStyle = g;
        c.fillRect(x + i, y, 16, h - 12);
        c.fillStyle = '#25262b';
        c.beginPath();
        c.arc(x + i + 8, y + h - 9, 7, 0, 2 * PI);
        c.fill();
        c.fillStyle = '#6d7079';
        c.beginPath();
        c.arc(x + i + 8, y + h - 9, 4, 0, 2 * PI);
        c.fill();
      }
      for (let j = 10; j < h - 12; j += 14) {
        c.fillStyle = '#1d1e2244';
        c.fillRect(x, y + j, w, 2);
      }
    }
    // Noren: split curtains in four dyes, with the trade across the panels.
    [
      ['#a8291f', '#fff5e2', 'らーめん'],
      ['#1f2a44', '#f4efe2', '酒'],
      ['#2f4e39', '#f4ecd6', 'お茶'],
      ['#d8c59c', '#3a2a1e', 'めし'],
    ].forEach(([dye, ink, label], i) => {
      const [x, y, w, h] = frontRect('noren', i);
      c.fillStyle = dye;
      c.fillRect(x, y, w, h);
      c.fillStyle = '#00000022';
      c.fillRect(x, y, w, 10);
      text(label, x + w / 2, y + h * 0.56, w * 0.82, h * 0.5, ink, 1);
      for (let j = 0; j < w; j += 3) {
        c.fillStyle = rnd() < 0.5 ? '#0000000d' : '#ffffff0a';
        c.fillRect(x + j, y, 1, h);
      }
    });
    // Open and closed plates for a door, a paper notice and a menu card.
    for (const [name, label, bg, ink] of [
      ['open', '営業中', '#fbf7ee', '#b3241b'],
      ['closed', '準備中', '#2b2a2c', '#f1ece2'],
    ]) {
      const [x, y, w, h] = frontRects[name];
      c.fillStyle = bg;
      c.fillRect(x, y, w, h);
      c.strokeStyle = ink;
      c.lineWidth = 2;
      c.strokeRect(x + 3, y + 3, w - 6, h - 6);
      text(label, x + w / 2, y + h * 0.55, w * 0.8, h * 0.62, ink, 1);
    }
    for (const name of ['notice', 'menu']) {
      const [x, y, w, h] = frontRects[name],
        menu = name === 'menu';
      c.fillStyle = menu ? '#2a211c' : '#f2efe6';
      c.fillRect(x, y, w, h);
      if (menu) {
        c.fillStyle = '#f3ead6';
        c.fillRect(x + 4, y + 4, w - 8, h - 8);
      }
      c.fillStyle = menu ? '#3b2a22' : '#2d2b2b';
      text(menu ? 'お品書' : 'お知らせ', x + w / 2, y + 12, w - 12, 9, menu ? '#7a2a1e' : '#2d2b2b', 1);
      for (let j = y + 22; j < y + h - 8; j += 6) {
        c.fillStyle = '#4a403a';
        c.fillRect(x + 8, j, (w - 16) * (0.45 + rnd() * 0.45), 2);
        if (menu) c.fillRect(x + w - 16, j, 8, 2);
      }
    }
    {
      const [x, y, w, h] = frontRects.sticker;
      c.fillStyle = '#eef3f6';
      c.fillRect(x, y, w, h);
      text('自動ドア', x + w / 2, y + h * 0.55, w * 0.86, h * 0.5, '#2f4c6e', 0, 700);
    }
    // Paper lanterns: red, ribbed, with the trade in black down the front.
    ['酒', 'やきとり', 'らーめん'].forEach((label, i) => {
      const [x, y, w, h] = frontRect('lantern', i);
      const g = c.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, '#8e1d12');
      g.addColorStop(0.5, '#e2402a');
      g.addColorStop(1, '#8e1d12');
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
      const chars = [...label],
        step = Math.min(34, (h * 0.78) / chars.length);
      chars.forEach((ch, j) =>
        text(ch, x + w / 2, y + h / 2 + (j - (chars.length - 1) / 2) * step, w * 0.42, step * 0.92, '#1a1110', 1),
      );
      for (let j = 0; j < h; j += 6) {
        c.fillStyle = '#4a0d0833';
        c.fillRect(x, y + j, w, 1);
      }
    });
  });
}
function frontMaterials() {
  const sheet = frontSheet(),
    lit = [frontRect('lantern', 0).slice(0, 2).concat([64, 255])];
  for (const kind of frontSignOrder)
    frontSigns[kind].forEach((sign, i) => sign[4] && lit.push(frontSignRect(kind, i)));
  // The glow sheet: black but for the box signs and lanterns.
  const glow = paint(1024, 1024, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 1024, 1024);
    for (const [x, y, w, h] of lit) c.drawImage(sheet.image, x, y, w, h, x, y, w, h);
  });
  glow.colorSpace = T.SRGBColorSpace;
  material('frontAtlas', sheet, { alphaTest: 0.5, emissive: 0xfff1de, emissiveMap: glow, emissiveIntensity: 0 });
  // The fascia boards draw as lightboxes or painted boards (signs-shader.js).
  if (typeof signWrap === 'function') signWrap(materials.frontAtlas, 'frontAtlas');
}
// Box signs and lanterns: dark by day, lit at golden hour and night.
function frontLights(n) {
  materials.frontAtlas.emissiveIntensity = [0.06, 0.45, 0.72][n];
}
// The underside of an open front's shutter case (shopFrontBay with open set),
// for the layers that hang lights or tarps under it. The case is 0.24 m deep.
function frontOpenHead(first) {
  const top = Math.min(first - 0.07, 3.48),
    fh = clamp(0.42 + (top - 2.9) * 0.55, 0.42, 0.68);
  return top - fh - clamp(top - fh - 2.05 - 0.12, 0.2, 0.3);
}
// The heights of a closed bay's front as shopFrontBay draws it: the top of
// the glazing (head) and of the door opening (doorTop), for walk-in rooms.
function frontFrame(bw, first, picture, bay) {
  const r = random(bay * 31 + 7);
  r();
  const look = frontLook(shopKind(picture), r),
    top = Math.min(first - 0.07, 3.48),
    fh = clamp(0.42 + (top - 2.9) * 0.55, 0.42, 0.68),
    D = 2.05,
    boardY = top - fh,
    boxH = look.box ? clamp(top - fh - D - 0.12, 0.2, 0.3) : 0,
    head = look.eave ? Math.max(D + 0.1, boardY - 0.36) : boardY - boxH;
  return { head, doorTop: head - D > 0.18 ? D : head - 0.07 };
}
// A flat cell of the sheet facing the street, from x0 to x1 and y0 to y1.
function frontPanel(x0, y0, x1, y1, z, rect, key = 'frontAtlas', tint = white, cut = [0, 1]) {
  const [px, py, pw, ph] = rect,
    [u, v, ou, ov] = frontCell(px + pw * cut[0], py, pw * (cut[1] - cut[0]), ph);
  quad(pos(x0, y0, z), pos(x1, y0, z), pos(x1, y1, z), pos(x0, y1, z), tint, key, u, v, ou, ov);
}
// A block on the wall, from x0 to x1, y0 to y1 and z0 to z1, without the face
// against the wall, the top when it is above eye level or the bottom when it
// is low down.
function frontSlab(x0, x1, y0, y1, z0, z1, tint, key = 'plain') {
  let uv = [];
  if (key === 'frontWood') {
    key = 'frontAtlas';
    uv = frontCell(...frontRects[y1 - y0 > x1 - x0 ? 'grainUp' : 'grain'], 4);
  }
  const p = pos(x0, y0, z1),
    q = pos(x1, y0, z1),
    s = pos(x1, y0, z0),
    u = pos(x0, y0, z0),
    P = pos(x0, y1, z1),
    Q = pos(x1, y1, z1),
    S = pos(x1, y1, z0),
    U = pos(x0, y1, z0);
  quad(p, q, Q, P, tint, key, ...uv);
  quad(q, s, S, Q, tint, key, ...uv);
  quad(u, p, P, U, tint, key, ...uv);
  if (y1 < 2) quad(P, Q, S, U, tint, key, ...uv);
  if (y0 > 1.2) quad(u, s, q, p, tint, key, ...uv);
}
// Frame finishes: [tint, key]. Metal uses the shared 'iron' surface and
// timber the grain cells of the sheet ('frontWood', only in frontSlab).
const frontFinish = {
  silver: [0xc3c7ca, 'iron'],
  steel: [0x9a9ea2, 'iron'],
  black: [0x2b2b2f, 'iron'],
  bronze: [0x6a5442, 'iron'],
  white: [0xf0efea, 'plain'],
  timber: [0x9a7660, 'frontWood'],
  darkTimber: [0x6e5444, 'frontWood'],
  lightTimber: [0xf2d2b2, 'frontWood'],
  tile: [0xbdb4a5, 'plain'],
  stone: [0xc2bbb1, 'plain'],
  render: [0xa49d94, 'plain'],
};
// The look of one bay: frame, pillars, kick plate, door, sign and extras.
function frontLook(kind, r) {
  const pick = (list) => list[Math.floor(r() * list.length)],
    chance = (p) => r() < p;
  const look = {
    frame: 'silver', pillar: 'tile', kick: 'steel', door: 'glass', kickH: 0.34,
    awning: -1, noren: -1, lanterns: 0, eave: false, lattice: false, muntins: false,
    box: true, pane: 1.5, handle: 'steel', sign: Math.floor(r() * 3),
  };
  if (kind === 'tea')
    Object.assign(look, {
      frame: 'darkTimber', pillar: 'darkTimber', kick: 'darkTimber', door: 'lattice',
      noren: 2, eave: true, box: false, lattice: chance(0.5), pane: 0.9, kickH: 0.45,
    });
  else if (kind === 'ramen') {
    const old = chance(0.5);
    Object.assign(look, {
      frame: old ? 'timber' : 'silver', pillar: old ? 'timber' : pick(['tile', 'render']),
      kick: old ? 'timber' : 'steel', door: old ? 'lattice' : 'glass', noren: chance(0.75) ? 0 : 3,
      lanterns: chance(0.5) ? 1 : 0, pane: 1.2,
    });
  } else if (kind === 'mart')
    Object.assign(look, { frame: 'silver', pillar: pick(['tile', 'stone']), door: 'auto', kickH: 0.12, pane: 1.6 });
  else if (kind === 'cafe')
    Object.assign(look, {
      frame: pick(['black', 'bronze']), pillar: pick(['render', 'black', 'tile']), kick: pick(['black', 'timber']),
      awning: chance(0.6) ? pick([2, 3, 1]) : -1, handle: 'brass', pane: 1.1, kickH: 0.4,
    });
  else if (kind === 'izakaya')
    Object.assign(look, {
      frame: 'timber', pillar: pick(['darkTimber', 'timber']), kick: 'darkTimber', door: 'lattice',
      noren: chance(0.8) ? 1 : 3, lanterns: 2, lattice: chance(0.65), pane: 0.9, kickH: 0.5,
    });
  else if (kind === 'books')
    Object.assign(look, { frame: 'silver', pillar: pick(['tile', 'render']), box: false, pane: 1.4, kickH: 0.45 });
  else if (kind === 'florist')
    Object.assign(look, {
      frame: pick(['silver', 'white']), pillar: pick(['white', 'tile']), awning: chance(0.6) ? 1 : -1,
      pane: 1.3, kickH: 0.25,
    });
  else if (kind === 'bakery')
    Object.assign(look, {
      frame: pick(['lightTimber', 'bronze']), pillar: pick(['lightTimber', 'stone']), kick: 'lightTimber',
      awning: chance(0.7) ? pick([0, 3]) : -1, muntins: true, handle: 'brass', pane: 1.2,
      kickH: 0.5,
    });
  return look;
}
// A red paper lantern (akachōchin) hanging from a wall bracket, its top at y.
function frontLantern(...args) {
  return cityPart('Lamp', () => drawFrontLantern(...args));
}
function drawFrontLantern(x, y, z, radius, height, i) {
  const n = 8,
    rings = [
      [0, 0.66],
      [0.14, 0.92],
      [0.5, 1],
      [0.86, 0.92],
      [1, 0.66],
    ],
    [px, py, pw, ph] = frontRect('lantern', i),
    g = buf('frontAtlas'),
    from = g.p.length / 3;
  for (let j = 0; j < 4; j++) {
    const [t0, r0] = rings[j],
      [t1, r1] = rings[j + 1];
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * 2 * PI,
        a1 = ((k + 1) / n) * 2 * PI,
        ring = (a, r, t) => pos(x + Math.sin(a) * r * radius, y - t * height, z + Math.cos(a) * r * radius);
      // Twice round, with the middle of the lettering facing the street.
      const [u, v, ou, ov] = frontCell(px + pw * (((2 * k) / n + 0.5) % 1), py + ph * t0, pw * (2 / n), ph * (t1 - t0), 0.5);
      quad(ring(a0, r1, t1), ring(a1, r1, t1), ring(a1, r0, t0), ring(a0, r0, t0), white, 'frontAtlas', u, v, ou, ov);
    }
  }
  // The black rims are drawn on the plain margin of a dark painted board on
  // the sheet, so that they swing with the paper on the lantern's cord.
  const rim = from + n * 4 * 4,
    [bx, by] = frontSignRect('izakaya', 0);
  for (const top of [y - 0.01, y - height - 0.05]) pole(x, top, z, radius * 0.68, 0.06, white, 6, radius * 0.68, 'frontAtlas');
  for (let k = rim * 2; k < g.u.length; k += 2) {
    g.u[k] = (bx + 24) / 1024;
    g.u[k + 1] = 1 - (by + 32) / 1024;
  }
  if (typeof windSet === 'function') {
    const [wx, , wz] = pos(x, 0, z),
      sway = windPhase(x, z);
    windMarkFrom(g, from, (px, py) => [clamp((y + 0.06 - py) / (height + 0.2), 0, 1), sway, windKind.lantern, (height + 0.2) / 2]);
    windSpot(wx, y - height / 2, wz, height, 40);
  }
  box(x, y + 0.05, z / 2, 0.025, 0.025, z, dark);
  box(x, y, z, 0.012, 0.06, 0.012, dark);
}
// A short split curtain (noren) on a rod across the doorway.
function frontNoren(...args) {
  return cityPart('Curtain', () => drawFrontNoren(...args));
}
function drawFrontNoren(x0, x1, y, z, design, panels) {
  box((x0 + x1) / 2, y, z, x1 - x0 + 0.12, 0.035, 0.035, 0x4a3328);
  const w = (x1 - x0) / panels,
    drop = 0.62,
    rect = frontRect('noren', design);
  for (let i = 0; i < panels; i++) {
    const a = x0 + i * w + 0.012,
      b = x0 + (i + 1) * w - 0.012,
      lean = 0.025 * ((i % 2) * 2 - 1);
    const [u, v, ou, ov] = frontCell(rect[0] + (rect[2] * i) / panels, rect[1], rect[2] / panels, rect[3], 0.5);
    if (typeof windSheet !== 'function') {
      quad(pos(a, y - drop, z + 0.03 + lean), pos(b, y - drop, z + 0.03 - lean), pos(b, y, z), pos(a, y, z), white, 'frontAtlas', u, v, ou, ov);
      continue;
    }
    // Each panel hangs from the rod and swings in the wind, its hem the most.
    const sway = windPhase(a, z, i);
    windSheet('frontAtlas', [a, y, z], [b - a, 0, 0], [0, -drop, 0], 2, 3, [ou, ov + v, ou + u, ov], white,
      (s, t) => [t ** 1.3, sway, windKind.curtain, drop / 2], (s, t) => [0, 0, t * (0.03 + lean * (1 - 2 * s))]);
  }
  if (typeof windSpot === 'function') windSpot(...pos((x0 + x1) / 2, y - drop / 2, z), 1.2, 40);
}
// A retractable striped awning on the bay, its fixing rail at height y.
function frontAwning(...args) {
  return cityPart('Awning', () => drawFrontAwning(...args));
}
function drawFrontAwning(x0, x1, y, colourway) {
  const out = 1.15,
    valance = 0.18,
    drop = clamp(y - 2.25 - valance, 0.18, 0.42),
    rect = frontRect('awning', colourway),
    w = x1 - x0,
    cut = [0, Math.min(1, w / 5.2)];
  box((x0 + x1) / 2, y - 0.03, 0.08, w, 0.1, 0.12, 0xd8d6d0);
  const [u, v, ou, ov] = frontCell(rect[0], rect[1], rect[2] * cut[1], rect[3]);
  quad(pos(x0, y - drop, out), pos(x1, y - drop, out), pos(x1, y, 0.12), pos(x0, y, 0.12), white, 'frontAtlas', u, v, ou, ov);
  if (typeof windSheet === 'function') {
    // The valance hangs from the front bar and ripples in the wind.
    const [cu, cv, cou, cov] = frontCell(rect[0] + rect[2] * cut[0], rect[1], rect[2] * (cut[1] - cut[0]), rect[3]);
    windSheet('frontAtlas', [x0, y - drop, out], [w, 0, 0], [0, -valance, 0], Math.max(2, Math.round(w / 0.45)), 1, [cou, cov + cv, cou + cu, cov], 0xe8e4dc,
      (s, t) => [t, windPhase(x0, out), windKind.curtain, 0.2]);
  } else frontPanel(x0, y - drop - valance, x1, y - drop, out, rect, 'frontAtlas', 0xe8e4dc, cut);
  box((x0 + x1) / 2, y - drop - 0.02, out - 0.02, w, 0.04, 0.04, 0x8d8f91);
  for (const x of [x0 + 0.12, x1 - 0.12]) strut([x, y - 0.16, 0.1], [x, y - drop - 0.03, out - 0.05], 0.035, 0x77797c);
}
// Hooked in by shopBayDetail (and by the market layer with open = true).
// room is the walk-in room behind the bay (storeRoom in shop-kinds.js), if
// any: its door stands open.
function shopFrontBay(bw, first, picture, bay, open, vend, room = null) {
  const kind = shopKind(picture),
    r = random(bay * 31 + 7);
  r();
  const L = -bw / 2,
    R = bw / 2,
    top = Math.min(first - 0.07, 3.48),
    fh = clamp(0.42 + (top - 2.9) * 0.55, 0.42, 0.68),
    [d0, d1] = shopDoor(bw),
    D = 2.05,
    pw = 0.15;
  const [u, v] = world(0, 0),
    market = open ? (kitchenTown(u, v) ? 'kitchen' : 'ameyoko') : null;
  const look = open ? null : frontLook(kind, r),
    shut = kind === 'shutter' && !open;
  // Above a tall single-storey front, plain wall up to the beam.
  if (first - 0.07 > top + 0.02) wall(0, top, 0.02, bw, first - 0.07 - top, 0xd6d1c8);
  // Fascia board and its sign, lit as a box sign or painted on timber.
  const signKind = open ? market : kind,
    signIndex = open ? Math.floor(r() * 3) : look.sign,
    lit = open || (!shut && frontSigns[signKind][signIndex][4]),
    fd = lit ? 0.26 : 0.16,
    boardY = top - fh;
  const [trimTint, trimKey] = frontFinish[open ? 'steel' : shut ? 'render' : lit ? look.frame : look.pillar];
  frontSlab(L, R, boardY, top, 0, fd, trimTint, trimKey);
  {
    const rect = frontSignRect(signKind, signIndex),
      y0 = boardY + 0.05,
      y1 = top - 0.05,
      x0 = L + 0.06,
      x1 = R - 0.06,
      sw = Math.min(x1 - x0, (y1 - y0) * 6.2),
      shift = (x1 - x0 - sw) * (r() < 0.6 ? 0.5 : r() < 0.5 ? 0.12 : 0.88),
      key = 'frontAtlas',
      tint = shut ? 0xc9c4bb : white;
    // Lettering in the middle, plain board on either side of it: one face
    // of a lightbox or a painted board across the fascia (signCode), each
    // piece with its place on it.
    const code = typeof signCode === 'function',
      seed = random(bay * 977 + 13)(),
      kind = code ? (lit ? signKind.boxThin : signKind.painted) : 0,
      face = (a, b) => code && signCode(key, x1 - x0, y1 - y0, kind, seed, 2, [[(a - x0) / (x1 - x0), 0], [(b - x0) / (x1 - x0), 0], [(b - x0) / (x1 - x0), 1], [(a - x0) / (x1 - x0), 1]]);
    frontPanel(x0 + shift, y0, x0 + shift + sw, y1, fd + 0.004, rect, key, tint);
    face(x0 + shift, x0 + shift + sw);
    if (shift > 0.01) {
      frontPanel(x0, y0, x0 + shift, y1, fd + 0.004, rect, key, tint, [0.01, 0.04]);
      face(x0, x0 + shift);
    }
    if (x1 - x0 - sw - shift > 0.01) {
      frontPanel(x0 + shift + sw, y0, x1, y1, fd + 0.004, rect, key, tint, [0.96, 0.99]);
      face(x0 + shift + sw, x1);
    }
  }
  // Gooseneck lamps from the beam light a painted board.
  if (!lit && !shut)
    for (const x of [L + bw * 0.27, R - bw * 0.27]) {
      box(x, top - 0.12, 0.42, 0.018, first - 0.07 - top + 0.12, 0.018, dark);
      box(x, top - 0.19, 0.4, 0.12, 0.07, 0.12, dark);
      box(x, top - 0.196, 0.4, 0.09, 0.006, 0.09, cream, 'glow');
    }
  // Shutter case under the fascia, or a small tiled eave on a tea shop.
  const eave = look && look.eave,
    boxH = open || shut || look.box ? clamp(top - fh - D - 0.12, 0.2, 0.3) : 0,
    head = eave ? Math.max(D + 0.1, boardY - 0.36) : boardY - boxH,
    casing = shut || open ? 0x9fa3a5 : 0xb3b6b8;
  if (boxH) {
    frontSlab(L + 0.02, R - 0.02, head, boardY, 0, 0.24, casing, 'iron');
    for (const x of [L + pw + 0.012, R - pw - 0.062]) frontSlab(x, x + 0.05, -0.02, head, 0.05, 0.15, casing, 'iron');
  }
  if (eave) {
    const y = boardY - 0.04,
      [kx, ky, kw, kh] = frontRects.kawara,
      cut = Math.min(1, bw / 6),
      [cu, cv, cou, cov] = frontCell(kx, ky, kw * cut, kh);
    quad(pos(L - 0.05, y - 0.26, 0.7), pos(R + 0.05, y - 0.26, 0.7), pos(R + 0.05, y, 0), pos(L - 0.05, y, 0), white, 'frontAtlas', cu, cv, cou, cov);
    box(0, y - 0.34, 0.66, bw + 0.1, 0.09, 0.05, 0x3a2a22);
    box(0, y - 0.35, 0.74, bw + 0.1, 0.07, 0.07, 0x55585c);
    for (const x of [L + 0.3, R - 0.3]) strut([x, y - 0.22, 0], [x, y - 0.3, 0.6], 0.05, 0x3a2a22);
  }
  // Pillars on both sides, over the dark post from house().
  const [pt, pk] = frontFinish[open ? 'steel' : shut ? 'render' : look.pillar];
  for (const [a, b] of [
    [L, L + pw],
    [R - pw, R],
  ])
    frontSlab(a, b, -0.02, boardY, 0, 0.15, pt, pk);
  // Threshold step at the door, and a tiled apron along an open stall.
  if (open) {
    frontSlab(L + pw, R - pw, -0.085, 0.02, 0, 0.5, 0xbab3a8);
    pole(0, head - 0.06, 0.25, 0.045, 0.06, cream, 6, 0.045, 'glow');
    luminaire(0, 0.5, 0.6, head - 0.1);
    return;
  }
  if (shut) {
    // A closed roller shutter: slats, bottom bar with handles, maybe a notice.
    const x0 = L + pw + 0.04,
      x1 = R - pw - 0.04;
    frontPanel(x0, 0.06, x1, head, 0.1, frontRects.shutter, 'frontAtlas', white);
    frontSlab(x0, x1, -0.02, 0.07, 0.07, 0.13, 0x75797c, 'iron');
    for (const x of [x0 + 0.5, x1 - 0.5]) box(x, 0.075, 0.13, 0.14, 0.035, 0.03, 0x4a4d50);
    box((x0 + x1) / 2, 0.02, 0.132, 0.05, 0.035, 0.012, 0x2a2a2c);
    if (r() < 0.55) {
      const x = x0 + 0.4 + r() * (x1 - x0 - 1.2);
      frontPanel(x, 1.32, x + 0.21, 1.6, 0.102, frontRects.notice, 'frontAtlas', 0xf6f3ea);
    }
    box(L + pw / 2, 1.35, 0.16, 0.07, 0.11, 0.03, 0xe8e6e0);
    return;
  }
  const [ft, fk] = frontFinish[look.frame],
    [kt, kk] = frontFinish[look.kick];
  frontSlab(d0 - 0.06, d1 + 0.06, -0.085, 0.035, 0, 0.34, 0xc9c1b4);
  // Door frame: jambs, head and the transom bar across the bay.
  const g0 = L + pw,
    g1 = R - pw,
    m = 0.05;
  frontSlab(g0, g1, head - 0.07, head, 0, 0.08, ft, fk);
  frontSlab(d1, d1 + m, 0, head - 0.07, 0, 0.08, ft, fk);
  frontSlab(g0, d0 + 0.01, 0, head - 0.07, 0, 0.08, ft, fk);
  // With room above the door, a transom bar and glass up to the head.
  const split = head - D > 0.18,
    transom = split ? D : head - 0.07;
  if (split) frontSlab(g0, g1, D, D + 0.06, 0, 0.08, ft, fk);
  // The door leaf or leaves. The door of a walk-in shop stands open: a hinged
  // door swings in against the side wall, sliding leaves stand on the outer
  // track in front of the glazing beside the door.
  const dx0 = d0 + 0.01,
    dx1 = d1,
    dTop = transom;
  if (room) {
    const span = dx1 - dx0;
    if (look.door === 'glass')
      at(dx0 + 0.035, 0.03, -PI / 2, () => {
        frontSlab(0, 0.07, 0.035, dTop, -0.025, 0.025, ft, fk);
        frontSlab(span - 0.07, span, 0.035, dTop, -0.025, 0.025, ft, fk);
        frontSlab(0.07, span - 0.07, dTop - 0.08, dTop, -0.025, 0.025, ft, fk);
        frontSlab(0.07, span - 0.07, 0.035, 0.24, -0.025, 0.025, kt, kk);
      });
    else
      for (const [a, b, z] of look.door === 'auto'
        ? [[dx1 + 0.02, dx1 + 0.02 + span / 2, 0.13], [dx1 + 0.06, dx1 + 0.06 + span / 2, 0.17]]
        : [[dx1 + 0.02, dx1 + 0.04 + span / 2, 0.13], [dx1 + 0.06, dx1 + 0.08 + span / 2, 0.17]]) {
        if (b > R - pw) continue;
        frontSlab(a, a + 0.045, 0.035, dTop, z, z + 0.035, ft, fk);
        frontSlab(b - 0.045, b, 0.035, dTop, z, z + 0.035, ft, fk);
        frontSlab(a + 0.045, b - 0.045, dTop - 0.06, dTop, z, z + 0.035, ft, fk);
        frontSlab(a + 0.045, b - 0.045, 0.035, 0.16, z, z + 0.035, ft, fk);
        if (look.door === 'lattice')
          frontPanel(a + 0.045, 0.16, b - 0.045, dTop - 0.06, z + 0.03, frontRects.lattice, 'frontAtlas', 0xd8c8b8);
      }
  } else if (look.door === 'glass') {
    frontSlab(dx0, dx0 + 0.07, 0.035, dTop, 0.02, 0.07, ft, fk);
    frontSlab(dx1 - 0.07, dx1, 0.035, dTop, 0.02, 0.07, ft, fk);
    frontSlab(dx0 + 0.07, dx1 - 0.07, dTop - 0.08, dTop, 0.02, 0.07, ft, fk);
    frontSlab(dx0 + 0.07, dx1 - 0.07, 0.035, 0.24, 0.02, 0.07, kt, kk);
    const ht = look.handle === 'brass' ? 0xc9a062 : 0xd3d6d8;
    box(dx1 - 0.15, 0.82, 0.12, 0.03, 0.62, 0.03, ht, 'iron');
    for (const y of [0.88, 1.38]) box(dx1 - 0.15, y, 0.09, 0.02, 0.02, 0.05, ht, 'iron');
    frontPanel(dx0 + 0.18, 1.5, dx0 + 0.46, 1.57, 0.075, frontRects[r() < 0.8 ? 'open' : 'closed']);
    box(dx0 + 0.32, 1.57, 0.073, 0.004, 0.1, 0.004, dark);
  } else if (look.door === 'auto') {
    const mid = (dx0 + dx1) / 2;
    for (const [a, b] of [
      [dx0, mid],
      [mid, dx1],
    ]) {
      frontSlab(a, a + 0.045, 0.035, dTop, 0.02, 0.06, ft, fk);
      frontSlab(b - 0.045, b, 0.035, dTop, 0.02, 0.06, ft, fk);
      frontSlab(a + 0.045, b - 0.045, dTop - 0.06, dTop, 0.02, 0.06, ft, fk);
      frontSlab(a + 0.045, b - 0.045, 0.035, 0.12, 0.02, 0.06, ft, fk);
    }
    frontPanel(mid - 0.22, 1.08, mid + 0.22, 1.2, 0.063, frontRects.sticker);
    box(mid, dTop + 0.01, 0.1, 0.34, 0.07, 0.1, 0x56595d);
    box(mid, dTop + 0.02, 0.151, 0.2, 0.03, 0.004, 0x1c1c1e);
  } else {
    // Two sliding lattice leaves (koshi-do), one a little in front of the other.
    const mid = (dx0 + dx1) / 2;
    [
      [dx0, mid + 0.02, 0.02],
      [mid - 0.02, dx1, 0.05],
    ].forEach(([a, b, z]) => {
      frontSlab(a, a + 0.05, 0.035, dTop, z, z + 0.035, ft, fk);
      frontSlab(b - 0.05, b, 0.035, dTop, z, z + 0.035, ft, fk);
      frontSlab(a + 0.05, b - 0.05, dTop - 0.06, dTop, z, z + 0.035, ft, fk);
      frontSlab(a + 0.05, b - 0.05, 0.035, 0.2, z, z + 0.035, ft, fk);
      frontPanel(a + 0.05, 0.2, b - 0.05, dTop - 0.06, z + 0.03, frontRects.lattice, 'frontAtlas', 0xd8c8b8);
    });
  }
  // Glazing beside the door: kick plate, sill, mullions, lattice or muntins.
  const k0 = d1 + m,
    k1 = g1,
    kickH = look.kickH;
  if (k1 - k0 > 0.3) {
    frontSlab(k0, k1, 0, kickH, 0, 0.05, kt, kk);
    frontSlab(k0, k1, kickH, kickH + 0.04, 0, 0.09, ft, fk);
    const panes = Math.max(1, Math.round((k1 - k0) / look.pane));
    for (let i = 1; i < panes; i++) {
      const x = k0 + ((k1 - k0) * i) / panes;
      frontSlab(x - m / 2, x + m / 2, kickH + 0.04, transom, 0, 0.08, ft, fk);
    }
    if (look.muntins)
      for (let i = 0; i < panes; i++) {
        const a = k0 + ((k1 - k0) * i) / panes,
          b = k0 + ((k1 - k0) * (i + 1)) / panes;
        frontSlab(a, b, (kickH + transom) / 2 - 0.015, (kickH + transom) / 2 + 0.015, 0, 0.05, ft, fk);
        frontSlab((a + b) / 2 - 0.015, (a + b) / 2 + 0.015, kickH + 0.04, transom, 0, 0.05, ft, fk);
      }
    if (look.lattice)
      for (let i = 0, n = Math.max(1, Math.round((k1 - k0) / 0.55)); i < n; i++)
        frontPanel(k0 + ((k1 - k0) * i) / n, kickH + 0.04, k0 + ((k1 - k0) * (i + 1)) / n, transom, 0.085, frontRects.lattice, 'frontAtlas', 0xd8c8b8);
    // A framed menu by the door, clear of a vending machine.
    if (['ramen', 'izakaya', 'cafe', 'bakery', 'tea'].includes(kind) && k0 + 0.6 < (vend ? R - 1.25 : R - pw)) {
      frontSlab(k0 + 0.15, k0 + 0.55, 1.05, 1.57, 0.08, 0.12, ft, fk);
      frontPanel(k0 + 0.18, 1.09, k0 + 0.52, 1.53, 0.121, frontRects.menu);
    }
  }
  // Down-lights in the soffit, a bell push, and the shop's light on the street.
  for (const x of [L + bw * 0.25, R - bw * 0.25]) box(x, head - 0.012, 0.13, 0.11, 0.012, 0.11, cream, 'glow');
  box(d1 + 0.025, 1.3, 0.09, 0.05, 0.08, 0.02, 0xe8e6e0);
  luminaire(0, 0.55, kind === 'mart' ? 0.72 : 0.55, head - 0.06);
  if (look.noren >= 0) frontNoren(d0 + 0.04, d1 - 0.02, D + 0.12, 0.16, look.noren, 3);
  if (look.lanterns) {
    const y = Math.min(boardY - 0.03, 2.8);
    frontLantern(d0 - 0.06, y, 0.36, 0.16, 0.48, kind === 'izakaya' ? 0 : 2);
    if (look.lanterns > 1 && d1 + 0.35 < (vend ? R - 1.3 : R - 0.3)) frontLantern(d1 + 0.2, y, 0.36, 0.16, 0.48, 1);
  }
  if (look.awning >= 0) frontAwning(L + 0.08, R - 0.08, boardY - 0.02, look.awning);
}
