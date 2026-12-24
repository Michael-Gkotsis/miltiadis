/**
 * The terrain workers of the application (M2 plan 2.1, 2.3).
 *
 * @remarks
 * Owns: how many workers there are, starting the service and its pool, the message channels between
 * them, and ending them all when one fails.
 * Does not own: what they answer (`terrain-client.ts` asks) or what they do (`../../../workers/terrain/`).
 * Runs in: Electron renderer.
 */
import { InvariantError, type ErrorFacts, type SettingValue } from '@miltiadis/domain';
import type {
  TerrainAnswers,
  TerrainEngine,
  TerrainMessage,
  TerrainQuestion,
  TerrainReply,
  TerrainStart,
} from '../../../workers/terrain-messages.ts';
import workerUrl from '../../../workers/terrain.worker.ts?worker&url';
import { createWorkerClient, type WorkerClient, type WorkerClientOptions } from './client.ts';

/** What the workers are started with. */
export interface TerrainHostOptions {
  readonly kernelSet: SettingValue<'terrain.kernelSet'>;
  readonly memoryClass: SettingValue<'terrain.memoryClass'>;
  /** Records what went wrong in a worker. */
  readonly onFault: (source: string, facts: ErrorFacts) => void;
  /** The workers have ended after a fault, and every open question was rejected. */
  readonly onEnded: () => void;
}

/** What starts a worker and what the machine has; a test passes its own. */
export interface TerrainHostDeps {
  readonly start?: WorkerClientOptions['start'];
  readonly workers?: number;
  readonly module?: () => Promise<WebAssembly.Module>;
}

/** The running workers. */
export interface TerrainHost {
  readonly engine: TerrainEngine;
  ask<Q extends TerrainQuestion>(question: Q): Promise<TerrainAnswers[Q['kind']]>;
  close(): void;
}

/** Half of the physical cores, of which there are half as many as threads; 1 to 4. */
export const terrainWorkers = (threads: number): number =>
  Math.min(4, Math.max(1, Math.floor(threads / 4)));

const compile = (): Promise<WebAssembly.Module> =>
  WebAssembly.compileStreaming(fetch(new URL('/kernels.wasm', location.origin)));

/** A browser says how much memory there is in whole powers of two GiB; without a word, 8. */
const GIB = 1_073_741_824;
const memoryOf = (navigator: Navigator & { readonly deviceMemory?: number }): number =>
  (navigator.deviceMemory ?? 8) * GIB;

/**
 * Starts the workers.
 *
 * @throws InvariantError with the worker's code when the service cannot start, as without memory.
 */
export async function startTerrainHost(
  { kernelSet, memoryClass, onFault, onEnded }: TerrainHostOptions,
  { start, workers, module = compile }: TerrainHostDeps = {},
): Promise<TerrainHost> {
  const count = workers ?? terrainWorkers(navigator.hardwareConcurrency);
  // A module that does not compile leaves the kernels in TypeScript, which give the same answers.
  const compiled = kernelSet === 'ts' ? null : await module().catch(() => null);

  const clients: WorkerClient<TerrainMessage, TerrainReply>[] = [];
  const close = (): void => {
    for (const client of clients) client.close();
  };
  const client = (): WorkerClient<TerrainMessage, TerrainReply> => {
    const made = createWorkerClient<TerrainMessage, TerrainReply>(workerUrl, {
      ...(start === undefined ? {} : { start }),
      onNote: onFault,
      onFault(source, facts) {
        // Without one of them jobs would wait for ever.
        close();
        onFault(source, facts);
        onEnded();
      },
    });
    clients.push(made);
    return made;
  };

  const ports: MessagePort[] = [];
  const pool = Array.from({ length: count }, () => {
    const { port1, port2 } = new MessageChannel();
    ports.push(port1);
    return client().request({ kind: 'start-pool', port: port2 }, { transfer: [port2] });
  });
  const service = client();
  const message: TerrainStart = {
    kind: 'start-service',
    ports,
    module: compiled,
    memoryClass,
    totalBytes: memoryOf(navigator),
    // Windows counts a reservation against its limit at once.
    isReservationCharged: navigator.userAgent.includes('Windows'),
  };
  try {
    const [reply] = await Promise.all([service.request(message, { transfer: ports }), ...pool]);
    if (reply.kind === 'failed') throw new InvariantError(reply.code);
    if (reply.kind !== 'service-started') throw new InvariantError('terrain.not-started');
    return {
      engine: reply.engine,
      async ask(question) {
        const answer = await service.request(question);
        if (answer.kind !== 'answer') throw new InvariantError('terrain.answer');
        // SAFETY: the service answers a question with the answer of its kind.
        return answer.value as never;
      },
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}
