/**
 * The pack store: which terrain pack is open, how the last attempt to open one went, and whether the
 * open pack's files stopped answering (M1 plan 2.5, 8; STD-PAT-04, STD-REACT-04).
 *
 * @remarks
 * Owns: the states of `PackState`, their transitions and the one frozen manifest of the open pack.
 * Does not own: opening or closing a mount (`features/open-pack`), which packs lie beside it
 * (`features/region-packs`) or drawing them (the map adapter).
 * Runs in: Electron renderer.
 *
 * `pack` is what belongs on the map, and its reference changes only when a pack has been opened: a
 * subscriber that compares references rebuilds the map then and at no other time. While another
 * pack is being opened, and after it was refused, the open pack stays. A subscriber is told before
 * the mount of the pack it replaces is closed.
 *
 * `isUnreadable` stands from a failed read of the pack until the person dismisses it or a pack is
 * opened; an attempt that is under way or refused leaves it.
 */
import type {
  ItemId,
  MapSheet,
  OverviewManifest,
  PackManifest,
  TerrainPatch,
} from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { IpcError } from '@/shared/api/index.ts';

/** A mounted pack. */
export interface OpenPack {
  /** The catalogue item it was opened from. */
  readonly item: ItemId;
  /** The segment of `app://bundle/~pack/<mountId>/<file>`. */
  readonly mountId: string;
  /** Frozen: the adapter and the panels share this one object. */
  readonly manifest: PackManifest;
}

/** A pack that is only drawn beside the open one. */
export interface BesidePack extends OpenPack {
  /** The map sheets that lie beside it, in the order in which they were added. */
  readonly sheets: readonly MapSheet[];
}

/** An overview pack that is drawn under the others. */
export interface OpenOverview {
  readonly item: ItemId;
  readonly mountId: string;
  readonly manifest: OverviewManifest;
}

export interface PackState {
  /** The last attempt: `open` and `none` say whether there is a pack and nothing is under way. */
  readonly status: 'none' | 'opening' | 'open' | 'failed';
  readonly pack: OpenPack | null;
  /**
   * Packs of the library that are only drawn beside it, in the order in which they count where they share
   * ground (M16). Calculations know the open pack alone.
   */
  readonly beside: readonly BesidePack[];
  /** The coarse map under and between them, for the eye alone. */
  readonly overview: OpenOverview | null;
  /** The better heights that were added to the pack, in that order. They change while it is open. */
  readonly patches: readonly TerrainPatch[];
  /** The map sheets that lie beside the pack, in the order in which they were added. */
  readonly sheets: readonly MapSheet[];
  /** Why the last attempt was refused, while `status` is `failed`. */
  readonly failure: IpcError['code'] | null;
  /** A read of the open pack's files failed, so parts of the map may be missing. */
  readonly isUnreadable: boolean;
}

export type PackEvent =
  | { readonly kind: 'opening' }
  | {
      readonly kind: 'opened';
      readonly pack: OpenPack;
      readonly patches: readonly TerrainPatch[];
      readonly sheets: readonly MapSheet[];
    }
  /** Other packs are drawn beside the open one. */
  | { readonly kind: 'beside'; readonly packs: readonly BesidePack[] }
  | { readonly kind: 'overview'; readonly overview: OpenOverview | null }
  /** Heights were added to the mount `mountId` or taken away from it. */
  | {
      readonly kind: 'patched';
      readonly mountId: string;
      readonly patches: readonly TerrainPatch[];
    }
  /** The sheets beside the mount `mountId` are others now. */
  | {
      readonly kind: 'sheets-changed';
      readonly mountId: string;
      readonly sheets: readonly MapSheet[];
    }
  | { readonly kind: 'refused'; readonly code: IpcError['code'] }
  /** The open pack is taken off the map and no other takes its place. */
  | { readonly kind: 'closed' }
  /** An attempt ended with nothing to say, or what it said has been read. */
  | { readonly kind: 'settled' }
  /** The map could not read the open pack's files. */
  | { readonly kind: 'read-failed' }
  /** The person has read that, and wants no more of it for this opening. */
  | { readonly kind: 'read-failure-dismissed' };

/** The store and what can happen to it. */
export interface PackStore {
  readonly store: StoreApi<PackState>;
  readonly send: (event: PackEvent) => void;
}

/** Freezes a value of plain data with everything in it. */
function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(frozen);
    Object.freeze(value);
  }
  return value;
}

const NO_PACK: PackState = {
  status: 'none',
  pack: null,
  beside: [],
  overview: null,
  patches: [],
  sheets: [],
  failure: null,
  isUnreadable: false,
};

function next(state: PackState, event: PackEvent): PackState {
  switch (event.kind) {
    case 'opening':
      return { ...state, status: 'opening', failure: null };
    case 'opened':
      return {
        status: 'open',
        pack: frozen(event.pack),
        patches: frozen(event.patches),
        sheets: frozen(event.sheets),
        failure: null,
        isUnreadable: false,
        overview: state.overview,
        beside: state.beside.filter(({ mountId }) => mountId !== event.pack.mountId),
      };
    case 'beside':
      // Beside nothing there is nothing.
      return state.pack === null ? state : { ...state, beside: frozen(event.packs) };
    case 'overview':
      return state.pack === null ? state : { ...state, overview: frozen(event.overview) };
    case 'patched':
      // An answer about a pack that was replaced meanwhile is of no use.
      if (state.pack?.mountId !== event.mountId) return state;
      return { ...state, patches: frozen(event.patches) };
    case 'sheets-changed':
      if (state.pack?.mountId === event.mountId) return { ...state, sheets: frozen(event.sheets) };
      return {
        ...state,
        beside: state.beside.map((pack) =>
          pack.mountId === event.mountId ? frozen({ ...pack, sheets: event.sheets }) : pack,
        ),
      };
    case 'refused':
      return { ...state, status: 'failed', failure: event.code };
    case 'closed':
      return NO_PACK;
    case 'settled':
      return { ...state, status: state.pack === null ? 'none' : 'open', failure: null };
    case 'read-failed':
      return { ...state, isUnreadable: state.pack !== null };
    case 'read-failure-dismissed':
      return { ...state, isUnreadable: false };
  }
}

/** Makes the one store of the application, with no pack open. */
export function createPackStore(): PackStore {
  const store = createStore<PackState>()(() => NO_PACK);
  return {
    store,
    send(event) {
      store.setState((state) => next(state, event));
    },
  };
}
