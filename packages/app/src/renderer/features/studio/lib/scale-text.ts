/**
 * The words beside a scale bar (M2 plan 1.11).
 *
 * @remarks
 * Owns: `scaleText`.
 * Does not own: which length the bar has (`frame-marks.ts`).
 * Runs in: every runtime. No DOM.
 */
import type { TFunction } from 'i18next';
import { formatMeasure } from '@/shared/lib/index.ts';

/** `metres` in metres, or in kilometres from 1,000 on. */
export const scaleText = (t: TFunction<'studio'>, locale: string, metres: number): string =>
  metres < 1000
    ? t('metres', { value: formatMeasure(locale, metres) })
    : t('kilometres', { value: formatMeasure(locale, metres / 1000) });
