/**
 * Main's side of the probe utility process (M0 plan 2.4, 2.7).
 *
 * @remarks
 * Owns: starting the process for one request, its one answer, and ending it.
 * Does not own: what the process does (`utility-entry.ts`) or recording a fault (the caller).
 * Runs in: Electron main.
 */
import { InvariantError, type ErrorFacts } from '@miltiadis/domain';
import { utilityProcess } from 'electron';
import type { UtilityReply, UtilityRequest } from './utility-messages.ts';

/** The reply to a request of the kind `K`. */
type ReplyTo<K extends UtilityRequest['kind']> = Extract<UtilityReply, { readonly kind: K }>;

/** A request takes a few seconds; a process that says nothing for this long is ended. */
const ANSWER_MS = 60_000;

/**
 * Starts a utility process on `entry`, gives it `request` and resolves with its answer. Rejects with
 * `InvariantError` `probe.utility-fault` when something in it was not caught (reported to `onFault`), and
 * `probe.utility-exit` when it ended without an answer, or was ended for giving none in a minute.
 */
export function askProbeUtility<R extends UtilityRequest>(
  entry: string,
  request: R,
  onFault: (facts: ErrorFacts) => void,
): Promise<ReplyTo<R['kind']>> {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(entry, [], { serviceName: 'Miltiadis probe' });
    const timer = setTimeout(() => child.kill(), ANSWER_MS);
    child.once('message', (message: UtilityReply) => {
      clearTimeout(timer);
      if (message.kind === 'fault') {
        onFault(message.facts);
        reject(new InvariantError('probe.utility-fault', { data: { name: message.facts.name } }));
      } else {
        // SAFETY: the process answers a request with the reply of its kind.
        resolve(message as ReplyTo<R['kind']>);
      }
      // Any second message ends it, which is a clean exit; `kill` would be logged as a crash.
      child.postMessage(null);
    });
    child.once('exit', (exitCode) => {
      clearTimeout(timer);
      // After an answer this changes nothing: the promise is settled.
      reject(new InvariantError('probe.utility-exit', { data: { exitCode } }));
    });
    child.postMessage(request);
  });
}
