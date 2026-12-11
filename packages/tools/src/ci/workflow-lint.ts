/**
 * `pnpm tools workflow-lint`: the public-repository rules for the CI workflows.
 *
 * @remarks
 * Owns: the seven rules below, the list of files they read, and the failing fixture of each rule.
 * Does not own: the content of the workflows (`.github/workflows/`), the runner labels and the
 * container digest (`ci/images.json`), or YAML parsing (`mini-yaml.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The repository is public and everything pushed is published (shared decisions 2.10; M0 plan 11.6).
 * Rules, by id:
 * - `permissions-read-all`: a workflow starts with `permissions: read-all`; a job widens only by
 *   listing scopes, never `write-all`.
 * - `no-pull-request-target`: no workflow uses the `pull_request_target` trigger.
 * - `no-secrets-on-pull-request`: a workflow that a pull request or a branch push can run reads no
 *   secret other than the automatic `GITHUB_TOKEN`, and never `secrets: inherit`.
 * - `action-pinned`: every `uses:` is a full 40-hex commit hash with `# vX.Y.Z` after it (a local
 *   `./` path is the one exception; `docker://` is refused).
 * - `checkout-no-credentials`: `actions/checkout` runs with `persist-credentials: false`.
 * - `runner-label`: `runs-on` is a literal label listed in `ci/images.json` (never `-latest`).
 * - `container-digest`: a job on a Linux runner runs in a container whose image is written
 *   `name@sha256:...` exactly as `ci/images.json` has it.
 * Each rule has a failing fixture in `fixtures/workflow-lint/<rule>.yml` (STD-TEST-15); the command
 * fails when a fixture does not trigger its rule, and when the passing fixture `ok.yml` is flagged.
 *
 * @see docs/plans/M00-foundations.md section 11.6
 *
 * @packageDocumentation
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseYaml, stripComment, YamlError, type YamlValue } from './mini-yaml.ts';

/** The rule ids, plus `parse-error` for a file the subset parser refuses. */
export const RULES = [
  'permissions-read-all',
  'no-pull-request-target',
  'no-secrets-on-pull-request',
  'action-pinned',
  'checkout-no-credentials',
  'runner-label',
  'container-digest',
] as const;

/** A rule id. */
export type RuleId = (typeof RULES)[number] | 'parse-error';

/** One broken rule in one file. */
export interface Finding {
  readonly file: string;
  readonly rule: RuleId;
  readonly message: string;
}

/** The shape of `ci/images.json` that the lint reads. */
export interface Images {
  readonly runners: readonly string[];
  readonly containers: Readonly<Record<string, { readonly digest: string }>>;
}

/** What kind of file is being linted: a workflow, or a composite action. */
export type FileKind = 'workflow' | 'action';

type Mapping = Record<string, YamlValue>;

function isMapping(v: YamlValue | undefined): v is Mapping {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const FULL_HASH = /^[0-9a-f]{40}$/;
const USES_LINE = /^\s*(?:-\s+)?uses:\s*([^\s#]+)\s*(?:#\s*(.*))?$/;
const VERSION_COMMENT = /^v\d+\.\d+\.\d+\S*$/;

/** Lints one file. `text` is the file content; `images` is `ci/images.json`. */
export function lintFile(
  file: string,
  kind: FileKind,
  text: string,
  images: Images,
): readonly Finding[] {
  const findings: Finding[] = [];
  const add = (rule: RuleId, message: string): void => {
    findings.push({ file, rule, message });
  };

  let doc: YamlValue;
  try {
    doc = parseYaml(text);
  } catch (error) {
    if (error instanceof YamlError) {
      add('parse-error', error.message);
      return findings;
    }
    throw error;
  }
  if (!isMapping(doc)) {
    add('parse-error', 'the file is not a YAML mapping');
    return findings;
  }

  // Rules that read lines: every `uses:` (pinning) and every secret reference.
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const usesSeen = new Set<string>();
  lines.forEach((line, index) => {
    const match = USES_LINE.exec(line);
    if (match === null) return;
    const value = match[1] ?? '';
    usesSeen.add(value);
    checkUses(value, match[2], index + 1, add);
  });
  for (const value of collectUses(doc)) {
    if (!usesSeen.has(value)) {
      add(
        'action-pinned',
        `uses: ${value} is not written as a plain \`uses: owner/repo@<hash> # vX.Y.Z\` line`,
      );
    }
  }

  // Rules that read the tree.
  for (const step of allSteps(doc)) {
    const uses = step['uses'];
    if (typeof uses === 'string' && uses.startsWith('actions/checkout@')) {
      const withBlock = step['with'];
      const persist = isMapping(withBlock) ? withBlock['persist-credentials'] : undefined;
      if (persist !== false) {
        add('checkout-no-credentials', `${uses} needs \`with: persist-credentials: false\``);
      }
    }
  }

  if (kind === 'workflow') lintWorkflowOnly(doc, lines, images, add);
  return findings;
}

function checkUses(
  value: string,
  comment: string | undefined,
  lineNo: number,
  add: (rule: RuleId, message: string) => void,
): void {
  if (value.startsWith('./')) return; // a workflow or action of this repository
  if (value.startsWith('docker://')) {
    add(
      'action-pinned',
      `line ${String(lineNo)}: ${value} is a docker action; pin an action by commit hash`,
    );
    return;
  }
  const at = value.lastIndexOf('@');
  const ref = at === -1 ? '' : value.slice(at + 1);
  if (!FULL_HASH.test(ref)) {
    add(
      'action-pinned',
      `line ${String(lineNo)}: ${value} is not pinned by a full 40-character commit hash`,
    );
    return;
  }
  if (comment === undefined || !VERSION_COMMENT.test(comment.trim())) {
    add(
      'action-pinned',
      `line ${String(lineNo)}: ${value} needs its version after it, as \`# vX.Y.Z\``,
    );
  }
}

function collectUses(node: YamlValue): string[] {
  const out: string[] = [];
  if (Array.isArray(node)) {
    for (const item of node) out.push(...collectUses(item));
  } else if (isMapping(node)) {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'uses' && typeof value === 'string') out.push(value);
      else out.push(...collectUses(value));
    }
  }
  return out;
}

/** Steps of every job (workflow) or of the composite action itself. */
function allSteps(doc: Mapping): Mapping[] {
  const lists: YamlValue[] = [];
  const jobs = doc['jobs'];
  if (isMapping(jobs)) {
    for (const job of Object.values(jobs)) if (isMapping(job)) lists.push(job['steps'] ?? null);
  }
  const runs = doc['runs'];
  if (isMapping(runs)) lists.push(runs['steps'] ?? null);
  const steps: Mapping[] = [];
  for (const list of lists) {
    if (Array.isArray(list)) for (const s of list) if (isMapping(s)) steps.push(s);
  }
  return steps;
}

function triggers(doc: Mapping): { names: string[]; on: YamlValue } {
  const on = doc['on'] ?? null;
  if (typeof on === 'string') return { names: [on], on };
  if (Array.isArray(on)) return { names: on.filter((x): x is string => typeof x === 'string'), on };
  if (isMapping(on)) return { names: Object.keys(on), on };
  return { names: [], on };
}

function lintWorkflowOnly(
  doc: Mapping,
  lines: readonly string[],
  images: Images,
  add: (rule: RuleId, message: string) => void,
): void {
  // permissions-read-all
  if (doc['permissions'] !== 'read-all') {
    add('permissions-read-all', 'the workflow must start with `permissions: read-all`');
  }
  const jobs = isMapping(doc['jobs']) ? doc['jobs'] : {};
  for (const [id, job] of Object.entries(jobs)) {
    if (!isMapping(job)) continue;
    const permissions = job['permissions'];
    if (permissions === 'write-all' || permissions === 'read-all') {
      add(
        'permissions-read-all',
        `job ${id}: list the scopes it widens; do not write ${permissions}`,
      );
    }
  }

  // no-pull-request-target
  const { names, on } = triggers(doc);
  if (names.includes('pull_request_target')) {
    add(
      'no-pull-request-target',
      'the pull_request_target trigger is not allowed in this repository',
    );
  }

  // no-secrets-on-pull-request: a pull request, a reusable workflow or a branch push can reach it.
  const push = isMapping(on) ? on['push'] : null;
  const pushBranches = isMapping(push) ? push['branches'] : null;
  const mainOnly =
    Array.isArray(pushBranches) && pushBranches.length === 1 && pushBranches[0] === 'main';
  const reachable =
    names.includes('pull_request') ||
    names.includes('workflow_call') ||
    (names.includes('push') && !mainOnly);
  if (reachable) {
    const code = lines.map((line) => stripComment(line)).join('\n');
    for (const match of code.matchAll(/\bsecrets\.([A-Za-z0-9_]+)/g)) {
      if (match[1] !== 'GITHUB_TOKEN') {
        add(
          'no-secrets-on-pull-request',
          `reads secrets.${match[1] ?? ''}, which a pull request can reach`,
        );
      }
    }
    if (/\bsecrets:\s*inherit\b/.test(code)) {
      add(
        'no-secrets-on-pull-request',
        '`secrets: inherit` hands every secret to a reusable workflow',
      );
    }
  }

  // runner-label and container-digest
  for (const [id, job] of Object.entries(jobs)) {
    if (!isMapping(job)) continue;
    const runsOn = job['runs-on'];
    if (runsOn === undefined) continue; // a job that calls a reusable workflow has none
    const labels = typeof runsOn === 'string' ? [runsOn] : Array.isArray(runsOn) ? runsOn : [];
    if (labels.length === 0) {
      add('runner-label', `job ${id}: runs-on must be one literal label from ci/images.json`);
    }
    for (const label of labels) {
      if (typeof label !== 'string' || !images.runners.includes(label)) {
        add(
          'runner-label',
          `job ${id}: runs-on ${typeof label === 'string' ? label : JSON.stringify(label)} is not one of ${images.runners.join(', ')} (ci/images.json)`,
        );
      }
    }
    const onLinux = labels.some((label) => typeof label === 'string' && label.startsWith('ubuntu'));
    const container = job['container'];
    const image =
      typeof container === 'string' ? container : isMapping(container) ? container['image'] : null;
    if (typeof image !== 'string') {
      if (onLinux) {
        add(
          'container-digest',
          `job ${id}: a Linux job runs in the pinned ubuntu container (ci/images.json)`,
        );
      }
      continue;
    }
    const at = image.indexOf('@');
    const name = at === -1 ? image : image.slice(0, at);
    const want = images.containers[name]?.digest;
    if (want === undefined) {
      add('container-digest', `job ${id}: image ${name} is not listed in ci/images.json`);
    } else if (image !== `${name}@${want}`) {
      add('container-digest', `job ${id}: image must be written ${name}@${want}`);
    }
  }
}

/** Reads `ci/images.json` from the repository root. */
export function readImages(root: string): Images {
  const parsed: unknown = JSON.parse(readFileSync(join(root, 'ci', 'images.json'), 'utf8'));
  const data = parsed as { runners?: unknown; containers?: unknown };
  if (
    !Array.isArray(data.runners) ||
    typeof data.containers !== 'object' ||
    data.containers === null
  ) {
    throw new Error('ci/images.json needs "runners" (an array) and "containers" (an object)');
  }
  return {
    runners: data.runners as string[],
    containers: data.containers as Images['containers'],
  };
}

/** The workflow and composite-action files the rules read, relative to the root. */
export function listFiles(root: string): { path: string; kind: FileKind }[] {
  const out: { path: string; kind: FileKind }[] = [];
  const workflows = join(root, '.github', 'workflows');
  if (existsSync(workflows)) {
    for (const name of readdirSync(workflows).sort()) {
      if (/\.ya?ml$/.test(name)) out.push({ path: `.github/workflows/${name}`, kind: 'workflow' });
    }
  }
  const actions = join(root, '.github', 'actions');
  if (existsSync(actions)) {
    for (const dir of readdirSync(actions).sort()) {
      for (const name of ['action.yml', 'action.yaml']) {
        if (existsSync(join(actions, dir, name))) {
          out.push({ path: `.github/actions/${dir}/${name}`, kind: 'action' });
        }
      }
    }
  }
  return out;
}

const FIXTURES = 'packages/tools/src/ci/fixtures/workflow-lint';

/**
 * Lints the repository and checks the fixtures; returns the lines to print and the exit status.
 * The fixtures are linted against a fixed `Images` value, so they do not move with `ci/images.json`.
 */
export function runWorkflowLint(root: string): { output: string[]; status: number } {
  const output: string[] = [];
  let status = 0;
  const images = readImages(root);

  const files = listFiles(root);
  if (files.length === 0) {
    output.push('workflow-lint: FAILED: no workflow files under .github/workflows');
    return { output, status: 1 };
  }
  let count = 0;
  for (const { path, kind } of files) {
    const findings = lintFile(path, kind, readFileSync(join(root, path), 'utf8'), images);
    for (const f of findings) output.push(`${f.file}: [${f.rule}] ${f.message}`);
    if (findings.length > 0) status = 1;
    count++;
  }
  output.push(
    `workflow-lint: ${String(count)} file(s) read, ${status === 0 ? 'no findings' : 'FINDINGS above'}`,
  );

  // The failing fixtures: one per rule, and a passing one.
  const fixtureImages: Images = {
    runners: ['ubuntu-24.04', 'windows-2022'],
    containers: {
      'ubuntu:22.04': {
        digest: 'sha256:0000000000000000000000000000000000000000000000000000000000000000',
      },
    },
  };
  const dir = join(root, FIXTURES);
  const present = new Set(readdirSync(dir).map((n) => basename(n, '.yml')));
  for (const rule of [...RULES, 'parse-error', 'ok'] as const) {
    if (!present.has(rule)) {
      output.push(`workflow-lint: FAILED: fixture ${FIXTURES}/${rule}.yml is missing`);
      status = 1;
      continue;
    }
    const path = `${FIXTURES}/${rule}.yml`;
    const findings = lintFile(
      path,
      'workflow',
      readFileSync(join(root, path), 'utf8'),
      fixtureImages,
    );
    const rules = new Set(findings.map((f) => f.rule));
    if (rule === 'ok' && findings.length > 0) {
      output.push(
        `workflow-lint: FAILED: the passing fixture is flagged: ${findings[0]?.message ?? ''}`,
      );
      status = 1;
    } else if (rule !== 'ok' && !rules.has(rule)) {
      output.push(`workflow-lint: FAILED: fixture ${path} does not trigger ${rule}`);
      status = 1;
    }
  }
  output.push(
    `workflow-lint: ${String(RULES.length + 2)} fixture(s) checked, ${status === 0 ? 'ok' : 'FAILED'}`,
  );
  return { output, status };
}
