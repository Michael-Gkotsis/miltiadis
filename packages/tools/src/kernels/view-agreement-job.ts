/**
 * What the threads of `kernel:agreement` are told and what they report.
 *
 * @remarks
 * Owns: the modes and targets that are compared, the job and the result.
 * Does not own: the comparison (`view-agreement-thread.ts`); the report (`view-agreement.ts`).
 * Runs in: Node 24 and 26 only.
 */

/** What blocks a line: the ground, everything on it, or everything but trees. */
export const MODES = ['bare', 'surface', 'structures'] as const;
/** Heights of the targets above the ground, in millimetres. */
export const TARGETS_MM = [500, 1700, 3000] as const;

/** What every thread is told; the observers are numbers from 0. */
export interface AgreementJob {
  readonly folder: string;
  readonly observers: number;
  /** Radius of the viewsheds that are compared cell by cell. */
  readonly radius: number;
  /** Of these rows, one is answered by sight lines. */
  readonly everyRow: number;
  /** Radius of the viewsheds in distance bands, their number, and the cells that are looked at in each. */
  readonly bandRadius: number;
  readonly bandObservers: number;
  readonly bandCells: number;
  /** Word 0 is the next observer, word 1 the next one with bands. */
  readonly next: SharedArrayBuffer;
}

/** By mode and target: cells by the class of the rays (row) and of the sight lines (column). */
export type Matrix = number[][];
/** What one thread found. */
export interface AgreementResult {
  readonly classes: Matrix[][];
  /** By mode: how often the required heights differ by so many centimetres, 101 for more. */
  readonly differences: number[][];
  /** By band and target: cells looked at, shown but hidden at full detail, hidden but seen. */
  readonly bands: [cells: number, shown: number, hidden: number][][];
}
