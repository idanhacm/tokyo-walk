in vec2 vAt;
layout(location = 0) out vec4 oColor;
uniform sampler2D uFrom;
uniform vec4 uStep;    // size of a pixel, 0, weight

void main() {
  vec3 c = vec3(0.);
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++)
      c += textureLod(uFrom, vAt + vec2(x, y) * uStep.xy, 0.).rgb * float((2 - abs(x)) * (2 - abs(y)));
  oColor = vec4(c / 16. * uStep.w, 1.);
}
