uniform sampler2D uRoad;
uniform sampler2D uMirror;
uniform vec4 uRoadMap;   // corner and size of the painted map

// Where the picture in the wet road shows a point of the street.
vec2 mirrored(vec3 p) {
  vec4 q = uGlass * vec4(p.x, -p.y, p.z, 1.);
  return q.xy / max(q.w, .01) * .5 + .5;
}

void main() {
  vec2 p = vPos.xz;
  vec4 road = texture(uRoad, (p - uRoadMap.xy) / uRoadMap.zw);
  vec2 far = abs((p - uRoadMap.xy) / uRoadMap.zw - .5);
  if (far.x > .5 || far.y > .5) road = vec4(0., 0., .5, .42);
  vec4 slow = texture(uWeather, p / 9.3), quick = texture(uWeather, p.yx / 2.7 + .37), fine = texture(uWeather, p / .83);

  // The same stones twice, turned and shifted, so the repeat never shows.
  vec2 a = vec2(p.x, -p.y) / 1.2, b = vec2(p.x * .8 + p.y * .6, p.x * .6 - p.y * .8) / 1.2 + .43;
  float pick = smoothstep(.42, .58, texture(uWeather, p / 3.3).g + (fine.r - .5) * .3);
  vec4 skin = mix(texture(uAlbedo, vec3(a, 0.)), texture(uAlbedo, vec3(b, 0.)), pick);
  vec4 ra = texture(uRelief, vec3(a, 0.)), rb = texture(uRelief, vec3(b, 0.));
  vec2 ba = (ra.xy * 2. - 1.) * vec2(1., -1.);
  vec2 bb = rb.xy * 2. - 1.;
  bb = vec2(bb.x * .8 + bb.y * .6, bb.x * .6 - bb.y * .8);
  vec2 bump = mix(ba, bb, pick);
  float stone = mix(ra.w, rb.w, pick), hollow = mix(ra.z, rb.z, pick);

  vec3 albedo = skin.rgb * (1.12 + (slow.r - .5) * .7 + (quick.r - .5) * .25);
  float fresh = smoothstep(.56, .66, road.b);
  albedo = mix(albedo, mix(albedo, vec3(.032, .033, .035), .45), fresh);
  bump *= 1. - .3 * fresh;

  float crack = smoothstep(.74, .93, road.g + (fine.g - .5) * .5);
  albedo *= 1. - .72 * crack;

  // Paint sits in the hollows longest and wears off the stones.
  float line = (road.r - .5) * .5 + (fine.r - .5) * .018;
  float worn = smoothstep(.40, .74, quick.g * .55 + slow.g * .35 + stone * .22 - crack * .2);
  float paint = smoothstep(-.003, .004, line) * (1. - worn * .82) * (1. - crack);
  albedo = mix(albedo, vec3(.60, .59, .56) * (.82 + .3 * quick.r), paint);
  bump *= 1. - .45 * paint;

  // Water: damp nearly everywhere, standing where the road sits low.
  float level = (slow.r - .5) * 1.25 + (quick.g - .5) * .42 + (road.a - .42) * .62 - (1. - uSize.w) * .3;
  float pool = smoothstep(.0, .085, level - .115 - stone * .10 + crack * .05);
  float damp = smoothstep(-.34, .06, level + (fine.r - .5) * .12);
  albedo *= mix(1., .46, damp);
  bump *= mix(1., .42, damp) * (1. - pool);

  vec3 n = vec3(0., 1., 0.);
  vec3 light = texture(uLight, vLight).rgb;
  vec4 lean = texture(uLean, vLight);
  float sun = texture(uShadow, vLight).r * uSun.w;
  float up = sqrt(max(1. - dot(bump, bump), .05));
  vec3 ns = vec3(bump.x, up, bump.y);
  // The road patch runs its tangent along +x and its other axis along -z.
  vec2 pull = (lean.xy * 2. - 1.) * 2. * vec2(1., -1.);
  float turn = clamp(up + dot(pull, bump), .15, 2.4);
  hollow = mix(hollow, 1., pool);

#ifdef PLAIN
  finish(albedo / PI * (light + uSunLight.rgb * (sun * max(uSun.y, 0.))) + uSky.rgb * (.05 * damp));
#else
  vec3 v = normalize(uEye.xyz - vPos);
  float nl = max(dot(ns, uSun.xyz), 0.);
  vec3 c = albedo / PI * (light * turn * hollow + uSunLight.rgb * (sun * nl)) * (1. - .5 * pool);

  float wide = blurred(ns) * (1. - pool);
  float rough = mix(mix(.86, .40, damp), .02, pool);
  float away = distance(vPos, uEye.xyz);
  float reach = max(textureLod(uMirror, mirrored(vPos), 3.).a - away, .4);

  // Rays scatter off the damp stones; a handful of them give the long,
  // smeared streaks that lights leave on a wet road.
  vec3 sum = vec3(0.);
  float alpha = rough * rough;
  float spin = grain(gl_FragCoord.xy), turned = grain(gl_FragCoord.yx + 37.);
  int rays = pool > .98 ? 1 : 6;
  vec2 ripple = (vec2(texture(uWeather, p * .9).a, texture(uWeather, p.yx * .8 + .5).a) - .5) * .012 * pool;
  // One sample stands for this much of the mirror picture.
  float lod = log2(1. + alpha * reach / (away + reach) * float(textureSize(uMirror, 0).y) * .5);
  for (int i = 0; i < rays; i++) {
    float u = (float(i) + fract(spin + .618 * float(i))) / float(rays);
    float w = (turned + .754877 * float(i)) * 2. * PI;
    float k = alpha * sqrt(u / (1.02 - u)) * .85;
    vec3 h = normalize(vec3(bump.x * .5 + ripple.x + k * cos(w), 1., bump.y * .5 + ripple.y + k * sin(w)));
    vec3 r = reflect(-v, h);
    r.y = max(abs(r.y), .015);
    vec2 s = mirrored(vPos + r * reach);
    float f = .02 + .98 * pow(1. - clamp(dot(v, h), 0., 1.), 5.);
    sum += textureLod(uMirror, clamp(s, .002, .998), min(lod, 5.)).rgb * f;
  }
  sum /= float(rays);
  // Dry patches scatter so widely that only the wet share looks like a mirror.
  float share = mix(.10, 1., max(damp * .72, pool));
  c += sum * share * mix(hollow, 1., .5);
  c += uSunLight.rgb * (sun * min(shine(ns, v, uSun.xyz, mix(rough, .07, pool), .02, wide), 40.));
  vec3 from = normalize(vec3(pull.x, 1., pull.y));
  c += light * (shine(ns, v, from, max(rough, .30), .02, wide + .02) * clamp(length(pull) * .5, 0., 1.) * .5 * damp);
  finish(c);
#endif
}
