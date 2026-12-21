const white = 0xffffff,
  red = 0xcb301d,
  scarlet = 0xe74627,
  dark = 0x292731,
  wood = 0x593531,
  gold = 0xe8ab44,
  cream = 0xffebcc;
const names = [
  '和菓子',
  '茶屋',
  'すし',
  '手打そば',
  '甘味処',
  '天ぷら',
  '珈琲',
  'らーめん',
  '文具',
  '花屋',
  '古書店',
  'うどん',
  '御食事',
  '居酒屋',
  'お茶',
  '陶器',
];
const inks = ['#882620', '#233747', '#d65b28', '#366557', '#21242c', '#b13223', '#643729', '#21343c'];
const font = '"Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif';
function sign(key, label, bg, fg, vertical = false) {
  const w = vertical ? 128 : 512,
    h = vertical ? 512 : 144;
  material(
    'sign' + key,
    paint(w, h, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = fg;
      c.strokeStyle = fg;
      c.lineWidth = 3;
      c.strokeRect(6, 6, w - 12, h - 12);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font =
        '900 ' +
        (vertical ? Math.min(91, 450 / label.length) : Math.min(100, 460 / label.length)) +
        'px ' +
        font;
      if (vertical) [...label].forEach((a, i) => c.fillText(a, w / 2, ((i + 0.52) * h) / label.length));
      else c.fillText(label, w / 2, h * 0.53);
    }),
  );
  // Signs built after the initial setLight() need the textured shader on their first draw.
  const m = materials['sign' + key];
  m.emissiveMap = m.map;
}
function makeSurfaces() {
  const rand = random(312),
    grain = (c, w, h, n) => {
      for (let j = 0; j < n; j++) {
        c.fillStyle = rand() > 0.5 ? '#ffffff15' : '#00000012';
        c.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
      }
    };
  material('lane');
  if (!textures.temple)
    material(
      'paving',
      paint(1024, 1024, (c) => {
        c.fillStyle = '#736962';
        c.fillRect(0, 0, 1024, 1024);
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 8; j++) {
            const x = i * 128,
              y = j * 128;
            c.fillStyle = '#eadcd2';
            c.fillRect(x + 1, y + 1, 126, 126);
            c.fillStyle = 'hsl(26 11% ' + (62 + rand() * 12) + '%)';
            c.fillRect(x + 2, y + 2, 125, 125);
          }
        grain(c, 1024, 1024, 240000);
      }),
    );
  material(
    'water',
    paint(512, 512, (c) => {
      c.fillStyle = '#428398';
      c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2900; i++) {
        c.fillStyle = rand() < 0.47 ? '#caf3ff4d' : '#18395c33';
        c.fillRect(rand() * 512, rand() * 512, rand() * 34, rand() * 3);
      }
    }),
  );
  if (!textures.temple)
    for (const label of ['雷門', '小舟町'])
      material(
        'lantern' + label,
        paint(1024, 768, (c) => {
          c.fillStyle = '#fa301f';
          c.fillRect(0, 0, 1024, 768);
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.font = '1000 ' + (label.length === 2 ? 261 : 190) + 'px ' + font;
          c.lineJoin = 'round';
          for (let x of [256, 768])
            for (let i = 0; i < label.length; i++) {
              const y = 85 + (608 * (i + 0.5)) / label.length;
              c.strokeStyle = '#ffdbab';
              c.lineWidth = 29;
              c.strokeText(label[i], x, y);
              c.fillStyle = c.strokeStyle = '#170f10';
              c.lineWidth = 10;
              c.strokeText(label[i], x, y);
              c.fillText(label[i], x, y);
            }
          for (let i = 0; i < 768; i += 17) {
            c.fillStyle = '#380e133d';
            c.fillRect(0, i, 1024, 3);
            c.fillStyle = '#ffd7b824';
            c.fillRect(0, i + 3, 1024, 3);
          }
        }),
      );
  names.forEach((label, k) => {
    sign(k, label, inks[k % 8], '#fff1d3');
    sign('v' + k, label, k % 2 ? inks[k % 8] : '#ffefcf', k % 2 ? '#fff7e8' : '#212026', true);
    if (textures.storefronts) return;
    material(
      'shop' + k,
      paint(512, 384, (c) => {
        c.fillStyle = '#34262a';
        c.fillRect(0, 0, 512, 384);
        const grad = c.createLinearGradient(0, 100, 0, 380);
        grad.addColorStop(0, '#f9cb87');
        grad.addColorStop(1, '#5b4543');
        c.fillStyle = grad;
        c.fillRect(12, 48, 488, 312);
        for (let j = 0; j < 3; j++) {
          for (let i = 0; i < 23; i++) {
            c.fillStyle = ['#c75732', '#7d3928', '#f7d784', '#655c39', '#f5e2c2', '#7a7246'][
              Math.floor(rand() * 6)
            ];
            const h = 20 + rand() * 24;
            c.fillRect(15 + i * 21, 230 + j * 56 - h, 18, h);
          }
          c.fillStyle = '#623b28';
          c.fillRect(10, 228 + j * 56, 492, 7);
        }
        c.fillStyle = '#364b5c63';
        c.fillRect(12, 120, 490, 240);
        c.fillStyle = '#fff4d93d';
        c.beginPath();
        c.moveTo(10, 122);
        c.lineTo(420, 122);
        c.lineTo(10, 320);
        c.fill();
        for (let i = 0; i <= 5; i++) {
          c.fillStyle = '#3b3030';
          c.fillRect(i * 100, 120, 8, 244);
        }
        c.drawImage(materials['sign' + k].map.image, 0, 6, 512, 110);
        c.fillStyle = '#271e1a';
        c.fillRect(0, 360, 512, 24);
        grain(c, 512, 384, 18000);
      }),
    );
  });
  if (!textures.facades)
    for (let i = 0; i < 6; i++)
      material(
        'facade' + i,
        paint(512, 512, (c) => {
          c.fillStyle = ['#ddd6c9', '#b6b5aa', '#e0d8cd', '#a98c7b', '#a4b0b7', '#d1c9bb'][i];
          c.fillRect(0, 0, 512, 512);
          for (let j = 0; j < 512; j += 16) {
            c.fillStyle = '#342a281a';
            c.fillRect(0, j, 512, 1);
          }
          const a = i === 4 ? 4 : i === 2 ? 62 : 28,
            b = i === 4 ? 8 : 72,
            w = 256 - 2 * a,
            h = i === 4 ? 240 : 139;
          for (let x of [a, a + 256])
            for (let y of [b, b + 256]) {
              c.fillStyle = '#3a3938';
              c.fillRect(x - 5, y - 6, w + 10, h + 14);
              const g = c.createLinearGradient(x, y, x, y + h);
              g.addColorStop(0, '#192531');
              g.addColorStop(0.22, '#4e6675');
              g.addColorStop(1, '#8b9ca2');
              c.fillStyle = g;
              c.fillRect(x, y, w, h);
              c.fillStyle = '#e4ddca73';
              c.fillRect(x, y, w * rand() * 0.68, h);
              c.fillStyle = '#373536';
              c.fillRect(x + w / 2 - 3, y, 6, h);
              c.fillStyle = '#ede5d3';
              c.fillRect(x - 7, y + h + 6, w + 14, 5);
              if (i === 1 || i === 5) {
                c.fillStyle = '#383c40aa';
                c.fillRect(x - a, y + 92, 256, 68);
                for (let j = 0; j < 256; j += 11) c.fillRect(x - a + j, y + 92, 3, 68);
              }
            }
          grain(c, 512, 512, 30000);
        }),
      );
  localSigns();
}
let registering = false;
const size = 88,
  sectors = new Map(),
  loaded = new Set();
function addSector(x, z, type, item) {
  const id = hash(x, z, size);
  if (!sectors.has(id))
    sectors.set(id, {
      x: Math.floor(x / size) * size + size / 2,
      z: Math.floor(z / size) * size + size / 2,
      buildings: [],
      roads: [],
      rail: [],
      trees: [],
    });
  sectors.get(id)[type].push(item);
}
const widths = [2.45, 4.55, 7.65, 12.8, 19];
function prepare() {
  const rand = random(408);
  for (const [index, [k, ...p]] of data.buildings.entries()) {
    let x = 0,
      z = 0;
    for (let i = 0; i < p.length; i += 2) {
      x += p[i];
      z += p[i + 1];
    }
    x /= p.length / 2;
    z /= p.length / 2;
    if (reserveSite(x, z)) continue;
    const estimate = k ? 3 + Math.floor(rand() ** 1.6 * 8) : 2 + Math.floor(rand() * 2);
    const [height, count] = data.heights?.[index] || [estimate * 3.18 + 0.34, estimate];
    const floors =
      count > 0 && height / count >= 2.1 && height / count < 5.5
        ? count
        : Math.max(1, Math.round(height / 3.2));
    p.part = {name:'Building', id:'building:' + index, structure:true};
    block(p);
    addSector(x, z, 'buildings', { p, x, z, k, height, floors, seed: Math.floor(rand() * 1e8) });
  }
  for (const [k, ...p] of data.roads)
    edges(p, (a, b, c, d) => addSector((a + c) / 2, (b + d) / 2, 'roads', [a, b, c, d, k]));
  for (const p of data.rail)
    edges(p, (a, b, c, d) => addSector((a + c) / 2, (b + d) / 2, 'rail', [a, b, c, d]));
  for (const [cx, cz, rx, rz, count] of parks)
    for (let i = 0; i < count; i++) {
      const x = cx + rx * (rand() * 2 - 1),
        z = cz + rz * (rand() * 2 - 1);
      if (
        ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 < 1 &&
        clear(x, z, 1) &&
        !skipPlanting(x, z) &&
        !nearRoad(x, z)
      )
        addSector(x, z, 'trees', [x, z, 4 + rand() * 5]);
    }
  combine(() => {
    // Small tiles avoid near-plane clipping precision errors on very long triangles.
    for (let x = -mapFrame[0] - 640; x < 1200 * mapFrame[2] - mapFrame[0] + 640; x += 42)
      for (let z = -mapFrame[1] - 640; z < 1200 * mapFrame[2] - mapFrame[1] + 640; z += 42)
        floor(x, -0.085, z, 42, 42, 0xd5cfca, 'dirty_concrete', 7);
    for (const [x, z, w, d] of parks) {
      const ring = [];
      for (let i = 0; i < 48; i++)
        ring.push(x + w * Math.sin((i * PI) / 24), z + d * Math.cos((i * PI) / 24));
      horizontal([ring], -0.035, 0xb7df92, 'grass_ground', 9);
    }
    for (const rings of data.water) horizontal(rings, 0.003, white, 'water', 9);
  });
}
function nearRoad(x, z) {
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      for (const [a, b, c, d, k] of sectors.get(hash(x + i * size, z + j * size, size))?.roads || []) {
        const t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((a - c) ** 2 + (b - d) ** 2), 0, 1);
        if (Math.hypot(a + t * (c - a) - x, b + t * (d - b) - z) < widths[k] * 0.5 + 1) return true;
      }
    }
  return false;
}
function house(building, details) {
  const { x, z, p, height, floors, seed } = building;
  const rand = random(seed),
    h = height,
    first = floors === 1 ? h : Math.min(3.55, (h / floors) * 1.11),
    f = Math.floor(rand() * 6),
    k = Math.floor(rand() * 16);
  const base = [0xece4db, 0xfff6eb, 0xe6d9ca, 0xf4e8d1, 0xe5eaf0][seed % 5];
  // A ward can choose the wall finish, roof line and signs per building.
  const look = typeof facadeLook === 'function' ? facadeLook(building) : null,
    // Guards of the walk-in rooms on walls already built (storeRoom).
    taken = [], cases = [];
  let housed=false;
  if (look) buildingTop(building, look);
  else {
    horizontal([p], h, 0x827e78);
    if (floors > 4) box(x, h, z, 2.6, 1.7, 2.3, 0xb9b6ac);
  }
  edges(
    p,
    (a, b, c, d) => {
      // Rings face inwards along +z. Reverse each edge to face the street.
      segment(c, d, a, b, (w) => {
        // Shops only open onto streets. rand() is drawn first, as before.
        const shop =
          w > 3.3 &&
          (rand() < 0.48 || shoppingArea(x, z)) &&
          (typeof streetFacing !== 'function' || streetFacing());
        const home=!shop && look && !housed && typeof openResidence==='function' &&
          openResidence(p,w,first,floors,seed,taken);
        if(home) housed=true;
        if (look) facadeFace(w, h, first, floors, shop || !!home, look);
        else if (floors > 1)
          closing(() =>
            wall(
              0,
              first,
              0,
              w,
              h - first,
              base,
              'facade' + f,
              Math.max(0.5, Math.round(w / 3.6) / 2),
              (floors - 1) / 2,
            ),
          );
        if (shop) {
          const bays = Math.max(1, Math.round(w / 5.6)),
            guards = [];
          for (let i = 0; i < bays; i++) {
            const center = ((i + 0.5) * w) / bays - w * 0.5;
            const picture = (k + i * 7) % 16;
            // Prefer a walk-in room, then a sealed display in shallow lots.
            let room = null;
            if (typeof storeRoom === 'function')
              at(center, 0, 0, () => {
                room = storeRoom(p, w / bays, first, picture, seed + i, taken);
                if (room) {
                  guards.push(room.guard);
                  storeShell(room, registering ? p : null, details);
                }
              });
            if (!room) {
              const flat = () => closing(() =>
                wall(center, -0.08, 0, w / bays, first + 0.08, white, 'shop' + (typeof shopWallPicture === 'function' ? shopWallPicture(center, picture) : picture)));
              // Give walk-in rooms on every other wall first choice of space.
              if (typeof storeCase !== 'function') flat();
              else cases.push(() => segment(c, d, a, b, () => {
                let display;
                at(center, 0, 0, () => {
                  display = storeRoom(p, w / bays, first, picture, seed + i, taken, true);
                  if (!display) return;
                  taken.push(display.guard);
                  storeShell(display, null, details);
                });
                if (!display) flat();
              }));
            }
            box(center - w / (2 * bays) + 0.06, 0, 0.05, 0.125, first, 0.16, dark);
            if (typeof buildingDetail !== 'function' && i % 3 === 1)
              box(center, 2.43, 0.27, w / bays, 0.17, 0.58, seed % 2 ? red : jade);
          }
          taken.push(...guards);
        } else if (!look) closing(() => wall(0, -0.08, 0, w, first + 0.08, white, 'facade' + f, Math.max(1, Math.round(w / 5)), 0.5));
        if (!home && typeof buildingDetail === 'function' && w > 3) {
          // A setback gives the detail layer its terrace as the top (buildings-massing.js).
          details.push([c, d, a, b, look?.cut ? look.cut.hs : h, first, look?.cut ? look.cut.floors : floors, look ? look.f : f, seed, shop]);
          if (registering && typeof edgeBlocks === 'function')
            edgeBlocks(w, h, first, floors, look ? look.f : f, seed, shop);
        }
        if (!look) box(0, h - 0.18, 0, w, 0.22, 0.23, 0x686566);
        else {
          parapet(w, h, look);
          if (shop && look.signs && w > 4.2) tenantSigns(w, h, first, floors, look, seed);
        }
        if (shop) {
          box(0, first - 0.07, 0.26, w, 0.18, 0.67, seed % 2 ? wood : dark);
          if (seed % 5 === 0 && w > 5.5) vending(w * 0.5 - 0.67, 0.39, k);
          if (w > 4.5 && rand() < 0.67)
            if (typeof shopBlade === 'function') shopBlade(-w * 0.42, k, seed);
            else at(-w * 0.42, 0.42, PI / 2, () => {
              box(0, 3.4, 0, 0.81, 2.8, 0.16, dark);
              for (let s of [-1, 1])
                at(0, 0, s < 0 ? PI : 0, () => wall(0, 3.43, 0.086, 0.77, 2.74, white, 'signv' + k));
            });
        }
      });
    },
    true,
  );
  for (const draw of cases) draw();
}
function tree(x, z, h = 7) {
  if (registering) obstacle(x, z, 0.06 * h, 0.06 * h);
  if (typeof wardTree === 'function') return wardTree(x, z, h);
  const R = random(Math.abs(x * 321 + z * 123) | 0);
  pole(x, -0.05, z, 0.038 * h, h * 0.68, 0xa89377, 7, h * 0.016, 'bark_willow_02');
  for (let i = 0; i < 5; i++)
    at(x, z, (i * PI) / 5, () => {
      const w = h * (0.83 + R() * 0.31);
      wall(
        0,
        h * (0.21 + R() * 0.15),
        0,
        w,
        h * 0.77,
        [0xb7cd81, 0x84aa52, 0xacbe5d, 0x95b454][i % 4],
        i % 2 ? 'spray' : 'branch',
      );
    });
}
function lamp(...args) {
  return cityPart('Streetlight', () => drawLamp(...args));
}
function drawLamp(x, z, traditional = false) {
  if (typeof wardLamp === 'function' && wardLamp(x, z, traditional)) return;
  if (registering) obstacle(x, z, 0.28, 0.28);
  if (typeof luminaire === 'function') luminaire(x, z, traditional ? 1 : 0.76);
  pole(x, 0, z, 0.09, 3.45, dark, 8, 0.057);
  pole(x, 0, z, 0.2, 0.46, dark, 8, 0.135);
  if (traditional) {
    pole(x, 3.32, z, 0.26, 0.56, 0xffe2a5, 4, 0.35, 'glow');
    pole(x, 3.88, z, 0.46, 0.24, dark, 4, 0.075);
    pole(x, 4.1, z, 0.07, 0.13, gold);
    for (let i = 0; i < 4; i++) at(x, z, (i * PI) / 2, () => box(0, 3.31, 0.25, 0.038, 0.59, 0.05, dark));
  } else {
    box(x, 3.42, z, 0.16, 0.18, 0.85, dark);
    box(x, 3.39, z, 0.14, 0.05, 0.76, cream, 'glow');
  }
}
function road(a, b, c, d, k) {
  // A ward can stop a road at a river bank (wards/taito/layers/river-approach.js).
  if (typeof landRoad === 'function') [a, b, c, d] = landRoad(a, b, c, d, k) ?? [a, b, c, d];
  const w = widths[k],
    y = -0.017 + k * 0.003;
  segment(a, b, c, d, (len) => {
    if (pavedPath(a, b)) floor(0, y, 0, len + 0.5, w * 1.6, white, 'paving', 6);
    else {
      // The across coordinate is centred and carries the width rank in steps
      // of 16 tiles, so the asphalt shader can place lanes and kerbs. A ward
      // can lay it with corners (wards/taito/layers/roads-junctions.js).
      if (typeof roadsAsphalt === 'function') roadsAsphalt(a, b, c, d, k, len, w, y);
      else quad(
        pos(-len / 2 - 0.25, y, w / 2),
        pos(len / 2 + 0.25, y, w / 2),
        pos(len / 2 + 0.25, y, -w / 2),
        pos(-len / 2 - 0.25, y, -w / 2),
        0xe1edf7,
        'worn_asphalt',
        (len + 0.5) / 6,
        w / 6,
        0,
        16 * k - w / 12,
      );
      if (k >= 2)
        for (let side of [-1, 1]) {
          floor(0, -0.022, side * (w / 2 + 0.82), len, 1.68, 0xc3bebe, 'paving', 4);
          if (typeof roadsPaint !== 'function') floor(0, y + 0.002, side * (w / 2 - 0.05), len, 0.13, 0xc1bcb3, 'lane');
        }
    }
    if (typeof streetDetail === 'function' && !pavedPath(a, b) && !pedestrianStreet(a, b))
      streetDetail(len, w, k, y);
    // A ward can paint its own markings (wards/taito/layers/roads-paint.js).
    if (typeof roadsPaint === 'function' && !pavedPath(a, b)) roadsPaint(a, b, c, d, k, len, w, y);
    // Parked cars, vans and motorbikes (wards/taito/layers/vehicles-fleet.js).
    if (typeof vehicleStreet === 'function') vehicleStreet(len, w, k, a, b, c, d);
    if (k < 2 || pavedPath(a, b)) return;
    const seed = Math.abs(Math.floor(a * 51 + b * 321));
    if (k >= 3 && len > 21) {
      signals(-len * 0.5 + 4, w * 0.5 + 0.12, 1);
      if (len > 32) signals(len * 0.5 - 4, -w * 0.5 - 0.12, -1);
    }
    if (typeof vehicleStreet !== 'function' && k >= 2 && len > 14 && seed % 4 !== 0 && !pedestrianStreet(a, b)) {
      const side = seed % 2 ? -1 : 1;
      car(len * 0.24, side * (w * 0.5 - 1.34), seed);
      if (len > 45) car(-len * 0.22, -side * (w * 0.5 - 1.34), seed + 3);
    }
    if (k === 2 && len > 18 && seed % 2 === 0 && typeof streetSector !== 'function')
      at(0, w * 0.5 + 0.23, 0, () => cable(-len / 2, 0, len / 2, 0));
    for (let side of [-1, 1]) {
      if (typeof roadsPaint !== 'function') floor(0, y + 0.005, side * (w * 0.5 - 0.32), len, 0.115, 0xf3eee0, 'lane');
      if (len > 18) lamp(side * len * 0.24, side * (w * 0.5 + 0.33));
    }
    if (typeof roadsPaint === 'function') return;
    for (let i = -len / 2 + 4; i < len / 2 - 1; i += 6)
      floor(i, y + 0.006, 0, 3, 0.13, k === 2 ? 0xf5c15d : white, 'lane');
    if (len > 24 && k > 2)
      for (let i = -w / 2 + 0.65; i < w / 2 - 0.5; i += 0.93)
        floor(-len / 2 + 6, y + 0.008, i, 3.3, 0.48, white, 'lane');
  });
}
function dropDetail(s) {
  scene.remove(s.detailGroup);
  s.detailGroup.children.forEach((m) => m.geometry.dispose());
  s.detailGroup = null;
}
function updateCity(force = false) {
  cityStop();
  for (const _ of cityWork(force));
}
// The work of updateCity() in pieces. The loader pauses at each yield while
// it builds the first city, so the page can paint between sectors; a travel
// runs it straight through. While you walk it runs a piece at a time between
// frames (cityStep): a house, a road, a material's mesh. A piece inside a
// sector or a detail layer yields 'mid'; cityStop() finishes such a piece of
// work before it drops the rest.
function* cityWork(force) {
  for (const s of loaded) {
    if (Math.hypot(s.x - player.x, s.z - player.z) < 379) continue;
    if (s.detailGroup) dropDetail(s);
    s.details = null;
    scene.remove(s.group);
    s.group.children.forEach((m) => m.geometry.dispose());
    s.group = null;
    loaded.delete(s);
    if (typeof glazing === 'object') { glazing.view = null; glazing.revision++; }
    dirty = true;
  }
  for (const s of sectors.values()) {
    if (s.group || Math.hypot(s.x - player.x, s.z - player.z) > 312) continue;
    const group = yield* cityPieces(citySector(s), !s.registered);
    s.group = streetBatch(group);
    s.registered = true;
    loaded.add(s);
    if (typeof glazing === 'object') { glazing.view = null; glazing.revision++; }
    dirty = true;
    yield;
  }
  for (const s of loaded) {
    const distance = Math.hypot(s.x - player.x, s.z - player.z);
    if (typeof sectorTrees === 'function') {
      // A ward's trees may come a piece at a time too (trees-grow.js).
      const trees = sectorTrees(s, distance);
      if (trees && typeof trees.next === 'function') yield* cityPieces(trees, false);
    }
    if (s.detailGroup && distance > 156) dropDetail(s);
    if (!s.detailGroup && distance < 121 && (s.details.length || s.roads.length)) {
      s.detailGroup = yield* cityPieces(
        combineSteps(
          (function* () {
            for (const row of s.details) {
              const [a, b, c, d, ...args] = row;
              cityPart('Building', () => segment(a, b, c, d, (w) => buildingDetail(w, ...args)), row.part);
              yield;
            }
            if (typeof streetSectorDetail === 'function') {
              const steps = streetSectorDetail(s);
              if (steps && typeof steps.next === 'function') yield* steps;
              yield;
            }
            if (typeof lotsDetail === 'function') {
              const steps = lotsDetail(s);
              if (steps && typeof steps.next === 'function') yield* steps;
            }
          })(),
        ),
        false,
      );
      streetBatch(s.detailGroup);
      if (typeof glazing === 'object') glazing.revision++;
      dirty = true;
      yield;
    }
  }
  if (typeof vehicleStream === 'function') vehicleStream();
  yield;
  if (typeof peopleStream === 'function') peopleStream(force);
  yield;
  if (typeof birdsStream === 'function') birdsStream(force);
  if (force) shadowX = Infinity;
}
// A sector's buildings, roads, trees and rail, a piece at a time, for
// combineSteps(): the same calls in the same order as in one go.
function citySector(s) {
  return combineSteps(
    (function* () {
      if (typeof streetSector === 'function') {
        const steps = streetSector(s);
        if (steps && typeof steps.next === 'function') yield* steps;
        yield;
      }
      if (typeof lotsSector === 'function') {
        const steps = lotsSector(s);
        if (steps && typeof steps.next === 'function') yield* steps;
        yield;
      }
      s.details = [];
      for (const building of s.buildings) {
        const begin = s.details.length;
        cityPart('Building', () => house(building, s.details), building.p.part);
        for (let i = begin; i < s.details.length; i++) s.details[i].part = building.p.part;
        yield;
      }
      for (const r of s.roads) {
        road(...r);
        yield;
      }
      if (typeof sectorTrees !== 'function') s.trees.forEach((t) => tree(...t));
      else if (registering) for (const [x, z, h] of s.trees) obstacle(x, z, 0.06 * h, 0.06 * h);
      // A ward may build its own viaduct for each rail segment.
      for (const [a, b, c, d] of s.rail) {
        if (typeof railViaduct === 'function') railViaduct(a, b, c, d);
        else
          segment(a, b, c, d, (len) => {
            box(0, 5.2, 0, len + 0.25, 1.24, 3.24, 0x8a8881);
            for (let j = -len / 2; j < len / 2; j += 20) box(j, 0, 0, 1, 5.2, 1.1, 0x898782);
            for (let side of [-1, 1]) box(0, 6.4, side * 1.45, len, 0.62, 0.12, 0x46444a);
          });
        yield;
      }
    })(),
  );
}
// Runs a piece of the city's work (an iterator) with the registering flag
// as it holds for that work, restoring it between pieces, and yields 'mid'
// between them; returns what the work returns.
function* cityPieces(steps, reg) {
  for (;;) {
    const was = registering;
    registering = reg;
    let r;
    try {
      r = steps.next();
    } finally {
      registering = was;
    }
    if (r.done) return r.value;
    yield 'mid';
  }
}
// While walking: the city's work after each 25 m, a piece at a time, and
// whether the piece last run left a sector or a detail layer half made.
let cityJob = null,
  cityMid = false;
function cityStart() {
  cityStop();
  cityJob = cityWork(false);
}
// Runs the city's work for about budget ms; true while some is left.
function cityStep(budget) {
  if (!cityJob) return false;
  const end = performance.now() + budget;
  do {
    const r = cityJob.next();
    if (r.done) {
      cityJob = null;
      cityMid = false;
      return false;
    }
    cityMid = r.value === 'mid';
  } while (performance.now() < end);
  return true;
}
// Finishes the piece of work in hand (a sector or a detail layer begun)
// and drops the rest, before a travel or a new walk's work.
function cityStop() {
  const job = cityJob;
  cityJob = null;
  if (job && cityMid) while (job.next().value === 'mid');
  cityMid = false;
}

// Small street fixtures. All are batched with the surrounding block.
function vending(...args) {
  return cityPart('Vending machine', () => drawVending(...args));
}
function drawVending(x, z, k) {
  at(x, z, 0, () => {
    if (registering) obstacle(0, 0, 1.04, 0.67);
    if (typeof drinksMachine === 'function') return drinksMachine(k);
    const body = [0xab2c26, 0xf4f2e9, 0x215281][k % 3];
    box(0, 0, 0, 1.04, 1.89, 0.64, body);
    box(0, 0.87, 0.326, 0.95, 0.92, 0.026, 0xd2e2eb, 'glow');
    for (let j = 0; j < 3; j++) {
      box(0, 0.88 + j * 0.302, 0.36, 0.97, 0.055, 0.09, 0x344254);
      for (let i = 0; i < 8; i++) {
        box(
          -0.411 + i * 0.117,
          0.943 + j * 0.302,
          0.37,
          0.081,
          0.183,
          0.067,
          [red, 0x354885, cream, 0x709441, gold][(k + j + i * 3) % 5],
        );
      }
    }
    box(0, 0.15, 0.33, 0.81, 0.19, 0.04, dark);
    box(0.32, 0.53, 0.34, 0.27, 0.26, 0.03, dark);
    box(0.32, 0.68, 0.36, 0.17, 0.03, 0.02, 0xa4ca85);
  });
}
// A parked vehicle at (x, z) of the current frame, length along x. A ward may
// draw detailed models and choose one by kind (vehicles-fleet.js).
function car(x, z, k, kind) {
  if (typeof vehicleCar === 'function' && vehicleCar(x, z, k, kind)) return;
  const [u, v] = world(x, z);
  if (stops.some(([, , a, b]) => Math.hypot(a - u, b - v) < 10)) return;
  at(x, z, k % 2 ? 0 : PI, () => {
    if (registering) obstacle(0, 0, 4.14, 1.72);
    const paint = [0xefeee8, 0x1e2530, 0x788996, 0x993227, 0x425064, 0xf4e7cf][k % 6];
    const cab = k % 4 === 2;
    if (typeof vehicle === 'function') return vehicle(paint, cab, k);
    box(0, 0.19, 0, 4.12, 0.62, 1.69, paint);
    box(-0.15, 0.81, 0, 2.79, 0.74, 1.58, 0x2b3b48);
    box(-0.15, 1.55, 0, 2.8, 0.084, 1.62, paint);
    if (cab) box(0, 1.65, 0, 0.56, 0.18, 0.38, 0xffdc82, 'glow');
    for (let s of [-1, 1]) {
      for (let n of [-1, 1]) {
        box(n * 1.37, 0.07, s * 0.81, 0.57, 0.56, 0.19, 0x1c1a1b);
        box(n * 1.37, 0.185, s * 0.91, 0.32, 0.32, 0.023, 0xbfc3c6);
        box(n * 2.07, 0.55, 0.59 * s, 0.04, 0.17, 0.42, n === 1 ? cream : red);
      }
      box(s * 2.08, 0.29, 0, 0.025, 0.23, 0.47, cream);
      box(s * 2.065, 0.57, 0, 0.03, 0.15, 0.71, dark);
      for (let u of [-1.51, -0.12, 1.21]) box(u, 0.8, 0.795 * s, 0.09, 0.75, 0.055, paint);
      box(0.99, 1, 0.91 * s, 0.23, 0.12, 0.24, paint);
    }
  });
}
function signals(...args) {
  return cityPart('Traffic signal', () => drawSignals(...args));
}
function drawSignals(x, z, side) {
  // A ward can light the lamps by its own traffic (traffic-roads.js).
  const lit = typeof trafficSignal === 'function' ? trafficSignal(x, z, side) : side;
  at(x, z, (side * PI) / 2, () => {
    pole(0, 0, 0, 0.08, 4.65, 0x555456);
    box(-1.07 * side, 4.51, 0, 2.18, 0.082, 0.082, 0x605e5e);
    box(-1.86 * side, 4.35, 0, 1.09, 0.43, 0.29, 0x343133);
    for (let i = -1; i <= 1; i++)
      box(-1.86 * side + i * 0.34, 4.435, 0.15, 0.24, 0.24, 0.025, i === lit ? 0xe35836 : 0x243934);
  });
}
function cable(x, z, X, Z) {
  segment(x, z, X, Z, (len) => {
    for (let i = 0; i <= Math.floor(len / 28); i++) {
      let u = -len / 2 + (len * i) / (1 + Math.floor(len / 28));
      pole(u, 0, 0, 0.135, 7.78, 0x595754, 7, 0.087);
      box(u, 7.1, 0, 0.085, 0.09, 1.68, dark);
      box(u, 5.93, 0.24, 0.42, 0.72, 0.37, 0x777571);
    }
    for (let j = -1; j <= 1; j++) box(0, 7.2, j * 0.72, len, 0.033, 0.032, dark);
  });
}
