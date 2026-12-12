
attribute vec3 iPos;
attribute vec3 iDir;
attribute vec3 iFlap; // phase, amplitude, scale
uniform float uMirror;
varying float vDist;

void main() {
  vec3 p = position;
  float side = p.x < 0.0 ? -1.0 : 1.0;
  float ax = abs(p.x);
  float ph = iFlap.x;
  float amp = iFlap.y;
  float a1 = sin(ph) * 0.72 * amp + 0.14;
  float a2 = a1 + sin(ph - 1.1) * 0.75 * amp - 0.22;
  float inner = min(ax, 0.5);
  float outer = max(ax - 0.5, 0.0);
  float x = cos(a1) * inner + cos(a2) * outer;
  float y = sin(a1) * inner + sin(a2) * outer - sin(ph) * 0.07 * amp;

  vec3 f = normalize(iDir);
  vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0)));
  vec3 u = cross(r, f);
  vec3 wp = iPos + (r * (side * x) + u * y + f * p.z) * iFlap.z;
  wp.y *= uMirror;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
