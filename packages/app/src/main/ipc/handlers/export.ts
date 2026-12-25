/**
 * The handlers of `export:saveFile` and `export:video` (M2 plan, T60 and T102).
 *
 * @remarks
 * Owns: answering whether the file was saved, or the step done.
 * Does not own: the dialog and the writing (`../../export/`), the limits
 * (`../../../ipc-contract/export.ts`) or the sender check (`../register.ts`).
 * Runs in: Electron main.
 */
import { ok } from '@miltiadis/domain';
import { exportSaveFile, exportVideo } from '../../../ipc-contract/export.ts';
import type { SaveFileRequest } from '../../export/save-file.ts';
import type { VideoSaver } from '../../export/video-file.ts';
import type { RegisterChannel } from '../register.ts';

/** Registers `export:saveFile` over `save` and `export:video` over `video`. */
export function registerExportHandlers(
  register: RegisterChannel,
  save: (request: SaveFileRequest) => Promise<boolean>,
  video: VideoSaver,
): void {
  register(exportSaveFile, async (request) => ok({ saved: await save(request) }));
  register(exportVideo, async ({ step }) => ok({ done: await video.take(step) }));
}
