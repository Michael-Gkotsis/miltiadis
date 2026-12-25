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
import type { ErrorFacts } from '@miltiadis/domain';
import type {
  Box,
  FileAnswer,
  HeightsFile,
  InspectedFile,
  KeptInPack,
  PackEstimate,
  PackWishes,
  PatchWishes,
  PlannerFile,
  Preview,
  SourceText,
} from '@miltiadis/packs';
import type { NewPackProgress } from '../../ipc-contract/new-pack.ts';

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

/** What a process is asked to do, once. */
export type BuilderTask = Common &
  (
    | { readonly kind: 'inspect'; readonly paths: readonly string[]; readonly mostFiles: number }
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
    | {
        readonly kind: 'build';
        readonly wishes: PackWishes;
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
    }
  | { readonly kind: 'inspect-kept'; readonly kept: KeptInPack }
  | {
      readonly kind: 'preview';
      readonly size: PackEstimate | null;
      readonly picture: Preview | null;
    }
  | { readonly kind: 'build' }
  | { readonly kind: 'patch' }
  /** A program or an input failed. `message` may hold paths. */
  | { readonly kind: 'refused'; readonly code: string; readonly message: string }
  /** Something that nothing in the process caught. */
  | { readonly kind: 'fault'; readonly facts: ErrorFacts };

/** What the process sends: how far it is, any number of times, then its answer. */
export type BuilderMessage =
  { readonly kind: 'progress'; readonly progress: NewPackProgress } | BuilderReply;

/** What main sends after the request: stop, or the answer has arrived. */
export type BuilderOrder = 'stop' | 'end';
