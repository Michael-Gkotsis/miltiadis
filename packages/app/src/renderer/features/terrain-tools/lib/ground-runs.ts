/**
 * The kinds of ground along a section, as the pieces of a strip (M2 plan, T60).
 *
 * @remarks
 * Owns: at which places of the line the ground is asked for, the pieces that they make, and the colour of
 * each kind, which is that of the map.
 * Does not own: finding a kind out (`../model/ground.ts`) or its words (`ground-words.ts`).
 * Runs in: Electron renderer.
 */
import { COLORS } from '@/shared/ui/index.ts';
import type { GroundKind } from './ground-kinds.ts';

const color = COLORS.dark;

/** More would be narrower in the chart than a few pixels. */
const MOST_PLACES = 240;

/** One kind of ground from one part of the length to another, 0 to 1. */
export interface GroundRun {
  readonly from: number;
  readonly to: number;
  /** Null where no data says it. */
  readonly kind: GroundKind | null;
}

/** The parts of the length whose ground is asked for: the middles of equal pieces, none shorter than `cellMm`. */
export function groundPartsOf(lengthMm: number, cellMm: number): readonly number[] {
  const count = Math.min(MOST_PLACES, Math.max(1, Math.ceil(lengthMm / cellMm)));
  return Array.from({ length: count }, (_, i) => (i + 0.5) / count);
}

/** Neighbours of one kind as one piece; `kinds` are those of equal pieces of the length. */
export function groundRunsOf(kinds: readonly (GroundKind | null)[]): readonly GroundRun[] {
  const runs: GroundRun[] = [];
  for (const [i, kind] of kinds.entries()) {
    const to = (i + 1) / kinds.length;
    const last = runs.at(-1);
    if (last?.kind === kind) runs[runs.length - 1] = { ...last, to };
    else runs.push({ from: i / kinds.length, to, kind });
  }
  return runs;
}

/** The kind at a part of the length; undefined while nothing is known of the line. */
export const groundAt = (runs: readonly GroundRun[], part: number): GroundKind | null | undefined =>
  (runs.find(({ to }) => part <= to) ?? runs.at(-1))?.kind;

const FILLS: Readonly<Record<GroundKind, string>> = {
  building: color['map-building'],
  sea: color['map-water'],
  lake: color['map-water'],
  river: color['map-water'],
  water: color['map-water'],
  built: color['map-built'],
  wood: color['map-wood'],
  scrub: color['map-scrub'],
  field: color['map-field'],
  open: color['map-ground'],
  grass: color['map-ground'],
  rock: color['map-rock'],
  sand: color['map-sand'],
  bare: color['map-sand'],
  wetland: color['map-wetland'],
  mangrove: color['map-wetland'],
  moss: color['map-ground'],
  snow: color['map-halo'],
};

export const groundFill = (kind: GroundKind): string => FILLS[kind];
