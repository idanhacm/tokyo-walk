precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp sampler3D;

layout(std140) uniform Frame {
  mat4 uCam;       // world to clip, for the picture being drawn
  mat4 uBack;      // clip to world
  mat4 uGlass;     // world to clip, for the picture in the wet road
  vec4 uEye;       // eye, exposure
  vec4 uSun;       // direction, 1 when the sun is up
  vec4 uSunLight;  // colour, lamp strength
  vec4 uSky;       // mean sky colour, haze per metre
  vec4 uSize;      // width, height, noise seed, how wet the street is
};

const float PI = 3.14159265;
const float FAR = 90.;     // where the haze stops being followed
const vec2 TILES = vec2(8., 4.);
const float SLICES = 32.;

float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 fromSrgb(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }

// Colours are squeezed below 1 before anti-aliasing averages them, so a lamp
// against a dark wall gets a clean edge. The square root spreads what 10 bits
// can hold over the darks. The final pass opens it all up again.
vec3 squeeze(vec3 c) { c = max(c, 0.) * uEye.w; return sqrt(c / (1. + max(c.r, max(c.g, c.b)))); }
vec3 unsqueeze(vec3 c) { c *= c; return c / max(1. - max(c.r, max(c.g, c.b)), 2e-3); }

float grain(vec2 p) {
  return fract(52.9829189 * fract(dot(p + uSize.z * 5.588238, vec2(.06711056, .00583715))));
}
