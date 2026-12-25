import type { Settings } from '@miltiadis/domain';
import { useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { relativeMetres } from '../lib/relative-height.ts';
import { heightOriginOf, zeroMmOf } from '../model/height-origin.ts';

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

export function useHeights(settings: Settings): Heights {
  const { t, i18n } = useTranslation('terrain-tools');
  const origin = heightOriginOf(settings);
  const state = useSyncExternalStore(origin.store.subscribe, origin.store.getState);
  const locale = i18n.language;
  return useMemo(() => {
    const zeroMm = zeroMmOf(state);
    const elevation = (mm: number, digits = 0): string =>
      t('metres', { value: formatMeasure(locale, mm / 1000, digits) });
    if (zeroMm === null) return { zeroMm, from: '', short: elevation, full: elevation };
    const name = state.choice === 'spot' ? (state.spot?.name.trim() ?? '') : '';
    const usual = state.choice === 'spot' ? t('origin.unnamed') : elevation(zeroMm);
    const short = (mm: number, digits = 0): string =>
      t('metres', { value: relativeMetres(locale, mm - zeroMm, digits) });
    return {
      zeroMm,
      from: name === '' ? usual : name,
      short,
      full: (mm, digits = 0) =>
        t('origin.both', { height: short(mm, digits), elevation: elevation(mm, digits) }),
    };
  }, [state, t, locale]);
}
