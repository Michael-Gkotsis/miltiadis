import type { Geodetic } from '@miltiadis/domain';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { heightOriginOf } from '@/entities/height-origin/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { ContextMenuItem } from '@/shared/ui/index.ts';
import { areasOf } from '../model/areas.ts';
import { drawnLinesOf, type OpenPath } from '../model/drawn-lines.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';

/** What the terrain tools can do at a place, for its menu; nothing without heights. */
export interface TerrainMenu {
  /** For the drawn line that runs there, if one does. */
  readonly ofLine: readonly ContextMenuItem[];
  readonly ofPlace: readonly ContextMenuItem[];
}

/**
 * `line` is what runs under `at`, of the lines that `drawnLinesOf` was given; `say` shows a short notice of
 * what was done.
 */
export function useTerrainMenu(
  { map, terrain, api }: TerrainToolsProps,
  at: Geodetic | null,
  line: OpenPath | null,
  say: (text: string) => void,
): TerrainMenu {
  const { t, i18n } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [{ overview, seenFrom }] = useState(() => areasOf(map, terrain, api.settings));
  const isReady = useSyncExternalStore(
    terrain.store.subscribe,
    () => terrain.store.getState().status === 'ready',
  );
  if (at === null || !isReady) return { ofLine: [], ofPlace: [] };
  const ofLine =
    line === null
      ? []
      : [
          {
            id: 'heights',
            label: t('menu.profile'),
            onAction: () => {
              drawnLinesOf(terrain).open(line);
            },
          },
          {
            id: 'seen-from',
            label: t('menu.seenFrom'),
            onAction: () => {
              seenFrom.choosePlace(line);
              map.focus();
            },
          },
          {
            id: 'seen-along',
            label: t('menu.seenAlong'),
            onAction: () => {
              overview.openAlong(line);
            },
          },
        ];
  const ofPlace = [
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
    {
      id: 'origin',
      label: t('menu.origin'),
      onAction: () => {
        void heightOriginOf(api.settings)
          .pick(at, terrain)
          .then((mm) => {
            say(
              mm === null
                ? t('origin.noHeight')
                : t('origin.picked', { metres: formatMeasure(i18n.language, mm / 1000) }),
            );
          });
      },
    },
  ];
  return { ofLine, ofPlace };
}
