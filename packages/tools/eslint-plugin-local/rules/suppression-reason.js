/**
 * `local/suppression-reason`: every lint suppression says why it is safe (STD-CMT-13).
 *
 * @remarks
 * Owns: the form `// eslint-disable-next-line <rule> -- SAFETY: <reason>`. A directive without
 * `-- SAFETY:` and a reason is refused, and so is a file-wide `eslint-disable` block comment, except
 * in a generated file (its first comment starts with `GENERATED:`). `eslint-enable` needs nothing.
 * Does not own: `@ts-ignore` and `@ts-expect-error` (typescript-eslint `ban-ts-comment`, set in
 * `eslint.config.js`), or unused suppressions (`reportUnusedDisableDirectives`).
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */

const DIRECTIVE = /^\s*eslint-disable(-next-line|-line)?(?![\w-])/;
const REASON = /\s--\s+SAFETY:\s*\S/;

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'A lint suppression states why it is safe (STD-CMT-13).' },
    schema: [],
    messages: {
      noReason: 'A suppression ends with `-- SAFETY: <why it is safe>` (STD-CMT-13).',
      fileWide:
        'A file-wide `eslint-disable` is not allowed outside generated files; suppress one line (STD-CMT-13).',
    },
  },
  create(context) {
    return {
      Program() {
        const comments = context.sourceCode.getAllComments();
        const generated = /^\s*GENERATED:/.test(
          comments.find((c) => c.type !== 'Shebang')?.value ?? '',
        );
        for (const comment of comments) {
          const match = DIRECTIVE.exec(comment.value);
          if (match === null || comment.loc === null || comment.loc === undefined) continue;
          const loc = comment.loc;
          if (match[1] === undefined && comment.type === 'Block') {
            if (!generated) context.report({ loc, messageId: 'fileWide' });
            continue;
          }
          if (!REASON.test(comment.value)) context.report({ loc, messageId: 'noReason' });
        }
      },
    };
  },
};
