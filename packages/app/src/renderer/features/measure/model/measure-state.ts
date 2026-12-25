/**
 * What a person is doing with the drawings of a map: the state of the measure session.
 *
 * @remarks
 * Owns: the shape of that state, how it starts and what is read off it.
 * Does not own: the drawings and the types (`drawings.ts`), of which it holds the present set so that a
 * selection never stands beside a list that no longer has it.
 * Runs in: Electron renderer, without the DOM.
 */
import type { Geodetic } from '@miltiadis/domain';
import { movedAt } from '../lib/figures.ts';
import { withBend, type Leg, type PointOf } from '../lib/shape.ts';
import { NOTHING_DRAWN, type DrawingsState } from './drawings.ts';
import type { LineShape, Measurement, Ring, Way } from './measurement.ts';
import { INITIAL_STATE, type ToolState } from './tool-machine.ts';

/** How far a line goes up and down along its whole way. */
export interface Rise {
  readonly upM: number;
  readonly downM: number;
  /** The drawing as it was when this was worked out (`DrawnDistance.key`). */
  readonly of: object;
}

/** The parts of a drawing that say where it runs. */
const COURSE = ['points', 'branches', 'shape', 'bends', 'ways'] as const;

/**
 * The drawing whose card shows: the chosen one, or the one drawn last. None while its text is typed on the
 * map, where the card would show the same field again.
 */
export function idOfChosen({
  picked,
  shownId,
  typingId,
}: Pick<MeasureState, 'picked' | 'shownId' | 'typingId'>): number | null {
  const id = picked?.id ?? shownId;
  return id === typingId ? null : id;
}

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

export interface MeasureState extends DrawingsState {
  readonly draft: ToolState;
  /** The point of a finished distance that the draft goes on from; `null` for a new drawing. */
  readonly onto: PointOf | null;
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
  /** The type of what is drawn next with the tool in hand. */
  readonly nextTypeId: number | null;
  /** The group that new drawings go into; one that is gone counts as none. */
  readonly nextGroupId: number | null;
  /** While not `null` the map shows these alone, whatever is hidden; it is not saved. */
  readonly onlyIds: ReadonlySet<number> | null;
  /** The fields of what is chosen are asked for; who shows them answers by setting it back. */
  readonly isEditAsked: boolean;
  /** The dialog for a type is open: for a new one, or for the one with this number. */
  readonly typeInHand: 'new' | 'of-chosen' | number | null;
  /** The card "What it means" is open: for what is chosen, or for the signs of the map. */
  readonly meaningOf: 'chosen' | 'map' | null;
  /** The field of the chosen drawing that a key asked for: it opens and takes the keyboard. */
  readonly askedField: 'type' | 'turn' | 'size' | 'along' | null;
  /** What "Copy look" took. */
  /** How many projects were opened so far: a number of a group or a type means nothing in another one. */
  readonly openings: number;
  readonly copiedLook: Pick<Measurement, 'look' | 'paint' | 'labelStyle'> | null;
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
  /** The next leg is given as a bearing and a length. */
  readonly isByNumbers: boolean;
  /** The leg that is typed so far, shown before it is added. */
  readonly typedLeg: Leg | null;
}

export const initialState = (nextRings: readonly Ring[]): MeasureState => ({
  ...NOTHING_DRAWN,
  draft: INITIAL_STATE,
  onto: null,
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
  nextTypeId: null,
  nextGroupId: null,
  onlyIds: null,
  isEditAsked: false,
  typeInHand: null,
  meaningOf: null,
  askedField: null,
  openings: 0,
  copiedLook: null,
  isCtrlHeld: false,
  isAngleFixed: false,
  isJoinOff: false,
  isAltHeld: false,
  end: null,
  typingId: null,
  nextRings,
  isByKeys: false,
  rises: new Map(),
  isPaletteOpen: false,
  isSuspended: false,
  isByNumbers: false,
  typedLeg: null,
});

/** Nothing is chosen, lit up or held. */
export const NONE_CHOSEN = {
  shownId: null,
  picked: null,
  hinted: null,
  moving: null,
  bent: null,
  several: [],
  carrying: null,
  isByNumbers: false,
  typedLeg: null,
} as const satisfies Partial<MeasureState>;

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
