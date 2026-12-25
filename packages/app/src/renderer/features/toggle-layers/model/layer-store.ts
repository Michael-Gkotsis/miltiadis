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

export interface LayerChoice {
  /** `null` until the stored choices have been read; a group it does not name is shown. */
  readonly visible: Partial<Record<LayerGroupId, boolean>> | null;
  readonly hiddenSections: readonly LayerSectionId[];
}

export interface LayerStore {
  readonly store: StoreApi<LayerChoice>;
  readonly set: (group: LayerGroupId, isVisible: boolean) => void;
  /** Hides a section, or shows of it what was shown before. */
  readonly setSection: (section: LayerSectionId, isVisible: boolean) => void;
  /** Shows on `map` what is chosen, now and after each change; returns the stop. */
  readonly follow: (map: Pick<MapAdapter, 'setGroupVisible'>) => () => void;
}

export function createLayerStore(settings: Settings): LayerStore {
  const store = createStore<LayerChoice>()(() => ({ visible: null, hiddenSections: [] }));
  void Promise.all([settings.get(KEY), settings.get(SECTIONS_KEY)]).then(([groups, sections]) => {
    // A choice that cannot be read shows everything.
    store.setState({
      visible: groups.ok ? groups.value : {},
      hiddenSections: sections.ok ? sections.value : [],
    });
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
