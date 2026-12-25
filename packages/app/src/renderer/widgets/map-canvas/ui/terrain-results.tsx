import type { FC } from 'react';
import { OriginMark } from '@/entities/height-origin/index.ts';
import {
  OverviewCard,
  PathCard,
  PlaceHandles,
  SectionCard,
  SeenFromCard,
  ViewCard,
} from '@/features/terrain-tools/index.ts';
import styles from './terrain-results.module.css';
import type { MapPartProps } from './part-props.ts';

interface TerrainResultsProps extends MapPartProps {
  /** The marking of the project, for the pictures that are saved. */
  readonly markingOf: () => string;
}

/** What the terrain tools found, side by side along the foot of the map (M2 plan 8). */
export const TerrainResults: FC<TerrainResultsProps> = ({ map, terrain, api, markingOf }) =>
  map === null ? null : (
    <div className={styles['results']}>
      <PlaceHandles map={map} terrain={terrain} api={api} />
      <OriginMark map={map} terrain={terrain} settings={api.settings} />
      <PathCard map={map} terrain={terrain} api={api} markingOf={markingOf} />
      <SectionCard map={map} terrain={terrain} api={api} markingOf={markingOf} />
      <SeenFromCard map={map} terrain={terrain} api={api} />
      <ViewCard map={map} terrain={terrain} api={api} />
      <OverviewCard map={map} terrain={terrain} api={api} />
    </div>
  );
