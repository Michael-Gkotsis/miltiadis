/**
 * Spike S-05: the buffer ceilings and what happens at the limit (M0 plan 4.9, 10.4).
 *
 * @remarks
 * Owns: the page's half: the probe worker's search for the three ceilings, up to the cap that main puts
 * into the page's fragment. An attempt that ends the process leaves no result, which fails the spike
 * after the last step on the console. The cap can lie below the limit, so one attempt far above any
 * limit shows how the limit answers.
 * Does not own: the search (`workers/probe/buffers.ts`), the cap, or the commit question of WASM-14,
 * which main measures on the memory this page makes for it (`main/spike/s05-commit.ts`).
 * Runs in: Electron renderer (sandboxed).
 */
import { askProbeWorker, startProbeWorker } from './probe-client.ts';
import { publishError, publishResult } from './spike-result.ts';

/** Asks for a terabyte: `exception` is the one good answer. */
function beyondTheLimit(): 'exception' | 'allocated' {
  try {
    return new SharedArrayBuffer(2 ** 40).byteLength > 0 ? 'allocated' : 'exception';
  } catch {
    return 'exception';
  }
}

try {
  const capBytes = Number(location.hash.slice(1));
  const worker = startProbeWorker();
  let steps = 0;
  const started = performance.now();
  const { part } = await askProbeWorker(
    worker,
    { kind: 'buffers', capBytes },
    {
      onStep: (label) => {
        steps += 1;
        console.log(`S-05 ${label}`);
      },
    },
  );
  worker.close();
  const beyondLimit = beyondTheLimit();
  const measuredAll = part.maxSingleSharedBytes > 0 && part.maxWasmSharedPages > 0;
  publishResult({
    outcome: measuredAll && beyondLimit === 'exception' ? 'pass' : 'fail',
    measured: {
      capBytes,
      ...part,
      beyondLimit,
      attempts: steps,
      ms: Math.round(performance.now() - started),
    },
    note: 'the limit is an exception; no attempt ended the process',
  });
} catch (error) {
  publishError(error);
}
