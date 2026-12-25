/**
 * Drawing something new: the tool in hand, its points and what they become (M1 plan 8).
 *
 * @remarks
 * Owns: when a draft is a finished drawing, and going on from one that is.
 * Does not own: what each event does to the points (`tool-machine.ts`) or what a new drawing is like (`new-drawing.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { grown, isSamePlace, type Leg, type PointOf } from '../lib/shape.ts';
import type { Desk } from './desk.ts';
import { withoutBlanks } from './drawings-part.ts';
import type { Joining } from './joining.ts';
import { isEdge, isOfOne, isPath, isStroke, isWords, type MeasureKind } from './kinds.ts';
import { NONE_CHOSEN, type MeasureState } from './measure-state.ts';
import type { LineShape } from './measurement.ts';
import { newDrawing } from './new-drawing.ts';
import type { OwnType } from './own-types.ts';
import type { Picking } from './pick.ts';
import { transition, type Commit, type ToolEvent } from './tool-machine.ts';

export interface Drafting {
  /** `isByKeys` stays as it is when it is left out by a key or button that places no point. */
  readonly send: (event: ToolEvent, isByKeys?: boolean) => void;
  /** Lets go of everything while another tool of the map is in use. */
  readonly suspend: () => void;
  /** The other tool was put down. */
  readonly resume: () => void;
  /** Places the next point of the draft, by a tap or a key; an area ends at its first corner. */
  readonly place: (at: Geodetic, isByKeys: boolean, reachPx?: number) => void;
  /**
   * Draws a finished distance on from `from`, by default where `nextLeg` says; `to` is the end of
   * the new leg, if it is known. Nothing while something is drawn.
   */
  readonly extend: (from?: PointOf, to?: Geodetic) => void;
  /** Gives the distance that is drawn, else the shown one, else the next one the shape, or takes it. */
  readonly toggleShape: (shape: LineShape) => boolean;
  /** Starts or ends the bending of legs. */
  readonly setBending: (isOn: boolean) => void;
  /** Puts range rings round a place, whatever the tool in use. */
  readonly ringsAt: (at: Geodetic) => void;
  /** Takes the tool of a type in hand. */
  readonly drawType: (type: OwnType) => void;
  /** Where a leg by numbers starts: the last point that is drawn, else the end of the shown distance. */
  readonly numbersFrom: () => Geodetic | null;
  readonly setByNumbers: (isOn: boolean) => void;
  readonly setTypedLeg: (leg: Leg | null) => void;
  /** Ends the next leg exactly at `to`: it joins no point and keeps to no angle. */
  readonly addTypedLeg: (to: Geodetic) => void;
}

/** Whether a drawing of `kind` can have `shape`: an edge is straight or smooth. */
const canBe = (shape: LineShape, kind: MeasureKind): boolean =>
  isPath(kind) || (isEdge(kind) && shape !== 'roads');

export function createDrafting(
  { map, store, drawings, find, isLocked, setList, change }: Desk,
  { nextLeg, isShownOnMap }: Picking,
  { join }: Joining,
  /** Whether no line can be led along roads. */
  hasNoRoads: () => boolean,
): Drafting {
  /** The list with what `commit` finished: a new entry, or the distance that it went on with. */
  const keep = (
    { kind, points }: Commit,
    onto: PointOf | null,
  ): Partial<MeasureState> & Pick<MeasureState, 'committed'> => {
    const { draftWays } = store.getState();
    const committed = withoutBlanks(store.getState().committed);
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
    const id = drawings.newId();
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
    // Chosen, the same tool sets the pointer too: a terrain tool may have had it.
    if (next.state.tool !== draft.tool || event.type === 'choose') {
      map.pointer.setMode(next.state.tool === 'select' ? 'navigate' : 'draw');
    }
    // With the last tool put away, what it made stays shown, so that its points can be moved.
    const isOther = event.type === 'choose' && event.tool !== 'select';
    const isNew = isOther || next.state.points.length > draft.points.length;
    const isOver = draft.points.length > 0 && next.state.points.length === 0;
    const kept = next.commit === null ? null : keep(next.commit, onto);
    const cleaned = isNew
      ? withoutBlanks(store.getState().committed, store.getState().typingId)
      : store.getState().committed;
    setList(kept?.committed ?? cleaned, {
      draft: next.state,
      ...(event.type === 'choose'
        ? { isBending: false, isPaletteOpen: false, nextTypeId: null }
        : {}),
      ...(event.type === 'choose' || event.type === 'extend' ? { isSuspended: false } : {}),
      onto: next.state.points.length > 0 ? onto : null,
      isByKeys,
      ...(isNew
        ? { ...NONE_CHOSEN, isByNumbers: event.type !== 'choose' && store.getState().isByNumbers }
        : {}),
      ...(kept ?? {}),
      // Chosen for one drawing: the next is straight, joins and has any angle.
      ...(isOver
        ? {
            nextShape: 'straight',
            draftWays: [],
            isAngleFixed: false,
            isJoinOff: false,
            isByNumbers: false,
            typedLeg: null,
          }
        : {}),
    });
  };
  const extend: Drafting['extend'] = (from, to) => {
    const start = from ?? nextLeg();
    if (start === undefined || isLocked(start.id) || store.getState().draft.points.length > 0)
      return;
    const base = find(start.id);
    const kind = base?.kind ?? 'distance';
    send({ type: 'extend', from: start.at, kind });
    store.setState({ onto: start, nextShape: base?.shape ?? 'straight' });
    if (to !== undefined) send({ type: 'tap', at: join(to) }, false);
  };

  return {
    send,
    extend,
    suspend() {
      send({ type: 'choose', tool: 'select' });
      store.setState({ ...NONE_CHOSEN, isPaletteOpen: false, isSuspended: true });
    },
    resume() {
      store.setState({ isSuspended: false });
    },
    place(at, isByKeys, reachPx) {
      const { tool, points } = store.getState().draft;
      const to = join(at, reachPx);
      const isClosed = isEdge(tool) && points.length >= 3 && isSamePlace(points[0], to);
      send(isClosed ? { type: 'finish' } : { type: 'tap', at: to }, isByKeys);
    },
    toggleShape(shape) {
      const state = store.getState();
      const shown = find(state.shownId);
      const present = state.draft.points.length > 0 ? state.nextShape : shown?.shape;
      if (shape === 'roads' && present !== 'roads' && hasNoRoads()) return false;
      const isOfNext =
        state.draft.points.length > 0 || shown === undefined || !canBe(shape, shown.kind);
      if (isOfNext) {
        const { tool } = state.draft;
        const isOpen = isPath(tool) && !isStroke(tool);
        if (!isOpen && !(isEdge(tool) && shape === 'curved')) return false;
        store.setState({ nextShape: state.nextShape === shape ? 'straight' : shape });
      } else if (!isShownOnMap(shown.id) || isLocked(shown.id)) return false;
      else change(shown.id, (it) => ({ ...it, shape: it.shape === shape ? 'straight' : shape }));
      return true;
    },
    setBending(isOn) {
      if (isOn && store.getState().draft.points.length > 0) return;
      if (isOn) send({ type: 'choose', tool: 'select' });
      store.setState({ isBending: isOn, bent: null });
    },
    ringsAt(at) {
      const kept = keep({ kind: 'rings', points: [at] }, null);
      setList(kept.committed, { ...NONE_CHOSEN, ...kept });
    },
    drawType({ id, kind }) {
      send({ type: 'choose', tool: kind }, false);
      store.setState({ nextTypeId: id });
    },
    numbersFrom() {
      const { draft, shownId } = store.getState();
      const { tool, points } = draft;
      if (points.length > 0) return isOfOne(tool) ? null : (points.at(-1) ?? null);
      const shown = find(shownId);
      return shown !== undefined && isPath(shown.kind) && isShownOnMap(shown.id)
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
      if (store.getState().draft.points.length === 0) extend();
      store.setState({ typedLeg: null });
      send({ type: 'tap', at }, false);
    },
  };
}
