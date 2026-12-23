/**
 * `pnpm tools supply-chain`: the mechanical checks of docs/security/supply-chain.md.
 *
 * @remarks
 * Owns: reading `pnpm-lock.yaml`, `pnpm-workspace.yaml`, the workflows, `ci/images.json`,
 * `ci/node-checksums.txt` and `ci/supply-chain.json`, and the checks below.
 * Does not own: the incident list and the reviewed install scripts (`ci/supply-chain.json`), the
 * pnpm settings (`pnpm-workspace.yaml`), or the human steps of the procedure (the document).
 * Runs in: Node 24 and 26 only. Adds no dependency: the registry, GitHub and Docker Hub are read
 * with `fetch` and `git`, and the registry signatures are checked with `node:crypto`.
 *
 * Offline checks (the default; they run in `pnpm check`, read only files, take no time):
 * - every locked package has an integrity hash and is a registry release (no git, tarball or
 *   directory source);
 * - no locked package or workflow action is on the incident list;
 * - the pnpm settings that enforce the policy are all present (release age 7 days or more, no
 *   exotic sub-dependencies, strict builds, trust policy, exact versions, no build-everything), and
 *   pnpm skips the release age only for the exact versions the owner admitted.
 *
 * Online checks (`--online`; CI and the dependency-admitting task run them; they need the network):
 * - the registry's advisory database knows no advisory for any locked version (the bulk endpoint
 *   that `pnpm audit` uses, over every package, including pnpm itself);
 * - the registry signature of every version verifies against the registry's published keys, and
 *   the locked integrity equals the registry's;
 * - no version lost its provenance (an earlier version has a SLSA attestation and this one has none);
 * - no install script or `binding.gyp` unless pnpm allows the build or a person reviewed it;
 * - every version is at least as old as `minimumReleaseAge`, or an exception of the owner (a note);
 * - every pinned action SHA is the commit that the official tag points at (`git ls-remote`);
 * - `ci/node-checksums.txt` equals nodejs.org's SHASUMS256.txt for `.node-version` and `ci/second-node-version`;
 * - the container digest in `ci/images.json` is compared with Docker Hub's current official one.
 * Notes (not failures): a changed publisher, a version without provenance, a deprecated version,
 * a moved image tag.
 *
 * When the network is unreachable `--online` prints one line and exits 0, unless `--require-online`
 * is given (the CI job passes it, so a blocked network cannot look like a clean run).
 *
 * Usage: `pnpm tools supply-chain [--online] [--require-online] [--list]`.
 * `--list` prints one line per locked package (age, signature, provenance, install scripts, publisher).
 *
 * @see docs/security/supply-chain.md
 *
 * @packageDocumentation
 */
import { spawnSync } from 'node:child_process';
import { createVerify } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseYaml, type YamlValue } from './mini-yaml.ts';

/** One locked package version. */
export interface LockedPackage {
  readonly name: string;
  readonly version: string;
  readonly integrity: string | null;
  /** True for a git, tarball or directory source. */
  readonly exotic: boolean;
}

/** One finding: a failure exits non-zero, a note only prints. */
export interface Finding {
  readonly level: 'FAIL' | 'NOTE';
  readonly subject: string;
  readonly message: string;
}

/** One incident of `ci/supply-chain.json`. */
export interface Incident {
  readonly id: string;
  readonly date: string;
  readonly title: string;
  readonly source: string;
  /** Package name to the compromised versions, or `"*"` for every version. */
  readonly npm?: Readonly<Record<string, readonly string[] | '*'>>;
  /** Every package of these scopes is refused. */
  readonly npmScopes?: readonly string[];
  /** `owner/repo` of a GitHub Action that is refused at any ref. */
  readonly actions?: readonly string[];
}

/** The shape of `ci/supply-chain.json`. */
export interface Policy {
  readonly checked: string;
  readonly reviewedInstallScripts: Readonly<Record<string, string>>;
  /** `name@version` of a release the owner admitted before it was old enough, to who decided and why. */
  readonly releaseAgeExceptions: Readonly<Record<string, string>>;
  readonly incidents: readonly Incident[];
}

/** One `uses:` of a workflow or composite action. */
export interface ActionUse {
  readonly file: string;
  readonly repo: string;
  readonly ref: string;
  readonly tag: string | null;
}

const REGISTRY = 'https://registry.npmjs.org';
const SCRIPT_KEYS = ['preinstall', 'install', 'postinstall'] as const;

// Lockfile ---------------------------------------------------------------------------------

/**
 * Reads the `packages:` sections of `pnpm-lock.yaml` (it has one per document: the one for the pnpm
 * that `packageManager` names, then the project's). A line reader is enough: each entry is a
 * two-space key `name@version:` followed by a `resolution:` line.
 */
export function parseLockfile(text: string): LockedPackage[] {
  const found = new Map<string, LockedPackage>();
  let inPackages = false;
  let current: { name: string; version: string } | null = null;
  const finish = (integrity: string | null, exotic: boolean): void => {
    if (current === null) return;
    found.set(`${current.name}@${current.version}`, { ...current, integrity, exotic });
    current = null;
  };
  let integrity: string | null = null;
  let exotic = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      finish(integrity, exotic);
      inPackages = line === 'packages:';
      continue;
    }
    if (!inPackages) continue;
    const header = /^ {2}'?((?:@[^/@']+\/)?[^@']+)@([^':]+)'?:\s*$/.exec(line);
    if (header !== null) {
      finish(integrity, exotic);
      current = { name: header[1] ?? '', version: header[2] ?? '' };
      integrity = null;
      exotic = false;
      continue;
    }
    const resolution = /^ {4}resolution:\s*(.*)$/.exec(line);
    if (resolution !== null && current !== null) {
      const body = resolution[1] ?? '';
      integrity = /integrity:\s*(sha512-[A-Za-z0-9+/=]+)/.exec(body)?.[1] ?? null;
      exotic = /\b(tarball|repo|directory|commit|type):/.test(body);
    }
  }
  finish(integrity, exotic);
  return [...found.values()];
}

/** Incidents that name this package version. */
export function incidentsFor(policy: Policy, name: string, version: string): Incident[] {
  return policy.incidents.filter((incident) => {
    const versions = incident.npm?.[name];
    if (versions === '*' || versions?.includes(version) === true) return true;
    return (incident.npmScopes ?? []).some((scope) => name.startsWith(`${scope}/`));
  });
}

// Workflows --------------------------------------------------------------------------------

/** Every `uses:` of the workflows and local actions that is not a local path. */
export function readActionUses(root: string): ActionUse[] {
  const files: string[] = [];
  const workflows = join(root, '.github', 'workflows');
  if (existsSync(workflows))
    for (const f of readdirSync(workflows)) if (/\.ya?ml$/.test(f)) files.push(join(workflows, f));
  const actions = join(root, '.github', 'actions');
  if (existsSync(actions))
    for (const d of readdirSync(actions)) {
      const f = join(actions, d, 'action.yml');
      if (existsSync(f)) files.push(f);
    }
  const uses: ActionUse[] = [];
  for (const file of files) {
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = /^\s*(?:-\s+)?uses:\s*([^\s#]+)\s*(?:#\s*(\S+))?/.exec(line);
      const target = m?.[1];
      if (target === undefined || target.startsWith('./') || target.startsWith('docker://'))
        continue;
      const at = target.lastIndexOf('@');
      const path = at === -1 ? target : target.slice(0, at);
      uses.push({
        file: file.slice(root.length + 1).replaceAll('\\', '/'),
        repo: path.split('/').slice(0, 2).join('/'),
        ref: at === -1 ? '' : target.slice(at + 1),
        tag: m?.[2] ?? null,
      });
    }
  }
  return uses;
}

// Offline checks ---------------------------------------------------------------------------

/** Checks that need no network. Returns the findings and the locked packages. */
export function checkOffline(root: string): { findings: Finding[]; packages: LockedPackage[] } {
  const findings: Finding[] = [];
  const fail = (subject: string, message: string): void => {
    findings.push({ level: 'FAIL', subject, message });
  };
  const policy = JSON.parse(readFileSync(join(root, 'ci', 'supply-chain.json'), 'utf8')) as Policy;
  const packages = parseLockfile(readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'));
  if (packages.length === 0) fail('pnpm-lock.yaml', 'no packages found (is the file readable?)');

  for (const p of packages) {
    const id = `${p.name}@${p.version}`;
    if (p.exotic) fail(id, 'not a registry release (git, tarball or directory source)');
    else if (p.integrity === null) fail(id, 'no sha512 integrity in the lockfile');
    for (const incident of incidentsFor(policy, p.name, p.version))
      fail(id, `on the incident list: ${incident.id} (${incident.source})`);
  }

  for (const use of new Set(readActionUses(root).map((u) => `${u.repo}\t${u.file}`))) {
    const [repo = '', file = ''] = use.split('\t');
    for (const incident of policy.incidents)
      if ((incident.actions ?? []).includes(repo))
        fail(`${repo} in ${file}`, `on the incident list: ${incident.id} (${incident.source})`);
  }

  const settings = readSettings(root);
  if (typeof settings === 'string') fail('pnpm-workspace.yaml', settings);
  else findings.push(...settingFindings(settings, policy));
  return { findings, packages };
}

type Settings = Readonly<Record<string, YamlValue>>;

function readSettings(root: string): Settings | string {
  try {
    const value = parseYaml(readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8'));
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'not a mapping';
    return value;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

const MINIMUM_AGE_MINUTES = 10080;

function settingFindings(s: Settings, policy: Policy): Finding[] {
  const out: Finding[] = [];
  const need = (ok: boolean, setting: string, want: string): void => {
    if (!ok)
      out.push({
        level: 'FAIL',
        subject: `pnpm-workspace.yaml ${setting}`,
        message: `must be ${want}`,
      });
  };
  need(
    Number(s['minimumReleaseAge']) >= MINIMUM_AGE_MINUTES,
    'minimumReleaseAge',
    `${String(MINIMUM_AGE_MINUTES)} (7 days) or more`,
  );
  // Exact versions only: a bare package name would let every later release of it through.
  const excluded = s['minimumReleaseAgeExclude'] ?? [];
  const exceptions = Object.keys(policy.releaseAgeExceptions);
  need(
    Array.isArray(excluded) &&
      excluded.length === exceptions.length &&
      excluded.every(
        (e) => typeof e === 'string' && /.@\d+\.\d+\.\d+$/.test(e) && exceptions.includes(e),
      ),
    'minimumReleaseAgeExclude',
    'exactly the versions of releaseAgeExceptions in ci/supply-chain.json (absent when there are none)',
  );
  need(s['blockExoticSubdeps'] === true, 'blockExoticSubdeps', 'true');
  need(s['strictDepBuilds'] === true, 'strictDepBuilds', 'true');
  need(s['trustPolicy'] === 'no-downgrade', 'trustPolicy', 'no-downgrade');
  need(s['savePrefix'] === '', 'savePrefix', "'' (exact versions)");
  need(
    s['dangerouslyAllowAllBuilds'] === undefined || s['dangerouslyAllowAllBuilds'] === false,
    'dangerouslyAllowAllBuilds',
    'absent or false',
  );
  const catalog = s['catalog'];
  if (typeof catalog === 'object' && catalog !== null && !Array.isArray(catalog))
    for (const [name, range] of Object.entries(catalog))
      need(
        // `npm:<package>@<exact version>` is an alias (STD-TS-02: `typescript` is the TypeScript 6 package).
        typeof range === 'string' &&
          /^(?:npm:(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+@)?\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(range),
        `catalog '${name}'`,
        'an exact version (or npm:<package>@<exact version>)',
      );
  return out;
}

/** The packages whose build pnpm may run, from `allowBuilds`. */
export function allowedBuilds(root: string): string[] {
  const settings = readSettings(root);
  if (typeof settings === 'string') return [];
  const value = settings['allowBuilds'];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
  return Object.entries(value)
    .filter(([, v]) => v === true)
    .map(([k]) => k);
}

// Online checks ----------------------------------------------------------------------------

interface RegistryVersion {
  readonly dist?: {
    readonly integrity?: string;
    readonly signatures?: readonly { readonly keyid: string; readonly sig: string }[];
    readonly attestations?: unknown;
  };
  readonly scripts?: Readonly<Record<string, string>>;
  readonly gypfile?: boolean;
  readonly deprecated?: string;
  readonly _npmUser?: { readonly name?: string };
}
interface Packument {
  readonly versions?: Readonly<Record<string, RegistryVersion>>;
  readonly time?: Readonly<Record<string, string>>;
}
interface RegistryKey {
  readonly keyid: string;
  readonly key: string;
  readonly expires: string | null;
}
interface Advisory {
  readonly id: number;
  readonly url: string;
  readonly title: string;
  readonly severity: string;
  readonly vulnerable_versions: string;
}

async function getText(
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
): Promise<string> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${String(response.status)}`);
  return response.text();
}

const registryPath = (name: string): string => `${REGISTRY}/${name.replace('/', '%2f')}`;

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    for (let i = next++; i < items.length; i = next++) results[i] = await fn(items[i] as T);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** What the online check learned about one locked package, for `--list`. */
interface PackageReport {
  readonly id: string;
  readonly line: string;
}

async function checkRegistry(
  packages: readonly LockedPackage[],
  policy: Policy,
  allowed: readonly string[],
  minimumAgeMinutes: number,
  now: number,
): Promise<{ findings: Finding[]; reports: PackageReport[] }> {
  const findings: Finding[] = [];
  const add = (level: Finding['level'], subject: string, message: string): void => {
    findings.push({ level, subject, message });
  };

  const keys = (JSON.parse(await getText(`${REGISTRY}/-/npm/v1/keys`)) as { keys: RegistryKey[] })
    .keys;

  // Advisories: one bulk request, the endpoint behind `pnpm audit`.
  const body: Record<string, string[]> = {};
  for (const p of packages) (body[p.name] ??= []).push(p.version);
  const advisories = JSON.parse(
    await getText(`${REGISTRY}/-/npm/v1/security/advisories/bulk`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  ) as Record<string, Advisory[]>;
  for (const [name, list] of Object.entries(advisories))
    for (const a of list)
      add(
        'FAIL',
        name,
        `advisory ${String(a.id)} ${a.severity}: ${a.title} (${a.vulnerable_versions}) ${a.url}`,
      );

  const names = [...new Set(packages.map((p) => p.name))];
  const packuments = new Map<string, Packument>();
  await mapLimit(names, 8, async (name) => {
    packuments.set(name, JSON.parse(await getText(registryPath(name))) as Packument);
  });

  const reports: PackageReport[] = [];
  for (const p of packages) {
    const id = `${p.name}@${p.version}`;
    const packument = packuments.get(p.name);
    const doc = packument?.versions?.[p.version];
    const published = packument?.time?.[p.version];
    if (packument === undefined || doc === undefined || published === undefined) {
      add('FAIL', id, 'the registry has no such version');
      continue;
    }

    // Integrity and registry signature.
    const integrity = doc.dist?.integrity;
    if (integrity !== p.integrity)
      add('FAIL', id, `lockfile integrity differs from the registry's (${integrity ?? 'none'})`);
    let signature = 'none';
    const signatures = doc.dist?.signatures ?? [];
    if (signatures.length === 0) add('FAIL', id, 'no registry signature');
    for (const s of signatures) {
      const key = keys.find((k) => k.keyid === s.keyid);
      if (key === undefined) {
        add('FAIL', id, `signed with an unknown registry key ${s.keyid}`);
        continue;
      }
      const verifier = createVerify('SHA256');
      verifier.update(`${id}:${integrity ?? ''}`);
      const pem = `-----BEGIN PUBLIC KEY-----\n${key.key}\n-----END PUBLIC KEY-----`;
      if (!verifier.verify(pem, s.sig, 'base64'))
        add('FAIL', id, `registry signature ${s.keyid} does not verify`);
      else if (key.expires !== null && Date.parse(published) > Date.parse(key.expires))
        add('FAIL', id, `signed with a key that had expired (${key.expires})`);
      else signature = 'ok';
    }

    // Provenance: a downgrade fails, plain absence is a note.
    const attested = doc.dist?.attestations !== undefined;
    const earlierAttested = Object.entries(packument.versions ?? {}).filter(
      ([v, d]) =>
        v !== p.version &&
        d.dist?.attestations !== undefined &&
        Date.parse(packument.time?.[v] ?? '') < Date.parse(published),
    );
    if (!attested && earlierAttested.length > 0)
      add(
        'FAIL',
        id,
        `no provenance, but ${String(earlierAttested.length)} earlier versions have it (downgrade)`,
      );
    else if (!attested)
      add('NOTE', id, 'published without provenance (and no earlier version has it)');

    // Install scripts, including a binding.gyp that node-gyp runs without any script.
    const scripts = SCRIPT_KEYS.filter((k) => doc.scripts?.[k] !== undefined);
    if (doc.gypfile === true) scripts.push('install');
    let scriptState = 'none';
    if (scripts.length > 0) {
      const reviewed = policy.reviewedInstallScripts[id];
      if (reviewed !== undefined) {
        scriptState = 'reviewed';
        add('NOTE', id, `install script (${scripts.join(', ')}), reviewed: ${reviewed}`);
      } else if (allowed.includes(p.name)) {
        scriptState = 'allowed';
        add('NOTE', id, `install script (${scripts.join(', ')}), allowed by allowBuilds`);
      } else {
        scriptState = 'UNREVIEWED';
        add(
          'FAIL',
          id,
          `install script or binding.gyp (${scripts.join(', ')}) that nobody allowed`,
        );
      }
    }

    // Release age.
    const ageDays = (now - Date.parse(published)) / 86400000;
    const exception = policy.releaseAgeExceptions[id];
    if (ageDays * 1440 < minimumAgeMinutes)
      add(
        exception === undefined ? 'FAIL' : 'NOTE',
        id,
        `published ${ageDays.toFixed(1)} days ago, younger than the release age${exception === undefined ? '' : `; exception: ${exception}`}`,
      );
    else if (exception !== undefined)
      add('NOTE', id, 'old enough now: recheck it and remove its release-age exception');

    // Publisher change against the release just before.
    const publisher = doc._npmUser?.name ?? '?';
    const before = Object.entries(packument.versions ?? {})
      .filter(([v]) => Date.parse(packument.time?.[v] ?? '') < Date.parse(published))
      .sort(
        (a, b) =>
          Date.parse(packument.time?.[b[0]] ?? '') - Date.parse(packument.time?.[a[0]] ?? ''),
      )[0];
    const previousPublisher = before?.[1]._npmUser?.name;
    if (previousPublisher !== undefined && previousPublisher !== publisher)
      add(
        'NOTE',
        id,
        `publisher ${publisher} differs from the previous release ${before?.[0] ?? ''} (${previousPublisher})`,
      );
    if (doc.deprecated !== undefined) add('NOTE', id, `deprecated: ${doc.deprecated}`);

    reports.push({
      id,
      line: `${id.padEnd(48)} age=${ageDays.toFixed(0).padStart(4)}d sig=${signature} provenance=${attested ? 'yes' : 'no '} scripts=${scriptState} by=${publisher}`,
    });
  }
  return { findings, reports };
}

function checkActions(root: string): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const use of readActionUses(root)) {
    const key = `${use.repo}@${use.ref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (use.tag === null) {
      findings.push({
        level: 'FAIL',
        subject: key,
        message: `no "# vX.Y.Z" comment in ${use.file}`,
      });
      continue;
    }
    const result = spawnSync(
      'git',
      [
        'ls-remote',
        `https://github.com/${use.repo}.git`,
        `refs/tags/${use.tag}`,
        `refs/tags/${use.tag}^{}`,
      ],
      { encoding: 'utf8', timeout: 60000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } },
    );
    if (result.status !== 0) {
      findings.push({
        level: 'NOTE',
        subject: key,
        message: `git ls-remote failed, tag not checked: ${result.stderr.trim()}`,
      });
      continue;
    }
    const refs = new Map(
      result.stdout
        .split('\n')
        .filter(Boolean)
        .map((l) => l.split('\t') as [string, string])
        .map(([sha, ref]) => [ref, sha]),
    );
    const official = refs.get(`refs/tags/${use.tag}^{}`) ?? refs.get(`refs/tags/${use.tag}`);
    if (official === undefined)
      findings.push({
        level: 'FAIL',
        subject: key,
        message: `the official repository has no tag ${use.tag}`,
      });
    else if (official !== use.ref)
      findings.push({
        level: 'FAIL',
        subject: key,
        message: `${use.tag} points at ${official} in the official repository, not at the pinned commit`,
      });
  }
  return findings;
}

async function checkNode(root: string): Promise<Finding[]> {
  const lines = readFileSync(join(root, 'ci', 'node-checksums.txt'), 'utf8').split(/\r?\n/);
  const findings: Finding[] = [];
  for (const file of ['.node-version', 'ci/second-node-version']) {
    const version = readFileSync(join(root, file), 'utf8').trim();
    const official = await getText(`https://nodejs.org/dist/v${version}/SHASUMS256.txt`);
    const pinned = lines.filter((line) => line.includes(` node-v${version}-`));
    if (pinned.length === 0) {
      findings.push({
        level: 'FAIL',
        subject: `node ${version}`,
        message: 'has no pinned checksum',
      });
    }
    for (const line of pinned) {
      const [sum, archive] = line.trim().split(/\s+/);
      const match = official.split('\n').find((l) => l.trim().endsWith(` ${archive ?? ''}`));
      if (match === undefined || match.split(/\s+/)[0] !== sum)
        findings.push({
          level: 'FAIL',
          subject: `node ${archive ?? '?'}`,
          message: 'checksum differs from nodejs.org SHASUMS256.txt',
        });
    }
  }
  return findings;
}

async function checkImages(root: string): Promise<Finding[]> {
  const images = JSON.parse(readFileSync(join(root, 'ci', 'images.json'), 'utf8')) as {
    containers: Record<string, { digest: string }>;
  };
  const findings: Finding[] = [];
  for (const [reference, { digest }] of Object.entries(images.containers)) {
    const [repo, tag] = reference.split(':');
    const current = (
      JSON.parse(
        await getText(
          `https://hub.docker.com/v2/repositories/library/${repo ?? ''}/tags/${tag ?? ''}`,
        ),
      ) as { digest?: string }
    ).digest;
    if (current !== digest)
      findings.push({
        level: 'NOTE',
        subject: reference,
        message: `Docker Hub's official ${reference} is now ${current ?? 'unknown'}; the pinned ${digest} is an older build (update it in its own pull request)`,
      });
  }
  return findings;
}

/** Failures one per line; notes with the same message are joined (the 20 TypeScript binaries say the same thing). */
export function render(findings: readonly Finding[], all: boolean): string[] {
  const lines: string[] = [];
  const notes = new Map<string, string[]>();
  for (const f of findings) {
    if (f.level === 'FAIL') lines.push(`FAIL  ${f.subject}: ${f.message}`);
    else notes.set(f.message, [...(notes.get(f.message) ?? []), f.subject]);
  }
  for (const [message, subjects] of notes) {
    const shown = all || subjects.length <= 3 ? subjects : [...subjects.slice(0, 3), '...'];
    lines.push(
      subjects.length === 1
        ? `NOTE  ${subjects[0] ?? ''}: ${message}`
        : `NOTE  ${message} (${String(subjects.length)}: ${shown.join(', ')})`,
    );
  }
  return lines;
}

// Command ----------------------------------------------------------------------------------

/** Runs the command. Returns the lines to print and the exit status. */
export async function runSupplyChain(
  root: string,
  args: readonly string[],
  now: number = Date.now(),
): Promise<{ output: string[]; status: number }> {
  const known = ['--online', '--require-online', '--list'];
  const bad = args.filter((a) => !known.includes(a));
  if (bad.length > 0)
    throw new Error(`supply-chain: unknown option ${bad.join(' ')}; use ${known.join(' ')}`);
  const online = args.includes('--online') || args.includes('--require-online');

  const output: string[] = [];
  const { findings, packages } = checkOffline(root);
  const policy = JSON.parse(readFileSync(join(root, 'ci', 'supply-chain.json'), 'utf8')) as Policy;
  output.push(
    `supply-chain: ${String(packages.length)} locked packages, ${String(policy.incidents.length)} incidents on the list (checked ${policy.checked})`,
  );

  if (online) {
    try {
      const minutes = Number(
        readSettings(root) instanceof Object
          ? (readSettings(root) as Settings)['minimumReleaseAge']
          : MINIMUM_AGE_MINUTES,
      );
      const registry = await checkRegistry(
        packages,
        policy,
        allowedBuilds(root),
        Number.isFinite(minutes) ? minutes : MINIMUM_AGE_MINUTES,
        now,
      );
      findings.push(
        ...registry.findings,
        ...checkActions(root),
        ...(await checkNode(root)),
        ...(await checkImages(root)),
      );
      if (args.includes('--list')) output.push(...registry.reports.map((r) => r.line));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (args.includes('--require-online')) {
        findings.push({
          level: 'FAIL',
          subject: 'network',
          message: `the online checks could not run: ${reason}`,
        });
      } else {
        output.push(`supply-chain: network unreachable, online checks skipped (${reason})`);
      }
    }
  } else if (args.includes('--list')) {
    output.push('supply-chain: --list needs --online');
  } else {
    output.push(
      'supply-chain: offline checks only; run with --online before admitting a dependency',
    );
  }

  output.push(...render(findings, args.includes('--list')));
  const failures = findings.filter((f) => f.level === 'FAIL').length;
  output.push(failures === 0 ? 'supply-chain: ok' : `supply-chain: ${String(failures)} failure(s)`);
  return { output, status: failures === 0 ? 0 : 1 };
}
