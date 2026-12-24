/**
 * The classes of slope (M2 plan 4.11).
 *
 * @remarks
 * Owns: `SLOPE_BAND_EDGES_V1`, the edges between the 16 bands.
 * Does not own: working out a slope (`terrain`); names and colours of the bands (`app`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-SLOPE-V1): the edges are fixed whole numbers, so every machine sorts a slope into the same
 * band. The kernel holds the same list (`crates/tk-core/src/slope.rs`).
 */

/**
 * Lower edges of bands 1 to 15, in thousandths of height over length: the tangents of 2, 4, 6, 8, 10, 13, 16,
 * 20, 24, 28, 32, 36, 40, 45 and 60 degrees. A slope on an edge belongs to the band above it.
 */
export const SLOPE_BAND_EDGES_V1: readonly number[] = [
  35, 70, 105, 141, 176, 231, 287, 364, 445, 532, 625, 727, 839, 1000, 1732,
];
