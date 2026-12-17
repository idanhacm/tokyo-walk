// Roof lines in the streamed city layer: parapets with coping, low hipped and
// gabled roofs on small wooden houses, and lean rooftop clutter (stair
// penthouses, water tanks on steel stands, condenser racks, antennas and
// lightning rods) on taller flat roofs, with small tanks and hatches on
// three-storey and pencil blocks. Everything sits inside the footprint and
// is seeded per building.
function nearMainRoad(x, z, reach) {
  let best = null,
    gap = Infinity;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const r of sectors.get(hash(x + i * size, z + j * size, size))?.roads || []) {
        const [a, b, c, d, k] = r;
        if (k < 3) continue;
        const t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((a - c) ** 2 + (b - d) ** 2 || 1), 0, 1),
          g = Math.hypot(a + t * (c - a) - x, b + t * (d - b) - z) - widths[k] * 0.5;
        if (g < reach && g < gap) (gap = g), (best = r);
      }
  return best;
}
// A thin member between two local points: two crossed quads.
function strut(a, b, t, tint, key = 'plain') {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    n = Math.hypot(...d),
    up = Math.abs(d[1]) > 0.9 * n ? [1, 0, 0] : [0, 1, 0];
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  let s = cross(d, up);
  const ls = Math.hypot(...s);
  s = s.map((v) => (v / ls) * t * 0.5);
  let q = cross(d, s);
  const lq = Math.hypot(...q);
  q = q.map((v) => (v / lq) * t * 0.5);
  for (const o of [s, q])
    quad(
      pos(a[0] - o[0], a[1] - o[1], a[2] - o[2]),
      pos(b[0] - o[0], b[1] - o[1], b[2] - o[2]),
      pos(b[0] + o[0], b[1] + o[1], b[2] + o[2]),
      pos(a[0] + o[0], a[1] + o[1], a[2] + o[2]),
      tint,
      key,
    );
}
// Parapet and coping along one wall, in the wall frame of house(). On a
// building with a setback (buildings-massing.js) the terrace gets a parapet
// along its open edges and the recessed floors their own at the top.
function parapet(w, h, look) {
  if (look.pitched) return;
  const cut = look.cut,
    edge = cut ? massingEdge(cut) : -1;
  if (edge < 0) {
    parapetSpan(-w / 2, w / 2, h, 0, look.parapet, look);
    return cornice(w, h, look);
  }
  const [x0, x1, z] = massingSpan(cut, edge),
    rail = Math.max(0.95, look.parapet);
  if (cut.d[edge] > 0) parapetSpan(-w / 2, w / 2, cut.hs, 0, rail, look);
  else {
    // The ends of the terrace along a side wall.
    if (x0 > -w / 2 + 0.05) parapetSpan(-w / 2, x0, cut.hs, 0, rail, look);
    if (x1 < w / 2 - 0.05) parapetSpan(x1, w / 2, cut.hs, 0, rail, look);
  }
  if (x1 - x0 > 0.3) parapetSpan(x0, x1, h, z, look.parapet, look);
}
// The cornice of a flat-roofed block, if any (corniceStyle): a slab standing
// out under the coping, a band round the roof slab's edge, or both. Its ends
// are mitred to the walls either side, so the cornices of a block meet at
// the corners.
function cornice(w, h, look) {
  const c = look.cornice;
  if (!c || !look.outline) return;
  const p = look.outline,
    n = p.length / 2,
    [fx, fz, cs, sn] = frame,
    next = (k, s) => {
      // The nearest corner from k in the direction s that is not k itself.
      for (let i = 1; i < n; i++) {
        const m = (k + s * i + n * n) % n;
        if (Math.abs(p[2 * m] - p[2 * k]) + Math.abs(p[2 * m + 1] - p[2 * k + 1]) > 0.01) return m;
      }
      return k;
    },
    // How far the outer edge runs past the wall's end, per metre of depth,
    // where the wall from corner a to corner b meets it.
    mitre = (a, b) => {
      const dx = p[2 * b] - p[2 * a],
        dz = p[2 * b + 1] - p[2 * a + 1],
        len = Math.hypot(dx, dz) || 1,
        mx = -dz / len,
        mz = dx / len,
        u = cs * mx + sn * mz,
        v = -sn * mx + cs * mz;
      return clamp(u / Math.max(0.2, 1 + v), -1.6, 1.6);
    };
  for (let i = 0; i < n; i++) {
    const j = next(i, -1);
    if (Math.abs((p[2 * i] + p[2 * j]) / 2 - fx) + Math.abs((p[2 * i + 1] + p[2 * j + 1]) / 2 - fz) > 0.02) continue;
    // The wall runs from corner i (x = -w / 2) to corner j (x = w / 2).
    const kl = mitre(next(i, 1), i),
      kr = mitre(j, next(j, -1)),
      slab = (y0, y1, d) => {
        const L = -w / 2,
          R = w / 2,
          l = L + d * kl,
          r = R + d * kr,
          z = 0.03;
        quad(pos(L, y0, z), pos(R, y0, z), pos(r, y0, d), pos(l, y0, d), look.wall);
        quad(pos(l, y1, d), pos(r, y1, d), pos(R, y1, z), pos(L, y1, z), look.wall);
        quad(pos(l, y0, d), pos(r, y0, d), pos(r, y1, d), pos(l, y1, d), look.wall);
      };
    if (c.top) slab(h + look.parapet - 0.08 - c.top[1], h + look.parapet - 0.08, c.top[0]);
    if (c.band) slab(h - c.band[1] * 0.6, h + c.band[1] * 0.4, c.band[0]);
    return;
  }
}
// Which cornice a block wears, kept on its look: about half the flat-roofed
// blocks of three floors and up that are not glass offices, corrugated
// sheds or stepped back, with depths of 0.2 to 0.55 m.
function corniceStyle(b, look) {
  if (look.cornice !== undefined) return look.cornice;
  const r = random((b.seed ^ 0x1b873593) >>> 0),
    v = r(),
    plain = look.pitched || look.siding || look.cut || look.crown || b.floors < 3 || ['curtain', 'office', 'ribbon'].includes(look.kind);
  let style = null;
  if (!plain && v < 0.55) {
    const top = v < 0.25 || v >= 0.45 ? [0.26 + r() * 0.29, 0.14 + r() * 0.1] : null,
      band = v >= 0.25 ? [0.18 + r() * 0.17, 0.24 + r() * 0.16] : null;
    style = { top, band };
  }
  return (look.cornice = style);
}
// A parapet of height t over the wall from x0 to x1 at depth z, from y up.
function parapetSpan(x0, x1, y, z, t, look) {
  const top = y + t,
    cap = look.coping,
    a = x0 - 0.07,
    b = x1 + 0.07;
  quad(pos(x0, y - 0.12, z + 0.03), pos(x1, y - 0.12, z + 0.03), pos(x1, top, z + 0.03), pos(x0, top, z + 0.03), look.wall);
  quad(pos(a, top, z + 0.08), pos(b, top, z + 0.08), pos(b, top, z - 0.24), pos(a, top, z - 0.24), cap);
  quad(pos(a, top - 0.08, z + 0.08), pos(b, top - 0.08, z + 0.08), pos(b, top, z + 0.08), pos(a, top, z + 0.08), cap);
  quad(pos(x0, y, z - 0.21), pos(x1, y, z - 0.21), pos(x1, top, z - 0.21), pos(x0, top, z - 0.21), look.wall);
}
function buildingTop(b, look) {
  if (typeof massingCut === 'function') massingCut(b, look);
  // For the far versions of the detail layer's relief (towerDeepFar).
  look.outline = b.p;
  look.seed = b.seed;
  look.sector = typeof farSector === 'function' ? farSector(b.x, b.z) : -1;
  corniceStyle(b, look);
  roofNear(b, look);
  if (!look.pitched) roofFar(look.cut ? roofRing(b, look) : b, look);
}
// The building as its roof furniture sees it: on a setback, the recessed
// ring and its area.
function roofRing(b, look) {
  return look.cut ? { ...b, p: look.cut.q, area: look.cut.area } : b;
}
function roofNear(b, look) {
  const { x, z, p, height, floors, seed } = b;
  if (look.pitched) return pitchedRoof(b, look);
  if (look.cut) {
    // The terrace, and the roof of the recessed floors.
    horizontal([p], look.cut.hs, look.roof);
    horizontal([look.cut.q], height, look.roof);
    b = roofRing(b, look);
  } else horizontal([p], height, look.roof);
  const r = random(seed ^ 0x2c1b3c6d),
    area = b.area ?? look.area;
  // Where the furniture stands, for the close-up roof detail to keep clear of
  // (reliefKeepOut in buildings-relief.js).
  look.roofSpot = look.roofTank = null;
  if (floors >= 3 && area >= 24 && (floors === 3 || area < 70)) return smallRoofTank(b, look);
  if (floors < 4 || area < 70) return;
  // A tower's recessed top floor (towers-systems.js) carries the roof
  // furniture on its own roof.
  const crown = look.crown && typeof towerCrown === 'function' ? towerCrown(b, look) : null,
    h = crown ? crown.h : height,
    ring = crown ? crown.p : b.p;
  // Align roof furniture with the longest wall.
  let angle = 0,
    longest = 0;
  edges(ring, (a, c, d, e) => {
    const len = Math.hypot(d - a, e - c);
    if (len > longest) (longest = len), (angle = Math.atan2(e - c, d - a));
  }, true);
  const fits = (u, v, hw, hd) =>
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => inside(...worldAt(u, v, angle, i * hw, j * hd), ring));
  const side = Math.sqrt(area) * (crown ? 0.8 : 1);
  // Centred where it fits; on an odd footprint slid along the long wall or
  // cut down to a stair hatch, so few flat roofs stay bare on the skyline.
  let pw = 0,
    pd = 0,
    cx = x,
    cz = z,
    shift = 0;
  for (const [t, k] of [[0, 1], [0.22, 1], [-0.22, 1], [0, 0.7], [0.26, 0.7], [-0.26, 0.7]]) {
    const w = Math.max(2.2, clamp(side * 0.32, 2.4, 5.5) * k),
      d = Math.max(2, clamp(side * 0.24, 2.2, 4) * k),
      [u, v] = worldAt(x, z, angle, t * longest, 0);
    if (fits(u, v, w / 2 + 0.3, d / 2 + 0.3)) {
      [pw, pd, cx, cz, shift] = [w, d, u, v, t * longest];
      break;
    }
  }
  if (!pw) return;
  look.roofSpot = [cx, cz, angle, pw, pd];
  const roofTop = h + look.parapet,
    tower = look.tower && typeof towerScreen === 'function',
    // Older blocks raise their tank high on a braced frame for the pressure.
    old = !tower && ['mosaic', 'beige', 'grey', 'stained', 'alc', 'mortar'].includes(look.kind);
  at(cx, cz, angle, () => {
    // Stair or lift penthouse with its door and a coping band.
    box(0, h, 0, pw, 2.75, pd, look.wall);
    box(0, h + 2.75, 0, pw + 0.16, 0.14, pd + 0.16, look.coping);
    wall(-pw * 0.22, h, pd / 2 + 0.012, 0.86, 2.05, 0x5d6266);
    // A taller lift overrun against the penthouse on towers.
    if (tower && fits(...worldAt(cx, cz, angle, -pw / 2 - 0.95, 0), 1.25, 1.2)) {
      const lh = 3.5 + (seed % 3) * 0.35;
      box(-pw / 2 - 0.95, h, 0.1, 1.9, lh, 2.2, look.wall);
      box(-pw / 2 - 0.95, h + lh, 0.1, 2.02, 0.12, 2.32, look.coping);
      box(-pw / 2 - 0.95, h + lh - 0.9, 1.21, 0.5, 0.35, 0.04, 0x8a8e91);
    }
    const top = h + 2.89;
    let mast = false;
    if (floors >= 5 && r() < 0.62) {
      // Panel water tank on a steel stand: short on newer blocks, tall and
      // cross-braced on older ones.
      const tw = Math.min(pw - 0.4, 2 + r()),
        td = Math.min(pd - 0.3, 1.5 + r() * 0.5),
        high = old && r() < 0.55,
        legs = high ? 1.5 + r() * 1.1 : 0.55 + r() * 0.5,
        lx = tw / 2.3,
        lz = td / 2.3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
        strut([i * lx, top, j * lz], [i * lx, top + legs, j * lz], high ? 0.11 : 0.09, 0x4e5257);
      if (high) {
        // A diagonal brace on each side.
        strut([-lx, top, -lz], [lx, top + legs, -lz], 0.06, 0x4e5257);
        strut([lx, top, lz], [-lx, top + legs, lz], 0.06, 0x4e5257);
        strut([-lx, top, lz], [-lx, top + legs, -lz], 0.06, 0x4e5257);
        strut([lx, top, -lz], [lx, top + legs, lz], 0.06, 0x4e5257);
      }
      box(0, top + legs, 0, tw + 0.1, 0.08, td + 0.1, 0x55595d);
      box(0, top + legs + 0.08, 0, tw, 1.5, td, [0xa9bcc3, 0xd8d3c4, 0xb9c4bf, 0x93a7b4][seed % 4]);
    } else if (r() < 0.5) {
      // Television mast at a penthouse corner.
      const mx = pw / 2 - 0.25,
        mz = -pd / 2 + 0.25,
        mh = 2.4 + r() * 1.6;
      strut([mx, top, mz], [mx, top + mh, mz], 0.06, 0x6c7074);
      for (let i = 0; i < 3; i++) strut([mx - 0.8, top + mh - 0.3 - i * 0.55, mz], [mx + 0.8, top + mh - 0.3 - i * 0.55, mz], 0.04, 0x8a8e91);
      mast = true;
    }
    // A lightning rod on the far corner of most penthouses.
    if (!mast && (seed >> 3) % 3) strut([-pw / 2 + 0.2, top, pd / 2 - 0.2], [-pw / 2 + 0.2, top + 2.2 + (seed % 5) * 0.35, pd / 2 - 0.2], 0.05, 0x8a8e91);
    // Condensers on a raised frame beside the penthouse, or on towers a
    // louvred screen round the plant.
    const free = longest / 2 - shift - pw / 2 - 0.6;
    if (free > 2.4 && r() < 0.7) {
      const n = Math.min(4, Math.floor((free - 0.8) / 1)),
        rx = pw / 2 + 0.6;
      if (tower && look.screen && n > 1 && fits(...worldAt(cx, cz, angle, rx + n * 0.5, 0), n * 0.5 + 0.2, 1.1))
        towerScreen(rx + n * 0.5, h, n + 0.2, 1.9, 1.8 + (seed % 2) * 0.4);
      else if (n > 0 && fits(...worldAt(cx, cz, angle, rx + n * 0.5, 0), n * 0.5 + 0.2, 0.6)) {
        box(rx + n * 0.5, roofTop - 0.2, 0, n + 0.2, 0.08, 0.9, 0x55595d);
        for (const u of [rx, rx + n]) strut([u, h, -0.4], [u, roofTop - 0.2, -0.4], 0.08, 0x55595d), strut([u, h, 0.4], [u, roofTop - 0.2, 0.4], 0.08, 0x55595d);
        for (let i = 0; i < n; i++) box(rx + 0.5 + i, roofTop - 0.12, 0, 0.86, 0.78, 0.38, 0xdcd8cf);
      }
    }
  });
  if (look.billboard && look.road) billboard(b, look, roofTop);
  else if (tower && look.frame && !crown) towerSignFrame(b, look, roofTop);
}
// The far version of the roof furniture that the detail layer draws within
// 121 m (reliefFlatRoof, buildings-relief.js): the same seeded choices, so
// nothing moves when the detail streams in, drawn as a steel railing cut out
// per pixel (posts, rails and a veil of balusters too fine to see) and plain
// cooling towers and raised tanks. Each piece carries its sector, and the
// shader folds it away while that sector's detail is loaded (farSync).
function roofFar(b, look) {
  if (typeof reliefKeepOut !== 'function' || typeof farSector !== 'function' || b.floors < 4) return;
  const sector = farSector(b.x, b.z);
  if (sector < 0) return;
  roofFarMaterial();
  const { x, z, p, height: h, floors, seed } = b,
    r = random(seed ^ 0x1f83d9ab),
    roofTop = h + look.parapet,
    oy = sector * 4;
  if (r() < 0.5) {
    const tint = [0x9a9ea2, 0x6f7377, 0xb7b4ac][Math.floor(r() * 3)];
    edges(
      p,
      (a, c, d, e) =>
        segment(d, e, a, c, (w) => {
          if (w < 1.2) return;
          const l = w - 0.2;
          quad(pos(-l / 2, roofTop, -0.12), pos(l / 2, roofTop, -0.12), pos(l / 2, roofTop + 1.1, -0.12), pos(-l / 2, roofTop + 1.1, -0.12), tint, 'roofFar', l, 1, 0, oy);
        }),
      true,
    );
  }
  const area = b.area ?? look.area;
  if (area < 45 || look.crown) return;
  const taken = reliefKeepOut(b, look),
    spots = [];
  for (let i = 0; i < p.length; i += 2) {
    const u = x + (p[i] - x) * 0.62,
      v = z + (p[i + 1] - z) * 0.62;
    if (reliefInside(b, u, v, 0.9) && !taken(u, v, 0.7)) spots.push([u, v]);
  }
  const take = () => (spots.length ? spots.splice(Math.floor(r() * spots.length), 1)[0] : null);
  // A dish: too small to draw from here, but its draws keep the stream in step.
  if (r() < 0.45 && take()) r();
  if (area > 260 && floors >= 6 && r() < 0.55) {
    const s = take();
    if (s && reliefInside(b, s[0], s[1], 1.6) && !taken(s[0], s[1], 1.5)) {
      const k = 1.7 + r() * 0.6;
      roofFarBox(s[0], h, s[1], k + 0.2, 2.3, k + 0.2, 0xb4b7b7, oy, r() * PI);
    }
  } else if (floors <= 5 && r() < 0.4) {
    const s = take();
    if (s && reliefInside(b, s[0], s[1], 1.1) && !taken(s[0], s[1], 1.1)) {
      const rad = 0.65 + r() * 0.3,
        legs = 0.8 + r() * 0.6,
        tint = [0xd8d3c4, 0x9fb5bd, 0xe6e2d8][Math.floor(r() * 3)];
      roofFarBox(s[0], h + legs, s[1], rad * 1.6, 1.52, rad * 1.6, tint, oy, PI / 4);
    }
  }
}
function roofFarBox(x, y, z, w, hh, d, tint, oy, yaw) {
  at(x, z, yaw, () => {
    const c = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    for (let i = 0; i < 4; i++) {
      const [a, b] = c[i],
        [e, f] = c[(i + 1) % 4];
      quad(pos(a, y, b), pos(e, y, f), pos(e, y + hh, f), pos(a, y + hh, b), tint, 'roofFar', 0, 0, -1, oy);
    }
    quad(pos(-w / 2, y + hh, d / 2), pos(w / 2, y + hh, d / 2), pos(w / 2, y + hh, -d / 2), pos(-w / 2, y + hh, -d / 2), tint, 'roofFar', 0, 0, -1, oy);
  });
}
function roofFarMaterial() {
  if (materials.roofFar) return;
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.farSectors = farUniforms.farSectors;
    shader.vertexShader =
      'uniform sampler2D farSectors;\nvarying vec2 vRoofFar;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  float sector = floor(uv.y * .25 + 1e-3);
  vRoofFar = vec2(uv.x, uv.y - sector * 4.);
  int id = int(sector + .5), cols = textureSize(farSectors, 0).x;
  if (texelFetch(farSectors, ivec2(id % cols, id / cols), 0).g > .5) gl_Position = vec4(0., 0., 2., 1.);`,
      );
    shader.fragmentShader =
      'varying vec2 vRoofFar;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  if (vRoofFar.x >= 0.) {
    // Posts every 1.1 m, the top rail and a mid rail: each pixel's share of
    // steel; the balusters between, 11 cm apart, are a veil.
    float along = vRoofFar.x / 1.1, wa = fwidth(along), wu = fwidth(vRoofFar.y);
    float post = clamp((abs(fract(along) - .5) * 2. - .955) / max(2. * wa, 1e-4) + .5, 0., 1.);
    float top = clamp((vRoofFar.y - .955) / max(2. * wu, 1e-4) + .5, 0., 1.);
    float mid = clamp(.5 - (abs(vRoofFar.y - .5) - .02) / max(2. * wu, 1e-4), 0., 1.);
    diffuseColor.a = max(max(post, top), max(mid, .14));
  }`,
      );
  };
  m.customProgramCacheKey = () => 'roofFar';
  m.userData.noShadow = true;
  materials.roofFar = m;
}
// Three-storey blocks and narrow pencil buildings: a small panel tank on legs
// near one corner, or a stair hatch, so their roofs show above the parapet.
function smallRoofTank(b, look) {
  const { x, z, p, height: h, seed } = b,
    r = random(seed ^ 0x7f4a7c15),
    roll = r();
  if (roll > 0.55) return;
  const k = 2 * Math.floor(r() * (p.length / 2)),
    t = 0.45 + r() * 0.15,
    u = x + (p[k] - x) * t,
    v = z + (p[k + 1] - z) * t,
    tw = 1.1 + r() * 0.6,
    half = tw / 2 + 0.25;
  if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => inside(u + i * half, v + j * half, p))) return;
  look.roofTank = [u, v, half];
  const yaw = Math.atan2(p[k + 1] - z, p[k] - x),
    legs = 0.45 + r() * 0.5;
  at(u, v, yaw, () => {
    if (roll < 0.2 && b.floors >= 4) {
      // A stair hatch with a steel door.
      box(0, h, 0, tw, 2.3, tw * 0.9, look.wall);
      box(0, h + 2.3, 0, tw + 0.12, 0.1, tw * 0.9 + 0.12, look.coping);
      wall(0, h, tw * 0.45 + 0.012, 0.7, 1.85, 0x5d6266);
      return;
    }
    const l = tw / 2.4;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) strut([i * l, h, j * l], [i * l, h + legs, j * l], 0.07, 0x4e5257);
    box(0, h + legs, 0, tw + 0.08, 0.06, tw + 0.08, 0x55595d);
    box(0, h + legs + 0.06, 0, tw, 1 + r() * 0.4, tw, [0xa9bcc3, 0xd8d3c4, 0xb9c4bf, 0x93a7b4][seed % 4]);
  });
}
function worldAt(x, z, angle, u, v) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [x + c * u - s * v, z + s * u + c * v];
}
// Low hipped or gabled roofs on small wooden houses with four corners.
function pitchedRoof(b, look) {
  const { p, height: h, seed } = b,
    r = random(seed ^ 0x6a09e667);
  const pts = [0, 1, 2, 3].map((i) => [p[i * 2], p[i * 2 + 1]]),
    len = (i) => Math.hypot(pts[(i + 1) % 4][0] - pts[i][0], pts[(i + 1) % 4][1] - pts[i][1]);
  const s = len(0) + len(2) >= len(1) + len(3) ? 0 : 1;
  // Long sides are s and s + 2; the ridge joins the middles of the short sides.
  const P = [0, 1, 2, 3].map((i) => pts[(i + s) % 4]),
    mid = (i, j) => [(P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2],
    m1 = mid(1, 2),
    m3 = mid(3, 0),
    L = Math.hypot(m1[0] - m3[0], m1[1] - m3[1]),
    D = (Math.hypot(P[1][0] - P[2][0], P[1][1] - P[2][1]) + Math.hypot(P[3][0] - P[0][0], P[3][1] - P[0][1])) / 2;
  if (L < 2 || D < 2 || D > 13) {
    look.pitched = false;
    look.parapet = 0.32;
    horizontal([p], h, look.roof);
    return;
  }
  const hip = r() < 0.55,
    pitch = 0.36 + r() * 0.22,
    rise = (D / 2) * pitch,
    dir = [(m1[0] - m3[0]) / L, (m1[1] - m3[1]) / L],
    // Hips run in at about 45° in plan; gables carry the ridge past the verge.
    reach = hip ? -Math.min(0.45 * L, D / 2) : 0.42;
  const A = [m3[0] - dir[0] * reach, m3[1] - dir[1] * reach],
    B = [m1[0] + dir[0] * reach, m1[1] + dir[1] * reach];
  // Eaves reach past the walls and drop with the roof slope.
  const cx = (m1[0] + m3[0]) / 2,
    cz = (m1[1] + m3[1]) / 2,
    eave = P.map(([u, v]) => {
      const dx = u - cx,
        dz = v - cz,
        l = Math.hypot(dx, dz) || 1;
      return [u + (dx / l) * 0.6, h - 0.42 * pitch, v + (dz / l) * 0.6];
    });
  const tint = [0x5d6064, 0x4e5a69, 0x6a4b3e, 0x56604f, 0x8e9192, 0x6e6966][seed % 6],
    top = (q) => [q[0], h + rise, q[1]];
  // Kept for the close-up roof detail (reliefTiledRoof, buildings-relief.js).
  look.roofShape = { A, B, eave, rise, h, hip };
  quad(eave[0], eave[1], top(B), top(A), tint);
  quad(eave[2], eave[3], top(A), top(B), tint);
  if (hip) {
    quad(eave[1], eave[2], top(B), top(B), tint);
    quad(eave[3], eave[0], top(A), top(A), tint);
  } else {
    // Gable walls under the verges.
    const g1 = [m1[0], h + rise - 0.06, m1[1]],
      g3 = [m3[0], h + rise - 0.06, m3[1]];
    quad([P[1][0], h, P[1][1]], [P[2][0], h, P[2][1]], g1, g1, look.wall);
    quad([P[3][0], h, P[3][1]], [P[0][0], h, P[0][1]], g3, g3, look.wall);
  }
  segment(A[0], A[1], B[0], B[1], (l) => box(0, h + rise - 0.06, 0, l + 0.1, 0.16, 0.26, 0x3f4144));
}
