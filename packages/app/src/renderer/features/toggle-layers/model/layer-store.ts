/**
 * Which layer groups of the map are shown: the setting `map.layers.visible` and the map that follows
 * it (M1 plan 7.2, 8).
 *
 * @remarks
 * Owns: the one read of the stored choice, each change of it and telling the map.
 * Does not own: the storage (main, over `shared/api`), the layers of a group (`shared/map-adapter`)
 * or the switches (`../ui/layer-switch.tsx`).
 * Runs in: Electron renderer.
 *
 * This is the one writer of the setting, so a change is shown at once and then written.
 */
import { LAYER_GROUP_IDS, type LayerGroupId, type Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

const KEY = 'map.layers.visible';

export interface LayerStore {
  /** `visible` is `null` until the stored choice has been read; a group it does not name is shown. */
  readonly store: StoreApi<{ readonly visible: Partial<Record<LayerGroupId, boolean>> | null }>;
  readonly set: (group: LayerGroupId, isVisible: boolean) => void;
  /** Shows on `map` what is chosen, now and after each change; returns the stop. */
  readonly follow: (map: Pick<MapAdapter, 'setGroupVisible'>) => () => void;
}

export function createLayerStore(settings: Settings): LayerStore {
  const store = createStore<{ readonly visible: Partial<Record<LayerGroupId, boolean>> | null }>()(
    () => ({ visible: null }),
  );
  void settings.get(KEY).then((stored) => {
    // A choice that cannot be read shows everything.
    store.setState({ visible: stored.ok ? stored.value : {} });
  });
  return {
    store,
    set(group, isVisible) {
      const { visible } = store.getState();
      if (visible === null) return;
      const next = { ...visible, [group]: isVisible };
      store.setState({ visible: next });
      void settings.set(KEY, next);
    },
    follow(map) {
      const apply = (): void => {
        const { visible } = store.getState();
        if (visible === null) return;
        for (const group of LAYER_GROUP_IDS) map.setGroupVisible(group, visible[group] !== false);
      };
      apply();
      return store.subscribe(apply);
    },
  };
}
