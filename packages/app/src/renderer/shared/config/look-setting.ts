/**
 * The look of the application: day, dark or night (ADR-0084).
 *
 * @remarks
 * Owns: the one read of the setting `ui.look` and following its changes.
 * Does not own: the storage (main, over `shared/api`), the colours (`shared/ui`), or putting the look on
 * the page (`app/follow-look.ts`) and the map (`app/map-host/create-map.ts`).
 * Runs in: Electron renderer.
 *
 * As in `map-settings.ts` a value is never set here ahead of main: `set` writes, and `settings:changed`
 * brings the value back.
 */
import type { Settings, SettingValue } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';

const KEY = 'ui.look';

export type LookId = SettingValue<typeof KEY>;

export interface LookSetting {
  /** Dark until the stored look has been read. */
  readonly store: StoreApi<{ readonly look: LookId }>;
  readonly set: (look: LookId) => void;
}

const stores = new WeakMap<Settings, LookSetting>();

function create(settings: Settings): LookSetting {
  const store = createStore<{ look: LookId }>()(() => ({ look: 'dark' }));
  const read = async (): Promise<void> => {
    const stored = await settings.get(KEY);
    if (stored.ok) store.setState({ look: stored.value });
  };
  settings.subscribe((key) => {
    if (key === KEY) void read();
  });
  void read();
  return {
    store,
    set(look) {
      void settings.set(KEY, look);
    },
  };
}

/** The one store over `settings`, made at the first call. */
export function lookSettingOf(settings: Settings): LookSetting {
  let found = stores.get(settings);
  if (found === undefined) {
    found = create(settings);
    stores.set(settings, found);
  }
  return found;
}
