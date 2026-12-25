/**
 * How steep the ground runs along a section (M2 plan, T60).
 *
 * @remarks
 * Owns: the grade between two stations, the classes of it with their lengths, and the figures of a part.
 * Does not own: the section (`section.ts`) or the limits of the classes (`looks.ts`).
 * Runs in: Electron renderer.
 *
 * This is the slope in the direction of the line. The slope layer of the map gives the steepest direction at
 * a place, so a way along a hillside reads flatter here than there.
 */
import { SLOPE_CLASSES } from './looks.ts';
import { distanceMmAt, type Section } from './section.ts';

export type GradeClass = 'flat' | (typeof SLOPE_CLASSES)[number]['id'];

const degreesOf = (rise: number, run: number): number => (Math.atan2(rise, run) * 180) / Math.PI;

export function gradeClassOf(degrees: number): GradeClass {
  return SLOPE_CLASSES.findLast(({ fromDeg }) => Math.abs(degrees) >= fromDeg)?.id ?? 'flat';
}

/**
 * The grade from each station to the next, in degrees, up from the left; null where a height is not known.
 *
 * @remarks
 * Measured over two cells or more: between neighbours it would show the steps of the heights.
 */
export function gradesOf(section: Section): readonly (number | null)[] {
  const { groundMm, lengthMm, cellMm } = section;
  const count = groundMm.length - 1;
  if (count < 1 || lengthMm <= 0) return [];
  const stepMm = lengthMm / count;
  const reach = Math.max(0, Math.ceil(((2 * cellMm) / stepMm - 1) / 2));
  // For each station, the ends of the run of known heights that it is in.
  const firsts: number[] = [];
  const lasts: number[] = [];
  for (const [i, mm] of groundMm.entries()) {
    firsts.push(mm === null ? i + 1 : (firsts[i - 1] ?? 0));
  }
  for (let i = count; i >= 0; i -= 1) {
    lasts[i] = (groundMm[i] ?? null) === null ? i - 1 : (lasts[i + 1] ?? count);
  }
  return Array.from({ length: count }, (_, i) => {
    const from = Math.max(i - reach, firsts[i] ?? 0);
    const to = Math.min(i + 1 + reach, lasts[i] ?? 0);
    const [low, high] = [groundMm[from] ?? null, groundMm[to] ?? null];
    if (low === null || high === null || to <= i) return null;
    return degreesOf(high - low, (to - from) * stepMm);
  });
}

/** How much of the length runs in each class; what is not known counts for none. */
export function gradeLengthsOf(
  { lengthMm }: Section,
  grades: readonly (number | null)[],
): Readonly<Record<GradeClass, number>> {
  const lengths = { flat: 0, gentle: 0, steep: 0, verySteep: 0 };
  for (const degrees of grades) {
    if (degrees !== null) lengths[gradeClassOf(degrees)] += lengthMm / grades.length;
  }
  return lengths;
}

export interface PartFigures {
  readonly lengthMm: number;
  /** From its first to its last station, up or down; null where one of the two is not known. */
  readonly riseMm: number | null;
  readonly percent: number;
  readonly degrees: number;
}

/** The figures between two stations, in whichever order they come. */
export function partFiguresOf(section: Section, a: number, b: number): PartFigures {
  const [from, to] = [Math.min(a, b), Math.max(a, b)];
  const lengthMm = distanceMmAt(section, to) - distanceMmAt(section, from);
  const [start, end] = [section.groundMm[from] ?? null, section.groundMm[to] ?? null];
  if (start === null || end === null) return { lengthMm, riseMm: null, percent: 0, degrees: 0 };
  const riseMm = end - start;
  const percent = lengthMm === 0 ? 0 : (riseMm / lengthMm) * 100;
  return { lengthMm, riseMm, percent, degrees: lengthMm === 0 ? 0 : degreesOf(riseMm, lengthMm) };
}
