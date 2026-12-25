/**
 * Opening a file with drawings of another map program over the bridge (M2 plan, T128).
 *
 * @remarks
 * Owns: `createIpcDrawings`, the typed call of `drawings:openFile`.
 * Does not own: the channel (`ipc-contract/`) or reading what the file says.
 * Runs in: Electron renderer.
 */
import { drawingsOpenFile } from '../../../ipc-contract/drawings.ts';
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

export interface DrawingFiles {
  /** Asks the planner for a file. */
  readonly openFile: () => Promise<IpcReply<typeof drawingsOpenFile>>;
}

/** Makes the calls through `bridge`; whoever uses them loads their schemas. */
export function createIpcDrawings(bridge: Bridge = window.bridge): DrawingFiles {
  return { openFile: () => receive(drawingsOpenFile, () => bridge.drawings.openFile()) };
}
