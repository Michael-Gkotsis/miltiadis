/**
 * The handler of `clipboard:writeText` (M1 plan 7.4, 11).
 *
 * @remarks
 * Owns: passing the parsed text to the clipboard.
 * Does not own: the limits (`../../../ipc-contract/clipboard.ts`) or the sender check
 * (`../register.ts`).
 * Runs in: Electron main.
 */
import { ok } from '@miltiadis/domain';
import { clipboardWriteText } from '../../../ipc-contract/clipboard.ts';
import type { RegisterChannel } from '../register.ts';

/** Registers `clipboard:writeText` over `writeText`, Electron's `clipboard.writeText`. */
export function registerClipboardHandlers(
  register: RegisterChannel,
  writeText: (text: string) => Promise<void>,
): void {
  register(clipboardWriteText, async ({ text }) => {
    await writeText(text);
    return ok({});
  });
}
