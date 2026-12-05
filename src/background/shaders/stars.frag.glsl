#version 300 es
precision mediump float;

in vec3 starLight;
out vec4 color;

void main() {
  vec2 offset = 2.0 * gl_PointCoord - 1.0;
  float squareRadius = dot(offset, offset);
  float support = max(0.0, 1.0 - squareRadius);
  float light = support * (0.66 + 0.34 * support * support);
  color = vec4(starLight * light, 1.0);
}
