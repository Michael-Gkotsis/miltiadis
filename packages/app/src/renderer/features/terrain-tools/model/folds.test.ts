import { expect, test } from 'vitest';
import { createFolds } from './folds.ts';

test(
  'on a small screen the card that opens folds the others; on a large one each folds by itself',
  { tags: ['hot:view'] },
  () => {
    let isSmall = true;
    const folds = createFolds(() => isSmall);
    const folded = (): string[] => [...folds.store.getState().folded].sort();
    folds.open('section');
    folds.open('view');
    expect(folded()).toStrictEqual(['overview', 'path', 'section', 'seenFrom']);
    folds.fold('view');
    folds.open('section');
    expect(folded()).toStrictEqual(['overview', 'path', 'seenFrom', 'view']);
    isSmall = false;
    folds.open('view');
    expect(folded()).toStrictEqual(['overview', 'path', 'seenFrom']);
  },
);
