/**
 * Heights in words, by what they count from.
 *
 * @remarks
 * Owns: `heightsOf`, for the page and for what is written on the map.
 * Does not own: the choice (`../model/height-origin.ts`) or hearing when it changes (`../ui/use-heights.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import type { TFunction } from 'i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { zeroMmOf, type HeightOriginState } from '../model/height-origin.ts';
import { relativeMetres } from './relative-height.ts';

/** How heights read, by what they count from. */
export interface Heights {
  /** The elevation that reads as zero; null at sea level. */
  readonly zeroMm: number | null;
  /** What they count from; empty at sea level. */
  readonly from: string;
  /** "143 m", or "+118 m" from another origin. */
  readonly short: (mm: number, digits?: number) => string;
  /** The same with the elevation beside a height that counts from elsewhere. */
  readonly full: (mm: number, digits?: number) => string;
}

export function heightsOf(
  state: HeightOriginState,
  t: TFunction<'height-origin'>,
  locale: string,
): Heights {
  const zeroMm = zeroMmOf(state);
  const elevation = (mm: number, digits = 0): string =>
    t('metres', { value: formatMeasure(locale, mm / 1000, digits) });
  if (zeroMm === null) return { zeroMm, from: '', short: elevation, full: elevation };
  const name = state.choice === 'spot' ? (state.spot?.name.trim() ?? '') : '';
  const usual = state.choice === 'spot' ? t('unnamed') : elevation(zeroMm);
  const short = (mm: number, digits = 0): string =>
    t('metres', { value: relativeMetres(locale, mm - zeroMm, digits) });
  return {
    zeroMm,
    from: name === '' ? usual : name,
    short,
    full: (mm, digits = 0) =>
      t('both', { height: short(mm, digits), elevation: elevation(mm, digits) }),
  };
}
