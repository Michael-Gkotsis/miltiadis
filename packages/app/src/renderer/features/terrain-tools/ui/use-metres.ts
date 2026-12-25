import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { lengthText } from '../lib/length-text.ts';

/** Lengths and heights in metres, in the words of the language. */
export function useMetres(): (mm: number, digits?: number) => string {
  const { t, i18n } = useTranslation('terrain-tools');
  return (mm, digits = 0) =>
    t('metres', { value: formatMeasure(i18n.language, mm / 1000, digits) });
}

/** Lengths of lines, in kilometres from ten on. */
export function useLength(): (mm: number) => string {
  const { t, i18n } = useTranslation('terrain-tools');
  return (mm) => lengthText(t, i18n.language, mm / 1000);
}
