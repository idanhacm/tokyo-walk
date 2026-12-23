// Blurs a probe the way a rough surface would.
in vec2 vAt;
layout(location = 0) out vec4 oColor;
uniform samplerCube uRaw;
uniform vec4 uFace;    // face, roughness, size of the sharp picture

vec3 facing(vec2 p, int f) {
  if (f == 0) return vec3(1., -p.y, -p.x);
  if (f == 1) return vec3(-1., -p.y, p.x);
  if (f == 2) return vec3(p.x, 1., p.y);
  if (f == 3) return vec3(p.x, -1., -p.y);
  if (f == 4) return vec3(p.x, -p.y, 1.);
  return vec3(-p.x, -p.y, -1.);
}

void main() {
  vec3 n = normalize(facing(vAt * 2. - 1., int(uFace.x)));
  if (uFace.y <= 0.) { oColor = vec4(textureLod(uRaw, n, 0.).rgb, 1.); return; }
  vec3 t = normalize(cross(abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), n)), b = cross(n, t);
  float a = uFace.y * uFace.y, a2 = a * a;
  vec3 sum = vec3(0.);
  float all = 0.;
  const int N = 40;
  for (int i = 0; i < N; i++) {
    float u = (float(i) + .5) / float(N), w = fract(float(i) * .61803399 + .13) * 2. * PI;
    float c = sqrt((1. - u) / (1. + (a2 - 1.) * u)), s = sqrt(1. - c * c);
    vec3 h = t * (s * cos(w)) + b * (s * sin(w)) + n * c;
    vec3 l = 2. * c * h - n;
    float nl = dot(n, l);
    if (nl <= 0.) continue;
    float d = c * c * (a2 - 1.) + 1.;
    float pdf = a2 / (PI * d * d) * .25;
    float lod = .5 * log2(6. * uFace.z * uFace.z / (4. * PI * float(N) * pdf)) + .6;
    sum += min(textureLod(uRaw, l, max(lod, 0.)).rgb, vec3(400.)) * nl;
    all += nl;
  }
  oColor = vec4(sum / all, 1.);
}
