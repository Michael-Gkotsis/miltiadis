import { AbortError, errorFacts, InvariantError, type ErrorFacts } from '@miltiadis/domain';
import type { FromWorker, ToWorker } from '../../../workers/protocol.ts';

/**
 * Starts a module worker from `url`, a bundled worker URL (`import url from './x.worker.ts?worker&url'`).
 */
export function startWorker(url: string): Worker {
  return new Worker(url, { type: 'module' });
}

/** What a request may take besides its message. */
export interface WorkerRequestOptions {
  /** Aborting ends the worker: a worker that computes cannot be interrupted in any other way. */
  readonly signal?: AbortSignal;
  /** Called at each step the request announces; the worker waits until it is done. */
  readonly onStep?: (label: string) => Promise<void> | void;
  /** What moves to the worker instead of being copied, such as an end of a message channel. */
  readonly transfer?: Transferable[];
}

/** Typed requests to one worker. */
export interface WorkerClient<Req, Reply> {
  /**
   * Sends `body` and resolves with its reply. Rejects with an `AbortError` when it is aborted or the
   * client is closed, and with an `InvariantError` `worker.fault` when the worker failed.
   */
  request(body: Req, options?: WorkerRequestOptions): Promise<Reply>;
  /** Ends the worker. Every open and every later request rejects. */
  close(): void;
}

/** What a client may be given. */
export interface WorkerClientOptions {
  /** Records what nothing in the worker caught (STD-ERR-02). The worker is ended first. */
  readonly onFault?: (source: string, facts: ErrorFacts) => void;
  /** Records an error after which the worker goes on. */
  readonly onNote?: (source: string, facts: ErrorFacts) => void;
  /** Starts the worker; a test passes its own. */
  readonly start?: (url: string) => Pick<Worker, 'postMessage' | 'addEventListener' | 'terminate'>;
}

interface Pending<Reply> {
  readonly resolve: (reply: Reply) => void;
  readonly reject: (error: Error) => void;
  readonly onStep: WorkerRequestOptions['onStep'];
}

/** Starts the worker at `url` and returns a client for it. */
export function createWorkerClient<Req, Reply>(
  url: string,
  { onFault, onNote, start = startWorker }: WorkerClientOptions = {},
): WorkerClient<Req, Reply> {
  const worker = start(url);
  const pending = new Map<number, Pending<Reply>>();
  let lastId = 0;
  let ended: Error | undefined;

  const post = (message: ToWorker<Req>, transfer: Transferable[] = []): void => {
    worker.postMessage(message, transfer);
  };
  const end = (reason: Error): void => {
    if (ended !== undefined) return;
    ended = reason;
    worker.terminate();
    for (const { reject } of pending.values()) reject(reason);
    pending.clear();
  };
  const fault = (source: string, facts: ErrorFacts): void => {
    if (ended !== undefined) return;
    end(new InvariantError('worker.fault', { data: { source, name: facts.name } }));
    onFault?.(source, facts);
  };

  worker.addEventListener('message', (event) => {
    // SAFETY: only our own worker posts here, and it posts through `serve`.
    const message = event.data as FromWorker<Reply>;
    if (message.type === 'fault') {
      fault(message.source, message.facts);
      return;
    }
    if (message.type === 'note') {
      onNote?.(message.source, message.facts);
      return;
    }
    const { id } = message;
    const open = pending.get(id);
    if (open === undefined) return;
    if (message.type === 'reply') {
      pending.delete(id);
      open.resolve(message.body);
      return;
    }
    Promise.resolve(open.onStep?.(message.label)).then(
      () => {
        if (ended === undefined) post({ type: 'resume', id });
      },
      (error: unknown) => {
        fault('worker-step', errorFacts(error));
      },
    );
  });
  // The worker reports its own errors; this one is a script that did not load or parse.
  worker.addEventListener('error', () => {
    fault('worker-load', { name: 'Error' });
  });

  return {
    request: (body, { signal, onStep, transfer } = {}) =>
      new Promise((resolve, reject) => {
        if (signal?.aborted === true) end(new AbortError());
        if (ended !== undefined) {
          reject(ended);
          return;
        }
        lastId += 1;
        const id = lastId;
        pending.set(id, { resolve, reject, onStep });
        signal?.addEventListener(
          'abort',
          () => {
            if (pending.has(id)) end(new AbortError());
          },
          { once: true },
        );
        post({ type: 'request', id, body }, transfer);
      }),
    close() {
      end(new AbortError('worker.closed'));
    },
  };
}
