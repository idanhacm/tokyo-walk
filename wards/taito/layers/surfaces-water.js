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
// Atlas: two floating pad clusters (top), one raised leaf and one flower (bottom).
function lotusSheet() {
  const rnd = random(3301);
  const leaf = (c, x, y, r, hue, light, notch) => {
    const n = 40,
      wob = rnd() * 6;
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 * PI,
        rr = r * (1 + 0.04 * Math.sin(a * 5 + wob) + 0.03 * Math.sin(a * 9 + wob * 2));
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
  return paint(512, 512, (c) => {
    for (const cx of [0, 256]) {
      for (let j = 0; j < 9; j++) {
        const r = 26 + rnd() * 36,
          x = cx + r + rnd() * (256 - 2 * r),
          y = r + rnd() * (256 - 2 * r);
        leaf(c, x, y, r, 88 + rnd() * 18, 24 + rnd() * 10, rnd() * 2 * PI);
      }
    }
    // A raised leaf: waxy, blue-green and slightly cupped.
    leaf(c, 128, 384, 120, 100, 34, 0);
    const sheen = c.createRadialGradient(108, 364, 4, 128, 384, 120);
    sheen.addColorStop(0, '#e8f2df55');
    sheen.addColorStop(1, '#e8f2df00');
    c.fillStyle = sheen;
    c.fillRect(8, 264, 240, 240);
    // A flower on its stalk, seen from the side.
    c.fillStyle = '#4b5a2b';
    c.fillRect(381, 330, 6, 182);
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
function lotusBeds() {
  const pond = data.water.find(([outer]) => inside(-2300, 0, outer));
  if (!pond) return;
  const [outer, ...holes] = pond,
    rnd = random(1907),
    open = (x, z) => inside(x, z, outer) && !holes.some((h) => inside(x, z, h));
  const tints = [0xffffff, 0xe9f2da, 0xf6ffe8, 0xd8e6c6, 0xfff6dc];
  for (let n = 0; n < 15000; n++) {
    const x = -2470 + rnd() * 290,
      z = -112 + rnd() * 222,
      edge = -92 + 14 * Math.sin(x * 0.05) + 8 * Math.sin(x * 0.13 + 1);
    if (z < edge + rnd() * 10 || !open(x, z) || !open(x + 3, z + 1) || !open(x - 3, z - 1)) continue;
    const kind = rnd(),
      tint = tints[Math.floor(rnd() * tints.length)];
    at(x, z, rnd() * 2 * PI, () => {
      if (kind < 0.5) {
        const s = 1.5 + rnd() * 1.7,
          y = 0.02 + rnd() * 0.05,
          ox = rnd() < 0.5 ? 0 : 0.5;
        quad(pos(-s / 2, y, s / 2), pos(s / 2, y, s / 2), pos(s / 2, y, -s / 2), pos(-s / 2, y, -s / 2), tint, 'lotus', 0.5, 0.5, ox, 0.5);
      } else if (kind < 0.96) {
        const s = 0.55 + rnd() * 0.75,
          h = 0.3 + rnd() * 1.05,
          tilt = (rnd() - 0.5) * 0.9,
          t = (Math.sin(tilt) * s) / 2,
          q = (Math.cos(tilt) * s) / 2;
        quad(pos(-s / 2, h - t, q), pos(s / 2, h - t, q), pos(s / 2, h + t, -q), pos(-s / 2, h + t, -q), tint, 'lotus', 0.5, 0.5, 0, 0);
        wall(0, 0, 0, 0.035, h, 0x55663a);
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
