/**
 * Which panel at the left of the map is open, how wide it is and which groups are folded: the setting
 * `ui.sidePanel` (`docs/plans/left-panel.md` section 2).
 *
 * @remarks
 * Owns: the one read of the setting, each change of it and what a drag of the edge means.
 * Does not own: the storage (main, over `shared/api`), what the panels hold or how they look (`../ui`).
 * Runs in: Electron renderer.
 *
 * This is the one writer of the setting. A drag moves by many small steps: each is shown at once, and the
 * last is written when it rests. Every other change is written at once, for the window may close right after it.
 */
import { SettingDefaults, type Settings, type SettingValue } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';

const KEY = 'ui.sidePanel';
const SAVE_AFTER_MS = 300;
/** The most folded groups that are kept; the oldest go first. */
const MOST_FOLDED = 500;

/** The least width, as the schema has it. */
export const LEAST_WIDTH_PX = 280;

export type PanelState = SettingValue<typeof KEY>;
export type PanelId = PanelState['panel'];

export interface PanelStore {
  /** `null` until the setting has been read. */
  readonly store: StoreApi<{ readonly state: PanelState | null }>;
  /** Opens `panel`, or closes it if it is the open one. */
  readonly press: (panel: PanelId) => void;
  /** Opens `panel` and never closes it, for what needs to be seen. */
  readonly show: (panel: PanelId) => void;
  readonly close: () => void;
  /** Closes the panel, or opens the last one again. */
  readonly toggle: () => void;
  /**
   * The edge was moved to `widthPx`, of at most `mostPx`. Less than half of the least width closes the
   * panel, and more opens it again, so that a drag to the edge of the window can be taken back while it lasts.
   */
  readonly drag: (widthPx: number, mostPx: number) => void;
  /** Back to the width of the start. */
  readonly resetWidth: () => void;
  readonly toggleFold: (group: string) => void;
  /** Folds all of these, or opens them. */
  readonly foldAll: (groups: readonly string[], isFolded: boolean) => void;
}

export function createPanelStore(settings: Settings): PanelStore {
  const store = createStore<{ readonly state: PanelState | null }>()(() => ({ state: null }));
  let saving: ReturnType<typeof setTimeout> | undefined;
  void settings.get(KEY).then((stored) => {
    store.setState({ state: stored.ok ? stored.value : SettingDefaults[KEY] });
  });
  /** Nothing can be changed before the setting has been read. */
  const change = (next: (state: PanelState) => Partial<PanelState>, isDrag = false): void => {
    const before = store.getState().state;
    if (before === null) return;
    const state = { ...before, ...next(before) };
    store.setState({ state });
    clearTimeout(saving);
    const save = (): void => void settings.set(KEY, state);
    if (isDrag) saving = setTimeout(save, SAVE_AFTER_MS);
    else save();
  };
  return {
    store,
    press(panel) {
      change((state) => ({ panel, isOpen: !(state.isOpen && state.panel === panel) }));
    },
    show(panel) {
      change(() => ({ panel, isOpen: true }));
    },
    close() {
      change(() => ({ isOpen: false }));
    },
    toggle() {
      change(({ isOpen }) => ({ isOpen: !isOpen }));
    },
    drag(widthPx, mostPx) {
      if (widthPx < LEAST_WIDTH_PX / 2) {
        change(() => ({ isOpen: false }), true);
        return;
      }
      const most = Math.max(LEAST_WIDTH_PX, mostPx);
      const width = Math.round(Math.min(most, Math.max(LEAST_WIDTH_PX, widthPx)));
      change(() => ({ isOpen: true, widthPx: width }), true);
    },
    resetWidth() {
      change(() => ({ widthPx: null }));
    },
    foldAll(groups, isFolded) {
      if (groups.every((each) => store.getState().state?.folded.includes(each) === isFolded))
        return;
      change(({ folded }) => {
        const others = folded.filter((each) => !groups.includes(each));
        return { folded: isFolded ? [...others, ...groups].slice(-MOST_FOLDED) : others };
      });
    },
    toggleFold(group) {
      change(({ folded }) => ({
        folded: folded.includes(group)
          ? folded.filter((each) => each !== group)
          : [...folded, group].slice(-MOST_FOLDED),
      }));
    },
  };
}

const stores = new WeakMap<Settings, PanelStore>();

/**
 * The one store of a window. A page that comes back finds the panel as it was, at once: were the setting read
 * again, the panel would open a moment after the map, and the ground would move aside for it.
 */
export function panelsOf(settings: Settings): PanelStore {
  let found = stores.get(settings);
  if (found === undefined) {
    found = createPanelStore(settings);
    stores.set(settings, found);
  }
  return found;
}
