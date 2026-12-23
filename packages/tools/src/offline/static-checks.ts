/**
 * The static half of the offline test: the source that ships, its dependency tree and the packaging
 * settings, read for what the running application must not have (M0 plan 10.6; STD-SEC-04).
 *
 * @remarks
 * Owns: the rules and their two exceptions, finding the shipped packages in `pnpm-lock.yaml`, and
 * reading the repository for them.
 * - No updater or network-client package in the shipped tree (the `dependencies` of `app`, `domain`,
 *   `terrain`, `sim` and `symbology`, followed to the end) and none imported. `undici` and `got` are in
 *   the lockfile, but only under `electron-builder` and `@electron/get`, which build the application.
 * - `publish: null` in `electron-builder.json`.
 * - No `crashReporter`, no `autoUpdater`; the spell checker off in the window and in the session.
 * - No Node network module and no Electron `net` anywhere in the shipped source; no global `fetch`,
 *   `WebSocket` or `EventSource` in code that can run in Node (main and the engines), where those are
 *   Node's own and the network log does not see them.
 * Does not own: what the running application does (`netlog-scan.ts`, `zero-request.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import tseslint from 'typescript-eslint';

/** The importers whose `dependencies` are bundled into the application. */
const SHIPPED = ['app', 'domain', 'terrain', 'sim', 'symbology'].map((name) => `packages/${name}`);

/** Updaters, crash reporting services and network clients. A trailing `/` names a whole scope. */
const PACKAGES = [
  'electron-updater',
  'update-electron-app',
  '@sentry/',
  'axios',
  'got',
  'node-fetch',
  'undici',
  'ws',
];

/** Node's modules that open sockets or ask resolvers. */
const NODE_MODULES = /^(node:)?(dgram|dns|http|http2|https|net|tls)(\/|$)/;

/** Code under these paths can run in Node: main, and the engines in main, threads and processes. */
const NODE_SIDE = /^packages\/(app\/src\/main|domain\/src|terrain\/src|sim\/src|symbology\/src)\//;

/** The uses that are allowed, each in one file. Both leave with spike S-03 (M00-T30). */
const EXCEPTIONS: readonly (readonly [file: string, what: string])[] = [
  // The comparison of S-03, in spike builds only: the release bundle drops it.
  ['packages/app/src/main/index.ts', "imports Electron's net"],
  // Its parameter named `fetch`, which `index.ts` above gives Electron's net.
  ['packages/app/src/main/spike/source-comparison.ts', 'calls the global fetch in Node'],
];

/** The settings that must be there, not only not be switched the other way. */
const SPELL_WINDOW = 'packages/app/src/main/window/window-options.ts';
const SPELL_SESSION = 'packages/app/src/main/security/lockdown.ts';

/** What the rules read. */
export interface StaticInput {
  /** The text of `pnpm-lock.yaml`. */
  readonly lockfile: string;
  /** The text of `packages/app/electron-builder.json`. */
  readonly builderConfig: string;
  /** The shipped source, tests left out: path from the repository root, with `/`, to text. */
  readonly sources: Readonly<Record<string, string>>;
}

const banned = (name: string): boolean =>
  PACKAGES.some((entry) =>
    entry.endsWith('/') ? name.startsWith(entry) : name === entry || name.startsWith(`${entry}/`),
  );

const unquote = (text: string): string => text.replace(/^'(.*)'$/, '$1');

/**
 * The names of the packages that the shipped importers reach through `dependencies`, and what could
 * not be followed. The lockfile is read by lines: pnpm writes it with two-space steps, the project's
 * document last.
 */
function shippedPackages(lockfile: string): { names: Set<string>; problems: string[] } {
  const document = lockfile.replace(/\r\n/g, '\n').split(/^---$/m).at(-1) ?? '';
  const snapshots = new Map<string, string[]>();
  const roots: string[] = [];
  let section = '';
  let entry = '';
  let group = '';
  let dependency = '';
  /** `name@version` for a resolved dependency; an alias already is one; a workspace link is none. */
  const keyOf = (name: string, version: string): string | undefined => {
    if (version.startsWith('link:')) return undefined;
    return version.indexOf('@', 1) > 0 && !/^\d/.test(version) ? version : `${name}@${version}`;
  };
  for (const line of document.split('\n')) {
    if (line.trim() === '') continue;
    const indent = line.length - line.trimStart().length;
    const [, rawKey = '', rawValue = ''] = /^ *('[^']*'|[^:]+):(?: (.*))?$/.exec(line) ?? [];
    const key = unquote(rawKey);
    if (indent === 0) section = key;
    else if (indent === 2) {
      entry = key;
      if (section === 'snapshots') snapshots.set(entry, []);
    } else if (indent === 4) group = key;
    else if (section === 'snapshots' && indent === 6 && /^(optionalD|d)ependencies$/.test(group)) {
      const next = keyOf(key, unquote(rawValue));
      if (next !== undefined) snapshots.get(entry)?.push(next);
    } else if (section === 'importers' && SHIPPED.includes(entry) && group === 'dependencies') {
      if (indent === 6) dependency = key;
      else if (indent === 8 && key === 'version') {
        const next = keyOf(dependency, unquote(rawValue));
        if (next !== undefined) roots.push(next);
      }
    }
  }
  const names = new Set<string>();
  const problems: string[] = [];
  const seen = new Set<string>();
  const queue = [...roots];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (seen.has(next)) continue;
    seen.add(next);
    names.add(next.slice(0, next.indexOf('@', 1)));
    const further = snapshots.get(next);
    if (further === undefined) problems.push(`pnpm-lock.yaml: no snapshot of ${next} to follow`);
    else queue.push(...further);
  }
  if (roots.length === 0) problems.push('pnpm-lock.yaml: no shipped dependency found');
  return { names, problems };
}

/** A node of the syntax tree, as far as the walk looks into it. */
interface Node {
  readonly type: string;
  readonly [key: string]: unknown;
}

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';

/** Calls `visit` on every node below and including `node`. */
function walk(node: Node, visit: (node: Node) => void): void {
  visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'parent') continue;
    for (const child of Array.isArray(value) ? (value as unknown[]) : [value]) {
      if (isNode(child)) walk(child, visit);
    }
  }
}

const nameOf = (value: unknown): string =>
  isNode(value) && value.type === 'Identifier' ? String(value['name']) : '';

const literalOf = (value: unknown): unknown =>
  isNode(value) && value.type === 'Literal' ? value['value'] : undefined;

/** What one file holds against the rules, and which of the two spell-checker settings it makes. */
function readSource(
  path: string,
  text: string,
): { problems: Set<string>; spellcheckOff: boolean; sessionOff: boolean } {
  const problems = new Set<string>();
  let spellcheckOff = false;
  let sessionOff = false;
  const parser = tseslint.parser as unknown as {
    parseForESLint(code: string, options: object): { ast: Node };
  };
  const { ast } = parser.parseForESLint(text, {
    sourceType: 'module',
    ecmaFeatures: { jsx: path.endsWith('.tsx') },
    filePath: path,
  });
  const module = (specifier: unknown): void => {
    if (typeof specifier !== 'string') return;
    if (NODE_MODULES.test(specifier)) problems.add(`imports the Node module ${specifier}`);
    if (banned(specifier)) problems.add(`imports the package ${specifier}`);
  };
  const global = (what: string): void => {
    if (NODE_SIDE.test(path)) problems.add(what);
  };
  walk(ast, (node) => {
    const callee = node['callee'];
    const specifier = literalOf(node['source']);
    switch (node.type) {
      case 'ImportDeclaration':
      case 'ExportNamedDeclaration':
      case 'ExportAllDeclaration': {
        if (node['importKind'] === 'type' || node['exportKind'] === 'type') return;
        module(specifier);
        if (specifier !== 'electron') return;
        for (const part of (node['specifiers'] ?? []) as Node[]) {
          if (part.type === 'ImportSpecifier') {
            if (part['importKind'] !== 'type' && nameOf(part['imported']) === 'net') {
              problems.add("imports Electron's net");
            }
          } else problems.add('imports the whole electron module, its net included');
        }
        return;
      }
      case 'ImportExpression':
        module(specifier);
        if (specifier === 'electron') problems.add('imports the whole electron module');
        return;
      case 'CallExpression': {
        const [first] = node['arguments'] as unknown[];
        if (nameOf(callee) === 'require') module(literalOf(first));
        if (nameOf(callee) === 'fetch') global('calls the global fetch in Node');
        if (
          isNode(callee) &&
          nameOf(callee['property']) === 'setSpellCheckerEnabled' &&
          literalOf(first) !== undefined
        ) {
          if (literalOf(first) === false) sessionOff = true;
          else problems.add('switches the spell checker of the session on');
        }
        return;
      }
      case 'NewExpression':
        if (['WebSocket', 'EventSource'].includes(nameOf(callee))) {
          global(`opens a ${nameOf(callee)} in Node`);
        }
        return;
      case 'Identifier':
        if (['crashReporter', 'autoUpdater'].includes(nameOf(node))) {
          problems.add(`uses ${nameOf(node)}`);
        }
        return;
      case 'Property':
        if (nameOf(node['key']) !== 'spellcheck') return;
        if (literalOf(node['value']) === false) spellcheckOff = true;
        if (literalOf(node['value']) === true) problems.add('switches the spell checker on');
        return;
      default:
    }
  });
  return { problems, spellcheckOff, sessionOff };
}

/** The `publish` keys below `value` that name a target. */
function publishTargets(value: unknown, at: string): string[] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, below]) =>
    key === 'publish' && below !== null ? [`${at}publish`] : publishTargets(below, `${at}${key}.`),
  );
}

/** Every broken rule, each in one line; empty for a clean repository. */
export function staticProblems(input: StaticInput): string[] {
  const shipped = shippedPackages(input.lockfile);
  const problems = [...shipped.problems];
  for (const name of shipped.names) {
    if (banned(name)) problems.push(`pnpm-lock.yaml: the shipped tree holds ${name}`);
  }
  const builder = JSON.parse(input.builderConfig) as { readonly publish?: unknown };
  const targets = publishTargets(builder, '');
  if (builder.publish !== null && targets.length === 0) targets.push('publish (not said)');
  for (const target of targets) {
    problems.push(`electron-builder.json: ${target}, where "publish": null is required`);
  }
  let spellcheckOff = false;
  let sessionOff = false;
  for (const [path, text] of Object.entries(input.sources)) {
    const read = readSource(path, text);
    if (path === SPELL_WINDOW) spellcheckOff = read.spellcheckOff;
    if (path === SPELL_SESSION) sessionOff = read.sessionOff;
    for (const problem of read.problems) {
      if (EXCEPTIONS.some(([file, what]) => file === path && what === problem)) continue;
      problems.push(`${path}: ${problem}`);
    }
  }
  if (!spellcheckOff) problems.push(`${SPELL_WINDOW}: does not set spellcheck: false`);
  if (!sessionOff) {
    problems.push(`${SPELL_SESSION}: does not call setSpellCheckerEnabled(false)`);
  }
  return problems;
}

/** The source files below `folder` that ship: no test and no type declaration. */
function sourcesBelow(root: string, folder: string): [string, string][] {
  if (!existsSync(join(root, folder))) return [];
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return sourcesBelow(root, path);
    if (!/\.[cm]?[jt]sx?$/.test(path) || /\.(test\.[cm]?[jt]sx?|d\.ts)$/.test(path)) return [];
    return [[path, readFileSync(join(root, path), 'utf8')] as [string, string]];
  });
}

/** Reads the repository at `root`. */
export function readStaticInput(root: string): StaticInput {
  return {
    lockfile: readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'),
    builderConfig: readFileSync(join(root, 'packages', 'app', 'electron-builder.json'), 'utf8'),
    sources: Object.fromEntries(SHIPPED.flatMap((name) => sourcesBelow(root, `${name}/src`))),
  };
}
