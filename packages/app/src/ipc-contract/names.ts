/**
 * The names of the IPC channels and events (M0 plan 7.4).
 *
 * @remarks
 * Owns: the one list of channel names, which the channel declarations and the preload both read.
 * Does not own: the schemas (`app.ts`, `settings.ts`, `perf.ts`, `diagnostics.ts`, `probe.ts`,
 * `packs.ts`, `new-pack.ts`, `library.ts`, `clipboard.ts`,
 * `export.ts`, `drawings.ts`, `projects.ts`, `print.ts`, `sheets.ts`).
 * Runs in: Electron main, preload and renderer. No imports.
 *
 * INVARIANT: this file imports nothing. It is the only file of the contract the preload loads, so no
 * schema library reaches the preload bundle.
 *
 * SECURITY: a new name is a new way into the main process and needs the owner.
 */

/** The request channels: the renderer asks, main answers. */
export const CHANNEL_NAMES = {
  getBuildInfo: 'app:getBuildInfo',
  appRestart: 'app:restart',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  perfMark: 'perf:mark',
  diagnosticsLog: 'diagnostics:log',
  diagnosticsExport: 'diagnostics:export',
  probeBegin: 'probe:begin',
  probeSample: 'probe:sample',
  probeFinish: 'probe:finish',
  packsList: 'packs:list',
  packsGet: 'packs:get',
  packsRecent: 'packs:recent',
  packsOpen: 'packs:open',
  packsOpenOverview: 'packs:openOverview',
  packsOpenFolder: 'packs:openFolder',
  packsOpenZip: 'packs:openZip',
  packsOpenDropped: 'packs:openDropped',
  packsCancelUnpack: 'packs:cancelUnpack',
  packsClose: 'packs:close',
  packsDelete: 'packs:delete',
  packsAddHeights: 'packs:addHeights',
  packsRemoveHeights: 'packs:removeHeights',
  newPackChooseFiles: 'newPack:chooseFiles',
  newPackAddDropped: 'newPack:addDropped',
  newPackAddKept: 'newPack:addKept',
  newPackAnswer: 'newPack:answer',
  newPackPreview: 'newPack:preview',
  newPackBuild: 'newPack:build',
  newPackCancel: 'newPack:cancel',
  newPackLookAtJoin: 'newPack:lookAtJoin',
  newPackJoin: 'newPack:join',
  newPackUnfinished: 'newPack:unfinished',
  newPackResume: 'newPack:resume',
  newPackForgetArea: 'newPack:forgetArea',
  libraryListRoots: 'library:listRoots',
  libraryAddRoot: 'library:addRoot',
  libraryRemoveRoot: 'library:removeRoot',
  libraryRescan: 'library:rescan',
  libraryListProblems: 'library:listProblems',
  clipboardWriteText: 'clipboard:writeText',
  drawingsOpenFile: 'drawings:openFile',
  exportSaveFile: 'export:saveFile',
  exportVideo: 'export:video',
  projectsList: 'projects:list',
  projectsCreate: 'projects:create',
  projectsOpen: 'projects:open',
  projectsOpenFile: 'projects:openFile',
  projectsAutosave: 'projects:autosave',
  projectsSaveFile: 'projects:saveFile',
  projectsRemove: 'projects:remove',
  projectsVersions: 'projects:versions',
  projectsKeepVersion: 'projects:keepVersion',
  projectsChangeVersion: 'projects:changeVersion',
  projectsGoBack: 'projects:goBack',
  projectsOpenVersion: 'projects:openVersion',
  printBegin: 'print:begin',
  printPage: 'print:page',
  printSavePdf: 'print:savePdf',
  printSend: 'print:send',
  printCancel: 'print:cancel',
  sheetsChoose: 'sheets:choose',
  sheetsLook: 'sheets:look',
  sheetsPrepare: 'sheets:prepare',
  sheetsBuild: 'sheets:build',
  sheetsCancel: 'sheets:cancel',
  sheetsChange: 'sheets:change',
  sheetsRemove: 'sheets:remove',
} as const;

/** The events main sends to the window. */
export const EVENT_NAMES = {
  settingsChanged: 'settings:changed',
  catalogueChanged: 'catalogue:changed',
  packUnpacking: 'packs:unpacking',
  newPackProgress: 'newPack:progress',
  diagnosticsFault: 'diagnostics:fault',
} as const;

/** The name of a request channel. */
export type ChannelName = (typeof CHANNEL_NAMES)[keyof typeof CHANNEL_NAMES];
