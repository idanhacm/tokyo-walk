// One triangle that covers the picture.
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  gl_Position = vec4(vAt * 2. - 1., 1., 1.);
}
