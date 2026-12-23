/**
 * Main's part of the hardware probe: what only main can prepare, watch and measure, and the profile
 * that it writes (M0 plan 2.7, 3.1, 4.9).
 *
 * @remarks
 * Owns: the probe file and its mount, the utility process's two answers, the marker of the attempt in
 * progress, the merge of the two parts, `profileId` and `<userData>/hardware-profile.json`.
 * Does not own: what the window measures and in which order (the renderer), the channels
 * (`../ipc/handlers/probe.ts`), the electron members (the composition root passes them) or the report
 * (`@miltiadis/tools`, `probe:report`).
 * Runs in: Electron main.
 *
 * Pattern: the composition root injects every system fact (STD-PAT-15), so a test needs no Electron.
 *
 * INVARIANT: the marker is on disk before `sample` answers, so an attempt that ends a process is known
 * at the next start. It is removed by the label `clear` and by a quit; it stays when the window died.
 *
 * SECURITY: no path comes from the window; the profile holds no user name, host name or path.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  errorFacts,
  HardwareProfile,
  sha256,
  toHex,
  type BuildManifest,
  type ErrorFacts,
  type LogDiagnostic,
} from '@miltiadis/domain';
import type * as z from 'zod/mini';
import { PROBE_SEED } from '../../ipc-contract/probe-pattern.ts';
import type { probeBegin, probeSample, RendererProbePart } from '../../ipc-contract/probe.ts';
import type { RootRegistry } from '../protocol/roots.ts';
import type { Machine } from './machine.ts';
import { bufferCapBytes } from './memory.ts';
import { writeProbeFile } from './probe-file.ts';
import { readStorageFacts } from './storage-facts.ts';
import type { askProbeUtility } from './utility-client.ts';
import type { UtilityReply, UtilityRequest } from './utility-messages.ts';

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;
const WASM_PAGE = 64 * 1024;
/** The threads of the utility process's own test (spike S-04). */
const THREADS = 3;
/** Growth of the private bytes above this means that a reservation is charged (M0 plan 4.9). */
const CHARGED_BYTES = 512 * MIB;
const MOUNT = '~probe';

/** What main's probe needs; every system fact comes in here. */
export interface ProbeDeps {
  /** The user-data folder. */
  readonly folder: string;
  readonly roots: Pick<RootRegistry, 'mount' | 'unmount'>;
  /** The build manifest; a build without one cannot be probed, since a profile names its build. */
  readonly manifest: Promise<BuildManifest | null>;
  readonly runtime: HardwareProfile['runtime'];
  readonly machine: () => Promise<Machine>;
  readonly freeBytes: () => number;
  readonly onBattery: () => boolean;
  /** The private bytes of the window's process, or `null` where the system does not say. */
  readonly rendererPrivateBytes: () => number | null;
  readonly ask: typeof askProbeUtility;
  readonly utilityEntry: string;
  readonly kernelsFile: string;
  /** Size of the probe file. */
  readonly fileBytes: number;
  /** The value of the switch `--probe-cap-mib`, or an empty string. */
  readonly capSwitchMiB: string;
  /** Wall clock, Unix epoch milliseconds. */
  readonly now: () => number;
  readonly log: LogDiagnostic;
}

/** Main's probe. `begin`, `sample` and `finish` answer the three channels. */
export interface HardwareProbe {
  begin(): Promise<z.infer<typeof probeBegin.response>>;
  sample(label: string): z.infer<typeof probeSample.response>;
  /**
   * @throws When no probe was begun, no map frame was marked, or the merged profile breaks its schema.
   */
  finish(part: RendererProbePart): Promise<HardwareProfile>;
  /** Keeps the time of this start's first map frame; a later one, after a reload, does not count. */
  noteMapFrame(sinceProcessStartMs: number): void;
  /** The window's process ended, so a marker that is there records a crash. */
  windowGone(): void;
  /** At a quit of the application: a quit in the middle of an attempt is no crash. */
  quit(): void;
}

/** What `begin` found out, kept until `finish`. */
interface Run {
  readonly manifest: BuildManifest;
  readonly startedMs: number;
  readonly crashed: boolean;
  readonly freeBytes: number;
  readonly onBattery: boolean;
  readonly nodeReadIntoShared: boolean;
  readonly utilityWorkerThreads: boolean;
  reserveBefore: number | null;
  reserveHeld: number | null;
}

/** The bytes that the attempt named by a step's label asks for; `Infinity` for a label without a size. */
function attemptBytes(label: string): number {
  const [kind, size] = label.split('.');
  if (kind === 'reserve') return GIB;
  const units = { single: MIB, total: MIB, wasm: WASM_PAGE }[kind ?? ''];
  const count = Number(size);
  return units !== undefined && count > 0 ? count * units : Infinity;
}

/** The cap that the switch asks for, in bytes; `Infinity` when it asks for none. */
function switchCapBytes(mib: string): number {
  return /^[1-9]\d*$/.test(mib) ? Number(mib) * MIB : Infinity;
}

/** The text of `value` with the keys of every object in sorted order. */
function sortedJson(value: unknown, indent?: number): string {
  return JSON.stringify(
    value,
    (_key, item: unknown) =>
      item !== null && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
        : item,
    indent,
  );
}

/** `profileId`: the SHA-256 of the canonical text of what identifies the machine and its runtime. */
function profileId(
  facts: Pick<HardwareProfile, 'cpu' | 'os' | 'graphics' | 'runtime'>,
  totalBytes: number,
): string {
  const { cpu, os, graphics, runtime } = facts;
  const text = sortedJson({ cpu, memory: { totalBytes }, os, graphics, runtime });
  return toHex(sha256(new TextEncoder().encode(text)));
}

/** Makes main's probe. */
export function createHardwareProbe(deps: ProbeDeps): HardwareProbe {
  const folder = join(deps.folder, 'probe');
  const marker = join(deps.folder, 'probe-marker');
  const target = join(deps.folder, 'hardware-profile.json');
  let run: Run | undefined;
  let firstMapFrameMs: number | undefined;
  let hasMarked = false;
  let isWindowGone = false;

  const removeMarker = (): void => {
    rmSync(marker, { force: true });
    hasMarked = false;
  };

  /** Removes the mount and the folder of a probe. */
  const removeFolder = async (): Promise<void> => {
    deps.roots.unmount(MOUNT);
    await rm(folder, { recursive: true, force: true, maxRetries: 3 });
  };

  /** The marker of an attempt that ended a process, read once: its label. */
  const takeMarker = (): string | undefined => {
    let label: string;
    try {
      label = readFileSync(marker, 'utf8');
    } catch {
      return undefined;
    }
    removeMarker();
    return label;
  };

  /** The utility process's answer, or `null` and a record of why: a failure never fails the probe. */
  const askUtility = async <R extends UtilityRequest>(
    request: R,
  ): Promise<Extract<UtilityReply, { readonly kind: R['kind'] }> | null> => {
    const faults: ErrorFacts[] = [];
    let reply: Extract<UtilityReply, { readonly kind: R['kind'] }> | null = null;
    try {
      reply = await deps.ask(deps.utilityEntry, request, (facts) => faults.push(facts));
    } catch (error) {
      // A fault that the process reported says more than its end does.
      if (faults.length === 0) faults.push(errorFacts(error));
    }
    for (const facts of faults) {
      deps.log('error', 'utility', 'error.uncaught', { source: 'probe-utility', ...facts });
    }
    return reply;
  };

  return {
    async begin() {
      const manifest = await deps.manifest;
      if (manifest === null) throw new Error('build.no-manifest');
      run = undefined;
      await removeFolder();
      const attempt = takeMarker();
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      const file = await writeProbeFile(folder, PROBE_SEED, deps.fileBytes);
      deps.roots.mount(MOUNT, folder);

      const freeBytes = deps.freeBytes();
      const capBytes = Math.min(
        bufferCapBytes(freeBytes),
        attempt === undefined ? Infinity : attemptBytes(attempt) - 1,
        // SECURITY: the switch exists for the journeys, so only the end-to-end flavour listens to it.
        manifest.flavour === 'e2e' ? switchCapBytes(deps.capSwitchMiB) : Infinity,
      );
      const threads = await askUtility({
        kind: 'threads',
        kernelsFile: deps.kernelsFile,
        threads: THREADS,
      });
      const read = await askUtility({
        kind: 'read-into-shared',
        file,
        fileBytes: deps.fileBytes,
        seed: PROBE_SEED,
      });
      run = {
        manifest,
        startedMs: deps.now(),
        crashed: attempt !== undefined,
        freeBytes,
        onBattery: deps.onBattery(),
        nodeReadIntoShared: read !== null && read.right === read.ranges,
        utilityWorkerThreads:
          threads !== null &&
          threads.reports.length === THREADS &&
          threads.reports.every((report) => report.ok && report.selfTestOk) &&
          threads.exitCodes.every((code) => code === 0),
        reserveBefore: null,
        reserveHeld: null,
      };
      return {
        // The path under `app://bundle`, without its leading slash.
        probeUrl: '~probe/probe.bin',
        fileBytes: deps.fileBytes,
        capBytes,
        utilityPart: {
          onBattery: run.onBattery,
          nodeReadIntoShared: run.nodeReadIntoShared,
          utilityWorkerThreads: run.utilityWorkerThreads,
        },
      };
    },

    sample(label) {
      if (label === 'clear') {
        removeMarker();
      } else {
        writeFileSync(marker, label, { flush: true });
        hasMarked = true;
      }
      const privateBytes = deps.rendererPrivateBytes();
      if (run !== undefined && label === 'reserve.before') run.reserveBefore = privateBytes;
      if (run !== undefined && label === 'reserve.held') run.reserveHeld = privateBytes;
      return { rendererPrivateBytes: privateBytes ?? 0, freeBytes: deps.freeBytes() };
    },

    async finish(part) {
      const begun = run;
      if (begun === undefined) throw new Error('probe.not-begun');
      if (firstMapFrameMs === undefined) throw new Error('probe.no-map-frame');
      const { manifest, reserveBefore, reserveHeld } = begun;
      const { os, cpu, totalBytes } = await deps.machine();
      const onBatteryAtEnd = deps.onBattery();
      const { runtime } = deps;
      const profile = HardwareProfile.parse({
        ...part,
        kind: 'hardware-profile',
        schemaVersion: 1,
        profileId: profileId({ cpu, os, graphics: part.graphics, runtime }, totalBytes),
        capturedAtMs: deps.now(),
        app: { version: manifest.appVersion, commit: manifest.commit, flavour: manifest.flavour },
        runtime,
        os,
        cpu,
        memory: { totalBytes, freeBytesAtProbe: begun.freeBytes },
        buffers: {
          ...part.buffers,
          atLimit: begun.crashed ? 'crash' : part.buffers.atLimit,
          commitChargedOnReserve:
            reserveBefore === null || reserveHeld === null
              ? null
              : reserveHeld - reserveBefore > CHARGED_BYTES,
        },
        rangedRead: { ...part.rangedRead, nodeReadIntoShared: begun.nodeReadIntoShared },
        workers: { ...part.workers, utilityWorkerThreads: begun.utilityWorkerThreads },
        startup: { coldFirstMapFrameMs: firstMapFrameMs, secondMs: null, thirdMs: null },
        power: { onBatteryAtStart: begun.onBattery, onBatteryAtEnd },
        // A sustained run counts on mains power only (M0 plan 4.9).
        sustained:
          part.sustained.status === 'done' && (begun.onBattery || onBatteryAtEnd)
            ? { status: 'not-run', reason: 'on-battery' }
            : part.sustained,
        storage: readStorageFacts(folder),
      });
      // Written beside the target and renamed, so the file is never half a profile.
      await writeFile(`${target}.tmp`, `${sortedJson(profile, 2)}\n`);
      await rename(`${target}.tmp`, target);
      run = undefined;
      await removeFolder();
      deps.log('info', 'main', 'probe.completed', { ms: Math.round(deps.now() - begun.startedMs) });
      return profile;
    },

    noteMapFrame(sinceProcessStartMs) {
      firstMapFrameMs ??= sinceProcessStartMs;
    },
    windowGone() {
      isWindowGone = true;
    },
    quit() {
      // Only a marker of this session: one that a crash left earlier waits for the next probe.
      if (hasMarked && !isWindowGone) removeMarker();
      // What a cancelled or an interrupted probe left: 64 MiB that nothing needs.
      try {
        rmSync(folder, { recursive: true, force: true });
      } catch {
        // A file still open on Windows; the next probe removes the folder before it begins.
      }
    },
  };
}
