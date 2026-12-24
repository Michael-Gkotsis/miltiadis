/**
 * The measuring of one map: the tool in use, what is drawn and what is kept (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the one store of a map's measurements, their overlays on the map and whether a one-pointer
 * drag draws or pans.
 * Does not own: what each event does to what is drawn (`tool-machine.ts`) or anything on screen
 * (`../ui`).
 * Runs in: Electron renderer.
 *
 * The measurements last as long as the map: they are not saved.
 */
import type { Geodetic, Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { GeoJsonOverlay, MapAdapter } from '@/shared/map-adapter/index.ts';
import { MEASURE_LAYERS, RING_LAYERS } from '../lib/overlay-layers.ts';
import type { Measurement } from './measurement.ts';
import {
  INITIAL_STATE,
  transition,
  type Commit,
  type ToolEvent,
  type ToolState,
} from './tool-machine.ts';

export interface MeasureState {
  readonly draft: ToolState;
  readonly committed: readonly Measurement[];
  /** The measurement whose readout stays on screen, the one just finished. */
  readonly shownId: number | null;
  /** True while the tools are worked by key: the centre of the view is then marked. */
  readonly isByKeys: boolean;
}

export interface MeasureSession {
  readonly store: StoreApi<MeasureState>;
  readonly lines: GeoJsonOverlay;
  readonly rings: GeoJsonOverlay;
  /** `isByKeys` stays as it is when it is left out by a key or button that places no point. */
  readonly send: (event: ToolEvent, isByKeys?: boolean) => void;
  readonly remove: (id: number) => void;
  /**
   * Takes a finished distance back, to draw it on leg by leg: that of the open readout, else the
   * last one; `at` is the end of the new leg, if it is known. Nothing while something is drawn.
   */
  readonly extend: (at?: Geodetic) => void;
  /** Puts range rings round a place, whatever the tool in use. */
  readonly ringsAt: (at: Geodetic) => void;
  /** Takes the readout of a finished measurement off the screen. */
  readonly dismiss: () => void;
}

/** The finished distance that a leg would be added to, if there is one. */
export function extendable({ draft, committed, shownId }: MeasureState): Measurement | undefined {
  if (draft.points.length > 0) return undefined;
  const shown = committed.find(({ id }) => id === shownId);
  return shown?.kind === 'distance' ? shown : committed.findLast(({ kind }) => kind === 'distance');
}

const sessions = new WeakMap<MapAdapter, MeasureSession>();

function create(map: MapAdapter, settings: Settings): MeasureSession {
  const store = createStore<MeasureState>()(() => ({
    draft: INITIAL_STATE,
    committed: [],
    shownId: null,
    isByKeys: false,
  }));
  const mapSettings = mapSettingsOf(settings);
  let lastId = 0;

  /** The list with what `commit` finished at its end. */
  const keep = ({ kind, points }: Commit): Pick<MeasureState, 'committed' | 'shownId'> => {
    const radiiM = kind === 'rings' ? mapSettings.store.getState().radiiM : [];
    lastId += 1;
    return {
      committed: [...store.getState().committed, { id: lastId, kind, points, radiiM }],
      // Rings say their radii on the map.
      shownId: kind === 'rings' ? null : lastId,
    };
  };

  const send = (event: ToolEvent, isByKeys = store.getState().isByKeys): void => {
    const { draft } = store.getState();
    const next = transition(draft, event);
    if (next.state.tool !== draft.tool) {
      map.pointer.setMode(next.state.tool === 'select' ? 'navigate' : 'draw');
    }
    const isNew = event.type === 'choose' || next.state.points.length > draft.points.length;
    store.setState({
      draft: next.state,
      isByKeys,
      ...(isNew ? { shownId: null } : {}),
      ...(next.commit === null ? {} : keep(next.commit)),
    });
  };

  return {
    store,
    lines: map.createGeoJsonOverlay('measure', 'measure', MEASURE_LAYERS),
    rings: map.createGeoJsonOverlay('range-rings', 'range-rings', RING_LAYERS),
    send,
    remove(id) {
      const { committed, shownId } = store.getState();
      store.setState({
        committed: committed.filter((measurement) => measurement.id !== id),
        shownId: shownId === id ? null : shownId,
      });
    },
    extend(at) {
      const found = extendable(store.getState());
      if (found === undefined) return;
      this.remove(found.id);
      send({ type: 'extend', points: found.points });
      if (at !== undefined) send({ type: 'tap', at }, false);
    },
    ringsAt(at) {
      store.setState(keep({ kind: 'rings', points: [at] }));
    },
    dismiss() {
      store.setState({ shownId: null });
    },
  };
}

/** The one session of `map`, made at the first call. */
export function measureSessionOf(map: MapAdapter, settings: Settings): MeasureSession {
  let found = sessions.get(map);
  if (found === undefined) {
    found = create(map, settings);
    sessions.set(map, found);
  }
  return found;
}
