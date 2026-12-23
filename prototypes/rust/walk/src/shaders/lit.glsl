// Everything a surface needs to read the baked light and what it mirrors.
in vec3 vPos;
in vec2 vUv;
in vec3 vNormal;
in vec3 vTangent;
in vec2 vLight;
flat in uvec4 vMat;
flat in vec4 vTint;
layout(location = 0) out vec4 oColor;

uniform sampler2DArray uAlbedo;
uniform sampler2DArray uRelief;
uniform sampler2D uLight;    // light falling on each surface
uniform sampler2D uLean;     // where it leans from, dirt, openness
uniform sampler2D uShadow;   // how much of the sun each point sees
uniform sampler2D uWeather;

const float GLOW = 600.;

#ifndef PLAIN
uniform samplerCube uEnv0;
uniform samplerCube uEnv1;
uniform samplerCube uEnv2;
uniform sampler2D uFog;      // haze between the eye and 32 distances

const vec3 PROBE[3] = vec3[3](vec3(.2, 2.4, 14.), vec3(-.6, 2.4, 2.), vec3(0., 2.4, -11.6));

// The probes were taken in the middle of the street. Treating the street as a
// box puts their reflections back where the opposite wall really stands.
vec3 toBox(vec3 p, vec3 r, vec3 c) {
  const vec3 lo = vec3(-4.02, 0., -58.), hi = vec3(4.02, 40., 48.);
  p = clamp(p, lo + .02, hi - .02);
  vec3 t = max((lo - p) / r, (hi - p) / r);
  return p + r * min(t.x, min(t.y, t.z)) - c;
}

vec3 around(vec3 p, vec3 r, float rough) {
  r += vec3(1e-5);
  float lod = rough * (1.7 - .7 * rough) * 6.;
  float a = smoothstep(6., 10., p.z), b = smoothstep(-6.5, -3., p.z);
  vec3 c = vec3(0.);
  if (a > 0.) c += a * textureLod(uEnv0, toBox(p, r, PROBE[0]), lod).rgb;
  if (b - a > 0.) c += (b - a) * textureLod(uEnv1, toBox(p, r, PROBE[1]), lod).rgb;
  if (b < 1.) c += (1. - b) * textureLod(uEnv2, p.z < -15.5 ? r : toBox(p, r, PROBE[2]), lod).rgb;
  return c;
}

vec2 envShare(float rough, float nv) {
  vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  return vec2(-1.04, 1.04) * a + r.zw;
}

// Sunlight mirrored by a rough surface, times the cosine.
float shine(vec3 n, vec3 v, vec3 l, float rough, float f0, float wide) {
  float nl = dot(n, l);
  if (nl <= 0.) return 0.;
  vec3 h = normalize(v + l);
  float a = max(rough * rough, .0025);
  float a2 = min(a * a + wide, 1.);
  float nh = dot(n, h), nv = max(dot(n, v), .02), vh = max(dot(v, h), 0.);
  float d = nh * nh * (a2 - 1.) + 1.;
  float k = a * .5;
  float g = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.);
  float f = f0 + (1. - f0) * pow(1. - vh, 5.);
  return a2 / (PI * d * d) * g * f * nl;
}

// Fine relief that a pixel can't resolve is turned into roughness instead of
// sparkle.
float blurred(vec3 n) {
  vec3 x = dFdx(n), y = dFdy(n);
  return min(.5 * (dot(x, x) + dot(y, y)), .16);
}
#endif

void finish(vec3 c) {
#ifdef PLAIN
  oColor = vec4(c, distance(vPos, uEye.xyz));
#else
  float s = sqrt(min(distance(vPos, uEye.xyz) / FAR, 1.)) * SLICES - 1.;
  vec2 tile = vec2(textureSize(uFog, 0)) / TILES;
  vec2 at = (gl_FragCoord.xy / uSize.xy * (tile - 1.) + .5) / tile;
  float i = floor(max(s, 0.)), j = min(i + 1., SLICES - 1.);
  vec4 a = textureLod(uFog, (at + vec2(mod(i, TILES.x), floor(i / TILES.x))) / TILES, 0.);
  vec4 b = textureLod(uFog, (at + vec2(mod(j, TILES.x), floor(j / TILES.x))) / TILES, 0.);
  vec4 h = s < 0. ? mix(vec4(0., 0., 0., 1.), a, s + 1.) : mix(a, b, s - i);
  oColor = vec4(squeeze(c * h.a + h.rgb), 1.);
#endif
}
