/**
 * The exact operation counts of the three M0 kernels on the fixed inputs of the self-test (M0 plan
 * 5.1, 5.6; PERF-MSR-03): SHA-256 blocks, checksum words and stack-probe reads, as the Wasm kernels
 * count them. Each case also asserts the kernel's output.
 */
import { toHex } from '@miltiadis/domain';
import { createWasmHasherFactory } from '@miltiadis/sim';
import {
  checksumU16Ts,
  SPIKE_LAYOUT,
  TEST_WORDS,
  type KernelInstance,
} from '@miltiadis/terrain/kernels';
import type { CounterCase } from '../registry.ts';
import { attachKernels, PATTERN_SHA256, shaPattern } from './kernels.ts';

/** The stack probe of the self-test (M0 plan 4.4 step 5). */
const STACK_DEPTH = 24;
const STACK_SEED = 0x5eed;

interface State {
  readonly kernels: KernelInstance;
  readonly input: Uint8Array;
  digest: string;
}

type Counter = keyof typeof SPIKE_LAYOUT.counters;

function counterCase(
  id: string,
  counter: Counter,
  unit: 'blocks' | 'words',
  kernel: (state: State) => number,
  expectedChecksum: string | null = null,
): CounterCase<State> {
  return {
    kind: 'counter',
    id,
    budgetIds: [id],
    runtime: 'node',
    kernelSet: 'wasm',
    unit,
    expectedChecksum,
    async setup() {
      // A new instance, so its counters start at zero.
      return { kernels: await attachKernels(), input: shaPattern(), digest: '' };
    },
    run: kernel,
    ...(expectedChecksum === null ? {} : { checksum: (state: State) => state.digest }),
    counters: ({ kernels }) => ({
      [counter]: kernels.counters[SPIKE_LAYOUT.counters[counter]] ?? 0,
    }),
  };
}

export const counterCases = [
  counterCase(
    'hash.sha256-64k.blocks',
    'sha256Blocks',
    'blocks',
    (state) => {
      const hasher = createWasmHasherFactory(state.kernels).create();
      const digest = hasher.update(state.input).digest();
      state.digest = toHex(digest);
      return digest[0] ?? 0;
    },
    PATTERN_SHA256,
  ),
  counterCase('kernel.checksum-u16.words', 'checksumWords', 'words', ({ kernels }) => {
    const { exports, ctx, memory } = kernels;
    const found = exports.tk_checksum_u16(ctx, TEST_WORDS.offset, TEST_WORDS.count) >>> 0;
    const words = new Uint16Array(memory.buffer, TEST_WORDS.offset, TEST_WORDS.count);
    if (found !== checksumU16Ts(words)) throw new Error('bench: the checksum kernel is wrong');
    return found;
  }),
  counterCase('kernel.stack-probe.reads', 'stackProbeReads', 'words', ({ kernels }) => {
    const changed = kernels.exports.tk_stack_probe(kernels.ctx, STACK_DEPTH, STACK_SEED) >>> 0;
    if (changed !== 0) throw new Error('bench: the stack probe found changed words');
    return changed;
  }),
];
