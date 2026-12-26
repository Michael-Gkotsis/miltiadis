/**
 * Which layer groups of the map are shown: the settings `map.layers.visible` and
 * `map.layers.hiddenSections`, and the map that follows them (M1 plan 7.2, 8; `docs/plans/left-panel.md`).
 *
 * @remarks
 * Owns: the one read of the stored choices, each change of them, which groups stand in which section,
 * and telling the map. A hidden section leaves the choice of each of its groups as it was.
 * Does not own: the storage (main, over `shared/api`), the layers of a group (`shared/map-adapter`)
 * or the switches (`../ui/layer-switch.tsx`).
 * Runs in: Electron renderer.
 *
 * This is the one writer of both settings, so a change is shown at once and then written.
 *
 * A photo of the ground is shown by itself: the map draws it over land cover, shading and buildings, and
 * contours are off while it is shown, whatever the setting says. A planner can lay them over the photo;
 * that lasts until the photo is switched or another pack is opened, and is not stored.
 */
import {
  LAYER_GROUP_IDS,
  type LayerGroupId,
  type LayerSectionId,
  type Settings,
} from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

const KEY = 'map.layers.visible';
const SECTIONS_KEY = 'map.layers.hiddenSections';

/** The groups of each section, in the order of their switches; `analysis` has switches of its own. */
export const LAYER_SECTIONS = {
  ground: ['hillshade', 'contours', 'landcover', 'imagery'],
  ways: ['roads', 'water', 'buildings'],
  names: ['labels', 'mgrs-grid'],
  drawings: ['measure', 'range-rings'],
} as const satisfies Record<LayerSectionId, readonly LayerGroupId[]>;

type Visible = Partial<Record<LayerGroupId, boolean>>;

export interface LayerChoice {
  /**
   * What the map shows of the sections that are not hidden; `null` until the stored choices have been read.
   * A group it does not name is shown.
   */
  readonly visible: Visible | null;
  readonly hiddenSections: readonly LayerSectionId[];
}

export interface LayerStore {
  readonly store: StoreApi<LayerChoice>;
  readonly set: (group: LayerGroupId, isVisible: boolean) => void;
  /** Hides a section, or shows of it what was shown before. */
  readonly setSection: (section: LayerSectionId, isVisible: boolean) => void;
  /** Says whether the pack that was opened brings a photo of the ground. */
  readonly setHasPhoto: (hasPhoto: boolean) => void;
  /** Shows on `map` what is chosen, now and after each change; returns the stop. */
  readonly follow: (map: Pick<MapAdapter, 'setGroupVisible'>) => () => void;
}

export function createLayerStore(settings: Settings): LayerStore {
  const store = createStore<LayerChoice>()(() => ({ visible: null, hiddenSections: [] }));
  let stored: Visible | null = null;
  let hasPhoto = false;
  /** The planner laid the contours over the photo. */
  let hasContoursOver = false;
  const isPhotoShown = (): boolean => hasPhoto && stored?.imagery !== false;
  const publish = (): void => {
    if (stored === null) return;
    store.setState({
      visible: isPhotoShown() ? { ...stored, contours: hasContoursOver } : { ...stored },
    });
  };
  void Promise.all([settings.get(KEY), settings.get(SECTIONS_KEY)]).then(([groups, sections]) => {
    // A choice that cannot be read shows everything.
    stored = groups.ok ? groups.value : {};
    if (sections.ok) store.setState({ hiddenSections: sections.value });
    publish();
  });
  return {
    store,
    set(group, isVisible) {
      if (stored === null) return;
      if (isPhotoShown() && group === 'contours') {
        hasContoursOver = isVisible;
      } else {
        if (group === 'imagery') hasContoursOver = false;
        stored = { ...stored, [group]: isVisible };
        void settings.set(KEY, stored);
      }
      publish();
    },
    setHasPhoto(has) {
      hasPhoto = has;
      hasContoursOver = false;
      publish();
    },
    setSection(section, isVisible) {
      const { visible, hiddenSections } = store.getState();
      if (visible === null) return;
      const others = hiddenSections.filter((each) => each !== section);
      const next = isVisible ? others : [...others, section];
      store.setState({ hiddenSections: next });
      void settings.set(SECTIONS_KEY, next);
    },
    follow(map) {
      const apply = (): void => {
        const { visible, hiddenSections } = store.getState();
        if (visible === null) return;
        const hidden = new Set<LayerGroupId>(
          hiddenSections.flatMap((section) => LAYER_SECTIONS[section]),
        );
        for (const group of LAYER_GROUP_IDS) {
          map.setGroupVisible(group, visible[group] !== false && !hidden.has(group));
        }
      };
      apply();
      return store.subscribe(apply);
    },
  };
}

const stores = new WeakMap<Settings, LayerStore>();

/** The one store of a window: the panel, the card "View" and the keys switch the same layers. */
export function layersOf(settings: Settings): LayerStore {
  let found = stores.get(settings);
  if (found === undefined) {
    found = createLayerStore(settings);
    stores.set(settings, found);
  }
  return found;
}
