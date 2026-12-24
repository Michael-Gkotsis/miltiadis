/**
 * The envelope of every message between the window and a worker (M0 plan 7.6).
 *
 * @remarks
 * Owns: `ToWorker` and `FromWorker`: a request and its reply under one id, the steps of a long
 * request, and a worker's report of what nothing in it caught.
 * Does not own: the messages of one worker (`probe-messages.ts`), the window's end
 * (`../renderer/shared/worker-client/`) or the worker's end (`serve.ts`).
 * Runs in: types only; the window and the workers import them.
 *
 * THREAD: a step is answered before the worker goes on. So what the window does at a step (writing a
 * marker before an allocation that may end the process) has happened when the worker acts.
 */
import type { ErrorFacts } from '@miltiadis/domain';

/** What the window sends. */
export type ToWorker<Req> =
  | { readonly type: 'request'; readonly id: number; readonly body: Req }
  | { readonly type: 'resume'; readonly id: number };

/** What a worker sends. */
export type FromWorker<Reply> =
  | { readonly type: 'reply'; readonly id: number; readonly body: Reply }
  | { readonly type: 'step'; readonly id: number; readonly label: string }
  | { readonly type: 'fault'; readonly source: string; readonly facts: ErrorFacts }
  /** An error that the worker has dealt with and goes on after; the window only records it. */
  | { readonly type: 'note'; readonly source: string; readonly facts: ErrorFacts };
