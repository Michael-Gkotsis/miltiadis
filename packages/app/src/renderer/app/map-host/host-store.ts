/**
 * The store of the one map: the graphics state, the map once it has loaded, and a load that failed
 * (M0 plan 8; STD-FSD-10, STD-REACT-04).
 *
 * @remarks
 * Owns: the single load of the map for the life of the application. It starts here, outside React,
 * so no mount, unmount or strict-mode double run can make a second map. A retry loads again only
 * when the earlier attempt left no map.
 * Does not own: the graphics check and creating the adapter (`load-map.ts`, both passed in) or
 * showing anything (`map-host.tsx`).
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { GraphicsClass } from '@/shared/graphics/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import {
  initialGraphicsState,
  transition,
  type GraphicsEvent,
  type GraphicsState,
} from './graphics.ts';

/** What the shell reads. */
export interface MapHostState {
  readonly graphics: GraphicsState;
  /** `null` while loading, and for good when the graphics are blocked. */
  readonly map: MapAdapter | null;
  /** Why the map did not load, when the graphics are not the reason. */
  readonly failure: Error | null;
}

/** The store and what a person can do to it. */
export interface MapHost {
  readonly store: StoreApi<MapHostState>;
  readonly dismissWarning: () => void;
  /** Checks the graphics again and loads the map, after a block or a failed load. */
  readonly retry: () => void;
}

/** What the host is given. */
export interface MapHostDeps {
  readonly check: () => GraphicsClass;
  readonly loadMap: () => Promise<MapAdapter>;
  readonly reportFailure: (error: Error) => void;
}

/** Makes the host, checks the graphics and, unless they are blocked, starts loading the map. */
export function createMapHost({ check, loadMap, reportFailure }: MapHostDeps): MapHost {
  const store = createStore<MapHostState>()(() => ({
    graphics: initialGraphicsState(check()),
    map: null,
    failure: null,
  }));
  const send = (event: GraphicsEvent): void => {
    store.setState((state) => ({ graphics: transition(state.graphics, event) }));
  };
  const load = (): void => {
    if (store.getState().graphics.kind === 'blocked') return;
    loadMap().then(
      (map) => {
        store.setState({ map });
      },
      (reason: unknown) => {
        const error = reason instanceof Error ? reason : new Error(String(reason));
        reportFailure(error);
        // MapLibre's name for a refused context.
        if (error.name === 'GPUInitializationError') send({ kind: 'context-unavailable' });
        else store.setState({ failure: error });
      },
    );
  };
  load();
  return {
    store,
    dismissWarning() {
      send({ kind: 'warning-dismissed' });
    },
    retry() {
      const { graphics, failure } = store.getState();
      if (graphics.kind !== 'blocked' && failure === null) return;
      store.setState({ failure: null });
      send({ kind: 'checked', graphicsClass: check() });
      load();
    },
  };
}
