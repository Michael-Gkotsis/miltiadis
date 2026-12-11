/**
 * `local/comment-tags`: the anchor-tag vocabulary of comments (STD-CMT-06).
 *
 * @remarks
 * Owns: applying `comment-tags-core.js` to the comments of a TypeScript or JavaScript file. A line that
 * starts with an upper-case word and a colon must be a tag of `tags.json`; `TODO` carries `(#<issue>)`,
 * `ASSUMPTION` carries `(<id>)`, `FIXME`, `XXX` and a bare `TODO` are refused, every tag has text,
 * `GENERATED:` opens the file, and `PERF:` names a benchmark id that `budgets.json` has.
 * Does not own: the vocabulary (`tags.json`), the check itself (`comment-tags-core.js`), or the same
 * check for Rust, which `pnpm tools docs:check` runs over `crates/`.
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */
import { checkTagLines, readBudgetIds } from '../comment-tags-core.js';

/** @type {Map<string, Set<string>>} */
const budgetCache = new Map();

/**
 * The comment lines of a file in the shape `checkTagLines` reads.
 *
 * @param {readonly import('estree').Comment[]} comments
 * @returns {import('../comment-tags-core.js').CommentLine[]}
 */
export function commentLines(comments) {
  /** @type {import('../comment-tags-core.js').CommentLine[]} */
  const lines = [];
  let group = 0;
  /** @type {import('estree').Comment | undefined} */
  let previous;
  for (const comment of comments) {
    const loc = comment.loc;
    if (loc === null || loc === undefined) continue;
    if (comment.type === 'Line') {
      const adjacent =
        previous?.type === 'Line' && (previous.loc?.end.line ?? -2) + 1 === loc.start.line;
      if (!adjacent) group++;
      // `///` and `//!` leave one marker character in the value.
      const marker = /^[/!]/.test(comment.value) ? 1 : 0;
      const text = comment.value.slice(marker).trim();
      lines.push({ text, line: loc.start.line, column: loc.start.column + 2 + marker, group });
    } else {
      group++;
      comment.value.split('\n').forEach((raw, index) => {
        const text = raw.replace(/^\s*\*+/, '').trim();
        lines.push({
          text,
          line: loc.start.line + index,
          column: index === 0 ? loc.start.column + 2 : 0,
          group,
        });
      });
    }
    previous = comment;
  }
  return lines;
}

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Comment tags come from the fixed vocabulary of STD-CMT-06.' },
    schema: [
      {
        type: 'object',
        properties: { budgets: { type: 'string' } },
        additionalProperties: false,
      },
    ],
    messages: {
      unknownTag:
        '`{{tag}}:` is not a comment tag. The tags are in packages/tools/eslint-plugin-local/tags.json; a new tag needs a decision record (STD-CMT-06).',
      forbiddenTag:
        '`{{tag}}` is not allowed. Use `TODO(#<issue>):` with an issue id (STD-CMT-06).',
      bareTodo: '`TODO` needs an issue id: `TODO(#<issue>): <text>` (STD-CMT-06).',
      emptyTag: '`{{tag}}:` needs text after it (STD-CMT-06).',
      badArgument:
        '`{{tag}}` needs its argument in this form: `TODO(#<issue>):` or `ASSUMPTION(<id>):` (STD-CMT-06).',
      unexpectedArgument: '`{{tag}}:` takes no argument in parentheses (STD-CMT-06).',
      notFirstLine:
        '`{{tag}}:` is the first line of a generated file, before any other comment (STD-CMT-06).',
      missingBench:
        '`{{tag}}:` needs `Bench: <budget id>`, an id from packages/tools/src/bench/budgets.json (STD-CMT-06).',
      unknownBench:
        'The benchmark id `{{id}}` is not in budgets.json (packages/tools/src/bench/budgets.json) (STD-CMT-06).',
    },
  },
  create(context) {
    const options = /** @type {{ budgets?: string } | undefined} */ (context.options[0]);
    const key = `${context.cwd}|${options?.budgets ?? ''}`;
    let ids = budgetCache.get(key);
    if (ids === undefined) {
      ids = readBudgetIds(context.cwd, options?.budgets);
      budgetCache.set(key, ids);
    }
    return {
      Program() {
        const lines = commentLines(context.sourceCode.getAllComments());
        for (const finding of checkTagLines(lines, /** @type {Set<string>} */ (ids))) {
          context.report({
            loc: { line: finding.line, column: finding.column },
            messageId: finding.id,
            data: finding.data,
          });
        }
      },
    };
  },
};
