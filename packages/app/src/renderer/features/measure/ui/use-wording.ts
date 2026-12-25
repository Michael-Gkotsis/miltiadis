import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { wordingOf, type Wording } from '../lib/readout.ts';

/** `wordingOf`, again when the language or a setting changes. */
export function useWording(settings: MapSettingsStore): Wording {
  const { t, i18n } = useTranslation('measure');
  const chosen = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  return wordingOf(t, i18n.language, chosen);
}
