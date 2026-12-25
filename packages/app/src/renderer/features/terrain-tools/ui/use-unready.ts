import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { TerrainClient } from '@/shared/worker-client/index.ts';

/** Why the tools cannot calculate now, in words; `null` when they can. */
export function useUnready(terrain: TerrainClient): string | null {
  const { t } = useTranslation('terrain-tools');
  const status = useSyncExternalStore(
    terrain.store.subscribe,
    () => terrain.store.getState().status,
  );
  switch (status) {
    case 'ready':
      return null;
    case 'none':
      return t('hints.noPack');
    case 'opening':
      return t('hints.opening');
    case 'no-heights':
      return t('hints.noHeights');
    case 'failed':
      return t('hints.failed');
  }
}
