import type { GuideChapter } from '@/shared/guide-door/index.ts';

export type GroupId = 'start' | 'map' | 'show' | 'packs' | 'lookUp';

/** The contents: every chapter once, in the order in which it is read. */
export const CONTENTS: readonly {
  readonly group: GroupId;
  readonly chapters: readonly GuideChapter[];
}[] = [
  { group: 'start', chapters: ['first-steps', 'screen'] },
  {
    group: 'map',
    chapters: ['move', 'draw', 'drawings', 'terrain', 'relief', 'sheets', 'projects'],
  },
  { group: 'show', chapters: ['studio', 'print'] },
  {
    group: 'packs',
    chapters: ['pack', 'several-packs', 'pack-files', 'heights', 'drone', 'refused'],
  },
  { group: 'lookUp', chapters: ['keys', 'buttons', 'words'] },
];
