/**
 * Runs a slow question for what changes faster than it is answered.
 *
 * @remarks
 * Owns: `newestOnly`: one run at a time, and after it only the newest of what came meanwhile.
 * Does not own: the question.
 * Runs in: Electron renderer.
 */
export interface NewestOnly<T> {
  (input: T): void;
  /** Resolves once nothing runs and nothing waits. */
  readonly idle: () => Promise<void>;
}

/** `run` made to answer only the newest of what is asked while it is busy. */
export function newestOnly<T>(run: (input: T) => Promise<void>): NewestOnly<T> {
  let next: { readonly input: T } | null = null;
  let isRunning = false;
  let running = Promise.resolve();
  const go = async (): Promise<void> => {
    isRunning = true;
    try {
      while (next !== null) {
        const { input } = next;
        next = null;
        await run(input);
      }
    } finally {
      isRunning = false;
    }
  };
  const ask = (input: T): void => {
    next = { input };
    if (!isRunning) running = go();
  };
  return Object.assign(ask, { idle: () => running });
}
