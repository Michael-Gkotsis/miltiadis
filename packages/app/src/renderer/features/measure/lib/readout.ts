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
import { polygonArea, type Geodetic } from '@miltiadis/domain';
import type { TFunction } from 'i18next';
import type { BearingReference } from '@/shared/config/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { MeasureKind } from '../model/tool-machine.ts';
import { bearingOf, distanceOf, type Bearing } from './compute.ts';

export interface Wording {
  readonly t: TFunction<'measure'>;
  readonly locale: string;
  readonly reference: BearingReference;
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

/** The words of each north; a key is written out where it is used. */
function degreesText({ t }: Wording, { degrees, reference }: Bearing): string {
  const north = {
    grid: t('reference.grid'),
    true: t('reference.true'),
    magnetic: t('reference.magnetic'),
  };
  return t('degrees', { value: String(degrees).padStart(3, '0'), reference: north[reference] });
}

/** What only sometimes needs saying of a length and a bearing. */
function notes(words: Wording, gridM: number | null, shownM: number, bearing: Bearing | null) {
  const { t } = words;
  // A decimal where whole metres would not show the difference.
  const digits = gridM !== null && Math.round(gridM) === Math.round(shownM) ? 1 : 0;
  return [
    gridM === null ? null : t('onGrid', { distance: metresText(words, gridM, digits) }),
    bearing?.isOutOfDate === true ? t('outOfDate') : null,
  ];
}

/** The readout of the points of a measurement, a finished one or one still being drawn. */
export function readoutOf(
  words: Wording,
  kind: MeasureKind,
  points: readonly Geodetic[],
): Readout | null {
  const { t, reference, decimalYear } = words;
  const [a, b] = points.slice(-2);
  if (kind === 'rings' || a === undefined || b === undefined) return null;
  const { geodesicM, gridM } = distanceOf(points);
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
  const bearing = bearingOf(a, b, reference, decimalYear);
  const length = metresText(words, geodesicM);
  const degrees = bearing === null ? null : degreesText(words, bearing);
  const mils =
    bearing === null ? null : t('mils', { value: formatMeasure(words.locale, bearing.mils) });
  const more = notes(words, gridM, geodesicM, bearing);
  return kind === 'bearing'
    ? { main: degrees ?? length, detail: line([mils, length, ...more]) }
    : { main: line([length, degrees]), detail: line([mils, ...more]) };
}
