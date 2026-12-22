/**
 * ESLint flat configuration: the one lint configuration of the repository (M0 plan 9.1, STD-TS-18).
 *
 * @remarks
 * Owns: the order and scope of the lint blocks; the typescript-eslint presets; the type-aware
 * set-up (`projectService` over the same `tsconfig` files that `tsc --build` compiles).
 * Does not own: the local rules and the third-party rule sets for documentation and React
 * (`packages/tools/eslint-plugin-local`; their blocks and scopes are in its `config.js`, M00-T04,
 * M00-T05, M00-T16 and M00-T19).
 *
 * Every rule is `error` and ESLint runs with `--max-warnings 0` (`ci/check.mjs`); unused
 * suppressions are errors too. Two compilers read the same files: `tsc` (TypeScript 7) compiles,
 * and typescript-eslint loads the package named `typescript`, which is the TypeScript 6 alias of
 * STD-TS-02 (`pnpm-workspace.yaml`, catalog). `pnpm tools compiler-pair` checks that pairing.
 *
 * Runs in: Node 24 and 26 only.
 */
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import {
  commentBlocks,
  docBlocks,
  i18nBlocks,
  localBlocks,
  reactBlocks,
} from './packages/tools/eslint-plugin-local/config.js';

/** Source files that a `tsconfig.json` of a package compiles; they get the type-aware presets. */
const typed = ['packages/*/src/**/*.{ts,tsx}', 'packages/app/e2e/**/*.ts'];
/** Scripts outside every `tsconfig` (CI, configuration): linted without type information. */
const scripts = [
  '*.{js,mjs}',
  'vitest.config.ts', // M00-T07: TypeScript, but outside every tsconfig, so linted without type information
  'ci/**/*.{js,mjs}',
  'packages/tools/eslint-plugin-local/**/*.js',
];

export default defineConfig([
  {
    name: 'miltiadis/linter-options',
    linterOptions: {
      reportUnusedDisableDirectives: 'error', // STD-CMT-13: a suppression that suppresses nothing is a defect
    },
  },

  globalIgnores([
    '**/node_modules/',
    '**/dist/',
    '**/out/',
    '**/target/',
    'vendor/',
    'docs/',
    '.claude/', // gates owned by the owner (hooks, settings)
    'tools/', // Python delivery tooling
    // Deliberately bad inputs of the self-tests: they must fail, not pass (STD-TEST-15).
    'packages/tools/src/ci/fixtures/',
    'packages/tools/eslint-plugin-local/fixtures/',
  ]),

  {
    name: 'miltiadis/typescript',
    files: typed,
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // STD-TS-06: every `switch` over a union ends in an exhaustive check.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
      // STD-CMT-13: `@ts-ignore` is banned; `@ts-expect-error` needs a description.
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-ignore': true,
          'ts-expect-error': 'allow-with-description',
          minimumDescriptionLength: 10,
        },
      ],
    },
  },

  {
    name: 'miltiadis/scripts',
    files: scripts,
    extends: [tseslint.configs.strict, tseslint.configs.stylistic],
  },

  // ---- Slots for later tasks (each adds a block here, in the same commit as its rules) ----
  // M00-T04  `local/*` rules from packages/tools/eslint-plugin-local: package boundaries, the
  //          determinism block (domain, terrain, sim), single-door rules, SQL and security rules,
  //          the guard-tag rule. `pnpm tools lint-fixtures` runs the same blocks over the fixtures.
  ...localBlocks,
  // M00-T05  `local/comment-tags`, `local/module-header`, `local/tsdoc-syntax` and the `-- SAFETY:`
  //          suppression rule (STD-CMT-13) are `commentBlocks`; the JSDoc set of STD-CMT-19
  //          (`eslint-plugin-jsdoc`) is `docBlocks` here.
  ...commentBlocks,
  ...docBlocks,
  // M00-T16  React hooks and compiler rules for `packages/app/src/renderer/**` (STD-REACT-01).
  ...reactBlocks,
  // M00-T19  No literal text in JSX and no built message key in the renderer (STD-I18N).
  ...i18nBlocks,
]);
