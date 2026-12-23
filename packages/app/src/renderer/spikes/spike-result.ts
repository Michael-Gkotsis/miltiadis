/**
 * The hand-over of a spike page's result to the launcher (M0 plan 10.4: "waits for the page's result").
 *
 * @remarks
 * Owns: the shape of a page's result and the one global it is published on.
 * Does not own: the spike report record (`@miltiadis/tools`, which adds id, title and the runtime
 * versions) or the pass criteria (each spike page).
 * Runs in: Electron renderer. Main reads `globalThis.__spikeResult` with `executeJavaScript`; no IPC
 * channel carries it, and none is added for it.
 */

/** What a spike page measured and decided. */
export interface SpikePageResult {
  /** `pass` when the page's criterion holds; `fallback-taken` when the plan's fallback stands in. */
  readonly outcome: 'pass' | 'fail' | 'fallback-taken';
  /** Numbers and facts by name. */
  readonly measured: Readonly<Record<string, number | boolean | string>>;
  /** A short note for the reader of the report. */
  readonly note: string;
}

/** Publishes the result where main polls for it. */
export function publishResult(result: SpikePageResult): void {
  (globalThis as { __spikeResult?: SpikePageResult }).__spikeResult = result;
}

/** Publishes a failure for an error the page itself hit. */
export function publishError(error: unknown): void {
  publishResult({
    outcome: 'fail',
    measured: {},
    note: `error: ${error instanceof Error ? error.message : String(error)}`.slice(0, 380),
  });
}
