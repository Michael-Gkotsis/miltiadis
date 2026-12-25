import type { Geodetic, ItemId } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { Button } from '@/shared/ui/index.ts';
import { packOver } from '../lib/outlines.ts';
import type { Region } from '../model/region.ts';

export interface WorkInProps {
  readonly region: Region;
  readonly packs: PackStore;
  readonly places: readonly Geodetic[];
  /** Opens a pack to work in. */
  readonly onWork: (item: ItemId) => void;
}

/** A button that goes on in the pack that holds all of `places`; nothing where there is none. */
export function WorkIn({ region, packs, places, onWork }: WorkInProps) {
  const { t } = useTranslation('region-packs');
  const state = useSyncExternalStore(region.store.subscribe, region.store.getState);
  const open = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const found = packOver(state, open, places);
  return found === null ? null : (
    <Button
      onPress={() => {
        onWork(found.item);
      }}
    >
      {t('workIn', { name: found.name })}
    </Button>
  );
}
