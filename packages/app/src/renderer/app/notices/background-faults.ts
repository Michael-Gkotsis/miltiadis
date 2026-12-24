/**
 * Whether the window has been told that something in the background failed, and still shows it
 * (STD-ERR-02, STD-REACT-04).
 *
 * @remarks
 * Owns: the one subscription to main's `diagnostics:fault` and the person's dismissal of it.
 * Does not own: which faults are serious or that the window is told once (main,
 * `main/diagnostics/fault-notice.ts`), or the message (`background-fault.tsx`).
 * Runs in: Electron renderer. Made before the first render, so no event is sent to a page that does
 * not yet listen.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Api } from '@/shared/api/index.ts';

export interface BackgroundFaults {
  readonly store: StoreApi<{ readonly isShown: boolean }>;
  readonly dismiss: () => void;
}

/** Listens to main from now on, for as long as the application runs. */
export function createBackgroundFaults(
  diagnostics: Pick<Api['diagnostics'], 'subscribeFaults'>,
): BackgroundFaults {
  const store = createStore<{ readonly isShown: boolean }>()(() => ({ isShown: false }));
  diagnostics.subscribeFaults(() => {
    store.setState({ isShown: true });
  });
  return {
    store,
    dismiss() {
      store.setState({ isShown: false });
    },
  };
}
