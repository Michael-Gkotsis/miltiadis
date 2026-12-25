/**
 * Laying out, saving and printing pages over the bridge (ADR-0083).
 *
 * @remarks
 * Owns: `createIpcPrint`, the typed calls of the `print:` channels.
 * Does not own: the channels (`ipc-contract/`) or composing the pages.
 * Runs in: Electron renderer.
 */
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import {
  printBegin,
  printCancel,
  printPage,
  printSavePdf,
  printSend,
} from '../../../ipc-contract/print.ts';
import type { RequestOf } from '../../../ipc-contract/define-channel.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

export interface PagePrint {
  /** Starts a job; the last one is given up. */
  readonly begin: (setup: RequestOf<typeof printBegin>) => Promise<IpcReply<typeof printBegin>>;
  /** Hands over the next page, whose pictures it names with `pictureName`. */
  readonly addPage: (page: RequestOf<typeof printPage>) => Promise<IpcReply<typeof printPage>>;
  readonly savePdf: (job: string, name: string) => Promise<IpcReply<typeof printSavePdf>>;
  readonly send: (job: string) => Promise<IpcReply<typeof printSend>>;
  readonly cancel: (job: string) => Promise<IpcReply<typeof printCancel>>;
}

/** Makes the printing that talks to main through `bridge`. */
export function createIpcPrint(bridge: Bridge = window.bridge): PagePrint {
  return {
    begin: (setup) => receive(printBegin, () => bridge.print.begin(setup)),
    addPage: (page) => receive(printPage, () => bridge.print.page(page)),
    savePdf: (job, name) => receive(printSavePdf, () => bridge.print.savePdf(job, name)),
    send: (job) => receive(printSend, () => bridge.print.send(job)),
    cancel: (job) => receive(printCancel, () => bridge.print.cancel(job)),
  };
}
