/**
 * `pnpm tools licences [--check]`: every package and crate carries a licence that is allowed for where
 * it goes, and the notices file that the installers ship is current (M0 plan 11.5; STD-DEP-04; shared
 * decisions 2.10).
 *
 * @remarks
 * Owns: the reading of SPDX expressions, what is asked of a package's licence, the comparison of the
 * bundler's module list with the shipped packages, the list of installed packages
 * (`pnpm -r licenses list`), the crates (cargo-about, Linux only) and the command.
 * Does not own: the lists (`allow-list.json`, `dev-allow.json`), which packages ship (`shipped.ts`),
 * the text of the notices (`notices.ts`) or putting the file into a package (`../release/`).
 * Runs in: Node 24 and 26 only.
 *
 * A package under `shipped` may carry only the licences for shipped code. Every other package may also
 * carry a development-only licence, but only when `dev-allow.json` names it for that licence. A licence
 * that cannot be read fails.
 *
 * INVARIANT: the notices file is the same on both systems: it holds shipped packages only, and the
 * crates, which only Linux reads, add nothing to it (a third-party crate in the module fails).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NOTICES_PATH, noticesOf } from './notices.ts';
import { nameOfKey, shippedPackages } from './shipped.ts';

/** The licence lists. */
export interface Lists {
  /** Licences for shipped code, and so for everything. */
  readonly shipped: readonly string[];
  readonly fonts: readonly string[];
  /** Development-only licence to the packages that use it. */
  readonly licences: Readonly<Record<string, readonly string[]>>;
}

/** A package or a crate with the licence it declares. */
export interface Licensed {
  readonly name: string;
  readonly version: string;
  readonly licence: string;
}

/** A package that pnpm installed, with its folder. */
export interface Installed extends Licensed {
  readonly path: string;
}

const readJson = (path: string | URL): unknown => JSON.parse(readFileSync(path, 'utf8'));

/** The two lists of this folder. */
export function readLists(): Lists {
  return {
    ...(readJson(new URL('allow-list.json', import.meta.url)) as object),
    ...(readJson(new URL('dev-allow.json', import.meta.url)) as object),
  } as Lists;
}

/**
 * Whether an SPDX expression is satisfied by the licences that `allowed` accepts: one side of an `OR`
 * is enough, an `AND` needs both, `WITH` is bound to its licence as one term, brackets group.
 *
 * @returns `undefined` when the text is no expression.
 */
export function satisfies(
  expression: string,
  allowed: (term: string) => boolean,
): boolean | undefined {
  const tokens: string[] = expression.match(/[()]|[^\s()]+/g) ?? [];
  let at = 0;
  const faults: string[] = [];
  const take = (word: string): boolean => {
    if (tokens[at] !== word) return false;
    at += 1;
    return true;
  };
  const identifier = (): string => {
    const token = tokens[at] ?? '';
    at += 1;
    if (!/^[A-Za-z0-9.+-]+$/.test(token) || /^(AND|OR|WITH)$/.test(token)) faults.push(token);
    return token;
  };
  const term = (): boolean => {
    if (take('(')) {
      const inner = either();
      if (!take(')')) faults.push('no closing bracket');
      return inner;
    }
    const licence = identifier();
    return allowed(take('WITH') ? `${licence} WITH ${identifier()}` : licence);
  };
  const both = (): boolean => {
    let result = term();
    while (take('AND')) result = term() && result;
    return result;
  };
  function either(): boolean {
    let result = both();
    while (take('OR')) result = both() || result;
    return result;
  }
  const result = either();
  return faults.length === 0 && at === tokens.length ? result : undefined;
}

/** What is wrong with the licences; `shipped` holds `name@version` of what goes into the application. */
export function licenceProblems(
  packages: readonly Licensed[],
  shipped: ReadonlySet<string>,
  lists: Lists,
): string[] {
  return packages.flatMap(({ name, version, licence }) => {
    const key = `${name}@${version}`;
    const ships = shipped.has(key);
    const verdict = satisfies(
      licence,
      (term) =>
        lists.shipped.includes(term) || (!ships && lists.licences[term]?.includes(name) === true),
    );
    if (verdict === true) return [];
    if (verdict === undefined) return [`${key}: no licence that can be read ("${licence}")`];
    return [
      ships
        ? `${key}: ships under ${licence}, which allow-list.json does not have`
        : `${key}: ${licence} is not allowed; dev-allow.json does not name ${name} for it`,
    ];
  });
}

/**
 * What the bundler took that the notices do not cover, so that a development package in the
 * application fails the packaging.
 *
 * @param modules - The ids that the build wrote down: paths below `node_modules` and virtual modules.
 * @param shipped - `name@version` of the shipped packages and the build helpers.
 * @param keyAt - `name@version` of the package in a folder.
 */
export function bundleProblems(
  modules: readonly string[],
  shipped: ReadonlySet<string>,
  keyAt: (folder: string) => string,
): string[] {
  if (modules.length === 0) return ['the build lists no third-party module'];
  const names = new Set([...shipped].map(nameOfKey));
  const problems = modules.flatMap((module) => {
    const id = module.replaceAll('\\', '/').replace(/\?.*$/, '');
    const folder = /^\0?(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(id)?.[1];
    if (folder !== undefined) {
      const key = keyAt(folder);
      return shipped.has(key) ? [] : [`${key} is in the bundle and is not a shipped package`];
    }
    const virtual = /^\0([^/]+)\//.exec(id)?.[1] ?? '';
    return names.has(virtual)
      ? []
      : [`${id.replace('\0', '\\0')} is in the bundle and belongs to no shipped package`];
  });
  return [...new Set(problems)];
}

/** Runs a program and returns its standard output; throws when it fails. */
function output(root: string, command: string): string {
  // A shell, because pnpm is a `.cmd` file on Windows. The commands hold nothing from outside.
  const result = spawnSync(command, {
    cwd: root,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 300_000,
  });
  if (result.status !== 0) {
    throw new Error(`licences: \`${command}\` failed:\n${result.stderr}${result.stdout}`);
  }
  return result.stdout;
}

/** Every package that pnpm installed for any importer of the workspace. */
function installedPackages(root: string): Installed[] {
  const listed = JSON.parse(output(root, 'pnpm -r licenses list --json')) as Record<
    string,
    readonly { readonly license: string; readonly paths: readonly string[] }[]
  >;
  return Object.values(listed)
    .flat()
    .flatMap(({ license, paths }) =>
      paths.map((path) => {
        const { name, version } = readJson(join(path, 'package.json')) as Licensed;
        return { name, version, licence: license, path };
      }),
    );
}

/** The crates cargo-about finds with the given settings and arguments. */
function crates(root: string, settings: readonly string[], args: string): Licensed[] {
  const folder = mkdtempSync(join(tmpdir(), 'miltiadis-licences-'));
  try {
    const config = join(folder, 'about.toml');
    writeFileSync(config, `${settings.join('\n')}\n`);
    const found = JSON.parse(
      output(
        root,
        `bash ci/cargo-tools.sh run about generate --format json --frozen --fail -c "${config}" ${args}`,
      ),
    ) as {
      readonly crates: readonly { readonly license: string; readonly package: Licensed }[];
    };
    return found.crates.map((c) => ({
      name: c.package.name,
      version: c.package.version,
      licence: c.license,
    }));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** What is wrong with the crates: a licence, or a third-party crate in the module. */
function crateProblems(root: string, lists: Lists): string[] {
  // cargo-about fails by itself on a licence it was not told of; the verdict here is the one that counts.
  const accepted = JSON.stringify([...lists.shipped, ...Object.keys(lists.licences)]);
  const settings = [`accepted = ${accepted}`, 'private = { ignore = true }'];
  const inModule = crates(
    root,
    [...settings, 'ignore-dev-dependencies = true'],
    '-m crates/kernels-wasm/Cargo.toml',
  );
  // Their texts are in the notices (`notices.ts`), so only a licence for shipped code will do.
  const inDecoders = crates(root, settings, '-m decoders/Cargo.toml');
  const shippedKeys = new Set(inDecoders.map((c) => `${c.name}@${c.version}`));
  return [
    ...licenceProblems(crates(root, settings, '--workspace'), new Set(), lists),
    ...licenceProblems(inDecoders, shippedKeys, lists),
    ...inModule.map(
      (c) =>
        `${c.name}@${c.version}: a third-party crate in kernels.wasm; the notices have no text for it`,
    ),
  ];
}

/**
 * Runs the command.
 *
 * @param root - The repository root.
 * @param args - Nothing, or `--check`: the notices file must be current and nothing is written.
 * @returns Lines to print and the exit status.
 */
export function runLicences(
  root: string,
  args: readonly string[],
): { output: string[]; status: number } {
  const check = args[0] === '--check';
  if (args.length > (check ? 1 : 0)) throw new Error('licences takes [--check]');
  const lists = readLists();
  const shipped = shippedPackages(readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'));
  const ships = new Set([...shipped.keys, ...shipped.helpers]);
  const installed = installedPackages(root);
  const notices = noticesOf(root, ships, installed, lists);
  const problems = [
    ...shipped.problems,
    ...licenceProblems(installed, ships, lists),
    ...notices.problems,
  ];
  const lines: string[] = [];
  let cargo = 'crates skipped (cargo-about runs on Linux only)';
  if (process.platform === 'linux') {
    problems.push(...crateProblems(root, lists));
    cargo = 'crates checked';
  }
  const file = join(root, NOTICES_PATH);
  if (problems.length === 0) {
    const current = existsSync(file) && readFileSync(file, 'utf8') === notices.text;
    if (!check && !current) {
      writeFileSync(file, notices.text);
      lines.push(`licences: wrote ${NOTICES_PATH}`);
    } else if (check && !current) {
      problems.push(`${NOTICES_PATH} is not current; run \`pnpm tools licences\` and commit it`);
    }
  }
  lines.push(...problems.map((p) => `licences: ${p}`));
  lines.push(
    `licences: ${String(installed.length)} packages installed, ${String(ships.size)} in the program, ${cargo}: ${String(problems.length)} problem(s)`,
  );
  return { output: lines, status: problems.length === 0 ? 0 : 1 };
}
