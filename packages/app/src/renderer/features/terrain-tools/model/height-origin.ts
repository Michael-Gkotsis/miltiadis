/**
 * What heights count from where they are read: sea level, a spot of the map or a height that was typed
 * (M2 plan, T36).
 *
 * @remarks
 * Owns: the choice, the spot with its name and its elevation, and measuring that anew when the heights change.
 * Does not own: the words (`../ui/use-heights.ts`), the heights (`shared/worker-client`) or any calculation:
 * what is reckoned rests on differences of heights, so none of it depends on this choice.
 * Runs in: Electron renderer.
 *
 * It lasts until the application is closed, and starts at sea level: a height that counts from a spot of
 * yesterday would be taken for an elevation.
 */
import { GeoStatus, gridMmFromGeodetic, type Geodetic, type Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { TerrainClient } from '@/shared/worker-client/index.ts';

type Service = Pick<TerrainClient, 'store' | 'heightsAt'>;

export interface OriginSpot {
  readonly at: Geodetic;
  readonly elevationMm: number;
  /** As it was typed; empty for none. */
  readonly name: string;
}

export type OriginChoice = 'sea' | 'spot' | 'typed';

export interface HeightOriginState {
  readonly choice: OriginChoice;
  /** The spot that was picked last, also while another choice counts. */
  readonly spot: OriginSpot | null;
  readonly typedMm: number;
}

export interface HeightOrigin {
  readonly store: StoreApi<HeightOriginState>;
  /** Without a spot, `spot` changes nothing. */
  readonly choose: (choice: OriginChoice) => void;
  /** Counts from a place; its elevation, or null where the pack has none and nothing changes. */
  readonly pick: (at: Geodetic, terrain: Service) => Promise<number | null>;
  readonly name: (name: string) => void;
  readonly type: (elevationMm: number) => void;
  /**
   * Measures the spot in the heights of now. Where they have none, as in a pack of another area, heights
   * count from sea level again; the spot is kept to be chosen anew.
   */
  readonly refresh: (terrain: Service) => Promise<void>;
}

/** The elevation that reads as zero; null at sea level. */
export function zeroMmOf({ choice, spot, typedMm }: HeightOriginState): number | null {
  if (choice === 'typed') return typedMm;
  return choice === 'spot' ? (spot?.elevationMm ?? null) : null;
}

/** Null where the pack has no height; undefined while nothing can be said. */
async function elevationAt(terrain: Service, at: Geodetic): Promise<number | null | undefined> {
  const state = terrain.store.getState();
  const mm = new Int32Array(2);
  if (state.status !== 'ready') return undefined;
  if (gridMmFromGeodetic(state.frame, at.latDeg, at.lonDeg, mm) !== GeoStatus.Ok) return null;
  const heights = await terrain.heightsAt([{ xMm: mm[0] ?? 0, yMm: mm[1] ?? 0 }]);
  return heights.ok ? (heights.value.groundMm[0] ?? null) : undefined;
}

export function createHeightOrigin(): HeightOrigin {
  const store = createStore<HeightOriginState>()(() => ({ choice: 'sea', spot: null, typedMm: 0 }));
  let picks = 0;
  return {
    store,
    choose(choice) {
      if (choice !== 'spot' || store.getState().spot !== null) store.setState({ choice });
    },
    async pick(at, terrain) {
      picks += 1;
      const mine = picks;
      const elevationMm = (await elevationAt(terrain, at)) ?? null;
      if (elevationMm !== null && mine === picks) {
        store.setState({ choice: 'spot', spot: { at, elevationMm, name: '' } });
      }
      return elevationMm;
    },
    name(name) {
      const { spot } = store.getState();
      if (spot !== null) store.setState({ spot: { ...spot, name } });
    },
    type(typedMm) {
      store.setState({ choice: 'typed', typedMm });
    },
    async refresh(terrain) {
      const { spot: before } = store.getState();
      if (before === null) return;
      const elevationMm = await elevationAt(terrain, before.at);
      const { spot, choice } = store.getState();
      if (elevationMm === undefined || spot?.at !== before.at) return;
      if (elevationMm === null) {
        if (choice === 'spot') store.setState({ choice: 'sea' });
        return;
      }
      if (spot.elevationMm !== elevationMm) store.setState({ spot: { ...spot, elevationMm } });
    },
  };
}

const origins = new WeakMap<Settings, HeightOrigin>();

/** The one origin of a window, whose settings are `settings`. */
export function heightOriginOf(settings: Settings): HeightOrigin {
  let found = origins.get(settings);
  if (found === undefined) {
    found = createHeightOrigin();
    origins.set(settings, found);
  }
  return found;
}
