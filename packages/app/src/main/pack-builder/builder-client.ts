/**
 * Main's side of the pack builder process (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: starting a process for one request, handing on how far it is, its one answer, stopping it and
 * ending it.
 * Does not own: what the process does (`builder-entry.ts`) or what follows from an answer (`pack-maker.ts`).
 * Runs in: Electron main.
 */
import { InvariantError } from '@miltiadis/domain';
import { utilityProcess } from 'electron';
import type { NewPackProgress } from '../../ipc-contract/new-pack.ts';
import type {
  BuilderMessage,
  BuilderOrder,
  BuilderReply,
  BuilderRequest,
} from './builder-messages.ts';

/** Asks a builder process; one that dies without an answer rejects. */
export type AskBuilder = (
  request: BuilderRequest,
  tell: (progress: NewPackProgress) => void,
  signal: AbortSignal,
) => Promise<BuilderReply>;

/** A stopped process ends its program and answers at once; one that does not is ended. */
const STOP_MS = 10_000;

/** Makes the function that starts `entry` for each request. */
export function createBuilderClient(entry: string): AskBuilder {
  return (request, tell, signal) =>
    new Promise((resolve, reject) => {
      const child = utilityProcess.fork(entry, [], { serviceName: 'Miltiadis pack builder' });
      let timer: NodeJS.Timeout | undefined;
      const order = (what: BuilderOrder): void => {
        child.postMessage(what);
      };
      const stop = (): void => {
        order('stop');
        timer = setTimeout(() => child.kill(), STOP_MS);
      };
      child.on('message', (message: BuilderMessage) => {
        if (message.kind === 'progress') {
          tell(message.progress);
          return;
        }
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        resolve(message);
        order('end');
      });
      child.once('exit', (exitCode) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        // After an answer this changes nothing: the promise is settled.
        reject(new InvariantError('pack-builder.exit', { data: { exitCode } }));
      });
      child.postMessage(request);
      if (signal.aborted) stop();
      else signal.addEventListener('abort', stop, { once: true });
    });
}
