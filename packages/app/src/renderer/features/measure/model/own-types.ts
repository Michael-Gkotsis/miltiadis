/**
 * The planner's own types of drawings: a name, a look and what it means (ADR-0074).
 *
 * @remarks
 * Owns: what a type gives to a drawing, and which drawings can be of it.
 * Does not own: the list of types (`drawings.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import { hasFill, isPath, isWords, type MeasureKind } from './kinds.ts';
import type { Look } from './look.ts';
import type { LabelStyle, MarkerIcon, Measurement, Paint } from './measurement.ts';

export interface OwnType {
  /** Counts up through a session and is never given twice. */
  readonly id: number;
  readonly name: string;
  /** In the planner's own words; may be empty. */
  readonly meaning: string;
  /** What a new drawing of the type is drawn as. */
  readonly kind: MeasureKind;
  readonly look: Look;
  readonly paint: Paint | null;
  readonly labelStyle: LabelStyle;
  /** Only of a marker. */
  readonly marker: { readonly icon: MarkerIcon; readonly sizePx: number } | null;
}

/** `measurement` with the look of `type`: its points, its size and its label stay. */
export const ofType = (measurement: Measurement, type: OwnType): Measurement => ({
  ...measurement,
  typeId: type.id,
  look: type.look,
  paint: type.paint,
  labelStyle: type.labelStyle,
  marker:
    measurement.marker === null || type.marker === null
      ? measurement.marker
      : { ...measurement.marker, ...type.marker },
});

/** Whether a drawing of `kind` can be of a type at all. */
export const canHaveType = (kind: MeasureKind): boolean =>
  kind !== 'rings' && kind !== 'bearing' && !isWords(kind);

/** A line can be of any type of line, and an area of any type of area. */
export function canBeOf(kind: MeasureKind, type: Pick<OwnType, 'kind'>): boolean {
  if (kind === type.kind) return true;
  const isArea = (each: MeasureKind): boolean => hasFill(each) && each !== 'corridor';
  const isLine = (each: MeasureKind): boolean => isPath(each) && !hasFill(each);
  return (isArea(kind) && isArea(type.kind)) || (isLine(kind) && isLine(type.kind));
}

/** `measurement` without its type where it cannot be of it any more: what the type means is not said of it. */
export function fitting(measurement: Measurement, types: readonly OwnType[]): Measurement {
  const type = types.find(({ id }) => id === measurement.typeId);
  const isRight = type !== undefined && canBeOf(measurement.kind, type);
  return isRight || measurement.typeId === null ? measurement : { ...measurement, typeId: null };
}

/** Whether two states of a type give the same look. */
export const isSameLook = (one: OwnType, other: OwnType): boolean =>
  (['look', 'paint', 'labelStyle', 'marker'] as const).every((key) => one[key] === other[key]);

/** What a type made from `measurement` takes from it. */
export const lookFrom = ({
  kind,
  look,
  paint,
  labelStyle,
  marker,
}: Measurement): Pick<OwnType, 'kind' | 'look' | 'paint' | 'labelStyle' | 'marker'> => ({
  // An area that measures would say its figures as another kind does.
  kind: kind === 'distance' ? 'line' : kind === 'area' ? 'closed' : kind,
  look,
  paint,
  labelStyle,
  marker: marker === null ? null : { icon: marker.icon, sizePx: marker.sizePx },
});
