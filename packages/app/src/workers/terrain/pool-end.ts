/**
 * One worker of the terrain pool in the application (M2 plan 2.3).
 *
 * @remarks
 * Owns: `runPoolWorker`: attaching the kernels when the service says so, opening the packs that it names,
 * and running the chunks of its jobs.
 * Does not own: the work itself (`createTerrainWorker`).
 * Runs in: Web Worker.
 */
import type { ErrorFacts } from '@miltiadis/domain';
import { errorFacts, InvariantError } from '@miltiadis/domain';
import { createTerrainWorker, type TerrainWorker } from '@miltiadis/terrain';
import { attachKernels, type WorkerKernels } from '@miltiadis/terrain/kernels';
import type { PoolMessage, PoolReply } from '../terrain-messages.ts';
import { packBytes } from './pack-bytes.ts';

/** What the worker is given besides its channel. */
export interface PoolWorkerDeps {
  readonly get?: typeof fetch;
  /** Hears why the kernels in TypeScript took over, and of an error in a chunk, whose job has failed. */
  readonly onNote: (source: string, facts: ErrorFacts) => void;
  /** Lets other work of the thread run after each chunk; for a pool on the thread of a test. */
  readonly pause?: () => Promise<void>;
}

/** Follows the service at the other end of `port` until the pool is stopped. */
export function runPoolWorker(
  port: MessagePort,
  { get = fetch, onNote, pause }: PoolWorkerDeps,
): void {
  let mountId = '';
  let own: { readonly worker: TerrainWorker; readonly kernels: WorkerKernels; first: boolean };
  const reply = (message: PoolReply): void => {
    port.postMessage(message);
  };
  port.onmessage = ({ data }: MessageEvent<PoolMessage>): void => {
    if (data.kind === 'open') {
      ({ mountId } = data);
      void own.worker.open(data.pack, own.first).then((result) => {
        const { id } = own.kernels.set;
        reply({
          kind: 'opened',
          result: result.ok ? { ok: true, value: { kernels: id } } : result,
        });
      });
      return;
    }
    const { memory, module, worker } = data;
    const attached = attachKernels(memory, {
      ...(module === null ? {} : { module }),
      onFault: ({ code }) => {
        onNote('terrain-kernels', errorFacts(new InvariantError(code)));
      },
    });
    if (!attached.ok) {
      reply({ kind: 'attached', code: attached.error.code });
      return;
    }
    const kernels = attached.value;
    const bytes = packBytes(() => mountId, get);
    own = { kernels, worker: createTerrainWorker(kernels, bytes, worker), first: worker === 0 };
    reply({ kind: 'attached', code: null });
    const run = own.worker.run({
      onError: (error) => {
        onNote('terrain-job', errorFacts(error));
      },
      ...(pause === undefined ? {} : { pause }),
    });
    void run.then(() => {
      port.close();
    });
  };
}
