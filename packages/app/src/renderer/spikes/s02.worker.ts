/**
 * Spike S-02, worker side: waits on the shared memory and adds to one word of it (M0 plan 10.4).
 *
 * @remarks
 * Owns: each worker's half of the S-02 criterion. The page starts two of these.
 * Does not own: the page half (`s02.ts`) or the verdict.
 * Runs in: a dedicated Web Worker started from `app://bundle`.
 */
import { ADDS_PER_WORKER, COUNTER, GATE, READY } from './s02-layout.ts';

onmessage = (event: MessageEvent<WebAssembly.Memory>): void => {
  const buffer = event.data.buffer;
  const words = new Int32Array(buffer);
  Atomics.add(words, READY, 1);
  // The gate stays 0: only a notify ends this wait, so `ok` proves that wait and notify work.
  const waited = Atomics.wait(words, GATE, 0, 10_000);
  for (let i = 0; i < ADDS_PER_WORKER; i += 1) Atomics.add(words, COUNTER, 1);
  postMessage({ shared: buffer instanceof SharedArrayBuffer, waited });
};
