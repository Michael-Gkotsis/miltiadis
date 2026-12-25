/**
 * The measuring of one map: the tool in use, what is drawn and what is chosen (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the one session of each map, put together from its parts, and what the parts have in common.
 * Does not own: the drawings (`drawings.ts`), what each part does or how anything looks (`follow-drawings.ts`, `../ui`).
 * Runs in: Electron renderer.
 *
 * The drawings last as long as the map: they are not saved.
 */
import type { Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { createArranging, type Arranging } from './arranging.ts';
import { createDesk } from './desk.ts';
import { createDrafting, type Drafting } from './drafting.ts';
import { createDrawings, type DrawingsStore } from './drawings.ts';
import { createEditing, type Editing } from './editing.ts';
import type { Drawn } from './history.ts';
import { createHolding, type Holding } from './holding.ts';
import { createJoining, type Join } from './joining.ts';
import { initialState, NONE_CHOSEN, type MeasureState, type Rise } from './measure-state.ts';
import type { Ring } from './measurement.ts';
import { withRadii } from './new-drawing.ts';
import { createPicking, type Pick } from './pick.ts';
import { createRoadFollower } from './road-follower.ts';
import { createSelecting, type Selecting } from './selecting.ts';
import { createTypeKeeping, type TypeKeeping } from './type-keeping.ts';

export interface MeasureSession
  extends Pick, Join, Selecting, Drafting, Holding, Editing, TypeKeeping {
  readonly store: StoreApi<MeasureState>;
  /** The drawings themselves, for what works on them without any tool, such as saving. */
  readonly drawings: DrawingsStore;
  /** What can be done to whole drawings, one or several. */
  readonly arrange: Arranging;
  /** Takes back the last change of the drawings, or makes it again. */
  readonly undo: () => void;
  readonly redo: () => void;
  /** Puts another set of drawings in the place of this one, which cannot be undone. */
  readonly replaceAll: (drawn: Drawn) => void;
  /** UNITS: metres to a pixel of the present view. */
  readonly metresPerPx: () => number;
  readonly setNextRings: (rings: readonly Ring[]) => void;
  /** Says the climb and the descent of distances beside their lengths, instead of those said before. */
  readonly setRises: (rises: ReadonlyMap<number, Rise>) => void;
  /** Whether the pack on the map has no roads to follow. */
  readonly hasNoRoads: () => boolean;
}

/** How long the rings rest before their radii are written to the settings. */
const SAVE_AFTER_MS = 500;

const sessions = new WeakMap<MapAdapter, MeasureSession>();

function create(map: MapAdapter, settings: Settings): MeasureSession {
  const mapSettings = mapSettingsOf(settings);
  const { radiiM: startRadiiM } = mapSettings.store.getState();
  const store = createStore<MeasureState>()(() => initialState(withRadii([], startRadiiM)));
  const drawings = createDrawings();
  const desk = createDesk(map, store, drawings);
  const metresPerPx = (): number => map.camera.view().metresPerPixel;
  const roads = createRoadFollower(map, store, drawings.refine);
  const picking = createPicking(desk);
  const joining = createJoining(desk, picking, mapSettings);
  const selecting = createSelecting(desk);
  const arrange = createArranging(desk, selecting, metresPerPx);

  // The stored radii, until the planner changes them here: from then on they are only written.
  const stopReading = mapSettings.store.subscribe(({ radiiM }) => {
    store.setState({ nextRings: withRadii(store.getState().nextRings, radiiM) });
  });
  let saving: number | undefined;

  /** After a step through the past only what is still there stays chosen. */
  const whatIsLeft = ({ committed }: Drawn): Partial<MeasureState> => {
    const { shownId, several } = store.getState();
    const isThere = (id: number): boolean => committed.some((each) => each.id === id);
    const left = several.filter(isThere);
    return {
      ...NONE_CHOSEN,
      ...(shownId !== null && isThere(shownId) ? { shownId, picked: { id: shownId } } : {}),
      several: left.length > 1 ? left : [],
      end: null,
      typingId: null,
    };
  };

  return {
    ...picking,
    ...joining,
    ...selecting,
    ...createDrafting(desk, picking, joining, roads.hasNoRoads),
    ...createHolding(desk, joining, picking, selecting, arrange),
    ...createEditing(desk, picking, arrange),
    ...createTypeKeeping(desk),
    store,
    drawings,
    arrange,
    undo() {
      desk.together(drawings.undo, whatIsLeft);
    },
    redo() {
      desk.together(drawings.redo, whatIsLeft);
    },
    replaceAll(drawn) {
      desk.together(
        () => {
          drawings.replaceAll(drawn);
        },
        () => ({
          ...NONE_CHOSEN,
          nextTypeId: null,
          end: null,
          typingId: null,
          onto: null,
          rises: new Map(),
        }),
      );
    },
    metresPerPx,
    setNextRings(rings) {
      stopReading();
      store.setState({ nextRings: rings });
      window.clearTimeout(saving);
      saving = window.setTimeout(() => {
        mapSettings.setRadii(rings.map(({ radiusM }) => radiusM));
      }, SAVE_AFTER_MS);
    },
    setRises(rises) {
      store.setState({ rises });
    },
    hasNoRoads: roads.hasNoRoads,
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
