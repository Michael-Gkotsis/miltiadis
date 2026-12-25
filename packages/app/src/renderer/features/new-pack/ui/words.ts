import { useTranslation } from 'react-i18next';
import { sizeInUnits } from '@/entities/terrain-pack/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';

/** The figures of the dialog in the language of the window. */
export interface Words {
  /** A size of files with its unit. */
  readonly bytes: (bytes: number) => string;
  /** A cell of so many millimetres, in metres. */
  readonly cell: (cellMm: number) => string;
  readonly whole: (value: number) => string;
  readonly kilometres: (metres: number) => string;
}

export function useWords(): Words {
  const { t, i18n } = useTranslation('new-pack');
  const locale = i18n.language;
  return {
    bytes(bytes) {
      const { value, unit } = sizeInUnits(bytes);
      return t('bytes', { value: formatMeasure(locale, value, unit === 'gb' ? 1 : 0), unit });
    },
    cell(cellMm) {
      const metres = cellMm / 1000;
      const isWhole = metres >= 10 || Math.abs(metres - Math.round(metres)) < 0.05;
      return formatMeasure(locale, metres, isWhole ? 0 : 1);
    },
    whole: (value) => formatMeasure(locale, value),
    kilometres: (metres) => formatMeasure(locale, metres / 1000, metres < 10_000 ? 1 : 0),
  };
}
