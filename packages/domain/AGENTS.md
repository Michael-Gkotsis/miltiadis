# @miltiadis/domain: instructions for coding agents

The domain core shared by every runtime: brands, `Result`, errors, byte helpers, the `Hasher` port, exact `Math` and the schemas of the persisted files.
Runs in: Every runtime: Web Worker, Node 24 and 26, utility process, renderer and main. No DOM, no Node imports.

## Commands (run from the repository root)
- Tests: `pnpm --filter @miltiadis/domain test` (the Vitest project `domain`; the throwing-`Math` guard is installed in every run). Type tests are `*.type.test.ts`.
- The pack manifest page `docs/formats/terrain-pack-manifest-v1.md` is generated: after a change of its schema run `pnpm exec vitest run packages/domain/src/formats/pack-manifest.test.ts -u` and commit the page. `docs/formats/project-v1.md` likewise, by `project.test.ts`.
- Everything a pull request needs: `pnpm check`.

## Boundaries
- Imports Zod only, as `import * as z from 'zod/mini'` (lint refuses `zod`): checks go in `.check(...)`, limits first and `z.describe` last. Schemas live in `src/schemas/` (the sub-project without `isolatedDeclarations`). Integers, no `Date`, no `Intl`, `Math` only through `det-math/exact.ts` (the lint block enforces it; do not suppress it).
- `fixtures/det-math/*.vec` are reference files: no check regenerates them (procedure: `packages/tools/src/geo-data/gen-det-math-vectors.md`). A change of `det-math` that alters one output bit changes its digest in `src/testing/identity.ts`, and with it every recorded result.
- `fixtures/geo/*.v1.csv` are reference files of PROJ, GeographicLib and GEOTRANS: no check regenerates them (procedure: `packages/tools/src/geo-data/gen-geo-reference.md`). A change of `src/geo` that alters one output bit changes a digest in `src/testing/identity.ts`. The canaries S-04 and S-08 compare the same digests in Electron.
- `fixtures/geo/wmm2025-test-values.csv` is a reference file copied from the model's authors: no check regenerates it, and its header names the source.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.
- Runs in every runtime. A change that can alter recorded output needs a golden or parity test.

## Ask the owner first
- Any schema version change; any new dependency.
- The truncation rule of MGRS, a sign convention of a bearing or an angle, or a reference file.
