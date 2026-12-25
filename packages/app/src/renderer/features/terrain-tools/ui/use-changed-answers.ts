import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { StoreApi } from 'zustand/vanilla';
import { formatMeasure } from '@/shared/lib/index.ts';
import { lengthText } from '../lib/length-text.ts';
import { titleOf } from '../lib/names.ts';
import type { AnswerChanges, ChangedAnswer } from '../model/changed-answers.ts';
import type { SavedAnswer } from '../model/kept-part.ts';
import { useNames } from './use-names.ts';

/** An answer that another pack changed, in words. */
export interface ChangedWords {
  readonly id: number;
  readonly title: string;
  readonly was: string;
  readonly now: string;
}

/** What `changes` holds in words, with how many answers were compared. */
export function useChangedAnswers(changes: StoreApi<AnswerChanges>): {
  readonly again: number;
  readonly changed: readonly ChangedWords[];
} {
  const { again, changed } = useSyncExternalStore(changes.subscribe, changes.getState);
  const { t, i18n } = useTranslation('terrain-tools');
  const words = useNames();
  const height = (mm: number): string => lengthText(t, i18n.language, mm / 1000);
  const say = (kind: ChangedAnswer['kind'], answer: SavedAnswer | null): string => {
    if (answer === null) return t('kept.outside');
    const { sees, lowestMm, highestMm, seenMilli } = answer;
    if (kind === 'view') {
      if (seenMilli === null) return t('kept.noAnswer');
      const percent = formatMeasure(i18n.language, seenMilli / 10, 1);
      return t('kept.visible', { share: t('share', { percent }) });
    }
    if (kind === 'profile') {
      if (lowestMm === null || highestMm === null) return t('kept.noAnswer');
      return t('kept.heightsFromTo', { lowest: height(lowestMm), highest: height(highestMm) });
    }
    switch (sees) {
      case 'visible':
        return t('kept.seen');
      case 'marginal-visible':
      case 'marginal-hidden':
        return t('kept.uncertain');
      case 'hidden':
        return t('kept.hidden');
      case 'unknown':
        return t('kept.unknown');
      case null:
        return t('kept.noAnswer');
    }
  };
  return {
    again,
    changed: changed.map((each) => ({
      id: each.id,
      title: titleOf(each, words),
      was: say(each.kind, each.was),
      now: say(each.kind, each.now),
    })),
  };
}
