/**
 * The handlers of the `app:*` channels and the reader of the build manifest (M0 plan 3.4, 7.4).
 *
 * @remarks
 * Owns: parsing `build-manifest.json` and answering `app:getBuildInfo` with it, the running versions,
 * the version of the catalogue and the data folder; and answering `app:restart`.
 * Does not own: writing the manifest (`@miltiadis/tools`, at package time), where it lies (the
 * composition root passes a reader), how the application restarts (the composition root) or the
 * sender check (`../register.ts`).
 * Runs in: Electron main.
 *
 * A development build has no manifest, and the channel's contract has no answer without one: the call
 * fails with `ipc.handler-failed`, as it does for a manifest that the schema refuses. No field is
 * made up.
 */
import { BuildManifest, ok, type HardwareProfile } from '@miltiadis/domain';
import { appRestart, getBuildInfo } from '../../../ipc-contract/app.ts';
import type { RegisterChannel } from '../register.ts';

/** The manifest that `read` yields, or `null` when there is none or the schema refuses it. */
export async function readBuildManifest(
  read: () => Promise<string>,
): Promise<BuildManifest | null> {
  try {
    return BuildManifest.parse(JSON.parse(await read()));
  } catch {
    return null;
  }
}

/** What the handler needs. */
export interface AppHandlerDeps {
  /** The manifest, read once at start-up. */
  readonly manifest: Promise<BuildManifest | null>;
  /** The versions of the running runtime. */
  readonly runtime: HardwareProfile['runtime'];
  /** The migration the catalogue is at; `null` when the database did not open. */
  readonly catalogueVersion: Promise<number | null>;
  /** SECURITY: for the screen only; it never goes to a log (STD-LOG-02). */
  readonly dataFolder: string;
  /** Quits the application by its normal path and starts it again. */
  readonly restart: () => void;
}

/** Registers `app:getBuildInfo` and `app:restart`. */
export function registerAppHandlers(
  register: RegisterChannel,
  { manifest, runtime, catalogueVersion, dataFolder, restart }: AppHandlerDeps,
): void {
  register(appRestart, () => {
    restart();
    return ok({});
  });
  register(getBuildInfo, async () => {
    const built = await manifest;
    if (built === null) throw new Error('build.no-manifest');
    return ok({ ...built, runtime, catalogueVersion: await catalogueVersion, dataFolder });
  });
}
