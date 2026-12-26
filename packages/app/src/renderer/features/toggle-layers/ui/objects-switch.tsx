import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Settings } from '@miltiadis/domain';
import { areEstimatesOnMap, type PackStore } from '@/entities/terrain-pack/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Switch } from '@/shared/ui/index.ts';

/** Shows buildings and trees on the map in 3D, or the bare ground, now and after each change. */
export function useObjectsIn3d(map: MapAdapter | null, settings: Settings): void {
  useEffect(() => {
    if (map === null) return undefined;
    const { store } = mapSettingsOf(settings);
    const apply = (): void => {
      map.relief.setObjects(store.getState().hasObjects);
    };
    apply();
    return store.subscribe(apply);
  }, [map, settings]);
}

interface ObjectsSwitchProps {
  readonly map: MapAdapter;
  readonly packs: PackStore;
  readonly settings: Settings;
}

/** Whether the map in 3D shows buildings and trees; nothing for a pack that has none. */
export function ObjectsSwitch({ map, packs, settings }: ObjectsSwitchProps) {
  const { t } = useTranslation('toggle-layers');
  const [chosen] = useState(() => mapSettingsOf(settings));
  const { hasObjects } = useSyncExternalStore(chosen.store.subscribe, chosen.store.getState);
  const shown = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const subscribe = useCallback((onChange: () => void) => map.relief.onChange(onChange), [map]);
  const canShow = useSyncExternalStore(subscribe, () => map.relief.hasObjects());
  if (shown.pack === null || !canShow) return null;
  return (
    <Switch
      label={t('objects.label')}
      description={areEstimatesOnMap(shown) ? t('objects.estimated') : t('objects.measured')}
      isSelected={hasObjects}
      onChange={chosen.setHasObjects}
    />
  );
}
