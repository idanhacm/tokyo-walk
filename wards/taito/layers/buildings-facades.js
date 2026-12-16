// Painted façades. Nine cells on one 3 × 3 sheet share a single material
// ('facadeMix'), so new wall types add one draw per sector. Like the photo
// façades, each cell spans two storeys and two 3.6 m window bays, so house()
// keeps its UV scale. A façade quad stores its cell in whole multiples of 64
// on U and a per-building offset in whole multiples of 4 on V; the shader
// wraps inside the cell and the night glow hashes those offsets per window.
// Window openings are given in bay space (x0, y0, x1, y1, from the bay's
// lower left) and drive both the painting and the night glow.
const facadeCells = [
  ['mosaic', [0.14, 0.3, 0.86, 0.8], 0],
  ['alc', [0.27, 0.34, 0.73, 0.78], 0],
  ['beige', [0.1, 0.06, 0.9, 0.84], 0],
  ['grey', [0.16, 0.3, 0.84, 0.78], 0],
  ['curtain', [0.0, 0.25, 1.0, 0.96], 1],
  ['stained', [0.2, 0.32, 0.8, 0.78], 0],
  ['brown', [0.03, 0.36, 0.97, 0.8], 1],
  ['mortar', [0.26, 0.38, 0.74, 0.76], 0],
  ['utility', [0, 0, 0, 0], 0],
];
const facadeCell = Object.fromEntries(facadeCells.map(([name], i) => [name, i]));
function facadeWindows(rect) {
  // Canvas rectangles of the four openings in a 512 px cell, upper storey first.
  const out = [];
  for (const top of [0, 256])
    for (const bay of [0, 256])
      out.push([bay + rect[0] * 256, top + 256 - rect[3] * 256, (rect[2] - rect[0]) * 256, (rect[3] - rect[1]) * 256]);
  return out;
}
function facadeGlass(c, x, y, w, h, style, rnd) {
  const g = c.createLinearGradient(x, y, x + w * 0.3, y + h);
  g.addColorStop(0, '#26303a');
  g.addColorStop(0.55, '#4f6272');
  g.addColorStop(1, '#7d909e');
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  if (style === 'lace' || style === 'drape') {
    const drape = style === 'drape',
      cover = drape ? 0.45 + rnd() * 0.5 : 1,
      tone = drape ? ['#b9a785', '#9ca59a', '#b59486', '#c7bfae'][Math.floor(rnd() * 4)] : '#d8d5cc';
    const from = rnd() < 0.5 ? x : x + w * (1 - cover);
    c.fillStyle = tone;
    c.globalAlpha = drape ? 0.95 : 0.82;
    c.fillRect(from, y, w * cover, h);
    c.globalAlpha = 1;
    for (let i = from; i < from + w * cover; i += drape ? 7 : 4) {
      c.fillStyle = (i / (drape ? 7 : 4)) % 2 < 1 ? '#ffffff22' : '#00000022';
      c.fillRect(i, y, drape ? 3 : 2, h);
    }
  } else if (style === 'blind') {
    const down = h * (0.35 + rnd() * 0.65);
    for (let j = y; j < y + down; j += 5) {
      c.fillStyle = '#d4d3cb';
      c.fillRect(x, j, w, 4);
      c.fillStyle = '#8c8b86';
      c.fillRect(x, j + 4, w, 1);
    }
  } else if (style === 'dark') {
    c.fillStyle = '#151a20cc';
    c.fillRect(x, y + h * 0.3, w, h * 0.7);
    c.fillStyle = '#5c4b3c66';
    c.fillRect(x + w * rnd() * 0.5, y + h * 0.62, w * 0.35, h * 0.38);
  }
  // A soft diagonal sky reflection across the glass.
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.fillStyle = '#ffffff1c';
  c.beginPath();
  c.moveTo(x + w * 0.15, y);
  c.lineTo(x + w * 0.55, y);
  c.lineTo(x + w * 0.1, y + h);
  c.lineTo(x - w * 0.3, y + h);
  c.fill();
  c.restore();
}
const facadeStyles = ['lace', 'lace', 'drape', 'blind', 'dark', 'drape'];
// An aluminium sash window: reveal shadow, frame, two sliding panes, sill.
function facadeSash(c, [x, y, w, h], frame, rnd, { grille = false, sill = '#d6d3cb', panes = 2 } = {}) {
  c.fillStyle = '#00000052';
  c.fillRect(x - 6, y - 6, w + 12, h + 10);
  c.fillStyle = frame;
  c.fillRect(x - 3, y - 3, w + 6, h + 6);
  const style = facadeStyles[Math.floor(rnd() * facadeStyles.length)];
  for (let i = 0; i < panes; i++)
    facadeGlass(c, x + 2 + (i * w) / panes, y + 2, w / panes - 4, h - 4, i && rnd() < 0.4 ? 'dark' : style, rnd);
  c.fillStyle = frame;
  for (let i = 1; i < panes; i++) c.fillRect(x + (i * w) / panes - 3, y, 6, h);
  // Depth: the head and one jamb of the reveal shade the glass.
  const shade = c.createLinearGradient(0, y, 0, y + 20);
  shade.addColorStop(0, '#00000070');
  shade.addColorStop(1, '#00000000');
  c.fillStyle = shade;
  c.fillRect(x, y, w, 20);
  c.fillStyle = '#00000038';
  c.fillRect(x, y, 6, h);
  if (grille) {
    c.fillStyle = '#9a9d9c';
    for (let i = x + 6; i < x + w - 3; i += 13) c.fillRect(i, y - 4, 4, h + 8);
    c.fillRect(x - 4, y - 6, w + 8, 5);
    c.fillRect(x - 4, y + h + 1, w + 8, 5);
  }
  c.fillStyle = sill;
  c.fillRect(x - 10, y + h + 3, w + 20, 7);
  c.fillStyle = '#00000045';
  c.fillRect(x - 10, y + h + 10, w + 20, 3);
  // Rain leaves pale streaks under each sill end.
  const streak = c.createLinearGradient(0, y + h + 12, 0, y + h + 70);
  streak.addColorStop(0, '#2a241c30');
  streak.addColorStop(1, '#2a241c00');
  c.fillStyle = streak;
  c.fillRect(x - 6, y + h + 12, 9, 58);
  c.fillRect(x + w - 3, y + h + 12, 9, 58);
}
function facadeTiles(c, tw, th, color, grout, rnd, stagger = true) {
  c.fillStyle = grout;
  c.fillRect(0, 0, 512, 512);
  for (let row = 0, y = 0; y < 512; row++, y += th)
    for (let x = stagger && row % 2 ? -tw / 2 : 0; x < 512; x += tw) {
      c.fillStyle = color(rnd);
      c.fillRect(x + 1, y + 1, tw - 1, th - 1);
    }
}
function facadeGrain(c, rnd, n, light = '#ffffff16', dark = '#00000014') {
  for (let i = 0; i < n; i++) {
    c.fillStyle = rnd() < 0.5 ? light : dark;
    c.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}
function facadeStains(c, rnd, n, alpha = 0.16) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * 512,
      y = rnd() * 512,
      len = 40 + rnd() * 160,
      g = c.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, 'rgba(46,40,32,' + alpha + ')');
    g.addColorStop(1, 'rgba(46,40,32,0)');
    c.fillStyle = g;
    c.fillRect(x, y, 3 + rnd() * 9, len);
  }
}
const facadePainters = {
  mosaic(c, rect, rnd) {
    facadeTiles(c, 11, 11, (r) => 'hsl(' + (36 + r() * 10) + ' ' + (12 + r() * 12) + '% ' + (80 + r() * 9) + '%)', '#a8a197', rnd, false);
    for (let y = 0; y < 512; y += 256) {
      c.fillStyle = '#7d766c33';
      c.fillRect(0, y, 512, 5);
    }
    facadeWindows(rect).forEach((r) => facadeSash(c, r, '#a3a6a5', rnd));
    facadeStains(c, rnd, 10, 0.08);
  },
  alc(c, rect, rnd) {
    c.fillStyle = '#d9d5cc';
    c.fillRect(0, 0, 512, 512);
    facadeGrain(c, rnd, 9000);
    for (let y = 0; y < 512; y += 51.2) {
      c.fillStyle = '#9a968d';
      c.fillRect(0, y, 512, 2);
      c.fillStyle = '#f2efe8';
      c.fillRect(0, y + 2, 512, 1);
    }
    c.fillStyle = '#a5a197';
    c.fillRect(0, 0, 3, 512);
    c.fillRect(255, 0, 3, 512);
    facadeWindows(rect).forEach((r, i) => facadeSash(c, r, '#5d544b', rnd, { grille: i % 3 === 1 }));
    for (const [x, y] of [[226, 44], [482, 300]]) {
      c.fillStyle = '#00000030';
      c.beginPath();
      c.arc(x + 2, y + 3, 11, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#c4c1b9';
      c.beginPath();
      c.arc(x, y, 10, 0, 2 * PI);
      c.fill();
    }
    facadeStains(c, rnd, 8, 0.07);
  },
  beige(c, rect, rnd) {
    facadeTiles(c, 22, 8, (r) => 'hsl(' + (28 + r() * 8) + ' ' + (24 + r() * 10) + '% ' + (60 + r() * 9) + '%)', '#8e8375', rnd);
    facadeWindows(rect).forEach((r) => facadeSash(c, r, '#b2b4b3', rnd, { sill: '#cfc8bb' }));
    // The balcony slab above shades the top of each storey.
    for (const y of [0, 256]) {
      const g = c.createLinearGradient(0, y, 0, y + 34);
      g.addColorStop(0, '#00000055');
      g.addColorStop(1, '#00000000');
      c.fillStyle = g;
      c.fillRect(0, y, 512, 34);
    }
  },
  grey(c, rect, rnd) {
    facadeTiles(c, 22, 8, (r) => 'hsl(' + (200 + r() * 30) + ' ' + (3 + r() * 4) + '% ' + (62 + r() * 9) + '%)', '#727375', rnd);
    facadeWindows(rect).forEach(([x, y, w, h]) => {
      facadeSash(c, [x, y, w, h], '#a9abab', rnd);
      // Shutter box over the window.
      c.fillStyle = '#00000040';
      c.fillRect(x - 8, y - 24, w + 16, 20);
      c.fillStyle = '#8f9192';
      c.fillRect(x - 8, y - 26, w + 16, 17);
      c.fillStyle = '#b6b8b8';
      c.fillRect(x - 8, y - 26, w + 16, 3);
    });
  },
  curtain(c, rect, rnd) {
    for (const top of [0, 256]) {
      const glassTop = top + 256 - rect[3] * 256,
        glassBottom = top + 256 - rect[1] * 256;
      c.fillStyle = '#3b4550';
      c.fillRect(0, top, 512, 256);
      const g = c.createLinearGradient(0, glassTop, 0, glassBottom);
      g.addColorStop(0, '#5f8796');
      g.addColorStop(0.45, '#45697a');
      g.addColorStop(1, '#8fb0bb');
      c.fillStyle = g;
      c.fillRect(0, glassTop, 512, glassBottom - glassTop);
      // Reflected neighbours and ceiling light strips inside.
      for (let i = 0; i < 6; i++) {
        c.fillStyle = 'rgba(30,44,56,' + (0.15 + rnd() * 0.2) + ')';
        const bx = rnd() * 512,
          bh = 40 + rnd() * 120;
        c.fillRect(bx, glassBottom - bh, 30 + rnd() * 70, bh);
      }
      for (let x = 10; x < 512; x += 64) {
        c.fillStyle = '#e8f6ff26';
        c.fillRect(x, glassTop + 8, 40, 3);
      }
      c.fillStyle = '#56616c';
      c.fillRect(0, glassBottom, 512, 6);
      c.fillStyle = '#25303a';
      c.fillRect(0, glassBottom + 6, 512, 4);
    }
    for (let x = 0; x < 512; x += 64) {
      c.fillStyle = '#c0c6c9';
      c.fillRect(x, 0, 5, 512);
      c.fillStyle = '#00000040';
      c.fillRect(x + 5, 0, 2, 512);
    }
    c.fillStyle = '#ffffff12';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      const x = rnd() * 512;
      c.moveTo(x, 0);
      c.lineTo(x + 90, 0);
      c.lineTo(x - 60, 512);
      c.lineTo(x - 150, 512);
      c.fill();
    }
  },
  stained(c, rect, rnd) {
    c.fillStyle = '#a7a49b';
    c.fillRect(0, 0, 512, 512);
    facadeGrain(c, rnd, 22000, '#ffffff14', '#0000001c');
    for (let x = 0; x < 512; x += 64)
      for (let y = 0; y < 512; y += 128) {
        c.fillStyle = 'hsl(45 4% ' + (58 + rnd() * 8) + '% / .35)';
        c.fillRect(x + 1, y + 1, 62, 126);
        c.fillStyle = '#00000030';
        for (const [u, v] of [[14, 20], [50, 20], [14, 106], [50, 106]]) c.fillRect(x + u, y + v, 3, 3);
      }
    c.fillStyle = '#8d8a8133';
    for (const y of [0, 256]) c.fillRect(0, y, 512, 22);
    facadeWindows(rect).forEach((r) => facadeSash(c, r, '#45423d', rnd, { sill: '#b8b5ad' }));
    facadeStains(c, rnd, 40, 0.2);
  },
  brown(c, rect, rnd) {
    facadeTiles(c, 22, 8, (r) => 'hsl(' + (12 + r() * 10) + ' ' + (30 + r() * 12) + '% ' + (30 + r() * 9) + '%)', '#4e4038', rnd);
    for (const top of [0, 256]) {
      const y = top + 256 - rect[3] * 256,
        h = (rect[3] - rect[1]) * 256;
      c.fillStyle = '#00000059';
      c.fillRect(0, y - 6, 512, h + 12);
      for (let x = 8; x < 512; x += 64) {
        c.fillStyle = '#b6b9b9';
        c.fillRect(x - 3, y - 3, 63, h + 6);
        facadeGlass(c, x + 2, y + 2, 55, h - 4, rnd() < 0.7 ? 'blind' : 'dark', rnd);
      }
      const shade = c.createLinearGradient(0, y, 0, y + 16);
      shade.addColorStop(0, '#00000066');
      shade.addColorStop(1, '#00000000');
      c.fillStyle = shade;
      c.fillRect(0, y, 512, 16);
      c.fillStyle = '#c4c0b8';
      c.fillRect(0, y + h + 3, 512, 6);
    }
  },
  mortar(c, rect, rnd) {
    c.fillStyle = '#ebe8e1';
    c.fillRect(0, 0, 512, 512);
    facadeGrain(c, rnd, 26000, '#ffffff22', '#00000012');
    facadeWindows(rect).forEach(([x, y, w, h], i) => {
      facadeSash(c, [x, y, w, h], '#b7b9b8', rnd, { grille: i !== 1 });
      // A small rain hood over each window.
      c.fillStyle = '#00000038';
      c.fillRect(x - 14, y - 12, w + 28, 9);
      c.fillStyle = '#8e9192';
      c.fillRect(x - 14, y - 16, w + 28, 7);
    });
    facadeStains(c, rnd, 14, 0.1);
  },
  utility(c, rect, rnd) {
    // Upper half: roller shutter. Lower half: mailboxes and meters.
    for (let y = 0; y < 256; y += 9) {
      c.fillStyle = '#b4b8b9';
      c.fillRect(0, y, 512, 7);
      c.fillStyle = '#7c8183';
      c.fillRect(0, y + 7, 512, 2);
    }
    const dirt = c.createLinearGradient(0, 120, 0, 256);
    dirt.addColorStop(0, '#3a332a00');
    dirt.addColorStop(1, '#3a332a40');
    c.fillStyle = dirt;
    c.fillRect(0, 120, 512, 136);
    c.fillStyle = '#5f6465';
    c.fillRect(0, 244, 512, 12);
    c.fillStyle = '#6f7476';
    c.fillRect(0, 256, 256, 256);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 5; j++) {
        const x = 8 + i * 61,
          y = 264 + j * 49;
        c.fillStyle = '#b9bdbf';
        c.fillRect(x, y, 56, 44);
        c.fillStyle = '#2b2e30';
        c.fillRect(x + 10, y + 9, 36, 4);
        c.fillStyle = '#eceae2';
        c.fillRect(x + 20, y + 26, 16, 7);
      }
    c.fillStyle = '#c9c6bd';
    c.fillRect(256, 256, 256, 256);
    for (const [x, y] of [[300, 300], [420, 300], [360, 420]]) {
      c.fillStyle = '#8d8f8c';
      c.fillRect(x - 40, y - 46, 80, 92);
      c.fillStyle = '#ecefee';
      c.fillRect(x - 32, y - 38, 64, 76);
      c.fillStyle = '#2a2c2d';
      c.beginPath();
      c.arc(x, y - 6, 20, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#dfe6e4';
      c.beginPath();
      c.arc(x, y - 6, 15, 0, 2 * PI);
      c.fill();
    }
  },
};
function buildingSurfaces() {
  const rnd = random(7151);
  const sheet = paint(1536, 1536, (c) =>
    facadeCells.forEach(([name, rect], i) => {
      c.save();
      c.translate((i % 3) * 512, (2 - Math.floor(i / 3)) * 512);
      c.beginPath();
      c.rect(0, 0, 512, 512);
      c.clip();
      facadePainters[name](c, rect, rnd);
      c.restore();
    }),
  );
  // Relief, per-cell wall colours and glass (surfaces-facades.js).
  const relief = typeof facadeRelief === 'function' ? facadeRelief(sheet.image) : null;
  surface('facadeMix', sheet, 0.8, relief ? { metalness: 0.02, normalMap: relief, normalScale: new T.Vector2(1, 1) } : { metalness: 0.02 });
  signboardSurface();
}
// Façade quads for one wall, in the wall frame of house().
function facadeFace(w, h, first, floors, shop, look) {
  const { key, tint, ox } = look,
    [u, v] = world(0, 0),
    oy = look.oy + (Math.abs(Math.round(u * 3 + v * 7)) % 7) * 4,
    across = Math.max(0.5, Math.round(w / 3.6) / 2);
  if (floors > 1)
    quad(pos(-w / 2, first, 0), pos(w / 2, first, 0), pos(w / 2, h, 0), pos(-w / 2, h, 0), tint, key, across, (floors - 1) / 2, ox, oy);
  if (!shop)
    quad(pos(-w / 2, -0.08, 0), pos(w / 2, -0.08, 0), pos(w / 2, first, 0), pos(-w / 2, first, 0), tint, key, Math.max(1, Math.round(w / 5)), 0.5, ox, oy + 2);
}
// Choose a wall type per building from its height, footprint and street.
function facadeLook(b, f) {
  if (b.look) return b.look;
  const r = random(b.seed ^ 0x5bd1e995),
    pick = (list) => list[Math.floor(r() * list.length)];
  let area = 0;
  for (let i = 0, j = b.p.length - 2; i < b.p.length; j = i, i += 2)
    area += b.p[j] * b.p[i + 1] - b.p[i] * b.p[j + 1];
  area = Math.abs(area) / 2;
  const shopping = shoppingArea(b.x, b.z),
    road = nearMainRoad(b.x, b.z, 16),
    busy = shopping || !!road,
    n = b.floors;
  // Photo walls keep their indices 0 to 3; painted cells follow from 6.
  let kind;
  if (n >= 8)
    kind = busy || area > 450
      ? pick(['curtain', 'brown', 'curtain', 2, 'mosaic', 'brown'])
      : pick(['beige', 'grey', 'beige', 0, 1, 3, 'mosaic']);
  else if (n >= 5)
    kind = busy
      ? pick(['mosaic', 'brown', area > 250 ? 'curtain' : 'stained', 2, 0, 'stained', 'mosaic'])
      : pick(['beige', 'grey', 0, 1, 3, 'mosaic', 'stained', 'beige']);
  else if (n >= 3)
    kind = busy
      ? pick(['mosaic', 'alc', 'stained', 0, 3, 'brown', 'mosaic'])
      : pick(['alc', 'mortar', 0, 3, 'grey', 'mosaic', 'stained', 'alc']);
  else kind = pick(['mortar', 'alc', 'mortar', 0, 3, 'stained', 'alc']);
  const photo = typeof kind === 'number',
    cell = photo ? -1 : facadeCell[kind];
  let tint = photo
    ? [0xece4db, 0xfff6eb, 0xe6d9ca, 0xf4e8d1, 0xe5eaf0][b.seed % 5]
    : kind === 'mortar'
      ? pick([0xfff3e2, 0xeef3e8, 0xfbe8e0, 0xe8eef6, 0xf7f0d8, 0xffffff])
      : pick([0xffffff, 0xf6f3ee, 0xeeeae4, 0xfffaf2]);
  // A wall colour per building (surfaces-facades.js), from its own stream.
  const colour = typeof facadeColour === 'function' && materials.facadeMix?.normalMap ? facadeColour(b, kind, photo) : null;
  if (colour) tint = colour.tint;
  // Parapet colours pick up the wall finish.
  const wall = colour?.wall ?? (photo
    ? [0xd5cec2, 0x8e5c48, 0xb4b6b8, 0xcfcac0][kind]
    : {
        mosaic: 0xd9d2c4,
        alc: 0xd0ccc3,
        beige: 0xbfa98d,
        grey: 0xa3a4a3,
        curtain: 0x8e969c,
        stained: 0x9e9b93,
        brown: 0x6e4b3f,
        mortar: 0xe2ddd3,
      }[kind]);
  const pitched = b.k === 0 && n <= 3 && b.p.length === 8 && area < 260 && r() < 0.75;
  return (b.look = {
    key: photo ? 'facade' + kind : 'facadeMix',
    f: photo ? kind : 6 + cell,
    cell,
    kind,
    tint,
    wall,
    ox: photo ? 0 : cell * 64,
    oy: (b.seed % 47) * 32,
    area,
    road,
    busy,
    pitched,
    parapet: pitched ? 0 : n <= 2 ? 0.28 + r() * 0.3 : 0.55 + r() * 0.55,
    coping: pick([0xb3b5b3, 0x9d9a93, 0xc4c2bc, 0x8d8f91]),
    roof: pick([0x8b8882, 0x7d8a80, 0x9b9a94, 0x6f7a76, 0x87817a]),
    signs: busy && n >= 3 && ![1, 3, 'beige'].includes(kind) && r() < 0.7,
    billboard: busy && n >= 5 && area > 120 && r() < 0.32,
  });
}
// GLSL for the atlas lookup and for lit windows at dusk and night.
const glslFloat = (n) => n.toFixed(3);
function facadeShader(shader, key) {
  shader.uniforms.facadeOffice = { value: key === 'facade2' ? 1 : 0 };
  let head = 'uniform float facadeOffice;\n';
  const surfaced = typeof facadeSurfaceShader === 'function' && materials.facadeMix?.normalMap;
  if (key === 'facadeMix') {
    head +=
      'const vec4 facadeRects[9]=vec4[9](' +
      facadeCells.map(([, r]) => 'vec4(' + r.map(glslFloat).join(',') + ')').join(',') +
      ');\nconst float facadeOffices[9]=float[9](' +
      facadeCells.map(([, , o]) => glslFloat(o)).join(',') +
      ');\n' +
      (surfaced ? facadeMixHead() : '');
    if (surfaced) shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', facadeMixGlsl());
    else shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `float facadeCellId=floor(vMapUv.x/64.);
    vec2 facadeLocal=vec2(vMapUv.x-facadeCellId*64.,vMapUv.y);
    vec2 facadeOrigin=vec2(mod(facadeCellId,3.),floor(facadeCellId/3.));
    vec2 facadeTexel=fract(facadeLocal)*(1.-8./512.)+4./512.;
    diffuseColor*=textureGrad(map,(facadeOrigin+facadeTexel)/3.,dFdx(facadeLocal)/3.,dFdy(facadeLocal)/3.);`,
    );
  }
  if (surfaced) facadeSurfaceShader(shader, key);
  shader.fragmentShader = head + shader.fragmentShader;
}
function windowLight(key) {
  const mix = key === 'facadeMix';
  return `{
    vec2 tileUV=${mix ? 'facadeLocal' : 'vMapUv'};
    vec4 rect=${mix ? 'facadeRects[int(facadeCellId)]' : 'vec4(.12,.23,.87,.75)'};
    float office=${mix ? 'facadeOffices[int(facadeCellId)]' : 'facadeOffice'};
    vec2 bay=fract(tileUV*2.);
    vec2 pane=smoothstep(rect.xy,rect.xy+.02,bay)*(1.-smoothstep(rect.zw-.02,rect.zw,bay));
    vec2 id=floor(vMapUv*2.);
    float roomA=fract(sin(dot(id,vec2(53.27,17.63)))*4587.41);
    float roomB=fract(sin(dot(id,vec2(12.99,78.23)))*43758.55);
    float storey=step(.48,fract(sin(id.y*31.71+floor(vMapUv.x*.125)*7.3)*917.3));
    vec3 home=roomB>.8?vec3(.5,.68,1.):mix(vec3(1.,.48,.18),vec3(1.,.74,.44),roomB*1.25);
    vec3 room=mix(step(.64,roomA)*home*(.03+diffuseColor.r*.66),
      storey*vec3(.74,.9,1.)*(.08+diffuseColor.g*.4)*(.65+.5*roomA),office);
    outgoingLight+=lampPower*pane.x*pane.y*room;
    ${typeof roomWindow === 'function' ? roomWindow(key) : ''}
  }`;
}
