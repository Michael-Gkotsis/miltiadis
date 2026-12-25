import type { ReferenceSystemId } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/shared/ui/index.ts';
import { LAYER_SECTIONS, type LayerStore } from '../model/layer-store.ts';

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

/** The texts of each switch, also for the short line of a key; a key is written out where it is used. */
export function useTexts(
  system: ReferenceSystemId,
): Record<SwitchedGroup, { label: string; description?: string }> {
  const { t } = useTranslation('toggle-layers');
  // The grid's row is called for what it draws.
  const grids = {
    'wgs84-mgrs': { label: t('mgrsGrid.label'), description: t('mgrsGrid.description') },
    'ed50-mgrs': { label: t('ed50Grid.label'), description: t('ed50Grid.description') },
    'ggrs87-tm87': { label: t('greekGrid.label'), description: t('greekGrid.description') },
  };
  return {
    imagery: { label: t('imagery.label'), description: t('imagery.description') },
    hillshade: { label: t('hillshade.label'), description: t('hillshade.description') },
    contours: { label: t('contours.label'), description: t('contours.description') },
    landcover: { label: t('landcover.label'), description: t('landcover.description') },
    roads: { label: t('roads.label') },
    water: { label: t('water.label'), description: t('water.description') },
    buildings: { label: t('buildings.label') },
    labels: { label: t('labels.label'), description: t('labels.description') },
    'mgrs-grid': grids[system],
    measure: { label: t('measure.label') },
    'range-rings': { label: t('rangeRings.label') },
  };
}

interface LayerSwitchProps {
  readonly layers: LayerStore;
  readonly group: SwitchedGroup;
  /** The reference system whose grid the `mgrs-grid` group draws. */
  readonly system: ReferenceSystemId;
}

/** The switch of one layer group of the map. */
export function LayerSwitch({ layers, group, system }: LayerSwitchProps) {
  const { visible, hiddenSections } = useSyncExternalStore(
    layers.store.subscribe,
    layers.store.getState,
  );
  // A switch that changes nothing on the map would mislead: the section is shown first.
  const isInHidden = hiddenSections.some((section) =>
    LAYER_SECTIONS[section].some((each) => each === group),
  );
  const { label, description } = useTexts(system)[group];
  return (
    <Switch
      label={label}
      {...(description === undefined ? {} : { description })}
      isSelected={visible?.[group] !== false}
      isDisabled={visible === null || isInHidden}
      onChange={(isSelected) => {
        layers.set(group, isSelected);
      }}
    />
  );
}
