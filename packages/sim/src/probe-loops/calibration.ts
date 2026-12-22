/**
 * The two calibration loops: arithmetic alone, and memory that no cache holds (M0 plan 4.8; R2
 * PERF-MSR-02).
 *
 * @remarks
 * Owns: the multiply-xor chain and the strided walk over 64 MiB.
 * Does not own: their timing (200 ms after a warm-up of 50 ms) or the scaling of a benchmark.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: 32-bit integer operations only.
 */
import { imul } from '@miltiadis/domain';
import { seededWords, type ProbeLoop } from './loop.ts';

const STEPS = 1_048_576;
/** 64 MiB of 32-bit words, far more than a cache of the target machine holds. */
const WORDS = 16_777_216;
/** Odd, so the walk meets every word before it repeats one; about 16 KiB, so a new page nearly each step. */
const STRIDE = 4099;

/** One operation is one multiply and one xor; each needs the result of the one before. */
export function createArithmetic(): ProbeLoop {
  return {
    opsPerRun: STEPS,
    expected: 0x3be0_0001,
    run() {
      let h = 1;
      for (let i = 0; i < STEPS; i += 1) h = imul(h, 0x9e37_79b1) ^ i;
      return h >>> 0;
    },
  };
}

/** One operation is one read. The words are written first: untouched memory is one shared page of zeros. */
export function createMemoryWalk(): ProbeLoop {
  const words = new Int32Array(WORDS);
  const next = seededWords(0x3a_11_c5);
  for (let i = 0; i < WORDS; i += 1) words[i] = next();
  return {
    opsPerRun: STEPS,
    expected: 0x4f1e_0073,
    run() {
      let h = 0;
      let at = 0;
      for (let i = 0; i < STEPS; i += 1) {
        h = (h ^ (words[at] ?? 0)) + i;
        h |= 0;
        at = (at + STRIDE) & (WORDS - 1);
      }
      return h >>> 0;
    },
  };
}
