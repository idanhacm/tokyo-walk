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
  // A smear mixes near and far things, so it takes their middling distance.
  float reach = max(textureLod(uMirror, mirrored(vPos), mix(4.7, 2.5, pool)).a - away, .4);

  // Seen at a slant, a rough wet surface smears what it mirrors up and down
  // far more than sideways. The smear is cut into shares that catch the same
  // amount of light, and the texture unit averages the picture along each one:
  // long streaks, with no noise to boil while you walk.
  vec3 sum = vec3(0.);
  float alpha = rough * rough;
  vec2 along = v.xz / max(length(v.xz), 1e-3);
  vec2 ripple = (vec2(texture(uWeather, p * .9).a, texture(uWeather, p.yx * .8 + .5).a) - .5) * .012 * pool;
  vec2 rest = bump * .42 + ripple;
  vec3 r = reflect(-v, normalize(vec3(rest.x, 1., rest.y)));
  r.y = max(abs(r.y), .015);
  vec2 at = mirrored(vPos + r * reach);
  if (pool > .98) {
    sum = textureLod(uMirror, clamp(at, .002, .998), 0.).rgb * (.02 + .98 * pow(1. - max(v.y, 0.), 5.));
  } else {
    vec2 side = mirrored(vPos + (r + vec3(-along.y, 0., along.x) * (2.4 * alpha * max(v.y, .03))) * reach) - at;
    // Stones that lean towards the eye show more of themselves than those that
    // lean away, and some hide behind others.
    float flat_ = 2. / (1. + sqrt(1. + alpha * alpha * (1. / (v.y * v.y + 1e-4) - 1.))) / max(v.y, .01);
    vec2 last = at;
    float lastF = 0., lastU = 0., slide = grain(gl_FragCoord.xy);
    for (int i = 0; i <= SHARES; i++) {
      // Shares overlap, and their cuts slide from pixel to pixel, or they would show.
      float u = clamp((float(i) - 1. + slide) / float(SHARES - 1), 0., 1.) * 2. - 1.;
      vec2 tilt = rest + along * (alpha * u * .97 / sqrt(1. - .9409 * u * u));
      vec3 h = vec3(tilt.x, 1., tilt.y);
      float face = max(dot(v, h), 0.);
      h = normalize(h);
      r = reflect(-v, h);
      float f = (.02 + .98 * pow(1. - clamp(dot(v, h), 0., 1.), 5.)) * face * flat_ * smoothstep(-.01, .03, r.y);
      r.y = max(abs(r.y), .015);
      at = clamp(mirrored(vPos + r * reach), .002, .998);
      if (i > 0) sum += textureGrad(uMirror, .5 * (at + last), (at - last) * 2., side).rgb * ((f + lastF) * (u - lastU));
      last = at;
      lastF = f;
      lastU = u;
    }
    sum *= .25;
  }
  // Dry patches scatter so widely that only the wet share looks like a mirror.
  float share = mix(.10, 1., max(damp * .72, pool));
  c += sum * share * mix(hollow, 1., .5);
  c += uSunLight.rgb * (sun * min(shine(ns, v, uSun.xyz, mix(rough, .07, pool), .02, wide), 40.));
  // The picture in the road holds lamps back a little. Their glow on the damp
  // asphalt comes from the baked light and the way it leans.
  vec3 from = normalize(vec3(pull.x, 1., pull.y));
  c += light * (shine(ns, v, from, max(rough, .30), .02, wide + .02) * clamp(length(pull) * .5, 0., 1.) * .5 * damp * (1. - pool) * uSunLight.w);
  finish(c);
#endif
}
