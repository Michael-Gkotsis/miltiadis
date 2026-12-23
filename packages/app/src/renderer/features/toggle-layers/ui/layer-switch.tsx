import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/shared/ui/index.ts';
import type { LayerStore } from '../model/layer-store.ts';

/** The groups that have a switch. */
export type SwitchedGroup =
  | 'imagery'
  | 'landcover'
  | 'water'
  | 'hillshade'
  | 'contours'
  | 'roads'
  | 'buildings'
  | 'labels'
  | 'mgrs-grid'
  | 'measure'
  | 'range-rings';

/** The texts of each switch; a key is written out where it is used. */
function useTexts(): Record<SwitchedGroup, { label: string; description?: string }> {
  const { t } = useTranslation('toggle-layers');
  return {
    imagery: { label: t('imagery.label'), description: t('imagery.description') },
    hillshade: { label: t('hillshade.label'), description: t('hillshade.description') },
    contours: { label: t('contours.label'), description: t('contours.description') },
    landcover: { label: t('landcover.label'), description: t('landcover.description') },
    roads: { label: t('roads.label') },
    water: { label: t('water.label'), description: t('water.description') },
    buildings: { label: t('buildings.label') },
    labels: { label: t('labels.label'), description: t('labels.description') },
    'mgrs-grid': { label: t('mgrsGrid.label'), description: t('mgrsGrid.description') },
    measure: { label: t('measure.label') },
    'range-rings': { label: t('rangeRings.label') },
  };
}

/** The switch of one layer group of the map. */
export function LayerSwitch({ layers, group }: { layers: LayerStore; group: SwitchedGroup }) {
  const { visible } = useSyncExternalStore(layers.store.subscribe, layers.store.getState);
  const { label, description } = useTexts()[group];
  return (
    <Switch
      label={label}
      {...(description === undefined ? {} : { description })}
      isSelected={visible?.[group] !== false}
      isDisabled={visible === null}
      onChange={(isSelected) => {
        layers.set(group, isSelected);
      }}
    />
  );
}
