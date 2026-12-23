import { expect, test } from 'vitest';
import { isHeavy, isFull } from './planted.ts';

// The cases of spike S-21, run by its own configuration and not by the suite.
test('checks the limit', { tags: ['format'] }, () => {
  expect([isHeavy(17), isHeavy(18), isHeavy(19)]).toEqual([false, true, true]);
});

test('misses the limit', { tags: ['format'] }, () => {
  expect([isFull(39), isFull(41)]).toEqual([false, true]);
});
