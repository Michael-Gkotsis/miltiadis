/**
 * What the hardware probe reads from the system about the machine itself (M0 plan 3.1).
 *
 * @remarks
 * Owns: the operating system, the processor, the installed memory and the count of physical cores.
 * Does not own: free memory and the power source (the composition root passes them) or the profile
 * (`hardware-probe.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: hardware and system names only; never a host name or a user name (STD-LOG-02).
 */
import { readFile } from 'node:fs/promises';
import { arch, cpus, release, totalmem } from 'node:os';
import type { HardwareProfile } from '@miltiadis/domain';

/** The facts about the machine that a profile holds. */
export interface Machine {
  readonly os: HardwareProfile['os'];
  readonly cpu: HardwareProfile['cpu'];
  /** UNITS: bytes. */
  readonly totalBytes: number;
}

/**
 * The physical cores that the text of `/proc/cpuinfo` lists: its distinct pairs of socket and core, or
 * `null` where it names none (some virtual machines and processors).
 */
export function physicalCoresOf(cpuinfo: string): number | null {
  const cores = new Set<string>();
  for (const processor of cpuinfo.split('\n\n')) {
    const socket = /^physical id\s*:\s*(\d+)/m.exec(processor)?.[1];
    const core = /^core id\s*:\s*(\d+)/m.exec(processor)?.[1];
    if (socket !== undefined && core !== undefined) cores.add(`${socket} ${core}`);
  }
  return cores.size === 0 ? null : cores.size;
}

/** Reads the facts of this machine. Physical cores are known on Linux only at M0. */
export async function readMachine(): Promise<Machine> {
  const processors = cpus();
  const cpuinfo =
    process.platform === 'linux' ? await readFile('/proc/cpuinfo', 'utf8').catch(() => '') : '';
  return {
    os: {
      // SAFETY: the profile's schema refuses any other system.
      platform: process.platform as HardwareProfile['os']['platform'],
      release: release(),
      arch: arch(),
    },
    cpu: {
      model: (processors[0]?.model.trim() ?? 'unknown').slice(0, 120),
      logicalCores: Math.max(1, processors.length),
      physicalCores: physicalCoresOf(cpuinfo),
    },
    totalBytes: totalmem(),
  };
}
