/**
 * Which packages of `pnpm-lock.yaml` ship: what the application's `dependencies` reach, and the build
 * tools that put code of their own into the bundle.
 *
 * @remarks
 * Owns: reading the lockfile's project document, the walk from the shipped importers (the
 * `dependencies` of `app`, `domain`, `terrain`, `sim`, `symbology` and `packs`, followed to the end) and the
 * names of the build helpers.
 * Does not own: what is asked of those packages (`report.ts` for licences and the bundle,
 * `../offline/static-checks.ts` for network clients).
 * Runs in: Node 24 and 26 only.
 *
 * The lockfile is read by lines: pnpm writes it with two-space steps, the project's document last.
 */

/** The importers whose `dependencies` are bundled into the application. */
export const SHIPPED_IMPORTERS = ['app', 'domain', 'terrain', 'sim', 'symbology', 'packs'].map(
  (name) => `packages/${name}`,
);

/**
 * Development tools of `packages/app` whose own code the build writes into the bundle: Vite's preload
 * helper, the runtime helpers of its bundler, and electron-vite's worker loader.
 */
export const BUILD_HELPERS = ['vite', 'rolldown', 'electron-vite'] as const;

const unquote = (text: string): string => text.replace(/^'(.*)'$/, '$1');

/** `name@version` of a package key, without the peers in brackets. */
const plain = (key: string): string => key.replace(/\(.*$/, '');

/** The name in `name@version`. */
export const nameOfKey = (key: string): string => key.slice(0, key.indexOf('@', 1));

interface Lockfile {
  /** Importer, then `dependencies` or `devDependencies`, to the snapshot keys. */
  readonly importers: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>;
  /** Snapshot key to the keys it depends on. */
  readonly snapshots: ReadonlyMap<string, readonly string[]>;
}

function readLockfile(text: string): Lockfile {
  const document = text.replace(/\r\n/g, '\n').split(/^---$/m).at(-1) ?? '';
  const importers = new Map<string, Map<string, string[]>>();
  const snapshots = new Map<string, string[]>();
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
      if (section === 'importers') importers.set(entry, new Map());
    } else if (indent === 4) group = key;
    else if (section === 'snapshots' && indent === 6 && /^(optionalD|d)ependencies$/.test(group)) {
      const next = keyOf(key, unquote(rawValue));
      if (next !== undefined) snapshots.get(entry)?.push(next);
    } else if (section === 'importers' && /^(devD|d)ependencies$/.test(group)) {
      if (indent === 6) dependency = key;
      else if (indent === 8 && key === 'version') {
        const next = keyOf(dependency, unquote(rawValue));
        const groups = importers.get(entry);
        if (next !== undefined) groups?.set(group, [...(groups.get(group) ?? []), next]);
      }
    }
  }
  return { importers, snapshots };
}

/** The shipped packages of a lockfile. */
export interface ShippedPackages {
  /** `name@version` of every package that the shipped importers reach through `dependencies`. */
  readonly keys: ReadonlySet<string>;
  /** `name@version` of the build helpers, as `packages/app` resolves them. */
  readonly helpers: ReadonlySet<string>;
  /** What could not be followed, each in one line. */
  readonly problems: readonly string[];
}

/** Reads the shipped packages from the text of `pnpm-lock.yaml`. */
export function shippedPackages(lockfile: string): ShippedPackages {
  const { importers, snapshots } = readLockfile(lockfile);
  const roots = SHIPPED_IMPORTERS.flatMap((name) => importers.get(name)?.get('dependencies') ?? []);
  const keys = new Set<string>();
  const problems: string[] = [];
  const seen = new Set<string>();
  const queue = [...roots];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (seen.has(next)) continue;
    seen.add(next);
    keys.add(plain(next));
    const further = snapshots.get(next);
    if (further === undefined) problems.push(`pnpm-lock.yaml: no snapshot of ${next} to follow`);
    else queue.push(...further);
  }
  if (roots.length === 0) problems.push('pnpm-lock.yaml: no shipped dependency found');

  // electron-vite and Vite are dependencies of `app`; the bundler is a dependency of Vite.
  const tools = importers.get('packages/app')?.get('devDependencies') ?? [];
  const direct = tools.filter((key) =>
    (BUILD_HELPERS as readonly string[]).includes(nameOfKey(key)),
  );
  // Only Vite's: electron-vite depends on a bundler of its own, which builds nothing that ships.
  const bundlers = direct
    .filter((key) => nameOfKey(key) === 'vite')
    .flatMap((key) => snapshots.get(key) ?? [])
    .filter((key) => nameOfKey(key) === 'rolldown');
  const helpers = new Set([...direct, ...bundlers].map(plain));
  return { keys, helpers, problems };
}
