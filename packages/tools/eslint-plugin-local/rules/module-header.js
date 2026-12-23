/**
 * `local/module-header`: a module contract header at the top of the files that carry a contract
 * (STD-CMT-05).
 *
 * @remarks
 * Owns: the shape of the first comment of a file: a TSDoc block (`/** ... *\/`) before any code, with
 * a one-sentence purpose, then `Owns:`, `Does not own:` and `Runs in:`, each followed by text. A
 * package entry file (`packages/<name>/src/index.ts`) also carries `@packageDocumentation`. A file whose
 * first comment starts with `GENERATED:` is exempt: its header names the generator instead.
 * Does not own: which files need a header (`config.js` scopes the rule: the engine packages,
 * `symbology`, slice `index.ts` files and the worker, preload and main entries), or the quality of the
 * text.
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */
import { repoPath } from '../util.js';

const ENTRY_FILE = /^packages\/[^/]+\/src\/index\.ts$/;

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Files that carry a contract start with a module header (STD-CMT-05).' },
    schema: [],
    messages: {
      noHeader:
        'This file starts with code, not a module header. Start it with a TSDoc block: purpose, `Owns:`, `Does not own:`, `Runs in:` (STD-CMT-05).',
      notTsdoc:
        'The module header is a `/** ... */` TSDoc block, not another kind of comment (STD-CMT-05).',
      noPurpose:
        'The module header starts with a one-sentence purpose before `Owns:` (STD-CMT-05).',
      missingOwns: 'The module header needs an `Owns:` line with text (STD-CMT-05).',
      missingDoesNotOwn: 'The module header needs a `Does not own:` line with text (STD-CMT-05).',
      missingRunsIn: 'The module header needs a `Runs in:` line with text (STD-CMT-05).',
      missingPackageDoc:
        'A package entry file carries `@packageDocumentation` in its header (STD-CMT-05).',
    },
  },
  create(context) {
    const { sourceCode } = context;
    return {
      Program(node) {
        const first = sourceCode.getAllComments().find((c) => c.type !== 'Shebang');
        const token = sourceCode.getFirstToken(node);
        if (first === undefined || (token !== null && (first.range?.[0] ?? 0) > token.range[0])) {
          context.report({ loc: token?.loc ?? { line: 1, column: 0 }, messageId: 'noHeader' });
          return;
        }
        // The other findings are about the header, so they are reported where it starts.
        const at = first.loc ?? { line: 1, column: 0 };
        if (first.type !== 'Block' || !first.value.startsWith('*')) {
          if (/^\s*GENERATED:/.test(first.value)) return;
          context.report({ loc: at, messageId: 'notTsdoc' });
          return;
        }
        const lines = first.value.split('\n').map((raw) => raw.replace(/^\s*\*+/, '').trim());
        const firstText = lines.find((line) => line !== '') ?? '';
        if (/^GENERATED:/.test(firstText)) return;
        if (
          firstText === '' ||
          firstText.startsWith('@') ||
          /^(?:Owns|Does not own|Runs in):/.test(firstText)
        ) {
          context.report({ loc: at, messageId: 'noPurpose' });
        }
        const has = (/** @type {string} */ label) =>
          lines.some(
            (line) => line.startsWith(`${label}:`) && line.slice(label.length + 1).trim() !== '',
          );
        if (!has('Owns')) context.report({ loc: at, messageId: 'missingOwns' });
        if (!has('Does not own')) context.report({ loc: at, messageId: 'missingDoesNotOwn' });
        if (!has('Runs in')) context.report({ loc: at, messageId: 'missingRunsIn' });
        if (ENTRY_FILE.test(repoPath(context)) && !lines.includes('@packageDocumentation')) {
          context.report({ loc: at, messageId: 'missingPackageDoc' });
        }
      },
    };
  },
};
