/**
 * A measurement in words: the two lines of the readout and of its row in the list (M1 plan 8).
 *
 * @remarks
 * Owns: which figures a readout of each kind shows, their units and their decimal places.
 * Does not own: the figures (`compute.ts`) or the messages (`shared/i18n`).
 * Runs in: Electron renderer.
 *
 * A distance has no group separator (`1000 m`), so that it is not read as a decimal number, and is in
 * kilometres from ten on (`37.5 km`).
 */
import {
  polygonArea,
  REFERENCE_SYSTEMS,
  referenceGridLeg,
  type Geodetic,
  type PolygonMeasures,
  type ReferenceSystemId,
} from '@miltiadis/domain';
import type { TFunction } from 'i18next';
import type { BearingReference, MapSettings } from '@/shared/config/index.ts';
import {
  bearingOf,
  decimalYearOf,
  formatMeasure,
  isLong,
  roundedRise,
  type Bearing,
  systemName,
} from '@/shared/lib/index.ts';
import type { Rise } from '../model/measure-state.ts';
import type { Measurement, Strip } from '../model/measurement.ts';
import { isEdge, isOfOne, isPath, type MeasureKind } from '../model/kinds.ts';
import { distanceOf, distanceOfCourse } from './compute.ts';
import { courseOf, coursePaths, isShaped, legCourse, type Line } from './course.ts';
import { edgesOf, openingOf } from './figures.ts';
import { isEdgeOfStrip } from './strip-check.ts';
import { isSamePlace, legsOf, pathsOf, type Leg } from './shape.ts';

export interface Wording {
  readonly t: TFunction<'measure'>;
  readonly locale: string;
  readonly reference: BearingReference;
  /** The reference system, whose grid "grid" means. */
  readonly system: ReferenceSystemId;
  readonly decimalYear: number;
}

/** What a readout is written with now: the language, the north and the date. */
export const wordingOf = (
  t: Wording['t'],
  locale: string,
  { bearing, system }: Pick<MapSettings, 'bearing' | 'system'>,
): Wording => ({
  t,
  locale,
  reference: bearing,
  system,
  // To a few days, which the model does not tell apart, so that nothing is redone at each render.
  decimalYear: Math.round(decimalYearOf(new Date()) * 100) / 100,
});

export interface Readout {
  readonly main: string;
  readonly detail: string;
}

/** Parts that stand on one line. */
const parts = (all: readonly (string | null)[]): string =>
  all.filter((part) => part !== null).join(' · ');

export function metresText({ t, locale }: Wording, metres: number, fractionDigits = 0): string {
  if (isLong(metres)) {
    return t('kilometres', { value: formatMeasure(locale, metres / 1000, fractionDigits + 1) });
  }
  return t('metres', { value: formatMeasure(locale, metres, fractionDigits) });
}

/** Square metres, and square kilometres from ten hectares. */
function areaText({ t, locale }: Wording, squareMetres: number): string {
  if (squareMetres < 100_000) {
    return t('squareMetres', { value: formatMeasure(locale, squareMetres) });
  }
  const km2 = squareMetres / 1_000_000;
  return t('squareKilometres', { value: formatMeasure(locale, km2, km2 < 1 ? 3 : 2) });
}

/** The name of the grid where it is not that of WGS 84, or `null`. */
function namedGridOf({ system, locale }: Wording): string | null {
  return REFERENCE_SYSTEMS[system].datum === 'wgs84' ? null : systemName(system, locale);
}

/** The words of each north; a key is written out where it is used. */
export function northOf(words: Wording, reference = words.reference): string {
  const { t } = words;
  const name = namedGridOf(words);
  const north = {
    grid: name === null ? t('reference.grid') : t('reference.namedGrid', { system: name }),
    true: t('reference.true'),
    magnetic: t('reference.magnetic'),
  };
  return north[reference];
}

function degreesText(words: Wording, { degrees, reference }: Bearing): string {
  const value = String(degrees).padStart(3, '0');
  return words.t('degrees', { value, reference: northOf(words, reference) });
}

/** Outside the area of its system there is no grid to count from: that is said, not left out. */
function missingGridOf(
  { t, locale, reference, system }: Wording,
  a: Geodetic,
  b: Geodetic,
): string | null {
  if (reference !== 'grid' || referenceGridLeg(system, a, b).ok) return null;
  return t('noGrid', { system: systemName(system, locale) });
}

/** What only sometimes needs saying of a length and a bearing. */
function notes(words: Wording, gridM: number | null, shownM: number, bearing: Bearing | null) {
  const { t } = words;
  // A decimal where whole metres would not show the difference.
  const isSame = gridM !== null && Math.round(gridM) === Math.round(shownM);
  // Of a long line too the two lengths are told apart, to the metre.
  const digits = isLong(shownM) ? 2 : isSame ? 1 : 0;
  const name = namedGridOf(words);
  const onGrid = (distance: string): string =>
    name === null ? t('onGrid', { distance }) : t('onNamedGrid', { distance, system: name });
  return [
    gridM === null ? null : onGrid(metresText(words, gridM, digits)),
    bearing?.isOutOfDate === true ? t('outOfDate') : null,
  ];
}

const measures = new WeakMap<readonly Geodetic[], PolygonMeasures | null>();

/** The measures of what a closed line goes round; worked out once for each, since a smooth one is long. */
function measuredOf(edge: readonly Geodetic[]): PolygonMeasures | null {
  let found = measures.get(edge);
  if (found === undefined) {
    const area = polygonArea(edge.slice(0, -1));
    found = area.ok ? area.value : null;
    measures.set(edge, found);
  }
  return found;
}

const trueEdges = new WeakMap<readonly Geodetic[], boolean>();

/** Whether `edge` goes round just the ground of the strip `measurement`; worked out once for each edge. */
function isTrueEdge(edge: readonly Geodetic[], measurement: Measurement): boolean {
  const { extent } = measurement;
  if (extent?.kind !== 'strip') return true;
  let found = trueEdges.get(edge);
  if (found === undefined) {
    found = isEdgeOfStrip(edge, coursePaths(measurement)[0] ?? [], extent);
    trueEdges.set(edge, found);
  }
  return found;
}

function areaReadout(
  words: Wording,
  { areaM2, perimeterM, selfIntersecting }: PolygonMeasures,
): Readout {
  const { t } = words;
  return {
    main: areaText(words, areaM2),
    detail: parts([
      t('perimeter', { distance: metresText(words, perimeterM) }),
      selfIntersecting ? t('crossing') : null,
    ]),
  };
}

/** The readout of the points of a measurement, a finished one or one still being drawn. */
export function readoutOf(
  words: Wording,
  kind: MeasureKind,
  points: readonly Geodetic[],
): Readout | null {
  const { t, system } = words;
  const [a, b] = points.slice(-2);
  if (isOfOne(kind) || kind === 'note' || a === undefined || b === undefined) return null;
  const { geodesicM, gridM } = distanceOf([points], system);
  if (isEdge(kind) && points.length >= 3) {
    const area = polygonArea(points);
    return area.ok ? areaReadout(words, area.value) : null;
  }
  const bearing = bearingOf(a, b, words);
  const length = metresText(words, geodesicM);
  const degrees = bearing === null ? null : degreesText(words, bearing);
  const mils =
    bearing === null ? null : t('mils', { value: formatMeasure(words.locale, bearing.mils) });
  const more = [...notes(words, gridM, geodesicM, bearing), missingGridOf(words, a, b)];
  return kind === 'bearing'
    ? { main: degrees ?? length, detail: parts([mils, degrees === null ? null : length, ...more]) }
    : { main: parts([length, degrees]), detail: parts([mils, ...more]) };
}

/**
 * The roads that a line runs along, as words; they claim none for a leg that has none. The last leg of
 * a live line follows the pointer: no road is looked up for it before it is put down.
 */
function roadsText(
  { t }: Wording,
  line: Line,
  leg: number | null,
  isLive: boolean,
): readonly (string | null)[] {
  const all = pathsOf(line).flatMap((path) =>
    path.slice(1).map((b, i): Leg => ({ a: path[i] ?? b, b })),
  );
  const legs = leg === null ? all : all.slice(leg, leg + 1);
  const isOf =
    (one: Leg) =>
    ({ a, b }: Leg): boolean =>
      isSamePlace(one.a, a) && isSamePlace(one.b, b);
  let [along, open, tooLong] = [0, 0, 0];
  for (const one of legs) {
    const way = line.ways.find(isOf(one));
    if (way === undefined) open += 1;
    // A leg that was bent by hand has left its road.
    else if (way.isRoad && !line.bends.some(isOf(one))) along += 1;
    else if (way.isTooLong === true) tooLong += 1;
  }
  const roadless = legs.length - along - open - tooLong;
  if (isLive) open -= 1;
  return [
    along > 0 ? t('alongRoads') : null,
    open > 0 ? t('findingRoads') : null,
    roadless > 0 ? t('roadless', { count: roadless }) : null,
    tooLong > 0 ? t('tooLongForRoads', { count: tooLong }) : null,
  ];
}

/**
 * The readout of a distance that does not run straight, or of its leg number `leg`: how long its line
 * is, and what that length was taken along. It has no bearing but that from its start to its end.
 */
export function shapedReadoutOf(
  words: Wording,
  line: Line,
  leg: number | null,
  isLive = false,
): Readout | null {
  const { t, system } = words;
  const course = leg === null ? coursePaths(line)[0] : legCourse(line, leg);
  const [from, to] = [course?.[0], course?.at(-1)];
  if (course === undefined || from === undefined || to === undefined) return null;
  // Beside a leg that is bent, the others are straight.
  if (leg !== null && line.shape === 'straight' && course.length === 2) {
    return readoutOf(words, 'distance', course);
  }
  const { geodesicM, gridM } = distanceOfCourse(
    leg === null ? courseOf(line).flat() : [course],
    system,
  );
  const count = pathsOf(line).reduce((sum, path) => sum + path.length - 1, 0);
  const bearing = leg === null && count > 1 ? null : bearingOf(from, to, words);
  return {
    main: parts([
      metresText(words, geodesicM),
      leg === null && count > 1 ? t('legs', { count }) : null,
    ]),
    detail: parts([
      ...(line.shape === 'roads' ? roadsText(words, line, leg, isLive) : [t('alongCurve')]),
      bearing === null ? null : t('endToEnd', { bearing: degreesText(words, bearing) }),
      ...notes(words, gridM, geodesicM, bearing),
    ]),
  };
}

const wholeDegrees = (deg: number): string => String(Math.round(deg) % 360).padStart(3, '0');

/** The square metres that a figure covers; null for one whose edge has to be measured. */
function exactM2({ kind, extent }: Measurement): number | null {
  // The edge of what is round is drawn with corners, which leave a little of its ground out.
  if (extent?.kind === 'box' && kind !== 'rectangle') {
    return (Math.PI * extent.lengthM * extent.widthM) / 4;
  }
  if (extent?.kind !== 'sector') return null;
  return (openingOf(extent) / 360) * Math.PI * (extent.farM ** 2 - extent.nearM ** 2);
}

/** How much ground a figure covers, or why that is not said; `null` where neither can be said. */
function coveredText(words: Wording, measurement: Measurement): string | null {
  const { t } = words;
  const [edge = []] = edgesOf(measurement);
  const exact = exactM2(measurement);
  const area = exact === null ? measuredOf(edge) : null;
  // Where it lies over itself the ground would count twice, or not at all.
  if (area?.selfIntersecting === true) return t('crossing');
  if (area !== null && !isTrueEdge(edge, measurement)) return t('figures.noArea');
  const squareMetres = exact ?? area?.areaM2;
  return squareMetres === undefined
    ? null
    : t('figures.area', { area: areaText(words, squareMetres) });
}

/** The size of a circle, a rectangle, an ellipse or a sector, as it was typed or drawn. */
function sizedReadoutOf(words: Wording, measurement: Measurement): Readout | null {
  const { t } = words;
  const { kind, extent } = measurement;
  const metres = (value: number): string => metresText(words, value);
  const area = coveredText(words, measurement);
  if (extent?.kind === 'sector') {
    const { fromDeg, toDeg, nearM, farM } = extent;
    const degrees = String(Math.round(openingOf(extent)));
    return {
      main: t('figures.opening', { degrees, distance: metres(farM) }),
      detail: parts([
        t('figures.between', { from: wholeDegrees(fromDeg), to: wholeDegrees(toDeg) }),
        nearM === 0 ? null : t('figures.from', { distance: metres(nearM) }),
        area,
      ]),
    };
  }
  if (extent?.kind !== 'box') return null;
  const { lengthM, widthM, turnDeg } = extent;
  if (kind === 'circle') {
    return { main: t('figures.radius', { distance: metres(lengthM / 2) }), detail: area ?? '' };
  }
  return {
    main: t('figures.sides', { length: metres(lengthM), width: metres(widthM) }),
    detail: parts([
      area,
      wholeDegrees(turnDeg) === '000'
        ? null
        : t('figures.turned', { degrees: wholeDegrees(turnDeg) }),
    ]),
  };
}

/** The length of a corridor or a wide arrow, and how wide it is. */
function stripReadoutOf(
  words: Wording,
  measurement: Measurement,
  { widthM }: Strip,
): Readout | null {
  const line = lineReadoutOf(words, measurement, null);
  if (line === null) return null;
  const wide = words.t('figures.wide', { width: metresText(words, widthM) });
  const area = measurement.branches.length > 0 ? null : coveredText(words, measurement);
  return { main: parts([line.main, wide]), detail: parts([area, line.detail || null]) };
}

/**
 * The readout of a finished measurement, or of its leg number `leg`. A distance of several legs has no
 * one bearing: it says how many legs it has, and each leg says its own.
 */
export function summaryOf(
  words: Wording,
  measurement: Measurement,
  leg: number | null = null,
): Readout | null {
  const { kind, extent } = measurement;
  if (extent?.kind === 'box' || extent?.kind === 'sector')
    return sizedReadoutOf(words, measurement);
  if (extent?.kind === 'strip' && leg === null) return stripReadoutOf(words, measurement, extent);
  if (isEdge(kind)) {
    const [edge] = edgesOf(measurement);
    if (edge === undefined || edge.length < 4) return readoutOf(words, kind, measurement.points);
    const area = measuredOf(edge);
    return area === null ? null : areaReadout(words, area);
  }
  return lineReadoutOf(words, measurement, leg);
}

function lineReadoutOf(words: Wording, measurement: Measurement, leg: number | null) {
  if (isPath(measurement.kind) && isShaped(measurement)) {
    return shapedReadoutOf(words, measurement, leg);
  }
  const legs = legsOf(measurement);
  const one = leg === null ? undefined : legs[leg];
  if (one !== undefined) return readoutOf(words, 'distance', [one.a, one.b]);
  if (legs.length <= 1) return readoutOf(words, measurement.kind, measurement.points);
  const { geodesicM, gridM } = distanceOf(pathsOf(measurement), words.system);
  return {
    main: parts([metresText(words, geodesicM), words.t('legs', { count: legs.length })]),
    detail: parts(notes(words, gridM, geodesicM, null)),
  };
}

/** What a drawing is called in the list: its label, or its kind and number. */
export function nameOf({ t }: Pick<Wording, 't'>, { kind, id, label }: Measurement): string {
  if (label !== '') return label;
  const number = String(id);
  const names: Readonly<Record<MeasureKind, string>> = {
    distance: t('list.distance', { number }),
    bearing: t('list.bearing', { number }),
    area: t('list.area', { number }),
    rings: t('list.rings', { number }),
    text: t('list.text', { number }),
    line: t('list.line', { number }),
    freehand: t('list.freehand', { number }),
    arrow: t('list.arrow', { number }),
    corridor: t('list.corridor', { number }),
    closed: t('list.closed', { number }),
    'free-area': t('list.freeArea', { number }),
    rectangle: t('list.rectangle', { number }),
    circle: t('list.circle', { number }),
    ellipse: t('list.ellipse', { number }),
    sector: t('list.sector', { number }),
    'wide-arrow': t('list.wideArrow', { number }),
    marker: t('list.marker', { number }),
    note: t('list.note', { number }),
  };
  return names[kind];
}

/** The figures of a drawing on one line, for its row in the list; a text has none. */
export function figuresOf(words: Wording, measurement: Measurement): string {
  if (measurement.kind === 'rings') {
    return parts(measurement.rings.map(({ radiusM }) => metresText(words, radiusM)));
  }
  return textOf(summaryOf(words, measurement));
}

/** Climb and descent on one line; empty where they are not known. */
export function riseText(words: Wording, rise: Rise | undefined): string {
  if (rise === undefined) return '';
  const { t } = words;
  const [up, down] = [rise.upM, rise.downM].map((m) => metresText(words, roundedRise(m)));
  return t('rise', { up: up ?? '', down: down ?? '' });
}

/** Both lines of a readout as one. */
export const textOf = (readout: Readout | null): string =>
  readout === null ? '' : parts([readout.main, readout.detail].filter((part) => part !== ''));
