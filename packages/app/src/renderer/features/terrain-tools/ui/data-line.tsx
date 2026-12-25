import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { hasEstimates } from '@/entities/terrain-pack/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { hasObjects, heightSources } from '../lib/sources.ts';
import type { AnalysisSettings } from '../model/analysis-settings.ts';
import styles from './terrain-tools.module.css';

interface DataLineProps {
  readonly terrain: TerrainClient;
  /** What blocks a sight line; null where nothing is looked along. */
  readonly blockMode: AnalysisSettings['blockMode'] | null;
}

/** What an answer rests on: the source that counts first, the largest error of all, and what blocks. */
export function DataLine({ terrain, blockMode }: DataLineProps) {
  const { t, i18n } = useTranslation('terrain-tools');
  const state = useSyncExternalStore(terrain.store.subscribe, terrain.store.getState);
  if (state.status !== 'ready') return null;
  const sources = heightSources(state.manifest, state.patches);
  const [first] = sources;
  if (first === undefined) return null;
  const errorsMm = sources.map(({ errorMm }) => errorMm);
  const stated = errorsMm.filter((mm) => mm !== null);
  const worst = formatMeasure(i18n.language, Math.max(...stated) / 1000, 1);
  // A key is written out where it is used.
  const blocks = {
    missing: t('data.bare'),
    bare: t('data.groundOnly'),
    surface: hasEstimates(state.manifest) ? t('data.surfaceEstimated') : t('data.surface'),
    structures: t('data.structures'),
  };
  // The switch says what blocks where there is something to switch.
  const mode = hasObjects(state.manifest) ? blockMode : 'missing';
  const parts = [
    t('data.heights', { title: first.title, more: sources.length - 1 }),
    stated.length > 0 && t('data.error', { metres: worst }),
    stated.length < sources.length && t('data.errorNotStated'),
    sources.some(({ isEstimate }) => isEstimate) && t('data.groundEstimated'),
    blockMode !== null && mode !== null && blocks[mode],
  ];
  return <p className={styles['detail']}>{parts.filter((part) => part !== false).join(' ')}</p>;
}
