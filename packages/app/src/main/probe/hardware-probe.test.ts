import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HardwareProfile, type BuildManifest, type LogDiagnostic } from '@miltiadis/domain';
import { aHardwareProfile } from '@miltiadis/domain/testing';
import { afterEach, expect, test } from 'vitest';
import type { RendererProbePart } from '../../ipc-contract/probe.ts';
import { createRootRegistry } from '../protocol/roots.ts';
import { createHardwareProbe, type ProbeDeps } from './hardware-probe.ts';
import { physicalCoresOf } from './machine.ts';
import { aRendererProbePart } from './renderer-part.testing.ts';
import type { askProbeUtility } from './utility-client.ts';

const MIB = 1024 ** 2;
const GIB = 1024 ** 3;

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

/** A utility process that does both of its jobs. */
const working = ((_entry: string, request: { kind: string }) =>
  Promise.resolve(
    request.kind === 'threads'
      ? {
          kind: 'threads',
          reports: [1, 2, 3].map((workerIndex) => ({ ok: true, workerIndex, selfTestOk: true })),
          exitCodes: [0, 0, 0],
        }
      : { kind: 'read-into-shared', right: 200, ranges: 200 },
  )) as unknown as typeof askProbeUtility;

/** Main's probe over fakes of one machine, in a user-data folder of its own. */
function setUp(overrides: Partial<ProbeDeps> = {}, flavour: 'release' | 'e2e' = 'release') {
  const folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-probe-test-')));
  folders.push(folder);
  const events: string[] = [];
  const log: LogDiagnostic = (_level, _pkg, event) => {
    events.push(event);
  };
  const state = { privateBytes: 0, onBattery: false };
  const deps: ProbeDeps = {
    folder,
    roots: createRootRegistry(),
    manifest: Promise.resolve({ appVersion: '0.0.0', commit: 'example', flavour } as BuildManifest),
    runtime: aHardwareProfile().runtime,
    machine: () =>
      Promise.resolve({
        os: aHardwareProfile().os,
        cpu: aHardwareProfile().cpu,
        totalBytes: 8 * GIB,
      }),
    freeBytes: () => 8 * GIB,
    onBattery: () => state.onBattery,
    rendererPrivateBytes: () => state.privateBytes,
    ask: working,
    utilityEntry: 'utility-entry.js',
    kernelsFile: 'kernels.wasm',
    fileBytes: 128 * 1024,
    capSwitchMiB: '',
    now: () => 1_700_000_000_000,
    log,
    ...overrides,
  };
  return { deps, events, state, start: () => createHardwareProbe(deps) };
}

const sustained: RendererProbePart['sustained'] = {
  status: 'done',
  workers: 3,
  seconds: 300,
  windowOpsPerS: Array.from({ length: 30 }, () => 3),
  perWorkerLastMinuteOpsPerS: 1,
  singleSustainedOpsPerS: 1,
};

// `slow` (test-strategy Rule 4): about 120 ms against the 50 ms cap of a unit test; several probes
// in a row write and read their marker, probe file and profile on disk.
test(
  'only a crash leaves a marker, the next probe stays below that attempt, and one machine keeps one id',
  { tags: ['format', 'slow'] },
  async () => {
    const { deps, events, state, start } = setUp();
    const full = 4 * GIB;

    // A quit in the middle of an attempt is no crash.
    const quit = start();
    expect((await quit.begin()).capBytes).toBe(full);
    quit.sample('single.1024');
    quit.quit();

    // The window dies in an attempt, and main quits afterwards.
    const crashed = start();
    expect((await crashed.begin()).capBytes).toBe(full);
    crashed.sample('wasm.16384');
    crashed.windowGone();
    crashed.quit();

    const next = start();
    next.noteMapFrame(900);
    next.noteMapFrame(40); // a reload of the page
    expect((await next.begin()).capBytes).toBe(GIB - 1);
    state.privateBytes = 100 * MIB;
    next.sample('reserve.before');
    state.privateBytes = 1100 * MIB;
    next.sample('reserve.held');
    next.sample('clear');
    const first = await next.finish(aRendererProbePart(sustained));

    const file = readFileSync(join(deps.folder, 'hardware-profile.json'), 'utf8');
    expect(HardwareProfile.parse(JSON.parse(file))).toEqual(first);
    expect(first.buffers).toMatchObject({ atLimit: 'crash', commitChargedOnReserve: true });
    expect(first.startup.coldFirstMapFrameMs).toBe(900);
    expect(first.sustained.status).toBe('done');
    expect(events).toEqual(['probe.completed']);

    // The same machine again: no crash before it, unplugged during the run, no utility process.
    events.length = 0;
    const broken = createHardwareProbe({
      ...deps,
      ask: () => Promise.reject(new Error('gone')),
    });
    broken.noteMapFrame(700);
    expect((await broken.begin()).capBytes).toBe(full);
    state.onBattery = true;
    const second = await broken.finish(aRendererProbePart(sustained));
    expect(second.profileId).toBe(first.profileId);
    expect(second.buffers).toMatchObject({ atLimit: 'not-reached', commitChargedOnReserve: null });
    expect(second.sustained).toEqual({ status: 'not-run', reason: 'on-battery' });
    expect(second.rangedRead.nodeReadIntoShared).toBe(false);
    expect(second.workers.utilityWorkerThreads).toBe(false);
    expect(events).toEqual(['error.uncaught', 'error.uncaught', 'probe.completed']);
    await expect(broken.finish(aRendererProbePart(sustained))).rejects.toThrow('probe.not-begun');

    // SMT threads are not cores: the reference machine has 4, not 8.
    const cpuinfo = Array.from(
      { length: 8 },
      (_, i) => `processor\t: ${String(i)}\nphysical id\t: 0\ncore id\t\t: ${String(i >> 1)}\n`,
    ).join('\n');
    expect(physicalCoresOf(cpuinfo)).toBe(4);
  },
);

test(
  'a command-line switch lowers the buffer cap in the end-to-end build only, and never raises it',
  { tags: ['security'] },
  async () => {
    const cap = async (capSwitchMiB: string, flavour: 'release' | 'e2e') =>
      (await setUp({ capSwitchMiB }, flavour).start().begin()).capBytes;
    expect(await cap('512', 'e2e')).toBe(512 * MIB);
    expect(await cap('512', 'release')).toBe(4 * GIB);
    expect(await cap('999999', 'e2e')).toBe(4 * GIB);
  },
);
