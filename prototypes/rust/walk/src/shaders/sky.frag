in vec2 vAt;
layout(location = 0) out vec4 oColor;
uniform sampler2D uDome;
uniform sampler2D uFog;

vec3 dome(vec3 d) {
  float u = atan(d.x, -d.z) / (2. * PI) + .5;
  float e = asin(clamp(d.y, 0., 1.)) / (PI * .5);
  vec3 c = textureLod(uDome, vec2(u, sqrt(e)), 0.).rgb;
  return d.y < 0. ? c * (.35 + .65 * exp(d.y * 14.)) : c;
}

void main() {
  vec4 q = uBack * vec4(vAt * 2. - 1., 1., 1.);
  vec3 d = normalize(q.xyz / q.w - uEye.xyz);
  vec3 c = dome(d);
#ifdef PLAIN
  oColor = vec4(c, 400.);
#else
  // The disc is half a degree wide and dims towards its rim.
  float off = length(d - uSun.xyz) / .00466;
  if (uSun.w > .5 && off < 1.06) c += uSunLight.rgb * (4000. * sqrt(max(1. - off * off * .8, 0.)) * smoothstep(1.06, .96, off));
  vec2 tile = vec2(textureSize(uFog, 0)) / TILES;
  vec4 h = textureLod(uFog, ((vAt * (tile - 1.) + .5) / tile + TILES - 1.) / TILES, 0.);
  oColor = vec4(squeeze(c * mix(h.a, 1., .5) + h.rgb), 1.);
#endif
}
