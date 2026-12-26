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
 * No channel takes SQL text or a table name, and a path is taken only where the preload fills it in
 * (`packs:openDropped`, `newPack:addDropped`, `sheets:choose`).
 */
import { appRestart, getBuildInfo } from './app.ts';
import { clipboardWriteText } from './clipboard.ts';
import { diagnosticsExport, diagnosticsLog } from './diagnostics.ts';
import { drawingsOpenFile } from './drawings.ts';
import { exportSaveFile, exportVideo } from './export.ts';
import {
  libraryAddRoot,
  libraryListProblems,
  libraryListRoots,
  libraryRemoveRoot,
  libraryRescan,
} from './library.ts';
import {
  newPackAddDropped,
  newPackAddKept,
  newPackAnswer,
  newPackBuild,
  newPackCancel,
  newPackChooseFiles,
  newPackForgetArea,
  newPackJoin,
  newPackLookAtJoin,
  newPackPreview,
  newPackResume,
  newPackUnfinished,
} from './new-pack.ts';
import {
  packsCancelUnpack,
  packsClose,
  packsDelete,
  packsAddHeights,
  packsRemoveHeights,
  packsGet,
  packsList,
  packsOpen,
  packsOpenOverview,
  packsOpenDropped,
  packsOpenFolder,
  packsOpenZip,
  packsRecent,
} from './packs.ts';
import { perfMark } from './perf.ts';
import { printBegin, printCancel, printPage, printSavePdf, printSend } from './print.ts';
import { probeBegin, probeFinish, probeSample } from './probe.ts';
import {
  projectsAutosave,
  projectsChangeVersion,
  projectsCreate,
  projectsGoBack,
  projectsKeepVersion,
  projectsList,
  projectsOpen,
  projectsOpenFile,
  projectsOpenVersion,
  projectsRemove,
  projectsSaveFile,
  projectsVersions,
} from './projects.ts';
import { settingsGet, settingsSet } from './settings.ts';
import {
  sheetsBuild,
  sheetsCancel,
  sheetsChange,
  sheetsChoose,
  sheetsLook,
  sheetsPrepare,
  sheetsRemove,
} from './sheets.ts';

export type { AnyChannel, Channel, RequestOf, ResponseOf } from './define-channel.ts';
export { defineChannel } from './define-channel.ts';
export type { IpcError, IpcReply, PackErrorCode, ZipErrorCode } from './errors.ts';
export { replySchema } from './errors.ts';
export type { DrawingFileFault } from './drawings.ts';
export type { ChannelName } from './names.ts';
export type { LibraryRoot } from './library.ts';
export type { ItemId } from './packs.ts';
export { sheetTileUrl, SHEET_VIEW_TILE_PX } from './sheets.ts';
export type {
  ChosenSheet,
  PreparedSheet,
  RefusedSheet,
  SheetDrawing,
  SheetFault,
  SheetPage,
} from './sheets.ts';
export type {
  OpenedProject,
  ProjectChange,
  ProjectErrorCode,
  ProjectFileFacts,
  ProjectRow,
  ProjectVersionRow,
} from './projects.ts';
export { catalogueChanged, packUnpacking } from './packs.ts';
export { newPackProgress } from './new-pack.ts';
export { diagnosticsFault, type FaultSource } from './diagnostics.ts';
export { CHANNEL_NAMES, EVENT_NAMES } from './names.ts';
export { settingsChanged } from './settings.ts';
export {
  appRestart,
  clipboardWriteText,
  diagnosticsExport,
  diagnosticsLog,
  drawingsOpenFile,
  exportSaveFile,
  exportVideo,
  getBuildInfo,
  libraryAddRoot,
  libraryListProblems,
  libraryListRoots,
  libraryRemoveRoot,
  libraryRescan,
  newPackAddDropped,
  newPackAddKept,
  newPackAnswer,
  newPackBuild,
  newPackCancel,
  newPackChooseFiles,
  newPackForgetArea,
  newPackJoin,
  newPackLookAtJoin,
  newPackPreview,
  newPackResume,
  newPackUnfinished,
  packsCancelUnpack,
  packsClose,
  packsDelete,
  packsAddHeights,
  packsRemoveHeights,
  packsGet,
  packsList,
  packsOpen,
  packsOpenOverview,
  packsOpenDropped,
  packsOpenFolder,
  packsOpenZip,
  packsRecent,
  perfMark,
  printBegin,
  printCancel,
  printPage,
  printSavePdf,
  printSend,
  probeBegin,
  probeFinish,
  probeSample,
  settingsGet,
  settingsSet,
  projectsList,
  projectsCreate,
  projectsOpen,
  projectsOpenFile,
  projectsAutosave,
  projectsSaveFile,
  projectsRemove,
  projectsVersions,
  projectsKeepVersion,
  projectsChangeVersion,
  projectsGoBack,
  projectsOpenVersion,
  sheetsBuild,
  sheetsCancel,
  sheetsChange,
  sheetsChoose,
  sheetsLook,
  sheetsPrepare,
  sheetsRemove,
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
  packsOpenOverview,
  packsOpenFolder,
  packsOpenZip,
  packsOpenDropped,
  packsCancelUnpack,
  packsClose,
  packsDelete,
  packsAddHeights,
  packsRemoveHeights,
  newPackChooseFiles,
  newPackAddDropped,
  newPackAddKept,
  newPackAnswer,
  newPackPreview,
  newPackBuild,
  newPackCancel,
  newPackLookAtJoin,
  newPackJoin,
  newPackUnfinished,
  newPackResume,
  newPackForgetArea,
  libraryListRoots,
  libraryAddRoot,
  libraryRemoveRoot,
  libraryRescan,
  libraryListProblems,
  clipboardWriteText,
  drawingsOpenFile,
  exportSaveFile,
  exportVideo,
  projectsList,
  projectsCreate,
  projectsOpen,
  projectsOpenFile,
  projectsAutosave,
  projectsSaveFile,
  projectsRemove,
  projectsVersions,
  projectsKeepVersion,
  projectsChangeVersion,
  projectsGoBack,
  projectsOpenVersion,
  printBegin,
  printPage,
  printSavePdf,
  printSend,
  printCancel,
  sheetsChoose,
  sheetsLook,
  sheetsPrepare,
  sheetsBuild,
  sheetsCancel,
  sheetsChange,
  sheetsRemove,
] as const;
