/**
 * Sleeping on a word of shared memory without stopping the thread.
 *
 * @remarks
 * Owns: `untilChanged`.
 * Does not own: what the word means; waking (whoever changes it calls `Atomics.notify`).
 * Runs in: terrain workers, the thread of the scheduler, the simulation worker, Node.
 */

/** The part of `Atomics` that TypeScript's library for ES2024 leaves to a separate file. */
interface AsyncAtomics {
  waitAsync(
    words: Int32Array,
    index: number,
    value: number,
  ): { readonly async: false } | { readonly async: true; readonly value: Promise<string> };
}

/**
 * Resolves when `words[index]` is no longer `value`, or when somebody notified it.
 *
 * @remarks
 * It does not keep a Node thread alive by itself.
 */
export async function untilChanged(words: Int32Array, index: number, value: number): Promise<void> {
  // SAFETY: V8 has it since version 8.7, in Node and in every worker of the application.
  const wait = (Atomics as unknown as AsyncAtomics).waitAsync(words, index, value);
  if (wait.async) await wait.value;
}
