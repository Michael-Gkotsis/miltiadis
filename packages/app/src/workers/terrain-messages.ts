/**
 * The messages of the terrain workers (M2 plan 7.6).
 *
 * @remarks
 * Owns: `TerrainStart`, parsed as it arrives (STD-TS-17); the questions and answers of the service
 * (`TerrainQuestion`, `TerrainAnswers`), and what the service tells a pool worker (`PoolMessage`).
 * Does not own: the envelope around them (`protocol.ts`), the work (`terrain/`) or the shapes of requests
 * and results (`@miltiadis/terrain`).
 * Runs in: Web Worker; the window imports the types only.
 *
 * The window runs no engine code. So one worker holds the service and answers the window, and the others
 * are its pool; the two ends of a pool worker's message channel come from the window. Chunks, progress
 * and results move through the shared memory, which the window reads for drawing.
 */
import type { PackManifest, Result, TerrainPatch } from '@miltiadis/domain';
import type {
  ExposureLayer,
  ExposureRequest,
  HeightSamples,
  GridPoint,
  LosRequest,
  LosResult,
  PackDescriptor,
  ProfileRequest,
  ProfileResult,
  RequestOptions,
  SampleOptions,
  SightsRequest,
  SightsResult,
  SlopeTileRef,
  TerrainError,
  ViewshedLayer,
  ViewshedRequest,
} from '@miltiadis/terrain';
import type { MemoryClass } from '@miltiadis/terrain/kernels';
import * as z from 'zod/mini';

/** The first message to a terrain worker: which of the two it is. */
export const TerrainStart = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('start-pool'), port: z.instanceof(MessagePort) }),
  z.strictObject({
    kind: z.literal('start-service'),
    /** The other ends of the channels, one for each pool worker. */
    ports: z.array(z.instanceof(MessagePort)).check(z.minLength(1), z.maxLength(4)),
    /** The compiled kernels, or null for those in TypeScript. */
    module: z.nullable(z.instanceof(WebAssembly.Module)),
    memoryClass: z.enum(['auto', 'small', 'target', 'large']),
    /** Memory of the machine as the browser tells it, in bytes; it is rounded, and capped. */
    totalBytes: z.number().check(z.positive()),
    isReservationCharged: z.boolean(),
  }),
]);
/** A parsed start. */
export type TerrainStart = z.infer<typeof TerrainStart>;

/** What the service runs on. */
export interface TerrainEngine {
  readonly memory: WebAssembly.Memory;
  readonly memoryClass: MemoryClass;
  readonly workers: number;
}

/** A finished layer as the window gets it: `id` is what `release` takes. */
export type LayerMessage = Omit<ViewshedLayer, 'release'> & { readonly id: number };

/** By how many places the cells of an area are seen, as the window gets it. */
export type ExposureMessage = Omit<ExposureLayer, 'release'> & { readonly id: number };

/** What the workers have done, for the performance overlay. */
export interface TerrainWork {
  /** Tiles of heights read and unpacked since the workers started. */
  readonly tilesLoaded: number;
  /** Jobs that wait for a free place. */
  readonly waiting: number;
  /** The last viewshed that was worked out, not one kept from before; null before the first. */
  readonly lastView: { readonly ms: number; readonly nsPerSample: number } | null;
}

/** The answers of the service, by the kind of the question. */
export interface TerrainAnswers {
  /** `marginsMm`: by source rank, the gap within which a sight line is uncertain. */
  readonly open: Result<
    { readonly kernels: 'wasm' | 'ts'; readonly marginsMm: readonly number[] },
    TerrainError
  >;
  readonly sight: Result<LosResult, TerrainError>;
  readonly sights: Result<SightsResult, TerrainError>;
  readonly profile: Result<ProfileResult, TerrainError>;
  readonly heights: Result<HeightSamples, TerrainError>;
  readonly slope: Result<Uint8Array<ArrayBuffer>[], TerrainError>;
  readonly cover: Result<Uint8Array<ArrayBuffer>[], TerrainError>;
  /** The number of the run, for `next-layer`. */
  readonly viewshed: number;
  /** The next layer, or null after the last. */
  readonly 'next-layer': Result<LayerMessage | null, TerrainError>;
  readonly exposure: Result<ExposureMessage, TerrainError>;
  readonly progress: { readonly done: number; readonly count: number } | null;
  readonly release: null;
  readonly 'cancel-stream': null;
  readonly usage: readonly {
    readonly id: string;
    readonly usedBytes: number;
    readonly limitBytes: number;
  }[];
  readonly work: TerrainWork;
}

/** What the window asks the service once it runs. */
export type TerrainQuestion =
  | {
      readonly kind: 'open';
      readonly mountId: string;
      readonly pack: Pick<PackManifest, 'analysisGrid' | 'sources'>;
      /** What was added to it, in that order. */
      readonly patches: readonly TerrainPatch[];
    }
  | { readonly kind: 'sight'; readonly request: LosRequest; readonly options: RequestOptions }
  | { readonly kind: 'sights'; readonly request: SightsRequest; readonly options: RequestOptions }
  | { readonly kind: 'profile'; readonly request: ProfileRequest; readonly options: SampleOptions }
  | {
      readonly kind: 'heights';
      readonly points: readonly GridPoint[];
      readonly options: SampleOptions;
    }
  | {
      readonly kind: 'slope' | 'cover';
      readonly tiles: readonly SlopeTileRef[];
      readonly options: RequestOptions;
    }
  | {
      readonly kind: 'viewshed';
      readonly request: ViewshedRequest;
      readonly options: RequestOptions;
    }
  | {
      readonly kind: 'exposure';
      readonly request: ExposureRequest;
      readonly options: RequestOptions;
    }
  | { readonly kind: 'next-layer'; readonly run: number }
  | { readonly kind: 'progress'; readonly run: number }
  | { readonly kind: 'release'; readonly layer: number }
  | { readonly kind: 'cancel-stream'; readonly stream: number }
  | { readonly kind: 'usage' }
  | { readonly kind: 'work' };

/** Any request to a terrain worker. */
export type TerrainMessage = TerrainStart | TerrainQuestion;

/** Any reply of one. `failed` means that it could not start: no memory, or no place in it. */
export type TerrainReply =
  | { readonly kind: 'pool-started' }
  | { readonly kind: 'service-started'; readonly engine: TerrainEngine }
  | { readonly kind: 'failed'; readonly code: string }
  | { readonly kind: 'answer'; readonly value: TerrainAnswers[keyof TerrainAnswers] };

/** What the service tells a worker of its pool: first to attach, then which pack to open. */
export type PoolMessage =
  | {
      readonly kind: 'attach';
      readonly memory: WebAssembly.Memory;
      readonly module: WebAssembly.Module | null;
      readonly worker: number;
    }
  | { readonly kind: 'open'; readonly mountId: string; readonly pack: PackDescriptor };

/** What a pool worker answers: how it attached, or how the opening went. */
export type PoolReply =
  | { readonly kind: 'attached'; readonly code: string | null }
  | {
      readonly kind: 'opened';
      readonly result: Result<{ readonly kernels: 'wasm' | 'ts' }, TerrainError>;
    };
