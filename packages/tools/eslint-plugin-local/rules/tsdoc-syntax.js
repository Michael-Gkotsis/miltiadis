/**
 * `local/tsdoc-syntax`: every `/** ... *\/` comment is valid TSDoc (STD-CMT-01, STD-CMT-19).
 *
 * @remarks
 * Owns: parsing each doc comment with Microsoft's TSDoc parser (`@microsoft/tsdoc`), configured by the
 * `tsdoc.json` that `@microsoft/tsdoc-config` finds from the file's folder upwards, and reporting
 * every message the parser logs. It does what `eslint-plugin-tsdoc` `tsdoc/syntax` does; that plugin
 * is not used because its dependency on `@typescript-eslint/utils` 8.56 pulls in `minimatch` 10, which
 * has two open advisories (docs/security/audit-2026-12-11.md, addendum M00-T05).
 * Does not own: the tag list (`tsdoc.json` at the repository root) or the JSDoc rules
 * (`eslint-plugin-jsdoc`, `config.js`).
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */
import { TextRange, TSDocConfiguration, TSDocParser } from '@microsoft/tsdoc';
import { TSDocConfigFile } from '@microsoft/tsdoc-config';
import { dirname } from 'node:path';

/** @type {Map<string, { parser: InstanceType<typeof TSDocParser>, problem: string | null }>} */
const parsers = new Map();

/**
 * The parser for the folder of a file (cached: one `tsdoc.json` serves every file below it).
 *
 * @param {string} folder
 */
function parserFor(folder) {
  let entry = parsers.get(folder);
  if (entry === undefined) {
    const configuration = new TSDocConfiguration();
    let problem = null;
    try {
      const file = TSDocConfigFile.loadForFolder(folder);
      if (!file.fileNotFound) {
        if (file.hasErrors) problem = file.getErrorSummary();
        file.configureParser(configuration);
      }
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    entry = { parser: new TSDocParser(configuration), problem };
    parsers.set(folder, entry);
  }
  return entry;
}

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Doc comments are valid TSDoc (STD-CMT-19).' },
    schema: [],
    messages: {
      syntax: '{{id}}: {{text}}',
    },
  },
  create(context) {
    const { sourceCode } = context;
    return {
      Program() {
        const { parser, problem } = parserFor(dirname(context.filename));
        if (problem !== null) {
          context.report({
            loc: { line: 1, column: 0 },
            messageId: 'syntax',
            data: { id: 'tsdoc-config', text: problem },
          });
        }
        for (const comment of sourceCode.getAllComments()) {
          if (
            comment.type !== 'Block' ||
            !comment.value.startsWith('*') ||
            comment.range === undefined
          ) {
            continue;
          }
          const range = TextRange.fromStringRange(
            sourceCode.text,
            comment.range[0],
            comment.range[1],
          );
          if (range.length < 5) continue; // `/***/`
          for (const message of parser.parseRange(range).log.messages) {
            context.report({
              loc: {
                start: sourceCode.getLocFromIndex(message.textRange.pos),
                end: sourceCode.getLocFromIndex(message.textRange.end),
              },
              messageId: 'syntax',
              data: { id: message.messageId, text: message.unformattedText },
            });
          }
        }
      },
    };
  },
};
