import { useEffect, useState, type FC } from 'react';
import { measureSessionOf, MeasureTools } from '@/features/measure/index.ts';
import { TerrainInput, terrainToolsOf, type TerrainTools } from '@/features/terrain-tools/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { MapContextMenu } from './map-context-menu.tsx';
import type { MapPartProps } from './part-props.ts';
import styles from './map-tools.module.css';
import { useBorrowing } from './use-borrowing.ts';
import { useDrawnHeights } from './use-drawn-heights.ts';

type Props = MapPartProps & { readonly map: MapAdapter };

/** Whether the terrain tools have the pointer: one is in use, or a place is asked for. */
const isBusy = ({ tool, isPicking }: ReturnType<TerrainTools['store']['getState']>): boolean =>
  tool !== null || isPicking;

/**
 * One tool of the map is in use at a time: to take one up in either set puts the other's down. What
 * was drawn is handed to the terrain tools for its heights.
 */
function useTools({ map, terrain, api }: Props): void {
  const [measure] = useState(() => measureSessionOf(map, api.settings));
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  useEffect(() => {
    const stops = [
      tools.store.subscribe((state, before) => {
        if (isBusy(state) === isBusy(before)) return;
        if (isBusy(state)) measure.suspend();
        else if (measure.store.getState().isSuspended) measure.resume();
      }),
      measure.store.subscribe(({ isSuspended }, before) => {
        if (before.isSuspended && !isSuspended && isBusy(tools.store.getState())) {
          tools.leave();
        }
      }),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, [measure, tools]);
  useDrawnHeights(measure, tools, terrain);
  useBorrowing(measure, tools);
}

function Tools(props: Props) {
  const { map, terrain, api } = props;
  useTools(props);
  return (
    <div className={styles['tools']}>
      <MeasureTools map={map} api={api} />
      <TerrainInput map={map} terrain={terrain} api={api} />
      <MapContextMenu map={map} api={api} terrain={terrain} />
    </div>
  );
}

/** What the tool in hand needs over the top left of the map (M1 plan 8; M2 plan 8), and the menu of a place. */
export const MapTools: FC<MapPartProps> = ({ map, ...props }) =>
  map === null ? null : <Tools map={map} {...props} />;
