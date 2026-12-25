import { useState, type FC } from 'react';
import { OriginMark } from '@/entities/height-origin/index.ts';
import { measureSessionOf } from '@/features/measure/index.ts';
import { openPackOf } from '@/features/open-pack/index.ts';
import { RegionOnMap, regionOf } from '@/features/region-packs/index.ts';
import {
  isBareAt,
  OverviewCard,
  PathCard,
  PlaceHandles,
  SectionCard,
  SeenFromCard,
  terrainToolsOf,
  ViewCard,
} from '@/features/terrain-tools/index.ts';
import type { Geodetic } from '@miltiadis/domain';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import styles from './terrain-results.module.css';
import type { MapPartProps } from './part-props.ts';

interface TerrainResultsProps extends MapPartProps {
  /** The marking of the project, for the pictures that are saved. */
  readonly markingOf: () => string;
}

/** The packs round the open one: a tap on one that hits nothing drawn shows its card. */
function Region({ map, packs, terrain, api }: MapPartProps & { readonly map: MapAdapter }) {
  const [region] = useState(() => regionOf({ api, packs }));
  const [isBare] = useState(() => (at: Geodetic): boolean => {
    const session = measureSessionOf(map, api.settings);
    return (
      map.pointer.getMode() === 'navigate' &&
      session.store.getState().draft.tool === 'select' &&
      session.under(at) === null &&
      isBareAt(map, terrainToolsOf(map, terrain, api.settings).store.getState(), at)
    );
  });
  return (
    <RegionOnMap
      {...{ region, packs, map, isBare }}
      onWork={(item) => {
        void openPackOf(api, packs).open(item);
      }}
    />
  );
}

/** What the terrain tools found, side by side along the foot of the map (M2 plan 8). */
export const TerrainResults: FC<TerrainResultsProps> = ({ map, packs, terrain, api, markingOf }) =>
  map === null ? null : (
    <div className={styles['results']}>
      <Region map={map} packs={packs} terrain={terrain} api={api} />
      <PlaceHandles map={map} terrain={terrain} api={api} />
      <OriginMark map={map} terrain={terrain} settings={api.settings} />
      <PathCard map={map} terrain={terrain} api={api} markingOf={markingOf} />
      <SectionCard map={map} terrain={terrain} api={api} markingOf={markingOf} />
      <SeenFromCard map={map} terrain={terrain} api={api} />
      <ViewCard map={map} terrain={terrain} api={api} />
      <OverviewCard map={map} terrain={terrain} api={api} />
    </div>
  );
