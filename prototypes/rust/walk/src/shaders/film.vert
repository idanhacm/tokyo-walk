// One triangle that covers the picture. Its corners also judge how bright the
// whole view is, so that needs no work per pixel.
out vec2 vAt;
flat out float vOpen;
uniform sampler2D uWide;
uniform vec4 uStep;
uniform vec4 uEase;

void main() {
  vAt = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  gl_Position = vec4(vAt * 2. - 1., 1., 1.);
  float sum = 0.;
  for (int i = 0; i < 24; i++) {
    vec2 at = (vec2(i % 6, i / 6) + .5) / vec2(6., 4.);
    sum += log2(lum(textureLod(uWide, at, 0.).rgb) * uStep.w + 4e-3);
  }
  // A photographer opens up in the shade, but never makes night into day.
  vOpen = clamp(pow(uEase.y * exp2(-sum / 24.), uEase.z), .72, 1.5);
}
