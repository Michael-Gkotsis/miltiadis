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
 *
 * A photo of the ground stands for the whole ground: while one is shown, the groups that would cover it
 * are off, whatever the setting says, and come back with it. A planner can lay one of them over the photo;
 * that lasts until the photo is switched or another pack is opened, and is not stored.
 */
import { LAYER_GROUP_IDS, type LayerGroupId, type Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

const KEY = 'map.layers.visible';

type Visible = Partial<Record<LayerGroupId, boolean>>;

/** The groups that lie over a photo and show what it shows itself. */
const COVERS_PHOTO: ReadonlySet<LayerGroupId> = new Set([
  'landcover',
  'water',
  'hillshade',
  'contours',
  'buildings',
]);

export interface LayerStore {
  /** What the map shows; `null` until the stored choice has been read. A group it does not name is shown. */
  readonly store: StoreApi<{ readonly visible: Visible | null }>;
  readonly set: (group: LayerGroupId, isVisible: boolean) => void;
  /** Says whether the pack that was opened brings a photo of the ground. */
  readonly setHasPhoto: (hasPhoto: boolean) => void;
  /** Shows on `map` what is chosen, now and after each change; returns the stop. */
  readonly follow: (map: Pick<MapAdapter, 'setGroupVisible'>) => () => void;
}

export function createLayerStore(settings: Settings): LayerStore {
  const store = createStore<{ readonly visible: Visible | null }>()(() => ({ visible: null }));
  let stored: Visible | null = null;
  let hasPhoto = false;
  /** The groups that the planner laid over the photo. */
  let laidOver: ReadonlySet<LayerGroupId> = new Set();
  const isPhotoShown = (): boolean => hasPhoto && stored?.imagery !== false;
  const publish = (): void => {
    if (stored === null) return;
    const visible = { ...stored };
    if (isPhotoShown()) for (const group of COVERS_PHOTO) visible[group] = laidOver.has(group);
    store.setState({ visible });
  };
  void settings.get(KEY).then((read) => {
    // A choice that cannot be read shows everything.
    stored = read.ok ? read.value : {};
    publish();
  });
  return {
    store,
    set(group, isVisible) {
      if (stored === null) return;
      if (isPhotoShown() && COVERS_PHOTO.has(group)) {
        const others = [...laidOver].filter((other) => other !== group);
        laidOver = new Set(isVisible ? [...others, group] : others);
      } else {
        if (group === 'imagery') laidOver = new Set();
        stored = { ...stored, [group]: isVisible };
        void settings.set(KEY, stored);
      }
      publish();
    },
    setHasPhoto(has) {
      hasPhoto = has;
      laidOver = new Set();
      publish();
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
