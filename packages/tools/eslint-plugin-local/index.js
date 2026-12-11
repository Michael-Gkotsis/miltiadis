/**
 * `eslint-plugin-local`: the lint rules that only this repository needs.
 *
 * @remarks
 * Owns: the rule table (registered as `local/<name>` by `eslint.config.js`) and nothing else; each
 * rule lives in `rules/` with its own header, and `config.js` says where each applies. Every rule and
 * every restriction of `config.js` has a fixture in `fixtures/` that must fail as intended
 * (STD-TEST-15); `pnpm tools lint-fixtures`, a step of `pnpm check`, runs them.
 * Does not own: the comment-tag and module-header rules (M00-T05 adds them here).
 * Runs in: Node 24 and 26 only (ESLint). Plain JavaScript, so the lint configuration loads without a build.
 *
 * @packageDocumentation
 */
import { rule as exactMathOnlyInDetMath } from './rules/exact-math-only-in-det-math.js';
import { rule as guardTag } from './rules/guard-tag.js';
import { rule as noUnsafeApis } from './rules/no-unsafe-apis.js';
import { rule as packageBoundaries } from './rules/package-boundaries.js';
import { rule as singleDoor } from './rules/single-door.js';
import { rule as sqlConstantText } from './rules/sql-constant-text.js';

export default {
  meta: { name: 'eslint-plugin-local' },
  rules: {
    'exact-math-only-in-det-math': exactMathOnlyInDetMath,
    'guard-tag': guardTag,
    'no-unsafe-apis': noUnsafeApis,
    'package-boundaries': packageBoundaries,
    'single-door': singleDoor,
    'sql-constant-text': sqlConstantText,
  },
};
