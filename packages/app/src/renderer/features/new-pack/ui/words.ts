import { useTranslation } from 'react-i18next';
import { sizeInUnits } from '@/entities/terrain-pack/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';

/** The figures of the dialog in the language of the window. */
export interface Words {
  /** A size of files with its unit. */
  readonly bytes: (bytes: number) => string;
  /** A cell of so many millimetres, in metres. */
  readonly cell: (cellMm: number) => string;
  /** A difference of so many millimetres, with its unit. */
  readonly difference: (mm: number) => string;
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
      // As few digits as say it to a hundredth part: 30, 1.5 and 0.05.
      const digits = [0, 1, 2].find(
        (count) => Math.abs(Number(metres.toFixed(count)) - metres) <= metres / 100,
      );
      return formatMeasure(locale, metres, metres >= 10 ? 0 : (digits ?? 3));
    },
    difference: (mm) =>
      mm < 1000
        ? t('centimetres', { value: formatMeasure(locale, mm / 10, mm < 100 ? 1 : 0) })
        : t('area.metres', { value: formatMeasure(locale, mm / 1000, 1) }),
    whole: (value) => formatMeasure(locale, value),
    kilometres: (metres) => formatMeasure(locale, metres / 1000, metres < 10_000 ? 1 : 0),
  };
}
