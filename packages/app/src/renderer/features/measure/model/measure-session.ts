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
import { decimalYearOf } from '@/shared/lib/index.ts';
import type { GeoJsonOverlay, MapAdapter, ViewState } from '@/shared/map-adapter/index.ts';
import { carried } from '../lib/changes.ts';
import { split, viaOf, type Line } from '../lib/course.ts';
import { heldToStep } from '../lib/fixed-angle.ts';
import { JOIN_PX, joined, joinsOfDraft, joinsOfMove } from '../lib/join.ts';
import { madeOf, movedAt } from '../lib/figures.ts';
import { MEASURE_LAYERS, RING_LAYERS } from '../lib/overlay-layers.ts';
import { drawingPicture } from '../lib/pictures.ts';
import {
  grown,
  isSamePlace,
  legsOf,
  nearestPoint,
  pathsOf,
  withBend,
  withoutLeg,
  withoutPoint,
  type Leg,
  type PointOf,
} from '../lib/shape.ts';
import { simplified } from '../lib/stroke.ts';
import { bendUnder, drawingUnder, legUnder, pointUnder } from '../lib/under-pointer.ts';
import {
  FIGURE_STYLE,
  FIRST_MARKER,
  TEXT_STYLE,
  type LabelStyle,
  type LineShape,
  type Measurement,
  type Ring,
  type Way,
} from './measurement.ts';
import {
  isEdge,
  isOfOne,
  isOfTwo,
  isPath,
  isStroke,
  isWords,
  MEASURE_KINDS,
  type MeasureKind,
} from './kinds.ts';
import { lookOf } from './look.ts';
import { createArranging, type Arranging } from './arranging.ts';
import { createHistory, type Drawings, type Drawn } from './history.ts';
import { ofType, type OwnType } from './own-types.ts';
import { createRoadFollower } from './road-follower.ts';
import {
  INITIAL_STATE,
  MAX_POINTS,
  transition,
  type Commit,
  type ToolEvent,
  type ToolState,
} from './tool-machine.ts';

/** How far a line goes up and down along its whole way. */
export interface Rise {
  readonly upM: number;
  readonly downM: number;
  /** The drawing as it was when this was worked out (`DrawnDistance.key`). */
  readonly of: object;
}

/** The parts of a drawing that say where it runs. */
const COURSE = ['points', 'branches', 'shape', 'bends', 'ways'] as const;

/** The climb of a drawing, unless it runs elsewhere since that was worked out. */
export function riseOf(rises: ReadonlyMap<number, Rise>, now: Measurement): Rise | undefined {
  const rise = rises.get(now.id);
  // SAFETY: only compared, by identity; an object of another kind has none of these and is no match.
  const then = rise?.of as Partial<Measurement> | undefined;
  return COURSE.every((part) => then?.[part] === now[part]) ? rise : undefined;
}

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
  /** The drawings that are chosen together: two or more, else none. */
  readonly several: readonly number[];
  /** Each tap chooses one more, as with `Ctrl` held. */
  readonly isChoosingSeveral: boolean;
  /** The chosen drawings that a drag takes along, from one place to another. */
  readonly carrying: { readonly from: Geodetic; readonly to: Geodetic } | null;
  /** The planner's own types, in the order they were made. */
  readonly ownTypes: readonly OwnType[];
  /** The type of what is drawn next with the tool in hand. */
  readonly nextTypeId: number | null;
  /** The dialog for a type is open: for a new one, or for the one with this number. */
  readonly typeInHand: 'new' | number | null;
  /** The card "What it means" is open: for what is chosen, or for the signs of the map. */
  readonly meaningOf: 'chosen' | 'map' | null;
  /** What "Copy look" took. */
  readonly copiedLook: Pick<Measurement, 'look' | 'paint' | 'labelStyle'> | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** The shape of the distance that is being drawn, or is drawn next. */
  readonly nextShape: LineShape;
  /** What was found along the roads for the draft. */
  readonly draftWays: readonly Way[];
  /** While true a drag that starts on a leg bends it. */
  readonly isBending: boolean;
  /** A leg of the shown drawing that a drag is bending; `via` is `null` where it is straight again. */
  readonly bent: (Leg & { readonly via: Geodetic | null }) | null;
  /** Legs keep to fixed angles: by `Ctrl` while it is held, and by the button until the drawing ends. */
  readonly isCtrlHeld: boolean;
  readonly isAngleFixed: boolean;
  /** No point joins another: by the button, until the drawing ends. */
  readonly isJoinOff: boolean;
  /** `Alt` is held: no point joins another. */
  readonly isAltHeld: boolean;
  /** Where the last distance was finished, which is where "Add leg" goes on. */
  readonly end: PointOf | null;
  /** The drawing whose label is being typed on the map. */
  readonly typingId: number | null;
  /** The rings that are put down next. */
  readonly nextRings: readonly Ring[];
  /** What is known of the climb and the descent of distances, by their ids. */
  readonly rises: ReadonlyMap<number, Rise>;
  /** The card with the drawing tools is open. */
  readonly isPaletteOpen: boolean;
  /** Another tool of the map is in use: until one of these is chosen, they take no input. */
  readonly isSuspended: boolean;
  /** True while the tools are worked by key: the centre of the view is then marked. */
  readonly isByKeys: boolean;
  /** The drawing whose removal is the last change of all. */
  readonly removed: Measurement | null;
  /** The next leg is given as a bearing and a length. */
  readonly isByNumbers: boolean;
  /** The leg that is typed so far, shown before it is added. */
  readonly typedLeg: Leg | null;
}

export type Change = Partial<
  Pick<
    Measurement,
    | 'label'
    | 'labelStyle'
    | 'paint'
    | 'look'
    | 'hasFigures'
    | 'extent'
    | 'marker'
    | 'rings'
    | 'shape'
    | 'bends'
    | 'group'
    | 'typeId'
    | 'isLocked'
  >
>;

export interface MeasureSession {
  readonly store: StoreApi<MeasureState>;
  readonly lines: GeoJsonOverlay;
  readonly rings: GeoJsonOverlay;
  /** `isByKeys` stays as it is when it is left out by a key or button that places no point. */
  readonly send: (event: ToolEvent, isByKeys?: boolean) => void;
  /** Lets go of everything while another tool of the map is in use. */
  readonly suspend: () => void;
  /** The other tool was put down. */
  readonly resume: () => void;
  readonly remove: (id: number) => void;
  /** Undoes the removal, while that is the last change. */
  readonly bringBack: () => void;
  readonly setHidden: (id: number, isHidden: boolean) => void;
  /** Where a leg by numbers starts: the last point that is drawn, else the end of the shown distance. */
  readonly numbersFrom: () => Geodetic | null;
  readonly setByNumbers: (isOn: boolean) => void;
  readonly setTypedLeg: (leg: Leg | null) => void;
  /** Ends the next leg exactly at `to`: it joins no point and keeps to no angle. */
  readonly addTypedLeg: (to: Geodetic) => void;
  /** Takes out one leg; the drawing goes with its last one. */
  readonly removeLeg: (id: number, leg: number) => void;
  /** Removes what is lit up, a leg or a drawing, else the shown drawing while its layer is on. */
  readonly removeShown: () => void;
  readonly update: (id: number, change: Change) => void;
  /** What can be done to whole drawings, one or several. */
  readonly arrange: Arranging;
  /** Takes back the last change of the drawings, or makes it again. */
  readonly undo: () => void;
  readonly redo: () => void;
  /** Puts another set of drawings in the place of this one, which cannot be undone. */
  readonly replaceAll: (drawn: Drawn) => void;
  /** Keeps a type, new or changed; every drawing of it that is not locked gets its look. */
  readonly keepType: (type: Omit<OwnType, 'id'>, id?: number) => number;
  /** Gives a drawing the type `typeId` and its look, or takes its type away and leaves the look. */
  readonly giveType: (id: number, typeId: number | null) => void;
  /** Forgets a type; its drawings stay as they look. */
  readonly removeType: (id: number) => void;
  /** Takes the tool of a type in hand. */
  readonly drawType: (type: OwnType) => void;
  /** UNITS: metres to a pixel of the present view. */
  readonly metresPerPx: () => number;
  /** What is chosen: one drawing, several or none. */
  readonly chosenIds: () => readonly number[];
  /** Adds a drawing to those that are chosen, or takes it out. */
  readonly pickAlso: (id: number) => void;
  /** Chooses these and nothing else. */
  readonly pickAll: (ids: readonly number[]) => void;
  /** Holds the chosen drawings as far from their places as `to` is from `from`, until `endCarry`. */
  readonly carry: (from: Geodetic, to: Geodetic) => void;
  readonly endCarry: (isKept: boolean) => void;
  /**
   * Draws a finished distance on from `from`, by default where `nextLeg` says; `to` is the end of
   * the new leg, if it is known. Nothing while something is drawn.
   */
  readonly extend: (from?: PointOf, to?: Geodetic) => void;
  /** Puts a point on the leg that runs under `at` and chooses it; false where no distance does. */
  readonly addPoint: (at: Geodetic) => boolean;
  /** Takes a point out, so that its two legs are one; nothing where `canTakeOut` says no. */
  readonly takeOut: (point: PointOf) => void;
  readonly canTakeOut: (point: PointOf) => boolean;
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
  /** Gives the distance that is drawn, else the shown one, else the next one the shape, or takes it. */
  readonly toggleShape: (shape: LineShape) => void;
  /** Starts or ends the bending of legs. */
  readonly setBending: (isOn: boolean) => void;
  /** Holds a leg of the drawing `id` bent through `at` until `endBend` keeps or reverts it. */
  readonly bend: (id: number, leg: Leg & { readonly share?: number }, at: Geodetic) => void;
  readonly endBend: (isKept: boolean) => void;
  /** What a drag from `at` would bend: the handle of a bent leg that is shown, or any leg in turn. */
  readonly bendAt: (at: Geodetic) => (Leg & { readonly id: number }) | null;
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
  /** The line of a distance that runs under a place: its own (0) or a branch. */
  readonly wayUnder: (at: Geodetic) => { readonly id: number; readonly path: number } | null;
  /** Says the climb and the descent of distances beside their lengths, instead of those said before. */
  readonly setRises: (rises: ReadonlyMap<number, Rise>) => void;
  /** The point of a distance that a new leg near `at` starts from: the chosen one, else the nearest. */
  readonly startNear: (at: Geodetic) => PointOf | undefined;
  /** Takes the readout of a finished measurement off the screen, and lets go of what was chosen. */
  readonly dismiss: () => void;
  /** Whether the pack on the map has no roads to follow. */
  readonly hasNoRoads: () => boolean;
}

/** The shown drawing as it is now, with the point or the leg that is being moved where it is. */
export function shownOf({
  committed,
  shownId,
  moving,
  bent,
}: MeasureState): Measurement | undefined {
  const found = committed.find(({ id }) => id === shownId);
  if (found !== undefined && bent !== null) return withBend(found, bent, bent.via);
  if (found === undefined || moving === null) return found;
  return movedAt(found, moving.from, moving.to);
}

/** How a new drawing of `tool` runs: what a hand drew is one smooth curve. */
function shapeOfNew(tool: MeasureKind | 'select', next: LineShape): LineShape {
  if (isStroke(tool)) return 'curved';
  return isPath(tool) || (isEdge(tool) && next === 'curved') ? next : 'straight';
}

const firstLabelStyle = (kind: MeasureKind): LabelStyle => {
  if (isWords(kind)) return TEXT_STYLE;
  return kind === 'corridor' ? { ...FIGURE_STYLE, place: 'middle' } : FIGURE_STYLE;
};

/** What a stroke may leave out: what is closer than this to its line is not seen on the screen. */
const STROKE_PX = 1.5;

/** Where and how large something new is, beside what the last of its kind says. */
interface MadeFrom {
  readonly id: number;
  readonly points: readonly Geodetic[];
  readonly view: Pick<ViewState, 'bearingDeg' | 'metresPerPixel'>;
}

/**
 * A new drawing of `kind` through `points`: also what is shown while it is drawn. It looks like the last
 * one of its kind that was drawn.
 */
export function newDrawing(
  { committed, nextShape, nextRings, draftWays, ownTypes, nextTypeId }: MeasureState,
  kind: MeasureKind,
  { id, points, view }: MadeFrom,
): Measurement {
  // What is of a type looks like its type; the next plain one does not.
  const last = committed.findLast((each) => each.kind === kind && each.typeId === null);
  const isMeasure = MEASURE_KINDS.some((each) => each === kind);
  const isLong = isStroke(kind) && points.length > 2;
  const drawn = isLong ? simplified(points, STROKE_PX * view.metresPerPixel, MAX_POINTS) : points;
  const { points: places, extent } = madeOf(kind, drawn, view.bearingDeg);
  const type = ownTypes.find((each) => each.id === nextTypeId && each.kind === kind);
  const { marker = FIRST_MARKER } = last ?? {};
  const made: Measurement = {
    id,
    kind,
    label: '',
    // The next one looks like the last one; the label of a measurement is its figures and stays plain.
    labelStyle:
      isMeasure && kind !== 'text' ? FIGURE_STYLE : (last?.labelStyle ?? firstLabelStyle(kind)),
    paint: isMeasure ? null : (last?.paint ?? 'black'),
    look: isMeasure ? lookOf(kind) : (last?.look ?? lookOf(kind)),
    hasFigures: isMeasure || kind === 'corridor' || kind === 'sector',
    extent,
    marker:
      kind === 'marker' && marker !== null
        ? {
            ...marker,
            number: 1 + Math.max(0, ...committed.map((each) => each.marker?.number ?? 0)),
          }
        : null,
    points: places,
    branches: [],
    shape: shapeOfNew(kind, nextShape),
    bends: [],
    ways: draftWays,
    rings: kind === 'rings' ? nextRings : [],
    group: null,
    typeId: null,
    isLocked: false,
  };
  return type === undefined ? made : ofType(made, type);
}

/** The distance that is being drawn, up to its last point. */
export const draftLineOf = ({ draft, nextShape, draftWays }: MeasureState): Line => ({
  kind: draft.tool === 'select' ? 'distance' : draft.tool,
  points: draft.points,
  branches: [],
  bends: [],
  shape: shapeOfNew(draft.tool, nextShape),
  ways: draftWays,
});

/** Whether a drawing of `kind` can have `shape`: an edge is straight or smooth. */
const canBe = (shape: LineShape, kind: MeasureKind): boolean =>
  isPath(kind) || (isEdge(kind) && shape !== 'roads');

/** The point that a leg to a point of `path` comes from: the one before it, or the next at the start. */
const neighbourOf = (path: readonly Geodetic[], index: number): Geodetic | undefined =>
  index === 0 ? path[1] : path[index - 1];

/** Where a leg would be added without a pointer to say where, if there is a finished distance. */
function extendable(state: MeasureState): PointOf | undefined {
  const { draft, committed, shownId, picked, end } = state;
  if (draft.points.length > 0) return undefined;
  const shown = committed.find(({ id }) => id === shownId);
  const found =
    shown !== undefined && isPath(shown.kind)
      ? shown
      : committed.findLast(({ kind }) => isPath(kind));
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

const withoutBlanks = (drawings: Drawings, but: number | null = null): Drawings =>
  drawings.filter((each) => !isWords(each.kind) || each.label.trim() !== '' || each.id === but);

/** Whether two lists are the same to the planner: what was found along roads is not a change. */
const isSameList = (a: Drawings, b: Drawings): boolean =>
  a.length === b.length &&
  a.every((one, i) => {
    const other = b[i];
    if (other === undefined || one === other) return other !== undefined;
    // SAFETY: the keys of a drawing are those of its type.
    const keys = Object.keys(one) as (keyof Measurement)[];
    return keys.every((key) => key === 'ways' || one[key] === other[key]);
  });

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
    nextShape: 'straight',
    draftWays: [],
    isBending: false,
    bent: null,
    several: [],
    isChoosingSeveral: false,
    carrying: null,
    ownTypes: [],
    nextTypeId: null,
    typeInHand: null,
    meaningOf: null,
    copiedLook: null,
    canUndo: false,
    canRedo: false,
    isCtrlHeld: false,
    isAngleFixed: false,
    isJoinOff: false,
    isAltHeld: false,
    end: null,
    typingId: null,
    nextRings: withRadii([], mapSettings.store.getState().radiiM),
    isByKeys: false,
    rises: new Map(),
    isPaletteOpen: false,
    isSuspended: false,
    removed: null,
    isByNumbers: false,
    typedLeg: null,
  }));
  let lastId = 0;
  /** Never given twice, also not after an undo. */
  const newId = (): number => {
    lastId += 1;
    return lastId;
  };
  /** The types count for themselves, so that the first drawing is still number 1. */
  let lastTypeId = 0;
  const history = createHistory();
  let saving: number | undefined;
  /** A drawing that is hidden, or whose layer is switched off, takes nothing from the pointer. */
  const isSeen = ({ kind, isHidden }: Measurement): boolean =>
    isHidden !== true && map.isGroupVisible(kind === 'rings' ? 'range-rings' : 'measure');

  const isShownOnMap = (id: number): boolean =>
    store.getState().committed.some((each) => each.id === id && isSeen(each));

  /** `at`, or the place that a point there goes to: on one of `joins`, else at a fixed angle. */
  const placed = (
    at: Geodetic,
    joins: readonly Geodetic[],
    from: Geodetic | undefined,
    reachPx: number,
  ): Geodetic => {
    const { isAltHeld, isJoinOff, isCtrlHeld, isAngleFixed } = store.getState();
    const on = isAltHeld || isJoinOff ? at : joined(map.camera, joins, at, reachPx);
    if (on !== at || from === undefined || !(isCtrlHeld || isAngleFixed)) return on;
    const { bearing: reference, system } = mapSettings.store.getState();
    return heldToStep(from, at, { reference, system, decimalYear: decimalYearOf(new Date()) });
  };

  const join = (at: Geodetic, reachPx = JOIN_PX): Geodetic => {
    const { draft, committed } = store.getState();
    const { tool, points, drag } = draft;
    const hasLegs = tool !== 'select' && !isOfOne(tool) && tool !== 'note';
    const from = drag === null ? points.at(-1) : neighbourOf(points, drag.index);
    const joins = joinsOfDraft(draft, committed.filter(isSeen));
    return placed(at, joins, hasLegs ? from : undefined, reachPx);
  };

  const nextLeg = (): PointOf | undefined => {
    const state = store.getState();
    return extendable({ ...state, committed: state.committed.filter(isSeen) });
  };

  const none = {
    ...{ shownId: null, picked: null, hinted: null, moving: null, bent: null },
    ...{ several: [], carrying: null, isByNumbers: false, typedLeg: null },
  } as const;

  // The stored radii, until the planner changes them here: from then on they are only written.
  const stopReading = mapSettings.store.subscribe(({ radiiM }) => {
    store.setState({ nextRings: withRadii(store.getState().nextRings, radiiM) });
  });

  /**
   * INVARIANT: every change that the planner makes to the drawings comes through here, with whatever else
   * changes at the same moment, so that nothing is left out of the undo.
   */
  const setList = (
    next: Drawings,
    more: Partial<MeasureState> = {},
    key: string | null = null,
  ): void => {
    const { committed, ownTypes } = store.getState();
    const isSame = isSameList(committed, next) && (more.ownTypes ?? ownTypes) === ownTypes;
    if (!isSame) history.record({ committed, ownTypes }, key, performance.now());
    store.setState({
      ...(isSame ? {} : { removed: null }),
      ...more,
      committed: next,
      ...{ canUndo: history.canUndo(), canRedo: history.canRedo() },
    });
  };

  /** Changes a drawing, unless it is locked. */
  const change = (
    id: number,
    to: (measurement: Measurement) => Measurement,
    key: string | null = null,
  ): void => {
    const { committed } = store.getState();
    const next = committed.map((each) => (each.id === id && !each.isLocked ? to(each) : each));
    setList(next, {}, key);
  };

  const isLocked = (id: number | null | undefined): boolean =>
    store.getState().committed.some((each) => each.id === id && each.isLocked);

  /** Goes a step through the past; a step that shows nothing is passed over. */
  const step = (take: (now: Drawn) => Drawn | null): void => {
    const from: Drawn = store.getState();
    const isShown = ({ committed, ownTypes }: Drawn): boolean =>
      ownTypes !== from.ownTypes ||
      !isSameList(withoutBlanks(from.committed), withoutBlanks(committed));
    let now: Drawn = { committed: from.committed, ownTypes: from.ownTypes };
    let next = take(now);
    while (next !== null) {
      now = next;
      if (isShown(next)) break;
      next = take(now);
    }
    const { ownTypes } = now;
    const committed = withoutBlanks(now.committed);
    const { shownId, several } = store.getState();
    const isThere = (id: number | null): boolean => committed.some((each) => each.id === id);
    const left = several.filter(isThere);
    store.setState({
      removed: null,
      ...none,
      ...{ committed, ownTypes },
      ...(isThere(shownId) && shownId !== null ? { shownId, picked: { id: shownId } } : {}),
      several: left.length > 1 ? left : [],
      ...{ end: null, typingId: null },
      ...{ canUndo: history.canUndo(), canRedo: history.canRedo() },
    });
  };

  /** The list without texts that were never written, but that of `id`. */
  const written = (id: number | null = null): Drawings =>
    withoutBlanks(store.getState().committed, id);

  /** The list with what `commit` finished: a new entry, or the distance that it went on with. */
  const keep = (
    { kind, points }: Commit,
    onto: PointOf | null,
  ): Partial<MeasureState> & Pick<MeasureState, 'committed'> => {
    const { draftWays } = store.getState();
    const committed = written();
    const at = points.at(-1);
    const base = committed.find(({ id }) => id === onto?.id);
    if (base !== undefined && at !== undefined) {
      return {
        committed: committed.map((each) =>
          each === base ? { ...grown(base, points), ways: [...base.ways, ...draftWays] } : each,
        ),
        shownId: base.id,
        end: { id: base.id, at },
      };
    }
    const id = newId();
    const state = { ...store.getState(), committed };
    const made = newDrawing(state, kind, { id, points, view: map.camera.view() });
    return {
      committed: [...committed, made],
      shownId: id,
      // Rings are there to be sized at once, and a text to be typed.
      picked: kind === 'rings' || made.extent !== null || kind === 'marker' ? { id } : null,
      typingId: isWords(kind) ? id : null,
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
    const isOver = draft.points.length > 0 && next.state.points.length === 0;
    const kept = next.commit === null ? null : keep(next.commit, onto);
    const cleaned = isNew ? written(store.getState().typingId) : store.getState().committed;
    setList(kept?.committed ?? cleaned, {
      draft: next.state,
      ...(event.type === 'choose'
        ? { isBending: false, isPaletteOpen: false, nextTypeId: null }
        : {}),
      ...(event.type === 'choose' || event.type === 'extend' ? { isSuspended: false } : {}),
      onto: next.state.points.length > 0 ? onto : null,
      isByKeys,
      ...(isNew
        ? { ...none, isByNumbers: event.type !== 'choose' && store.getState().isByNumbers }
        : {}),
      ...(kept ?? {}),
      // Chosen for one drawing: the next is straight, joins and has any angle.
      ...(isOver
        ? {
            ...{ nextShape: 'straight', draftWays: [], isAngleFixed: false, isJoinOff: false },
            ...{ isByNumbers: false, typedLeg: null },
          }
        : {}),
    });
  };

  const remove = (id: number): void => {
    const { committed, shownId, onto } = store.getState();
    const drawing = committed.find((each) => each.id === id);
    if (drawing === undefined || drawing.isLocked) return;
    setList(
      committed.filter((measurement) => measurement.id !== id),
      {
        removed: drawing,
        hinted: null,
        ...(shownId === id ? none : {}),
        ...(onto?.id === id ? { onto: null } : {}),
      },
    );
  };

  const removeLeg = (id: number, leg: number): void => {
    const found = store.getState().committed.find((measurement) => measurement.id === id);
    if (found === undefined || found.isLocked) return;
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

  const roads = createRoadFollower(map, store);

  const pickAll = (ids: readonly number[]): void => {
    const [first] = ids;
    const isOne = ids.length === 1 && first !== undefined;
    store.setState({
      ...none,
      committed: written(),
      ...(isOne ? { shownId: first, picked: { id: first } } : { several: ids }),
    });
  };
  const chosenIds = (): readonly number[] => {
    const { several, picked } = store.getState();
    if (several.length > 0) return several;
    return picked === null ? [] : [picked.id];
  };
  const metresPerPx = (): number => map.camera.view().metresPerPixel;
  const arrange = createArranging({
    ...{ store, setList, pickAll, newId },
    metresPerPx,
  });

  /** The shown one first, then the newest, so that of two in the same place it is the one that is meant. */
  const seenFirst = (): readonly Measurement[] => {
    const { committed, shownId } = store.getState();
    return committed.filter(isSeen).sort((a, b) => {
      return Number(b.id === shownId) - Number(a.id === shownId) || b.id - a.id;
    });
  };

  const under = (at: Geodetic): Target | null => {
    const ordered = seenFirst();
    return (
      pointUnder(map.camera, ordered, at) ?? pickOf(drawingUnder(map.camera, ordered, at)) ?? null
    );
  };

  return {
    store,
    lines: map.createGeoJsonOverlay('measure', 'measure', MEASURE_LAYERS, drawingPicture),
    rings: map.createGeoJsonOverlay('range-rings', 'range-rings', RING_LAYERS),
    send,
    suspend() {
      send({ type: 'choose', tool: 'select' });
      store.setState({ ...none, isPaletteOpen: false, isSuspended: true });
    },
    resume() {
      store.setState({ isSuspended: false });
    },
    remove,
    bringBack() {
      if (store.getState().removed !== null) step(history.undo);
    },
    setHidden(id, isHidden) {
      change(id, (measurement) => ({ ...measurement, isHidden }));
      const { shownId, typingId } = store.getState();
      if (isHidden && shownId === id) store.setState(none);
      if (isHidden && typingId === id) store.setState({ typingId: null });
    },
    numbersFrom() {
      const { draft, committed, shownId } = store.getState();
      const { tool, points } = draft;
      if (points.length > 0) return isOfOne(tool) ? null : (points.at(-1) ?? null);
      const shown = committed.find(({ id }) => id === shownId);
      return shown !== undefined && isPath(shown.kind) && isSeen(shown)
        ? (nextLeg()?.at ?? null)
        : null;
    },
    setByNumbers(isOn) {
      store.setState({ isByNumbers: isOn, typedLeg: null });
    },
    setTypedLeg(leg) {
      store.setState({ typedLeg: leg });
    },
    addTypedLeg(at) {
      if (store.getState().draft.points.length === 0) this.extend();
      store.setState({ typedLeg: null });
      send({ type: 'tap', at }, false);
    },
    removeLeg,
    removeShown() {
      const { shownId, picked, hinted, several } = store.getState();
      if (hinted === null && several.length > 0) {
        arrange.remove(several);
        return;
      }
      const chosen = picked ?? (shownId === null ? null : { id: shownId });
      const target = hinted ?? (chosen !== null && isShownOnMap(chosen.id) ? chosen : null);
      if (target?.leg !== undefined) removeLeg(target.id, target.leg);
      else if (target !== null) remove(target.id);
    },
    update(id, changes) {
      const found = store.getState().committed.find((each) => each.id === id);
      const key = `${String(id)} ${Object.keys(changes).join(' ')}`;
      if (found?.isLocked === true && changes.isLocked === false) arrange.lock([id], false);
      else change(id, (measurement) => ({ ...measurement, ...changes }), key);
    },
    arrange,
    undo() {
      step(history.undo);
    },
    redo() {
      step(history.redo);
    },
    replaceAll({ committed, ownTypes }) {
      history.clear();
      lastId = committed.reduce((most, { id }) => Math.max(most, id), lastId);
      lastTypeId = ownTypes.reduce((most, { id }) => Math.max(most, id), lastTypeId);
      store.setState({
        ...none,
        removed: null,
        ...{
          committed,
          ownTypes,
          nextTypeId: null,
          end: null,
          typingId: null,
          onto: null,
          rises: new Map(),
        },
        ...{ canUndo: false, canRedo: false },
      });
    },
    metresPerPx,
    keepType(type, old) {
      if (old === undefined) lastTypeId += 1;
      const id = old ?? lastTypeId;
      const { committed, ownTypes } = store.getState();
      const kept: OwnType = { ...type, id };
      const isOld = ownTypes.some((each) => each.id === id);
      const next = committed.map((each) =>
        each.typeId === id && !each.isLocked ? ofType(each, kept) : each,
      );
      setList(next, {
        ownTypes: isOld
          ? ownTypes.map((each) => (each.id === id ? kept : each))
          : [...ownTypes, kept],
      });
      return id;
    },
    giveType(id, typeId) {
      const type = store.getState().ownTypes.find((each) => each.id === typeId);
      change(id, (each) => (type === undefined ? { ...each, typeId: null } : ofType(each, type)));
    },
    removeType(id) {
      const { committed, ownTypes, nextTypeId } = store.getState();
      setList(
        committed.map((each) => (each.typeId === id ? { ...each, typeId: null } : each)),
        {
          ownTypes: ownTypes.filter((each) => each.id !== id),
          nextTypeId: nextTypeId === id ? null : nextTypeId,
        },
      );
    },
    drawType({ id, kind }) {
      send({ type: 'choose', tool: kind }, false);
      store.setState({ nextTypeId: id });
    },
    chosenIds,
    pickAlso(id) {
      const before = chosenIds();
      const next = before.includes(id) ? before.filter((each) => each !== id) : [...before, id];
      pickAll(next);
    },
    pickAll,
    carry(from, to) {
      store.setState({ carrying: { from, to } });
    },
    endCarry(isKept) {
      const { carrying } = store.getState();
      store.setState({ carrying: null });
      if (!isKept || carrying === null) return;
      arrange.alter(chosenIds(), (each) => carried(each, carrying.from, carrying.to));
    },
    nextLeg,
    isShownOnMap,
    extend(from, to) {
      const start = from ?? nextLeg();
      if (start === undefined || isLocked(start.id) || store.getState().draft.points.length > 0)
        return;
      const base = store.getState().committed.find(({ id }) => id === start.id);
      const kind = base?.kind ?? 'distance';
      send({ type: 'extend', from: start.at, kind });
      store.setState({ onto: start, nextShape: base?.shape ?? 'straight' });
      if (to !== undefined) send({ type: 'tap', at: join(to) }, false);
    },
    addPoint(at) {
      if (store.getState().draft.points.length > 0 || under(at)?.at !== undefined) return false;
      const seen = seenFirst().filter(({ kind }) => isPath(kind));
      const leg = legUnder(map.camera, seen, at);
      if (leg === undefined || isLocked(leg.id)) return false;
      change(leg.id, (it) => split(it, leg.index, leg.share));
      const made = store.getState().committed.find(({ id }) => id === leg.id);
      const point = made === undefined ? undefined : legsOf(made)[leg.index]?.b;
      store.setState({
        ...{ ...none, shownId: leg.id, isBending: false },
        picked: { id: leg.id, ...(point === undefined ? {} : { at: point }) },
      });
      return true;
    },
    takeOut({ id, at }) {
      change(id, (it) => withoutPoint(it, at) ?? it);
      const { end } = store.getState();
      store.setState({ picked: { id }, hinted: null, ...(end?.id === id ? { end: null } : {}) });
    },
    canTakeOut: ({ id, at }) =>
      !isLocked(id) &&
      store.getState().committed.some((it) => it.id === id && withoutPoint(it, at) !== null),
    ringsAt(at) {
      const kept = keep({ kind: 'rings', points: [at] }, null);
      setList(kept.committed, { ...none, ...kept });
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
        several: [],
      });
    },
    hint(target) {
      store.setState({ hinted: target });
    },
    move(from, at, reachPx = JOIN_PX) {
      const { committed, shownId } = store.getState();
      const shown = committed.find(({ id }) => id === shownId);
      if (shown === undefined || shown.isLocked) return;
      const joins = joinsOfMove(shown, from, committed.filter(isSeen));
      const path = pathsOf(shown).find((each) => each.some((point) => isSamePlace(point, from)));
      const index = path?.findIndex((point) => isSamePlace(point, from)) ?? 0;
      const { kind } = shown;
      const hasLegs = isPath(kind) || isEdge(kind) || (isOfTwo(kind) && shown.extent === null);
      const other = hasLegs ? neighbourOf(path ?? [], index) : shown.points[0];
      const turnsAbout = other !== undefined && isSamePlace(other, from) ? undefined : other;
      store.setState({ moving: { from, to: placed(at, joins, turnsAbout, reachPx) } });
    },
    join,
    toggleShape(shape) {
      const state = store.getState();
      const shown = state.committed.find(({ id }) => id === state.shownId);
      const present = state.draft.points.length > 0 ? state.nextShape : shown?.shape;
      if (shape === 'roads' && present !== 'roads' && roads.hasNoRoads()) return;
      const isOfNext =
        state.draft.points.length > 0 || shown === undefined || !canBe(shape, shown.kind);
      if (isOfNext) {
        const { tool } = state.draft;
        const isOpen = isPath(tool) && !isStroke(tool);
        if (!isOpen && !(isEdge(tool) && shape === 'curved')) return;
        store.setState({ nextShape: state.nextShape === shape ? 'straight' : shape });
      } else if (isShownOnMap(shown.id)) {
        change(shown.id, (it) => ({ ...it, shape: it.shape === shape ? 'straight' : shape }));
      }
    },
    setBending(isOn) {
      if (isOn && store.getState().draft.points.length > 0) return;
      if (isOn) send({ type: 'choose', tool: 'select' });
      store.setState({ isBending: isOn, bent: null });
    },
    bendAt(at) {
      const { isBending, shownId } = store.getState();
      const seen = seenFirst().filter(({ kind, isLocked: isHeld }) => isPath(kind) && !isHeld);
      const shown = seen.filter(({ id }) => id === shownId);
      const handle = bendUnder(map.camera, shown, at);
      return handle ?? (isBending ? legUnder(map.camera, seen, at) : undefined) ?? null;
    },
    bend(id, { a, b, share = 0.5 }, at) {
      const via = viaOf({ a, b }, share, at);
      // Back at the middle of the straight leg, it is straight again.
      const middle = { latDeg: (a.latDeg + b.latDeg) / 2, lonDeg: (a.lonDeg + b.lonDeg) / 2 };
      const isStraight = joined(map.camera, [middle], via, JOIN_PX) !== via;
      store.setState({ shownId: id, picked: { id }, bent: { a, b, via: isStraight ? null : via } });
    },
    endBend(isKept) {
      const { bent } = store.getState();
      const shown = shownOf(store.getState());
      if (isKept && bent !== null && shown !== undefined) change(shown.id, () => shown);
      store.setState({ bent: null });
    },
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
      const isClosed = isEdge(tool) && points.length >= 3 && isSamePlace(points[0], to);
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
    under,
    wayUnder(at) {
      const target = under(at);
      const found = store.getState().committed.find(({ id }) => id === target?.id);
      if (found === undefined || !isPath(found.kind)) return null;
      const point = target?.at;
      if (point !== undefined) {
        const path = pathsOf(found).findIndex((points) =>
          points.some((each) => isSamePlace(each, point)),
        );
        return path < 0 ? null : { id: found.id, path };
      }
      const leg = legUnder(map.camera, [found], at);
      if (leg === undefined) return null;
      const path = pathsOf(found).findIndex((points) =>
        points.some((b, i) => b === leg.b && points[i - 1] === leg.a),
      );
      return path < 0 ? null : { id: found.id, path };
    },
    setRises(rises) {
      store.setState({ rises });
    },
    startNear(at) {
      const { committed, shownId, picked } = store.getState();
      const distances = committed.filter((each) => isPath(each.kind) && isSeen(each)).toReversed();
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
    hasNoRoads: roads.hasNoRoads,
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
