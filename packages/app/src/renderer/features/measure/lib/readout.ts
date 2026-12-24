/**
 * A measurement in words: the two lines of the readout and of its row in the list (M1 plan 8).
 *
 * @remarks
 * Owns: which figures a readout of each kind shows, their units and their decimal places.
 * Does not own: the figures (`compute.ts`) or the messages (`shared/i18n`).
 * Runs in: Electron renderer.
 *
 * A distance has no group separator (`1000 m`), so that it is not read as a decimal number.
 */
import {
  polygonArea,
  REFERENCE_SYSTEMS,
  referenceGridLeg,
  type Geodetic,
  type ReferenceSystemId,
} from '@miltiadis/domain';
import type { TFunction } from 'i18next';
import type { BearingReference } from '@/shared/config/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { MeasureKind } from '../model/tool-machine.ts';
import type { Measurement } from '../model/measurement.ts';
import { bearingOf, distanceOf, type Bearing } from './compute.ts';
import { legsOf, pathsOf } from './shape.ts';

export interface Wording {
  readonly t: TFunction<'measure'>;
  readonly locale: string;
  readonly reference: BearingReference;
  /** The reference system, whose grid "grid" means. */
  readonly system: ReferenceSystemId;
  readonly decimalYear: number;
}

export interface Readout {
  readonly main: string;
  readonly detail: string;
}

/** Parts that stand on one line. */
const line = (parts: readonly (string | null)[]): string =>
  parts.filter((part) => part !== null).join(' · ');

export function metresText({ t, locale }: Wording, metres: number, fractionDigits = 0): string {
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
function namedGridOf({ system }: Wording): string | null {
  const { datum, name } = REFERENCE_SYSTEMS[system];
  return datum === 'wgs84' ? null : name;
}

/** The words of each north; a key is written out where it is used. */
function degreesText(words: Wording, { degrees, reference }: Bearing): string {
  const { t } = words;
  const name = namedGridOf(words);
  const north = {
    grid: name === null ? t('reference.grid') : t('reference.namedGrid', { system: name }),
    true: t('reference.true'),
    magnetic: t('reference.magnetic'),
  };
  return t('degrees', { value: String(degrees).padStart(3, '0'), reference: north[reference] });
}

/** Outside the area of its system there is no grid to count from: that is said, not left out. */
function missingGridOf({ t, reference, system }: Wording, a: Geodetic, b: Geodetic): string | null {
  if (reference !== 'grid' || referenceGridLeg(system, a, b).ok) return null;
  return t('noGrid', { system: REFERENCE_SYSTEMS[system].name });
}

/** What only sometimes needs saying of a length and a bearing. */
function notes(words: Wording, gridM: number | null, shownM: number, bearing: Bearing | null) {
  const { t } = words;
  // A decimal where whole metres would not show the difference.
  const digits = gridM !== null && Math.round(gridM) === Math.round(shownM) ? 1 : 0;
  const name = namedGridOf(words);
  const onGrid = (distance: string): string =>
    name === null ? t('onGrid', { distance }) : t('onNamedGrid', { distance, system: name });
  return [
    gridM === null ? null : onGrid(metresText(words, gridM, digits)),
    bearing?.isOutOfDate === true ? t('outOfDate') : null,
  ];
}

/** The readout of the points of a measurement, a finished one or one still being drawn. */
export function readoutOf(
  words: Wording,
  kind: MeasureKind,
  points: readonly Geodetic[],
): Readout | null {
  const { t, reference, system, decimalYear } = words;
  const [a, b] = points.slice(-2);
  if (kind === 'rings' || kind === 'text' || a === undefined || b === undefined) return null;
  const { geodesicM, gridM } = distanceOf([points], system);
  if (kind === 'area' && points.length >= 3) {
    const area = polygonArea(points);
    if (!area.ok) return null;
    const { areaM2, perimeterM, selfIntersecting } = area.value;
    return {
      main: areaText(words, areaM2),
      detail: line([
        t('perimeter', { distance: metresText(words, perimeterM) }),
        selfIntersecting ? t('crossing') : null,
      ]),
    };
  }
  const bearing = bearingOf(a, b, reference, system, decimalYear);
  const length = metresText(words, geodesicM);
  const degrees = bearing === null ? null : degreesText(words, bearing);
  const mils =
    bearing === null ? null : t('mils', { value: formatMeasure(words.locale, bearing.mils) });
  const more = [...notes(words, gridM, geodesicM, bearing), missingGridOf(words, a, b)];
  return kind === 'bearing'
    ? { main: degrees ?? length, detail: line([mils, degrees === null ? null : length, ...more]) }
    : { main: line([length, degrees]), detail: line([mils, ...more]) };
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
  const legs = legsOf(measurement);
  const one = leg === null ? undefined : legs[leg];
  if (one !== undefined) return readoutOf(words, 'distance', [one.a, one.b]);
  if (legs.length <= 1) return readoutOf(words, measurement.kind, measurement.points);
  const { geodesicM, gridM } = distanceOf(pathsOf(measurement), words.system);
  return {
    main: line([metresText(words, geodesicM), words.t('legs', { count: legs.length })]),
    detail: line(notes(words, gridM, geodesicM, null)),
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
  };
  return names[kind];
}

/** The figures of a drawing on one line, for its row in the list; a text has none. */
export function figuresOf(words: Wording, measurement: Measurement): string {
  if (measurement.kind === 'rings') {
    return line(measurement.rings.map(({ radiusM }) => metresText(words, radiusM)));
  }
  return textOf(summaryOf(words, measurement));
}

/** Both lines of a readout as one. */
export const textOf = (readout: Readout | null): string =>
  readout === null ? '' : line([readout.main, readout.detail].filter((part) => part !== ''));
