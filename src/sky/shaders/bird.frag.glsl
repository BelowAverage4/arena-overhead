
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
varying float vDist;
void main() {
  float a = uAlpha * mix(1.0, 0.45, smoothstep(180.0, 900.0, vDist));
  gl_FragColor = vec4(uColor, a);
}
