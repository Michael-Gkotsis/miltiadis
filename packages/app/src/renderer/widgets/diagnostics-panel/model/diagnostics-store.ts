/**
 * The store of the About and diagnostics dialog: whether it is open, the probe and the kernel
 * self-test (M0 plan 6, 8; STD-REACT-04).
 *
 * @remarks
 * Owns: `createDiagnostics`. The store lives outside the dialog, so a probe goes on while the dialog is
 * closed and is shown again when it opens.
 * Does not own: the states of a probe (`probe-state.ts`) or running anything (`../lib/`).
 * Runs in: Electron renderer. It is in the entry chunk, so it imports nothing of the probe.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import { IDLE, transition, type ProbeEvent, type ProbeState } from './probe-state.ts';

/** What the dialog reads. */
export interface DiagnosticsState {
  readonly isOpen: boolean;
  readonly probe: ProbeState;
  /** The self-test of the kernel module, run once. */
  readonly kernels: 'unknown' | 'checking' | 'pass' | 'fail';
}

/** The store and what can be done to it. */
export interface Diagnostics {
  readonly store: StoreApi<DiagnosticsState>;
  readonly open: () => void;
  readonly close: () => void;
  /** A number that no earlier run had. */
  readonly nextRun: () => number;
  readonly send: (event: ProbeEvent) => void;
  /** Runs `selfTest` unless it has run or runs; `false` and a rejection are both a failure. */
  readonly checkKernels: (selfTest: () => Promise<boolean>) => void;
}

/** Makes the one store of the application. */
export function createDiagnostics(): Diagnostics {
  const store = createStore<DiagnosticsState>()(() => ({
    isOpen: false,
    probe: IDLE,
    kernels: 'unknown',
  }));
  let runs = 0;
  return {
    store,
    open() {
      store.setState({ isOpen: true });
    },
    close() {
      store.setState({ isOpen: false });
    },
    nextRun: () => (runs += 1),
    send(event) {
      store.setState((state) => ({ probe: transition(state.probe, event) }));
    },
    checkKernels(selfTest) {
      if (store.getState().kernels !== 'unknown') return;
      store.setState({ kernels: 'checking' });
      const settle = (isRight: boolean): void => {
        store.setState({ kernels: isRight ? 'pass' : 'fail' });
      };
      selfTest().then(settle, () => {
        settle(false);
      });
    },
  };
}
