import type { LookSetting } from '@/shared/config/index.ts';

/**
 * Keeps `root` in the chosen look (ADR-0084), now and after each change: the tokens hang on this
 * attribute (`styles/tokens.css`). The map follows the look by itself (`map-host/create-map.ts`).
 * Returns the stop.
 */
export function followLook(
  { store }: LookSetting,
  root: { readonly dataset: DOMStringMap },
): () => void {
  const apply = (): void => {
    root.dataset['theme'] = store.getState().look;
  };
  apply();
  return store.subscribe(apply);
}
