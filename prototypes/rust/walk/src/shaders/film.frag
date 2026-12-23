// The last pass: bloom, film curve, vignette, grain.
in vec2 vAt;
flat in float vOpen;
layout(location = 0) out vec4 oColor;
uniform sampler2D uFrom;
uniform sampler2D uBloom;
uniform sampler2D uOld;
uniform sampler2D uWide;   // the picture, blurred beyond recognition
uniform vec4 uStep;    // bloom, how much of the old picture still shows, scales of bloom and blur
uniform vec4 uEase;    // how far the eye adapts, the brightness it adapts to, how far the camera does

vec3 curve(vec3 c) {
  float l = lum(c);
  c = mix(c, vec3(l), smoothstep(.8, 6., l) * .35) * .8;
  return clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.);
}
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)); }

// A smooth look at a very small picture: a cubic spline from four reads.
vec3 soft(sampler2D from, vec2 at) {
  vec2 size = vec2(textureSize(from, 0)), p = at * size - .5, i = floor(p), f = p - i;
  vec2 a = (1. - f) * (1. - f) * (1. - f) / 6., d = f * f * f / 6.;
  vec2 b = 2. / 3. - f * f * (1. - f * .5), c = 1. - a - b - d;
  vec2 lo = (i - .5 + b / (a + b)) / size, hi = (i + 1.5 + d / (c + d)) / size;
  vec2 s = c + d;
  return mix(mix(textureLod(from, lo, 0.).rgb, textureLod(from, vec2(hi.x, lo.y), 0.).rgb, s.x),
             mix(textureLod(from, vec2(lo.x, hi.y), 0.).rgb, textureLod(from, hi, 0.).rgb, s.x), s.y);
}

void main() {
  vec3 c = textureLod(uFrom, vAt, 0.).rgb;
  if (uStep.y > 0.) c = mix(c, textureLod(uOld, vAt, 0.).rgb, uStep.y);
  c = unsqueeze(c);
  c = mix(c, textureLod(uBloom, vAt, 0.).rgb * uStep.z, uStep.x);
  // The eye adapts to each part of a view by itself: shade opens up and glare
  // calms down. Half of it follows the pixel, or bright things would grow halos.
  float near = lum(soft(uWide, vAt)) * uStep.w;
  c *= vOpen * clamp(pow(uEase.y / max(sqrt(near * max(lum(c), near * .1)), 1e-3), uEase.x), .45, 2.6);
  vec2 q = (vAt - .5) * vec2(uSize.x / uSize.y, 1.);
  c *= 1. - .22 * smoothstep(.25, 1.25, dot(q, q));
  c = toSrgb(curve(c));
  // Grain also hides the steps between 8-bit shades in the evening sky.
  float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float h = fract(sin(dot(gl_FragCoord.xy, vec2(39.3468, 11.135))) * 24634.6345);
  oColor = vec4(c + (g + h - 1.) * .011, 1.);
}
