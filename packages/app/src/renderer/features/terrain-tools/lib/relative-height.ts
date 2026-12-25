/**
 * A height as so much above or below another one, with its sign.
 *
 * @remarks
 * Owns: the sign, and that what rounds to nothing has none.
 * Does not own: the unit and the words round it (`../ui/use-heights.ts`).
 * Runs in: Electron renderer.
 */
import { formatMeasure } from '@/shared/lib/index.ts';

/** Metres with `digits` decimals: "+85", "−12", "0". */
export function relativeMetres(locale: string, differenceMm: number, digits = 0): string {
  const value = Number((Math.abs(differenceMm) / 1000).toFixed(digits));
  const sign = value === 0 ? '' : differenceMm > 0 ? '+' : '−';
  return `${sign}${formatMeasure(locale, value, digits)}`;
}
