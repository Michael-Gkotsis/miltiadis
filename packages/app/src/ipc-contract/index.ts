/**
 * The IPC contract: every channel between the renderer and main, declared once (M0 plan 7.4;
 * STD-SEC-06).
 *
 * @remarks
 * Owns: the public surface of the contract and `ALL_CHANNELS`, which the contract test walks.
 * Does not own: registration (`../main/ipc/`), the bridge (`../preload/`) or the typed clients
 * (`../renderer/shared/api/`).
 * Runs in: Electron main and renderer. The preload imports `names.ts` alone.
 *
 * No channel takes a path, SQL text or a table name.
 */
import { appRestart, getBuildInfo } from './app.ts';
import { clipboardWriteText } from './clipboard.ts';
import { diagnosticsExport, diagnosticsLog } from './diagnostics.ts';
import {
  libraryAddRoot,
  libraryListProblems,
  libraryListRoots,
  libraryRemoveRoot,
  libraryRescan,
} from './library.ts';
import {
  packsClose,
  packsGet,
  packsList,
  packsOpen,
  packsOpenFolder,
  packsRecent,
} from './packs.ts';
import { perfMark } from './perf.ts';
import { probeBegin, probeFinish, probeSample } from './probe.ts';
import { settingsGet, settingsSet } from './settings.ts';

export type { AnyChannel, Channel, RequestOf, ResponseOf } from './define-channel.ts';
export { defineChannel } from './define-channel.ts';
export type { IpcError, IpcReply, PackErrorCode } from './errors.ts';
export { replySchema } from './errors.ts';
export type { ChannelName } from './names.ts';
export type { LibraryRoot } from './library.ts';
export type { ItemId } from './packs.ts';
export { catalogueChanged } from './packs.ts';
export { diagnosticsFault, type FaultSource } from './diagnostics.ts';
export { CHANNEL_NAMES, EVENT_NAMES } from './names.ts';
export { settingsChanged } from './settings.ts';
export {
  appRestart,
  clipboardWriteText,
  diagnosticsExport,
  diagnosticsLog,
  getBuildInfo,
  libraryAddRoot,
  libraryListProblems,
  libraryListRoots,
  libraryRemoveRoot,
  libraryRescan,
  packsClose,
  packsGet,
  packsList,
  packsOpen,
  packsOpenFolder,
  packsRecent,
  perfMark,
  probeBegin,
  probeFinish,
  probeSample,
  settingsGet,
  settingsSet,
};

/** Every request channel, in the order of `CHANNEL_NAMES`. */
export const ALL_CHANNELS = [
  getBuildInfo,
  appRestart,
  settingsGet,
  settingsSet,
  perfMark,
  diagnosticsLog,
  diagnosticsExport,
  probeBegin,
  probeSample,
  probeFinish,
  packsList,
  packsGet,
  packsRecent,
  packsOpen,
  packsOpenFolder,
  packsClose,
  libraryListRoots,
  libraryAddRoot,
  libraryRemoveRoot,
  libraryRescan,
  libraryListProblems,
  clipboardWriteText,
] as const;
