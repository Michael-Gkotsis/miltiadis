import type { TFunction } from 'i18next';
import { formatMeasure, isLong } from '@/shared/lib/index.ts';

/**
 * The length of a line, in kilometres from ten on. A place along a line stays in metres: there the last
 * hundred count.
 */
export const lengthText = (
  t: TFunction<'terrain-tools'>,
  locale: string,
  metres: number,
): string =>
  isLong(metres)
    ? t('kilometres', { value: formatMeasure(locale, metres / 1000, 1) })
    : t('metres', { value: formatMeasure(locale, metres) });
