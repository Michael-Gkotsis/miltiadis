/**
 * `pnpm tools docs:check` and `pnpm tools docs:index`: the documentation checks of M0 plan 9.6.
 *
 * @remarks
 * Owns: running every documentation check over the repository and the self-test that proves each one
 * fails on a deliberately bad tree. The checks are: `agent-files`, `claude-import`, `agents-length`,
 * `readme-length` and `readme-sections` (`check-readmes.ts`), `adr-links` (`check-adr-links.ts`),
 * `dead-link` (`check-links.ts`), `index-current` (`gen-index.ts`) and `rust-comment-tags` (the comment tags
 * of STD-CMT-06 over `crates/**.rs`, read from `eslint-plugin-local/tags.json`).
 * Does not own: the TypeScript and JavaScript comment tags (the ESLint rule `local/comment-tags`) or the
 * content of the documents.
 * Runs in: Node 24 and 26 only.
 *
 * Each rule has a failing tree in `selfTest`; the command fails when a tree does not trigger its rule
 * and when the passing tree is flagged (STD-TEST-15).
 *
 * @see docs/plans/M00-foundations.md sections 7.9 and 9.6
 *
 * @packageDocumentation
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkAdrLinks } from './check-adr-links.ts';
import { checkLinks } from './check-links.ts';
import { checkAgentFiles, type Finding } from './check-readmes.ts';
import { diskTree, mapTree, type Tree } from './files.ts';
import { INDEX_PATH, renderIndex } from './gen-index.ts';
import { loadCore, rustCommentLines } from './rust-comments.ts';

/** Every rule id this command can report. */
export const RULES = [
  'agent-files',
  'claude-import',
  'agents-length',
  'readme-length',
  'readme-sections',
  'adr-links',
  'dead-link',
  'index-current',
  'rust-comment-tags',
] as const;

/** The tag findings of the shared check, as a rule `rust-comment-tags`. */
async function checkRustTags(root: string, tree: Tree): Promise<Finding[]> {
  const core = await loadCore(root);
  const budgets = core.readBudgetIds(root);
  const findings: Finding[] = [];
  for (const file of tree.files.filter(
    (f) => /^(?:crates|decoders)\//.test(f) && f.endsWith('.rs'),
  )) {
    for (const found of core.checkTagLines(rustCommentLines(tree.read(file)), budgets)) {
      findings.push({
        rule: 'rust-comment-tags',
        path: file,
        line: found.line,
        message: `${found.id} ${JSON.stringify(found.data)} (STD-CMT-06; the TypeScript rule has the same messages)`,
      });
    }
  }
  return findings;
}

function checkIndex(tree: Tree): Finding[] {
  const expected = renderIndex(tree);
  if (!tree.has(INDEX_PATH)) {
    return [
      {
        rule: 'index-current',
        path: INDEX_PATH,
        line: 1,
        message: 'the index is missing; run `pnpm tools docs:index`',
      },
    ];
  }
  if (tree.read(INDEX_PATH) !== expected) {
    return [
      {
        rule: 'index-current',
        path: INDEX_PATH,
        line: 1,
        message: 'the index is stale; run `pnpm tools docs:index` and commit it (STD-CMT-17)',
      },
    ];
  }
  return [];
}

/** Every finding of every check over a tree. */
export async function checkTree(root: string, tree: Tree): Promise<Finding[]> {
  return [
    ...checkAgentFiles(tree),
    ...checkAdrLinks(tree),
    ...checkLinks(tree),
    ...checkIndex(tree),
    ...(await checkRustTags(root, tree)),
  ];
}

/** The small passing tree that the self-test starts from; `INDEX.md` is generated from it. */
export function passingTree(): Map<string, string> {
  const agents = '# Instructions for coding agents\n\nA fixture.\n';
  const readme = (title: string): string =>
    [
      title,
      'What it is for, in one sentence.',
      '',
      ...[
        'Runs in',
        'Public interface',
        'Depends on / must not import',
        'Invariants',
        'Test',
        'Decisions',
      ].flatMap((name) => [`## ${name}`, `Text of ${name}.`, '']),
    ].join('\n');
  const files = new Map<string, string>([
    ['README.md', '# Fixture\n\nThe root.\n'],
    ['AGENTS.md', agents],
    ['CLAUDE.md', '@AGENTS.md\n'],
    ['packages/demo/package.json', '{}\n'],
    ['packages/demo/README.md', readme('# @miltiadis/demo')],
    ['packages/demo/AGENTS.md', agents],
    ['packages/demo/CLAUDE.md', '@AGENTS.md\n'],
    ['crates/README.md', readme('# crates')],
    ['crates/AGENTS.md', agents],
    ['crates/CLAUDE.md', '@AGENTS.md\n'],
    [
      'crates/k/src/lib.rs',
      '//! A crate.\n\n// SAFETY: the index is below the length.\npub fn f() -> &\'static str {\n    "// FIXME: in a string"\n}\n',
    ],
    ['docs/decisions/0001-first.md', '# First\n\nA decision.\n'],
    [
      'docs/standards/rules.md',
      '# Rules\n\nSee [the root](../../README.md) and ADR-0001.\n\n```md\n[example](nowhere.md)\n```\n',
    ],
  ]);
  files.set('docs/INDEX.md', renderIndex(mapTree(files)));
  return files;
}

interface Case {
  readonly rule: (typeof RULES)[number];
  readonly name: string;
  readonly mutate: (files: Map<string, string>) => void;
}

/** One failing tree for each rule (more than one where the rule has more than one way to fail). */
export const CASES: readonly Case[] = [
  {
    rule: 'agent-files',
    name: 'a package without AGENTS.md',
    mutate: (f) => void f.delete('packages/demo/AGENTS.md'),
  },
  {
    rule: 'agent-files',
    name: 'a crates folder without README.md',
    mutate: (f) => void f.delete('crates/README.md'),
  },
  {
    rule: 'agent-files',
    name: 'an AGENTS.md without CLAUDE.md beside it',
    mutate: (f) => void f.set('packages/demo/src/AGENTS.md', '# x\n'),
  },
  {
    rule: 'claude-import',
    name: 'a CLAUDE.md that holds more than the import',
    mutate: (f) => void f.set('packages/demo/CLAUDE.md', '@AGENTS.md\n\nMore.\n'),
  },
  {
    rule: 'agents-length',
    name: 'an AGENTS.md of 200 lines',
    mutate: (f) => void f.set('AGENTS.md', 'line\n'.repeat(200)),
  },
  {
    rule: 'readme-length',
    name: 'a README of 61 lines',
    mutate: (f) =>
      void f.set(
        'packages/demo/README.md',
        `${f.get('packages/demo/README.md')?.trimEnd() ?? ''}\n${'more\n'.repeat(60)}`,
      ),
  },
  {
    rule: 'readme-sections',
    name: 'a README without the Invariants section',
    mutate: (f) =>
      void f.set(
        'packages/demo/README.md',
        (f.get('packages/demo/README.md') ?? '').replace(
          '## Invariants\nText of Invariants.\n\n',
          '',
        ),
      ),
  },
  {
    rule: 'readme-sections',
    name: 'a README with an empty section',
    mutate: (f) =>
      void f.set(
        'packages/demo/README.md',
        (f.get('packages/demo/README.md') ?? '').replace('Text of Test.', ''),
      ),
  },
  {
    rule: 'readme-sections',
    name: 'a README with another title',
    mutate: (f) =>
      void f.set(
        'packages/demo/README.md',
        (f.get('packages/demo/README.md') ?? '').replace('# @miltiadis/demo', '# demo'),
      ),
  },
  {
    rule: 'adr-links',
    name: 'a link to a record that does not exist',
    mutate: (f) =>
      void f.set(
        'docs/standards/rules.md',
        `${f.get('docs/standards/rules.md') ?? ''}\nSee ADR-0042.\n`,
      ),
  },
  {
    rule: 'adr-links',
    name: 'a link to a record in a source comment',
    mutate: (f) => void f.set('packages/demo/src/a.ts', '// ADR-0099 decides this.\n'),
  },
  {
    rule: 'dead-link',
    name: 'a link to a file that does not exist',
    mutate: (f) =>
      void f.set(
        'docs/standards/rules.md',
        `${f.get('docs/standards/rules.md') ?? ''}\n[gone](missing.md)\n`,
      ),
  },
  {
    rule: 'index-current',
    name: 'a document added without regenerating the index',
    mutate: (f) => void f.set('docs/standards/new.md', '# New\n\nA new document.\n'),
  },
  { rule: 'index-current', name: 'no index at all', mutate: (f) => void f.delete(INDEX_PATH) },
  {
    rule: 'rust-comment-tags',
    name: 'a Rust comment with an unknown tag',
    mutate: (f) => void f.set('crates/k/src/lib.rs', '// NOTE: not a tag.\n'),
  },
  {
    rule: 'rust-comment-tags',
    name: 'a Rust doc comment with a bare TODO',
    mutate: (f) => void f.set('crates/k/src/lib.rs', '/// TODO make faster\npub fn f() {}\n'),
  },
  {
    rule: 'rust-comment-tags',
    name: 'a Rust PERF without a benchmark id',
    mutate: (f) => void f.set('crates/k/src/lib.rs', '// PERF: one pass.\n'),
  },
  {
    rule: 'rust-comment-tags',
    name: 'a Rust block comment with FIXME',
    mutate: (f) => void f.set('crates/k/src/lib.rs', '/*\n * FIXME: later\n */\n'),
  },
];

/** Runs the cases of `CASES` and the passing tree; returns the failures of the self-test. */
export async function selfTest(root: string): Promise<string[]> {
  const failures: string[] = [];
  const good = passingTree();
  const clean = await checkTree(root, mapTree(good));
  for (const finding of clean)
    failures.push(
      `the passing tree is flagged: ${finding.rule} ${finding.path}: ${finding.message}`,
    );
  for (const rule of RULES) {
    if (!CASES.some((c) => c.rule === rule)) failures.push(`no failing tree for ${rule}`);
  }
  for (const { rule, name, mutate } of CASES) {
    const files = new Map(good);
    mutate(files);
    // A case about the index keeps the stale index; every other case gets a matching one, so only its own rule fires.
    if (rule !== 'index-current') files.set('docs/INDEX.md', renderIndex(mapTree(files)));
    const found = await checkTree(root, mapTree(files));
    if (!found.some((f) => f.rule === rule)) failures.push(`${rule}: "${name}" is not reported`);
    for (const other of found.filter((f) => f.rule !== rule)) {
      failures.push(
        `${rule}: "${name}" also reports ${other.rule} (${other.path}: ${other.message})`,
      );
    }
  }
  return failures;
}

/**
 * `pnpm tools docs:check`.
 *
 * @param root - Repository root.
 */
export async function runDocsCheck(root: string): Promise<{ output: string[]; status: number }> {
  const output: string[] = [];
  const findings = await checkTree(root, diskTree(root));
  for (const f of findings) output.push(`FAIL ${f.rule} ${f.path}:${String(f.line)}: ${f.message}`);
  const failures = await selfTest(root);
  for (const line of failures) output.push(`FAIL self-test: ${line}`);
  const status = findings.length + failures.length === 0 ? 0 : 1;
  output.push(
    `docs:check: ${status === 0 ? 'ok' : 'FAILED'} (${String(RULES.length)} rules, ${String(CASES.length)} failing trees and the passing tree checked)`,
  );
  return { output, status };
}

/**
 * `pnpm tools docs:index [--check]`: writes `docs/INDEX.md`, or with `--check` only compares it.
 *
 * @param root - Repository root.
 * @param args - The command-line arguments after the command name.
 */
export function runDocsIndex(
  root: string,
  args: readonly string[],
): { output: string[]; status: number } {
  const check = args.includes('--check');
  if (args.some((a) => a !== '--check')) throw new Error('docs:index takes only --check');
  const tree = diskTree(root);
  const expected = renderIndex(tree);
  if (check) {
    const stale = !tree.has(INDEX_PATH) || tree.read(INDEX_PATH) !== expected;
    return {
      output: [
        stale
          ? `docs:index: ${INDEX_PATH} is stale; run pnpm tools docs:index`
          : 'docs:index: current',
      ],
      status: stale ? 1 : 0,
    };
  }
  writeFileSync(join(root, INDEX_PATH), expected);
  return {
    output: [`docs:index: wrote ${INDEX_PATH} (${String(tree.files.length)} files read)`],
    status: 0,
  };
}
