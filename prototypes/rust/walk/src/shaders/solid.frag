void main() {
  float layer = float(vMat.x);
  vec4 skin = texture(uAlbedo, vec3(vUv, layer));
  vec3 albedo = skin.rgb * vTint.rgb;
  float rough = skin.a * float(vMat.y) / 128.;
  float grime = float(vMat.w) / 255.;
  vec3 n = normalize(vNormal);
  vec3 light = texture(uLight, vLight).rgb;
  vec4 lean = texture(uLean, vLight);
  float sun = texture(uShadow, vLight).r * uSun.w;

  vec3 glow = vec3(0.);
  if (vMat.z > 0u) {
    float g = float(vMat.z) / 255.;
    glow = albedo * (g * g * GLOW * uSunLight.w);
  }

  // Dirt gathers where the bake found shelter, corners and dripping ledges.
  bool level = abs(n.y) > .7;
  vec2 at = level ? vPos.xz : vec2(vPos.x + vPos.z, vPos.y);
  vec4 slow = texture(uWeather, at / 6.1);
  float runs = texture(uWeather, vec2(at.x / 3.7, at.y / 17.)).b;
  float stain = level ? lean.b * slow.g * 1.3 : lean.b * mix(.45, runs * 1.7, .8);
  stain = clamp((stain + (slow.r - .5) * .14) * grime * 1.25, 0., .72);
  albedo *= mix(vec3(1.), vec3(.36, .33, .285), stain) * (1. + (slow.r - .5) * .24 * grime);
  rough = min(rough + stain * .28, 1.);
  // Level surfaces are still wet from the rain.
  float wet = n.y > .7 ? smoothstep(.62, .40, slow.g * .55 + slow.r * .45 + uSize.w * .3 - .3) * smoothstep(.15, .6, lean.a) * step(.2, grime) * uSize.w : 0.;
  albedo *= 1. - .42 * wet;
  rough = mix(rough, .16, wet * .85);

#ifdef PLAIN
  float nl = max(dot(n, uSun.xyz), 0.);
  // Lamps this small and bright would only speckle a rough reflection.
  finish(albedo / PI * (light + uSunLight.rgb * (sun * nl)) + min(glow, 150.));
#else
  vec4 relief = texture(uRelief, vec3(vUv, layer));
  vec2 bump = (relief.xy * 2. - 1.) * (1. - .6 * wet);
  vec3 t = normalize(vTangent - n * dot(n, vTangent)), b = cross(n, t);
  float up = sqrt(max(1. - dot(bump, bump), .02));
  vec3 ns = normalize(t * bump.x + b * bump.y + n * up);
  vec3 v = normalize(uEye.xyz - vPos);
  if (dot(ns, v) < .02) ns = normalize(ns + v * (.02 - dot(ns, v)));
  float wide = blurred(ns);
  float hollow = relief.z;

  vec2 pull = (lean.xy * 2. - 1.) * 2.;
  float turn = clamp(up + dot(pull, bump), .12, 2.6);
  vec3 soft = light * turn * hollow;
  float nl = max(dot(ns, uSun.xyz), 0.) * step(0., dot(n, uSun.xyz));
  vec3 c = albedo / PI * (soft + uSunLight.rgb * (sun * nl * mix(1., hollow, .5)));

  if (vMat.y == 0u) {
    // The convex mirror at the corner. Its exact normal is in the coordinates.
    vec3 m = t * vUv.x + b * vUv.y + n * sqrt(1. - dot(vUv, vUv));
    c = around(vPos, reflect(-v, m), 0.) * .82;
  } else {
    float nv = max(dot(ns, v), 0.);
    float r2 = sqrt(sqrt(min(pow(rough, 4.) + wide, 1.)));
    vec2 share = envShare(r2, nv);
    vec3 env = around(vPos, reflect(-v, ns), r2);
    // Deep in a porch the probe is far too bright. The baked light knows better.
    float here = lum(light) / max(lum(around(vPos, n, 1.)) * PI, 1e-3);
    env *= min(here, 1.25) * mix(hollow, 1., .3);
    c += env * (.04 * share.x + share.y);
    c += uSunLight.rgb * (sun * shine(ns, v, uSun.xyz, rough, .04, wide));
    // Lamps are baked in, so their highlight is put back from the lean. By day
    // most of it is sky, which the probes already mirror.
    vec3 from = normalize(n + t * pull.x + b * pull.y);
    float tight = clamp(length(pull) * .5, 0., 1.);
    c += light * (shine(ns, v, from, max(rough, .32), .04, wide + .02) * tight * mix(.25, .6, uSunLight.w));
  }
  finish(c + glow);
#endif
}
