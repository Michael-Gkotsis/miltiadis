/**
 * What all pages of one printed map have in common.
 *
 * @remarks
 * Owns: `PrintedMap`, which the parts of a page read, and the texts that several of them write.
 * Does not own: the settings of the print window (`print.json`), from which the caller makes it.
 * Runs in: every runtime. No DOM.
 */
import type {
  LayerGroupId,
  PrintScale,
  ReferenceSystemId,
  SheetFormat,
  SheetGrid,
} from '@miltiadis/domain';
import type { TFunction } from 'i18next';
import { formatMeasure } from '@/shared/lib/index.ts';

/** The colours that the explanation of the signs shows: those that the map is drawn with. */
export type SignColor =
  | 'map-road'
  | 'map-road-casing'
  | 'map-track'
  | 'map-water-ink'
  | 'map-contour-index'
  | 'map-wood'
  | 'map-field'
  | 'map-scrub'
  | 'map-built';

/** The terrain pack behind the map, as a page names it. */
export interface PrintedPack {
  readonly name: string;
  /** YYYY-MM-DD. */
  readonly builtOn: string;
  /** The name of the zero of its heights. */
  readonly heights: string;
  /** The notice that the licences of its sources ask for. */
  readonly credits: string;
}

/** Colours that a calculation gave, such as slopes or what can be seen. */
export interface ExplainedColors {
  readonly title: string;
  readonly note: string | null;
  /** They are on a drawn line and go with the drawings; else they lie on the ground. */
  readonly isOfLine: boolean;
  readonly rows: readonly {
    readonly look: {
      readonly color: string;
      readonly pattern: 'solid' | 'stripes' | 'broken-stripes' | 'dots';
      readonly opacity?: number;
    };
    readonly label: string;
  }[];
}

export interface PrintedMap {
  readonly t: TFunction<'print-map'>;
  readonly locale: string;
  readonly date: Date;
  readonly title: string;
  /** The line of `outputMarking`, or null when the project has none. */
  readonly marking: string | null;
  readonly system: ReferenceSystemId;
  /** The grid of the system, in the one zone of all sheets. */
  readonly grid: SheetGrid;
  readonly format: SheetFormat;
  readonly scale: PrintScale;
  /** How many sheets there are, without the overview. */
  readonly count: number;
  readonly pack: PrintedPack;
  /** The layer groups that are drawn: only their signs are explained. */
  readonly groups: ReadonlySet<LayerGroupId>;
  readonly colors: Readonly<Record<SignColor | 'map-grid', string>>;
  /** UNITS: m. Between two contours that are drawn, or null when there are none. */
  readonly contourM: number | null;
  readonly hasSigns: boolean;
  readonly analysis: readonly ExplainedColors[];
}

/** `1:25 000`, in every language: a point or a comma could be read as a decimal mark. */
export const scaleText = (scale: number): string =>
  `1:${String(scale).replace(/\B(?=(?:\d{3})+$)/g, '\u00a0')}`;

/** `25 Dec 2026`: the day first in every language, as nobody reads it wrong. */
export const dateText = ({ locale, date }: PrintedMap): string =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);

/** A round length: in kilometres from 1 km on. */
export function lengthText(
  { t, locale }: Pick<PrintedMap, 't' | 'locale'>,
  metres: number,
): string {
  if (metres < 1000) return t('sheet.metres', { value: formatMeasure(locale, metres) });
  const km = metres / 1000;
  return t('sheet.kilometres', {
    value: formatMeasure(locale, km, Number.isInteger(km) ? 0 : 1),
  });
}
