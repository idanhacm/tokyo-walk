// A wire is a ribbon that always faces the eye. When it gets thinner than a
// pixel it stays a pixel wide and fades instead, so it never breaks up.
layout(location = 0) in vec4 aFrom;   // end, radius
layout(location = 1) in vec3 aTo;
out float vCover;
out float vEdge;      // pixels from the middle
out float vRim;       // and from the middle to the rim
out vec3 vPos;

void main() {
  vec4 p = uCam * vec4(aFrom.xyz, 1.), q = uCam * vec4(aTo, 1.);
  const float near = .06;
  if (p.w < near && q.w < near) { gl_Position = vec4(0., 0., 2., 1.); return; }
  float cutP = p.w < near ? (near - p.w) / (q.w - p.w) : 0.;
  float cutQ = q.w < near ? (near - q.w) / (p.w - q.w) : 0.;
  vec4 a = mix(p, q, cutP), b = mix(q, p, cutQ);
  bool end = (gl_VertexID & 1) == 1;
  float side = float(gl_VertexID >> 1) * 2. - 1.;
  vec2 along = (b.xy / b.w - a.xy / a.w) * uSize.xy;
  along = length(along) > 1e-4 ? normalize(along) : vec2(1., 0.);
  vec4 c = end ? b : a;
  float focal = length(vec3(uCam[0][1], uCam[1][1], uCam[2][1])) * uSize.y * .5;
  float radius = aFrom.w * focal / c.w;
  float drawn = max(radius, .5) + .5;
  vCover = min(radius * 2., 1.);
  vEdge = side * drawn;
  vRim = drawn;
  vPos = mix(aFrom.xyz, aTo, end ? 1. - cutQ : cutP);
  c.xy += vec2(-along.y, along.x) * side * drawn * 2. / uSize.xy * c.w;
  gl_Position = c;
}
