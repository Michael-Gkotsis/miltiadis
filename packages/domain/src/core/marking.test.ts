import { expect, test } from 'vitest';
import { outputMarking } from './marking.ts';

test(
  'an output shows the marking on one line, and nothing without one',
  { tags: ['format'] },
  () => {
    expect(outputMarking(' EXERCISE\n EXAMPLE ')).toBe('EXERCISE EXAMPLE');
    expect(outputMarking(' \n\t ')).toBeNull();
  },
);
