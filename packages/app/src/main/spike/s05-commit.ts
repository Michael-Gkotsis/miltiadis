/**
 * Spike S-05, main's half: does the system charge a shared Wasm memory when it is only reserved
 * (WASM-14; M0 plan 4.9)?
 *
 * @remarks
 * Owns: the private bytes of the page's process before and after it makes one untouched fixed memory
 * of 1 GiB, and the verdict: growth above 512 MiB means that the reservation is charged.
 * Does not own: reading the figure (`../probe/memory.ts`) or the ceilings (the page).
 * Runs in: Electron main, in a build made with `--mode spike` only. Windows alone gives the figure.
 */
import type { WebContents } from 'electron';
import { privateBytesOf, type ProcessMemory } from '../probe/memory.ts';

const MIB = 1024 * 1024;
const MAKE = `globalThis.__reserved = new WebAssembly.Memory({ initial: 16384, maximum: 16384, shared: true }); true`;

/** Measures the page in `contents`; `metrics` is `app.getAppMetrics`. */
export async function measureCommit(
  contents: WebContents,
  metrics: () => readonly ProcessMemory[],
): Promise<Record<string, number | boolean | string>> {
  const pid = contents.getOSProcessId();
  const before = privateBytesOf(metrics(), pid);
  await contents.executeJavaScript(MAKE);
  const after = privateBytesOf(metrics(), pid);
  if (before === null || after === null) return { commitChargedOnReserve: 'not measurable' };
  const growthMiB = Math.round((after - before) / MIB);
  return { commitGrowthMiB: growthMiB, commitChargedOnReserve: growthMiB > 512 };
}
