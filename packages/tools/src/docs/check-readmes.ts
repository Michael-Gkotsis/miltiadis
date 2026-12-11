/**
 * The checks on the README, AGENTS.md and CLAUDE.md files (STD-CMT-15, STD-CMT-16; M0 plan 9.3).
 *
 * @remarks
 * Owns: that the repository root, every package and `crates/` have the three files; that each
 * `CLAUDE.md` holds only the import line `@AGENTS.md`; that each `AGENTS.md` stays under 200 lines;
 * that a package `README.md` has at most 60 lines and the sections of the template, in order, each with
 * text.
 * Does not own: whether the text is true (review, STD-CMT-11) or the index (`gen-index.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * @see docs/plans/M00-foundations.md section 9.3
 *
 * @packageDocumentation
 */
import type { Tree } from './files.ts';

/** One failed check. */
export interface Finding {
  readonly rule: string;
  readonly path: string;
  readonly line: number;
  readonly message: string;
}

/** Headings of a package README, in order (M0 plan 9.3). */
export const README_SECTIONS: readonly string[] = [
  'Runs in',
  'Public interface',
  'Depends on / must not import',
  'Invariants',
  'Test',
  'Decisions',
];

const AGENTS_MAX_LINES = 199; // "under 200 lines" (STD-CMT-15)
const README_MAX_LINES = 60;

/** The folders that carry the three files: the root, each package, and `crates`. */
export function documentedFolders(files: readonly string[]): string[] {
  const folders = new Set<string>(['']);
  for (const file of files) {
    const match = /^packages\/([^/]+)\/package\.json$/.exec(file);
    if (match !== null) folders.add(`packages/${match[1] ?? ''}`);
    if (file.startsWith('crates/')) folders.add('crates');
  }
  return [...folders].sort();
}

/**
 * Runs the file checks.
 *
 * @param tree - The repository, or a tree held in memory by the self-test.
 */
export function checkAgentFiles(tree: Tree): Finding[] {
  const { files } = tree;
  const findings: Finding[] = [];
  const add = (rule: string, path: string, line: number, message: string): void => {
    findings.push({ rule, path, line, message });
  };

  for (const folder of documentedFolders(files)) {
    const at = (name: string): string => (folder === '' ? name : `${folder}/${name}`);
    for (const name of ['README.md', 'AGENTS.md', 'CLAUDE.md']) {
      if (!tree.has(at(name))) {
        add(
          'agent-files',
          at(name),
          1,
          `${name} is missing; every package has README.md, AGENTS.md and CLAUDE.md (M0 plan 9.6)`,
        );
      }
    }
  }

  // Beside every AGENTS.md, anywhere, there is a CLAUDE.md that only imports it.
  for (const file of files.filter((f) => f === 'AGENTS.md' || f.endsWith('/AGENTS.md'))) {
    if (file.includes('/fixtures/') && !file.startsWith('fixtures/')) continue;
    const folder = file.slice(0, file.length - 'AGENTS.md'.length);
    const claude = `${folder}CLAUDE.md`;
    if (!tree.has(claude)) {
      add('agent-files', claude, 1, 'CLAUDE.md is missing beside AGENTS.md (STD-CMT-15)');
    } else if (tree.read(claude).trim() !== '@AGENTS.md') {
      add('claude-import', claude, 1, 'CLAUDE.md contains only the line `@AGENTS.md` (STD-CMT-15)');
    }
    const length = tree.read(file).split('\n').length - 1;
    if (length > AGENTS_MAX_LINES) {
      add(
        'agents-length',
        file,
        length,
        `AGENTS.md has ${String(length)} lines; keep it under 200 (STD-CMT-15)`,
      );
    }
  }

  for (const folder of documentedFolders(files).filter((f) => f !== '')) {
    const path = `${folder}/README.md`;
    if (!tree.has(path)) continue;
    const text = tree.read(path);
    const lines = text.replace(/\n$/, '').split('\n');
    if (lines.length > README_MAX_LINES) {
      add(
        'readme-length',
        path,
        lines.length,
        `README has ${String(lines.length)} lines; the limit is ${String(README_MAX_LINES)} (STD-CMT-16)`,
      );
    }
    const title =
      folder === 'crates' ? '# crates' : `# @miltiadis/${folder.slice('packages/'.length)}`;
    if (lines[0] !== title) {
      add('readme-sections', path, 1, `the first line is \`${title}\` (M0 plan 9.3)`);
    }
    if ((lines[1] ?? '') === '' || (lines[1] ?? '').startsWith('#')) {
      add(
        'readme-sections',
        path,
        2,
        'line 2 is one sentence: what the package is for (M0 plan 9.3)',
      );
    }
    const headings = lines.flatMap((l, i) =>
      l.startsWith('## ') ? [{ name: l.slice(3).trim(), i }] : [],
    );
    const found = headings.map((h) => h.name);
    if (found.join('|') !== README_SECTIONS.join('|')) {
      add(
        'readme-sections',
        path,
        1,
        `the sections are ${README_SECTIONS.map((s) => `"${s}"`).join(', ')}, in that order; found ${found.map((s) => `"${s}"`).join(', ') || 'none'} (M0 plan 9.3)`,
      );
    } else {
      headings.forEach((h, k) => {
        const end = headings[k + 1]?.i ?? lines.length;
        if (lines.slice(h.i + 1, end).every((l) => l.trim() === '')) {
          add('readme-sections', path, h.i + 1, `the section "${h.name}" is empty (M0 plan 9.3)`);
        }
      });
    }
  }
  return findings;
}
