/**
 * Steiger: the Feature-Sliced Design lint of the renderer (M0 plan 9.1; STD-FSD-11).
 *
 * @remarks
 * Owns: the rule set of `pnpm check`'s Steiger step: the recommended set plus
 * `fsd/no-wildcard-exports` and `fsd/import-locality`.
 * Does not own: the package boundaries and the single doors (ESLint, `local/*`).
 * Runs in: Node 24 and 26 only.
 */
import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    rules: {
      'fsd/no-wildcard-exports': 'error',
      // An import that leaves its slice is written from `@/`, one inside it relatively.
      'fsd/import-locality': 'error',
      // Off until M3: planned slices with one consumer are destinations (STD-FSD-03).
      'fsd/insignificant-slice': 'off',
    },
  },
]);
