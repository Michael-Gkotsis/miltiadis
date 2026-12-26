/**
 * The messages between main and the pack builder process (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: `BuilderRequest`, `BuilderReply` and what comes before a reply.
 * Does not own: the work (`builder-entry.ts`), starting the process (`builder-client.ts`) or what the
 * window learns (`../../ipc-contract/new-pack.ts`).
 * Runs in: Electron main and the builder process.
 *
 * Both sides are of one build and share these types, and nothing but main can write to the process.
 */
import type { ErrorFacts, MapSheet } from '@miltiadis/domain';
import type {
  AreaCut,
  AreaPlan,
  Box,
  BuiltSheet,
  FileAnswer,
  GatheredSheet,
  GatheredFiles,
  HeightsFile,
  InspectedFile,
  JoinEstimate,
  JoinWishes,
  KeptInPack,
  NearPack,
  PackEstimate,
  PackWishes,
  PatchWishes,
  PlannerFile,
  Preview,
  SheetFormat,
  SheetPicture,
  SheetWishes,
  SourceText,
} from '@miltiadis/packs';
import type { NewPackProgress } from '../../ipc-contract/new-pack.ts';

/** A pack of the library that is joined, with the folders of the better heights that were added to it. */
export interface PlacedPack {
  readonly folder: string;
  readonly patches: readonly string[];
}

/** What this build of the application brings along to read files with. */
interface Readers {
  /** The folder of the GDAL programs; `null` takes those on `PATH`, which only a development build does. */
  readonly gdal: string | null;
  /** The module of the decoders for JPEG 2000 and laser points. */
  readonly decodersFile: string;
}

interface Common {
  /** A folder for intermediate files, made when it is not there. */
  readonly workDir: string;
}

/** What a sheet is read from: a file of pictures, or the pictures of a page that was drawn already. */
export type SheetOrigin =
  | { readonly path: string; readonly format: Exclude<SheetFormat, 'pdf'> }
  /** Many files that are one sheet of the pack `near`: an archive of tiles, or a folder or one of its files. */
  | { readonly path: string; readonly many: 'archive' | 'folder'; readonly near: NearPack }
  | { readonly drawn: SheetPicture };

/** The size and the SHA-256 of a file. */
export type FileDigest = Pick<MapSheet['file'], 'bytes' | 'sha256'>;

/** What a process is asked to do, once. */
export type BuilderTask = Common &
  (
    | {
        readonly kind: 'inspect';
        readonly paths: readonly string[];
        /** The paths of files that were read before; they are not read again. */
        readonly known: readonly string[];
        readonly mostFiles: number;
        /**
         * What the files of an area that was begun are known by (`keyOf` in `file-key.ts`); others are not
         * read, and take no place. Null for a new choice.
         */
        readonly only: readonly string[] | null;
      }
    /** The files that the pack in `packDir` kept. */
    | { readonly kind: 'inspect-kept'; readonly packDir: string }
    | {
        readonly kind: 'inspect-again';
        readonly file: PlannerFile;
        readonly answer: FileAnswer;
      }
    | {
        readonly kind: 'preview';
        readonly files: readonly InspectedFile[];
        /** The heights of trees above the ground. */
        readonly trees: readonly InspectedFile[];
        readonly area: Box;
        readonly picture: {
          readonly files: readonly HeightsFile[];
          readonly box: Box;
          readonly width: number;
        } | null;
      }
    /** Reads the files for the packs of a large area, whose box `wishes` has. They stay in `workDir`. */
    | {
        readonly kind: 'gather';
        readonly wishes: PackWishes;
        /** Those of its packs. */
        readonly frames: readonly AreaCut['parts'][number]['frame'][];
        readonly geoidFile: string;
      }
    | {
        readonly kind: 'build';
        readonly wishes: PackWishes;
        /** What `gather` gave; left out, the build reads the files itself. */
        readonly gathered?: GatheredFiles;
        readonly outDir: string;
        readonly kernelsFile: string;
        readonly geoidFile: string;
      }
    /** Makes the overview of a large area from what `gather` gave. */
    | {
        readonly kind: 'overview';
        readonly wishes: PackWishes;
        readonly gathered: GatheredFiles;
        readonly area: { readonly id: string; readonly name: string };
        readonly outDir: string;
      }
    | {
        readonly kind: 'look-at-join';
        readonly packs: readonly PlacedPack[];
        readonly area: Box;
        readonly picture: { readonly box: Box; readonly width: number } | null;
        readonly kernelsFile: string;
      }
    | {
        readonly kind: 'join';
        readonly packs: readonly PlacedPack[];
        readonly wishes: Omit<JoinWishes, 'packs'>;
        readonly outDir: string;
        readonly kernelsFile: string;
        readonly geoidFile: string;
      }
    | {
        readonly kind: 'patch';
        readonly packDir: string;
        readonly wishes: PatchWishes;
        readonly outDir: string;
        readonly kernelsFile: string;
        readonly geoidFile: string;
      }
    | {
        /** Reads a map sheet and cuts it into the tiles that the window shows. */
        readonly kind: 'sheet-view';
        readonly from: SheetOrigin;
        readonly viewDir: string;
      }
    | {
        readonly kind: 'sheet-build';
        readonly picture: SheetPicture;
        readonly wishes: SheetWishes;
        /** The archive that is written. */
        readonly tilesPath: string;
        /** The file that the sheet was made from, and where its copy goes; null for no copy. */
        readonly sourcePath: string;
        readonly copyPath: string | null;
        /** What the record says of that file when it is known already; else it is worked out. */
        readonly source: FileDigest | null;
      }
  );

/** A task as a process gets it. */
export type BuilderRequest = BuilderTask & Readers;

/** A file with the text for its origin. */
export interface ReadFile {
  readonly file: InspectedFile;
  readonly source: SourceText;
}

/** The one answer to a request. */
export type BuilderReply =
  | {
      readonly kind: 'inspect';
      /** Each file with the first text for its origin. */
      readonly files: readonly ReadFile[];
      /** There were more new files than `mostFiles`. */
      readonly isCut: boolean;
    }
  | { readonly kind: 'inspect-kept'; readonly kept: KeptInPack }
  | {
      readonly kind: 'preview';
      readonly size: PackEstimate | null;
      /** How an area that is no single pack can be cut. */
      readonly plan: AreaPlan | null;
      readonly picture: Preview | null;
    }
  | {
      readonly kind: 'look-at-join';
      readonly size: JoinEstimate | null;
      readonly picture: Preview | null;
    }
  | { readonly kind: 'gather'; readonly gathered: GatheredFiles }
  | { readonly kind: 'build' }
  | { readonly kind: 'overview' }
  | { readonly kind: 'join' }
  | { readonly kind: 'patch' }
  | {
      readonly kind: 'sheet-view';
      readonly picture: SheetPicture;
      /** The zoom of the view at which a pixel of a tile is one of the sheet. */
      readonly lastZoom: number;
      /** The one file into which many were put, in the folder of the request; else null. */
      readonly gathered: GatheredSheet | null;
    }
  | {
      readonly kind: 'sheet-build';
      readonly built: BuiltSheet;
      readonly tiles: FileDigest;
      readonly source: FileDigest;
    }
  /** A program or an input failed. `message` may hold paths. */
  | { readonly kind: 'refused'; readonly code: string; readonly message: string }
  /** Something that nothing in the process caught. */
  | { readonly kind: 'fault'; readonly facts: ErrorFacts };

/** What the process sends: how far it is, any number of times, then its answer. */
export type BuilderMessage =
  { readonly kind: 'progress'; readonly progress: NewPackProgress } | BuilderReply;

/** What main sends after the request: stop, or the answer has arrived. */
export type BuilderOrder = 'stop' | 'end';
