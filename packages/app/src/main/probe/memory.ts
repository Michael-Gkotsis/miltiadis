/**
 * What the buffer measurements need from main: the safety cap and a process's private bytes
 * (M0 plan 4.9; spike S-05).
 *
 * @remarks
 * Owns: `bufferCapBytes` and `privateBytesOf`.
 * Does not own: the attempts (`../../workers/probe/buffers.ts`) or when they run (M00-T22).
 * Runs in: Electron main.
 */

const GIB = 1024 ** 3;

/** The most memory the probe may ask for: 4 GiB, and at most 60 % of what is free. */
export function bufferCapBytes(freeBytes: number): number {
  return Math.min(4 * GIB, Math.floor(freeBytes * 0.6));
}

/** The part of Electron's `ProcessMetric` that is read. */
export interface ProcessMemory {
  readonly pid: number;
  /** UNITS: kilobytes. `privateBytes` exists on Windows only. */
  readonly memory: { readonly privateBytes?: number };
}

/** The private bytes that the system charges process `pid`, or `null` where it does not say. */
export function privateBytesOf(metrics: readonly ProcessMemory[], pid: number): number | null {
  const kilobytes = metrics.find((metric) => metric.pid === pid)?.memory.privateBytes;
  return kilobytes === undefined ? null : kilobytes * 1024;
}
