/**
 * The settings of the keys: `keys.own`, `keys.singleLetters` and `keys.onButtons` (ADR-0087).
 *
 * @remarks
 * Owns: the one read of these settings, following their changes into the keymap of the window, and
 * writing them.
 * Does not own: the keymap (`shared/lib/keys/keymap.ts`), its rules (`shared/lib/keys/shortcuts.ts`) or the
 * storage (main, over `shared/api`).
 * Runs in: Electron renderer.
 *
 * A value is never set here ahead of main: a setter writes, and `settings:changed` brings it back.
 */
import { SettingDefaults, type Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { setKeymap, type OwnKeys } from '../lib/index.ts';

interface KeySettings {
  readonly own: OwnKeys;
  readonly hasLetters: boolean;
  readonly isOnButtons: boolean;
}

export interface KeymapSettings {
  readonly store: StoreApi<KeySettings>;
  readonly setOwn: (own: OwnKeys) => void;
  readonly setLetters: (hasLetters: boolean) => void;
  readonly setOnButtons: (isOnButtons: boolean) => void;
}

const stores = new WeakMap<Settings, KeymapSettings>();

function create(settings: Settings): KeymapSettings {
  const store = createStore<KeySettings>()(() => ({
    own: SettingDefaults['keys.own'],
    hasLetters: SettingDefaults['keys.singleLetters'],
    isOnButtons: SettingDefaults['keys.onButtons'],
  }));
  store.subscribe(setKeymap);
  const readOwn = async (): Promise<void> => {
    const stored = await settings.get('keys.own');
    if (stored.ok) store.setState({ own: stored.value });
  };
  const readLetters = async (): Promise<void> => {
    const stored = await settings.get('keys.singleLetters');
    if (stored.ok) store.setState({ hasLetters: stored.value });
  };
  const readOnButtons = async (): Promise<void> => {
    const stored = await settings.get('keys.onButtons');
    if (stored.ok) store.setState({ isOnButtons: stored.value });
  };
  settings.subscribe((key) => {
    if (key === 'keys.own') void readOwn();
    if (key === 'keys.singleLetters') void readLetters();
    if (key === 'keys.onButtons') void readOnButtons();
  });
  void readOwn();
  void readLetters();
  void readOnButtons();
  return {
    store,
    setOwn(own) {
      void settings.set('keys.own', { ...own });
    },
    setLetters(hasLetters) {
      void settings.set('keys.singleLetters', hasLetters);
    },
    setOnButtons(isOnButtons) {
      void settings.set('keys.onButtons', isOnButtons);
    },
  };
}

/** The one store over `settings`, made at the first call. */
export function keymapSettingsOf(settings: Settings): KeymapSettings {
  let found = stores.get(settings);
  if (found === undefined) {
    found = create(settings);
    stores.set(settings, found);
  }
  return found;
}

/**
 * Puts `data-keys="off"` on `root` while buttons show no keys; the style of the button reads it. Returns
 * a function that stops it.
 */
export function followKeysOnButtons(settings: Settings, root: HTMLElement): () => void {
  const { store } = keymapSettingsOf(settings);
  const show = ({ isOnButtons }: KeySettings): void => {
    root.dataset['keys'] = isOnButtons ? 'on' : 'off';
  };
  show(store.getState());
  return store.subscribe(show);
}
