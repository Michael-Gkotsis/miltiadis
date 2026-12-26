/**
 * Asking a builder process with the programs of this build, and why it refused, as makers do it
 * (M2 plan 1.6, T26; M15-T04).
 *
 * @remarks
 * Owns: `createBuilderCall`, the free space of a disk, and `withoutPaths`.
 * Does not own: the process (`builder-client.ts`) or what follows from an answer (`pack-maker.ts`,
 * `../sheets/sheet-maker.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: paths stay in main. What a program said reaches the window without them (`withoutPaths`).
 */
import { statfs } from 'node:fs/promises';
import { err, ok, type Result } from '@miltiadis/domain';
import type { NewPackProgress } from '../../ipc-contract/new-pack.ts';
import type { AskBuilder } from './builder-client.ts';
import type { BuilderReply, BuilderTask } from './builder-messages.ts';

/** Why a call gave nothing: the person stopped it, or it broke. */
export type MakerFault = 'cancelled' | 'tools-missing' | 'failed';

/** What a call needs. */
export interface BuilderCallDeps {
  readonly ask: AskBuilder;
  /** The folder of the GDAL programs, `null` for those on `PATH`; rejects when they may not be started. */
  readonly gdal: () => Promise<string | null>;
  /** The module that decodes JPEG 2000 and laser points. */
  readonly decodersFile: string;
}

/** Sends one task, to which the programs and the decoders are added here. */
export type BuilderCall = (
  task: BuilderTask,
  signal: AbortSignal,
  tell?: (progress: NewPackProgress) => void,
) => Promise<Result<BuilderReply, MakerFault>>;

/** Read anew each time: a stop comes while main waits. */
export const isStopped = (signal: AbortSignal): boolean => signal.aborted;

/** Less than this and a program that failed most likely failed for want of space. */
export const FULL_BYTES = 64 * 1024 * 1024;

/** The free bytes of the disk of a folder. */
export async function systemFreeBytes(folder: string): Promise<number> {
  const { bavail, bsize } = await statfs(folder);
  return bavail * bsize;
}

/** Makes the function that asks. */
export function createBuilderCall({
  ask,
  gdal: findGdal,
  decodersFile,
}: BuilderCallDeps): BuilderCall {
  return async (task, signal, tell = () => undefined) => {
    let gdal: string | null;
    try {
      gdal = await findGdal();
    } catch {
      return err('tools-missing');
    }
    if (isStopped(signal)) return err('cancelled');
    const reply = await ask({ ...task, gdal, decodersFile }, tell, signal);
    return isStopped(signal) ? err('cancelled') : ok(reply);
  };
}

/**
 * `text` without the folders of any path in it: `known` ones first, which may hold spaces, then what looks
 * like a path of Windows or Linux.
 */
export function withoutPaths(text: string, known: readonly string[]): string {
  let plain = text;
  for (const folder of [...new Set(known)].sort((a, b) => b.length - a.length)) {
    if (folder.length < 3) continue;
    plain = plain.replaceAll(folder, '').replaceAll(folder.replaceAll('\\', '/'), '');
  }
  return plain.replace(/(?:\b[A-Za-z]:|\\\\\?|(?<!\w))[\\/](?:[^\s\\/'"`:;,()]+[\\/]+)*/g, '');
}
