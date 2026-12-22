/**
 * The random-number loop: a batch fill with Threefry-4x32-20 (M0 plan 4.9; R3 SIM-RNG-01).
 *
 * @remarks
 * Owns: the block function and a fill of consecutive counters into a preallocated buffer.
 * Does not own: the random streams of the simulation, whose addressing and kernel come at M8.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: 32-bit add, rotate and xor. The unit test checks the three published known answers, and
 * the loop checks one of them when it is built.
 */
import { InvariantError } from '@miltiadis/domain';
import { fold, type ProbeLoop } from './loop.ts';

const BLOCKS = 1024;
const FILLS = 16;
const EXPECTED = 0x8ad1_c970;

/** The key schedule's parity constant of Random123 for 32-bit words. */
const PARITY = 0x1bd11bda;
/** Rotations of the eight rounds that repeat, for the two pairs of words. */
const R0: readonly number[] = [10, 11, 13, 23, 6, 17, 25, 18];
const R1: readonly number[] = [26, 21, 27, 5, 20, 11, 10, 20];

/**
 * The key words in the order in which the rounds take them in: `k0` to `k4`, then `k0` to `k3` again,
 * where `k4` is the parity word.
 */
export function keySchedule(key: readonly [number, number, number, number]): Uint32Array {
  const parity = PARITY ^ key[0] ^ key[1] ^ key[2] ^ key[3];
  return Uint32Array.of(...key, parity, ...key);
}

/** Writes the block of the counter `c0` to `c3` under a key's `schedule` to `out[at]` and the next three. */
export function threefry4x32(
  c0: number,
  c1: number,
  c2: number,
  c3: number,
  schedule: Uint32Array,
  out: Uint32Array,
  at: number,
): void {
  let x0 = (c0 + (schedule[0] ?? 0)) | 0;
  let x1 = (c1 + (schedule[1] ?? 0)) | 0;
  let x2 = (c2 + (schedule[2] ?? 0)) | 0;
  let x3 = (c3 + (schedule[3] ?? 0)) | 0;
  for (let round = 0; round < 20; round += 1) {
    const a = R0[round & 7] ?? 0;
    const b = R1[round & 7] ?? 0;
    if ((round & 1) === 0) {
      x0 = (x0 + x1) | 0;
      x1 = ((x1 << a) | (x1 >>> (32 - a))) ^ x0;
      x2 = (x2 + x3) | 0;
      x3 = ((x3 << b) | (x3 >>> (32 - b))) ^ x2;
    } else {
      x0 = (x0 + x3) | 0;
      x3 = ((x3 << a) | (x3 >>> (32 - a))) ^ x0;
      x2 = (x2 + x1) | 0;
      x1 = ((x1 << b) | (x1 >>> (32 - b))) ^ x2;
    }
    if ((round & 3) !== 3) continue;
    // After every fourth round the key comes in, one word further on, with the injection number.
    const s = (round + 1) >> 2;
    x0 = (x0 + (schedule[s] ?? 0)) | 0;
    x1 = (x1 + (schedule[s + 1] ?? 0)) | 0;
    x2 = (x2 + (schedule[s + 2] ?? 0)) | 0;
    x3 = (x3 + (schedule[s + 3] ?? 0) + s) | 0;
  }
  out[at] = x0;
  out[at + 1] = x1;
  out[at + 2] = x2;
  out[at + 3] = x3;
}

/**
 * Builds the loop.
 *
 * @throws InvariantError `probe.threefry` when the machine gives another block than the published one.
 */
export function createThreefry(): ProbeLoop {
  const out = new Uint32Array(BLOCKS * 4);
  threefry4x32(0, 0, 0, 0, keySchedule([0, 0, 0, 0]), out, 0);
  if (out[0] !== 0x9c6c_a96a || out[3] !== 0x5256_a7d8) throw new InvariantError('probe.threefry');
  const schedule = keySchedule([0x4d4c5444, 1, 2, 3]);
  return {
    opsPerRun: BLOCKS * FILLS,
    expected: EXPECTED,
    run() {
      let h = 0;
      for (let pass = 0; pass < FILLS; pass += 1) {
        for (let i = 0; i < BLOCKS; i += 1) threefry4x32(i, pass, 0, 0, schedule, out, i * 4);
        h = fold(fold(h, out[0] ?? 0), out[BLOCKS * 4 - 1] ?? 0);
      }
      return h;
    },
  };
}
