/**
 * The setting that shows the performance overlay, `dev.overlay.visible` (M0 plan 3.6, 8; STD-REACT-04).
 *
 * @remarks
 * Owns: the one read of the stored value and following its changes, for every part that shows or
 * writes it: the shortcut, the dialog's switch and the overlay's close button.
 * Does not own: the storage (main, over `shared/api`).
 * Runs in: Electron renderer.
 *
 * The value is never set here ahead of main: `set` writes, and `settings:changed` brings it back.
 */
import type { Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';

const KEY = 'dev.overlay.visible';

export interface OverlaySetting {
  /** `isShown` is `null` until the stored value has been read. */
  readonly store: StoreApi<{ readonly isShown: boolean | null }>;
  readonly set: (isShown: boolean) => void;
  /** Does nothing before the stored value has been read. */
  readonly toggle: () => void;
}

/** Reads the setting once and follows it from then on. */
export function createOverlaySetting(settings: Settings): OverlaySetting {
  const store = createStore<{ readonly isShown: boolean | null }>()(() => ({ isShown: null }));
  const read = async (): Promise<void> => {
    const stored = await settings.get(KEY);
    if (stored.ok) store.setState({ isShown: stored.value });
  };
  settings.subscribe((key) => {
    if (key === KEY) void read();
  });
  void read();
  const set = (isShown: boolean): void => {
    void settings.set(KEY, isShown);
  };
  return {
    store,
    set,
    toggle() {
      const { isShown } = store.getState();
      if (isShown !== null) set(!isShown);
    },
  };
}
