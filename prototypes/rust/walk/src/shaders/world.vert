layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in vec4 aNormal;
layout(location = 3) in vec4 aTangent;
layout(location = 4) in vec2 aLight;
layout(location = 5) in uvec4 aMat;
layout(location = 6) in vec4 aTint;

out vec3 vPos;
out vec2 vUv;
out vec3 vNormal;
out vec3 vTangent;
out vec2 vLight;
flat out uvec4 vMat;
flat out vec4 vTint;

void main() {
  vPos = aPos;
  vUv = aUv;
  vNormal = aNormal.xyz;
  vTangent = aTangent.xyz;
  vLight = aLight;
  vMat = aMat;
  vTint = vec4(fromSrgb(aTint.rgb), aTint.a);
  gl_Position = uCam * vec4(aPos, 1.);
}
