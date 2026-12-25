import type { Settings } from '@miltiadis/domain';
import { useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { heightsOf, type Heights } from '../lib/heights.ts';
import { heightOriginOf } from '../model/height-origin.ts';

export function useHeights(settings: Settings): Heights {
  const { t, i18n } = useTranslation('height-origin');
  const origin = heightOriginOf(settings);
  const state = useSyncExternalStore(origin.store.subscribe, origin.store.getState);
  const locale = i18n.language;
  return useMemo(() => heightsOf(state, t, locale), [state, t, locale]);
}
