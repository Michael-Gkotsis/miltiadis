/**
 * The one table of Electron fuses, and the writing and reading of them (M0 plan 11.2; STD-SEC-10).
 *
 * @remarks
 * Owns: the value of each of the nine fuses in the two build flavours, `flipFuses` with
 * `strictlyRequireAllFuses` and the read-back from an executable.
 * Does not own: when packaging writes them (`package.ts`, the `afterPack` hook) or what a release
 * artefact must also be (`check-fuses.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * electron-builder's own `electronFuses` setting is not used: it does not know `wasmTrapHandlers`
 * (spike S-17, the plan's fallback). The table is typed by the fuse names of `@electron/fuses`, so a
 * fuse the library adds fails the type check, and one that Electron adds fails the packaging.
 *
 * SECURITY: the fuses are what stops the shipped executable from being run as a general Node, from
 * being inspected, and from loading code outside its checked archive.
 */
import {
  flipFuses,
  FuseState,
  FuseV1Options,
  FuseVersion,
  getCurrentFuseWire,
} from '@electron/fuses';

/** A build flavour (M0 plan 11.2). */
export type Flavour = 'release' | 'e2e';

/** The name of a fuse, as `@electron/fuses` spells it. */
export type FuseName = keyof typeof FuseV1Options;

/** Whether each fuse is on. */
export type FuseTable = Readonly<Record<FuseName, boolean>>;

const RELEASE: FuseTable = {
  RunAsNode: false,
  EnableCookieEncryption: true,
  EnableNodeOptionsEnvironmentVariable: false,
  EnableNodeCliInspectArguments: false,
  EnableEmbeddedAsarIntegrityValidation: true,
  OnlyLoadAppFromAsar: true,
  LoadBrowserProcessSpecificV8Snapshot: false,
  GrantFileProtocolExtraPrivileges: false,
  WasmTrapHandlers: true,
};

/** The fuses of a flavour. The end-to-end flavour lets Playwright attach, and changes nothing else. */
export function fuseTable(flavour: Flavour): FuseTable {
  return flavour === 'release' ? RELEASE : { ...RELEASE, EnableNodeCliInspectArguments: true };
}

/** The names, in the order of the fuse wire. */
const names = (table: FuseTable): FuseName[] => Object.keys(table) as FuseName[];

/** Writes every fuse of `table` into the executable; fails when the wire holds a fuse the table lacks. */
export async function writeFuses(executable: string, table: FuseTable): Promise<void> {
  const config = Object.fromEntries(names(table).map((n) => [FuseV1Options[n], table[n]]));
  await flipFuses(executable, {
    ...(config as Record<FuseV1Options, boolean>),
    version: FuseVersion.V1,
    strictlyRequireAllFuses: true,
  });
}

/** Reads the fuse wire of `executable` and returns where it differs from `table`. */
export async function fuseProblems(executable: string, table: FuseTable): Promise<string[]> {
  const wire: Readonly<Record<string, unknown>> = await getCurrentFuseWire(executable);
  const problems: string[] = [];
  if (wire['version'] !== FuseVersion.V1) {
    problems.push(`fuse wire version ${String(wire['version'])}, not ${FuseVersion.V1}`);
  }
  const length = Object.keys(wire).length - 1;
  if (length !== names(table).length) {
    problems.push(
      `the fuse wire has ${String(length)} fuses; the table has ${String(names(table).length)}`,
    );
  }
  for (const name of names(table)) {
    const want = table[name] ? FuseState.ENABLE : FuseState.DISABLE;
    if (wire[String(FuseV1Options[name])] !== want) {
      problems.push(`fuse ${name} is not ${table[name] ? 'on' : 'off'}`);
    }
  }
  return problems;
}
