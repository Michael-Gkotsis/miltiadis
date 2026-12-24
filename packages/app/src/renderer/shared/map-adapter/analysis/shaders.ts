/**
 * The shaders of the analysis layer (M2 plan 7.5).
 *
 * @remarks
 * Owns: reading a cell of a raster, its class for the height of the target, and the look of a class.
 * Does not own: the textures, the mesh and the uniforms (`analysis-layer.ts`).
 * Runs in: the graphics processor of the Electron renderer.
 *
 * The class of a texel is worked out as `classify.ts` of `@miltiadis/terrain` does it, in whole numbers:
 * 10 * 32,768 cm * 255 stays below 2^31. A class is a number of `VIEW_CLASS`.
 *
 * Stripes and dots lie on the screen, not on the ground, so they look the same at every zoom, and the
 * classes are told apart without their colours.
 */
export const VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_offset;
layout(location = 1) in vec2 a_cell;

uniform mat4 u_matrix;

out vec2 v_cell;

void main() {
  gl_Position = u_matrix * vec4(a_offset, 0.0, 1.0);
  v_cell = a_cell;
}
`;

export const FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;

uniform usampler2D u_raster;
uniform bool u_is_view;
uniform int u_target_mm;
uniform int u_margins_mm[16];
uniform vec4 u_colors[16];
uniform int u_patterns[16];
uniform float u_pixel_ratio;
// Centre and radius of what a finer raster draws, in cells; a radius of 0 for none.
uniform vec3 u_hole;

in vec2 v_cell;
out vec4 fragColor;

const int NONE = -1;

int viewClass(uvec4 texel) {
  int required = int(texel.r) | (int(texel.g) << 8);
  if (required >= 32768) required -= 65536;
  if (required == 32767) return NONE;
  if (required == -32768) return 3;
  int crit = int(texel.b);
  int rank = int(texel.a) & 15;
  if (required == -32767 && crit == 0) return 0;
  int spare = u_target_mm - 10 * required;
  int part = spare * crit;
  // Rounded down, also below 0.
  int gap = part >= 0 ? part / 255 : -((254 - part) / 255);
  if (rank != 15 && abs(gap) <= u_margins_mm[rank]) return 1;
  return spare >= 0 ? 0 : 2;
}

void main() {
  if (u_hole.z > 0.0 && distance(v_cell, u_hole.xy) < u_hole.z) discard;
  ivec2 size = textureSize(u_raster, 0);
  ivec2 cell = clamp(ivec2(floor(v_cell)), ivec2(0), size - 1);
  uvec4 texel = texelFetch(u_raster, cell, 0);
  int found = u_is_view ? viewClass(texel) : (texel.r < 16u ? int(texel.r) : NONE);
  if (found == NONE) discard;
  vec4 color = u_colors[found];
  vec2 px = gl_FragCoord.xy / u_pixel_ratio;
  int pattern = u_patterns[found];
  // Stripes 2 px wide, 6 px apart; dots of 3 px, 6 px apart.
  if (pattern == 1 && mod(px.x + px.y, 6.0) >= 2.0) color.a *= 0.25;
  if (pattern == 2 && distance(mod(px, 6.0), vec2(3.0)) >= 1.7) color.a *= 0.35;
  if (color.a == 0.0) discard;
  fragColor = vec4(color.rgb * color.a, color.a);
}
`;
