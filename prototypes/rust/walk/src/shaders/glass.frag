const float WINDOW = 14.;

// What a passer-by sees behind the pane. `x` is in metres from the window's
// lower left corner, `d` the way the eye looks in. Gives the colour of
// curtains and walls, and in `lamp` how strongly the room's light shows.
float hash(float a) { return fract(sin(a * 91.345) * 47453.5453); }

vec3 cloth(float seed) {
  float k = hash(seed + 3.);
  return k < .28 ? vec3(.56, .49, .38) : k < .5 ? vec3(.30, .36, .42) : k < .68 ? vec3(.60, .57, .49) : k < .84 ? vec3(.36, .38, .28) : vec3(.42, .26, .22);
}

vec3 inside(vec2 x, vec3 d, vec2 size, float seed, float deep, float margin, float sill, out float lamp, out float day) {
  vec3 lo = vec3(-margin, -sill, -deep), hi = vec3(size.x + margin, size.y + .34, 0.);
  vec3 p = vec3(x, 0.);
  vec3 t = max((lo - p) / d, (hi - p) / d);
  t.z = (lo.z - p.z) / d.z;
  float k = min(t.x, min(t.y, t.z));
  vec3 q = p + d * k;
  float s = hash(seed);
  vec3 wall = mix(vec3(.62, .57, .49), vec3(.66, .66, .63), s);
  vec3 c = wall;
  float mid = lo.x + (hi.x - lo.x) * (.35 + .3 * s);
  vec3 bulb = vec3(mid, hi.y, -deep * .45);
  float glare = 0.;
  if (k == t.y) {
    if (d.y > 0.) {
      c = vec3(.74, .73, .70);
      float r = length(q.xz - bulb.xz);
      glare = smoothstep(.33, .28, r) * 9.;
    } else c = vec3(.30, .19, .11) * (.85 + .15 * step(.5, fract(q.x * 6.)));
  } else if (k == t.z) {
    // A shelf or a door against the back wall, and a picture.
    float a = (q.x - lo.x) / (hi.x - lo.x), h = q.y + sill;
    if (a > .08 + .1 * s && a < .34 + .1 * s && h < 1.75) {
      vec2 g = fract(vec2(a * 14., h * 2.6));
      c = mix(vec3(.24, .15, .09), mix(vec3(.5, .3, .2), vec3(.25, .33, .4), hash(floor(a * 60.) + floor(h * 2.6) * 7.)), step(.1, g.y) * step(g.y, .8));
    } else if (a > .62 && a < .82 && h > 1.25 && h < 1.8) c = mix(vec3(.2, .3, .36), vec3(.6, .5, .34), s);
  }
  float r = length((q - bulb) * vec3(1., 1.15, 1.));
  lamp = 1.9 / (.8 + r * r * .55) + glare;
  day = .55 * exp(q.z * .55) + .03;
  return c;
}

vec3 room(vec2 x, vec3 d, vec2 size, uint kind, float seed, out float lamp, out float day) {
  float ph = seed * 6.283;
  // The ceiling light makes the upper middle of a curtain brightest.
  vec2 off = (x - vec2(size.x * (.38 + .24 * hash(seed)), size.y * .94)) / vec2(1.25, 1.1);
  float pool = .52 + .95 * exp(-dot(off, off));
  float edge = min(x.x, size.x - x.x);
  day = 1.;
  if (kind == 1u || (kind != 4u && kind != 5u && kind != 6u && kind != 3u && edge < min(size.x * .15, .34))) {
    // Heavy curtains, drawn or gathered at the sides.
    float tight = kind == 1u ? 23. : 52.;
    float f = sin(x.x * tight + ph + 1.3 * sin(x.x * 5.3 + ph) + .15 * sin(x.y * 1.7));
    float fade = clamp(1. - fwidth(x.x) * tight * .5, 0., 1.);
    float s = mix(.72, .70 + .30 * f, fade);
    lamp = pool * .62 * mix(.8, .75 + .35 * f, fade);
    if (kind == 1u) lamp += 3.2 * smoothstep(.016, .004, abs(x.x - size.x * .5 - .03 * sin(x.y * 2. + ph)));
    return cloth(seed) * s;
  }
  if (kind == 0u) {
    // Lace: pale, fine folds.
    float f = sin(x.x * 41. + ph + 1.8 * sin(x.x * 6.7 + ph)) * .6 + .4 * sin(x.x * 87. + ph * 2.);
    float fade = clamp(1. - fwidth(x.x) * 30., 0., 1.);
    f *= fade;
    lamp = pool * (.92 + .15 * f);
    return vec3(.62, .61, .58) * (.84 + .16 * f);
  }
  if (kind == 3u) {
    float drop = hash(seed + 7.) < .3 ? size.y * .42 : .03;
    if (x.y > drop) {
      float s = fract(x.y / .025);
      float fade = clamp(1. - fwidth(x.y / .025) * 1.2, 0., 1.);
      float slat = mix(.8, smoothstep(0., .25, s) * (1. - .45 * s), fade);
      lamp = pool * mix(.62, .35 + .55 * (1. - slat), fade);
      return vec3(.60, .60, .57) * slat * (x.y < drop + .03 ? .7 : 1.);
    }
    return inside(x, d, size, seed, 5.5, 2.2, .9, lamp, day);
  }
  if (kind == 4u) {
    float g = texture(uWeather, x * 2.1 + seed).g;
    lamp = (pool * .72 + .14) * (.88 + .24 * g);
    return vec3(.50, .53, .52) * (.92 + .16 * g);
  }
  if (kind == 5u) {
    // Paper screens: two sliding frames with a light lattice.
    float half_ = size.x * .5, u = mod(x.x, half_);
    float rim = min(min(u, half_ - u), min(x.y, size.y - x.y));
    vec2 cell = vec2(half_ / floor(half_ / .20 + .5), size.y / floor(size.y / .24 + .5));
    vec2 g = abs(mod(vec2(u, x.y) + cell * .5, cell) - cell * .5);
    vec2 w = max(fwidth(x), vec2(.001));
    float bar = max(smoothstep(.0045 + w.x, .0045 - w.x * .2, g.x), smoothstep(.0045 + w.y, .0045 - w.y * .2, g.y));
    bar = max(bar, smoothstep(.034 + w.x, .034, rim));
    lamp = pool * mix(.80, .10, bar);
    return mix(vec3(.70, .67, .59), vec3(.27, .16, .09), bar);
  }
  if (kind == 6u) return inside(x, d, size, seed, 5.8, 1.4, .02, lamp, day);
  return inside(x, d, size, seed, 3.3, .9, .85, lamp, day);
}

void main() {
  vec2 size = vec2(vMat.y, vMat.z) * .05;
  float seed = float(vMat.w) / 255.;
  vec3 n = normalize(vNormal), t = normalize(vTangent);
  vec3 v = normalize(uEye.xyz - vPos);
  vec3 d = vec3(-dot(v, t), -v.y, -max(dot(v, n), .02));
  vec3 light = texture(uLight, vLight).rgb;
  float sun = texture(uShadow, vLight).r * uSun.w;
  float lamp, day;
  vec3 c = room(vUv, d, size, vMat.x, seed, lamp, day);
  vec3 falls = light + uSunLight.rgb * (sun * max(dot(n, uSun.xyz), 0.));
  vec3 seen = c / PI * falls * (.74 * day);
  // A camera would burn lit windows out. The eye still makes out the curtains.
  seen += c * vTint.rgb * (vTint.a * vTint.a * WINDOW * lamp * uSunLight.w * .85);

#ifdef PLAIN
  float nv = max(dot(n, v), 0.);
  float f = .04 + .96 * pow(1. - nv, 5.);
  f = 2. * f / (1. + f);
  // What stands around a pane is about as bright as the light it gets.
  finish(mix(seen, light / PI, f));
#else
  // Float glass is never quite flat: every pane bends its reflection a little.
  vec2 swell = vec2(texture(uWeather, vUv * .31 + seed * 7.).a, texture(uWeather, vUv.yx * .27 + seed * 3.).a) - .5;
  vec2 tip = vec2(hash(seed * 255. + floor(vUv.x / max(size.x * .5, .4))), hash(seed * 131. + 2.)) - .5;
  vec3 ns = normalize(n + t * (swell.x * .009 + tip.x * .006) + vec3(0., swell.y * .007 + tip.y * .005, 0.));
  float nv = max(dot(ns, v), 0.);
  float f = .04 + .96 * pow(1. - nv, 5.);
  f = 2. * f / (1. + f);
  float film = texture(uWeather, vPos.zy * .6 + vPos.x).r;
  bool milky = vMat.x == 4u;
  vec3 sky = around(vPos, reflect(-v, ns), milky ? .30 : .015 + .05 * film);
  float here = lum(light) / max(lum(around(vPos, n, 1.)) * PI, 1e-3);
  sky *= clamp(here * 1.15, .12, 1.);
  c = seen * (1. - f) + sky * f;
  c += uSunLight.rgb * (sun * min(shine(ns, v, uSun.xyz, milky ? .38 : .10, .04, 0.) * 1.8, 60.));
  // Dust on the pane catches the light.
  c += falls * (.0045 * film);
  finish(c);
#endif
}
