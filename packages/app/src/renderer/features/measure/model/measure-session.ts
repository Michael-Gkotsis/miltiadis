/**
 * The measuring of one map: the tool in use, what is drawn and what is chosen (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the one session of each map, put together from its parts, and what the parts have in common.
 * Does not own: the drawings (`drawings.ts`), what each part does or how anything looks (`follow-drawings.ts`, `../ui`).
 * Runs in: Electron renderer.
 *
 * The drawings are a part of the open project, which saves them and has the one undo of the window. So the
 * first call for a map brings the project's document (`app/project/start-project.ts`).
 */
import type { Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { createProjectDocument, type ProjectDocument } from '@/entities/map-project/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { createArranging, type Arranging } from './arranging.ts';
import { createDesk } from './desk.ts';
import { createDrafting, type Drafting } from './drafting.ts';
import { createDrawings, type DrawingsState, type DrawingsStore } from './drawings.ts';
import type { Drawn } from './drawings-part.ts';
import { createEditing, type Editing } from './editing.ts';
import { createHolding, type Holding } from './holding.ts';
import { isOff } from './in-groups.ts';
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
  /** Whether a drawing, or its group, is kept from changes. */
  readonly isLocked: (id: number | null) => boolean;
  /** What can be done to whole drawings, one or several. */
  readonly arrange: Arranging;
  /**
   * Hides a group, or shows of it what was shown before. What is hidden is no longer chosen.
   */
  readonly setGroupHidden: (groupId: number, isHidden: boolean) => void;
  /** Shows these alone, or with `null` again all that is not hidden. */
  readonly showOnly: (ids: readonly number[] | null) => void;
  /** Takes back the last change of the project, or makes it again. */
  readonly undo: () => void;
  readonly redo: () => void;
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

const sessions = new WeakMap<
  MapAdapter,
  { readonly session: MeasureSession; readonly document: ProjectDocument }
>();

function create(map: MapAdapter, settings: Settings, document: ProjectDocument): MeasureSession {
  const mapSettings = mapSettingsOf(settings);
  const { radiiM: startRadiiM } = mapSettings.store.getState();
  const drawings = createDrawings(document);
  const store = createStore<MeasureState>()(() => ({
    ...initialState(withRadii([], startRadiiM)),
    ...drawings.store.getState(),
  }));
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

  /** Nothing of the project before is chosen, or gone on with, in the one that was opened. */
  const atOpening = (): Partial<MeasureState> => ({
    ...NONE_CHOSEN,
    nextTypeId: null,
    nextGroupId: null,
    onlyIds: null,
    isChoosingSeveral: false,
    end: null,
    typingId: null,
    onto: null,
    rises: new Map(),
    openings: store.getState().openings + 1,
  });
  /** What is chosen without what is off the map. */
  const whatIsSeen = (
    { committed, groups }: DrawingsState,
    onlyIds = store.getState().onlyIds,
  ): Partial<MeasureState> => {
    const { shownId, several } = store.getState();
    const isSeen = (id: number | null): boolean =>
      committed.some((each) => each.id === id && !isOff({ groups, onlyIds }, each));
    return {
      ...(shownId === null || isSeen(shownId) ? {} : { ...NONE_CHOSEN, typingId: null }),
      several: several.filter(isSeen),
    };
  };
  // What is drawn meanwhile is seen as well.
  store.subscribe(({ committed, onlyIds }, before) => {
    if (onlyIds === null || committed === before.committed) return;
    const known = new Set(before.committed.map(({ id }) => id));
    const added = committed.map(({ id }) => id).filter((id) => !known.has(id) && !onlyIds.has(id));
    if (added.length > 0) store.setState({ onlyIds: new Set([...onlyIds, ...added]) });
  });
  drawings.onRestore((write, isOpened) => {
    desk.together(write, isOpened ? atOpening : whatIsLeft);
  });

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
    isLocked: desk.isLocked,
    arrange,
    setGroupHidden(groupId, isHidden) {
      desk.together(
        () => {
          drawings.groups.setHidden(groupId, isHidden);
        },
        (drawn) => whatIsSeen(drawn),
      );
    },
    showOnly(ids) {
      const onlyIds = ids === null ? null : new Set(ids);
      store.setState({ ...whatIsSeen(store.getState(), onlyIds), onlyIds });
    },
    undo: document.undo,
    redo: document.redo,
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

/**
 * The one session of `map`, made at the first call. `document` is the project that holds its drawings; a
 * session made without one keeps them to itself.
 *
 * @throws When the session was made before with another document, whose drawings would not be saved.
 */
export function measureSessionOf(
  map: MapAdapter,
  settings: Settings,
  document?: ProjectDocument,
): MeasureSession {
  let found = sessions.get(map);
  if (found === undefined) {
    const its = document ?? createProjectDocument();
    found = { session: create(map, settings, its), document: its };
    sessions.set(map, found);
  } else if (document !== undefined && found.document !== document) {
    throw new Error('The drawings of this map belong to another project already.');
  }
  return found.session;
}
