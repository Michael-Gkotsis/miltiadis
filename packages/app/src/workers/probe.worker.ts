/**
 * The probe worker: the measurements of the hardware probe that need a Web Worker (M0 plan 2.4, 4.9,
 * 7.6).
 *
 * @remarks
 * Owns: this worker's one kernel instance and the dispatch of each request to its measurement.
 * Does not own: the messages (`probe-messages.ts`), the longer measurements (`probe/`), the kernel
 * attach (`@miltiadis/terrain/kernels`) or the order of a probe (the window and main, M00-T22).
 * Runs in: Web Worker, started from `app://bundle` on demand only (IMP-22).
 *
 * THREAD: one worker attaches once and keeps its block for life. Several workers over one memory each
 * get their own block, so their requests may overlap.
 */
import './zod-jitless.ts';
import { sha256TsFactory } from '@miltiadis/domain';
import { goldenHolds } from '@miltiadis/sim';
import {
  createSmallestMemory,
  defaultStackPointer,
  instantiateKernels,
  runSelfTest,
  stressStack,
  type KernelInstance,
} from '@miltiadis/terrain/kernels';
import { ProbeRequest, type ProbeReply } from './probe-messages.ts';
import { measureBuffers, reserveMemory } from './probe/buffers.ts';
import { calibrate, runSustained, timeKernelLoop } from './probe/loops.ts';
import { measureRangedRead } from './probe/ranged-read.ts';
import { serve, type Step } from './serve.ts';

/** The seed of the stack probe (M0 plan 4.4 step 5). */
const STACK_SEED = 0x5eed;
/** One hash update of the scaling step: 1 MiB (M0 plan 4.9). */
const SCALING_BYTES = 1024 * 1024;

let kernels: { readonly k: KernelInstance; readonly module: WebAssembly.Module } | undefined;

function canShare(): boolean {
  try {
    return new SharedArrayBuffer(8).byteLength === 8;
  } catch {
    return false;
  }
}

/** SHA-256 in TypeScript over a private buffer for about `ms`; returns the blocks compressed. */
function hashFor(ms: number): number {
  const buffer = new Uint8Array(SCALING_BYTES);
  const hasher = sha256TsFactory.create();
  const end = performance.now() + ms;
  let blocks = 0;
  while (performance.now() < end) {
    hasher.update(buffer);
    blocks += SCALING_BYTES / 64;
  }
  return blocks;
}

async function answer(request: ProbeRequest, step: Step): Promise<ProbeReply> {
  const { kind } = request;
  const failed = (code: string): ProbeReply => ({ kind: 'failed', step: kind, code });
  switch (kind) {
    case 'isolation':
      return { kind, crossOriginIsolated: self.crossOriginIsolated, sharedArrayBuffer: canShare() };
    case 'create-memory':
      // SAFETY: the terrain package types the memory by the members it uses; this is the real one.
      return { kind, memory: createSmallestMemory() as WebAssembly.Memory };
    case 'attach': {
      if (kernels !== undefined) return failed('kernel.attach.twice');
      const { module, memory } = request;
      const attached = instantiateKernels(module, memory);
      if (!attached.ok) return failed(attached.error.code);
      const k = attached.value;
      kernels = { k, module };
      const selfTest = runSelfTest(k, () => performance.now());
      return { kind, workerIndex: k.workerIndex, selfTest };
    }
    case 'golden':
      if (kernels === undefined) return failed('kernel.attach.missing');
      return { kind, ...goldenHolds(kernels.k) };
    case 'stack-stress': {
      if (kernels === undefined) return failed('kernel.attach.missing');
      const { k, module } = kernels;
      const { depth, rounds, privateStack } = request;
      const shared = privateStack
        ? {}
        : { sharedStackPointer: defaultStackPointer(module, k.memory) };
      return { kind, ...stressStack(k, { depth, rounds, seed: STACK_SEED, ...shared }) };
    }
    case 'buffers':
      return { kind, part: await measureBuffers(request.capBytes, step) };
    case 'ranged-read': {
      const read = await measureRangedRead(request);
      return read.ok ? { kind, part: read.value } : failed(read.error);
    }
    case 'scaling-step':
      return { kind, blocks: hashFor(request.ms) };
    case 'reserve':
      return { kind, ok: await reserveMemory(step) };
    case 'calibration':
      return { kind, part: calibrate() };
    case 'loop':
      return { kind, nsPerOp: timeKernelLoop(request.loop, request.ms, request.warmUpMs) };
    case 'sustained':
      return { kind, roundsPerS: runSustained(request.windows, request.windowMs) };
  }
}

serve(self, (request, step) => answer(ProbeRequest.parse(request), step));
