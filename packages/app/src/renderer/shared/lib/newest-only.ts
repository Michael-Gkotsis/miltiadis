/**
 * Runs a slow question for what changes faster than it is answered.
 *
 * @remarks
 * Owns: `newestOnly`: one run at a time, and after it only the newest of what came meanwhile.
 * Does not own: the question.
 * Runs in: Electron renderer.
 */
export function newestOnly<T>(run: (input: T) => Promise<void>): (input: T) => void {
  let next: { readonly input: T } | null = null;
  let isRunning = false;
  const go = async (): Promise<void> => {
    if (isRunning) return;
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
  return (input) => {
    next = { input };
    void go();
  };
}
