/**
 * The handler of `drawings:openFile` (M2 plan, T128).
 *
 * @remarks
 * Owns: nothing but the answer.
 * Does not own: the dialog and the reading (`../../exchange/drawing-file.ts`) or the sender check
 * (`../register.ts`).
 * Runs in: Electron main.
 */
import { ok } from '@miltiadis/domain';
import { drawingsOpenFile } from '../../../ipc-contract/drawings.ts';
import { openDrawingFile } from '../../exchange/drawing-file.ts';
import type { RegisterChannel } from '../register.ts';

/** Registers `drawings:openFile`; `choose` asks the person for the file. */
export function registerDrawingHandlers(
  register: RegisterChannel,
  choose: () => Promise<string | null>,
): void {
  register(drawingsOpenFile, async () => ok(await openDrawingFile(choose)));
}
