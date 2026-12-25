import type { Api } from '@/shared/api/index.ts';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Switch } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { SLOPE_CLASSES } from '../lib/looks.ts';
import { slopeLayerOf } from '../model/slope-layer.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import { StrengthSlider } from './strength-slider.tsx';
import { Swatch } from './swatch.tsx';
import { useUnready } from './use-unready.ts';
import styles from './terrain-tools.module.css';

export interface SlopeSwitchProps {
  readonly map: MapAdapter;
  readonly terrain: TerrainClient;
  readonly api: Pick<Api, 'settings'>;
}

/** The switches of the slopes, with their legend while they are on, and of the exact cells. */
export function SlopeSwitch({ map, terrain, api }: SlopeSwitchProps) {
  const { t, i18n } = useTranslation('terrain-tools');
  const [layer] = useState(() => slopeLayerOf(map, terrain));
  const { isOn, cellMm } = useSyncExternalStore(layer.store.subscribe, layer.store.getState);
  const [{ settings }] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const { isExact } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  const unready = useUnready(terrain);
  const isReady = unready === null;
  const locale = i18n.language;
  return (
    <>
      <Switch
        label={t('slope.label')}
        description={
          unready ??
          (isOn && cellMm !== null
            ? t('slope.cells', {
                metres: formatMeasure(locale, cellMm / 1000, cellMm < 1000 ? 1 : 0),
              })
            : t('slope.description'))
        }
        isSelected={isOn && isReady}
        isDisabled={!isReady}
        onChange={layer.setOn}
      />
      {isOn && isReady && <StrengthSlider settings={api.settings} of="slopes" />}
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
      <Switch
        label={t('exact.label')}
        description={t('exact.description')}
        isSelected={isExact}
        onChange={(isOn) => {
          settings.change({ isExact: isOn });
        }}
      />
    </>
  );
}
