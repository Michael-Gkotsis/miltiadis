/**
 * The shaders of the analysis layer (M2 plan 7.5).
 *
 * @remarks
 * Owns: reading a cell of a raster, its class for the height of the target, the smooth edge between classes,
 * and the look of a class.
 * Does not own: the textures, the mesh and the uniforms (`analysis-layer.ts`).
 * Runs in: the graphics processor of the Electron renderer.
 *
 * The class of a texel is worked out as `classify.ts` of `@miltiadis/terrain` does it, in whole numbers:
 * 10 * 32,768 cm * 255 stays below 2^31. A class is a number of `VIEW_CLASS`. A view with a second raster, over
 * the bare ground, is classed from both as `over-ground.ts` there does it.
 *
 * Smooth edges change what is drawn, never a class that is told in words. A place takes from the nine cells
 * round it, by the weights of a quadratic B-spline. Bands of slope are in order, so their mean is drawn; of
 * the classes of a view, and of a raster whose classes are no scale, the one with the most weight. A cell on
 * its own never disappears: at its middle a view has more than half of the weight, and a slope is never drawn
 * flatter there than it is.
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
// The same cells over the bare ground; read only where u_has_ground says so.
uniform usampler2D u_ground;
uniform bool u_has_ground;
uniform bool u_is_view;
uniform bool u_is_unordered;
uniform int u_target_mm;
uniform int u_margins_mm[16];
uniform vec4 u_colors[16];
uniform int u_patterns[16];
uniform float u_pixel_ratio;
uniform bool u_is_smooth;
// Centre and radius of what a finer raster draws, in cells; a radius of 0 for none.
uniform vec3 u_hole;
// Centre and radius of what is there of a raster that spreads out, in cells; a radius below 0 for all of it.
uniform vec3 u_within;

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

int classAt(ivec2 cell, ivec2 size) {
  ivec2 at = clamp(cell, ivec2(0), size - 1);
  uvec4 texel = texelFetch(u_raster, at, 0);
  if (!u_is_view) return texel.r < 16u ? int(texel.r) : NONE;
  int found = viewClass(texel);
  if (!u_has_ground || found == NONE) return found;
  int ground = viewClass(texelFetch(u_ground, at, 0));
  if (found == 3 || ground == 3) return 3;
  if (ground == 2) return 2;
  return found == 2 ? 4 : found;
}

vec3 weights(float at) {
  return vec3(0.5 * (1.0 - at) * (1.0 - at), 0.75 - (at - 0.5) * (at - 0.5), 0.5 * at * at);
}

int smoothClass(ivec2 cell, ivec2 size) {
  vec2 at = v_cell - vec2(cell);
  vec3 across = weights(at.x);
  vec3 up = weights(at.y);
  // By class; the last is for cells without one.
  float share[17];
  for (int i = 0; i < 17; i += 1) share[i] = 0.0;
  float sum = 0.0;
  for (int j = 0; j < 3; j += 1) {
    for (int i = 0; i < 3; i += 1) {
      int found = classAt(cell + ivec2(i, j) - 1, size);
      float weight = across[i] * up[j];
      if (found == NONE) share[16] += weight;
      else {
        share[found] += weight;
        sum += weight * float(found);
      }
    }
  }
  if (u_is_unordered) {
    int most = 16;
    for (int i = 0; i < 16; i += 1) if (share[i] > share[most]) most = i;
    return most == 16 ? NONE : most;
  }
  if (share[16] > 0.5) return NONE;
  int band = int(floor(sum / (1.0 - share[16]) + 0.5));
  return distance(at, vec2(0.5)) < 0.35 ? max(band, classAt(cell, size)) : band;
}

void main() {
  // Before anything is left out: neighbouring pixels must agree on it. Cells smaller than a pixel have no edge.
  bool isLarge = max(fwidth(v_cell.x), fwidth(v_cell.y)) < 1.0;
  if (u_hole.z > 0.0 && distance(v_cell, u_hole.xy) < u_hole.z) discard;
  if (u_within.z >= 0.0 && distance(v_cell, u_within.xy) > u_within.z) discard;
  ivec2 size = textureSize(u_raster, 0);
  ivec2 cell = clamp(ivec2(floor(v_cell)), ivec2(0), size - 1);
  int found = u_is_smooth && isLarge ? smoothClass(cell, size) : classAt(cell, size);
  if (found == NONE) discard;
  vec4 color = u_colors[found];
  vec2 px = gl_FragCoord.xy / u_pixel_ratio;
  int pattern = u_patterns[found];
  // Stripes 2 px wide, 6 px apart, whole or in pieces of 8 px with gaps of 5 px; dots of 3 px, 6 px apart.
  if (pattern == 1 && mod(px.x + px.y, 6.0) >= 2.0) color.a *= 0.25;
  if (pattern == 3 && (mod(px.x + px.y, 6.0) >= 2.0 || mod(px.x - px.y, 13.0) >= 8.0)) color.a *= 0.25;
  if (pattern == 2 && distance(mod(px, 6.0), vec2(3.0)) >= 1.7) color.a *= 0.35;
  if (color.a == 0.0) discard;
  fragColor = vec4(color.rgb * color.a, color.a);
}
`;
