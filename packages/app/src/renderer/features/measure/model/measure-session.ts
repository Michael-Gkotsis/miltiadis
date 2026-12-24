/**
 * The measuring of one map: the tool in use, what is drawn and what is kept (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the one store of a map's drawings, which of them is chosen or pointed at, their overlays on
 * the map and whether a one-pointer drag draws or pans.
 * Does not own: what each event does to what is drawn (`tool-machine.ts`), how a change leaves a shape
 * (`../lib/shape.ts`) or anything on screen (`../ui`).
 * Runs in: Electron renderer.
 *
 * The drawings last as long as the map: they are not saved.
 */
import type { Geodetic, Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { GeoJsonOverlay, MapAdapter } from '@/shared/map-adapter/index.ts';
import { JOIN_PX, joined, joinsOfDraft, joinsOfMove } from '../lib/join.ts';
import { MEASURE_LAYERS, RING_LAYERS } from '../lib/overlay-layers.ts';
import {
  grown,
  isSamePlace,
  nearestPoint,
  withMoved,
  withoutLeg,
  type PointOf,
} from '../lib/shape.ts';
import { drawingUnder, pointUnder } from '../lib/under-pointer.ts';
import type { Measurement, Ring } from './measurement.ts';
import {
  INITIAL_STATE,
  transition,
  type Commit,
  type ToolEvent,
  type ToolState,
} from './tool-machine.ts';

/** A drawing, or one leg or point of it. */
export interface Target {
  readonly id: number;
  readonly leg?: number;
  readonly at?: Geodetic;
}

export interface MeasureState {
  readonly draft: ToolState;
  /** The point of a finished distance that the draft goes on from; `null` for a new drawing. */
  readonly onto: PointOf | null;
  readonly committed: readonly Measurement[];
  /** The drawing whose readout stays on screen: the one just finished, or the chosen one. */
  readonly shownId: number | null;
  /** What was chosen, on the map or in the list, to be changed; always of the shown drawing. */
  readonly picked: Target | null;
  /** What the pointer or the keyboard is on in the list. */
  readonly hinted: Target | null;
  /** A point of the shown drawing that a drag is moving. */
  readonly moving: { readonly from: Geodetic; readonly to: Geodetic } | null;
  /** Where the last distance was finished, which is where "Add leg" goes on. */
  readonly end: PointOf | null;
  /** The drawing whose label is being typed on the map. */
  readonly typingId: number | null;
  /** The rings that are put down next. */
  readonly nextRings: readonly Ring[];
  /** True while the tools are worked by key: the centre of the view is then marked. */
  readonly isByKeys: boolean;
}

export type Change = Partial<Pick<Measurement, 'label' | 'paint' | 'rings'>>;

export interface MeasureSession {
  readonly store: StoreApi<MeasureState>;
  readonly lines: GeoJsonOverlay;
  readonly rings: GeoJsonOverlay;
  /** `isByKeys` stays as it is when it is left out by a key or button that places no point. */
  readonly send: (event: ToolEvent, isByKeys?: boolean) => void;
  readonly remove: (id: number) => void;
  /** Takes out one leg; the drawing goes with its last one. */
  readonly removeLeg: (id: number, leg: number) => void;
  /** Removes what is lit up, a leg or a drawing, else the shown drawing while its layer is on. */
  readonly removeShown: () => void;
  readonly update: (id: number, change: Change) => void;
  /**
   * Draws a finished distance on from `from`, by default where `nextLeg` says; `to` is the end of
   * the new leg, if it is known. Nothing while something is drawn.
   */
  readonly extend: (from?: PointOf, to?: Geodetic) => void;
  /** Puts range rings round a place, whatever the tool in use. */
  readonly ringsAt: (at: Geodetic) => void;
  readonly setNextRings: (rings: readonly Ring[]) => void;
  /** Chooses a drawing or a part of it. */
  readonly pick: (target: Target) => void;
  readonly hint: (target: Target | null) => void;
  /**
   * Holds the point at `from` of the shown drawing at `to`, or at the point it joins there, until
   * `endMove` keeps or reverts it.
   */
  readonly move: (from: Geodetic, to: Geodetic, reachPx?: number) => void;
  /** Where the next point of the draft goes for `at`: on the point it joins, else there. */
  readonly join: (at: Geodetic, reachPx?: number) => Geodetic;
  /** Whether a point at `at` that is being placed or moved has joined another. */
  readonly isJoined: (at: Geodetic) => boolean;
  /** Places the next point of the draft, by a tap or a key; an area ends at its first corner. */
  readonly place: (at: Geodetic, isByKeys: boolean, reachPx?: number) => void;
  readonly endMove: (isKept: boolean) => void;
  /** Opens or closes the field for a label on the map; a text without words goes. */
  readonly type: (id: number | null) => void;
  /** Where a leg starts when no place is given: only on a distance that can be seen. */
  readonly nextLeg: () => PointOf | undefined;
  /** Whether the drawing exists and its layer is on. */
  readonly isShownOnMap: (id: number) => boolean;
  /** The rings that are chosen, while they can be seen. */
  readonly chosenRings: () => Measurement | undefined;
  /** What can be seen under a place of the map: a point of a drawing, or its line. */
  readonly under: (at: Geodetic) => Target | null;
  /** The point of a distance that a new leg near `at` starts from: the chosen one, else the nearest. */
  readonly startNear: (at: Geodetic) => PointOf | undefined;
  /** Takes the readout of a finished measurement off the screen, and lets go of what was chosen. */
  readonly dismiss: () => void;
}

/** The shown drawing as it is now, with the point that is being moved where it is. */
export function shownOf({ committed, shownId, moving }: MeasureState): Measurement | undefined {
  const found = committed.find(({ id }) => id === shownId);
  if (found === undefined || moving === null) return found;
  return withMoved(found, moving.from, moving.to);
}

/** Where a leg would be added without a pointer to say where, if there is a finished distance. */
function extendable(state: MeasureState): PointOf | undefined {
  const { draft, committed, shownId, picked, end } = state;
  if (draft.points.length > 0) return undefined;
  const shown = committed.find(({ id }) => id === shownId);
  const found =
    shown?.kind === 'distance' ? shown : committed.findLast(({ kind }) => kind === 'distance');
  if (found === undefined) return undefined;
  if (picked?.id === found.id && picked.at !== undefined) return { id: found.id, at: picked.at };
  if (end?.id === found.id) return end;
  const at = found.points.at(-1);
  return at === undefined ? undefined : { id: found.id, at };
}

/** The radius that a ring is added with beyond the others, and the look of a new one. */
const ringOf = (radiusM: number): Ring => ({ radiusM, paint: null, label: '' });

/** The rings of `radiiM`, each with the look that the ring in its place has in `rings`. */
export const withRadii = (rings: readonly Ring[], radiiM: readonly number[]): Ring[] =>
  radiiM.map((radiusM, i) => ({ ...(rings[i] ?? ringOf(radiusM)), radiusM }));

/** How long the rings rest before their radii are written to the settings. */
const SAVE_AFTER_MS = 500;

const sessions = new WeakMap<MapAdapter, MeasureSession>();

function create(map: MapAdapter, settings: Settings): MeasureSession {
  const mapSettings = mapSettingsOf(settings);
  const store = createStore<MeasureState>()(() => ({
    draft: INITIAL_STATE,
    onto: null,
    committed: [],
    shownId: null,
    picked: null,
    hinted: null,
    moving: null,
    end: null,
    typingId: null,
    nextRings: withRadii([], mapSettings.store.getState().radiiM),
    isByKeys: false,
  }));
  let lastId = 0;
  let saving: number | undefined;
  /** A drawing whose layer is switched off takes nothing from the pointer. */
  const isSeen = ({ kind }: Measurement): boolean =>
    map.isGroupVisible(kind === 'rings' ? 'range-rings' : 'measure');

  const isShownOnMap = (id: number): boolean =>
    store.getState().committed.some((each) => each.id === id && isSeen(each));

  const join = (at: Geodetic, reachPx = JOIN_PX): Geodetic => {
    const { draft, committed } = store.getState();
    return joined(map.camera, joinsOfDraft(draft, committed.filter(isSeen)), at, reachPx);
  };

  const nextLeg = (): PointOf | undefined => {
    const state = store.getState();
    return extendable({ ...state, committed: state.committed.filter(isSeen) });
  };

  const none = { shownId: null, picked: null, hinted: null, moving: null } as const;

  // The stored radii, until the planner changes them here: from then on they are only written.
  const stopReading = mapSettings.store.subscribe(({ radiiM }) => {
    store.setState({ nextRings: withRadii(store.getState().nextRings, radiiM) });
  });

  const change = (id: number, to: (measurement: Measurement) => Measurement): void => {
    const { committed } = store.getState();
    store.setState({
      committed: committed.map((measurement) =>
        measurement.id === id ? to(measurement) : measurement,
      ),
    });
  };

  /** The list without texts that were never written, but that of `id`. */
  const written = (id: number | null = null): readonly Measurement[] =>
    store
      .getState()
      .committed.filter(
        (each) => each.kind !== 'text' || each.label.trim() !== '' || each.id === id,
      );

  /** The list with what `commit` finished: a new entry, or the distance that it went on with. */
  const keep = ({ kind, points }: Commit, onto: PointOf | null): Partial<MeasureState> => {
    const { nextRings } = store.getState();
    const committed = written();
    const at = points.at(-1);
    const base = committed.find(({ id }) => id === onto?.id);
    if (base !== undefined && at !== undefined) {
      return {
        committed: committed.map((each) => (each === base ? grown(base, points) : each)),
        shownId: base.id,
        end: { id: base.id, at },
      };
    }
    lastId += 1;
    const id = lastId;
    const rings = kind === 'rings' ? nextRings : [];
    return {
      committed: [...committed, { id, kind, label: '', paint: null, points, branches: [], rings }],
      shownId: id,
      // Rings are there to be sized at once, and a text to be typed.
      picked: kind === 'rings' ? { id } : null,
      typingId: kind === 'text' ? id : null,
    };
  };

  const send = (event: ToolEvent, isByKeys = store.getState().isByKeys): void => {
    const { draft, onto } = store.getState();
    const next = transition(draft, event);
    if (next.state.tool !== draft.tool) {
      map.pointer.setMode(next.state.tool === 'select' ? 'navigate' : 'draw');
    }
    // With the last tool put away, what it made stays shown, so that its points can be moved.
    const isOther = event.type === 'choose' && event.tool !== 'select';
    const isNew = isOther || next.state.points.length > draft.points.length;
    store.setState({
      draft: next.state,
      onto: next.state.points.length > 0 ? onto : null,
      isByKeys,
      ...(isNew ? { ...none, committed: written(store.getState().typingId) } : {}),
      ...(next.commit === null ? {} : keep(next.commit, onto)),
    });
  };

  const remove = (id: number): void => {
    const { committed, shownId, onto } = store.getState();
    store.setState({
      committed: committed.filter((measurement) => measurement.id !== id),
      hinted: null,
      ...(shownId === id ? none : {}),
      ...(onto?.id === id ? { onto: null } : {}),
    });
  };

  const removeLeg = (id: number, leg: number): void => {
    const found = store.getState().committed.find((measurement) => measurement.id === id);
    if (found === undefined) return;
    const left = withoutLeg(found, leg);
    if (left === null) {
      remove(id);
      return;
    }
    change(id, () => left);
    const { picked, end } = store.getState();
    store.setState({
      hinted: null,
      ...(picked?.id === id ? { picked: { id } } : {}),
      ...(end?.id === id ? { end: null } : {}),
    });
  };

  return {
    store,
    lines: map.createGeoJsonOverlay('measure', 'measure', MEASURE_LAYERS),
    rings: map.createGeoJsonOverlay('range-rings', 'range-rings', RING_LAYERS),
    send,
    remove,
    removeLeg,
    removeShown() {
      const { shownId, picked, hinted } = store.getState();
      const chosen = picked ?? (shownId === null ? null : { id: shownId });
      const target = hinted ?? (chosen !== null && isShownOnMap(chosen.id) ? chosen : null);
      if (target?.leg !== undefined) removeLeg(target.id, target.leg);
      else if (target !== null) remove(target.id);
    },
    update(id, changes) {
      change(id, (measurement) => ({ ...measurement, ...changes }));
    },
    nextLeg,
    isShownOnMap,
    extend(from, to) {
      const start = from ?? nextLeg();
      if (start === undefined || store.getState().draft.points.length > 0) return;
      send({ type: 'extend', from: start.at });
      store.setState({ onto: start });
      if (to !== undefined) send({ type: 'tap', at: join(to) }, false);
    },
    ringsAt(at) {
      store.setState(keep({ kind: 'rings', points: [at] }, null));
    },
    setNextRings(rings) {
      stopReading();
      store.setState({ nextRings: rings });
      window.clearTimeout(saving);
      saving = window.setTimeout(() => {
        mapSettings.setRadii(rings.map(({ radiusM }) => radiusM));
      }, SAVE_AFTER_MS);
    },
    pick(target) {
      store.setState({
        committed: written(target.id),
        shownId: target.id,
        picked: target,
        moving: null,
      });
    },
    hint(target) {
      store.setState({ hinted: target });
    },
    move(from, at, reachPx = JOIN_PX) {
      const { committed, shownId } = store.getState();
      const shown = committed.find(({ id }) => id === shownId);
      if (shown === undefined) return;
      const joins = joinsOfMove(shown, from, committed.filter(isSeen));
      store.setState({ moving: { from, to: joined(map.camera, joins, at, reachPx) } });
    },
    join,
    isJoined(at) {
      const { draft, committed, moving, shownId } = store.getState();
      const seen = committed.filter(isSeen);
      const shown = committed.find(({ id }) => id === shownId);
      const joins =
        moving !== null && shown !== undefined
          ? joinsOfMove(shown, moving.from, seen)
          : joinsOfDraft(draft, seen);
      return joins.some((point) => isSamePlace(point, at));
    },
    place(at, isByKeys, reachPx) {
      const { tool, points } = store.getState().draft;
      const to = join(at, reachPx);
      const isClosed = tool === 'area' && points.length >= 3 && isSamePlace(points[0], to);
      send(isClosed ? { type: 'finish' } : { type: 'tap', at: to }, isByKeys);
    },
    endMove(isKept) {
      const { moving, picked, end } = store.getState();
      const shown = shownOf(store.getState());
      if (moving === null || shown === undefined) {
        store.setState({ moving: null });
        return;
      }
      if (isKept) change(shown.id, () => shown);
      store.setState({
        moving: null,
        ...(isKept && picked?.at !== undefined ? { picked: { id: shown.id } } : {}),
        ...(isKept && end?.id === shown.id ? { end: null } : {}),
      });
    },
    type(id) {
      const committed = written(id);
      const { shownId } = store.getState();
      const isGone = !committed.some((measurement) => measurement.id === shownId);
      store.setState({ typingId: id, committed, ...(isGone ? none : {}) });
    },
    chosenRings() {
      const { committed, picked } = store.getState();
      return committed.find((each) => {
        return each.kind === 'rings' && each.id === picked?.id && isSeen(each);
      });
    },
    under(at) {
      const { committed, shownId } = store.getState();
      // The shown one first, so that of two in the same place it is the one that is meant.
      const ordered = committed.filter(isSeen).sort((a, b) => {
        return Number(b.id === shownId) - Number(a.id === shownId) || b.id - a.id;
      });
      return (
        pointUnder(map.camera, ordered, at) ?? pickOf(drawingUnder(map.camera, ordered, at)) ?? null
      );
    },
    startNear(at) {
      const { committed, shownId, picked } = store.getState();
      const distances = committed
        .filter((each) => each.kind === 'distance' && isSeen(each))
        .toReversed();
      const chosen = distances.find(({ id }) => id === picked?.id);
      if (chosen !== undefined && picked?.at !== undefined) {
        return { id: chosen.id, at: picked.at };
      }
      if (chosen !== undefined) return nearestPoint([chosen], at);
      const shown = distances.filter(({ id }) => id === shownId);
      return nearestPoint([...shown, ...distances], at);
    },
    dismiss() {
      store.setState({ ...none, committed: written() });
    },
  };
}

const pickOf = (found: Measurement | undefined): Target | undefined =>
  found === undefined ? undefined : { id: found.id };

/** The one session of `map`, made at the first call. */
export function measureSessionOf(map: MapAdapter, settings: Settings): MeasureSession {
  let found = sessions.get(map);
  if (found === undefined) {
    found = create(map, settings);
    sessions.set(map, found);
  }
  return found;
}
