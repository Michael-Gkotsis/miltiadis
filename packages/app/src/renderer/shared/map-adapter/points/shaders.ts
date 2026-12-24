/**
 * The shaders of the instanced point layer (M1 plan 4.12; PERF-REN-02).
 *
 * @remarks
 * Owns: placing one upright mark per instance, between its two places of a tick.
 * Does not own: the buffers and uniforms (`instanced-layer.ts`).
 * Runs in: the graphics processor of the Electron renderer.
 *
 * A mark is placed as MapLibre places a symbol that turns with the map and faces the reader, so that
 * both paths draw the same picture: its turn is the heading less the angle on screen of the eastward
 * direction at its place, and under tilt its size is `0.5 + 0.5 * cameraDistance / distance`.
 *
 * UNITS: `u_matrix` takes a Web Mercator offset from the layer's origin to clip space; `u_viewport` is
 * the map in CSS pixels; a heading is a binary angle, 65,536 per turn.
 */
export const VERTEX_SHADER = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec2 a_prev;
layout(location = 2) in vec2 a_curr;
layout(location = 3) in uvec2 a_heading;
layout(location = 4) in uvec2 a_icon_flags;

uniform mat4 u_matrix;
uniform vec2 u_viewport;
uniform float u_alpha;
uniform float u_size;
uniform float u_camera_distance;

out vec2 v_uv;

const float RADIANS = 6.283185307179586 / 65536.0;

void main() {
  uint flags = a_icon_flags.y;
  if ((flags & 2u) != 0u) {
    gl_Position = vec4(-2.0, -2.0, -2.0, 1.0);
    return;
  }
  float t = (flags & 1u) != 0u ? 1.0 : u_alpha;
  vec4 clip = u_matrix * vec4(mix(a_prev, a_curr, t), 0.0, 1.0);

  // The screen direction of a small step east from the place (column 0 of the matrix).
  vec2 east = u_matrix[0].xy * clip.w - clip.xy * u_matrix[0].w;
  float eastAngle = atan(east.y * u_viewport.y, east.x * u_viewport.x);

  // The shorter way round from the earlier heading.
  int turn = int(a_heading.y) - int(a_heading.x);
  if (turn > 32768) turn -= 65536;
  if (turn < -32768) turn += 65536;
  float heading = (float(a_heading.x) + t * float(turn)) * RADIANS;

  float angle = eastAngle - heading;
  float size = u_size * clamp(0.5 + 0.5 * u_camera_distance / clip.w, 0.0, 4.0);
  vec2 corner = 0.5 * size * a_corner;
  vec2 turned = vec2(
    cos(angle) * corner.x - sin(angle) * corner.y,
    sin(angle) * corner.x + cos(angle) * corner.y
  );
  gl_Position = vec4(clip.xy + turned * 2.0 / u_viewport * clip.w, 0.0, clip.w);

  uint icon = a_icon_flags.x;
  vec2 cell = vec2(float(icon % 2u), float(icon / 2u));
  v_uv = 0.5 * (cell + vec2(0.5 + 0.5 * a_corner.x, 0.5 - 0.5 * a_corner.y));
}
`;

export const FRAGMENT_SHADER = `#version 300 es
precision mediump float;

uniform sampler2D u_atlas;

in vec2 v_uv;
out vec4 fragColor;

void main() {
  fragColor = texture(u_atlas, v_uv);
}
`;
