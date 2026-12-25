/**
 * How strongly slopes, viewsheds and imagery are drawn over the map (M2 plan, T61).
 *
 * @remarks
 * Owns: the one read of the setting `map.strengths` and each change of it.
 * Does not own: the storage (main, over `shared/api`) or drawing by it (`features/toggle-layers`).
 * Runs in: Electron renderer.
 *
 * This is the one writer of the setting. A slider moves by many small steps: each is shown at once, and
 * the last is written when it rests.
 */
import { SettingDefaults, type Settings, type SettingValue } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';

const KEY = 'map.strengths';
const SAVE_AFTER_MS = 300;

/** In percent; a colour of the analysis at 60, and the imagery at 100, is as it was designed. */
export type Strengths = SettingValue<typeof KEY>;

export const LEAST_STRENGTH = 10;

export interface StrengthStore {
  readonly store: StoreApi<Strengths>;
  readonly set: (of: keyof Strengths, percent: number) => void;
}

const stores = new WeakMap<Settings, StrengthStore>();

function create(settings: Settings): StrengthStore {
  const store = createStore<Strengths>()(() => SettingDefaults[KEY]);
  let saving: ReturnType<typeof setTimeout> | undefined;
  void settings.get(KEY).then((stored) => {
    if (stored.ok && saving === undefined) store.setState(stored.value);
  });
  return {
    store,
    set(of, percent) {
      store.setState({ [of]: percent });
      clearTimeout(saving);
      saving = setTimeout(() => {
        void settings.set(KEY, store.getState());
      }, SAVE_AFTER_MS);
    },
  };
}

/** The one store over `settings`, made at the first call. */
export function strengthsOf(settings: Settings): StrengthStore {
  let found = stores.get(settings);
  if (found === undefined) {
    found = create(settings);
    stores.set(settings, found);
  }
  return found;
}
