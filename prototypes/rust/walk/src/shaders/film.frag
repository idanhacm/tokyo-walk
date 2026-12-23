// The last pass: bloom, film curve, vignette, grain.
in vec2 vAt;
layout(location = 0) out vec4 oColor;
uniform sampler2D uFrom;
uniform sampler2D uBloom;
uniform sampler2D uOld;
uniform vec4 uStep;    // bloom, how much of the old picture still shows, bloom's scale

vec3 curve(vec3 c) {
  float l = lum(c);
  c = mix(c, vec3(l), smoothstep(.8, 6., l) * .35) * .8;
  return clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.);
}
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)); }

void main() {
  vec3 c = textureLod(uFrom, vAt, 0.).rgb;
  if (uStep.y > 0.) c = mix(c, textureLod(uOld, vAt, 0.).rgb, uStep.y);
  c = unsqueeze(c);
  c = mix(c, textureLod(uBloom, vAt, 0.).rgb * uStep.z, uStep.x);
  vec2 q = (vAt - .5) * vec2(uSize.x / uSize.y, 1.);
  c *= 1. - .22 * smoothstep(.25, 1.25, dot(q, q));
  c = toSrgb(curve(c));
  // Grain also hides the steps between 8-bit shades in the evening sky.
  float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float h = fract(sin(dot(gl_FragCoord.xy, vec2(39.3468, 11.135))) * 24634.6345);
  oColor = vec4(c + (g + h - 1.) * .011, 1.);
}
