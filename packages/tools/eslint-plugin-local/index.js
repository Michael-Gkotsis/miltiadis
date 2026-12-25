/**
 * `eslint-plugin-local`: the lint rules that only this repository needs.
 *
 * @remarks
 * Owns: the rule table (registered as `local/<name>` by `eslint.config.js`) and nothing else; each
 * rule lives in `rules/` with its own header, and `config.js` says where each applies. Every rule and
 * every restriction of `config.js` has a fixture in `fixtures/` that must fail as intended
 * (STD-TEST-15); `pnpm tools lint-fixtures`, a step of `pnpm check`, runs them.
 * Does not own: the TSDoc and JSDoc rules of third-party plugins (`config.js` wires `eslint-plugin-jsdoc`).
 * Runs in: Node 24 and 26 only (ESLint). Plain JavaScript, so the lint configuration loads without a build.
 *
 * @packageDocumentation
 */
import { rule as commentTags } from './rules/comment-tags.js';
import { rule as exactMathOnlyInDetMath } from './rules/exact-math-only-in-det-math.js';
import { rule as guardTag } from './rules/guard-tag.js';
import { rule as mapPart } from './rules/map-part.js';
import { rule as moduleHeader } from './rules/module-header.js';
import { rule as noUnsafeApis } from './rules/no-unsafe-apis.js';
import { rule as packageBoundaries } from './rules/package-boundaries.js';
import { rule as singleDoor } from './rules/single-door.js';
import { rule as sqlConstantText } from './rules/sql-constant-text.js';
import { rule as staticMessageKey } from './rules/static-message-key.js';
import { rule as suppressionReason } from './rules/suppression-reason.js';
import { rule as tsdocSyntax } from './rules/tsdoc-syntax.js';

export default {
  meta: { name: 'eslint-plugin-local' },
  rules: {
    'comment-tags': commentTags,
    'exact-math-only-in-det-math': exactMathOnlyInDetMath,
    'guard-tag': guardTag,
    'map-part': mapPart,
    'module-header': moduleHeader,
    'no-unsafe-apis': noUnsafeApis,
    'package-boundaries': packageBoundaries,
    'single-door': singleDoor,
    'sql-constant-text': sqlConstantText,
    'static-message-key': staticMessageKey,
    'suppression-reason': suppressionReason,
    'tsdoc-syntax': tsdocSyntax,
  },
};
