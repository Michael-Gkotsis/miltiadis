/**
 * The handler of `export:saveFile` (M2 plan, T60).
 *
 * @remarks
 * Owns: answering whether the file was saved.
 * Does not own: the dialog and the writing (`../../export/save-file.ts`), the limits
 * (`../../../ipc-contract/export.ts`) or the sender check (`../register.ts`).
 * Runs in: Electron main.
 */
import { ok } from '@miltiadis/domain';
import { exportSaveFile } from '../../../ipc-contract/export.ts';
import type { SaveFileRequest } from '../../export/save-file.ts';
import type { RegisterChannel } from '../register.ts';

/** Registers `export:saveFile` over `save`. */
export function registerExportHandlers(
  register: RegisterChannel,
  save: (request: SaveFileRequest) => Promise<boolean>,
): void {
  register(exportSaveFile, async (request) => ok({ saved: await save(request) }));
}
