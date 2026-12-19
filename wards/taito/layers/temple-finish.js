// The temple's own finishes: Kaminarimon, Nakamise's stalls and ends,
// Hōzōmon, the main hall, the pagoda, the water pavilion and the stone
// lanterns. Their batches are built with the street's finishes (finishes in
// materials.js picks one by tint) and then take these in their place
// (templeFinish()), one for one, so no draw is added. All of them share one
// program, which reads which finish it draws from a uniform (templeKind), as
// the floodlit finishes do (hozomon.js): the vermilion lacquer as a worn
// coat with a sheen, chalky where the sun reaches and dusty on the tops,
// grimy where hands, feet and splashes reach; timber with its grain; trowelled
// plaster with hairline cracks; glazed tiles that vary tile by tile with
// lichen on the north slopes; gilt and dark bronze with tarnish and
// verdigris; stone with lichen and a damp foot. Every pattern is read from a
// mipmapped noise sheet in world metres, so each fades to its mean tone as
// its pixel grows and nothing shimmers far off. The big paper lanterns show
// their bamboo ribs in the light by day and darker through the glow at night
// (templeLanterns()).
const templeKinds = ['lacquer', 'joinery', 'plaster', 'kawara', 'brass', 'iron', 'oxide', 'stone', 'door', 'patina', 'bronze'],
  templeSwap = new Map(),
  templeState = { noise: null };

// Tileable value noise in four channels (fBm of 4, 8, 4 and 16 cells), with
// mipmaps: R and B broad blotches, G medium, A fine.
function templeNoiseTexture() {
  const S = 256,
    out = new Uint8Array(S * S * 4);
  const layer = (seed, base, octaves, k) => {
    const rnd = random(seed),
      acc = new Float32Array(S * S);
    let amp = 1,
      total = 0;
    for (let o = 0, cells = base; o < octaves; o++, cells *= 2, amp *= 0.52) {
      const lat = new Float32Array(cells * cells);
      for (let i = 0; i < lat.length; i++) lat[i] = rnd();
      for (let y = 0; y < S; y++) {
        const fy = (y * cells) / S,
          y0 = Math.floor(fy),
          ty = fy - y0,
          sy = ty * ty * (3 - 2 * ty),
          r0 = (y0 % cells) * cells,
          r1 = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < S; x++) {
          const fx = (x * cells) / S,
            x0 = Math.floor(fx),
            tx = fx - x0,
            sx = tx * tx * (3 - 2 * tx),
            c0 = x0 % cells,
            c1 = (x0 + 1) % cells,
            a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx,
            b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
          acc[y * S + x] += amp * (a + (b - a) * sy);
        }
      }
      total += amp;
    }
    for (let i = 0; i < S * S; i++) out[i * 4 + k] = 255 * clamp(0.5 + (acc[i] / total - 0.5) * 2.2, 0, 1);
  };
  layer(3101, 4, 5, 0);
  layer(3203, 8, 5, 1);
  layer(3307, 4, 6, 2);
  layer(3409, 16, 4, 3);
  const tex = new T.DataTexture(out, S, S, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  // Plain trilinear: the patterns are soft, and the streaks' stretched
  // reads would multiply the samples of anisotropic filtering.
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  return tex;
}

// Strokes on a tiling canvas: each is drawn again across the edges it crosses.
function templeWrap(c, w, h, x, y, reach, draw) {
  for (const dx of [-w, 0, w])
    for (const dy of [-h, 0, h])
      if (x + dx > -reach && x + dx < w + reach && y + dy > -reach && y + dy < h + reach) draw(x + dx, y + dy);
}

// Lime plaster, 3.3 m a repeat: broad trowel sweeps a shade lighter or
// darker, a few fine hairline cracks that branch, and specks of grit.
function templePlasterMap() {
  const rnd = random(4421);
  return paint(512, 512, (c, w, h) => {
    c.fillStyle = '#ebe5d9';
    c.fillRect(0, 0, w, h);
    c.lineCap = 'round';
    for (let i = 0; i < 300; i++) {
      const x = rnd() * w,
        y = rnd() * h,
        r = 24 + rnd() * 70,
        a = rnd() * PI * 2,
        span = 0.5 + rnd() * 1.1;
      c.strokeStyle = rnd() < 0.55 ? 'rgba(255,253,246,0.12)' : 'rgba(150,136,116,0.045)';
      c.lineWidth = 5 + rnd() * 20;
      templeWrap(c, w, h, x, y, r + 20, (u, v) => {
        c.beginPath();
        c.arc(u, v, r, a, a + span);
        c.stroke();
      });
    }
    // Hairline cracks: short wandering runs.
    for (let i = 0; i < 9; i++) {
      let x = rnd() * w,
        y = rnd() * h,
        a = rnd() * PI * 2;
      const path = [[x, y]];
      for (let s = 0; s < 8 + rnd() * 12; s++) {
        a += (rnd() - 0.5) * 1.1;
        x += Math.cos(a) * 4;
        y += Math.sin(a) * 4;
        path.push([x, y]);
      }
      const [x0, y0] = path[0];
      templeWrap(c, w, h, x0, y0, 180, (u, v) => {
        c.beginPath();
        for (const [k, [px, py]] of path.entries()) (k ? c.lineTo : c.moveTo).call(c, px - x0 + u, py - y0 + v);
        c.strokeStyle = 'rgba(90,78,64,0.28)';
        c.lineWidth = 0.8;
        c.stroke();
      });
    }
    for (let i = 0; i < 2500; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(80,70,60,0.18)' : 'rgba(255,255,255,0.25)';
      c.fillRect(rnd() * w, rnd() * h, 1, 1);
    }
  });
}

// Tarnish for the gilt and the dark bronze, 1.2 to 1.6 m a repeat: soft
// darker clouds, fine scratches along the work and dark pits.
function templeMetalMap() {
  const rnd = random(5813);
  return paint(256, 256, (c, w, h) => {
    c.fillStyle = '#f4f1ea';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * w,
        y = rnd() * h,
        r = 8 + rnd() * 38;
      templeWrap(c, w, h, x, y, r, (u, v) => {
        const g = c.createRadialGradient(u, v, 0, u, v, r);
        g.addColorStop(0, 'rgba(92,70,44,' + (0.08 + rnd() * 0.16) + ')');
        g.addColorStop(1, 'rgba(92,70,44,0)');
        c.fillStyle = g;
        c.fillRect(u - r, v - r, 2 * r, 2 * r);
      });
    }
    for (let i = 0; i < 260; i++) {
      c.fillStyle = 'rgba(255,255,255,' + 0.12 * rnd() + ')';
      c.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 26, 1);
    }
    for (let i = 0; i < 900; i++) {
      c.fillStyle = 'rgba(40,30,20,' + 0.35 * rnd() + ')';
      c.fillRect(rnd() * w, rnd() * h, 1, 1);
    }
  });
}

// The finish shader: templeKind is the index of the finish in templeKinds.
// After the maps and before the light: the colour, roughness, metalness
// and normal of the point.
const templeGlsl = `
  {
    int tKind = int(templeKind + .5);
    vec3 tN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    float tUp = tN.y;
    // Along the face round the corners of a wall, so the pattern runs on
    // without a seam; across the ground plane on the tops.
    float tH = dot(site.xz, vec2(.83, .56));
    vec2 tQ = abs(tUp) > .72 ? site.xz : vec2(tH, site.y);
    // Two reads serve the finishes: blotches of 2.3 m (r, b), 1.1 m (g)
    // and 0.6 m (a), and, but on timber, streaks that run down the walls
    // from the ledges.
    vec4 tNz = texture(templeNoise, tQ * .11);
    float tStreak = .5;
    if (tKind != 1) tStreak = texture(templeNoise, vec2(tQ.x * 1.6, tQ.y * .11) + .57).b;
    float tFoot = 1. - smoothstep(.1, 1.9, site.y);
    float tSun = clamp(dot(tN, vec3(0., .5, .87)), 0., 1.);
    float tDown = smoothstep(.2, .8, -tUp);
    float tTop = smoothstep(.55, .92, tUp);
    vec3 tCol = diffuseColor.rgb;
    float tLum = dot(tCol, vec3(.3, .59, .11));
    if (tKind == 0 || tKind == 8 || tKind == 6) {
      // Lacquered or painted: batches differ a little in hue and depth.
      tCol *= mix(vec3(1.07, .95, .93), vec3(.92, 1.02, 1.05), tNz.r) * (.9 + .2 * tNz.g);
      // Chalky where the sun reaches, most on the open faces: paler and a
      // little more orange, never in hard patches.
      float chalk = tSun * (.3 + .7 * smoothstep(.15, .95, tNz.b * .6 + tNz.g * .4 + .2 * tStreak)) * .2;
      tCol = mix(tCol, tCol * vec3(1.25, 1.18, 1.1) + vec3(.035, .02, .012), chalk);
      // Grime from hands, feet and splashes, and dirt washed down in streaks.
      float grime = tFoot * (.4 + .6 * tNz.a) + .4 * smoothstep(.56, .86, tStreak) * (1. - tTop);
      tCol *= 1. - .42 * clamp(grime, 0., 1.);
      // Undersides keep the deep, fresh colour; tops collect dust.
      float dust = tTop * (.45 + .55 * tNz.a);
      tCol = mix(tCol, vec3(.34, .31, .27), dust * .5);
      tCol *= 1. - .12 * tDown;
      // The coat's sheen breaks along the brush strokes.
      roughnessFactor = clamp(roughnessFactor * (.62 + .5 * tNz.g + .3 * tStreak) + .4 * chalk + .45 * dust + .2 * grime, .16, .95);
    } else if (tKind == 1) {
      // Timber: each member a little darker or redder, dust on the tops,
      // greyed where the weather reaches the faces in the sun.
      tCol *= mix(vec3(1.1, .98, .9), vec3(.86, .88, .9), tNz.b) * (.85 + .3 * tNz.g);
      tCol = mix(tCol, vec3(tLum * 1.2), .3 * tSun * tNz.r);
      tCol *= 1. - .35 * tFoot * tNz.a;
      tCol = mix(tCol, vec3(.3, .27, .23), tTop * .4 * tNz.a);
      roughnessFactor = clamp(roughnessFactor + .25 * tTop + .15 * (tNz.g - .5), .3, .95);
    } else if (tKind == 2) {
      // Plaster: dirt washed down from the ledges, grey at the foot.
      float washed = smoothstep(.5, .85, tStreak) * (.5 + .5 * tNz.g);
      tCol *= (.93 + .1 * tNz.r) * (1. - .2 * washed) * (1. - .25 * tFoot);
      tCol = mix(tCol, tCol * vec3(.94, .93, .96), .5 * tDown);
      roughnessFactor = clamp(roughnessFactor + .1 * (tNz.a - .5), .6, 1.);
    } else if (tKind == 3 || (tKind == 5 && vColor.g > .06)) {
      // Glazed roof tiles: the glaze varies tile by tile, lichen and moss
      // grow on the north slopes, the troughs hold dust and rain streaks
      // run down the slope. Tile-sized patterns fade as a tile shrinks
      // below a pixel.
      float tile = texture(templeNoise, site.xz * 1.7 + site.y * .4).a;
      float fade = 1. - smoothstep(.12, .35, length(fwidth(site.xz)) * 1.7);
      float glaze = mix(.5, tile, fade);
      tCol *= mix(vec3(.82, .84, .9), vec3(1.12, 1.08, 1.04), glaze) * (.9 + .2 * tNz.g);
      // Most on the north slopes; a sunny slope keeps only the odd patch.
      float north = smoothstep(-.1, -.7, tN.z);
      float lichen = smoothstep(.5, .78, tNz.b * .7 + tNz.a * .5 + .12 * north) * (.08 + .92 * north);
      tCol = mix(tCol, mix(vec3(.08, .09, .05), vec3(.3, .3, .22), tNz.g), lichen * .45);
      float trough = 1. - smoothstep(.04, .14, tLum);
      tCol = mix(tCol, vec3(.2, .19, .17), trough * .35 * tTop);
      float streak = smoothstep(.45, .8, tStreak);
      tCol *= 1. - .25 * streak;
      roughnessFactor = clamp(mix(.32, .62, 1. - glaze) + .35 * lichen + .1 * streak, .2, .95);
      metalnessFactor = tKind == 5 ? .22 * (1. - lichen) : 0.;
    } else if (tKind == 4) {
      // Gilt: tarnish in broad clouds, verdigris where the gold is worn
      // through to the copper, dust in the recesses of the undersides.
      float tarnish = smoothstep(.35, .8, tNz.b * .6 + tNz.g * .6);
      tCol *= 1. - .45 * tarnish;
      float verd = smoothstep(.66, .8, tNz.a + .25 * tStreak) * (.4 + .6 * tFoot + .5 * tTop);
      tCol = mix(tCol, vec3(.2, .36, .3), clamp(verd, 0., 1.) * .8);
      metalnessFactor *= 1. - .85 * clamp(verd, 0., 1.);
      roughnessFactor = clamp(roughnessFactor + .25 * tarnish + .4 * verd, .2, .9);
    } else if (tKind == 5) {
      // Dark bronze and iron: a brown patina, rust where water runs.
      float rust = smoothstep(.55, .85, tNz.g * .6 + tStreak * .6);
      tCol = mix(tCol * (.85 + .3 * tNz.r), vec3(.12, .065, .035), rust * .5);
      roughnessFactor = clamp(roughnessFactor + .25 * rust + .1 * (tNz.a - .5), .3, .95);
      metalnessFactor *= 1. - .6 * rust;
    } else if (tKind == 7) {
      // Stone: tone from block to block, lichen on the tops and north faces,
      // a damp dark foot and soot washed down the faces.
      tCol *= .88 + .2 * tNz.r;
      float north = smoothstep(.2, -.7, tN.z);
      // Lichen grows in small round colonies, clustered where it is damp
      // and shaded; patches of a few centimetres, faded out with distance.
      vec4 tSmall = texture(templeNoise, tQ * 3.1 + .7);
      float colonies = smoothstep(.6, .78, tSmall.a * .75 + tNz.g * .35 + .12 * north + .08 * tTop);
      tCol = mix(tCol, tCol * vec3(.98, 1.02, .86) + vec3(.035, .04, .02), colonies * .55);
      float dark = smoothstep(.66, .8, tSmall.g * .8 + tNz.b * .3);
      tCol *= 1. - .3 * dark * (.4 + .6 * north);
      float moss = smoothstep(.62, .82, tNz.a + .25 * north) * tFoot;
      tCol = mix(tCol, vec3(.15, .17, .09), moss * .35);
      float damp = 1. - smoothstep(.05, .32 + .25 * tNz.r, site.y);
      tCol *= 1. - .4 * damp;
      tCol *= 1. - .3 * smoothstep(.55, .85, tStreak) * (1. - tTop);
      roughnessFactor = clamp(roughnessFactor - .2 * damp + .05 * colonies, .45, 1.);
    } else if (tKind == 9) {
      // Copper: verdigris thick in streaks, the brown metal where it is thin.
      float bare = smoothstep(.6, .85, tNz.a * .7 + tStreak * .5);
      tCol = mix(tCol * (.85 + .3 * tNz.b), vec3(.2, .12, .06), bare * .7);
      metalnessFactor = mix(metalnessFactor * .5, .7, bare);
      roughnessFactor = clamp(roughnessFactor + .2 * (1. - bare), .3, .9);
    } else if (tKind == 10) {
      // The court's cast metal (temple-grounds.js), told apart by its tint
      // before the picture: grey light (steel) or dark (ash), else bronze.
      vec3 tTint = vColor.rgb;
      float tSat = max(tTint.r, max(tTint.g, tTint.b)) - min(tTint.r, min(tTint.g, tTint.b)),
        tGrey = dot(tTint, vec3(.3, .59, .11));
      if (tSat < .012 && tGrey > .2) {
        // Steel and tin: bright, with fine streaks and a duller top.
        tCol *= .88 + .2 * tNz.a;
        roughnessFactor = clamp(.26 + .3 * tNz.g + .2 * tTop, .18, .7);
        metalnessFactor = .85;
      } else if (tSat < .012) {
        // Ash, grey and powdery, charred in patches, with embers that
        // glow through it after dark.
        float tChar = smoothstep(.55, .8, tNz.a * .7 + tNz.g * .5);
        tCol *= (.7 + .5 * tNz.r) * (1. - .55 * tChar);
        roughnessFactor = 1.;
        metalnessFactor = 0.;
        float tEmber = smoothstep(.72, .9, texture(templeNoise, site.xz * 2.3).a * .7 + tNz.g * .45);
        totalEmissiveRadiance += vec3(1., .3, .06) * tEmber * (.05 + .5 * lampPower);
      } else {
        // Bronze: dark brown under a green-brown bloom, thickest on the
        // tops and down the streaks; burnished bright where hands reach
        // (a band at hand height, and the paler tints of rims and rings).
        // Only the warm tints are bronze that hands reach; greener ones
        // (incense, a weathered roof) just weather.
        float reach = smoothstep(.8, 1.1, site.y) * (1. - smoothstep(1.6, 1.85, site.y)) * (1. - tTop * .5);
        float rubbed = step(tTint.g * 1.15, tTint.r) * clamp(smoothstep(.07, .16, tGrey) + .7 * reach * smoothstep(.35, .75, tNz.a + .25 * tNz.g), 0., 1.);
        float bloom = smoothstep(.4, .78, tNz.b * .5 + tNz.g * .4 + .25 * tTop + .25 * smoothstep(.5, .8, tStreak) + .15 * tDown) * (1. - .9 * rubbed);
        tCol *= .75 + .5 * tNz.r;
        tCol = mix(tCol, mix(vec3(.045, .06, .038), vec3(.12, .15, .09), tNz.a), bloom * .8);
        tCol = mix(tCol, tCol * vec3(1.6, 1.3, .95) + vec3(.025, .014, .004), rubbed * .55);
        tCol = mix(tCol, vec3(.26, .25, .23), tTop * .4 * smoothstep(.45, .8, tNz.a) * (1. - rubbed));
        roughnessFactor = clamp(mix(.62, .3, rubbed) + .3 * bloom, .2, .95);
        metalnessFactor = mix(.4, .85, rubbed) * (1. - .75 * bloom);
      }
    }
    diffuseColor.rgb = tCol;
  }
`;

// Patches the shader of a temple finish: after lightShader's patches.
function templeShader(shader, kind) {
  shader.uniforms.templeNoise = { value: templeState.noise };
  shader.uniforms.templeKind = kind;
  if (shader.fragmentShader.includes('uniform float templeKind;')) return;
  shader.fragmentShader =
    'uniform sampler2D templeNoise;\nuniform float templeKind;\n' +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  // The green paint borrows the lacquer's brushwork, not its red.
  if ( abs( templeKind - 6. ) < .5 ) sampledDiffuseColor.rgb = vec3( dot( sampledDiffuseColor.rgb, vec3( .62, .3, .08 ) ) * 2.1 );
  diffuseColor *= sampledDiffuseColor;
#endif`,
      )
      // The normal map only where the finish has relief of its own.
      .replace('#include <normal_fragment_maps>', 'if ( normalScale.x != 0. ) {\n#include <normal_fragment_maps>\n}')
      .replace('#include <emissivemap_fragment>', templeGlsl + '#include <emissivemap_fragment>');
}

// Makes the temple's finishes, once, from the street's: the same pictures
// and settings with the temple's shader. All share one program.
function templeMaterials() {
  if (templeSwap.size) return;
  templeState.noise = templeNoiseTexture();
  const rough = materials.lacquer.normalMap,
    plaster = templePlasterMap(),
    metal = templeMetalMap();
  for (const map of [plaster, metal]) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
  }
  const settings = {
    lacquer: [materials.lacquer.map, 0.13],
    joinery: [materials.joinery.map, 0.48],
    plaster: [plaster, 0.42],
    kawara: [materials.kawara.map, 0],
    brass: [metal, 0],
    iron: [metal, 0.48],
    oxide: [materials.lacquer.map, 0],
    stone: [materials.stone.map, 0.48],
    door: [materials.door.map, 0],
  };
  for (const [key, [map, normal]] of Object.entries(settings)) templeMaterial(key, map, normal);
  // The carved guardians catch the light in their folds and locks: their
  // painting doubles as a height map.
  for (const key of ['guardian0', 'guardian1']) {
    const m = materials[key];
    if (!m || m.bumpMap) continue;
    m.bumpMap = m.map;
    m.bumpScale = 1.6;
  }
}
function templeMaterial(key, map, normal) {
  const base = materials[key],
    m = templeOwn('temple' + key[0].toUpperCase() + key.slice(1), key, map, normal, base);
  templeSwap.set(base, m);
  return m;
}
// A material of its own on the temple's program, under the name name: the
// finish kind (a key of templeKinds), its picture, the depth of its normal
// map and the roughness and metalness of like. The grounds' bronze and
// drawers are made so (temple-grounds.js), with no street finish to swap.
function templeOwn(name, key, map, normal, like) {
  const kind = { value: templeKinds.indexOf(key) };
  const m = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    map,
    normalMap: materials.lacquer.normalMap,
    normalScale: new T.Vector2(normal, normal),
    roughness: like.roughness,
    metalness: like.metalness,
  });
  materials[name] = m;
  lightShader(m, name);
  const lit = m.onBeforeCompile;
  // Every finish carries the floodlights of Hōzōmon and the main hall, dark
  // (kind 2) unless floodlit() gives it a building's frame and kind, so the
  // floodlit finishes draw with the same program as the rest.
  m.onBeforeCompile = (shader) => {
    lit(shader);
    templeShader(shader, kind);
    if (typeof floodShader === 'function') floodShader(shader, templeFloodFrame, templeFloodNone);
  };
  m.customProgramCacheKey = () => 'temple';
  m.userData.floodlights = typeof floodShader === 'function';
  return m;
}
// The floodlights' uniforms for a finish that is not floodlit.
const templeFloodFrame = { value: new T.Vector4() },
  templeFloodNone = { value: 2 };
// The temple's finishes in place of the street's in a built group.
function templeFinish(group) {
  if (!templeSwap.size) templeMaterials();
  // The water pavilion's copper is made with it (omizuya.js).
  if (materials.patina && !materials.templePatina) templeMaterial('patina', materials.patina.map, 0.24);
  for (const mesh of group.children) {
    const swap = templeSwap.get(mesh.material);
    if (swap) mesh.material = swap;
  }
  return group;
}
// The finishes of a floodlit landmark (floodlit() in hozomon.js): the
// street's and the temple's.
function templeSet(keys) {
  const set = new Set();
  for (const k of keys) {
    const m = materials[k];
    if (!m) continue;
    set.add(m);
    if (templeSwap.has(m)) set.add(templeSwap.get(m));
  }
  return set;
}

// The paper lanterns: the paper bulges between bamboo rings, which catch
// the light as fine bands by day and darken the glow at night. ribs: rings
// over the picture's height (its painted rib lines). A lantern lit as the
// street is (lightShader() in materials.js, key 'street') keeps the street's
// program, which carries the ribs behind a uniform (templeRibsShader); any
// other takes them in a program of its own.
const templeRibCounts = new Map(),
  templeRibsNone = { value: 0 };
function templeLanterns() {
  for (const [key, ribs] of [
    ['lantern雷門', 1024 / 15],
    ['lantern小舟町', 1024 / 15],
    ['lanternBlessing', 512 / 8],
    // The stalls' lanterns along Nakamise share the plain paper.
    ['lanternPaper', 256 / 11],
    ['lanternCrimson', 256 / 11],
    // Glowing pictures lit as the blessing lantern is (not as the street)
    // take its program with the ribs off (0 rings), one program less to
    // build. sharePrograms() calls this again once all of them exist.
    ['signteaNoren', 0],
    ['signteaTag', 0],
    ['signCredits', 0],
  ]) {
    const m = materials[key];
    if (!m || m.userData.templeRibs !== undefined) continue;
    if (!ribs && (m.userData.lit === 'street' || m.customProgramCacheKey !== T.Material.prototype.customProgramCacheKey)) continue;
    m.userData.templeRibs = ribs;
    const count = ribs ? { value: ribs } : templeRibsNone;
    templeRibCounts.set(m, count);
    if (m.userData.lit === 'street') continue;
    const before = m.onBeforeCompile;
    m.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);
      templeRibsShader(shader, m);
    };
    const key0 = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => key0() + '|ribs';
  }
}
// The ribs in a lit shader with a picture: on where the material is a
// lantern (lanternRibs, the rings over the picture's height), else off.
function templeRibsShader(shader, m) {
  shader.uniforms.lanternRibs = templeRibCounts.get(m) || templeRibsNone;
  const f = shader.fragmentShader;
  if (f.includes('uniform float lanternRibs;') || !f.includes('#include <normal_fragment_maps>') || !f.includes('#include <emissivemap_fragment>')) return;
  shader.fragmentShader =
    'uniform float lanternRibs;\n' +
    shader.fragmentShader
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
  // The phase across a strip of paper between two rings, and how much of
  // the bulge a pixel resolves.
  float ribQ = 0., ribFade = 0.;
#ifdef USE_MAP
  if (lanternRibs > 0.) {
    float ribS = vMapUv.y * lanternRibs;
    ribQ = fract(ribS - lanternRibs + .1);
    ribFade = 1. - smoothstep(.2, .55, fwidth(ribS));
    vec3 ribUp = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
    vec3 ribT = normalize(ribUp - normal * dot(ribUp, normal) + 1e-4);
    normal = normalize(normal - ribT * .42 * cos(3.14159 * ribQ) * ribFade);
  }
#endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  // At night the rings show dark against the glow, the paper between them
  // brighter; the mean stays as it was.
  if (lanternRibs > 0.) totalEmissiveRadiance *= mix(1., (.5 + .65 * sin(3.14159 * ribQ)) / .914, ribFade);`,
      );
}

// A round post with smooth normals and its grain running along its length
// (pole() in src/engine.js draws flat facets with the grain across). Its
// quads join a batch of their own that carries normals ('round_' and the
// finish's key, drawn with the finish's material): one draw for each finish
// a building has round posts in. The texture wraps a whole number of times.
function templePole(x, y, z, r, h, tint, n = 24, top = r) {
  const finish = finishSurface(tint),
    [key, shade, scale] = finish || ['plain', tint, 1],
    name = 'round_' + key;
  if (!materials[name]) materials[name] = materials[key];
  const g = buf(name),
    col = color(shade),
    [ox, oz] = world(0, 0),
    turn = (dx, dz) => {
      const [u, v] = world(dx, dz);
      return [u - ox, v - oz];
    },
    slope = (r - top) / h,
    norm = 1 / Math.hypot(1, slope),
    wraps = Math.max(1, Math.round((2 * PI * Math.max(r, top)) / scale)),
    [wx, wz] = world(x, z),
    shift = (wx + wz) * 0.17;
  g.n ||= [];
  const first = g.p.length / 3;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * PI,
      sa = Math.sin(a),
      ca = Math.cos(a),
      [nx, nz] = turn(sa * norm, ca * norm);
    for (const [R, Y] of [[r, y], [top, y + h]]) {
      g.p.push(...pos(x + sa * R, Y, z + ca * R));
      g.n.push(nx, slope * norm, nz);
      g.c.push(col.r, col.g, col.b);
      g.u.push(Y / scale + shift, (i / n) * wraps);
    }
  }
  for (let i = 0; i < n; i++) {
    const b = first + 2 * i;
    g.i.push(b, b + 2, b + 3, b, b + 3, b + 1);
  }
  // The flat top.
  const centre = g.p.length / 3,
    [cx, cy, cz] = pos(x, y + h, z);
  g.p.push(cx, cy, cz);
  g.n.push(0, 1, 0);
  g.c.push(col.r, col.g, col.b);
  g.u.push(0, 0);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * PI;
    g.p.push(...pos(x + Math.sin(a) * top, y + h, z + Math.cos(a) * top));
    g.n.push(0, 1, 0);
    g.c.push(col.r, col.g, col.b);
    g.u.push((Math.sin(a) * top) / scale, (Math.cos(a) * top) / scale);
    if (i) g.i.push(centre, centre + i, centre + i + 1);
  }
}

// A ridge-end tile (onigawara) standing on a ridge at (x, y, z), its face
// turned outward by angle (local +z): an arched slab with a raised border
// round a sunken field, flared shoulders, a pair of horns over the arch and
// a round crest, in the ridge tiles' finish. height and width in metres.
function onigawara(x, y, z, angle, height, width, thick = 0.3, tint = 0x666773) {
  const W = width / 2,
    H = height;
  // The outline in the face, (across, up), round from the bottom left.
  const outline = [[-W, 0], [W, 0], [W * 0.96, H * 0.42], [W * 1.14, H * 0.58], [W * 0.9, H * 0.66]];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * PI;
    outline.push([W * 0.84 * Math.cos(a), H * 0.66 + (H * 0.27) * Math.sin(a)]);
  }
  outline.push([-W * 0.9, H * 0.66], [-W * 1.14, H * 0.58], [-W * 0.96, H * 0.42]);
  const centre = [0, H * 0.46],
    inset = outline.map(([u, v]) => [centre[0] + (u - centre[0]) * 0.8, centre[1] + (v - centre[1]) * 0.8]),
    front = thick / 2,
    sunk = front - 0.035;
  at(x, z, angle, () => {
    const p = ([u, v], d) => pos(u, y + v, d),
      n = outline.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        a = outline[i],
        b = outline[j],
        c = inset[i],
        e = inset[j];
      // Border, the step down to the field, the field, the back and the rim.
      quad(p(a, front), p(b, front), p(e, front), p(c, front), tint);
      quad(p(c, front), p(e, front), p(e, sunk), p(c, sunk), tint);
      quad(p(centre, sunk), p(c, sunk), p(e, sunk), p(e, sunk), tint);
      quad(p(b, -front), p(a, -front), p(centre, -front), p(centre, -front), tint);
      quad(p(b, front), p(a, front), p(a, -front), p(b, -front), tint);
    }
    // Two horns curl up over the arch.
    for (const s of [-1, 1]) {
      const base = [s * W * 0.5, H * 0.86],
        tip = [s * W * 0.78, H * 1.08];
      const q = (u, v) => [u, v];
      quad(p(q(base[0] - 0.08, base[1]), front * 0.7), p(q(base[0] + 0.08, base[1]), front * 0.7),
        p(tip, front * 0.4), p(tip, front * 0.4), tint);
      quad(p(q(base[0] + 0.08, base[1]), -front * 0.7), p(q(base[0] - 0.08, base[1]), -front * 0.7),
        p(tip, -front * 0.4), p(tip, -front * 0.4), tint);
      quad(p(q(base[0] - 0.08, base[1]), -front * 0.7), p(q(base[0] - 0.08, base[1]), front * 0.7),
        p(tip, front * 0.4), p(tip, -front * 0.4), tint);
      quad(p(q(base[0] + 0.08, base[1]), front * 0.7), p(q(base[0] + 0.08, base[1]), -front * 0.7),
        p(tip, -front * 0.4), p(tip, front * 0.4), tint);
    }
    // The crest: a raised disc with a rim, three commas cut in its face.
    const r = W * 0.42,
      ring = (k, R, d) => p([R * Math.cos((k * PI) / 8), centre[1] + R * Math.sin((k * PI) / 8)], d);
    for (let k = 0; k < 16; k++) {
      quad(ring(k, r, sunk), ring(k + 1, r, sunk), ring(k + 1, r, front + 0.02), ring(k, r, front + 0.02), tint);
      quad(ring(k, r, front + 0.02), ring(k + 1, r, front + 0.02), ring(k + 1, r * 0.82, front + 0.02), ring(k, r * 0.82, front + 0.02), tint);
      quad(p(centre, front), ring(k + 1, r * 0.82, front), ring(k, r * 0.82, front), ring(k, r * 0.82, front), tint);
      quad(ring(k, r * 0.82, front), ring(k + 1, r * 0.82, front), ring(k + 1, r * 0.82, front + 0.02), ring(k, r * 0.82, front + 0.02), tint);
    }
    for (let m = 0; m < 3; m++) {
      const a0 = (m * 2 * PI) / 3;
      const comma = (t, w) => {
        const a = a0 + t * 2.2,
          R = r * (0.12 + 0.55 * t);
        return p([R * Math.cos(a) + w * Math.cos(a), centre[1] + R * Math.sin(a) + w * Math.sin(a)], front + 0.03 * (1 - t));
      };
      for (let t = 0; t < 4; t++) {
        const w0 = r * 0.16 * (1 - t / 4),
          w1 = r * 0.16 * (1 - (t + 1) / 4);
        quad(comma(t / 4, -w0), comma((t + 1) / 4, -w1), comma((t + 1) / 4, w1), comma(t / 4, w0), tint);
      }
    }
  });
}
