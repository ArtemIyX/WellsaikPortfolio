#version 300 es
precision highp float;

layout(location = 0) in vec4 orbit;
layout(location = 1) in vec4 motion;
layout(location = 2) in vec3 tint;

uniform mat4 viewProjection;
uniform float timeSeconds;
uniform float pointScale;
uniform float maxPointSize;
uniform float exposure;

out vec3 starLight;

void main() {
  float phase = orbit.w + motion.x * timeSeconds;
  vec2 position = orbit.xy * vec2(cos(phase), sin(phase));
  vec2 axis = vec2(cos(orbit.z), sin(orbit.z));
  vec2 orbitPoint = mat2(axis, vec2(-axis.y, axis.x)) * position;
  gl_Position = viewProjection * vec4(orbitPoint, motion.z, 1.0);
  gl_PointSize = clamp(motion.y * pointScale, 1.0, maxPointSize);
  starLight = tint * motion.w * exposure;
}
