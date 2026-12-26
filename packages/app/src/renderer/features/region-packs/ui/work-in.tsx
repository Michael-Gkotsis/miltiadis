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

/**
 * A button that goes on in the pack that holds all of `places`, or that joins the open pack with one that holds
 * some of those it lacks; nothing where there is none.
 */
export function WorkIn({ region, packs, places, onWork }: WorkInProps) {
  const { t } = useTranslation('region-packs');
  const state = useSyncExternalStore(region.store.subscribe, region.store.getState);
  const open = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const whole = packOver(state, open, places);
  if (whole !== null) {
    return (
      <Button
        onPress={() => {
          onWork(whole.item);
        }}
      >
        {t('workIn', { name: whole.name })}
      </Button>
    );
  }
  const part = packOver(state, open, places, true);
  return part === null ? null : (
    <Button
      onPress={() => {
        region.join({ beside: part.item, round: places[0] ?? null });
      }}
    >
      {t('joinWith', { name: part.name })}
    </Button>
  );
}
