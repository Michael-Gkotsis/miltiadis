# @miltiadis/domain
The domain core shared by every runtime: brands, `Result`, errors, byte helpers, the `Hasher` port, exact `Math` and the schemas of the persisted files.

## Runs in
Every runtime: Web Worker, Node 24 and 26, utility process, renderer and main. No DOM, no Node imports.

## Public interface
- `@miltiadis/domain`: `src/index.ts`, named exports only: `Brand`, `Result` with `ok` and `err`, the errors `UserError`, `DataError`, `InvariantError`, `AbortError` with `errorFacts` (what a log may say of one), `assertNever`, `assertLittleEndian`, `toHex` and `fromHex`, the 12 exact `Math` members of `det-math/exact.ts`, and the `Hasher` port (`Hasher`, `HasherFactory`, `CompressFn`) with the TypeScript reference SHA-256 (`compressTs`, `createSha256`, `sha256`). The `Settings` port (`Settings`, `SettingsError`) and the Zod schemas of the persisted files: `HardwareProfile` and `GpuProbe`, `BudgetFile` and `PerfBudget`, `BenchResult`, `BuildManifest`, `DiagnosticRecord` and `DiagnosticEvent` with `DiagnosticData` (the keys of each event) and `LogDiagnostic`, `SpikeReport`, `SettingSchemas` with `SettingDefaults`, `SettingKey` and `SettingValue<K>`, and the shared `Sha256Hex` and `EpochMs`. Each format has a page in `docs/formats/`.
- `@miltiadis/domain/testing`: `seededInts(seed)` and `installThrowingMath()` (M00-T07); the builders `aHardwareProfile()` and `aBenchResult()` and the in-memory `Settings` adapter `createMemorySettings()` (M00-T09); the port suites `checkHasherContract()` (M00-T12) and `checkSettingsContract()` (M00-T14). `src/testing/vitest-setup.ts` installs the guard in every test run of the engine packages.
- API report `etc/domain.api.md` once spike S-16 shows API Extractor runs on the TypeScript 6 package; until then a generated export list stands in.

## Depends on / must not import
- Imports Zod only (`zod` 4.6.7, M00-T09), through `zod/mini`: the classic `zod` entry is not tree-shaken, and lint refuses it everywhere (`local/single-door`). Developer-facing parse errors therefore carry each issue's code, path and limits, and "Invalid input" as its text. It imports no other workspace package and nothing that touches a database, the DOM or Node.
- Schemas live in `src/schemas/`, a sub-project with its own `tsconfig.json` and `isolatedDeclarations` off (STD-TS-12): Zod's inferred types cannot be written out, so that project would not compile with the flag on (spike S-16). The rest of `domain` references it and compiles with the flag on, and the schemas import nothing from the rest of `domain`, so the project references have no cycle. Tests that use the builders sit in `src/formats/`, outside the sub-project, for the same reason.

## Invariants
- State is integer; `Math` is touched only in `src/det-math/exact.ts`. Proved by the determinism block and its fixtures (`pnpm tools lint-fixtures`) and, at run time, by the throwing-`Math` guard (`exact.test.ts`). Two lines reach `Math` outside `exact.ts`, each with a `-- SAFETY:` suppression: the guard itself (`src/testing/throwing-math.ts`) and the test that calls banned members through it (`src/det-math/exact.test.ts`).
- The TypeScript SHA-256 gives every known answer of the one vector file `crates/kernels-check/vectors/sha256.json`, which `cargo test` reads for the Rust kernel too (M0 plan 3.9), and its digest does not depend on how the input is fed to `update`. Proved by `src/hash/sha256.test.ts`; `vitest.config.ts` hands it the file's text, because the engine packages import no Node module.
- Every exported symbol has a TSDoc summary and every file a module header. Proved by `pnpm exec eslint .` (`local/module-header`, `jsdoc/require-jsdoc`).
- Every schema that reaches a file has `kind` and `schemaVersion` (the diagnostics record is a log line and has neither, an open point for the owner) and a description on each field (STD-CMT-21). Proved by `src/formats/formats.test.ts`, which also proves that each schema refuses another version, another kind and an unknown field, and that the JSON Schema export of each carries every description.

## Test
`pnpm --filter @miltiadis/domain test` (Vitest project `domain`: unit tests beside their code, type tests in `*.type.test.ts` run in Vitest's type-check mode through `tsconfig.typecheck.json`). `pnpm check` runs them with the rest.

## Decisions
- ADR-0001: the package boundaries; `domain` is the bottom of the import direction.
- ADR-0003: the determinism rules that bind this package (integers, `Math` only in `det-math/exact.ts`).
- ADR-0010: the scenario bundle and its schema version, which the schemas here describe.
- ADR-0011: models read parameters from capability tables; the assumption hash is computed here.
- ADR-0029: module headers, tags and decision links.
- ADR-0031: SHA-256 behind the `Hasher` port, the toolchain and the release-age rule.
