/**
 * The lint blocks of the local rules: which rule applies to which files.
 *
 * @remarks
 * Owns: the scoping of the package-boundary, map-part, determinism, single-door, SQL, security, guard-tag,
 * comment-tag, module-header, suppression and TSDoc rules (`localBlocks`), of the JSDoc rules of
 * `eslint-plugin-jsdoc` (`docBlocks`), of the React hooks and compiler rules of
 * `eslint-plugin-react-hooks` (`reactBlocks`) and of the message catalogue rules (`i18nBlocks`)
 * (M0 plan 9.1, 9.2). `eslint.config.js` spreads them; the fixture check (`pnpm tools
 * lint-fixtures`) runs the same arrays, so a rule that is registered but scoped wrongly fails its
 * fixture. Every restriction message below is unique: a fixture names it and the check demands one
 * failing fixture for each.
 * Does not own: the typescript-eslint presets or the parser set-up (`eslint.config.js`).
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * A flat config keeps only the last options of a rule that several blocks set for one file, so each
 * core `no-restricted-*` rule is set in exactly one block (the engines), and the other doors are local
 * rules with their own tables.
 *
 * @packageDocumentation
 */
import i18next from 'eslint-plugin-i18next';
import jsdoc from 'eslint-plugin-jsdoc';
import reactHooks from 'eslint-plugin-react-hooks';
import { builtinModules } from 'node:module';
import plugin from './index.js';
import { EXACT_MATH_MEMBERS } from './util.js';

const ENGINES = ['packages/{domain,terrain,sim}/src/**/*.ts'];
const SOURCES = ['packages/**/*.{ts,tsx,js,mjs}'];

/** Files that start with a module header (STD-CMT-05): the engines, `symbology`, entry files and slice indexes. */
const HEADERED = [
  'packages/{domain,terrain,sim,symbology}/src/**/*.ts',
  'packages/*/src/index.ts',
  'packages/tools/src/cli.ts',
  'packages/app/src/**/index.ts',
  'packages/app/src/workers/*.ts',
  'packages/app/src/main/probe/utility-entry.ts',
  'packages/app/src/main/storage/worker.ts',
];
/** The TypeScript of the packages: where doc comments are TSDoc and JSDoc rules apply. */
const PACKAGE_TS = ['packages/*/src/**/*.{ts,tsx}'];
/** Feature-Sliced Design and React live here only. */
const RENDERER = ['packages/app/src/renderer/**/*.{ts,tsx}'];
const GLOBAL_OBJECTS = '(?:globalThis|self|window|global)';

/** Globals an engine may not read, with the reason shown to the author. */
const BANNED_GLOBALS = [
  ['Date', 'time enters an engine as an integer argument'],
  ['Intl', 'it depends on the locale data of the runtime'],
  ['performance', 'it reads a clock'],
  ['crypto', 'random numbers come from the Threefry stream, hashes from the Hasher port'],
  ['navigator', 'it reads the host'],
  ['setTimeout', 'timers are not inputs'],
  ['setInterval', 'timers are not inputs'],
  ['setImmediate', 'timers are not inputs'],
  ['clearTimeout', 'timers are not inputs'],
  ['clearInterval', 'timers are not inputs'],
  ['queueMicrotask', 'scheduling order is not an input'],
  ['WeakRef', 'garbage collection timing is not an input'],
  ['FinalizationRegistry', 'garbage collection timing is not an input'],
];

const exact = EXACT_MATH_MEMBERS.join('|');
const bannedNames = BANNED_GLOBALS.map(([name]) => name).join('|');

export const localBlocks = [
  { name: 'miltiadis/local-plugin', plugins: { local: plugin } },

  {
    // Determinism block of SIM-DET-02 (M0 plan 9.1): the engines compute the same bytes everywhere.
    name: 'miltiadis/local-determinism',
    files: ENGINES,
    rules: {
      'no-restricted-globals': [
        'error',
        ...BANNED_GLOBALS.map(([name, reason]) => ({
          name,
          message: `\`${name}\` is not allowed in an engine: ${reason} (SIM-DET-02).`,
        })),
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "BinaryExpression[operator='**'], AssignmentExpression[operator='**=']",
          message: 'Exponentiation is implementation-approximated; use det-math (SIM-DET-02).',
        },
        {
          selector: `MemberExpression[object.name='Math'][computed=false]:not([property.name=/^(?:${exact})$/])`,
          message: 'Only the 12 exact Math members are allowed in an engine (SIM-DET-02).',
        },
        {
          selector: "MemberExpression[object.name='Math'][computed=true]",
          message: 'No computed access to Math in an engine (SIM-DET-02).',
        },
        {
          selector: "MemberExpression[computed=false][property.name='Math']",
          message: 'Reach Math only as the bare global, never through another object (SIM-DET-02).',
        },
        {
          selector: `MemberExpression[computed=false][object.name=/^${GLOBAL_OBJECTS}$/][property.name=/^(?:${bannedNames})$/]`,
          message:
            'A banned global is also banned through globalThis, self, window and global (SIM-DET-02).',
        },
        {
          selector: 'ForInStatement',
          message: 'Iterate a sorted key array instead of `for...in` (SIM-DET-03).',
        },
        {
          selector:
            'CallExpression[callee.property.name=/^(?:sort|toSorted)$/][arguments.length=0]',
          message:
            'Sorting needs an explicit comparator with a total order ending in a stable id (SIM-DET-03).',
        },
        {
          selector:
            'CallExpression[callee.property.name=/^(?:localeCompare|toLocale.*|normalize)$/]',
          message: 'Locale and Unicode-version dependent: not allowed in an engine (SIM-DET-02).',
        },
        {
          selector: "ImportExpression, CallExpression[callee.name='require']",
          message:
            'Dynamic import and `require` would hide an import from the rules; use a static import.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // Anchored with `/`: a bare `domain` (a Node module) would also match `@miltiadis/domain`.
              group: ['node:*', ...builtinModules.map((name) => `/${name}`)],
              message:
                'An engine imports no Node module; the host passes in what it needs (SIM-DET-02).',
            },
            {
              group: ['proj4', 'proj4/*'],
              message:
                '`proj4` is not allowed in an engine; its results are not bit-stable (SIM-DET-02).',
            },
            {
              group: ['@miltiadis/app', '@miltiadis/app/*'],
              message: 'An engine never imports `app` (STD-TS-11).',
            },
          ],
        },
      ],
      'local/exact-math-only-in-det-math': 'error',
    },
  },

  {
    // Security rules (M0 plan 9.1): everywhere.
    name: 'miltiadis/local-security',
    files: ['**/*.{ts,tsx,js,mjs,cjs}'],
    rules: {
      'no-eval': ['error', { allowIndirect: false }],
      'no-new-func': 'error',
      'local/no-unsafe-apis': 'error',
    },
  },

  {
    name: 'miltiadis/local-boundaries',
    files: SOURCES,
    rules: {
      'local/package-boundaries': 'error',
      'local/single-door': 'error',
      'local/map-part': 'error',
    },
  },

  {
    name: 'miltiadis/local-sql',
    files: ['packages/app/src/main/**/*.ts'],
    rules: { 'local/sql-constant-text': 'error' },
  },

  {
    name: 'miltiadis/local-guard-tag',
    files: ['packages/*/src/**/*.{test,spec}.{ts,tsx}', 'packages/app/e2e/specs/**/*.ts'],
    rules: { 'local/guard-tag': 'error' },
  },
];

/**
 * The JSDoc rules (STD-CMT-19): `eslint-plugin-jsdoc` with its `recommended-tsdoc-error` set, the
 * rules STD-CMT-03 asks for, and `require-jsdoc` on exports only.
 *
 * `require-param`, `require-returns` and `require-yields` are off on purpose: a tag is written only
 * when it adds something (STD-CMT-03), so their absence is not a defect; a tag that is written must
 * have a name and a description (`require-param-description` and the others stay on).
 */
export const docBlocks = [
  {
    name: 'miltiadis/doc-comments',
    files: PACKAGE_TS,
    plugins: { jsdoc },
    rules: {
      ...jsdoc.configs['flat/recommended-tsdoc-error'].rules,
      'jsdoc/require-param': 'off',
      'jsdoc/require-returns': 'off',
      'jsdoc/require-yields': 'off',
      'jsdoc/require-jsdoc': 'off', // set below, for exports only
      'jsdoc/tag-lines': ['error', 'any', { startLines: null }], // the plan's examples leave a blank line before `@remarks`
      'jsdoc/informative-docs': 'error',
      'jsdoc/no-types': 'error',
    },
  },
  {
    // STD-CMT-02: every exported symbol of the engines and of an entry point or slice index has a summary.
    name: 'miltiadis/doc-comments-exports',
    files: ['packages/{domain,terrain,sim,symbology}/src/**/*.ts', 'packages/*/src/**/index.ts'],
    ignores: ['**/*.{test,spec,bench}.ts', '**/*.d.ts', 'packages/domain/src/schemas/**'],
    rules: {
      'jsdoc/require-jsdoc': [
        'error',
        {
          publicOnly: true,
          require: {
            FunctionDeclaration: true,
            ClassDeclaration: true,
            ArrowFunctionExpression: true,
            FunctionExpression: false,
            MethodDefinition: true,
          },
          contexts: ['TSInterfaceDeclaration', 'TSTypeAliasDeclaration', 'TSEnumDeclaration'],
        },
      ],
    },
  },
  {
    // STD-CMT-19: an engine function that throws says which error it throws.
    name: 'miltiadis/doc-comments-throws',
    files: ['packages/{domain,terrain,sim}/src/**/*.ts'],
    ignores: ['**/*.{test,spec,bench}.ts'],
    rules: { 'jsdoc/require-throws': 'error' },
  },
];

/** The rules of `docBlocks` that must have a failing fixture (STD-TEST-15): the ones STD-CMT-19 names. */
export const docFixtureRules = [
  'jsdoc/informative-docs',
  'jsdoc/no-types',
  'jsdoc/require-jsdoc',
  'jsdoc/require-throws',
  'jsdoc/check-tag-names',
];

/**
 * The comment and documentation rules that are ours (STD-CMT-05, -06, -13, -19): comment tags,
 * module headers, suppressions with a reason, and TSDoc syntax. Kept apart from `localBlocks` because
 * the fixtures of the older rules are small virtual files without headers; `lint-fixtures` applies
 * this array and `docBlocks` only to the fixtures in `fixtures/comments/`.
 */
export const commentBlocks = [
  {
    // STD-CMT-06 (M0 plan 9.2): the anchor-tag vocabulary, in every comment of every source file.
    name: 'miltiadis/local-comment-tags',
    files: SOURCES,
    rules: { 'local/comment-tags': 'error' },
  },

  {
    // The fixtures name their own budget file: `budgets.json` arrives with M00-T25.
    name: 'miltiadis/local-comment-tags-fixtures',
    files: ['packages/tools/eslint-plugin-local/fixtures/comments/**'],
    rules: {
      'local/comment-tags': [
        'error',
        { budgets: 'packages/tools/eslint-plugin-local/fixtures/comments/budgets.json' },
      ],
    },
  },

  {
    // STD-CMT-13: a suppression says why it is safe.
    name: 'miltiadis/local-suppressions',
    files: ['**/*.{ts,tsx,js,mjs,cjs}'],
    rules: { 'local/suppression-reason': 'error' },
  },

  {
    // STD-CMT-05: a module contract header.
    name: 'miltiadis/local-module-header',
    files: HEADERED,
    ignores: ['**/*.{test,spec,bench}.{ts,tsx}', '**/*.d.ts'],
    rules: { 'local/module-header': 'error' },
  },

  {
    // STD-CMT-01, STD-CMT-19: doc comments are valid TSDoc (tags in `tsdoc.json`).
    name: 'miltiadis/local-tsdoc',
    files: PACKAGE_TS,
    rules: { 'local/tsdoc-syntax': 'error' },
  },
];

const REACT_PRESET = reactHooks.configs.flat['recommended-latest'];

/**
 * The rules of React and of the React Compiler (STD-REACT-01; M0 plan 9.1): the `recommended-latest`
 * preset of `eslint-plugin-react-hooks`, with its two warnings raised, since every rule is `error`.
 */
export const reactBlocks = [
  {
    name: 'miltiadis/react',
    files: RENDERER,
    plugins: REACT_PRESET.plugins,
    rules: Object.fromEntries(Object.keys(REACT_PRESET.rules).map((name) => [name, 'error'])),
  },
];

/** The rules of `reactBlocks` that must have a failing fixture (STD-TEST-15): both kinds of the preset. */
export const reactFixtureRules = [
  'react-hooks/rules-of-hooks',
  'react-hooks/exhaustive-deps',
  'react-hooks/refs',
  'react-hooks/set-state-in-render',
];

/** Attributes of a component whose text value is a name for code, never shown to a person. */
const CODE_ATTRIBUTES = [
  'className',
  'role',
  'slot',
  'tone',
  'variant',
  'type',
  'key',
  'id',
  'width',
  'height',
  'style',
];

/**
 * The rules of the message catalogue (STD-I18N-01, -02; M0 plan 8, 10.2): no literal text in JSX and
 * no message key built at run time, in the renderer. The spike pages, which no release holds, and the
 * tests are left out.
 */
export const i18nBlocks = [
  {
    name: 'miltiadis/i18n',
    files: RENDERER,
    ignores: ['packages/app/src/renderer/spikes/**', '**/*.test.{ts,tsx}'],
    plugins: { i18next },
    rules: {
      'i18next/no-literal-string': [
        'error',
        {
          // Text and attributes, template literals included.
          mode: 'jsx-only',
          'should-validate-template': true,
          'jsx-attributes': { exclude: CODE_ATTRIBUTES },
        },
      ],
      'local/static-message-key': 'error',
    },
  },
];
