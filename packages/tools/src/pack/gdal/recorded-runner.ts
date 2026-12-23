/**
 * The recorded adapter of `GdalRunner`: it starts nothing, notes each call and answers with output
 * recorded from a real GDAL, so the steps are tested where no GDAL is installed (M1 plan 2.4).
 *
 * @remarks
 * Owns: `RecordedRunner`.
 * Does not own: the recordings (the tests hold them).
 * Runs in: Node 24 and 26 only.
 */
import { err, ok, UserError, type Result } from '@miltiadis/domain';
import type { GdalOutput, GdalProgram, GdalRunner } from './runner.ts';

/** One call as the steps made it. */
export interface GdalCall {
  readonly program: GdalProgram;
  readonly args: readonly string[];
}

/** Answers each call from a recording; a call that has none fails as a failed program does. */
export class RecordedRunner implements GdalRunner {
  /** Every call, in order. */
  readonly calls: GdalCall[] = [];
  readonly #answer: (call: GdalCall) => string | undefined;

  /**
   * @param answer - The recorded standard output of a call, `''` for a program that only writes files,
   *   or `undefined` when there is no recording.
   */
  constructor(answer: (call: GdalCall) => string | undefined) {
    this.#answer = answer;
  }

  run(program: GdalProgram, args: readonly string[]): Promise<Result<GdalOutput, UserError>> {
    const call = { program, args };
    this.calls.push(call);
    const stdout = this.#answer(call);
    return Promise.resolve(
      stdout === undefined
        ? err(new UserError('pack.gdal-failed', { message: `no recording for ${program}` }))
        : ok({ stdout, stderr: '' }),
    );
  }
}
