/**
 * The handlers of the `print:` channels (ADR-0083).
 *
 * @remarks
 * Owns: turning the answers of the print service into replies.
 * Does not own: the jobs (`../../print/print-service.ts`), the limits (`../../../ipc-contract/print.ts`)
 * or the sender check (`../register.ts`).
 * Runs in: Electron main.
 */
import { err, ok, type Result } from '@miltiadis/domain';
import type { IpcError, PrintErrorCode } from '../../../ipc-contract/errors.ts';
import {
  printBegin,
  printCancel,
  printPage,
  printSavePdf,
  printSend,
} from '../../../ipc-contract/print.ts';
import type { PrintService } from '../../print/print-service.ts';
import type { RegisterChannel } from '../register.ts';

const MESSAGES: Readonly<Record<PrintErrorCode, string>> = {
  'print.no-job': 'the job is gone, has no page, or this is not its next page',
  'print.busy': 'the job is being saved or printed',
  'print.no-printer': 'the system could not print',
  'print.failed': 'the pages were not laid out or not written',
  'user.cancelled': 'the job was cancelled',
};

/** `result` with `answer` of its value, or with the error that crosses IPC. */
function reply<T, A>(
  result: Result<T, PrintErrorCode>,
  answer: (value: T) => A,
): Result<A, IpcError> {
  if (result.ok) return ok(answer(result.value));
  return err({ code: result.error, message: MESSAGES[result.error] });
}

/** Registers the five channels over `service`. */
export function registerPrintHandlers(register: RegisterChannel, service: PrintService): void {
  register(printBegin, (setup) => ok({ job: service.begin(setup) }));
  register(printPage, (page) => reply(service.addPage(page), () => ({})));
  register(printSavePdf, async ({ job, name }) =>
    reply(await service.savePdf(job, name), (saved) => ({ saved })),
  );
  register(printSend, async ({ job }) => reply(await service.send(job), (sent) => ({ sent })));
  register(printCancel, ({ job }) => {
    service.cancel(job);
    return ok({});
  });
}
