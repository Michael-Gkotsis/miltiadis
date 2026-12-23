import { expect, test } from 'vitest';
import { formatCount, formatMeasure } from './format-number.ts';

test(
  'a technical quantity never has a group separator, and the decimal mark follows the language',
  { tags: ['format'] },
  () => {
    // Shared decisions 2.10: "1,200 m" reads as 1.2 m to a Greek planner.
    expect([
      formatMeasure('en', 1200),
      formatMeasure('el', 1200),
      formatMeasure('en', 12500.5, 1),
      formatMeasure('el', 12500.5, 1),
    ]).toEqual(['1200', '1200', '12500.5', '12500,5']);
    // Other counts are written as the language writes them.
    expect([formatCount('en', 1234.5), formatCount('el', 1234.5)]).toEqual(['1,234.5', '1.234,5']);
  },
);
