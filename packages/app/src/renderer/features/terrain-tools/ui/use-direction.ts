import type { Geodetic, Settings } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { bearingOf, decimalYearOf, formatMeasure } from '@/shared/lib/index.ts';
import { sightAngleOf } from '../lib/section.ts';
import type { LineAnswer } from '../model/answers.ts';

type Line = { readonly a: Geodetic; readonly b: Geodetic | null } | null;

/** Where to look from A to see B: the bearing from the chosen north, and how far up or down. */
export function useDirection(
  settings: Settings,
): (answer: LineAnswer, line: Line, a: string, b: string) => string {
  const { t, i18n } = useTranslation('terrain-tools');
  const { store } = mapSettingsOf(settings);
  const { bearing: reference, system } = useSyncExternalStore(store.subscribe, store.getState);
  const locale = i18n.language;
  return ({ section }, line, a, b) => {
    if (line?.b == null) return '';
    const north = { reference, system, decimalYear: decimalYearOf(new Date()) };
    const bearing = bearingOf(line.a, line.b, north);
    const angle = sightAngleOf(section);
    const norths = {
      grid: t('sight.north.grid'),
      true: t('sight.north.true'),
      magnetic: t('sight.north.magnetic'),
    };
    const look =
      angle === null
        ? null
        : t(angle < 0 ? 'sight.down' : 'sight.up', {
            degrees: formatMeasure(locale, Math.abs(angle), 1),
          });
    const parts = [
      bearing === null
        ? null
        : t('sight.bearing', {
            a,
            b,
            north: norths[reference],
            degrees: String(bearing.degrees).padStart(3, '0'),
            mils: formatMeasure(locale, bearing.mils),
          }),
      look,
      bearing?.isOutOfDate === true ? t('sight.outOfDate') : null,
    ];
    return parts.filter((part) => part !== null).join(' · ');
  };
}
