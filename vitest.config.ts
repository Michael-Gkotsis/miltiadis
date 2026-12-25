/**
 * Vitest configuration: the one test configuration of the repository (M0 plan 2.1, 7.9; STD-TEST-02).
 *
 * @remarks
 * Owns: the guard-tag vocabulary as Vitest tags with strict tags on (`test-strategy.md` Rule 1, change
 * C1), one inline project per package that has tests (`domain`; `tools` from M00-T11; `terrain` and `sim` from M00-T12; `app` from M00-T13), the set-up file of the engine projects
 * (`installThrowingMath()`, M0 plan 4.3), the type-test mode (STD-TEST-17) and the hand-over of the
 * shared known-answer files and of the built kernel module to the tests (`test.provide`, read with
 * `inject()`), and the line floor of the engine packages.
 * Does not own: the tag names (`packages/tools/eslint-plugin-local/guard-tags.json`, read below, which
 * `local/guard-tag` reads too); the test budget and its gate (`tests/budget.json`, M00-T25).
 * Runs in: Node 24 and 26 only (Vitest's main process).
 *
 * A tag name may hold a colon: Vitest 5.1.2 refuses only spaces, `!`, `*`, `&`, `|`, `(`, `)` and the
 * words `and`, `or`, `not` in a name, and its `--tags-filter` reads `hot:detmath` as one tag.
 *
 * Tags that are patterns in `guard-tags.json` (`exit:<Mxx-Xnn>`, `regression:<issue>`) cannot be declared
 * ahead of their use, so with strict tags on a test that carries one fails until its name is added
 * here. Unit, property and type tests get no retries (STD-TEST-11).
 *
 * Known-answer files live once, under `crates/kernels-check/vectors/`, where `cargo test` reads them
 * too (M0 plan 3.9: three implementations, one answer). Engine tests import no Node module, so this
 * file reads each one and provides its text; the files are rerun triggers, so `vitest run --changed`
 * reruns everything when a vector changes. The vector files of `det-math` lie in
 * `packages/domain/fixtures/det-math/`, the reference files of `geo` in `packages/domain/fixtures/geo/`, and
 * only the `domain` project is given them.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { configDefaults, defineConfig } from 'vitest/config';

/** The shape of `guard-tags.json` that this file reads. */
interface GuardVocabulary {
  readonly guard: { readonly fixed: readonly string[]; readonly hot: readonly string[] };
  readonly modifiers: readonly string[];
}

const vocabulary = JSON.parse(
  readFileSync(
    new URL('packages/tools/eslint-plugin-local/guard-tags.json', import.meta.url),
    'utf8',
  ),
) as GuardVocabulary;

const tags = [
  ...vocabulary.guard.fixed.map((name) => ({ name, description: 'guard tag' })),
  ...vocabulary.guard.hot.map((id) => ({ name: `hot:${id}`, description: 'guard tag: hot path' })),
  ...vocabulary.modifiers.map((name) => ({ name, description: 'modifier tag' })),
  // Pattern tags in use, declared by name (see the file header).
  {
    name: 'exit:M00-X01',
    description: 'guard tag: exit item M00-X01 (`pnpm check`: the gates themselves)',
  },
  {
    name: 'exit:M00-X07',
    description:
      'guard tag: exit item M00-X07 (the answers of spikes S-05 and S-15, and the worker messages)',
  },
  {
    name: 'exit:M00-X08',
    description: 'guard tag: exit item M00-X08 (the hardware probe runs and gives a profile)',
  },
  {
    name: 'exit:M00-X09',
    description: 'guard tag: exit item M00-X09 (the empty-map frame time is recorded)',
  },
  {
    name: 'exit:M00-X14',
    description: 'guard tag: exit item M00-X14 (the bundled fonts and their glyph coverage)',
  },
  {
    name: 'exit:M01-X04',
    description:
      'guard tag: exit item M01-X04 (the gestures and the pack states behind the mouse and touch flows)',
  },
  {
    name: 'exit:M01-X06',
    description: 'guard tag: exit item M01-X06 (the figures of the reference machine are taken)',
  },
  {
    name: 'exit:M02-X11',
    description: 'guard tag: exit item M02-X11 (a pack made in the application from files)',
  },
];

/** Engine packages run every test with the throwing-`Math` guard installed (M0 plan 4.3). */
const ENGINE_SETUP = 'packages/domain/src/testing/vitest-setup.ts';

/** The shared known-answer files (M0 plan 3.9), relative to the repository root. */
const VECTORS = 'crates/kernels-check/vectors';

/** The text of one known-answer file; the test parses and checks it. */
const vectorText = (file: string): string =>
  readFileSync(new URL(`${VECTORS}/${file}`, import.meta.url), 'utf8');

/** The kernel module that `pnpm kernels:build` writes (M00-T11); `pnpm check` builds it before Vitest. */
const KERNELS_WASM = 'packages/terrain/dist/kernels/kernels.wasm';

/**
 * The kernel module as lower-case hex, for the engine tests, which import no Node module; empty
 * when the module is not built (those tests then fail and say to run `pnpm kernels:build`).
 */
const kernelsWasmHex = (): string => {
  const url = new URL(KERNELS_WASM, import.meta.url);
  return existsSync(url) ? Buffer.from(readFileSync(url)).toString('hex') : '';
};

/** The inputs and correctly rounded outputs of the float functions (M1 plan 3.9), one file each. */
const DET_MATH_VECTORS = 'packages/domain/fixtures/det-math';

/** The `det-math` vector files as lower-case hex, by function name. */
const detMathVectorsHex = (): Record<string, string> => {
  const folder = new URL(`${DET_MATH_VECTORS}/`, import.meta.url);
  return Object.fromEntries(
    readdirSync(folder).map((file) => [
      file.replace(/\.vec$/, ''),
      readFileSync(new URL(file, folder)).toString('hex'),
    ]),
  );
};

/** The coordinates, references and geodesics of PROJ and GeographicLib (M1 plan 3.9, 10.2). */
const GEO_REFERENCES = 'packages/domain/fixtures/geo';

/** The text of `<name>-reference.v1.csv`, by name. */
const geoReferenceText = (): Record<string, string> =>
  Object.fromEntries(
    ['utm', 'mgrs', 'geodesic', 'crs'].map((name) => [
      name,
      readFileSync(new URL(`${GEO_REFERENCES}/${name}-reference.v1.csv`, import.meta.url), 'utf8'),
    ]),
  );

/** The published test values of the World Magnetic Model (M1 plan 3.9). */
const WMM_TEST_VALUES = 'packages/domain/fixtures/geo/wmm2025-test-values.csv';

/** The committed fixture terrain pack, which the builder's tests and the application's read (M1 plan 10). */
const FIXTURE_PACKS = 'packages/app/e2e/fixtures/packs';

/** Type tests (`*.type.test.ts`) run in Vitest's type-check mode only, never at run time (STD-TEST-17). */
const TYPE_TESTS = '**/*.type.test.ts';

/**
 * The digests over 10,000 positions. `pnpm tools mutation` leaves them out: a digest notices any change
 * of a result, so it would hide which mutants the tests that say what is right do not notice.
 */
const DIGESTS = '**/geo.golden.test.ts';

/** Lines of each engine package that a test must run (M0 plan 10.1; test-strategy.md change C3). */
const LINE_FLOOR_PERCENT = 80;

export default defineConfig({
  test: {
    tags,
    strictTags: true,
    retry: 0,
    // Measured with `--coverage` only (`pnpm check --group unit`). The floor is a safety net, not a goal:
    // hot paths gate on the mutation score and on their changed lines (`pnpm tools coverage`).
    coverage: {
      provider: 'v8',
      include: ['packages/{domain,terrain,sim}/src/**/*.ts'],
      exclude: ['**/*.test.ts', 'packages/*/src/testing/**'],
      reporter: ['text-summary', 'json'],
      reportsDirectory: 'test-results/coverage',
      thresholds: Object.fromEntries(
        ['domain', 'terrain', 'sim'].map((name) => [
          `packages/${name}/src/**`,
          { lines: LINE_FLOOR_PERCENT },
        ]),
      ),
    },
    provide: {
      katSha256Text: vectorText('sha256.json'),
      katTileCodecText: vectorText('tile-codec.json'),
      katPyramidText: vectorText('pyramid.json'),
      katUpsampleText: vectorText('upsample.json'),
      katLosText: vectorText('los.json'),
      katViewshedR2Text: vectorText('viewshed-r2.json'),
      katViewshedR3Text: vectorText('viewshed-r3.json'),
      katExposureText: vectorText('exposure.json'),
      katSlopeText: vectorText('slope.json'),
      katSampleText: vectorText('sample.json'),
      kernelsWasmHex: kernelsWasmHex(),
    },
    forceRerunTriggers: [
      ...configDefaults.forceRerunTriggers,
      `${VECTORS}/**`,
      `${DET_MATH_VECTORS}/**`,
      `${GEO_REFERENCES}/**`,
      `${FIXTURE_PACKS}/**`,
      KERNELS_WASM,
    ],
    projects: [
      {
        extends: true,
        test: {
          name: 'domain',
          provide: {
            detMathVectorsHex: detMathVectorsHex(),
            geoReferenceText: geoReferenceText(),
            wmmTestValuesCsv: readFileSync(new URL(WMM_TEST_VALUES, import.meta.url), 'utf8'),
          },
          include: ['packages/domain/src/**/*.test.ts'],
          exclude: [TYPE_TESTS, ...(process.env['MILTIADIS_MUTATION'] === 'true' ? [DIGESTS] : [])],
          setupFiles: [ENGINE_SETUP],
          typecheck: {
            enabled: true,
            include: [`packages/domain/src/${TYPE_TESTS}`],
            tsconfig: 'packages/domain/tsconfig.typecheck.json',
          },
        },
      },
      {
        extends: true,
        test: {
          name: 'terrain',
          include: ['packages/terrain/src/**/*.test.ts'],
          setupFiles: [ENGINE_SETUP],
        },
      },
      {
        extends: true,
        test: {
          name: 'sim',
          include: ['packages/sim/src/**/*.test.ts'],
          setupFiles: [ENGINE_SETUP],
        },
      },
      {
        extends: true,
        // The renderer's one alias, as `electron.vite.config.mjs` and its `tsconfig.json` set it.
        resolve: { alias: { '@': `${import.meta.dirname}/packages/app/src/renderer` } },
        test: {
          // The Electron application (M00-T13 on): main-process code that takes its Electron members as
          // arguments, so it runs in Node with no Electron. No engine set-up: `app` may use any Node API.
          name: 'app',
          include: ['packages/app/src/**/*.test.ts'],
          exclude: [TYPE_TESTS],
          typecheck: {
            enabled: true,
            include: [`packages/app/src/{ipc-contract,renderer}/${TYPE_TESTS}`],
            tsconfig: 'packages/app/tsconfig.typecheck.json',
          },
        },
      },
      {
        extends: true,
        test: {
          // The pack builder (M02-T26): Node only, like the tools that it came from.
          name: 'packs',
          include: ['packages/packs/src/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          // Node-only tools (M00-T11 on): no engine set-up, since tools may use any Node API and `Math`.
          name: 'tools',
          include: ['packages/tools/src/**/*.test.ts'],
        },
      },
    ],
  },
});
