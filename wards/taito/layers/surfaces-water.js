// Open water: static two-scale wave normals, a Fresnel mirror, darker water near
// the banks, lotus beds in the southern basin of Shinobazu Pond and a concrete
// embankment along the Taitō bank of the Sumida and Kanda rivers.
const shoreFrame = [3080, 2300, 4300];
// Sum of sines with whole wave numbers, so the sheet tiles. Mostly wind-driven
// in one direction, with shorter cross ripples.
function waveNormalTexture() {
  const S = 256,
    rnd = random(5150),
    waves = [];
  for (let i = 0; i < 30; i++) {
    const a = 0.45 + (rnd() - 0.5) * (i % 3 ? 1.3 : 3),
      k = 2 + rnd() ** 1.7 * 30,
      kx = Math.round(Math.cos(a) * k),
      ky = Math.round(Math.sin(a) * k);
    if (kx || ky) waves.push([kx, ky, 1 / Math.hypot(kx, ky) ** 1.3, rnd() * 2 * PI]);
  }
  const slope = new Float32Array(S * S * 2);
  let sum = 0;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let dx = 0,
        dy = 0;
      for (const [kx, ky, amp, ph] of waves) {
        const c = Math.cos((2 * PI * (kx * x + ky * y)) / S + ph) * amp;
        dx += c * kx;
        dy += c * ky;
      }
      const i = (y * S + x) * 2;
      slope[i] = dx;
      slope[i + 1] = dy;
      sum += dx * dx + dy * dy;
    }
  const scale = 0.22 / Math.sqrt(sum / (S * S)),
    bytes = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const nx = -slope[i * 2] * scale,
      ny = -slope[i * 2 + 1] * scale,
      l = Math.hypot(nx, ny, 1);
    bytes[i * 4] = 127.5 + (127.5 * nx) / l;
    bytes[i * 4 + 1] = 127.5 + (127.5 * ny) / l;
    bytes[i * 4 + 2] = 127.5 + 127.5 / l;
    bytes[i * 4 + 3] = 255;
  }
  return dataTexture(bytes, S);
}
// Open water over the whole ward at 4.2 m a texel, blurred so the value falls
// from 1 in open water to 0.5 at the bank.
function shoreTexture() {
  const S = 1024,
    [ox, oz, span] = shoreFrame,
    k = S / span;
  const canvas = paint(S, S, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, S, S);
    c.fillStyle = '#fff';
    c.beginPath();
    for (const rings of data.water)
      for (const r of rings) {
        c.moveTo((r[0] + ox) * k, (r[1] + oz) * k);
        for (let i = 2; i < r.length; i += 2) c.lineTo((r[i] + ox) * k, (r[i + 1] + oz) * k);
        c.closePath();
      }
    c.fill('evenodd');
  }).image;
  const px = canvas.getContext('2d').getImageData(0, 0, S, S).data;
  let a = new Float32Array(S * S),
    b = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) a[i] = px[i * 4] / 255;
  // Two passes of a separable box blur, radius 3 texels.
  const R = 3;
  for (let pass = 0; pass < 4; pass++) {
    const across = pass % 2 === 0;
    for (let line = 0; line < S; line++) {
      let acc = 0;
      const at = (j) => (across ? line * S + clamp(j, 0, S - 1) : clamp(j, 0, S - 1) * S + line);
      for (let j = -R; j <= R; j++) acc += a[at(j)];
      for (let j = 0; j < S; j++) {
        b[at(j)] = acc / (2 * R + 1);
        acc += a[at(j + R + 1)] - a[at(j - R)];
      }
    }
    [a, b] = [b, a];
  }
  const bytes = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) bytes[i] = 255 * a[i];
  const tex = dataTexture(bytes, S, T.RedFormat);
  tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
  return tex;
}
function prepareWater() {
  surfaceTextures.shore = shoreTexture();
  const water = materials.water;
  water.normalMap = waveNormalTexture();
  water.normalScale.set(0.6, 0.6);
  water.metalness = 0;
  water.roughness = 0.075;
  material('lotus', lotusSheet(), { alphaTest: 0.5 });
  materials.lotus.shadowSide = T.DoubleSide;
}
function waterShader(shader, head) {
  shader.uniforms.shoreMask = { value: surfaceTextures.shore };
  shader.fragmentShader = 'uniform sampler2D shoreMask;\n' + shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
    // Deep water: olive in the pond, grey-green in the rivers.
    diffuseColor.rgb = site.x < -1500. ? vec3(.05, .066, .042) : vec3(.04, .056, .062);`,
    )
    .replace(
      '#include <color_fragment>',
      `${head}
    float waterShore = smoothstep(.5, .93, texture2D(shoreMask, (site.xz + vec2(${shoreFrame[0]}., ${shoreFrame[1]}.)) / ${shoreFrame[2]}.).r);
    diffuseColor.rgb *= mix(.45, 1., waterShore);`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `
    // Ripples on a longer swell; flatter with distance so the far water mirrors.
    vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.;
    vec3 swell = texture2D(normalMap, mat2(.6, -.8, .8, .6) * vNormalMapUv * .23 + .17).xyz * 2. - 1.;
    mapN.xy = (mapN.xy * .8 + swell.xy * .45) * normalScale * mix(1., .4, smoothstep(10., 150., length(vViewPosition)));
    normal = normalize(tbn * mapN);
    // Specular anti-aliasing: where the ripples turn faster than a pixel, widen
    // the highlight instead of letting the moon and lamps sparkle and crawl.
    vec3 rippleDx = dFdx(normal), rippleDy = dFdy(normal);
    roughnessFactor = sqrt(roughnessFactor * roughnessFactor + min(4. * (dot(rippleDx, rippleDx) + dot(rippleDy, rippleDy)), .35));`,
    );
}
// Atlas: two floating pad clusters (top), one raised leaf and one flower
// (bottom). The lotus follows the season (seasonLotus in trees-season.js):
// green from June, browning from September; from late autumn to spring the
// cells hold the dead field instead: rotting pads (top left), a clump of
// broken stalks (top right), a stalk bent over under its dry, folded leaf
// (bottom left) and a seed pod on its stalk (bottom right).
function lotusSeason() {
  return typeof seasonLotus === 'object' ? seasonLotus : { grow: 1, leaf: 1, bloom: 0, brown: 0, dead: 0 };
}
function lotusSheet() {
  const rnd = random(3301),
    season = lotusSeason(),
    // Green turns olive, then tan, as the leaves die back.
    shift = season.brown,
    hueOf = (h) => h + (34 - h) * shift,
    lightOf = (l) => l - 4 * shift;
  const leaf = (c, x, y, r, hue, light, notch) => {
    const n = 40,
      wob = rnd() * 6;
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 * PI,
        rr = r * (1 + 0.04 * Math.sin(a * 5 + wob) + 0.03 * Math.sin(a * 9 + wob * 2)) * (1 - shift * 0.25 * Math.max(0, Math.sin(a * 7 + wob)));
      if (notch && Math.abs(((a - notch + PI) % (2 * PI)) - PI) < 0.09) c.lineTo(x, y);
      else c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `hsl(${hue} 42% ${light + 12}%)`);
    g.addColorStop(0.7, `hsl(${hue} 46% ${light}%)`);
    g.addColorStop(1, `hsl(${hue - 8} 40% ${light - 9}%)`);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = `hsla(${hue} 30% ${light + 22}% / 0.5)`;
    c.lineWidth = 1.2;
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * 2 * PI + 0.2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
      c.stroke();
    }
    c.fillStyle = `hsl(${hue} 30% ${light + 25}%)`;
    c.beginPath();
    c.arc(x, y, r * 0.07, 0, 2 * PI);
    c.fill();
  };
  if (season.dead >= 0.5) return paint(512, 512, (c) => lotusDead(c, rnd));
  return paint(512, 512, (c) => {
    for (const cx of [0, 256]) {
      for (let j = 0; j < 9; j++) {
        const r = 26 + rnd() * 36,
          x = cx + r + rnd() * (256 - 2 * r),
          y = r + rnd() * (256 - 2 * r);
        leaf(c, x, y, r, hueOf(88 + rnd() * 18), lightOf(24 + rnd() * 10), rnd() * 2 * PI);
      }
    }
    // A raised leaf: waxy, blue-green and slightly cupped.
    leaf(c, 128, 384, 120, hueOf(100), lightOf(34), 0);
    const sheen = c.createRadialGradient(108, 364, 4, 128, 384, 120);
    sheen.addColorStop(0, '#e8f2df55');
    sheen.addColorStop(1, '#e8f2df00');
    c.fillStyle = sheen;
    c.fillRect(8, 264, 240, 240);
    // A flower on its stalk, seen from the side; once the petals drop, a seed pod.
    c.fillStyle = shift > 0.5 ? '#5a4a2e' : '#4b5a2b';
    c.fillRect(381, 330, 6, 182);
    if (shift > 0.5) {
      lotusPod(c, 384, 336, 1.1);
      return;
    }
    for (let i = 0; i < 7; i++) {
      const a = ((i - 3) / 3) * 0.95,
        g = c.createLinearGradient(384, 340, 384 + Math.sin(a) * 70, 340 - Math.cos(a) * 90);
      g.addColorStop(0, '#fff4f2');
      g.addColorStop(0.6, '#f6b8c6');
      g.addColorStop(1, '#e0638a');
      c.fillStyle = g;
      c.save();
      c.translate(384, 340);
      c.rotate(a);
      c.beginPath();
      c.ellipse(0, -46, 24 - Math.abs(i - 3) * 2, 50, 0, 0, 2 * PI);
      c.fill();
      c.restore();
    }
  });
}
// A seed pod: an inverted cone with a flat, holed top, dark brown, its
// stalk's top at (x, y).
function lotusPod(c, x, y, k) {
  c.fillStyle = '#3e3022';
  c.beginPath();
  c.moveTo(x - 4 * k, y + 6 * k);
  c.lineTo(x - 30 * k, y - 26 * k);
  c.quadraticCurveTo(x, y - 36 * k, x + 30 * k, y - 26 * k);
  c.lineTo(x + 4 * k, y + 6 * k);
  c.closePath();
  c.fill();
  c.fillStyle = '#5c4a34';
  c.beginPath();
  c.ellipse(x, y - 27 * k, 29 * k, 7 * k, 0, 0, 2 * PI);
  c.fill();
  c.fillStyle = '#1e1812';
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    c.beginPath();
    c.ellipse(x + Math.cos(a) * 17 * k * ((i % 3) / 2 + 0.2), y - 27 * k + Math.sin(a) * 3.6 * k, 3 * k, 1.6 * k, 0, 0, 2 * PI);
    c.fill();
  }
}
// The dead field's cells, drawn tan to dark brown, standing ones rising from
// the foot of their cell (the water line).
function lotusDead(c, rnd) {
  const stalk = (points, w, tone) => {
    c.strokeStyle = tone;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1)) c.lineTo(...p);
    c.stroke();
    // Light down one side of each stalk.
    c.strokeStyle = 'rgba(214,190,150,0.35)';
    c.lineWidth = w * 0.35;
    c.beginPath();
    c.moveTo(points[0][0] - w * 0.2, points[0][1]);
    for (const p of points.slice(1)) c.lineTo(p[0] - w * 0.2, p[1]);
    c.stroke();
  };
  // A dry leaf folded down like a shut umbrella, crumpled, hanging from (x, y).
  const folded = (x, y, len, wide, lean) => {
    const tip = [x + lean * len, y + len];
    for (let k = 0; k < 5; k++) {
      const f = (k - 2) / 2,
        tone = ['#6f5a40', '#8a7252', '#a08660', '#7d664a', '#5e4c36'][k];
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + f * wide * 0.7 + lean * len * 0.4, y + len * 0.45, tip[0] + f * wide * 0.5 + (rnd() - 0.5) * 6, tip[1] - rnd() * 10);
      c.lineTo(tip[0] + (f + 0.5) * wide * 0.45, tip[1] - 4 - rnd() * 12);
      c.closePath();
      c.fill();
    }
    c.strokeStyle = 'rgba(40,30,20,0.5)';
    c.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(tip[0] + ((k - 2.5) / 2.5) * wide * 0.5, tip[1] - 6 - rnd() * 8);
      c.stroke();
    }
  };
  // Top left: rotting pads, flat on the water, dark and broken.
  for (let j = 0; j < 12; j++) {
    const r = 16 + rnd() * 30,
      x = r + rnd() * (256 - 2 * r),
      y = r + rnd() * (256 - 2 * r);
    c.fillStyle = `hsl(${26 + rnd() * 12} ${22 + rnd() * 14}% ${10 + rnd() * 9}%)`;
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * 2 * PI,
        rr = r * (0.55 + 0.45 * Math.abs(Math.sin(a * 3 + j))) * (0.8 + 0.25 * rnd());
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.fill();
  }
  // Top right: a clump of broken stalks, several snapped and folded over.
  for (let j = 0; j < 6; j++) {
    const x = 300 + rnd() * 168,
      h = 120 + rnd() * 120,
      kink = 252 - h * (0.55 + 0.35 * rnd()),
      fall = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 1.6),
      l = 30 + rnd() * 60;
    stalk([[x, 254], [x + (rnd() - 0.5) * 8, kink], [x + Math.sin(fall) * l, kink - Math.cos(fall) * l]], 3.2, ['#6e5c46', '#8a7558', '#5a4a38'][j % 3]);
  }
  // Thin stalks, standing, leaning or snapped, behind what each cell shows.
  const stalks = (x0, x1, n) => {
    for (let j = 0; j < n; j++) {
      const x = x0 + rnd() * (x1 - x0),
        h = 70 + rnd() * 170,
        kink = 510 - h,
        fall = (rnd() - 0.5) * (rnd() < 0.5 ? 4 : 0.8),
        l = 20 + rnd() * 50;
      stalk([[x, 512], [x + (rnd() - 0.5) * 14, kink], [x + Math.sin(fall) * l, kink - Math.cos(fall) * l]], 2.2 + rnd() * 1.4, ['#6e5c46', '#8a7558', '#5a4a38', '#77664e'][j % 4]);
    }
  };
  stalks(12, 244, 7);
  stalks(268, 500, 6);
  // Bottom left: stalks bent over at the top, their dead leaves hanging.
  stalk([[132, 510], [128, 360], [116, 336]], 4.2, '#6a563e');
  folded(114, 334, 92, 52, -0.22);
  stalk([[60, 510], [64, 420], [44, 398]], 3.4, '#7a6448');
  folded(42, 396, 64, 36, 0.15);
  stalk([[196, 510], [190, 300], [214, 286]], 3.4, '#665240');
  folded(214, 286, 70, 40, 0.3);
  // Bottom right: a seed pod held up on its stalk, and a bare one leaning.
  stalk([[384, 510], [382, 400], [386, 338]], 4.6, '#5e4c36');
  lotusPod(c, 386, 340, 0.8);
  stalk([[440, 510], [452, 420], [470, 360]], 3, '#7c6648');
  stalk([[310, 510], [306, 380], [300, 326]], 3.6, '#5e4c36');
  lotusPod(c, 300, 328, 0.6);
}
function lotusBeds() {
  const pond = data.water.find(([outer]) => inside(-2300, 0, outer));
  if (!pond) return;
  const [outer, ...holes] = pond,
    rnd = random(1907),
    season = lotusSeason(),
    open = (x, z) => inside(x, z, outer) && !holes.some((h) => inside(x, z, h));
  const tints = [0xffffff, 0xe9f2da, 0xf6ffe8, 0xd8e6c6, 0xfff6dc];
  // The dead field thins towards spring as the stalks rot and fall.
  const dead = season.dead >= 0.5,
    keep = dead ? (typeof seasonDate === 'object' && seasonDate.doy < 180 ? 0.55 : 1) : 1,
    flowers = 0.04 + 0.07 * season.bloom;
  for (let n = 0; n < 15000; n++) {
    const x = -2470 + rnd() * 290,
      z = -112 + rnd() * 222,
      edge = -92 + 14 * Math.sin(x * 0.05) + 8 * Math.sin(x * 0.13 + 1);
    if (z < edge + rnd() * 10 || !open(x, z) || !open(x + 3, z + 1) || !open(x - 3, z - 1)) continue;
    const kind = rnd(),
      tint = tints[Math.floor(rnd() * tints.length)];
    if (dead) {
      if (rnd() > keep) continue;
      at(x, z, rnd() * 2 * PI, () => {
        if (kind < 0.24) {
          const s = 0.9 + rnd() * 1.3;
          quad(pos(-s / 2, 0.015, s / 2), pos(s / 2, 0.015, s / 2), pos(s / 2, 0.015, -s / 2), pos(-s / 2, 0.015, -s / 2), tint, 'lotus', 0.5, 0.5, 0, 0.5);
          return;
        }
        // Standing remains: a crossed pair, a cell each.
        const [ox, oy, h] = kind < 0.62 ? [0, 0, 0.8 + rnd() * 0.9] : kind < 0.86 ? [0.5, 0.5, 0.7 + rnd() * 0.8] : [0.5, 0, 0.9 + rnd() * 0.7],
          w = h * (0.8 + 0.3 * rnd()),
          flip = rnd() < 0.5;
        for (const a of [0, PI / 2])
          at(0, 0, a, () =>
            flip
              ? quad(pos(w / 2, -0.04, 0), pos(-w / 2, -0.04, 0), pos(-w / 2, h, 0), pos(w / 2, h, 0), tint, 'lotus', 0.5, 0.5, ox, oy)
              : quad(pos(-w / 2, -0.04, 0), pos(w / 2, -0.04, 0), pos(w / 2, h, 0), pos(-w / 2, h, 0), tint, 'lotus', 0.5, 0.5, ox, oy),
          );
      });
      continue;
    }
    // Young pads first float; the raised leaves stand up as summer comes.
    at(x, z, rnd() * 2 * PI, () => {
      if (kind < 0.5 + 0.46 * (1 - season.grow)) {
        const s = 1.5 + rnd() * 1.7,
          y = 0.02 + rnd() * 0.05,
          ox = rnd() < 0.5 ? 0 : 0.5;
        quad(pos(-s / 2, y, s / 2), pos(s / 2, y, s / 2), pos(s / 2, y, -s / 2), pos(-s / 2, y, -s / 2), tint, 'lotus', 0.5, 0.5, ox, 0.5);
      } else if (kind < 1 - flowers) {
        const s = 0.55 + rnd() * 0.75,
          h = 0.3 + rnd() * 1.05,
          tilt = (rnd() - 0.5) * 0.9,
          t = (Math.sin(tilt) * s) / 2,
          q = (Math.cos(tilt) * s) / 2;
        quad(pos(-s / 2, h - t, q), pos(s / 2, h - t, q), pos(s / 2, h + t, -q), pos(-s / 2, h + t, -q), tint, 'lotus', 0.5, 0.5, 0, 0);
        wall(0, 0, 0, 0.035, h, season.brown > 0.5 ? 0x6a5a3a : 0x55663a);
      } else {
        const h = 0.9 + rnd() * 0.6;
        for (const a of [0, PI / 2])
          at(0, 0, a, () => quad(pos(-0.3, 0, 0), pos(0.3, 0, 0), pos(0.3, h, 0), pos(-0.3, h, 0), white, 'lotus', 0.5, 0.5, 0.5, 0));
      }
    });
  }
}
// A concrete river wall with a stone coping and a dark tide line, wherever the
// bank of a large river borders the ward, and a paved apron behind it.
function riverWall() {
  for (const [outer] of data.water) {
    const xs = outer.filter((_, i) => !(i % 2));
    if (Math.max(...xs) - Math.min(...xs) < 1500) continue;
    edges(
      outer,
      (a, b, c, d) => {
        const len = Math.hypot(c - a, d - b);
        if (len < 0.5) return;
        const nx = -(d - b) / len,
          nz = (c - a) / len,
          mx = (a + c) / 2,
          mz = (b + d) / 2,
          side = inside(mx + nx * 2, mz + nz * 2, outer) ? -1 : 1;
        if (!inside(mx + side * nx * 4, mz + side * nz * 4, data.border)) return;
        segment(a, b, c, d, (l) => {
          box(0, -0.45, side * 0.32, l + 0.64, 1.17, 0.64, 0x8a8881);
          box(0, 0.72, side * 0.35, l + 0.7, 0.1, 0.78, 0xbeb8ac);
          wall(0, -0.05, -side * 0.012, l + 0.6, 0.38, 0x505655);
          floor(0, -0.03, side * 2.5, l, 3.6, 0xc7c1b9, 'paving', 4.9);
        });
      },
      true,
    );
  }
}
function waterEdges() {
  combine(() => {
    lotusBeds();
    riverWall();
  });
}
