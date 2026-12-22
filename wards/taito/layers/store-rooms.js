// The shell of a walk-in shop (storeRoom in shop-kinds.js): floor, walls,
// ceiling and its lights, the bulkhead over the glazing, and the glass. It is
// drawn with the city layer, so a lit room shows through the glass from afar;
// the shop front comes with the detail layer and the furniture with the
// retail and dining layers. While the sector registers, the room is cut out
// of the building's solid outline and the glass on either side of the door
// becomes an obstacle.
//
// One painted sheet, 'storeShell', holds the floor, wall and ceiling finishes
// as cells of 2 m (floors), 2.4 m (ceilings) or up to 3 m of wall, so every
// room of a sector is one draw call of few triangles. Ceiling lights use 'storeLamp', which glows
// the same by day and night, and the glass uses 'storeGlass'.

// Cells of the 4 × 4 sheet, by name.
const storeCells = {
  vinyl: 0, oak: 1, slate: 2, terracotta: 3,
  boards: 4, cedar: 5, plaster: 6, wainscot: 7,
  tiles: 8, paint: 9, evening: 10, morning: 11, weave: 12, teaTop: 13,
};
// Per kind: floor cell and tint, wall cell and tint, ceiling cell and tint,
// lights ('tubes' or 'down') and their colour, and the power of the light the
// room casts on its floor and out through the glass (luminaire).
const storeShells = {
  tea: ['slate', 0xa39a8c, 'plaster', 0xf0e6d2, 'cedar', 0x9a7a5a, 'down', 0xffe0b4, 0.5],
  ramen: ['slate', 0x77706a, 'tiles', 0xf4f2ec, 'boards', 0xf2f0ea, 'tubes', 0xfff3e2, 0.55],
  mart: ['vinyl', 0xf4f3ee, 'plaster', 0xf7f7f3, 'boards', 0xf6f6f2, 'tubes', 0xf2f7ff, 0.8],
  cafe: ['oak', 0x94704f, 'plaster', 0xe4d8c6, 'paint', 0x4a4038, 'down', 0xffd6a2, 0.45],
  izakaya: ['oak', 0x6e5440, 'wainscot', 0xb89470, 'cedar', 0x6e5440, 'down', 0xffcb90, 0.5],
  books: ['oak', 0xbfa27c, 'plaster', 0xf0ebe0, 'boards', 0xf2f0ea, 'tubes', 0xfff3de, 0.6],
  florist: ['terracotta', 0xbcae9e, 'plaster', 0xf4f3ee, 'boards', 0xf4f4f0, 'down', 0xfff2e2, 0.55],
  bakery: ['terracotta', 0xd8a882, 'plaster', 0xf6ecd8, 'boards', 0xf8f4ea, 'down', 0xffe4c0, 0.55],
};
function storeSheet() {
  const rnd = random(5521);
  return paint(1024, 1024, (c) => {
    const cell = (i, draw) => {
      c.save();
      c.translate((i % 4) * 256, Math.floor(i / 4) * 256);
      c.beginPath();
      c.rect(0, 0, 256, 256);
      c.clip();
      draw();
      c.restore();
    };
    const speckle = (n, alpha, size = 2) => {
      for (let k = 0; k < n; k++) {
        c.fillStyle = (rnd() < 0.5 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + alpha * rnd() + ')';
        c.fillRect(rnd() * 256, rnd() * 256, size, size);
      }
    };
    const grid = (n, line, colour) => {
      c.fillStyle = colour;
      for (let k = 0; k <= n; k++) {
        const t = Math.round((k * 256) / n);
        c.fillRect(t - line / 2, 0, line, 256);
        c.fillRect(0, t - line / 2, 256, line);
      }
    };
    // Vinyl floor tiles, three to the metre, a little worn (cells are 2 m).
    cell(storeCells.vinyl, () => {
      c.fillStyle = '#e9e8e3';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 6; j++) {
          c.fillStyle = `rgba(${(i + j) % 2 ? '0,0,0' : '255,255,255'},0.035)`;
          c.fillRect((i * 256) / 6, (j * 256) / 6, 256 / 6, 256 / 6);
        }
      speckle(1400, 0.12, 1.5);
      grid(6, 1.5, 'rgba(90,90,90,0.35)');
    });
    // Oak boards, eight to the metre, staggered.
    cell(storeCells.oak, () => {
      c.fillStyle = '#d7c3a5';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 16; i++) {
        const shift = rnd() * 256;
        for (const y0 of [-256, 0, 128 - 256, 128]) {
          const tone = 0.88 + rnd() * 0.2;
          c.fillStyle = `rgba(${Math.round(150 * tone)},${Math.round(110 * tone)},${Math.round(70 * tone)},0.32)`;
          c.fillRect(i * 16, shift + y0, 16, 128);
          c.fillStyle = 'rgba(60,40,20,0.45)';
          c.fillRect(i * 16, shift + y0 - 1, 16, 1.5);
        }
        c.fillStyle = 'rgba(70,45,25,0.5)';
        c.fillRect(i * 16, 0, 1, 256);
        for (let k = 0; k < 7; k++) {
          c.fillStyle = 'rgba(90,60,30,' + 0.12 * rnd() + ')';
          c.fillRect(i * 16 + 1 + rnd() * 14, 0, 1, 256);
        }
      }
    });
    // Slate tiles, two to the metre.
    cell(storeCells.slate, () => {
      c.fillStyle = '#b4aea6';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          c.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.07})`;
          c.fillRect(i * 64, j * 64, 64, 64);
        }
      speckle(2000, 0.16, 2);
      grid(4, 2, 'rgba(40,40,40,0.5)');
    });
    // Small terracotta tiles, four to the metre.
    cell(storeCells.terracotta, () => {
      c.fillStyle = '#e2c9b0';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 8; j++) {
          c.fillStyle = `rgba(150,70,30,${0.05 + rnd() * 0.12})`;
          c.fillRect(i * 32, j * 32, 32, 32);
        }
      speckle(1000, 0.1, 1.5);
      grid(8, 2, 'rgba(235,230,220,0.85)');
    });
    // Ceiling boards of 60 cm, four to the 2.4 m cell, pinholed.
    cell(storeCells.boards, () => {
      c.fillStyle = '#f2f1ec';
      c.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 2400; k++) {
        c.fillStyle = 'rgba(0,0,0,' + (0.05 + 0.08 * rnd()) + ')';
        c.fillRect(rnd() * 256, rnd() * 256, 1, 1);
      }
      grid(4, 2, 'rgba(150,150,150,0.7)');
    });
    // Cedar ceiling boards.
    cell(storeCells.cedar, () => {
      c.fillStyle = '#e1c9a6';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 20; i++) {
        c.fillStyle = `rgba(150,100,55,${0.15 + rnd() * 0.2})`;
        c.fillRect(0, i * 12.8, 256, 12.8);
        c.fillStyle = 'rgba(70,45,25,0.5)';
        c.fillRect(0, i * 12.8, 256, 1);
        for (let k = 0; k < 3; k++) {
          c.fillStyle = 'rgba(120,70,30,' + 0.2 * rnd() + ')';
          c.fillRect(0, i * 12.8 + 2 + rnd() * 9, 256, 1);
        }
      }
    });
    // Plaster, near flat.
    cell(storeCells.plaster, () => {
      c.fillStyle = '#efede8';
      c.fillRect(0, 0, 256, 256);
      speckle(2600, 0.035, 2);
    });
    // Wood wainscot below plaster.
    cell(storeCells.wainscot, () => {
      c.fillStyle = '#efe6d8';
      c.fillRect(0, 0, 256, 256);
      speckle(500, 0.05, 3);
      c.fillStyle = '#b58e66';
      c.fillRect(0, 150, 256, 106);
      for (let i = 0; i < 16; i++) {
        c.fillStyle = 'rgba(80,50,25,0.45)';
        c.fillRect(i * 16, 150, 1.5, 106);
      }
      c.fillStyle = '#7a5838';
      c.fillRect(0, 146, 256, 8);
    });
    // White wall tiles, ten to the metre.
    cell(storeCells.tiles, () => {
      c.fillStyle = '#f7f6f2';
      c.fillRect(0, 0, 256, 256);
      grid(10, 2, 'rgba(170,170,165,0.8)');
      for (let k = 0; k < 30; k++) {
        c.fillStyle = 'rgba(255,255,255,0.5)';
        c.fillRect(rnd() * 256, rnd() * 256, 8, 2);
      }
    });
    // Dark painted ceiling or wall.
    cell(storeCells.paint, () => {
      c.fillStyle = '#d8d4ce';
      c.fillRect(0, 0, 256, 256);
      speckle(900, 0.06, 3);
    });
    // Spare atlas cells keep the residential furnishings in the same
    // sector draw as the floor. Compensate for the print's 1.82:1 frame.
    for(const night of [false,true]) cell(night?storeCells.evening:storeCells.morning,()=>{
      const sky=c.createLinearGradient(0,0,0,256);
      sky.addColorStop(0,night?'#283058':'#8bc5cc');
      sky.addColorStop(.65,night?'#ce8a79':'#ffe9b1');
      sky.addColorStop(1,night?'#26314e':'#538285');
      c.fillStyle=sky;c.fillRect(0,0,256,256);
      c.fillStyle=night?'#fff3cb':'#e05b39';
      c.beginPath();c.ellipse(75,86,21,38,0,0,Math.PI*2);c.fill();
      for(let j=0;j<3;j++){
        c.fillStyle=['#9f838e','#5c677a','#30455b'][j];
        c.beginPath();c.moveTo(0,172);
        for(let x=0;x<=256;x+=4)c.lineTo(x,115+j*22+17*Math.sin(x*.042+j*11)+rnd()*6);
        c.lineTo(256,172);c.fill();
      }
      for(let i=0;i<230;i++){
        c.fillStyle=i%2?'#f9d49470':'#24405250';
        c.fillRect(rnd()*256,174+rnd()*82,rnd()*28,1+rnd()*2);
      }
      c.fillStyle='#172c3b';
      for(let i=0;i<5;i++){
        const w=22-i*3,y=147-i*19;
        c.fillRect(189-w*.55,y,w*1.1,20);
        c.beginPath();c.moveTo(189-w,y+4);c.lineTo(189,y-13);c.lineTo(189+w,y+4);c.fill();
      }
      c.fillRect(188,34,2,35);
      speckle(3200,.09,1);
    });
    cell(storeCells.weave,()=>{
      c.fillStyle='#dfcaa1';c.fillRect(0,0,256,256);
      for(let i=0;i<256;i+=3){
        c.fillStyle='#78492d32';c.fillRect(0,i,256,1);
        c.fillStyle='#fffbe73a';c.fillRect(i,0,1,256);
      }
      for(const w of [6,11,14]){
        c.strokeStyle=w===11?'#476164':'#754d37';c.lineWidth=w===11?4:1;
        c.strokeRect(w,w,256-2*w,256-2*w);
      }
      const shade=c.createLinearGradient(0,0,0,48);
      shade.addColorStop(0,'#26191088');shade.addColorStop(1,'#26191000');
      c.fillStyle=shade;c.fillRect(0,0,256,48);
      speckle(1800,.08);
    });
    cell(storeCells.teaTop,()=>{
      c.fillStyle='#c38b5a';c.fillRect(0,0,256,256);
      for(let i=0;i<190;i++){
        c.fillStyle=i%2?'#71371220':'#ffda9b22';
        c.fillRect(rnd()*250-110,rnd()*256,60+rnd()*190,1+rnd());
      }
      // Bake soft contact directly beneath each coaster and the vase.
      for(const [x,y] of [[71,167],[185,167],[128,56]]) {
        const g=c.createRadialGradient(x,y,10,x,y,39);
        g.addColorStop(0,'#1d0d03c9');g.addColorStop(1,'#1d0d0300');
        c.fillStyle=g;c.fillRect(x-40,y-40,80,80);
      }
    });
  });
}
function storeMaterials() {
  surface('storeShell', storeSheet(), 0.86);
  materials.storeShell.map.anisotropy = 4;
  materials.storeLamp = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  // The panes are flat and never stand behind one another in view, so both
  // faces draw in one pass: one program and one draw instead of two each.
  surface('storeGlass', null, 0.05, { transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 0.9, forceSinglePass: true });
  materials.storeGlass.userData.noShadow = true;
}
// The lamps of a lit shop are the brightest thing in the street at night.
function storeLights(n) {
  materials.storeLamp.color.setScalar([1, 1.15, 1.35][n]);
  materials.storeGlass.opacity = [0.16, 0.12, 0.08][n];
}
// [u, v, offset u, offset v] of a cell, inset so mipmaps do not bleed.
function storeCell(name, fu = 1, fv = 1) {
  const i = storeCells[name],
    inset = 3 / 1024,
    size = 256 / 1024 - 2 * inset;
  return [size * fu, size * fv, (i % 4) * 0.25 + inset, 1 - (Math.floor(i / 4) + 1) * 0.25 + inset];
}
// A horizontal surface from x0 to x1 and z0 to z1 at height y, tiled with a
// cell that stands for tile metres.
function storeTiled(x0, x1, z0, z1, y, name, tile, tint) {
  for (let x = x0; x < x1 - 0.01; x += tile)
    for (let z = z0; z < z1 - 0.01; z += tile) {
      const X = Math.min(x + tile, x1),
        Z = Math.min(z + tile, z1);
      quad(pos(x, y, Z), pos(X, y, Z), pos(X, y, z), pos(x, y, z), tint, 'storeShell', ...storeCell(name, (X - x) / tile, (Z - z) / tile));
    }
}
// A wall from (x0, z0) to (x1, z1) and y0 to y1, tiled with a cell that
// stands for across by up metres.
function storeWall(x0, z0, x1, z1, y0, y1, name, across, up, tint) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  for (let s = 0; s < len - 0.01; s += across)
    for (let y = y0; y < y1 - 0.01; y += up) {
      const S = Math.min(s + across, len),
        Y = Math.min(y + up, y1),
        a = x0 + ((x1 - x0) * s) / len,
        b = z0 + ((z1 - z0) * s) / len,
        c = x0 + ((x1 - x0) * S) / len,
        e = z0 + ((z1 - z0) * S) / len;
      quad(pos(a, y, b), pos(c, y, e), pos(c, Y, e), pos(a, Y, b), tint, 'storeShell', ...storeCell(name, (S - s) / across, (Y - y) / up));
    }
}
// A round downlight facing the floor: a hexagon at height y.
function storeDisc(x, y, z, r, tint) {
  for (let i = 0; i < 6; i += 2) {
    const corner = (k) => pos(x + r * Math.cos((k * PI) / 3), y, z + r * Math.sin((k * PI) / 3));
    quad(pos(x, y, z), corner(i), corner(i + 1), corner(i + 2), tint, 'storeLamp');
  }
}
function storeShell(room, path, details) {
  if (room.display) {
    const {w,bw,d,first,head}=room;
    wall(0,0,-d,w,head,0x634534);
    wall(0,head,0,bw,first-head,0x6b5142);
    floor(0,.015,-d/2,w,d,0x795540);
    floor(0,head,-d/2,w,d,0xc5a678);
    for (const side of [-1,1]) {
      box(side*(bw+w)/4,0,-d/2,(bw-w)/2,head,d,0x635048);
      box(side*w*.25,head-.055,-d*.51,w*.38,.04,.083,0xffe8c1,'storeLamp');
    }
    wall(0,0,.04,w,head,white,'storeGlass');
    return;
  }
  const { w, d, h, bw, head, doorTop } = room,
    [d0, d1] = room.door,
    [floorCell, floorTint, wallCell, wallTint, ceilCell, ceilTint, lamps, lampTint, power] = storeShells[room.kind],
    L = -bw / 2,
    R = bw / 2,
    x0 = -w / 2,
    x1 = w / 2;
  // Floor and ceiling.
  storeTiled(x0, x1, -d, 0, 0.012, floorCell, 2, floorTint);
  storeTiled(x0, x1, -d, 0, h, ceilCell, 2.4, ceilTint);
  // Side walls, back wall and the bulkhead over the glazing, facing in. Wall
  // tiles repeat every 1.5 m; the wainscot cell is one storey high and as
  // wide, plaster and paint stretch over 3 m and the height of the room.
  const [along, up] = wallCell === 'tiles' ? [1.5, 1.5] : wallCell === 'wainscot' ? [h, h] : [3, h];
  storeWall(x0, 0, x0, -d, 0, h, wallCell, along, up, wallTint);
  storeWall(x1, -d, x1, 0, 0, h, wallCell, along, up, wallTint);
  storeWall(x0, -d, x1, -d, 0, h, wallCell, along, up, wallTint);
  if (h > head) storeWall(x1, -0.012, x0, -0.012, head, h, wallCell === 'wainscot' ? 'plaster' : wallCell, 3, h, wallTint);
  // Skirting along the walls.
  for (const [a, b, c, e] of [[x0, -d, x0, 0], [x1, -d, x1, 0], [x0, -d, x1, -d]]) {
    const inX = a === c ? (a < 0 ? 0.012 : -0.012) : 0,
      inZ = a === c ? 0 : 0.012;
    quad(pos(a + inX, 0.012, b + inZ), pos(c + inX, 0.012, e + inZ), pos(c + inX, 0.09, e + inZ), pos(a + inX, 0.09, b + inZ), 0x5b5652, 'storeShell', ...storeCell('paint', 0.2, 0.2));
  }
  // Outside, a plain band from the glazing up to the floor above, and the
  // pillars; the shop front of the detail layer covers both near by.
  quad(pos(L, head, 0.004), pos(R, head, 0.004), pos(R, room.first, 0.004), pos(L, room.first, 0.004), 0x6c6660, 'storeShell', ...storeCell('paint', 0.3, 0.3));
  for (const [a, b] of [[L, L + 0.15], [R - 0.15, R]])
    quad(pos(a, 0, 0.006), pos(b, 0, 0.006), pos(b, head, 0.006), pos(a, head, 0.006), 0x8b8783, 'storeShell', ...storeCell('paint', 0.1, 0.5));
  // Glass beside and above the door.
  const glass = (a, b, y0, y1) => {
    if (b - a <= .04 || y1 - y0 <= .03) return;
    // Reverse only the glazed spans. Leave the open doorway clear. These
    // coordinates are dropped with the corresponding streamed sector.
    (details.insideGlass ??= []).push([...world(b, .04), ...world(a, .04), y1, y0]);
    quad(pos(a, y0, 0.04), pos(b, y0, 0.04), pos(b, y1, 0.04), pos(a, y1, 0.04), 0xdde6ea, 'storeGlass');
  };
  glass(L + 0.15, d0 + 0.01, 0, head);
  glass(d1 + 0.05, R - 0.15, 0, head);
  glass(d0 + 0.01, d1 + 0.05, doorTop, head);
  // Ceiling lights: rows of tubes, or a grid of round downlights.
  const y = h - 0.004;
  if (lamps === 'tubes') {
    const rows = Math.max(1, Math.round(w / 1.7)),
      runs = Math.max(1, Math.floor((d - 0.6) / 1.9));
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < runs; j++) {
        const x = x0 + ((i + 0.5) * w) / rows,
          z = -0.3 - ((j + 0.5) * (d - 0.6)) / runs;
        box(x, y - 0.035, z, 0.2, 0.035, 1.25, 0xd9d9d4);
        quad(pos(x - 0.07, y - 0.037, z + 0.6), pos(x + 0.07, y - 0.037, z + 0.6), pos(x + 0.07, y - 0.037, z - 0.6), pos(x - 0.07, y - 0.037, z - 0.6), lampTint, 'storeLamp');
      }
  } else {
    const across = Math.max(1, Math.round(w / 1.4)),
      along = Math.max(1, Math.round((d - 0.4) / 1.5));
    for (let i = 0; i < across; i++)
      for (let j = 0; j < along; j++)
        storeDisc(x0 + ((i + 0.5) * w) / across, y - 0.006, -0.2 - ((j + 0.5) * (d - 0.4)) / along, 0.065, lampTint);
  }
  luminaire(0, -d / 2, power, h - 0.05);
  if (!path) return;
  // The room is open floor; the glass beside the door is not.
  opening(path, [...world(x0, 0.3), ...world(x1, 0.3), ...world(x1, -d), ...world(x0, -d)]);
  // Keep the pane centred on the rendered glass. Overlap the centre and
  // 21 cm perimeter probes even for a walk straight along a world axis.
  if (d0 + 0.02 - L > 0.05) obstacle((L + d0 + 0.02) / 2, 0.04, d0 + 0.02 - L, 0.22);
  if (R - d1 - 0.02 > 0.05) obstacle((d1 + 0.02 + R) / 2, 0.04, R - d1 - 0.02, 0.22);
  indexShopInterior(room,path);
  storeBlocks(room);
  if(typeof ramenRegister==='function')ramenRegister(room,path);
}

// A shop's ceiling, floor and three solid walls completely hide the rest
// of the city when the storefront is outside the camera's field of view.
const shopInteriors=new Map();
function indexShopInterior(room,path){
  room.part=path.part;
  const [x,z,c,s]=room.at;
  const cx=x+s*room.d/2,cz=z-c*room.d/2;
  const dx=(Math.abs(c)*room.w+Math.abs(s)*room.d)/2;
  const dz=(Math.abs(s)*room.w+Math.abs(c)*room.d)/2;
  for(const u of [cx-dx,cx+dx])for(const v of [cz-dz,cz+dz]){
    const cell=hash(u,v);
    if(!shopInteriors.has(cell))shopInteriors.set(cell,new Map());
    shopInteriors.get(cell).set(room.key,room);
  }
}
function shopInteriorAt(x,z){
  const rooms=shopInteriors.get(hash(x,z));
  if(!rooms)return;
  for(const r of rooms.values()){
    const [a,b,c,s]=r.at,u=c*(x-a)+s*(z-b),v=c*(z-b)-s*(x-a);
    if(v<=0 && v>=-r.d && Math.abs(u)<r.w/2 && !impactMissing(r.part))return r;
  }
}
function shopViewLimit(eye){
  if(impact.active)return 0;
  const {x,y,z}=eye.position,r=shopInteriorAt(x,z);
  if(!r || y<.15 || y>r.h-.14)return 0;
  const [a,b,c,s]=r.at,u=c*(x-a)+s*(z-b),v=c*(z-b)-s*(x-a);
  if(v>-.2 || v<-r.d+.15 || Math.abs(u)>r.w/2-.15)return 0;
  eye.updateMatrixWorld();
  const m=eye.matrixWorld.elements;
  // Project the extreme rays of the view cone on the glazing normal.
  // If any ray could point towards the open front, keep the full city.
  const toward=-(c*m[10]-s*m[8]);
  const spread=Math.abs(c*m[2]-s*m[0])/eye.projectionMatrix.elements[0]+
    Math.abs(c*m[6]-s*m[4])/eye.projectionMatrix.elements[5];
  return toward+spread<-.025?Math.hypot(r.w,r.d,r.h)+1:0;
}
