/**
 * What the terrain tools have on the map, as it is or as a video shows it at a moment (M2 plan, T31, T105).
 *
 * @remarks
 * Owns: `drawnNow` and `drawnAt`: the lines and places that are drawn; `shareAt`: how much of each raster of a
 * view is there; `profileAt`: the profile beside the map; `keptThings`: what is kept as the studio lists it.
 * Does not own: putting them on the map (`follow-tools.ts`), their features (`../lib/overlay.ts`) or a moment
 * (`entities/moment`).
 * Runs in: Electron renderer, without the DOM.
 *
 * Only what is kept can be in a video, since a step names it by its id.
 */
import { keyOf, shownOf, type Moment } from '@/entities/moment/index.ts';
import type { RasterShown, ShareOf } from '@/shared/map-adapter/index.ts';
import { placeNames, titleOf, type NameWords } from '../lib/names.ts';
import { ALL_SHOWN, type Drawn } from '../lib/overlay.ts';
import { isOffMap, keptIdOf, type Kept } from './kept.ts';
import { OVERVIEW_RASTER } from './overview.ts';
import { isRasterOfOpenView, type ToolsState } from './terrain-tools.ts';
import type { TerrainTool } from './tool-points.ts';

export type ToolsOnMap = Pick<
  ToolsState,
  'places' | 'loose' | 'line' | 'kept' | 'openLine' | 'openView'
>;

/** A kept one but for how much of it is there. */
function drawnKept(each: Kept, words: Pick<NameWords, 'observer'>): Drawn {
  const isView = each.kind === 'view';
  const { a, b } = placeNames(each, words);
  return {
    line: isView ? null : { a: each.a, b: each.b },
    answer: each.line,
    observer: isView ? each.a : null,
    held: null,
    names: { a, b, observer: a },
    lineLabel: each.label,
    viewLabel: each.label,
  };
}

/** What is on the map while no video is shown. */
export function drawnNow(
  { places, loose, line, kept, openLine, openView }: ToolsOnMap,
  words: NameWords,
  /** Whether the card of several views is open, which names its places by their titles. */
  areSeveral: boolean,
  /** What the place of the eye is called while it is on a drawn line; null while it is on none. */
  eyeOnLine: string | null,
  /** The rest of the circle of the open view, where the pack ends before it. */
  beyond: NonNullable<Drawn['beyond']>,
): readonly Drawn[] {
  const drawn = kept
    .filter((each) => !isOffMap(each) && each.id !== openLine && each.id !== openView)
    .map((each) =>
      drawnKept(each, areSeveral ? { ...words, observer: titleOf(each, words) } : words),
    );
  const [lineOpen, viewOpen] = [openLine, openView].map((id) =>
    kept.find((each) => each.id === id),
  );
  const { observer, held } = places;
  const now: Drawn = {
    line: places.line === null ? null : { a: places.line.a, b: places.line.b ?? loose },
    answer: line,
    observer,
    held,
    names: {
      ...placeNames(lineOpen, words),
      observer:
        viewOpen === undefined ? (eyeOnLine ?? words.observer) : placeNames(viewOpen, words).a,
    },
    beyond,
    lineLabel: lineOpen?.label ?? '',
    viewLabel: viewOpen?.label ?? '',
  };
  return [...drawn, now];
}

/** What of the kept ones is there at `moment`; one without a step is not in the video. */
export function drawnAt(
  { kept, line, openLine }: ToolsOnMap,
  words: Pick<NameWords, 'observer'>,
  moment: Moment,
  /** UNITS: millimetres. */
  lengthText: (mm: number) => string,
): readonly Drawn[] {
  return kept.flatMap((each) => {
    const thing = { of: 'kept', id: each.id } as const;
    if (isOffMap(each) || !moment.shown.has(keyOf(thing))) return [];
    const { opacity, from, to, hasRest, hasLength } = shownOf(moment, thing);
    // The tools have the newest answer of the one that they work on.
    const answer = each.id === openLine && line !== null ? line : each.line;
    const isTold = hasLength && answer !== null && from <= 0 && to > 0;
    const tipLabel = isTold ? lengthText(answer.section.lengthMm * to) : '';
    const shown = { ...ALL_SHOWN, opacity, from, to, hasRest, tipLabel };
    return [{ ...drawnKept({ ...each, line: answer }, words), shown }];
  });
}

const NONE: RasterShown = { opacity: 0, reachMm: null };
const ALL: RasterShown = { opacity: 1, reachMm: null };

/** How much of each raster is there at `moment`: of views as their steps say, of other layers all of it. */
export function shareAt(
  { kept, openView }: Pick<ToolsOnMap, 'kept' | 'openView'>,
  moment: Moment,
): ShareOf {
  const ofKept = (id: number | null): RasterShown => {
    const view = kept.find((each) => each.id === id);
    if (view === undefined) return NONE;
    const thing = { of: 'kept', id: view.id } as const;
    if (!moment.shown.has(keyOf(thing))) return NONE;
    const { opacity, grown } = shownOf(moment, thing);
    return { opacity, reachMm: grown < 1 ? grown * view.radiusM * 1000 : null };
  };
  return (rasterId) => {
    if (rasterId === OVERVIEW_RASTER) return NONE;
    if (isRasterOfOpenView(rasterId)) return ofKept(openView);
    const id = keptIdOf(rasterId);
    return id === null ? ALL : ofKept(id);
  };
}

/** The ground along a kept profile, as far as a video shows it. */
export interface ProfileShown {
  readonly name: string;
  /** UNITS: millimetres; null where no height is known. */
  readonly groundMm: readonly (number | null)[];
  readonly lengthMm: number;
  /** The part of the line that is there, 0 to 1. */
  readonly from: number;
  readonly to: number;
  /** Where the line has come to, while it runs. */
  readonly tip: number | null;
  readonly hasRest: boolean;
  readonly opacity: number;
}

/** The profile that stands beside the map at `moment`: of several the last one that was kept. */
export function profileAt(
  { kept, line, openLine }: Pick<ToolsOnMap, 'kept' | 'line' | 'openLine'>,
  words: NameWords,
  moment: Moment,
): ProfileShown | null {
  for (const each of kept.toReversed()) {
    const thing = { of: 'kept', id: each.id } as const;
    if (each.kind !== 'profile' || isOffMap(each) || !moment.shown.has(keyOf(thing))) continue;
    const { opacity, from, to, tip, hasRest } = shownOf(moment, thing);
    const answer = each.id === openLine && line !== null ? line : each.line;
    if (opacity <= 0 || answer === null) continue;
    const { groundMm, lengthMm } = answer.section;
    if (groundMm.every((mm) => mm === null)) continue;
    return { name: titleOf(each, words), groundMm, lengthMm, from, to, tip, hasRest, opacity };
  }
  return null;
}

export interface KeptThing {
  readonly of: 'kept';
  readonly id: number;
  readonly name: string;
  readonly kind: TerrainTool;
  readonly sort: 'line' | 'area';
}

/** What is kept and on the map, in the order in which it was kept. */
export const keptThings = (
  { kept }: Pick<ToolsOnMap, 'kept'>,
  words: NameWords,
): readonly KeptThing[] =>
  kept
    .filter((each) => !isOffMap(each))
    .map((each) => ({
      of: 'kept',
      id: each.id,
      name: titleOf(each, words),
      kind: each.kind,
      sort: each.kind === 'view' ? 'area' : 'line',
    }));
