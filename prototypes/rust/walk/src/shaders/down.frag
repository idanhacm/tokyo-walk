in vec2 vAt;
layout(location = 0) out vec4 oColor;
uniform sampler2D uFrom;
uniform vec4 uStep;    // size of a pixel, 1 on the first step

vec3 pick(vec2 o) {
  vec3 c = textureLod(uFrom, vAt + o * uStep.xy, 0.).rgb;
  return uStep.z > .5 ? unsqueeze(c) : c;
}

void main() {
  vec3 c = vec3(0.);
  float all = 0.;
  for (int i = 0; i < 4; i++) {
    vec3 s = pick(vec2(i & 1, i >> 1) * 2. - 1.);
    // On the first step a lone bright pixel counts for less, or it flickers.
    float w = uStep.z > .5 ? 1. / (1. + lum(s) * .25) : 1.;
    c += s * w;
    all += w;
  }
  oColor = vec4(c / all, 1.);
}
