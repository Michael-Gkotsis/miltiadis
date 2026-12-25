// One `Intl` formatter per language and option set: making one costs far more than using it (M0 plan 8).
const formatters = new Map<string, Intl.NumberFormat>();

function formatter(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale} ${JSON.stringify(options)}`;
  let found = formatters.get(key);
  if (found === undefined) {
    found = new Intl.NumberFormat(locale, options);
    formatters.set(key, found);
  }
  return found;
}

/** A count, as the language writes it, group separators included. */
export function formatCount(locale: string, value: number): string {
  return formatter(locale, {}).format(value);
}

/**
 * A technical quantity (range, distance, grid, mils, bearing, scale): the language's decimal mark and
 * never a group separator, so that 1200 m is not read as 1.2 m (shared decisions 2.10).
 */
export function formatMeasure(locale: string, value: number, fractionDigits = 0): string {
  return formatter(locale, {
    useGrouping: false,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

/** From here on a distance reads in kilometres. */
const LONG_M = 10_000;

/** Whether a distance is written in kilometres, to 100 m; as it is rounded, so that none reads "10000 m". */
export const isLong = (metres: number): boolean => Math.round(metres) >= LONG_M;
