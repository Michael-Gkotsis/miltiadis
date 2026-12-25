/**
 * Degrees as text and as whole units of 10^-8 degree, both ways without rounding twice.
 *
 * @remarks
 * Owns: reading a decimal number of degrees from the text of a file, and writing one with eight decimals.
 * Does not own: the form in which a planner types or reads a position (`../geo/`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: the digits are read one by one, so no value passes through a binary fraction but one
 * that is written with an exponent; proved by
 * `exchange.test.ts`.
 */
import { abs, floor } from '../det-math/exact.ts';
import { E8 } from '../formats/saved-numbers.ts';

const DECIMAL = /^([+-]?)(\d{1,3})(?:\.(\d*))?$/;
/** Some programs write very small numbers with an exponent. */
const WITH_EXPONENT = /^[+-]?\d(?:\.\d+)?[eE][+-]?\d{1,3}$/;

/** `value` degrees, the nearest whole unit; exact for a value that was written with eight decimals. */
export const e8Of = (value: number): number => floor(value * E8 + 0.5);

/** The degrees in `text`, as whole units, a ninth decimal rounded away from zero; null for no number. */
export function parseE8(text: string): number | null {
  const [, sign, whole, fraction = ''] = DECIMAL.exec(text) ?? [];
  if (whole === undefined) return WITH_EXPONENT.test(text) ? e8Of(Number(text)) : null;
  const units =
    Number(whole) * E8 +
    Number(fraction.slice(0, 8).padEnd(8, '0')) +
    (fraction.charCodeAt(8) >= 53 ? 1 : 0);
  return sign === '-' && units !== 0 ? -units : units;
}

/** `e8` as degrees with exactly eight decimals. */
export function formatE8(e8: number): string {
  const units = abs(e8);
  const whole = String(floor(units / E8));
  return `${e8 < 0 ? '-' : ''}${whole}.${String(units % E8).padStart(8, '0')}`;
}
