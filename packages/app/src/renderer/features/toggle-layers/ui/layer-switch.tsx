import type { ReferenceSystemId } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/shared/ui/index.ts';
import { textsOf, type SwitchedGroup } from '../lib/names.ts';
import { LAYER_SECTIONS, type LayerStore } from '../model/layer-store.ts';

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
  const { t } = useTranslation('toggle-layers');
  const { label, description } = textsOf(t, system)[group];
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
