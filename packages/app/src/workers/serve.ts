/**
 * The worker's end of the message protocol, and its top-level handlers (M0 plan 7.6; STD-ERR-02).
 *
 * @remarks
 * Owns: `serve`: answering each request once, waiting at a step until the window has handled it, and
 * reporting an error or a rejection that nothing in the worker caught.
 * Does not own: the envelope (`protocol.ts`), what a worker does with a request (its entry) or writing
 * the diagnostics log (main).
 * Runs in: Web Worker. It takes the worker's scope as an argument, so a test needs no worker.
 *
 * SECURITY: a fault leaves as a class name, a code and a place only (`errorFacts`; STD-LOG-02).
 */
import { errorFacts } from '@miltiadis/domain';
import type { FromWorker, ToWorker } from './protocol.ts';

/** Tells the window that the request is at the step `label`, and waits until it has handled that. */
export type Step = (label: string) => Promise<void>;

/** The part of a worker's global scope that `serve` uses. */
export interface WorkerScope {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: 'message', listener: (event: { readonly data: unknown }) => void): void;
  addEventListener(
    type: 'error',
    listener: (event: { readonly error?: unknown; preventDefault(): void }) => void,
  ): void;
  addEventListener(
    type: 'unhandledrejection',
    listener: (event: { readonly reason?: unknown; preventDefault(): void }) => void,
  ): void;
}

/**
 * Serves the requests that arrive at `scope` with `handle`. An error that `handle` throws is a fault of
 * the worker: a failure the caller can expect is a reply. What `movedOf` names of a reply moves to the
 * window instead of being copied.
 */
export function serve<Reply>(
  scope: WorkerScope,
  handle: (request: unknown, step: Step) => Promise<Reply>,
  movedOf: (reply: Reply) => Transferable[] = () => [],
): void {
  const waiting = new Map<number, () => void>();
  const send = (message: FromWorker<Reply>, moved: Transferable[] = []): void => {
    scope.postMessage(message, moved);
  };

  scope.addEventListener('message', ({ data }) => {
    // SAFETY: only the worker client posts here; the request itself is parsed by `handle`.
    const message = data as ToWorker<unknown>;
    const { id } = message;
    if (message.type === 'resume') {
      waiting.get(id)?.();
      waiting.delete(id);
      return;
    }
    const step: Step = (label) =>
      new Promise((resolve) => {
        waiting.set(id, resolve);
        send({ type: 'step', id, label });
      });
    void handle(message.body, step).then((body) => {
      send({ type: 'reply', id, body }, movedOf(body));
    });
  });
  // Handled here, where the error object is: the window would see only its message.
  scope.addEventListener('error', (event) => {
    event.preventDefault();
    send({ type: 'fault', source: 'worker-error', facts: errorFacts(event.error) });
  });
  scope.addEventListener('unhandledrejection', (event) => {
    event.preventDefault();
    send({ type: 'fault', source: 'worker-rejection', facts: errorFacts(event.reason) });
  });
}
