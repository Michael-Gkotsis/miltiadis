/**
 * The kernel self-test, run in every thread after it attaches (M0 plan 4.4 step 5, 4.2; the seed of
 * IMP-01), the stack stress of spike S-08, and the TypeScript reference of the self-test checksum.
 *
 * @remarks
 * Owns: `runSelfTest`, which checks known answers of the attached instance on this thread's own block; the
 * test inputs `fillTestWords` and `fillShaPattern`; `stressStack`, many rounds of the stack probe with the
 * canary read after each (WASM-13); and `checksumU16Ts`, the TypeScript twin of `tk_core::checksum_u16`.
 * Does not own: the attach (`load.ts`); the cases of the tile kernels (`self-test-tiles.ts`); the SHA-256
 * padding (`createSha256` in `domain`); what the caller does on a failure (log `kernel.selftest` and use the
 * TypeScript implementations).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 *
 * DETERMINISM: integer-only. `checksumU16Ts` multiplies with `imul` (exact modulo 2^32) and ends in
 * `>>> 0`, the same bits as the Rust `wrapping_mul`. Parity: `checksum.parity.test.ts`.
 *
 * @see docs/plans/M00-foundations.md sections 4.2, 4.4 and 10.3
 * @see ADR-0027 for Rust kernels with TypeScript references
 */
import { InvariantError, createSha256, imul, toHex, type CompressFn } from '@miltiadis/domain';
import { COUNTERS, SIZES, WORKER_CONTEXT } from '@miltiadis/domain/layout';
import { canaryOffset, scratchOffset, stackTop, u16At, u32At, u8At } from '../memory/views.ts';
import { STATUS } from './abi.generated.ts';
import { wasmKernelSet } from './kernel-set.ts';
import type { KernelInstance } from './load.ts';
import { tilesPass } from './self-test-tiles.ts';

/** The checksum of no words, the FNV offset basis. */
const CHECKSUM_SEED = 0x811c9dc5;
/** The 32-bit golden ratio, odd. */
const CHECKSUM_MULTIPLIER = 0x9e3779b1;

/**
 * The self-test checksum of plan 4.2: `h = 0x811C9DC5`; for each word `w`,
 * `h = (h ^ w) * 0x9E3779B1 mod 2^32`, then `h ^= h >>> 15`. Returns an unsigned 32-bit value.
 *
 * Cost: O(n), one multiply per word, no allocation.
 */
export function checksumU16Ts(words: Uint16Array): number {
  let h = CHECKSUM_SEED;
  for (const w of words) {
    h = imul(h ^ w, CHECKSUM_MULTIPLIER);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

/** Fills `words` with the test words of plan 10.3: word `i` is `(i x 40,503 + 12,345) mod 65,536`. */
export function fillTestWords(words: Uint16Array): Uint16Array {
  // `imul` wraps modulo 2^32 and the mask keeps the low 16 bits: the same as mod 65,536.
  for (let i = 0; i < words.length; i += 1) words[i] = (imul(i, 40_503) + 12_345) & 0xffff;
  return words;
}

/** Fills `bytes` with the SHA-256 input of plan 10.3: byte `j` is `(j x 167 + 13) mod 256`. */
export function fillShaPattern(bytes: Uint8Array): Uint8Array {
  for (let j = 0; j < bytes.length; j += 1) bytes[j] = (imul(j, 167) + 13) & 0xff;
  return bytes;
}

/** Known answers of the self-test (plan 4.4 step 5, 10.3). */
const EXPECTED = {
  /** `checksum_u16` of the first 4,096 test words. */
  checksumWords: 4096,
  checksum: 0xf5095794,
  /** SHA-256 of the 65,536-byte pattern, in 1,025 compressed blocks (1,024 and one of padding). */
  patternSha256: '89ec97368e6d3fea139cf48bc9a1609aa22496526f0c54773c8bb9a402654b37',
  patternBytes: 65_536,
  patternBlocks: 1025,
  /** `tk_stack_probe(ctx, 24, 0x5EED)` finds no changed word. */
  stackDepth: 24,
  stackSeed: 0x5eed,
} as const;

/** The outcome of `runSelfTest`. */
export interface SelfTestResult {
  /** Whether every step passed. */
  readonly ok: boolean;
  /** The first step that failed, or null. */
  readonly failedStep: 'checksum' | 'sha256' | 'tiles' | 'stack' | 'canary' | null;
  /** Milliseconds the test took by the caller's clock; 0 when no clock was given. */
  readonly ms: number;
}

/** Whether the last call of the instance left status 0 in `lastError`. */
function lastCallOk(k: KernelInstance): boolean {
  const lastError = u32At(k.memory, k.ctx + WORKER_CONTEXT.lastError, 1)[0];
  return lastError === STATUS.ok;
}

/**
 * A compression function over `sk_sha256_compress` for the self-test: blocks that already lie in
 * the shared memory (the pattern) are compressed where they are, others are copied into the scratch
 * arena; the state is kept at the start of the scratch arena.
 */
function kernelCompress(k: KernelInstance): CompressFn {
  const scratch = scratchOffset(k.workerIndex);
  const blocks = u8At(k.memory, scratch + 64, 1023 * 64);
  const state = u32At(k.memory, scratch, 8);
  return (words, data, offset, nBlocks) => {
    state.set(words);
    let done = 0;
    while (done < nBlocks) {
      const n = nBlocks - done < 1023 ? nBlocks - done : 1023;
      const start = offset + done * 64;
      let at = scratch + 64;
      if (data.buffer === k.memory.buffer) at = data.byteOffset + start;
      else blocks.set(data.subarray(start, start + n * 64));
      if (k.exports.sk_sha256_compress(k.ctx, scratch, at, n) >>> 0 !== STATUS.ok) {
        throw new InvariantError('kernel.selftest.status');
      }
      done += n;
    }
    words.set(state);
  };
}

/** Whether the 4 KiB canary at the bottom of the instance's stack still holds `0xA5` everywhere. */
export function canaryIntact(k: KernelInstance): boolean {
  const canary = u8At(k.memory, canaryOffset(k.workerIndex), SIZES.canaryBytes);
  return canary.every((b) => b === SIZES.canaryByte);
}

/** Runs `step`; a trap or a thrown error counts as a failure. */
function passes(step: () => boolean): boolean {
  try {
    return step();
  } catch {
    return false;
  }
}

/**
 * Runs the self-test of plan 4.4 step 5 on an attached instance: the checksum of the first 4,096
 * test words, the SHA-256 of the 65,536-byte pattern (and 1,025 blocks on counter 0), the tile kernels, the stack
 * probe at depth 24 on the private stack, and the canary.
 *
 * @param k - The instance this thread attached.
 * @param now - The caller's clock in milliseconds, for `ms`. Not in plan 7.2: an engine reads no
 *   clock itself (SIM-DET-02), so the host passes one in.
 */
export function runSelfTest(k: KernelInstance, now?: () => number): SelfTestResult {
  const started = now?.() ?? 0;
  const finish = (failedStep: SelfTestResult['failedStep']): SelfTestResult => ({
    ok: failedStep === null,
    failedStep,
    ms: (now?.() ?? 0) - started,
  });
  const x = k.exports;
  // The inputs go behind the 64 KiB that `kernelCompress` uses.
  const input = scratchOffset(k.workerIndex) + 0x1_0000;

  const checksum = passes(() => {
    fillTestWords(u16At(k.memory, input, EXPECTED.checksumWords));
    const found = x.tk_checksum_u16(k.ctx, input, EXPECTED.checksumWords) >>> 0;
    return found === EXPECTED.checksum && lastCallOk(k);
  });
  if (!checksum) return finish('checksum');

  const sha = passes(() => {
    const before = k.counters[COUNTERS.sha256Blocks] ?? 0;
    const pattern = fillShaPattern(u8At(k.memory, input, EXPECTED.patternBytes));
    const digest = toHex(createSha256(kernelCompress(k)).update(pattern).digest());
    const blocks = ((k.counters[COUNTERS.sha256Blocks] ?? 0) - before) >>> 0;
    return digest === EXPECTED.patternSha256 && blocks === EXPECTED.patternBlocks;
  });
  if (!sha) return finish('sha256');

  if (!passes(() => tilesPass(wasmKernelSet(k), k))) return finish('tiles');

  const stack = passes(
    () =>
      x.tk_stack_probe(k.ctx, EXPECTED.stackDepth, EXPECTED.stackSeed) >>> 0 === 0 && lastCallOk(k),
  );
  if (!stack) return finish('stack');

  if (!canaryIntact(k)) return finish('canary');
  return finish(null);
}

/** What `stressStack` runs. */
export interface StackStressJob {
  /** Calls of `tk_stack_probe`, each with the seed XORed with its round. */
  readonly rounds: number;
  /** Levels of recursion in each call, 8 KiB of stack each. */
  readonly depth: number;
  readonly seed: number;
  /**
   * The fault that private stacks prevent, for a control run: the module's default stack, from
   * `defaultStackPointer`, which every thread that passes it then shares. Absent for the own stack.
   */
  readonly sharedStackPointer?: number;
}

/** What `stressStack` found. */
export interface StackStressResult {
  /** Words that changed under a call; 0 on a private stack. */
  readonly mismatches: number;
  /** The canary held after every call. */
  readonly canaryIntact: boolean;
  /** Every call left status 0 in `lastError`. */
  readonly statusOk: boolean;
  /** A call trapped, which ended the run. */
  readonly trapped: boolean;
}

/**
 * Calls the stack probe `rounds` times on this thread and checks `lastError` and the canary after each
 * call (spike S-08). The instance is back on its own stack when this returns.
 */
export function stressStack(k: KernelInstance, job: StackStressJob): StackStressResult {
  const lastError = u32At(k.memory, k.ctx + WORKER_CONTEXT.lastError, 1);
  let mismatches = 0;
  let canary = true;
  let statusOk = true;
  let trapped = false;
  k.exports.__stack_pointer.value = job.sharedStackPointer ?? stackTop(k.workerIndex);
  try {
    for (let round = 0; round < job.rounds; round += 1) {
      mismatches += k.exports.tk_stack_probe(k.ctx, job.depth, (job.seed ^ round) >>> 0) >>> 0;
      statusOk &&= lastError[0] === STATUS.ok;
      canary &&= canaryIntact(k);
    }
  } catch {
    trapped = true;
  }
  k.exports.__stack_pointer.value = stackTop(k.workerIndex);
  return { mismatches, canaryIntact: canary, statusOk, trapped };
}
