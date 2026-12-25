/**
 * The kernels of one worker, whatever happens to the module: WebAssembly while it works, TypeScript when it
 * cannot start, fails its self-test or traps three times (M2 plan 4.17; IMP-01).
 *
 * @remarks
 * Owns: `attachKernels` and the change from one set to the other.
 * Does not own: the sets (`kernel-set.ts`, `ts/kernel-set.ts`); writing the diagnostics record and the
 * capture file, and telling the person (the host, through `onFault`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 *
 * THREAD: which set is in use stands in the header of the shared memory, and so do the traps of all workers:
 * they change together, at their next call.
 *
 * DETERMINISM: both sets give the same bytes, so a change in the middle of a job does not show.
 */
import { ok, type Result } from '@miltiadis/domain';
import { COUNTERS, HEADER, PARTS } from '@miltiadis/domain/layout';
import { i32At, stackTop } from '../memory/views.ts';
import { captureCall, type KernelCapture } from './capture.ts';
import { wasmKernelSet, type KernelName, type KernelSet } from './kernel-set.ts';
import {
  claimWorkerBlock,
  instantiateKernels,
  type KernelAttachError,
  type KernelInstance,
  type WorkerBlock,
} from './load.ts';
import { runSelfTest, type SelfTestResult } from './self-test.ts';
import { tsKernelSet } from './ts/kernel-set.ts';
import type { WasmMemory, WasmModule } from './wasm-types.ts';

/** Traps of all workers together after which the session goes on with TypeScript. */
const MAX_TRAPS = 3;
/** The fourth word of `poolControl` counts them. */
const TRAPS = 3;

/** Something that made a worker use TypeScript. */
export type KernelFault =
  | { readonly code: 'kernel.attach'; readonly error: KernelAttachError }
  | { readonly code: 'kernel.selftest'; readonly step: SelfTestResult['failedStep'] }
  | {
      readonly code: 'kernel.trap';
      readonly kernel: KernelName;
      /** Whether the whole session changed to TypeScript with it. */
      readonly isSwitched: boolean;
      /** The call with its right result; only when captures are on. */
      readonly capture: KernelCapture | undefined;
    };

/** The kernels of one worker. */
export interface WorkerKernels extends WorkerBlock {
  /** Calls the set that is in use; its `id` says which one that is now. */
  readonly set: KernelSet;
}

/** How a worker attaches. */
export interface AttachOptions {
  /** The compiled module; without it the worker uses TypeScript. */
  readonly module?: WasmModule;
  readonly onFault?: (fault: KernelFault) => void;
  /** Whether a call that traps is captured. A capture holds terrain data. */
  readonly captures?: boolean;
  /** SHA-256 of the module, for captures. */
  readonly moduleSha256?: Uint8Array;
}

/**
 * Attaches the calling thread to `memory`. Call it once per thread.
 *
 * @remarks
 * It fails only when `memory` is of another layout or has no block left.
 */
export function attachKernels(
  memory: WasmMemory,
  options: AttachOptions = {},
): Result<WorkerKernels, KernelAttachError> {
  const { module, onFault, captures = false, moduleSha256 } = options;
  const inUse = i32At(memory, PARTS.header.offset + HEADER.kernelSet, 1);
  const traps = i32At(memory, PARTS.poolControl.offset, PARTS.poolControl.count);
  const useTypeScript = (): void => {
    Atomics.store(inUse, 0, 1);
  };

  let instance: KernelInstance | undefined;
  if (module === undefined) useTypeScript();
  if (module !== undefined && Atomics.load(inUse, 0) === 0) {
    const attached = instantiateKernels(module, memory);
    if (attached.ok) {
      instance = attached.value;
      const { failedStep } = runSelfTest(instance);
      if (failedStep !== null) {
        useTypeScript();
        onFault?.({ code: 'kernel.selftest', step: failedStep });
      }
    } else {
      if (attached.error.code === 'kernel.attach.no-slot') return attached;
      useTypeScript();
      onFault?.({ code: 'kernel.attach', error: attached.error });
    }
  }
  const claimed = instance === undefined ? claimWorkerBlock(memory) : ok(instance);
  if (!claimed.ok) return claimed;
  const { workerIndex, ctx, counters } = claimed.value;

  const ts = tsKernelSet(memory);
  const wasm = instance === undefined ? undefined : wasmKernelSet(instance);
  const call =
    (kernel: KernelName) =>
    (context: number, params: number): number => {
      counters[COUNTERS.kernelCalls] = (counters[COUNTERS.kernelCalls] ?? 0) + 1;
      if (wasm === undefined || Atomics.load(inUse, 0) !== 0) return ts[kernel](context, params);
      try {
        return wasm[kernel](context, params);
      } catch {
        // The module left its stack where it trapped.
        if (instance !== undefined) instance.exports.__stack_pointer.value = stackTop(workerIndex);
        const isSwitched = Atomics.add(traps, TRAPS, 1) + 1 >= MAX_TRAPS;
        if (isSwitched) useTypeScript();
        // Whatever the trapped call wrote, this one writes again.
        const status = ts[kernel](context, params);
        const capture = captures
          ? captureCall(memory, kernel, params, status, moduleSha256)
          : undefined;
        onFault?.({ code: 'kernel.trap', kernel, isSwitched, capture });
        return status;
      }
    };
  const set: KernelSet = {
    get id() {
      return wasm === undefined || Atomics.load(inUse, 0) !== 0 ? 'ts' : 'wasm';
    },
    abiVersion: ts.abiVersion,
    tileDecode: call('tileDecode'),
    tileFilter: call('tileFilter'),
    pyramidReduce: call('pyramidReduce'),
    tileUpsample: call('tileUpsample'),
    losBatch: call('losBatch'),
    losProfile: call('losProfile'),
    windowBuild: call('windowBuild'),
    viewshedR2: call('viewshedR2'),
    viewshedR3: call('viewshedR3'),
    classify: call('classify'),
    slope: call('slope'),
    profile: call('profile'),
    samplePoints: call('samplePoints'),
    exposure: call('exposure'),
  };
  return ok({ workerIndex, ctx, counters, memory, set });
}
