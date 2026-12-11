/**
 * `docs/INDEX.md`: the generated list of every document (STD-CMT-17).
 *
 * @remarks
 * Owns: choosing the Markdown files that are documents, reading each one's title and one-line
 * description, and writing them in the shape of an `llms.txt` file (a title, a summary, then sections
 * of `- [title](link): description`). The order is by section and then by path in byte order, so the
 * output is the same on every system. Links are relative to `docs/`.
 * Does not own: the content of the documents, or checking that the index on disk is current
 * (`docs-check.ts` calls `renderIndex` and compares).
 * Runs in: Node 24 and 26 only.
 *
 * `CLAUDE.md` files are left out: each is the single line `@AGENTS.md`. The index file itself, third-party
 * and build folders, and fixtures are left out too.
 *
 * @see docs/plans/M00-foundations.md section 9.6
 *
 * @packageDocumentation
 */
import { posix } from './posix-path.ts';
import { compareBytes, type Tree } from './files.ts';

/** Where the generated index lives. */
export const INDEX_PATH = 'docs/INDEX.md';

/** Sections in the order they appear; the first prefix that matches a path decides. */
const SECTIONS: readonly { readonly title: string; readonly test: (path: string) => boolean }[] = [
  { title: 'Start here', test: (p) => !p.includes('/') },
  { title: 'Standards', test: (p) => p.startsWith('docs/standards/') || p.startsWith('.github/') },
  {
    title: 'Decision records',
    test: (p) => p.startsWith('docs/decisions/') && !p.startsWith('docs/decisions/sources/'),
  },
  { title: 'Decision sources', test: (p) => p.startsWith('docs/decisions/sources/') },
  {
    title: 'Packages and crates',
    test: (p) => p.startsWith('packages/') || p.startsWith('crates/'),
  },
  {
    title: 'Plans',
    test: (p) => p.startsWith('docs/plans/') && !p.startsWith('docs/plans/research/'),
  },
  { title: 'Research', test: (p) => p.startsWith('docs/plans/research/') },
  { title: 'Build plan', test: (p) => p.startsWith('docs/build-plan/') },
  { title: 'Progress', test: (p) => p.startsWith('docs/progress/') },
  { title: 'Reviews', test: (p) => p.startsWith('docs/reviews/') },
  { title: 'Security', test: (p) => p.startsWith('docs/security/') },
  { title: 'Design', test: (p) => p.startsWith('docs/design/') },
  { title: 'Agent kit', test: (p) => p.startsWith('.claude/') },
  { title: 'Other documents', test: () => true },
];

const MAX_DESCRIPTION = 180;

/** Whether a file is a document the index lists. */
export function isDocument(path: string): boolean {
  if (!path.endsWith('.md') || path === INDEX_PATH) return false;
  if (path === 'CLAUDE.md' || path.endsWith('/CLAUDE.md')) return false;
  return !path.includes('/fixtures/');
}

/** Title (the first `# ` heading, else the file name) and a one-line description of a Markdown text. */
export function describe(path: string, text: string): { title: string; description: string } {
  let lines = text.split('\n');
  let front = '';
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) {
      front = lines.slice(1, end).join('\n');
      lines = lines.slice(end + 1);
    }
  }
  const heading = lines.find((l) => l.startsWith('# '));
  const title = heading === undefined ? posix.basename(path) : plain(heading.slice(2));

  const declared = /^description:\s*(.+)$/m.exec(front)?.[1];
  if (declared !== undefined)
    return { title, description: shorten(plain(declared.replace(/^["']|["']$/g, ''))) };

  const start = heading === undefined ? 0 : lines.indexOf(heading) + 1;
  const paragraph: string[] = [];
  let fenced = false;
  for (const raw of lines.slice(start)) {
    if (raw.startsWith('```')) {
      fenced = !fenced;
      continue;
    }
    const line = raw.trim();
    if (fenced) continue;
    if (line === '') {
      if (paragraph.length > 0) break;
      continue;
    }
    if (paragraph.length === 0 && /^(?:#|\||---|<|\[!)/.test(line)) continue;
    paragraph.push(line.replace(/^>\s?/, '').replace(/^[-*]\s+/, ''));
  }
  return { title, description: shorten(plain(paragraph.join(' '))) };
}

/** Markdown without emphasis, code marks and link targets. */
function plain(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*]{1,3}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first sentence, cut at a word boundary if it is long. */
function shorten(text: string): string {
  const sentence = /^(.*?[.!?])(?:\s|$)/.exec(text)?.[1] ?? text;
  if (sentence.length <= MAX_DESCRIPTION) return sentence;
  const cut = sentence.slice(0, MAX_DESCRIPTION - 3);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : cut.length)}...`;
}

/**
 * The text of `docs/INDEX.md` for a tree.
 *
 * @param tree - The repository, or a tree held in memory by the self-test.
 */
export function renderIndex(tree: Tree): string {
  const documents = tree.files.filter(isDocument).sort(compareBytes);
  const out = [
    '# Documentation index',
    '',
    '> Every document of the repository, one line each. Offline planning, simulation and after-action review tool for platoon planning; a planning and analysis aid.',
    '',
    'Generated by `pnpm tools docs:index`. Do not edit by hand: `pnpm tools docs:check` fails when this file is stale (STD-CMT-17).',
    'Each `CLAUDE.md` is left out; it only imports the `AGENTS.md` beside it.',
  ];
  for (const section of SECTIONS) {
    const own = documents.filter((p) => SECTIONS.find((s) => s.test(p)) === section);
    if (own.length === 0) continue;
    out.push('', `## ${section.title}`, '');
    for (const path of own) {
      const { title, description } = describe(path, tree.read(path));
      const link = posix.relative('docs', path);
      out.push(`- [${title}](${link})${description === '' ? '' : `: ${description}`}`);
    }
  }
  return `${out.join('\n')}\n`;
}
