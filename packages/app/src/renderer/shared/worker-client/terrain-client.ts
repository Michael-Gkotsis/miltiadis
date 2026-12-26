/**
 * The terrain service as the features ask it (M2 plan 2.1, 7.1).
 *
 * @remarks
 * Owns: `createTerrainClient`: which pack the workers have open, starting them with the first one that
 * has heights, and the questions of the features with an answer for every case, a failed worker too.
 * Does not own: the workers (`terrain-host.ts`); drawing; words for a person.
 * Runs in: Electron renderer.
 *
 * INVARIANT: an answer belongs to the pack that was open when it was asked for: once another is being
 * opened, the open questions end with `terrain.cancelled`.
 *
 * Pattern: Facade (STD-PAT-10).
 */
import {
  err,
  errorFacts,
  type ErrorFacts,
  packFrameOf,
  type PackFrame,
  type PackManifest,
  type Result,
  type SettingValue,
  type TerrainPatch,
} from '@miltiadis/domain';
import type {
  ExposureRequest,
  GridPoint,
  HeightSamples,
  LosRequest,
  LosResult,
  ProfileRequest,
  ProfileResult,
  RequestOptions,
  SampleOptions,
  SightsRequest,
  SightsResult,
  SlopeTileRef,
  TerrainError,
  ViewshedRequest,
} from '@miltiadis/terrain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type {
  ExposureMessage,
  LayerMessage,
  TerrainAnswers,
  TerrainEngine,
  TerrainQuestion,
} from '../../../workers/terrain-messages.ts';
import type { TerrainHost, TerrainHostOptions } from './terrain-host.ts';

/** Whether there are heights to calculate with. */
export type TerrainState =
  /** No pack is open. */
  | { readonly status: 'none' }
  | { readonly status: 'opening' }
  /** The open pack only shows a map. */
  | { readonly status: 'no-heights' }
  | {
      readonly status: 'ready';
      readonly manifest: PackManifest;
      /** The better heights that lie over it, in the order in which they were added. */
      readonly patches: readonly TerrainPatch[];
      /** Of the grid that the places of a question count from. */
      readonly frame: PackFrame;
      readonly engine: TerrainEngine;
      readonly kernels: 'wasm' | 'ts';
      /** By source rank, the gap within which a sight line is uncertain. */
      readonly marginsMm: readonly number[];
    }
  | { readonly status: 'failed'; readonly code: string };

/** A finished part of a viewshed. `release` ends the hold on its bytes; call it once. */
export type TerrainLayer = Omit<LayerMessage, 'id'> & { readonly release: () => void };

/** By how many places the cells of an area are seen. `release` ends the hold on its bytes; call it once. */
export type TerrainExposure = Omit<ExposureMessage, 'id'> & { readonly release: () => void };

/** A viewshed that is being answered. */
export interface ClientViewshed {
  readonly done: Promise<Result<void, TerrainError>>;
  /** How much of the layer under way is done. */
  progress(): Promise<TerrainAnswers['progress']>;
}

/** A mounted pack with the heights that were added to it. */
export interface PackToOpen {
  readonly mountId: string;
  readonly manifest: PackManifest;
  readonly patches: readonly TerrainPatch[];
}

/** What the features ask. */
export interface TerrainClient {
  readonly store: StoreApi<TerrainState>;
  /** Follows the open pack and what is added to it; null when there is none. */
  openPack(pack: PackToOpen | null): Promise<void>;
  lineOfSight(
    request: LosRequest,
    options?: RequestOptions,
  ): Promise<Result<LosResult, TerrainError>>;
  /** The class of each target as it is seen from one place. */
  sightsFrom(
    request: SightsRequest,
    options?: RequestOptions,
  ): Promise<Result<SightsResult, TerrainError>>;
  profile(
    request: ProfileRequest,
    options?: SampleOptions,
  ): Promise<Result<ProfileResult, TerrainError>>;
  heightsAt(
    points: readonly GridPoint[],
    options?: SampleOptions,
  ): Promise<Result<HeightSamples, TerrainError>>;
  slopeTiles(
    tiles: readonly SlopeTileRef[],
    options?: SampleOptions,
  ): Promise<TerrainAnswers['slope']>;
  /** Codes of the land cover, as `slopeTiles`; ask only for a pack whose manifest has the layer. */
  coverTiles(
    tiles: readonly SlopeTileRef[],
    options?: SampleOptions,
  ): Promise<TerrainAnswers['cover']>;
  /** Hands each part to `onLayer` as it is finished, the quick answer first. */
  viewshed(
    request: ViewshedRequest,
    onLayer: (layer: TerrainLayer) => void,
    options?: SampleOptions,
  ): ClientViewshed;
  /** From how many of its places each cell round them is seen. */
  exposure(
    request: ExposureRequest,
    options?: SampleOptions,
  ): Promise<Result<TerrainExposure, TerrainError>>;
  cancelStream(stream: number): void;
  /** Who holds how much of the shared memory; null while no worker runs. */
  usage(): Promise<TerrainAnswers['usage'] | null>;
  /** What the workers have done; null while none runs. */
  work(): Promise<TerrainAnswers['work'] | null>;
}

/** What the client is given. */
export interface TerrainClientDeps {
  /** Starts the workers; a test passes its own. */
  readonly start?: (options: TerrainHostOptions) => Promise<TerrainHost>;
  readonly settings: () => Promise<{
    readonly kernelSet: SettingValue<'terrain.kernelSet'>;
    readonly memoryClass: SettingValue<'terrain.memoryClass'>;
  }>;
  readonly onFault: (source: string, facts: ErrorFacts) => void;
}

/** Loaded with the first pack that has heights. */
const startWorkers = async (options: TerrainHostOptions): Promise<TerrainHost> =>
  (await import('./terrain-host.ts')).startTerrainHost(options);

const CANCELLED: Result<never, TerrainError> = err({ code: 'terrain.cancelled' });

/** The frame of the grid in the terms of a pack's. */
const frameOf = (grid: NonNullable<PackManifest['analysisGrid']>['frame']): PackFrame =>
  packFrameOf({
    frame: {
      utmZone: grid.utmZone,
      hemisphere: grid.hemisphere,
      originEastingM: grid.originEastingMm / 1000,
      originNorthingM: grid.originNorthingMm / 1000,
      widthM: (grid.cols * grid.cellMm) / 1000,
      heightM: (grid.rows * grid.cellMm) / 1000,
    },
  });

/** Resolves once no pack is being opened; at once when none is. */
export const terrainOpened = ({ store }: Pick<TerrainClient, 'store'>): Promise<void> =>
  new Promise((resolve) => {
    if (store.getState().status !== 'opening') {
      resolve();
      return;
    }
    const stop = store.subscribe(({ status }) => {
      if (status === 'opening') return;
      stop();
      resolve();
    });
  });

/** Makes the one client of the application; no worker runs before a pack with heights is opened. */
export function createTerrainClient({
  start = startWorkers,
  settings,
  onFault,
}: TerrainClientDeps): TerrainClient {
  const store = createStore<TerrainState>()(() => ({ status: 'none' }));
  let host: Promise<TerrainHost> | undefined;
  /** Counts the packs that were asked for: an answer of an earlier one is of no use. */
  let epoch = 0;
  /** The openings, one after the other. */
  let opening: Promise<void> = Promise.resolve();

  const hostNow = (): Promise<TerrainHost> => {
    if (host !== undefined) return host;
    const made: Promise<TerrainHost> = settings().then((chosen) =>
      start({
        ...chosen,
        onFault,
        onEnded() {
          if (host !== made) return;
          host = undefined;
          epoch += 1;
          store.setState({ status: 'failed', code: 'worker.fault' }, true);
        },
      }),
    );
    host = made;
    return made;
  };

  /** Asks the running service. */
  const ask = async <Q extends TerrainQuestion, T>(
    question: Q,
    otherwise: T,
  ): Promise<TerrainAnswers[Q['kind']] | T> => {
    const mine = epoch;
    if (host === undefined || store.getState().status !== 'ready') return otherwise;
    try {
      const answer = await (await host).ask(question);
      return mine === epoch ? answer : otherwise;
    } catch {
      // The worker failed, which `onFault` has recorded.
      return otherwise;
    }
  };

  /** A layer whose hold ends with its `release`. */
  const withRelease = <T extends { readonly id: number }>({
    id,
    ...layer
  }: T): Omit<T, 'id'> & { readonly release: () => void } => ({
    ...layer,
    release: () => void ask({ kind: 'release', layer: id }, null),
  });

  const open = async (mine: number, { mountId, manifest, patches }: PackToOpen): Promise<void> => {
    if (mine !== epoch) return;
    const { analysisGrid, sources } = manifest;
    if (analysisGrid === null) return;
    try {
      const running = await hostNow();
      const opened = await running.ask({
        kind: 'open',
        mountId,
        patches,
        pack: { analysisGrid, sources },
      });
      if (mine !== epoch) return;
      store.setState(
        opened.ok
          ? {
              status: 'ready',
              manifest,
              patches,
              frame: frameOf(analysisGrid.frame),
              engine: running.engine,
              ...opened.value,
            }
          : { status: 'failed', code: opened.error.code },
        true,
      );
    } catch (error) {
      host = undefined;
      onFault('terrain-start', errorFacts(error));
      if (mine === epoch) store.setState({ status: 'failed', code: 'terrain.start' }, true);
    }
  };

  return {
    store,
    openPack(pack) {
      epoch += 1;
      const mine = epoch;
      const grid = pack?.manifest.analysisGrid ?? null;
      if (pack === null || grid === null) {
        store.setState({ status: pack === null ? 'none' : 'no-heights' }, true);
        return Promise.resolve();
      }
      store.setState({ status: 'opening' }, true);
      opening = opening.then(() => open(mine, pack));
      return opening;
    },
    lineOfSight: (request, options = {}) => ask({ kind: 'sight', request, options }, CANCELLED),
    sightsFrom: (request, options = {}) => ask({ kind: 'sights', request, options }, CANCELLED),
    profile: (request, options = {}) => ask({ kind: 'profile', request, options }, CANCELLED),
    heightsAt: (points, options = {}) => ask({ kind: 'heights', points, options }, CANCELLED),
    slopeTiles: (tiles, options = {}) => ask({ kind: 'slope', tiles, options }, CANCELLED),
    coverTiles: (tiles, options = {}) => ask({ kind: 'cover', tiles, options }, CANCELLED),
    viewshed(request, onLayer, options = {}) {
      const run = ask({ kind: 'viewshed', request, options }, null);
      const all = async (): Promise<Result<void, TerrainError>> => {
        const number = await run;
        if (number === null) return CANCELLED;
        for (;;) {
          const next = await ask({ kind: 'next-layer', run: number }, CANCELLED);
          if (!next.ok) return next;
          if (next.value === null) return { ok: true, value: undefined };
          onLayer(withRelease(next.value));
        }
      };
      return {
        done: all(),
        async progress() {
          const number = await run;
          return number === null ? null : ask({ kind: 'progress', run: number }, null);
        },
      };
    },
    async exposure(request, options = {}) {
      const found = await ask({ kind: 'exposure', request, options }, CANCELLED);
      return found.ok ? { ok: true, value: withRelease(found.value) } : found;
    },
    cancelStream(stream) {
      void ask({ kind: 'cancel-stream', stream }, null);
    },
    usage: () => ask({ kind: 'usage' }, null),
    work: () => ask({ kind: 'work' }, null),
  };
}
