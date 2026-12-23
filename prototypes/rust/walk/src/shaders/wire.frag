in float vCover;
in float vEdge;
in float vRim;
in vec3 vPos;
layout(location = 0) out vec4 oColor;
uniform sampler3D uAir;

void main() {
  vec3 lit = texture(uAir, (vPos - AIR_LO) / (AIR_HI - AIR_LO)).rgb;
  vec3 falls = uSky.rgb * 1.6 + (uSun.w > .5 ? uSunLight.rgb * lit * .5 : lit * 4. * PI * .3);
  vec3 c = falls * .035 / PI;
  float a = vCover * clamp(vRim - abs(vEdge), 0., 1.);
#ifdef PLAIN
  oColor = vec4(c, a);
#else
  oColor = vec4(squeeze(c), a);
#endif
}
