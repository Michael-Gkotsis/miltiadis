/**
 * The dead-link check for the documents that the index points to and the files that describe a package
 * (STD-CMT-17).
 *
 * @remarks
 * Owns: reading the Markdown links of `docs/INDEX.md`, the README and AGENTS.md files and
 * `docs/standards/`, and failing when a relative link does not name an existing file. Links inside code
 * spans and fenced blocks are examples, not links. Web links are not followed (the tool never touches the
 * network).
 * Does not own: anchors inside a file, or links in the plans and reviews.
 * Runs in: Node 24 and 26 only.
 *
 * @packageDocumentation
 */
import type { Finding } from './check-readmes.ts';
import type { Tree } from './files.ts';
import { INDEX_PATH } from './gen-index.ts';

const CHECKED =
  /^(?:docs\/INDEX\.md|docs\/standards\/.*\.md|(?:packages\/[^/]+\/|crates\/)?(?:README|AGENTS)\.md)$/;

/** The path that `target` names from the folder of `from`, or null for a web link or a bare anchor. */
function resolveLink(from: string, target: string): string | null {
  const bare = target.split('#')[0]?.split('?')[0] ?? '';
  if (bare === '' || /^[a-z][a-z0-9+.-]*:/i.test(bare) || bare.startsWith('/')) return null;
  const parts = from.split('/').slice(0, -1);
  for (const part of bare.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.' && part !== '') parts.push(part);
  }
  return parts.join('/');
}

/**
 * Checks the relative links of the checked documents.
 *
 * @param tree - The repository, or a tree held in memory by the self-test.
 */
export function checkLinks(tree: Tree): Finding[] {
  const findings: Finding[] = [];
  for (const file of tree.files.filter((f) => CHECKED.test(f) || f === INDEX_PATH)) {
    let fenced = false;
    tree
      .read(file)
      .split('\n')
      .forEach((raw, index) => {
        if (raw.startsWith('```')) fenced = !fenced;
        if (fenced) return;
        const line = raw.replace(/`[^`]*`/g, '');
        for (const match of line.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
          const target = resolveLink(file, match[1] ?? '');
          if (
            target !== null &&
            !tree.has(target) &&
            !tree.files.some((f) => f.startsWith(`${target}/`))
          ) {
            findings.push({
              rule: 'dead-link',
              path: file,
              line: index + 1,
              message: `the link to ${match[1] ?? ''} names no file (STD-CMT-17)`,
            });
          }
        }
      });
  }
  return findings;
}
