import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { decimalYearOf } from '@/shared/lib/index.ts';
import type { Wording } from '../lib/readout.ts';

/** What a readout is written with now: the language, the north and the date. */
export function useWording(settings: MapSettingsStore): Wording {
  const { t, i18n } = useTranslation('measure');
  const { bearing, system } = useSyncExternalStore(
    settings.store.subscribe,
    settings.store.getState,
  );
  // To a few days, which the model does not tell apart, so that nothing is redone at each render.
  const decimalYear = Math.round(decimalYearOf(new Date()) * 100) / 100;
  return { t, locale: i18n.language, reference: bearing, system, decimalYear };
}
