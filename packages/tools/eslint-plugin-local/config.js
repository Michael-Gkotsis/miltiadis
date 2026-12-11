/**
 * The lint blocks of the local rules: which rule applies to which files.
 *
 * @remarks
 * Owns: the scoping of the package-boundary, determinism, single-door, SQL, security and guard-tag
 * rules (M0 plan 9.1). `eslint.config.js` spreads `localBlocks`; the fixture check (`pnpm tools
 * lint-fixtures`) runs the same array, so a rule that is registered but scoped wrongly fails its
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
import { builtinModules } from 'node:module';
import plugin from './index.js';
import { EXACT_MATH_MEMBERS } from './util.js';

const ENGINES = ['packages/{domain,terrain,sim}/src/**/*.ts'];
const SOURCES = ['packages/**/*.{ts,tsx,js,mjs}'];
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
