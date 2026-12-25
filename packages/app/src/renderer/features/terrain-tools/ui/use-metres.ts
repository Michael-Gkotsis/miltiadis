import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';

/** Lengths and heights in metres, in the words of the language. */
export function useMetres(): (mm: number, digits?: number) => string {
  const { t, i18n } = useTranslation('terrain-tools');
  return (mm, digits = 0) =>
    t('metres', { value: formatMeasure(i18n.language, mm / 1000, digits) });
}
