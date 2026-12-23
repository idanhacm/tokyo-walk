// Follows the haze from the eye outwards. Each tile of the picture holds the
// light gathered, and the share let through, up to one of 32 distances.
in vec2 vAt;
layout(location = 0) out vec4 oColor;
uniform sampler3D uAir;

const int STEPS = 18;

float forward(float c, float g) {
  float k = 1. + g * g - 2. * g * c;
  return (1. - g * g) / (4. * PI * k * sqrt(k));
}

void main() {
  vec2 size = uSize.xy / TILES;
  vec2 tile = floor(gl_FragCoord.xy / size);
  vec2 at = (mod(gl_FragCoord.xy, size) - .5) / (size - 1.);
  float slice = tile.y * TILES.x + tile.x;
  float far = FAR * pow((slice + 1.) / SLICES, 2.);
  vec4 q = uBack * vec4(at * 2. - 1., 1., 1.);
  vec3 d = normalize(q.xyz / q.w - uEye.xyz);
  float thick = uSky.w;
  float toSun = dot(d, uSun.xyz);
  vec3 beam = uSunLight.rgb * (forward(toSun, .76) * .7 + .3 / (4. * PI));
  vec3 sum = vec3(0.);
  float before = 0.;
  for (int i = 0; i < STEPS; i++) {
    float next = far * pow((float(i) + 1.) / float(STEPS), 1.6);
    float mid = .5 * (before + next);
    vec3 p = uEye.xyz + d * mid;
    vec3 lit = texture(uAir, (p - AIR_LO) / (AIR_HI - AIR_LO)).rgb;
    // More drops hang close to the wet ground.
    float dense = thick * (.75 + .6 * exp(-max(p.y, 0.) * .45));
    vec3 glow = uSun.w > .5 ? beam * lit.r : lit;
    glow += uSky.rgb * .22;
    sum += glow * (exp(-thick * mid) * dense * (next - before));
    before = next;
  }
  oColor = vec4(sum, exp(-thick * far));
}
