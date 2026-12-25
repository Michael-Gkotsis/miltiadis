import { useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { GuideChapter, GuideDoor, GuidePlace, GuideState } from '@/shared/guide-door/index.ts';
import { chaptersIn } from '../config/chapters.ts';
import type { Messages } from '../lib/marks.ts';
import type { ChapterText } from '../lib/parse.ts';
import { indexOf, type Entry } from '../lib/search.ts';

/** What every part of the open guide is given. */
export interface GuideView {
  readonly door: GuideDoor;
  readonly state: GuideState;
  readonly chapters: ReadonlyMap<GuideChapter, ChapterText>;
  /** Every place of the guide, in the order in which it is read. */
  readonly entries: readonly Entry[];
  readonly messages: Messages;
}

export function useGuide(door: GuideDoor): GuideView {
  const { i18n } = useTranslation('guide');
  const state = useSyncExternalStore(door.store.subscribe, door.store.getState);
  const { language } = i18n;
  // Apart from the state, which changes with every step: the index reads every chapter.
  const texts = useMemo(() => {
    const messages: Messages = (namespace, key) => {
      const text: unknown =
        i18n.getResource(language, namespace, key) ?? i18n.getResource('en', namespace, key);
      return typeof text === 'string' ? text : undefined;
    };
    const chapters = chaptersIn(language);
    return { chapters, messages, entries: indexOf(chapters, messages) };
  }, [i18n, language]);
  return useMemo(() => ({ door, state, ...texts }), [door, state, texts]);
}

export const isSamePlace = (a: GuidePlace | null, b: GuidePlace | null): boolean =>
  a?.chapter === b?.chapter && a?.section === b?.section;
