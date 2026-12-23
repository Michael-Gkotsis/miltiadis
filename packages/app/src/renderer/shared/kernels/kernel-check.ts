/**
 * The one kernel self-test of a start and what it came to, for the dialog's and the overlay's
 * "Kernels" rows (M0 plan 4.4, 8).
 *
 * @remarks
 * Owns: running the self-test once, when it is first asked for, and reporting a failure.
 * Does not own: the test itself (`kernel-self-test.ts`, loaded on first use) or showing its result.
 * Runs in: Electron renderer. It is in the entry chunk, so it imports nothing of the worker.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { OnFault } from './probe-worker.ts';

export type KernelStatus = 'unknown' | 'checking' | 'pass' | 'fail';

/** The store and the one thing to ask of it. */
export interface KernelCheck {
  readonly store: StoreApi<{ readonly status: KernelStatus }>;
  /** Runs the self-test unless it has run or runs. */
  readonly ensure: () => void;
}

/** What the check is given. */
export interface KernelCheckDeps {
  readonly onError: (source: string, error: unknown) => void;
  /** What the worker reported. */
  readonly onFault: OnFault;
}

/** Makes the one check of the application; nothing runs until `ensure`. */
export function createKernelCheck({ onError, onFault }: KernelCheckDeps): KernelCheck {
  const store = createStore<{ readonly status: KernelStatus }>()(() => ({ status: 'unknown' }));
  const run = async (): Promise<void> => {
    let isRight = false;
    try {
      const { kernelSelfTest } = await import('./kernel-self-test.ts');
      isRight = await kernelSelfTest(onFault);
      if (!isRight) onError('kernel-selftest', new Error('kernel.selftest'));
    } catch (error) {
      onError('kernel-selftest', error);
    }
    store.setState({ status: isRight ? 'pass' : 'fail' });
  };
  return {
    store,
    ensure() {
      if (store.getState().status !== 'unknown') return;
      store.setState({ status: 'checking' });
      void run();
    },
  };
}
