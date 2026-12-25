import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { NameWords } from '../lib/names.ts';
import type { TerrainTool } from '../model/tool-points.ts';

/** The usual names in the words of the language. */
export function useNames(): NameWords {
  const { t } = useTranslation('terrain-tools');
  return useMemo(
    () => ({
      observer: t('observer'),
      numbered: (kind: TerrainTool, number: number) => {
        // A key is written out where it is used.
        const names: Readonly<Record<TerrainTool, string>> = {
          sight: t('kept.sight', { number }),
          profile: t('kept.profile', { number }),
          view: t('kept.view', { number }),
        };
        return names[kind];
      },
    }),
    [t],
  );
}
