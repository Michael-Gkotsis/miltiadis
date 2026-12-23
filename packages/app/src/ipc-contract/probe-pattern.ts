/**
 * The seeded probe file: its size, its seed and the byte at every offset (M0 plan 4.9).
 *
 * @remarks
 * Owns: the one definition of the probe file's content, so main (which writes it) and a probe or
 * spike worker (which checks every byte it reads back through `app://bundle/~probe/`) cannot drift apart.
 * Does not own: writing the file (`main/probe/probe-file.ts`), the ranged reads (`workers/probe/ranged-read.ts`) or the
 * channels that hand these numbers over (`probe.ts`, answered from M00-T22).
 * Runs in: Electron main and renderer (both may import `src/ipc-contract`; no DOM, no Node imports).
 *
 * DETERMINISM: integer operations only (`imul`, shifts), so every runtime computes the same byte. The
 * period is not 256: a range read at the wrong offset, even by a multiple of 256, shows as a mismatch.
 */

/** The size of the probe file: 64 MiB (M0 plan 4.9). */
export const PROBE_FILE_BYTES = 64 * 1024 * 1024;

/** The seed of the probe file's content. */
export const PROBE_SEED = 0x5eed_1234;

/** The mount and file name of the probe file, as a URL path under `app://bundle`. */
export const PROBE_URL_PATH = '/~probe/probe.bin';

/** The byte at `offset` of the probe file for `seed`: a murmur3-style finaliser over `offset ^ seed`. */
export function probeByte(seed: number, offset: number): number {
  let h = Math.imul((offset ^ seed) >>> 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h & 0xff;
}

/** Fills `out` with the probe bytes from `start` on; `start + out.length` stays below 2^32. */
export function fillProbeBytes(seed: number, start: number, out: Uint8Array): void {
  for (let i = 0; i < out.length; i += 1) out[i] = probeByte(seed, start + i);
}

/** The number of ranged reads of a ranged-read measurement (S-03). */
export const RANGE_COUNT = 200;

/** The size of each ranged read (S-03): 64 KiB. */
export const RANGE_BYTES = 64 * 1024;

/**
 * `count` seeded read offsets in `0` to `limit - 1` (a xorshift32 stream), so every run, and the
 * page and main alike, read the same ranges.
 */
export function rangeOffsets(seed: number, count: number, limit: number): number[] {
  let x = seed >>> 0 || 1;
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    out.push(x % limit);
  }
  return out;
}

/** The p-th percentile (0 to 1) of an ascending list, by the nearest-rank rule. */
export function percentile(sorted: ArrayLike<number>, p: number): number {
  const index = Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1);
  return sorted[index] ?? 0;
}
