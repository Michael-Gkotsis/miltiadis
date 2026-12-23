import { expect, test } from 'vitest';
import { foldText } from './text-fold.ts';

test(
  'a name and what a planner types of it fold to the same text, Greek capitals included',
  { tags: ['format'] },
  () => {
    const pairs = [
      ['Λόχος πεζικού', 'ΛΟΧΟΣ ΠΕΖΙΚΟΥ'],
      ['Ὄρος', 'οροσ'],
      ['Εύβοια Ϊ', 'ευβοια ι'],
      ['Café Ridge', 'CAFE RIDGE'],
      // A composed and a decomposed spelling of one name.
      ['\u00c5lesund', 'A\u030alesund'],
    ] as const;
    for (const [name, typed] of pairs) {
      expect.soft(foldText(name), name).toBe(foldText(typed));
      expect.soft(foldText(foldText(name)), `${name}: twice`).toBe(foldText(name));
    }
  },
);
