/**
 * The one WebGPU probe of a start and what it came to (M0 plan 2.7, 4.10).
 *
 * @remarks
 * Owns: running the probe once, in idle time when asked so, keeping its answer for the overlay's
 * "WebGPU" row and the hardware profile, and reporting it.
 * Does not own: the worker's run and its time limit (`ask-gpu.ts`), when the first map frame is
 * (`app/map-host`) or the log (`app/report.ts`).
 * Runs in: Electron renderer. It is in the entry chunk, so it imports nothing of the worker.
 */
import type { HardwareProfile } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { WorkerClientOptions } from '../worker-client/index.ts';
import type { GpuAnswer } from './ask-gpu.ts';

/** Idle time may not come while the map is being moved; the probe then runs after this long. */
const IDLE_WAIT_MS = 2000;

type OnFault = NonNullable<WorkerClientOptions['onFault']>;

/** The store and the two ways to ask for the probe. */
export interface GpuCheck {
  /** `result` is `null` until the probe has answered. */
  readonly store: StoreApi<{ readonly result: HardwareProfile['webgpu'] | null }>;
  /** Probes unless that has been asked for, and resolves with the one answer of this start. */
  readonly ensure: () => Promise<HardwareProfile['webgpu']>;
  /** Calls `ensure` in the next idle time. */
  readonly ensureWhenIdle: () => void;
}

/** What the check is given. */
export interface GpuCheckDeps {
  readonly onResult: (result: HardwareProfile['webgpu']) => void;
  readonly onError: (source: string, error: unknown) => void;
  /** What the worker reported. */
  readonly onFault: OnFault;
  /** Runs the worker; a test passes its own. */
  readonly ask?: (onFault: OnFault) => Promise<GpuAnswer>;
}

const askLazily = async (onFault: OnFault): Promise<GpuAnswer> =>
  (await import('./ask-gpu.ts')).askGpuWorker(onFault);

/** Makes the one check of the application; nothing runs until it is asked for. */
export function createGpuCheck(deps: GpuCheckDeps): GpuCheck {
  const { onResult, onError, onFault, ask = askLazily } = deps;
  const store = createStore<{ readonly result: HardwareProfile['webgpu'] | null }>()(() => ({
    result: null,
  }));
  const run = async (): Promise<HardwareProfile['webgpu']> => {
    let result: HardwareProfile['webgpu'];
    try {
      ({ result } = await ask(onFault));
    } catch (error) {
      onError('gpu-probe', error);
      result = {
        status: 'unavailable',
        reason: 'device-failed',
        detail: 'the probe did not start',
      };
    }
    store.setState({ result });
    onResult(result);
    return result;
  };
  let asked: Promise<HardwareProfile['webgpu']> | undefined;
  const ensure = (): Promise<HardwareProfile['webgpu']> => (asked ??= run());
  return {
    store,
    ensure,
    ensureWhenIdle() {
      requestIdleCallback(() => void ensure(), { timeout: IDLE_WAIT_MS });
    },
  };
}
