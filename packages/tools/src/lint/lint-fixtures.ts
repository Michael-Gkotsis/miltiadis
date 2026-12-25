/**
 * `pnpm tools lint-fixtures`: every local lint rule fails on its fixture, as intended.
 *
 * @remarks
 * Owns: the fixture check of STD-TEST-15 and the exit item "ESLint with every fixture failing as intended" (M0
 * plan 9.1 and 13). It runs the blocks of `eslint-plugin-local/config.js` (the same array `eslint.config.js`
 * uses, with the JSDoc blocks) over each file in `eslint-plugin-local/fixtures/` as if the file sat at the
 * path its first line names, and compares the reports with the markers in the file. It also runs Steiger over
 * the tree `fixtures/steiger/`, which breaks the Feature-Sliced Design rules on purpose, so a change that
 * stops a rule from seeing anything fails here (M00-T16).
 * Does not own: the rules themselves, or the lint of the real tree (`pnpm exec eslint .`, `steiger`).
 * Runs in: Node 24 and 26 only.
 *
 * A fixture file starts with `// @path <repository path>` (where the linter believes the file is); a further
 * `// @path` line starts another virtual file in the same fixture. A line `// @fails <rule> [message id or
 * fragment]` (inside a doc comment ` * // @fails ...`) says that the next code line is reported by that rule:
 * for a `local/` rule the second word is the message id; for a core rule it is a fragment of the message (it
 * may be empty). Every code line without a marker must pass: that is how a fixture holds its passing cases. A
 * marker that is not reported, or a report without a marker, fails the check. The check also fails when a rule
 * of the local blocks, one of its message ids or one of the restrictions of `no-restricted-*` has no failing
 * fixture, so a new rule cannot join without one.
 *
 * @see docs/plans/M00-foundations.md section 9.1
 *
 * @packageDocumentation
 */
import { Linter } from 'eslint';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLUGIN_DIR = 'packages/tools/eslint-plugin-local';
const RESTRICTION_RULES = [
  'no-restricted-globals',
  'no-restricted-syntax',
  'no-restricted-imports',
];

export interface Expectation {
  readonly rule: string;
  readonly detail: string;
  readonly line: number;
  matched: boolean;
}

interface PluginShape {
  readonly rules: Readonly<Record<string, { meta: { messages: Record<string, string> } }>>;
}

/** One thing that must have a failing fixture: `rule`, `rule#messageId` or `rule: message`. */
export type Obligation = string;

/** The Steiger rules that `fixtures/steiger/` breaks: two of the recommended set and the two we add. */
const STEIGER_RULES = [
  'fsd/forbidden-imports',
  'fsd/no-public-api-sidestep',
  'fsd/no-wildcard-exports',
  'fsd/import-locality',
];

/** Problems found running Steiger, with the repository's configuration, over its fixture tree. */
function steigerProblems(root: string): string[] {
  const run = spawnSync(
    process.execPath,
    [
      join(root, 'node_modules', 'steiger', 'dist', 'cli.mjs'),
      join(root, PLUGIN_DIR, 'fixtures', 'steiger'),
      '--config',
      join(root, 'steiger.config.js'),
      '--reporter',
      'json',
    ],
    { cwd: root, encoding: 'utf8', timeout: 60_000 },
  );
  let reported: readonly { readonly ruleName: string }[];
  try {
    reported = JSON.parse(run.stdout) as readonly { readonly ruleName: string }[];
  } catch {
    return [`steiger gave no report on its fixture: ${run.stderr.slice(-500)}`];
  }
  return STEIGER_RULES.filter((rule) => !reported.some((entry) => entry.ruleName === rule)).map(
    (rule) => `no failing fixture report for ${rule}`,
  );
}

type RuleEntry = string | readonly [string, ...unknown[]];

/** A fixture file holds one or more virtual files; each starts at a `// @path` line. */
export interface Segment {
  readonly path: string;
  /** The segment text, padded with empty lines so that line numbers are those of the fixture file; marker lines are blank. */
  readonly text: string;
  readonly expectations: Expectation[];
}

/** Splits a fixture at its `// @path` lines and reads the `@fails` markers of each part. */
export function parseFixture(text: string): { segments: Segment[]; problems: string[] } {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const problems: string[] = [];
  const starts = lines.flatMap((line, index) => {
    const match = /^\/\/ @path (\S+)\s*$/.exec(line);
    return match === null ? [] : [{ index, path: match[1] ?? '' }];
  });
  if (starts[0]?.index !== 0) problems.push('the first line must be "// @path <repository path>"');
  const segments = starts.map((start, n): Segment => {
    const end = starts[n + 1]?.index ?? lines.length;
    const own = lines.map((line, index) => (index >= start.index && index < end ? line : ''));
    const expectations: Expectation[] = [];
    let pending: { rule: string; detail: string }[] = [];
    own.forEach((line, index) => {
      const marker = /^\s*(?:\*\s*)?\/\/ @fails (\S+)(?: (.*))?$/.exec(line);
      if (marker !== null) {
        pending.push({ rule: marker[1] ?? '', detail: (marker[2] ?? '').trim() });
        return;
      }
      if (line.trim() === '') return;
      for (const item of pending) expectations.push({ ...item, line: index + 1, matched: false });
      pending = [];
    });
    if (pending.length > 0)
      problems.push(`${start.path}: a @fails marker has no code line after it`);
    // The marker lines are blanked (inside a doc comment only their ` *` stays), so that they are never the first comment of the linted file (the
    // module-header rule reads it) and never part of a comment group; line numbers do not move.
    const linted = own.map((line) =>
      line.startsWith('// @path ') ? '' : line.replace(/^(\s*\*?)\s*\/\/ @fails .*$/, '$1'),
    );
    return { path: start.path, text: linted.join('\n'), expectations };
  });
  return { segments, problems };
}

/** What the local blocks promise to report: the list a fixture must cover. */
export function obligations(
  blocks: readonly Linter.Config[],
  plugin: PluginShape,
): Set<Obligation> {
  const result = new Set<Obligation>();
  for (const block of blocks) {
    for (const [rule, raw] of Object.entries(block.rules ?? {})) {
      const entry = raw as RuleEntry;
      const options = typeof entry === 'string' ? [] : entry.slice(1);
      if (rule.startsWith('local/')) {
        const messages = plugin.rules[rule.slice('local/'.length)]?.meta.messages ?? {};
        for (const id of Object.keys(messages)) result.add(`${rule}#${id}`);
      } else if (RESTRICTION_RULES.includes(rule)) {
        for (const option of options as Record<string, unknown>[]) {
          const entries = [
            ...(Array.isArray(option['patterns']) ? (option['patterns'] as unknown[]) : []),
            ...(Array.isArray(option['paths']) ? (option['paths'] as unknown[]) : []),
            ...(typeof option === 'object' && 'selector' in option ? [option] : []),
            ...(typeof option === 'object' && 'name' in option ? [option] : []),
          ];
          for (const item of entries) {
            const message = (item as { message?: string }).message;
            if (message === undefined) throw new Error(`${rule} option without a message`);
            result.add(`${rule}: ${message}`);
          }
        }
      } else if (typeof entry === 'string' ? entry !== 'off' : entry[0] !== 'off') {
        result.add(rule);
      }
    }
  }
  return result;
}

function fixtureFiles(root: string): string[] {
  const directory = join(root, PLUGIN_DIR, 'fixtures');
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => /\.fixture\.tsx?$/.test(name))
    .sort();
}

export async function runLintFixtures(root: string): Promise<{ output: string[]; status: number }> {
  const load = (path: string): Promise<unknown> => import(pathToFileURL(join(root, path)).href);
  const { localBlocks, commentBlocks, docBlocks, docFixtureRules, ...others } = (await load(
    `${PLUGIN_DIR}/config.js`,
  )) as {
    localBlocks: Linter.Config[];
    i18nBlocks: Linter.Config[];
    commentBlocks: Linter.Config[];
    docBlocks: Linter.Config[];
    docFixtureRules: string[];
    reactBlocks: Linter.Config[];
    reactFixtureRules: string[];
  };
  const { reactBlocks, reactFixtureRules, i18nBlocks } = others;
  const plugin = ((await load(`${PLUGIN_DIR}/index.js`)) as { default: PluginShape }).default;
  const { parser } = (await import('typescript-eslint')) as unknown as { parser: Linter.Parser };

  // A fixture holds a deliberately failing line, often under a suppression it never uses.
  const base: Linter.Config[] = [
    { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser } },
    { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  ];
  const config = [...base, ...localBlocks];
  // The comment rules and the JSDoc rules read every comment, so only the fixtures of `comments/` meet them.
  const commentConfig = [...config, ...commentBlocks, ...docBlocks];
  // Likewise the React rules and `react/`, and the message rules and `i18n/`.
  const byFolder: Readonly<Record<string, Linter.Config[]>> = {
    comments: commentConfig,
    react: [...config, ...reactBlocks],
    i18n: [...config, ...i18nBlocks],
  };
  const configFor = (name: string): Linter.Config[] => byFolder[name.split('/')[0] ?? ''] ?? config;
  const linter = new Linter({ cwd: root, configType: 'flat' });
  const failures: string[] = [];
  const covered = new Set<Obligation>();
  let expected = 0;
  const files = fixtureFiles(root);
  if (files.length === 0) failures.push('no fixture found');

  for (const name of files) {
    const text = readFileSync(join(root, PLUGIN_DIR, 'fixtures', name), 'utf8');
    const { segments, problems } = parseFixture(text);
    for (const problem of problems) failures.push(`${name}: ${problem}`);
    for (const { path, text: part, expectations } of segments) {
      const messages = linter.verify(part, configFor(name), {
        filename: join(root, path),
      });
      for (const message of messages) {
        const where = `${name}:${String(message.line)} (${path})`;
        if (message.ruleId === null || message.fatal === true) {
          failures.push(`${where}: ${message.message}`);
          continue;
        }
        const found = expectations.find(
          (e) =>
            !e.matched &&
            e.line === message.line &&
            e.rule === message.ruleId &&
            (e.rule.startsWith('local/')
              ? e.detail === message.messageId
              : message.message.includes(e.detail)),
        );
        if (found === undefined) {
          failures.push(`${where}: unexpected ${message.ruleId}: ${message.message}`);
          continue;
        }
        found.matched = true;
        expected++;
        covered.add(
          message.ruleId.startsWith('local/')
            ? `${message.ruleId}#${message.messageId ?? ''}`
            : RESTRICTION_RULES.includes(message.ruleId)
              ? `${message.ruleId}: ${message.message}`
              : message.ruleId,
        );
      }
      for (const e of expectations) {
        if (!e.matched) {
          failures.push(
            `${name}:${String(e.line)} (${path}): expected ${e.rule} ${e.detail}, not reported`,
          );
        }
      }
    }
  }

  // The local rules and restrictions, plus the third-party JSDoc rules that STD-CMT-19 names. The rest of
  // that plugin's preset is the plugin's own, not ours to fixture.
  const required = obligations([...localBlocks, ...commentBlocks, ...i18nBlocks], plugin);
  for (const rule of [...docFixtureRules, ...reactFixtureRules]) required.add(rule);
  for (const item of [...required].sort()) {
    // A core rule wraps the configured message in its own sentence, so its entries match by inclusion.
    const cut = item.indexOf(': ');
    const rule = cut === -1 ? item : item.slice(0, cut);
    const message = cut === -1 ? '' : item.slice(cut + 2);
    const hit = RESTRICTION_RULES.includes(rule)
      ? [...covered].some((c) => c.startsWith(`${rule}: `) && c.includes(message))
      : covered.has(item);
    if (!hit) failures.push(`no failing fixture for ${item}`);
  }

  failures.push(...steigerProblems(root));
  const output = failures.map((line) => `FAIL ${line}`);
  output.push(
    failures.length === 0
      ? `lint-fixtures: ok (${String(files.length)} fixtures, ${String(expected)} reports as intended, ${String(required.size)} rules and restrictions each failing; Steiger fails on its tree)`
      : `lint-fixtures: ${String(failures.length)} problem(s)`,
  );
  return { output, status: failures.length === 0 ? 0 : 1 };
}
