/**
 * The only door to the preload bridge: typed clients for the channels, the `Settings` adapter and
 * the `PackCatalogue` adapter (M0 plan 7.5; M1 plan 2.4; STD-FSD-07).
 *
 * @remarks
 * Owns: `createApi`, which parses every reply.
 * Does not own: the channels (`ipc-contract/`), the bridge (`preload/`) or what a caller does with a
 * result.
 * Runs in: Electron renderer.
 *
 * No call rejects: each returns a `Result`. The schemas are Zod, which the content security policy
 * needs in `jitless` mode: the renderer entry sets it before it loads this slice (M00-T16).
 */
import type { Settings } from '@miltiadis/domain';
import { appRestart, getBuildInfo } from '../../../ipc-contract/app.ts';
import type { RequestOf } from '../../../ipc-contract/define-channel.ts';
import {
  diagnosticsExport,
  diagnosticsFault,
  diagnosticsLog,
  type FaultSource,
} from '../../../ipc-contract/diagnostics.ts';
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import { perfMark } from '../../../ipc-contract/perf.ts';
import { probeBegin, probeFinish, probeSample } from '../../../ipc-contract/probe.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { createIpcClipboard, type Clipboard } from './clipboard.ts';
import { createIpcExport, type FileExport } from './export.ts';
import { createIpcLibrary, type Library } from './library.ts';
import { createIpcPacks, type Packs } from './packs.ts';
import { receive } from './receive.ts';
import { createIpcSettings } from './settings.ts';

export type { LibraryRoot } from '../../../ipc-contract/library.ts';
export type { Clipboard } from './clipboard.ts';
export type { FileExport } from './export.ts';
export { MAX_VIDEO_PIECE_BYTES, type VideoSaveStep } from '../../../ipc-contract/export.ts';
export type { IpcError, PackErrorCode } from '../../../ipc-contract/errors.ts';
export { createIpcPrint, type PagePrint } from './print.ts';
export { MAX_FILES } from '../../../ipc-contract/new-pack.ts';
export { MAX_PAGE_LENGTH, pictureName } from '../../../ipc-contract/print.ts';
export type { Library, LibraryProblemCode } from './library.ts';
export type { Packs } from './packs.ts';
export { BUILD_STEPS } from '../../../ipc-contract/new-pack.ts';
export type {
  AreaAnswer,
  AreaCut,
  BuildFailureCode,
  BuildStep,
  Compared,
  FilesPurpose,
  HeightsRole,
  NewPackFile,
  NewPackProgress,
  PackQuality,
  LayerAnswer,
  Shapes,
} from '../../../ipc-contract/new-pack.ts';
export { createIpcNewPack, type JoinPacks, type NewPack } from './new-pack.ts';
export { createIpcSheets, type SheetOrigin, type Sheets } from './sheets.ts';
export { SHEET_VIEW_TILE_PX, sheetTileUrl } from '../../../ipc-contract/sheets.ts';
export type {
  ChosenSheet,
  PreparedSheet,
  RefusedSheet,
  SheetDrawing,
  SheetFault,
  SheetPage,
} from '../../../ipc-contract/sheets.ts';
export { createIpcDrawings, type DrawingFiles } from './drawings.ts';
export { createIpcProjects, type Projects } from './projects.ts';
export type {
  OpenedProject,
  ProjectChange,
  ProjectErrorCode,
  ProjectFileFacts,
  ProjectRow,
  ProjectVersionRow,
} from '../../../ipc-contract/projects.ts';
export type { UnpackProgress } from '../../../ipc-contract/packs.ts';

declare global {
  interface Window {
    /** Put there by the preload. */
    readonly bridge: Bridge;
  }
}

/** Everything the renderer can ask of main. */
export interface Api {
  readonly settings: Settings;
  readonly packs: Packs;
  readonly library: Library;
  readonly clipboard: Clipboard;
  readonly export: FileExport;
  readonly app: {
    readonly getBuildInfo: () => Promise<IpcReply<typeof getBuildInfo>>;
    /** Quits the application and starts it again. */
    readonly restart: () => Promise<IpcReply<typeof appRestart>>;
  };
  readonly perf: {
    readonly mark: (
      name: RequestOf<typeof perfMark>['name'],
      tMs: number,
    ) => Promise<IpcReply<typeof perfMark>>;
  };
  readonly diagnostics: {
    readonly log: (
      entry: RequestOf<typeof diagnosticsLog>,
    ) => Promise<IpcReply<typeof diagnosticsLog>>;
    readonly exportBundle: () => Promise<IpcReply<typeof diagnosticsExport>>;
    /** Calls `listener` when main tells of a serious fault; returns the function that stops it. */
    readonly subscribeFaults: (listener: (source: FaultSource) => void) => () => void;
  };
  readonly probe: {
    readonly begin: () => Promise<IpcReply<typeof probeBegin>>;
    readonly sample: (label: string) => Promise<IpcReply<typeof probeSample>>;
    readonly finish: (
      rendererPart: RequestOf<typeof probeFinish>['rendererPart'],
    ) => Promise<IpcReply<typeof probeFinish>>;
  };
}

/** Makes the typed API over `bridge`; without one it reads the window's. */
export function createApi(bridge: Bridge = window.bridge): Api {
  return {
    settings: createIpcSettings(bridge),
    packs: createIpcPacks(bridge),
    library: createIpcLibrary(bridge),
    clipboard: createIpcClipboard(bridge),
    export: createIpcExport(bridge),
    app: {
      getBuildInfo: () => receive(getBuildInfo, () => bridge.app.getBuildInfo()),
      restart: () => receive(appRestart, () => bridge.app.restart()),
    },
    perf: {
      mark: (name, tMs) => receive(perfMark, () => bridge.perf.mark(name, tMs)),
    },
    diagnostics: {
      log: ({ level, event, data }) =>
        receive(diagnosticsLog, () => bridge.diagnostics.log(level, event, data)),
      exportBundle: () => receive(diagnosticsExport, () => bridge.diagnostics.exportBundle()),
      subscribeFaults: (listener) =>
        bridge.diagnostics.onFault((source) => {
          const known = diagnosticsFault.payload.safeParse({ source });
          if (known.success) listener(known.data.source);
        }),
    },
    probe: {
      begin: () => receive(probeBegin, () => bridge.probe.begin()),
      sample: (label) => receive(probeSample, () => bridge.probe.sample(label)),
      finish: (part) => receive(probeFinish, () => bridge.probe.finish(part)),
    },
  };
}
