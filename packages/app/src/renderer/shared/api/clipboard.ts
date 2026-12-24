/**
 * The clipboard over the bridge (M1 plan 7.4).
 *
 * @remarks
 * Owns: `createIpcClipboard`, the typed call of `clipboard:writeText`.
 * Does not own: the channel (`ipc-contract/`) or what is written.
 * Runs in: Electron renderer.
 */
import { clipboardWriteText } from '../../../ipc-contract/clipboard.ts';
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

/** What the window can do with the clipboard: write it. */
export interface Clipboard {
  readonly writeText: (text: string) => Promise<IpcReply<typeof clipboardWriteText>>;
}

/** Makes the clipboard that talks to main through `bridge`. */
export function createIpcClipboard(bridge: Bridge): Clipboard {
  return {
    writeText: (text) => receive(clipboardWriteText, () => bridge.clipboard.writeText(text)),
  };
}
