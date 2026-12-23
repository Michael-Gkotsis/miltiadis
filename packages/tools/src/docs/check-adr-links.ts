/**
 * The check on decision-record links (STD-CMT-07; M0 plan 9.3).
 *
 * @remarks
 * Owns: finding every `ADR-nnnn` in the code, the READMEs and AGENTS.md files, and the standards, and
 * failing when `docs/decisions/nnnn-*.md` does not exist. The plans, reviews, design files, progress
 * notes and the exported sources under `docs/decisions/sources/` are not scanned: they name records
 * before the records exist, or quote other documents. Nor are the generated index (it quotes the first
 * lines of documents) and the self-test of `docs-check.ts` (its trees hold dead links on purpose).
 * Does not own: the content of a record or its status (M00-T06 writes them).
 * Runs in: Node 24 and 26 only.
 *
 * @see docs/plans/M00-foundations.md section 9.3
 *
 * @packageDocumentation
 */
import type { Finding } from './check-readmes.ts';
import type { Tree } from './files.ts';

const SCANNED_FILE = /\.(?:ts|tsx|js|mjs|cjs|rs|md)$/;
const NOT_SCANNED =
  /^(?:docs\/(?:plans|build-plan|reviews|design|progress|security)\/|docs\/decisions\/sources\/|\.claude\/|docs\/INDEX\.md$|packages\/tools\/src\/docs\/docs-check\.ts$)|\/fixtures\//;
const RECORD = /^docs\/decisions\/(\d{4})-[^/]+\.md$/;

/**
 * Checks every `ADR-nnnn` mention against the records that exist.
 *
 * @param tree - The repository, or a tree held in memory by the self-test.
 */
export function checkAdrLinks(tree: Tree): Finding[] {
  const { files } = tree;
  const records = new Set(files.flatMap((f) => RECORD.exec(f)?.[1] ?? []));
  const findings: Finding[] = [];
  for (const file of files) {
    if (!SCANNED_FILE.test(file) || NOT_SCANNED.test(file)) continue;
    tree
      .read(file)
      .split('\n')
      .forEach((text, index) => {
        for (const match of text.matchAll(/\bADR-(\d{4})\b/g)) {
          const id = match[1] ?? '';
          if (!records.has(id)) {
            findings.push({
              rule: 'adr-links',
              path: file,
              line: index + 1,
              message: `ADR-${id} has no record: docs/decisions/${id}-<title>.md does not exist (STD-CMT-07)`,
            });
          }
        }
      });
  }
  return findings;
}
