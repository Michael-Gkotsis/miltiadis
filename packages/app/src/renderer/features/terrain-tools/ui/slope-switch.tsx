import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Switch } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { SLOPE_CLASSES } from '../lib/looks.ts';
import { slopeLayerOf } from '../model/slope-layer.ts';
import { Swatch } from './swatch.tsx';
import styles from './terrain-tools.module.css';

export interface SlopeSwitchProps {
  readonly map: MapAdapter;
  readonly terrain: TerrainClient;
}

/** The switch of the slopes and, while they are on, their legend. */
export function SlopeSwitch({ map, terrain }: SlopeSwitchProps) {
  const { t, i18n } = useTranslation('terrain-tools');
  const [layer] = useState(() => slopeLayerOf(map, terrain));
  const { isOn, cellMm } = useSyncExternalStore(layer.store.subscribe, layer.store.getState);
  const isReady = useSyncExternalStore(
    terrain.store.subscribe,
    () => terrain.store.getState().status === 'ready',
  );
  const locale = i18n.language;
  return (
    <>
      <Switch
        label={t('slope.label')}
        description={
          !isReady
            ? t('hints.noHeights')
            : isOn && cellMm !== null
              ? t('slope.cells', {
                  metres: formatMeasure(locale, cellMm / 1000, cellMm < 1000 ? 1 : 0),
                })
              : t('slope.description')
        }
        isSelected={isOn && isReady}
        isDisabled={!isReady}
        onChange={layer.setOn}
      />
      {isOn && isReady && (
        <ul className={styles['slopes']} aria-label={t('slope.legend')}>
          {SLOPE_CLASSES.map(({ id, fromDeg, toDeg, color }) => (
            <li key={id}>
              <Swatch look={{ color, pattern: 'solid' }} />
              {toDeg === null
                ? t('slope.over', { from: fromDeg })
                : t('slope.between', { from: fromDeg, to: toDeg })}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
