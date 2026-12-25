/**
 * Drawings for and from other map programs (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: which points, lines and areas another program sees of a drawing, and which drawing a point, a line or
 * an area of another program becomes.
 * Does not own: the formats (`@miltiadis/domain/exchange`) or the numbers of a saved drawing
 * (`../model/drawings-part.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * A drawing goes out with its own fields beside its shape, so that it comes back as it was. Where the shape
 * is all there is of it, the shape is what counts: it may have been changed elsewhere.
 */
import { savedDrawingOf, type Geodetic } from '@miltiadis/domain';
import type { MapFeature, PlaceE8 } from '@miltiadis/domain/exchange';
import type { Group } from '@/entities/map-project/index.ts';
import { drawingOf, savedOf, withoutBlanks, type Drawings } from '../model/drawings-part.ts';
import { isOff } from '../model/in-groups.ts';
import { hasFill, isOfOne } from '../model/kinds.ts';
import { firstLookOf } from '../model/look.ts';
import {
  FIGURE_STYLE,
  FIRST_MARKER,
  PAINTS,
  type Measurement,
  type Paint,
} from '../model/measurement.ts';
import { coursePaths } from './course.ts';
import { edgesOf } from './figures.ts';
import { colorOf, type Palette } from './paints.ts';
import { simplified } from './stroke.ts';

type Places = readonly Geodetic[];
type Shape = MapFeature['shape'];

const E8 = 100_000_000;
const placeE8 = ({ latDeg, lonDeg }: Geodetic): PlaceE8 => ({
  latE8: Math.round(latDeg * E8),
  lonE8: Math.round(lonDeg * E8),
});
const placeOf = ({ latE8, lonE8 }: PlaceE8): Geodetic => ({
  latDeg: latE8 / E8,
  lonDeg: lonE8 / E8,
});

/** Marks what goes along with a drawing, such as the second of its rings, and is no drawing itself. */
const ALONG = { along: true };

/** What another program sees of `drawing`: the first shape stands for all of it. */
function shapesOf(drawing: Measurement): readonly { shape: Shape; places: Places }[] {
  const { kind, points, rings } = drawing;
  const area = (edge: Places) => ({ shape: 'area' as const, places: edge.slice(0, -1) });
  if (kind === 'rings') {
    return rings.flatMap(({ radiusM }) => {
      const across = 2 * radiusM;
      const extent = { kind: 'box', lengthM: across, widthM: across, turnDeg: 0 } as const;
      return edgesOf({ ...drawing, kind: 'circle', extent }).map(area);
    });
  }
  if (isOfOne(kind)) return [{ shape: 'point', places: points }];
  if (hasFill(kind)) return edgesOf(drawing).map(area);
  return coursePaths(drawing).map((places) => ({ shape: 'line', places }));
}

/** How drawings are named and coloured for another program. */
export interface OutLook {
  readonly palette: Palette;
  /** What the drawing is called in the list; its label when it has one. */
  readonly nameOf: (drawing: Measurement) => string;
  /** Its figures, and what its type means. */
  readonly noteOf: (drawing: Measurement) => string;
}

/** The shapes of `drawings` for a file; those that are hidden, or whose group is, are left out. */
export function featuresOf(
  drawings: Drawings,
  groups: readonly Group[],
  { palette, nameOf, noteOf }: OutLook): MapFeature[] {
  return withoutBlanks(drawings)
    .filter((each) => !isOff({ groups }, each))
    .flatMap((drawing) => {
      const { paint, look } = drawing;
      const own = savedOf({ ...drawing, typeId: null, ways: [] }, null);
      const stroke = colorOf(paint, palette);
      return shapesOf(drawing).map(({ shape, places }, i): MapFeature => ({
        shape,
        points: places.map(placeE8),
        name: nameOf(drawing),
        note: i === 0 ? noteOf(drawing) : '',
        stroke,
        fill: shape === 'area' && look.fill !== 'none' ? stroke : null,
        own: i === 0 ? own : ALONG,
      }));
    });
}

const channels = (hex: string): readonly number[] =>
  [1, 3, 5].map((from) => Number.parseInt(hex.slice(from, from + 2), 16));

/** The paint nearest to `color`; null for none, which is the plain colour of a drawing. */
export function nearestPaint(color: string | null, palette: Palette): Paint | null {
  if (color === null) return null;
  const wanted = channels(color);
  const away = (hex: string): number =>
    channels(hex).reduce((sum, value, i) => sum + (value - (wanted[i] ?? 0)) ** 2, 0);
  if (away(palette.plain) === 0) return null;
  return PAINTS.reduce((best, paint) =>
    away(palette.paints[paint]) < away(palette.paints[best]) ? paint : best,
  );
}

/** More points than this make every change of a line slow. */
export const MOST_POINTS_IN = 2_000;
/** UNITS: metres. What a longer line may lose first. */
const LEAST_THINNED_M = 1;

/** Whether the shape in the file is all there is of the drawing. */
const isItsShape = ({ kind, extent, shape, branches, bends, rings }: Measurement): boolean =>
  kind !== 'note' &&
  extent === null &&
  shape === 'straight' &&
  branches.length === 0 &&
  bends.length === 0 &&
  rings.length === 0;

/** The drawing that `feature` was here before; null when it was none. */
function ownOf({ own, points }: MapFeature, id: number): Measurement | null {
  const saved = own === null ? null : savedDrawingOf({ ...own, id, typeId: null });
  if (saved === null) return null;
  const drawing = drawingOf(saved);
  return isItsShape(drawing) ? { ...drawing, points: points.map(placeOf) } : drawing;
}

/** What `feature` becomes on the map, with the number `id`; null for what only goes along with another. */
export function drawingFrom(feature: MapFeature, id: number, palette: Palette): Measurement | null {
  const { shape, name, own, stroke, fill } = feature;
  if (own?.['along'] === true) return null;
  const its = ownOf(feature, id);
  if (its !== null) return its;
  const kind = ({ point: 'marker', line: 'line', area: 'closed' } as const)[shape];
  const look = firstLookOf(kind);
  const points = feature.points.map(placeOf);
  const isLong = points.length > MOST_POINTS_IN;
  return {
    id,
    kind,
    label: name.trim(),
    labelStyle: FIGURE_STYLE,
    paint: nearestPaint(stroke ?? fill, palette),
    look: shape === 'area' && fill === null ? { ...look, fill: 'none' } : look,
    hasFigures: false,
    extent: null,
    marker: kind === 'marker' ? FIRST_MARKER : null,
    points: isLong ? simplified(points, LEAST_THINNED_M, MOST_POINTS_IN) : points,
    branches: [],
    shape: 'straight',
    bends: [],
    ways: [],
    rings: [],
    groupId: null,
    typeId: null,
    isLocked: false,
  };
}
