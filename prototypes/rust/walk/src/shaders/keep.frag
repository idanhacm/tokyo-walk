// Copies a picture, faded, so still frames can be averaged into each other.
in vec2 vAt;
layout(location = 0) out vec4 oColor;
uniform sampler2D uFrom;
uniform vec4 uStep;
void main() { oColor = vec4(textureLod(uFrom, vAt, 0.).rgb, uStep.w); }
