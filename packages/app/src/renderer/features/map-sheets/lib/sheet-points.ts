/**
 * The points of a sheet that is being placed, and what they say of its place (M15-T07).
 *
 * @remarks
 * Owns: a point as the planner gives it, its reading in the grid of the sheet, and `judge`: the place of the
 * sheet, how far each point is off, and which one does not fit.
 * Does not own: the fit (`@miltiadis/domain/georef`), the steps of the window (`../model/placing.ts`) or
 * the words.
 * Runs in: Electron renderer, without the DOM.
 */
import {
  GeoStatus,
  geodeticFromGrid,
  gridFromGeodetic,
  parseCoordinateText,
  sheetGrid,
  utmZone,
  type SavedSheetPoint,
  type SheetGrid,
  type SheetGridId,
} from '@miltiadis/domain';
import {
  LEAST_POINTS,
  modelOf,
  placeSheet,
  suggestCrossing,
  type Place,
  type PlacedByPoints,
  type PlacementError,
  type SheetPlacement,
} from '@miltiadis/domain/georef';

/** The grid that is printed on a sheet; `pack-frame` when nobody knows it. */
export interface GridChoice {
  readonly id: SheetGridId;
  /** Null for a grid without zones. */
  readonly utmZone: number | null;
}

/** Where a point lies on the ground: as it was typed or suggested, or pressed on the map. */
export type Said =
  | { readonly by: 'text'; readonly text: string; readonly isSuggested: boolean }
  /** Longitude and latitude on WGS 84. */
  | { readonly by: 'map'; readonly place: Place };

export interface SheetPoint {
  readonly id: number;
  /** UNITS: pixels of the sheet. */
  readonly at: Place;
  readonly said: Said;
  /** Whether the sheet is placed by it. */
  readonly isUsed: boolean;
}

/** What nobody could check of points that came from a file: the fit cannot show it. */
export type PointDoubt = 'grid' | 'size';

export type Paper = PlacedByPoints['paper'];
export type Margin = readonly [Place, Place, Place, Place];

/** A new margin cuts so much from each side. */
const FIRST_CUT = 0.06;

/** The margin that the planner starts from: a little inside the edge of the sheet. */
export const firstMargin = ({
  widthPx,
  heightPx,
}: {
  readonly widthPx: number;
  readonly heightPx: number;
}): Margin => {
  const [x, y] = [widthPx * FIRST_CUT, heightPx * FIRST_CUT];
  return [
    [x, y],
    [widthPx - x, y],
    [widthPx - x, heightPx - y],
    [x, heightPx - y],
  ];
};

export const gridOf = ({ id, utmZone: zone }: GridChoice): SheetGrid =>
  sheetGrid(id, zone === null ? null : utmZone(zone));

/**
 * The older system that a printed grid belongs to, and how well its place on the map is known; null for WGS 84.
 * No point can tell of it: they agree with each other however far the whole system lies off.
 */
export function datumOf(
  id: GridChoice['id'],
): { readonly name: 'ed50' | 'greek'; readonly accuracyM: number } | null {
  if (id !== 'ed50-utm' && id !== 'ggrs87-tm87') return null;
  // The accuracy is that of the system, the same in each zone.
  const { accuracyMm } = sheetGrid(id, id === 'ed50-utm' ? utmZone(34) : null);
  return { name: id === 'ed50-utm' ? 'ed50' : 'greek', accuracyM: accuracyMm / 1000 };
}

/** East and north of `point` in `grid`, or longitude and latitude; null while they are not known. */
export function valueOf({ said }: SheetPoint, grid: SheetGrid): Place | null {
  if (said.by === 'text') {
    const read = parseCoordinateText(said.text, grid);
    return read.ok ? read.value.grid : null;
  }
  const out = new Float64Array(2);
  const [lon, lat] = said.place;
  if (gridFromGeodetic(grid, lat, lon, out) !== GeoStatus.Ok) return null;
  return [out[0] ?? 0, out[1] ?? 0];
}

/** `value` as the field shows it and reads it again. */
export function textOf([x, y]: Place, { id }: Pick<SheetGrid, 'id'>): string {
  if (id === 'wgs84-geo') return `${y.toFixed(6)}, ${x.toFixed(6)}`;
  return `${String(Math.round(x))} ${String(Math.round(y))}`;
}

/** The point as the record of a sheet holds it; null while its place on the ground is not known. */
export function savedPoint(point: SheetPoint, grid: SheetGrid): SavedSheetPoint | null {
  const value = valueOf(point, grid);
  if (value === null) return null;
  const [x, y] = point.at;
  const units = grid.id === 'wgs84-geo' ? 1e8 : 1000;
  return {
    id: point.id,
    at: { xMilli: Math.round(x * 1000), yMilli: Math.round(y * 1000) },
    east: Math.round(value[0] * units),
    north: Math.round(value[1] * units),
    isUsed: point.isUsed,
  };
}

/** The point of a record as the window works with it. */
export function pointOf(
  { id, at, east, north, isUsed }: SavedSheetPoint,
  grid: SheetGrid,
): SheetPoint {
  const isDegrees = grid.id === 'wgs84-geo';
  const text = isDegrees
    ? `${(north / 1e8).toFixed(8)}, ${(east / 1e8).toFixed(8)}`
    : `${String(east / 1000)} ${String(north / 1000)}`;
  return {
    id,
    at: [at.xMilli / 1000, at.yMilli / 1000],
    isUsed,
    said: { by: 'text', text, isSuggested: false },
  };
}

/** A point that does not fit the others, and what those say of it. */
export interface OddPoint {
  readonly id: number;
  /** How many the others are. */
  readonly others: number;
  /** What they suggest instead, as a text for the field. */
  readonly text: string;
}

export interface Judgement {
  /** Null while the points give no place. */
  readonly placement: SheetPlacement | null;
  /** Why they give none. */
  readonly error: PlacementError | null;
  /** UNITS: metres; how far each used point is off, by its number. */
  readonly offM: ReadonlyMap<number, number>;
  /** How far the points that agree are off at most: how well the sheet lies by them. */
  readonly fitsM: number;
  /** Whether there are more points than the fit needs: else they agree whatever they say. */
  readonly isTested: boolean;
  readonly odd: OddPoint | null;
}

const NOTHING: Judgement = {
  placement: null,
  error: null,
  offM: new Map(),
  fitsM: 0,
  isTested: false,
  odd: null,
};

/** How many more points it takes until they can speak against each other: a third one changes the model. */
export function untilTested(
  points: readonly SheetPoint[],
  choice: GridChoice,
  paper: Paper,
): number {
  const grid = gridOf(choice);
  const known = points.filter((point) => point.isUsed && valueOf(point, grid) !== null).length;
  let count = known + 1;
  while (count <= LEAST_POINTS[modelOf(paper, count)]) count += 1;
  return count - known;
}

/** The place that the used points with a known place on the ground give. */
export function judge(points: readonly SheetPoint[], choice: GridChoice, paper: Paper): Judgement {
  const grid = gridOf(choice);
  const used = points.flatMap((point) => (point.isUsed ? (savedPoint(point, grid) ?? []) : []));
  const placed = { grid: choice.id, utmZone: choice.utmZone, paper, points: used };
  const found = placeSheet(placed);
  if (!found.ok) return { ...NOTHING, error: found.error };
  const placement = found.value;
  const { check } = placement;
  const offM = new Map(used.map(({ id }, i) => [id, check.offM[i] ?? 0]));
  return {
    placement,
    error: null,
    offM,
    fitsM: Math.max(
      0,
      ...used.flatMap(({ id }, i) => (id === check.odd?.id ? [] : (check.offM[i] ?? 0))),
    ),
    isTested: used.length > LEAST_POINTS[modelOf(paper, used.length)],
    odd: check.odd && oddOf(check.odd, placement, grid),
  };
}

function oddOf(
  { id, expected }: NonNullable<SheetPlacement['check']['odd']>,
  { fit, grid: fitGrid, isSouth, points: all }: SheetPlacement,
  grid: SheetGrid,
): OddPoint {
  const others = all.filter((point) => point.id !== id);
  const at = all.find((point) => point.id === id)?.sheet;
  let meant = expected;
  if (at !== undefined && grid.id !== 'wgs84-geo') {
    // What is printed there is a crossing, if the others stand on some.
    meant = suggestCrossing(fit, others, at) ?? expected;
  }
  const out = new Float64Array(2);
  if (grid.id === 'wgs84-geo') {
    if (
      geodeticFromGrid(fitGrid, expected[0], expected[1], out, isSouth ?? false) === GeoStatus.Ok
    ) {
      meant = [out[1] ?? 0, out[0] ?? 0];
    }
  }
  return {
    id,
    others: others.length,
    text: textOf(meant, grid),
  };
}

/** What is said of a new point at `at`: the crossing that is most likely meant, or nothing yet. */
export function firstSaid(at: Place, { placement }: Judgement, choice: GridChoice): Said {
  const crossing =
    placement === null || choice.id === 'wgs84-geo'
      ? null
      : suggestCrossing(placement.fit, placement.points, at);
  return {
    by: 'text',
    text: crossing === null ? '' : textOf(crossing, choice),
    isSuggested: crossing !== null,
  };
}
