import { useTranslation } from 'react-i18next';
import type { End, Fill, LineLook } from '../model/look.ts';
import type { MarkerIcon, Paint } from '../model/measurement.ts';

/** What the parts of a look are called, each key written out where it is used. */
export function useLookNames() {
  const { t } = useTranslation('drawing');
  const { t: measureT } = useTranslation('measure');
  const lines: Readonly<Record<LineLook, string>> = {
    solid: t('look.lines.solid'),
    dashed: t('look.lines.dashed'),
    dotted: t('look.lines.dotted'),
    'dash-dot': t('look.lines.dashDot'),
    'dash-dot-dot': t('look.lines.dashDotDot'),
    double: t('look.lines.double'),
    ticks: t('look.lines.ticks'),
    arrows: t('look.lines.arrows'),
  };
  const ends: Readonly<Record<End, string>> = {
    none: t('look.ends.none'),
    arrow: t('look.ends.arrow'),
    'open-arrow': t('look.ends.openArrow'),
    dot: t('look.ends.dot'),
    bar: t('look.ends.bar'),
  };
  const fills: Readonly<Record<Fill, string>> = {
    none: t('look.fills.none'),
    even: t('look.fills.even'),
    stripes: t('look.fills.stripes'),
    crossed: t('look.fills.crossed'),
    dots: t('look.fills.dots'),
  };
  const markers: Readonly<Record<MarkerIcon, string>> = {
    dot: t('marker.icons.dot'),
    ring: t('marker.icons.ring'),
    triangle: t('marker.icons.triangle'),
    cross: t('marker.icons.cross'),
    star: t('marker.icons.star'),
    flag: t('marker.icons.flag'),
    house: t('marker.icons.house'),
    number: t('marker.icons.number'),
  };
  const paints: Readonly<Record<Paint | 'none', string>> = {
    none: measureT('paint.none'),
    blue: measureT('paint.blue'),
    red: measureT('paint.red'),
    green: measureT('paint.green'),
    orange: measureT('paint.orange'),
    violet: measureT('paint.violet'),
    yellow: t('paint.yellow'),
    brown: t('paint.brown'),
    black: t('paint.black'),
    white: t('paint.white'),
  };
  return { lines, ends, fills, markers, paints };
}
