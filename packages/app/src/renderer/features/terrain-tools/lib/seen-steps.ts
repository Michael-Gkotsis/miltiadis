/**
 * How the places that see a cell are counted together (M2 plan, T63, T64; ADR-0081).
 *
 * @remarks
 * Owns: the classes for several places and for the places along a line, and which places of a line are taken.
 * Does not own: counting (the terrain service) or the words of a class (`../ui/overview-card.tsx`).
 * Runs in: Electron renderer.
 */
import type { SeenShade } from './looks.ts';

/** A class: from how many places on that see a cell for certain. */
export interface SeenStep {
  readonly id: 'one' | 'two' | 'more' | 'some' | 'tenth' | 'quarter' | 'half';
  readonly from: number;
  readonly shade: SeenShade;
}

/** For up to 64 places that somebody chose: by one, by two, by three or more. */
export function stepsForSeveral(count: number): readonly SeenStep[] {
  const steps: readonly SeenStep[] = [
    { id: 'one', from: 1, shade: 'few' },
    { id: 'two', from: 2, shade: 'many' },
    { id: 'more', from: 3, shade: 'most' },
  ];
  return steps.filter(({ from }) => from <= Math.max(1, count));
}

/** For places along a line: by the part of them that sees a cell. Classes that no count falls in are left out. */
export function stepsAlong(count: number): readonly SeenStep[] {
  const steps: readonly SeenStep[] = [
    { id: 'some', from: 1, shade: 'few' },
    { id: 'tenth', from: Math.ceil(count / 10), shade: 'some' },
    { id: 'quarter', from: Math.ceil(count / 4), shade: 'many' },
    { id: 'half', from: Math.ceil(count / 2), shade: 'most' },
  ];
  return steps.filter(({ from }, i) => from !== steps[i + 1]?.from);
}

/** More places would take longer than somebody waits, and tell little more. */
export const MOST_ALONG = 32;

/** At most `most` of the stations at even steps, both ends among them, less those without a height. */
export function stationsAlong(groundMm: readonly (number | null)[], most = MOST_ALONG): number[] {
  const last = groundMm.length - 1;
  const steps = Math.min(most - 1, last);
  const all =
    steps < 1 ? [0] : Array.from({ length: steps + 1 }, (_, i) => Math.round((i * last) / steps));
  return all.filter((station) => (groundMm[station] ?? null) !== null);
}
