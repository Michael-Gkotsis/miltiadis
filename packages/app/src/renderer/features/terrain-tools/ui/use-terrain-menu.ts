import type { Geodetic } from '@miltiadis/domain';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContextMenuItem } from '@/shared/ui/index.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';

/** What the terrain tools can do from `at`, for the menu of a place; nothing without heights. */
export function useTerrainMenu(
  { map, terrain, api }: TerrainToolsProps,
  at: Geodetic | null,
): ContextMenuItem[] {
  const { t } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const isReady = useSyncExternalStore(
    terrain.store.subscribe,
    () => terrain.store.getState().status === 'ready',
  );
  if (at === null || !isReady) return [];
  return [
    {
      id: 'sight',
      label: t('menu.sight'),
      onAction: () => {
        tools.from('sight', at);
      },
    },
    {
      id: 'view',
      label: t('menu.view'),
      onAction: () => {
        tools.from('view', at);
      },
    },
  ];
}
