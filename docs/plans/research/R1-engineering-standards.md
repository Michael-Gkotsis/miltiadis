# R1 Engineering standards

Research note for the per-milestone technical plans. Written and checked on 9 December 2026 against primary sources (section 12). It adds to the approved build plan (`build-plan/00-overview.md`, `01-milestones.md`) and does not change it. Where this note finds a conflict with the plan or between sources, it says so in section 11.

## 0. How to use this file

- Every rule has an id, for example `STD-TS-03`. Cite the id in plans, pull requests and decision records.
- "Must" rules are enforced by a tool (named in the rule) or by the review checklist (`STD-REPO-05`). "Should" rules are defaults that a decision record may override.
- Order of preference for any constraint: **type, then lint rule, then test, then runtime assertion, then comment**. A rule that can move up this list should.
- Package names are written `@scope/<name>`; the real scope is chosen at M0.

### Versions and facts verified on 9 December 2026

| Item | Verified fact | Source |
|---|---|---|
| TypeScript 7.0 | Released 8 July 2026. Defaults changed: `strict: true`, `module: esnext`, `types: []`, `rootDir: ./`, `noUncheckedSideEffectImports: true`. `baseUrl`, `moduleResolution: node10` and `target: es5` are removed. No programmatic API; one is expected in 7.1. Compatibility package `@typescript/typescript6` gives `tsc6` and the 6.0 API | [S1] |
| typescript-eslint | No TypeScript 7 support; blocked on the missing API. Lint must run on 6.0 | [S2] |
| Electron security guide | 20 checklist items; the page links the v45.7.0 tag | [S10] |
| Electron fuses | Nine fuses listed, including `wasmTrapHandlers`. ASAR integrity is documented for Windows and macOS only | [S11], [S12] |
| pnpm 12 | `minimumReleaseAge` defaults to 1440 minutes; `blockExoticSubdeps` and `strictDepBuilds` are on; build scripts run only for packages in `allowBuilds` | [S20], [S21] |
| Feature-Sliced Design | v2.1 is current. `processes` is deprecated. Steiger is still beta | [S6], [S7], [S8] |
| React | 19.3 released 9 September 2026. React Compiler 1.0 has been stable since 7 October 2025 | [S30], [S31] |
| Vitest 5.0 | Released 3 September 2026. `clearMocks` is on by default; `bench` is now a test fixture with stored baselines; `--repeats` added | [S40] |
| Playwright | Electron support is still "experimental"; no touch option; launch fails if the `nodeCliInspect` fuse is off | [S43] |
| MADR | 4.0.0 (17 September 2024) is the current release | [S50] |
| WCAG 2.2 | SC 2.5.8 Target Size (Minimum) is level AA and asks for 24 by 24 CSS pixels. 44 by 44 is SC 2.5.5 (Enhanced) | [S60] |
| AGENTS.md | Stewarded by the Agentic AI Foundation under the Linux Foundation. Nearest file wins. Claude Code reads it directly only when no `CLAUDE.md` exists at or above the working folder | [S70], [S71], [S72] |

---

## 1. Comments and documentation for humans and coding agents (STD-CMT)

**Why this section is long.** The owner asked for comments that serve both people and agents. The evidence says the two readers want the same thing: short, true statements of what the code cannot say for itself.

- Comments present in both training and use improved automated bug fixing by up to three times; comments that explain how a method works helped most [S76].
- Agents treat comments as instructions. Removing comments helped one model and hurt another. Injected hostile comments cut task completion by up to 28 % [S77].
- Defective commented-out code raised defective output from assistants by up to 58 %. Telling the assistant to ignore it recovered at most 22 % [S78].
- Instruction files help efficiency but not reliably correctness. One study found 28.6 % lower median run time with `AGENTS.md` [S73]. Another found no significant gain in task success and higher cost, with specific instructions followed and repository overviews not helping [S74].

So: a wrong or stale comment is worse than none, a comment is an input that steers agents, and instruction files must be short and specific.

### 1.1 Rules

**STD-CMT-01 Two channels.** `/** ... */` (TSDoc) states the contract for callers. `//` states implementation notes for maintainers. `/* ... */` blocks and decorated comment boxes are not used. *Why:* the split is the Google TypeScript rule [S5] and lets tools extract contracts. *Enforced by:* `eslint-plugin-tsdoc` (`tsdoc/syntax`) and a stylistic lint rule for comment form.

**STD-CMT-02 What must be documented.** Every symbol exported from a package entry point or an FSD slice `index.ts` has a TSDoc summary. Internal symbols are documented only when the name and type do not make the behaviour clear. *Enforced by:* `jsdoc/require-jsdoc` limited to exports, on public-API files.

**STD-CMT-03 Comments must add information.** A comment states one or more of: why, a constraint, a unit, a range, a coordinate frame, ownership of a buffer, the thread it runs on, complexity, or a decision link. It never restates the name or the type. `@param` and `@returns` are written only when they add something; types are never repeated in tags. *Enforced by:* `jsdoc/informative-docs`, `jsdoc/no-types`; review.

**STD-CMT-04 Units and frames.** Put the unit in a branded type first (`STD-TS-05`), in the name second (`timeoutMs`), in a comment third. A comment is required where a type cannot carry it: typed-array layouts, packed fields, file offsets.

**STD-CMT-05 Module contract header.** Every file in `domain`, `terrain`, `sim` and `symbology`, every slice `index.ts`, and every worker, preload and main entry starts with a TSDoc header that states: purpose in one sentence; what the module owns and what it must not do; the runtimes it runs in; invariants; the governing decision record. Package entry files use `@packageDocumentation`. Ordinary UI component files need no header.

**STD-CMT-06 Anchor tags.** A fixed vocabulary of upper-case tags marks comments that carry a rule. Each tag has required content. Tags are greppable and are the main index for agents.

| Tag | Required content | Example use |
|---|---|---|
| `INVARIANT:` | A condition that always holds here, and what relies on it | Sorted tile index |
| `DETERMINISM:` | The rule being kept and the test that proves it | Integer-only distance |
| `PERF:` | The reason for the unusual shape and the benchmark name | No allocation in the tick loop |
| `SAFETY:` | Why an assertion, cast, lint suppression or shared-memory access is sound | `!` on a typed-array read |
| `SECURITY:` | The threat and the control | Path check in the `app://` handler |
| `THREAD:` | Which runtime owns or may write the data | Shared position buffer |
| `UNITS:` | Layout and units of packed data | Stride of a track record |
| `ASSUMPTION(<id>):` | The id of a named model assumption from the assumption table | Visibility recheck schedule |
| `TODO(#<issue>):` | An issue id; bare `TODO` fails lint | |
| `GENERATED:` | First line of a generated file: the generator and the source | Token CSS |

*Enforced by:* a local ESLint rule that rejects unknown upper-case tags, bare `TODO`, `FIXME`, `XXX`, and a `PERF:` with no benchmark name. A new tag needs a decision record.

**STD-CMT-07 Decision links.** Code links to decisions as `@see ADR-0012` in TSDoc or `// ADR-0012` in a line comment. A `tools` check fails if the record does not exist. Links to chats, tickets on external systems, or people are not used: they do not exist offline.

**STD-CMT-08 `@remarks`, `@example`, `@see`, `@throws`.** The summary is one sentence. Detail goes under `@remarks`. `@example` is used on public engine APIs and must compile: examples are pulled from real, type-checked files (TypeDoc `@includeCode`) or are checked by a `tools` script. `@throws` names each error class thrown; functions that return a `Result` document the error union in the type instead. `@privateRemarks` holds notes that must not reach generated documentation.

**STD-CMT-09 No history in comments.** Comments are written in the present tense about the current code. No "previously", "fixed", "new", names, dates or ticket stories: that belongs in the commit message. *Why:* history goes stale on the next edit and misleads both readers.

**STD-CMT-10 No commented-out code.** Delete it; version control keeps it. *Why:* [S78]. *Enforced by:* a lint rule for commented code (candidate: `sonarjs/no-commented-code`; confirm at M0).

**STD-CMT-11 A stale comment is a defect.** A change in behaviour updates every comment, header, README and example it touches in the same commit. Reviewers check the comments around each hunk. A comment found to be wrong is fixed or deleted on sight.

**STD-CMT-12 Comments are statements, not commands to tools.** Write facts about the code ("Callers must hold the tile lock"), not orders to a reader ("AI: never edit this"). The one allowed directive is the `GENERATED:` header. Text from imported files, dependencies or user data is never pasted into comments. *Why:* comments steer agents and persist [S77]; comment changes are reviewed as code.

**STD-CMT-13 Suppressions carry a reason.** `// eslint-disable-next-line <rule> -- SAFETY: <reason>`. `@ts-expect-error` with a description is allowed; `@ts-ignore` is banned. File-wide disables are banned outside generated files. *Enforced by:* `@typescript-eslint/ban-ts-comment`, `eslint-comments/require-description`, `--report-unused-disable-directives`.

**STD-CMT-14 Language.** Comments are in English, in full sentences, in plain words. Identifiers use the spelling of the web platform (`color`, `normalize`). Domain terms come from one glossary file (`docs/glossary.md`) that also holds the Greek terms.

**STD-CMT-15 Agent instruction files.** `AGENTS.md` is the source: one at the root and one short file per package; the nearest file wins [S70]. Beside every `AGENTS.md` sits a `CLAUDE.md` that contains only the import line `@AGENTS.md`. *Why the pair:* once any `CLAUDE.md` exists at or above the working folder, Claude Code reads `CLAUDE.md` files only, and the import is the route its documentation gives for sharing one file between tools [S71]. An import is used, not a symbolic link, because links are fragile on Windows. Each file stays under 200 lines [S71] and holds only what changes behaviour:

- exact commands with working directory (`pnpm check`, one package's tests, golden update);
- boundaries: which package may import which, where FSD applies;
- generated and restricted files, and what to edit instead;
- what "done" means for a change, scaled to its size;
- actions that need the owner's approval (new dependency, new anchor tag, golden update, schema version bump).

They do not hold: anything a linter enforces, generic advice, copies of other documents (link instead), or secrets [S72]. They are reviewed at every milestone exit and trimmed.

**STD-CMT-16 Colocated README.** Each package has a `README.md` of at most 60 lines: purpose, public API, what it depends on, invariants, how to test, decisions. A slice gets a README only if its `index.ts` header cannot hold the contract. No README restates code.

**STD-CMT-17 Documentation index.** `docs/INDEX.md` lists every document with a one-line description and a relative link, in the shape of an `llms.txt` file. It is generated by `tools` and checked for dead links in CI. `llms.txt` itself is a proposal for websites, not a repository standard; only the shape is borrowed.

**STD-CMT-18 API reports.** Each engine package commits an API report (`etc/<package>.api.md`, API Extractor). A pull request that changes a public API shows the diff, and the review checklist asks for it. TypeDoc builds browsable documentation from the same TSDoc. Both tools need the TypeScript 6 API; see section 11.

**STD-CMT-19 Lint configuration.** `eslint-plugin-tsdoc` for syntax, with a `tsdoc.json` that extends TypeDoc's tag set. `eslint-plugin-jsdoc` with the `flat/recommended-tsdoc-error` config [S4], plus `informative-docs`, `no-types`, `require-jsdoc` (exports only), `require-throws` on engine packages. The local anchor rule from `STD-CMT-06`.

**STD-CMT-20 Tests document behaviour.** A test name is a sentence about behaviour (`STD-TEST-03`). A test needs a comment only for the source of an expected value: "Expected 1,234 m from the published reference set, row 17".

**STD-CMT-21 Density by layer.** Engines: header on every file; units, complexity and determinism notes on every kernel function. Domain schemas: a description on every field that reaches a file format (Zod `.describe()` or `.meta()`, so the text is in the schema and can be exported). UI: sparse; explain only non-obvious behaviour and accessibility choices.

### 1.2 Good examples

Module contract header:

```ts
/**
 * Point sight-line kernel: decides whether a target is visible from an observer.
 *
 * @remarks
 * Owns: sampling along the line, curvature and refraction drop, the marginal class.
 * Does not own: tile loading (see `tile-cache.ts`), result drawing (app).
 * Runs in: Web Worker, Node, utility process. No DOM, `Date`, `Intl` or banned `Math`.
 *
 * INVARIANT: every tile passed in is pinned by the caller for the whole call.
 * DETERMINISM: integer arithmetic only; covered by `sight-line.golden.test.ts`.
 *
 * @see ADR-0019 (marginal class) and ADR-0003 (determinism ban list)
 */
```

Public function:

```ts
/**
 * Computes the clearance of the sight line above the highest blocking sample.
 *
 * @remarks
 * A clearance within plus or minus `marginCm` is classed `'marginal'`, because
 * elevation noise of 0.10 m is enough to flip the result (ADR-0019).
 * Cost is O(distance / cell size); no allocation.
 *
 * @param observer - Eye position. `heightCm` is above ground, not above datum.
 * @param target - Same frame and zone as `observer`.
 * @returns Clearance in centimetres (negative means blocked) and the index of
 *          the first blocking sample, or -1.
 * @throws NoDataError if a sample on the line falls in a no-data cell.
 */
export function sightLine(observer: EyePoint, target: EyePoint, opts: SightLineOptions): SightLineResult {
```

Implementation notes with anchors:

```ts
// PERF: hot loop; `scratch` is reused across calls so the tick allocates nothing.
// Bench: terrain/sight-line.point (budget 0.1 ms).
for (let i = 0; i < n; i++) {
  // SAFETY: i < n === samples.length, checked by the loop bound.
  const z = samples[i]!;
  // DETERMINISM: compare squared distances; `Math.hypot` differs between V8 versions.
  if (dx * dx + dy * dy > maxRangeSq) break;
}

// UNITS: track record = [tick:u32, x:i32 mm, y:i32 mm, heading:u16 binary angle], 14 bytes, little-endian.
// THREAD: written only by the sim worker; the renderer reads after Atomics.load(header, SEQ).
// ASSUMPTION(VIS-RECHECK-1): pairs beyond 2 km are rechecked every 4th tick.
```

### 1.3 Bad examples

```ts
/**
 * Gets the clearance.                       // restates the name
 * @param {EyePoint} observer the observer   // type repeated, no information
 * @returns {number} the clearance           // no unit, no sign convention
 */

// Fixed the bug from last week, ask Nikos    // history and a person, both stale tomorrow
// const old = computeClearanceV1(a, b);      // commented-out code
// TODO: make faster                          // no issue id, no benchmark
// IMPORTANT!!! AI agents must not touch this // command to a tool, no reason, no check
// increment i                                // restates the code
const z = samples[i]!;                        // unexplained assertion
```

### 1.4 A package `AGENTS.md`, complete

```md
# @scope/sim: instructions for coding agents

Headless simulation engine. Runs in a Web Worker, in Node 24 and 26, and in an Electron utility process.
The same seed must give the same digest in all of them.

## Commands (run from the repository root)
- Tests: `pnpm --filter @scope/sim test`
- Digest matrix: `pnpm --filter @scope/sim test:golden`
- Benchmarks: `pnpm bench sim`

## Boundaries
- May import: `@scope/domain`, `@scope/terrain`. Nothing else. Never `app`.
- No DOM, `Date`, `Intl`, `Math.random`, or the `Math` functions in the ban list (ADR-0003). Lint enforces this.
- State is integers in typed arrays. Do not add object-per-entity state.

## Done means
- Unit and property tests pass; digest matrix is unchanged, or the golden update is explained in the pull request.
- No benchmark regresses by more than 15 %.

## Ask the owner first
- A new dependency, a golden update, a new model assumption, a change to a file format.
```

---

## 2. TypeScript strictness and style (STD-TS)

**STD-TS-01 One base configuration, every strict flag on.** TypeScript 7 already defaults `strict` to true [S1]; set the flags explicitly anyway so the TypeScript 6 lint toolchain reads the same values.

```jsonc
// tsconfig.base.json
{
  "compilerOptions": {
    "target": "es2024", "lib": ["es2024"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noPropertyAccessFromIndexSignature": true,
    "noUncheckedSideEffectImports": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "erasableSyntaxOnly": true,
    "forceConsistentCasingInFileNames": true,
    "composite": true, "declaration": true, "declarationMap": true,
    "types": [],
    "skipLibCheck": true
  }
}
```

Each package sets its own `lib` and `types`: engines get no `dom` lib, so a DOM call in `sim` is a compile error. `types` must be listed (`["node"]` in `tools`) because TypeScript 7 no longer loads `@types/*` automatically [S1]. `paths` are relative to the config file because `baseUrl` is gone.

**STD-TS-02 Two compilers, one truth.** `tsc` (7.0) type-checks and builds. ESLint with typescript-eslint runs on 6.0 through the alias Microsoft documents (`typescript` aliased to `@typescript/typescript6`, the native compiler installed beside it) [S1], [S2]. The same `tsconfig` files serve both. Drop the second compiler when typescript-eslint supports the 7.1 API; record that as a dated decision.

**STD-TS-03 No `any`.** `unknown` at every boundary, narrowed by a Zod parse or a type guard. *Enforced by:* typescript-eslint `strictTypeChecked` and `stylisticTypeChecked` presets, which include `no-explicit-any` and the `no-unsafe-*` family. The only allowed `any` is in a test double, with a `SAFETY:` suppression [S5].

**STD-TS-04 Erasable syntax only.** No `enum`, `namespace`, parameter properties or decorators (`erasableSyntaxOnly`). *Why:* the same source then runs in Node's native type stripping, in Vite and in the compiler with no semantic difference, which matters for "identical in the app and in Node". Use a const object and a union:

```ts
export const Posture = { Moving: 0, Halted: 1, Prone: 2 } as const;
export type Posture = (typeof Posture)[keyof typeof Posture]; // 0 | 1 | 2, fits a Uint8Array
```

**STD-TS-05 Branded types for units and ids.** Zero run-time cost; mixing units becomes a compile error.

```ts
declare const brand: unique symbol;
export type Brand<T, B extends string> = T & { readonly [brand]: B };

export type Mm = Brand<number, 'Mm'>;          // integer millimetres
export type Cm = Brand<number, 'Cm'>;
export type Tick = Brand<number, 'Tick'>;
export type BinaryAngle = Brand<number, 'BinaryAngle'>; // u16, 65536 per turn
export type EntityId = Brand<number, 'EntityId'>;

export const mm = (n: number): Mm => n as Mm;  // the only place the cast appears
export const cmToMm = (c: Cm): Mm => (c * 10) as Mm;
```

Rules: one module per brand owns the casts; arithmetic across brands goes through a named conversion; Zod schemas apply the brand at the file boundary (`.brand<'Mm'>()`); typed arrays are not branded per element, so their layout carries a `UNITS:` comment. A type test proves each brand rejects the wrong unit (`STD-TEST-17`).

**STD-TS-06 Discriminated unions with exhaustive handling.** Every variant type has a literal `kind` field. Every `switch` over it ends in an exhaustive check. *Enforced by:* `@typescript-eslint/switch-exhaustiveness-check`.

```ts
export function assertNever(x: never): never {
  throw new InvariantError('unreachable', { value: x });
}
switch (event.kind) {
  case 'moved': /* ... */ break;
  case 'detected': /* ... */ break;
  default: assertNever(event);
}
```

**STD-TS-07 `readonly` by default.** Domain data types have `readonly` properties and `ReadonlyArray`, `ReadonlyMap`, `ReadonlySet`. Function parameters take read-only views. Mutable state is the exception, lives in named owners (the sim store, a command store), and its type name says so. Constants use `as const satisfies T`. *Enforced by:* `@typescript-eslint/prefer-readonly`; review for parameter types.

**STD-TS-08 `Result` for expected failures, exceptions for bugs.**

| Situation | Mechanism |
|---|---|
| Bad file, failed validation, user cancel, missing pack, import error | Return `Result<T, E>` where `E` is a discriminated union with a stable `code` |
| Broken invariant, impossible state, programmer error | Throw `InvariantError`; never caught except at the runtime boundary |
| Hot kernel outcome (blocked, no data, out of range) | A status code or sentinel in the return value; no object allocation |

`Result` is a 15-line local type (`{ ok: true; value } | { ok: false; error }`), not a library. Only `Error` subclasses are thrown, with `cause` set when wrapping [S5]. Errors that cross IPC or a worker boundary are plain data `{ code, message, data }`, never `Error` instances. *Enforced by:* `only-throw-error`, `no-floating-promises`, `no-misused-promises`, `use-unknown-in-catch-callback-variable`.

**STD-TS-09 Naming.**

| Thing | Rule |
|---|---|
| Files and folders | `kebab-case.ts`; tests `*.test.ts`, `*.prop.test.ts`, `*.golden.test.ts`, benchmarks `*.bench.ts` |
| Types, components | `PascalCase`; no `I` prefix |
| Values, functions | `camelCase`; booleans start `is`, `has`, `can`, `should` |
| Module constants | `UPPER_SNAKE_CASE` for primitives only |
| Units not carried by a brand | Suffix: `timeoutMs`, `rangeM`, `sizeBytes` |
| Acronyms | As words: `mgrsToUtm`, `parseKml` |
| FSD slices | Features are verb-noun (`plan-route`); entities are singular nouns (`unit`); widgets and pages are nouns |

*Enforced by:* `@typescript-eslint/naming-convention`, a filename-case rule.

**STD-TS-10 Exports.** Named exports only; default exports only where a tool demands one (config files). No `export *` in a public API. No barrel files except the one public `index.ts` per package or slice. *Why:* named exports fail loudly on a rename [S5]; inner barrels create import cycles and defeat tree shaking.

**STD-TS-11 Imports and boundaries.** `import type` for types (`verbatimModuleSyntax` enforces it). No import cycles. Package direction is fixed:

```
domain  <-  terrain  <-  sim
domain  <-  symbology
domain, terrain, sim, symbology  <-  app
all but app  <-  tools
```

*Enforced by:* each package's `package.json` `exports` map (only listed entry points resolve), pnpm's strict `node_modules` (no undeclared imports), an ESLint boundary rule, and a cycle check in CI. Sub-path entries keep heavy or test-only code out of normal imports: `@scope/sim`, `@scope/sim/worker`, `@scope/sim/testing`.

**STD-TS-12 Project references.** One `tsconfig.json` per package with `composite`; a root solution file lists them; `tsc --build` builds in dependency order, with `--builders` for parallel work in 7.0 [S1]. Engine packages turn on `isolatedDeclarations` so declaration files can be produced per file, in parallel, with no type inference. Exception: files that export Zod schemas rely on inferred types and cannot meet `isolatedDeclarations`; `domain` keeps schemas in a sub-project with the flag off (confirm at M0, section 11).

**STD-TS-13 Determinism ban list in engines.** In `domain`, `terrain` and `sim`, lint bans: `Date`, `performance`, `Intl`, every `toLocale*` method, `Math.random`, the `Math` functions that may differ between engines (the build plan counts 22 of 37), `Array.prototype.sort` with no comparator, `for...in`, `JSON.stringify` for anything hashed (use the canonical writer), `setTimeout` and `setInterval`, `async` functions inside the tick. A wrapper module `domain/det-math` is the only source of maths. *Enforced by:* `no-restricted-globals`, `no-restricted-properties`, `no-restricted-syntax`, each with a failing fixture (build plan, M0).

**STD-TS-14 Integers.** Engine state is integer. Use `Math.imul` for 32-bit products, `| 0` and `>>> 0` to state intent, and check ranges at the boundary. `BigInt` is not used in hot paths. A quantity that can exceed 2^31 gets a comment with its worst-case arithmetic.

**STD-TS-15 Indexed access in hot loops.** `noUncheckedIndexedAccess` makes `arr[i]` possibly `undefined`. In kernels, use the non-null assertion with one `SAFETY:` comment per loop. Do not write `?? 0`: it adds a branch and hides bugs. Outside kernels, narrow properly.

**STD-TS-16 Data and functions first.** Domain and engine code is plain data plus pure functions. Classes are for long-lived services with identity (a tile cache, a store). Private state uses `#private` fields. The Google guide bans `#private` because of down-levelling cost [S5]; that reason does not apply to a fixed Chromium 156 and Node 24 target, so this standard differs on purpose.

**STD-TS-17 Zod at trust boundaries only.** Parse at: file read, IPC, CSV import, worker start-up messages. Never inside the tick. Types come from schemas (`z.infer`), so there is one definition. Objects are strict: unknown keys are rejected in project files. Worker hot-path messages are typed arrays with a fixed layout and are validated in development builds only.

**STD-TS-18 Lint is typed and has no warnings.** ESLint 10 flat config; `projectService` for type information; every rule is `error` or off. `--max-warnings 0`. Formatting is one formatter's job and is not linted.

---

## 3. Feature-Sliced Design and package layout (STD-FSD)

Current version: **v2.1**, the "pages first" revision [S6]. Layers from top to bottom: `app`, `pages`, `widgets`, `features`, `entities`, `shared`. `processes` is deprecated. `app` and `shared` have segments and no slices.

**STD-FSD-01 The import rule.** "A module in a slice can only import other slices when they are located on layers strictly below" [S6]. Slices on one layer do not import each other. *Enforced by:* Steiger `fsd/forbidden-imports`.

**STD-FSD-02 Public API.** Each slice has one `index.ts` that lists its exports by name. Outside code imports only from it. `shared` has one public API per segment (`shared/ui`, `shared/lib`), not one for the layer. *Enforced by:* `fsd/public-api`, `fsd/no-public-api-sidestep`, `fsd/no-layer-public-api`, and `fsd/no-wildcard-exports` (off by default; turn it on).

**STD-FSD-03 Pages first.** New code starts in the page that needs it. It moves down only when all three hold: it is used in more than one place now; it has its own reason to change; it has one focused job [S7]. The build plan already names slices such as `features/measure`. Treat those names as destinations. A slice with one consumer is flagged by `fsd/insignificant-slice`; either keep the code in its page until the second consumer exists, or keep the slice and record why. See section 11 for the difference between sources on `widgets`.

**STD-FSD-04 Segments by purpose.** `ui`, `model`, `api`, `lib`, `config`. No `components`, `hooks`, `types` or `utils` folders, and no files named `types.ts` or `utils.ts`: name files for their domain job (`model/route-cost.ts`) [S7]. *Enforced by:* `fsd/segments-by-purpose`, `fsd/no-reserved-folder-names`.

**STD-FSD-05 Entities are thin, and `@x` is a last resort.** An entity slice holds the renderer's view of a domain object: its store, selectors and small display parts. The rules of the object live in `@scope/domain`. Entities do not import each other. `@x` (`entities/unit/@x/entity.ts`) is allowed only between entities, only when merging is impossible, and each use has a decision record [S6], [S7].

**STD-FSD-06 Features do not import features.** When two features must work together, the page or widget composes them through props, slots or injected callbacks.

**STD-FSD-07 `shared` has no business rules.** It holds the design system (`shared/ui`), utilities (`shared/lib`), configuration, i18n set-up, and the adapters to the outside: `shared/api` (the only code that touches the preload bridge), `shared/worker-client` (the only code that creates workers), `shared/map-adapter` (the only code that imports MapLibre).

**STD-FSD-08 FSD covers the renderer only.** Electron main and preload are not layers.

```
packages/app/src/
  main/           Electron main. Folders by responsibility: window, protocol, ipc, security, storage
  preload/        One file per window. Only contextBridge calls
  ipc-contract/   Channel names and Zod schemas; imported by main, preload and renderer
  workers/        Worker entry files: thin shells that import @scope/sim/worker and @scope/terrain/worker
  renderer/       The FSD root: app, pages, widgets, features, entities, shared
```

Steiger runs on `renderer/`. A boundary lint rule stops `renderer` importing `main` and the reverse; both may import `ipc-contract`.

**STD-FSD-09 Engine packages sit beside FSD as libraries.** From the renderer they are third-party code with rules:

| Package | Renderer may import | From where |
|---|---|---|
| `domain` | Types, schemas, pure helpers | Any layer |
| `terrain`, `sim` | Types only | Any layer |
| `terrain`, `sim` | Run-time code | `workers/` entries only; the renderer reaches them through `shared/worker-client` |
| `symbology` | Types anywhere; run-time code in its worker entry | Through `shared/worker-client` |

Inside an engine package, folders follow capability (`sim/src/kernel`, `models`, `ports`, `log`), with one `index.ts` and an `exports` map. FSD layer names are not used there.

**STD-FSD-10 One map for the life of the app.** The MapLibre instance and its WebGL context are created once in the app shell and shared by the Plan, Rehearse, Simulate and Review pages; pages add and remove layers through `shared/map-adapter`. *Why:* a WebGL context with loaded tiles is costly to rebuild, and React's `<Activity>` unmounts effects when hidden (`STD-REACT-08`).

**STD-FSD-11 Steiger and its limits.** Use the recommended set plus `fsd/no-wildcard-exports` and `fsd/import-locality`. Pin the exact version: the tool is beta and its interfaces may change [S8]. Steiger has no monorepo guidance; run it per FSD root. The ESLint boundary rule is the second line of defence.

---

## 4. Design patterns: where each fits (STD-PAT)

**STD-PAT-00 General rule.** A pattern is used when it removes a real cost named in the plan. Each use is named in the module header (`Pattern: Strategy`), so readers and agents can find it. Costs below refer to the 1,000-entity, 20 km at 1 m target.

| Id | Pattern and intent | Use it here | Do not use it here | Cost or benefit |
|---|---|---|---|---|
| STD-PAT-01 | **Flyweight.** Share the unchanging part of many objects; keep the changing part outside | (a) Symbols: one atlas sprite per distinct symbol code and modifier set; each unit holds an index. (b) Entity types: capability rows are stored once per type; entities hold a `typeId` in a `Uint16Array`. (c) Terrain: one shared tile for all-no-data and for uniform tiles; land-cover classes are a small table indexed by a byte per cell. (d) Interned id and label strings | Mutable or per-entity state. Never hand out a shared object that a caller can change; freeze shared objects in development builds | 1,000 units with about 40 distinct symbols draw from 40 sprites, not 1,000. A byte class per cell is 400 MB per 20 km layer; a 64-bit float would be 3.2 GB |
| STD-PAT-02 | **Command.** A change as a data record with a handler | Scenario edits with undo and redo (M3); orders into the sim queue (M8, M9); tactic recording (M14) | Internal per-tick state changes; view-only state such as panel sizes | Commands are plain, serialisable objects checked by a schema, so they can be logged and replayed. One small allocation per user action |
| STD-PAT-03 | **Strategy.** Swap an algorithm behind one interface | Movement, detection and adjudication models (M8, M10); viewshed R2 and R3; route cost functions; resolvers | A choice that never varies | A call per entity through many implementations makes a call site slow. Strategies take a batch (`step(range)`) and are chosen once per run |
| STD-PAT-04 | **State.** Behaviour depends on an explicit state | Run lifecycle (M9), workflow steps (M6), drawing-tool modes (M4), red cell handover (M11) | Two-state flags | A discriminated union plus a pure `transition(state, event)` function. Table-driven, serialisable, and testable by property ("never reaches an undefined state") |
| STD-PAT-05 | **Observer, publish and subscribe.** Tell many listeners about a change | Worker to interface events, batched per frame; store subscriptions; map layer updates | Inside the sim tick. Listener order would become part of the result. The tick uses fixed, ordered phases | A typed emitter. Always return an unsubscribe function |
| STD-PAT-06 | **Ports and adapters.** The core names what it needs; the edge supplies it | Engine ports: tile source, clock, random source, log sink, file store. Adapters: worker, Node file system, ranged `app://` reads, in-memory for tests. `shared/map-adapter` for MapLibre | Splitting a port per cell or per entity | Makes "same code in app, Node and tests" true. Keep ports coarse (a tile, a batch); one indirect call per tile is free, one per cell is not |
| STD-PAT-07 | **Factory and registry.** Create by key | Model registry by id and version; migration chain by schema version; graphic renderers by symbol code | Registration by import side effect | Registration is an explicit list in one file, so order is fixed and unused code can be dropped |
| STD-PAT-08 | **Memento, snapshot.** Capture state to restore later | Sim snapshots for branching and replay seek (M8, M12): a copy of the typed arrays plus counters | Undo in the editor: use inverse commands, with a checkpoint every N commands | A snapshot is a few `slice()` calls. At 1,000 entities and about 100 bytes each it is about 100 kB |
| STD-PAT-09 | **Object pool, arena.** Reuse memory instead of allocating | Scratch buffers in kernels; path-search node storage as typed arrays; tile arenas (PA-8); event record buffers | React components, small short-lived objects elsewhere. The young-generation collector handles those well, and pools bring use-after-release bugs | Removes collector pauses from the tick and frame. Every pool states its owner in a `THREAD:` comment |
| STD-PAT-10 | **Facade.** One simple entry to a subsystem | `createSimulation()`, `createTerrain()`; the worker client; the storage API on the preload bridge | Wrapping one function | Keeps public APIs small, which keeps API reports short |
| STD-PAT-11 | **Repository.** Collection-like access to stored objects | Scenarios, runs, packs, the tactics library: an interface in `domain`, an implementation over the preload bridge, an in-memory one for tests | Access to entities inside the tick | Hides folder or zip storage and makes storage testable |
| STD-PAT-12 | **Specification.** A rule as composable data | Enemy rule conditions (M11); decision-point triggers (M4); replay filters and key-event queries (M12) | Kernel inner loops, unless compiled once to a function before the run | Rules stay data, so they can be saved, shown and checked. Compile before the tick loop |
| STD-PAT-13 | **Visitor.** An operation over a closed set of variants | In TypeScript this is an exhaustive `switch` over a discriminated union (`STD-TS-06`): log readers (digest, replay, statistics), exporters to GeoJSON, KML and GPX | Class-based double dispatch | No extra objects; the compiler finds missed cases |
| STD-PAT-14 | **Builder.** Build a complex value step by step | Test data builders (`aScenario().withPlatoon().build()`); map style assembly; batch specifications | Production domain objects: use literals checked by schemas | Keeps tests short and intent clear |
| STD-PAT-15 | **Dependency injection without a container.** Pass dependencies in | Functions and constructors take their ports as parameters. One composition root per runtime: Electron main, each worker entry, the command line, each test | Decorator-based containers (not erasable syntax); service locators; module-level singletons in engines | Nothing at run time. React context passes only the already-built services down from the root |

Related techniques the plan already implies, named so that plans can cite them:

- **STD-PAT-16 Structure of arrays.** Entity state is one typed array per field, not an object per entity. This is the largest single performance choice in the engine: it is cache friendly, transferable, shareable and snapshot friendly.
- **STD-PAT-17 Double buffer.** The two-phase tick (PA-5) reads from the current state and writes to the next, then swaps. Update order then cannot affect results.
- **STD-PAT-18 Event sourcing.** The log is the record; other views are derived from it (DR-4).
- **STD-PAT-19 Dirty flag.** Derived data (cost tiles, product hashes) is rebuilt only when its inputs change.
- **STD-PAT-20 Spatial grid.** A uniform grid of entity cells prunes visibility pairs before any sight-line work (PA-6).

---

## 5. Testing (STD-TEST)

Amended 10 December 2026: `../test-strategy.md` is binding and wins where it differs from this section. It changes STD-TEST-04 (100 runs per property on pull requests and 10,000 nightly, everywhere; C8), STD-TEST-07 (the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; C6), STD-TEST-09 (hot paths gate on mutation score and changed-line coverage; package floors become a report with a safety floor of 80 % lines on `domain`, `terrain` and `sim`; C3) and STD-TEST-10 (journeys by touch on a pull request only when they use a gesture, every journey by touch on `main` and the milestone pull request; C5).

**STD-TEST-01 Shape of the suite.** Most tests are fast, in Node, on the engines.

| Level | What | Where | Budget on a pull request |
|---|---|---|---|
| Static | Types, lint, Steiger, boundary and ban-list rules, licence check | All | 2 min |
| Unit and property | Pure functions, kernels, schemas, migrations, state machines | `domain`, `terrain`, `sim`, slice `model` segments | 3 min |
| Contract | IPC channels, worker protocol, ports against every adapter | `app`, engines | 1 min |
| Golden and digest | Byte-stable files; run digests across runtimes | Engines, `tools` | 5 min |
| Component | `shared/ui` and widgets with logic, in a real browser | `app` | 3 min |
| End to end | The packaged app, by mouse and by touch | `app` | 15 min |
| Benchmark | Budgets and the 15 % regression gate | `tools/bench` | Reference machine |

**STD-TEST-02 Vitest set-up.** One Vitest project per package, declared in the root config (inline projects inherit root settings in Vitest 5 [S40]). Engine tests also run in an Electron worker project for the digest matrix. Node pool by default; browser mode (Chromium) only for component tests that need layout or pointer events. Mocks are cleared between tests (the Vitest 5 default). Prefer in-memory adapters to mocks: the ports exist for this.

**STD-TEST-03 Names and structure.** `describe('<unit>')`, then `it('<result> when <condition>')`. No "should". One behaviour per test. Arrange, act, assert, in that order, with no logic in the test body beyond builders. Tests sit beside the code (`route-cost.test.ts`).

**STD-TEST-04 Property-based tests with fast-check.** Use the `@fast-check/vitest` connector (`test.prop`) [S41].

- Pull requests run a fixed seed and 100 runs per property, so a red build is reproducible. A nightly job runs a fresh seed and 10,000 runs, and prints the seed.
- Every failure found is added as an explicit example (`examples`) beside the property, so it is rerun for ever.
- Arbitraries live in each package's `testing` entry and build valid domain values, not raw integers.
- Model-based tests (`fc.commands`) cover undo and redo, the run lifecycle and the workflow state machine [S42].
- A property states a law, not a re-implementation: round trip, invariant, idempotence, commutation, or comparison against a slower reference (R2 against R3).

**STD-TEST-05 Metamorphic tests.** Where no exact answer exists, test relations between runs. The plan's list is the standard set: raising the observer never shrinks the visible set; rotating or translating terrain moves the result with it; tile size does not change output; renumbering entities does not change outcomes; worker count does not change a batch; adding an obstacle never lowers route cost.

**STD-TEST-06 Golden tests.** Goldens are small, reviewed files in the repository. Digests are taken over uncompressed bytes (PA-4). A golden changes only through `pnpm golden:update`, never in CI, and the pull request states why. Vitest snapshots are used for serialised domain data only, never for component markup. Inline snapshots stay under 20 lines. `.gitattributes` forces LF and marks fixtures binary, so Windows checkouts do not change bytes.

**STD-TEST-07 Determinism matrix.** The digest set runs on Node 24, Node 26, an Electron worker and an Electron utility process, on Windows and Linux (build plan). A difference blocks the merge; it is never "accepted".

**STD-TEST-08 Mutation testing, where it pays.** Run Stryker on `domain` and on the pure kernels of `terrain` and `sim`: code where a wrong sign is a wrong result. Weekly, in incremental mode. Target 80 % mutation score on those modules; fail under 70 %. Not on interface code. Limits: the Vitest runner does not support browser mode and always uses per-test coverage analysis [S44]; Vitest 5 support is to be confirmed at M0.

**STD-TEST-09 Coverage is a floor.** V8 provider. Thresholds per package: `domain` 95 % lines and 90 % branches; `terrain` and `sim` 90 % and 85 %; `app` model and lib segments 80 %; no threshold on `ui` segments (component and end-to-end tests cover them). Thresholds only ratchet up. Coverage never replaces a missing property or golden test in review.

**STD-TEST-10 End-to-end on the packaged app.** Playwright launches the built executable (`executablePath`). Two projects: mouse and keyboard, and touch through the DevTools protocol (build plan). Locators by role, label or test id; no CSS paths; no fixed sleeps; traces kept on failure. Each flow also runs an axe-core check. One conflict to plan for: Playwright cannot attach when the `nodeCliInspect` fuse is off [S43], and the release build turns it off (`STD-SEC-10`). So:

- the end-to-end build differs from the release build by that one fuse and nothing else;
- a fuse test reads the release artefact and asserts every fuse value;
- a smoke test starts the release artefact without Playwright and waits for its "ready" log line.

**STD-TEST-11 Flaky tests.** Unit, property and golden tests get no retries. End-to-end tests get one retry in CI; a pass on retry is recorded as a flake and opens an issue. A flaky test may be quarantined with an owner and a 14-day expiry; it still runs and is reported. New end-to-end tests pass `--repeats 20` locally before merge [S40]. Tests use an injected clock and seeded randomness, never real time or the network.

**STD-TEST-12 Fixtures.** Terrain fixtures are generated by code (plane, cone, ridge, wall), not stored as blobs. Scenario fixtures come from builders. Every fixture is fictional. Large packs are built by the pack builder from public samples and are addressed by content hash.

**STD-TEST-13 Benchmarks.** `tools/bench` uses tinybench, directly or through Vitest 5's `bench` fixture, which stores and compares baselines (`bench.compare`) [S40].

- Absolute budgets are judged only on the reference machine.
- On shared CI machines, compare base and head in the same job, interleaved, and report the median and 95th percentile with spread. Fail only when the difference is larger than both the noise and the 15 % threshold.
- Each benchmark has a stable name that `PERF:` comments cite.
- Hosted services such as CodSpeed reduce noise by simulating the CPU, but their wall-time mode needs their own machines [S45]. That does not fit an offline, vendored project. Adopt the method, not the service.

**STD-TEST-14 Contract tests.** One test walks every IPC channel in `ipc-contract` and proves that the main handler rejects a bad payload and a wrong sender. One test per port runs the same suite against every adapter.

**STD-TEST-15 Lint rules are tested.** Every custom or configured boundary rule has a fixture that must fail (build plan, M0).

**STD-TEST-16 Accessibility and language checks.** Component tests assert role, name and keyboard path. A test fails on any missing translation key. The pseudo-locale run (M14) fails on clipped text.

**STD-TEST-17 Type tests.** Brands and public generic types have compile-time tests (`expectTypeOf`, and `@ts-expect-error` lines that must error), run with Vitest's type-check mode.

---

## 6. Electron security and architecture (STD-SEC)

The app loads no remote content, so half of Electron's 20-item checklist [S10] is met by having nothing to load. The rest is below. Offline does not remove the need: the app opens files from other machines (packs, scenarios, tactics, GeoTIFF, KML, zip).

**STD-SEC-01 Window settings.** One `BrowserWindow`. `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `nodeIntegrationInWorker: false`, `webSecurity: true`, `webviewTag: false`, `spellcheck: false` (the spell checker downloads dictionaries), `devTools: false` in release. No `enableBlinkFeatures`, no experimental features. A unit test reads the options object and asserts each value.

**STD-SEC-02 `app://` instead of `file://`.** Register one privileged scheme before `ready` with `standard`, `secure`, `supportFetchAPI`, `stream` and `codeCache`; never `bypassCSP` [S13]. Serve it with `protocol.handle`. The handler:

- maps hosts to fixed roots (`app://bundle/` to the ASAR, `app://pack/<id>/` to an opened pack) and rejects any path that resolves outside its root, as in Electron's own example [S13];
- answers ranged requests with correct `206` responses (PMTiles, video);
- sets `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp` and `Cross-Origin-Resource-Policy: same-origin` on every response, which `SharedArrayBuffer` needs (PA-2);
- sets the content security policy header.

**STD-SEC-03 Content security policy.** Start from deny-all and add only what the M0 spike proves necessary:

```
default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self';
img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; media-src 'self' blob:;
object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

Add `'wasm-unsafe-eval'` to `script-src` only if a WebAssembly kernel is adopted. No `'unsafe-inline'` and no `'unsafe-eval'`. `eval` and `new Function` are also banned by lint. Whether MapLibre 6 runs under `worker-src 'self'` and `style-src 'self'` is an M0 spike item.

**STD-SEC-04 No network, proved twice.** In main: `webRequest.onBeforeRequest` cancels every URL that is not `app:` (plus `blob:` and `data:`); no auto-updater package is installed; `crashReporter` is never started; `publish` is null in the build config. In test: the zero-request check observes the process from outside (a firewall rule or network namespace), because some Chromium background traffic does not pass through `webRequest`.

**STD-SEC-05 Navigation and windows locked.** `will-navigate` is prevented; `setWindowOpenHandler` returns `deny`; `will-attach-webview` is prevented; `shell.openExternal` is not used. Permission request and permission check handlers deny everything except the capture permissions that M14 video needs, granted only to the `app://bundle` origin [S10].

**STD-SEC-06 Typed, validated IPC.** One module declares every channel:

```ts
// ipc-contract/scenario.ts
export const saveScenario = defineChannel({
  name: 'scenario:save',
  request: z.strictObject({ handle: FileHandleId, bytes: z.instanceof(Uint8Array).max(MAX_SCENARIO_BYTES) }),
  response: SaveResult,
});
```

- Main registers handlers through one helper that, for every call, checks `event.senderFrame` is the main frame of `app://bundle` and parses the request with the schema; a failure returns a typed error and is logged [S10].
- Request and response only (`invoke` and `handle`). No `sendSync`. Streams of data use a `MessagePort` handed over once.
- The renderer never names a path. Main shows the dialogs and returns an opaque handle; main keeps the handle-to-path table.

**STD-SEC-07 Minimal preload.** The preload exposes one frozen object with one function per channel. It never exposes `ipcRenderer`, a generic `invoke(channel)`, an event object, or any Node or Electron API [S10]. It is bundled to a single file, because a sandboxed preload can require only a small built-in set. The exposed surface is listed in an API report (`STD-CMT-18`), so any growth shows in review.

**STD-SEC-08 Processes.** The renderer and its Web Workers are sandboxed and hold no Node access. Batch runs and other Node-side work use `utilityProcess.fork` (after `ready`), which runs with full Node rights [S14]; it loads only code from the ASAR and talks over `MessagePort`. `child_process.fork` of the app is not used: the `runAsNode` fuse is off.

**STD-SEC-09 Files are untrusted input.** Every opened file is parsed by schema with size limits before use. Zip reading rejects entries that escape the target folder and caps total unpacked size and entry count. XML parsers (KML, GPX) have external entities off. User text is rendered as text; `dangerouslySetInnerHTML` is banned by lint. Imported SVG is not rendered. CSV export prefixes cells that start with `=`, `+`, `-` or `@`, so a spreadsheet does not run them as formulas.

**STD-SEC-10 Fuses in the release build.**

| Fuse | Value | Note |
|---|---|---|
| `runAsNode` | off | |
| `enableNodeOptionsEnvironmentVariable` | off | |
| `enableNodeCliInspectArguments` | off | On only in the end-to-end build (`STD-TEST-10`) |
| `enableEmbeddedAsarIntegrityValidation` | on | Windows (Electron 30 and later) and macOS only [S12] |
| `onlyLoadAppFromAsar` | on | |
| `grantFileProtocolExtraPrivileges` | off | Nothing is served from `file://` |
| `enableCookieEncryption` | on | |
| `loadBrowserProcessSpecificV8Snapshot` | off | |
| `wasmTrapHandlers` | on (default) | Needed for fast WebAssembly bounds checks |

Set through electron-builder's `electronFuses` [S12]. **Linux has no ASAR integrity check** [S11]: there, integrity rests on the signed package and a read-only install location. State this in the release notes.

**STD-SEC-11 Signing and release.** Windows installers are Authenticode signed. Linux packages are signed, or ship with a detached signature and SHA-256 sums. The signing key is on a hardware token and is never present in pull-request CI. Each release ships its SBOM and licence report. Updates are new signed installers; the About screen shows version, build hash and Electron version.

**STD-SEC-12 Electron currency.** Stay on a supported Electron major and take security patch releases within 14 days. Each upgrade reruns the determinism matrix, because the V8 version changes.

---

## 7. Repository and process (STD-REPO, STD-DEP)

**STD-REPO-01 Commits.** Conventional Commits 1.0.0: `type(scope): summary`. Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`. Scope is a package or slice (`sim`, `app/features/measure`). A breaking change to a file format or public API carries `!` and a `BREAKING CHANGE:` footer. Each commit builds and passes its package's tests. *Enforced by:* commitlint in a commit hook and in CI.

**STD-REPO-02 Versions.** The app has one version; internal packages are private and use `workspace:*`. Changesets solves the release of many published packages and is not needed. Keep a hand-edited `CHANGELOG.md` with one section per milestone. File-format versions (`STD-SCHEMA-01`) and model versions with the assumption hash are separate numbers and never follow the app version.

**STD-REPO-03 Decision records.** MADR 4.0.0 in `docs/decisions/NNNN-title-with-dashes.md` [S50]. Required parts: context and problem, considered options, decision outcome. Use the optional "Confirmation" part to name the test or lint rule that proves the decision holds. Status is one of `proposed`, `accepted`, `rejected`, `deprecated`, `superseded by ADR-NNNN`. An accepted record is not edited; it is superseded. Every DR and PA from the build plan gets a record at M0.

**STD-REPO-04 CI.** `pnpm check` runs the same steps locally and in CI. Matrix: Windows and Linux. Jobs: static checks; unit and property; golden and digest matrix; package; end to end (mouse, touch); offline test; licence report and SBOM; benchmark comparison. CI actions are pinned by commit hash, tokens are least privilege, and one job builds with the network off from the vendored store.

**STD-REPO-05 Pull request template and review checklist.**

1. What changed and why; the milestone work package; the decision records touched.
2. Tests added at the right level; property or metamorphic relation named for engine changes.
3. Goldens unchanged, or the reason for each update.
4. Benchmarks: figures against budget and baseline.
5. Comments, headers, READMEs and `AGENTS.md` still true (`STD-CMT-11`).
6. Public API report diff reviewed; IPC surface unchanged or justified.
7. New dependency: admission note (`STD-DEP-03`).
8. Strings externalised in English and Greek; keyboard and touch paths work; targets at least 44 pixels.
9. No new network access, no new permission, no content in logs.
10. Schema change: version bumped, migration and fixture added.

**STD-REPO-06 Formatting and line endings.** One formatter, run in a commit hook and checked in CI. `.editorconfig`. `.gitattributes` sets `* text=auto eol=lf` and marks binary fixtures. Byte-stable goldens depend on this.

**STD-DEP-01 pnpm settings** (in `pnpm-workspace.yaml`) [S20], [S21]:

```yaml
minimumReleaseAge: 10080        # 7 days; the default is 1440 minutes
blockExoticSubdeps: true        # default: no git or tarball transitive dependencies
strictDepBuilds: true           # default: fail on a build script that is not allowed
allowBuilds: { electron: true } # the complete list of packages allowed to run install scripts
trustPolicy: no-downgrade       # refuse a release with weaker provenance than earlier ones
savePrefix: ''                  # exact versions
```

Also: `packageManager` pinned in `package.json`; `--frozen-lockfile` in CI; pnpm catalogs so each dependency has one version across packages; the lockfile is committed and reviewed.

**STD-DEP-02 Offline build.** The pnpm store for the lockfile is archived with each milestone, with the Electron and electron-builder binaries mirrored beside it. `pnpm install --offline --frozen-lockfile` and a full build must pass with the network off.

**STD-DEP-03 Admitting a dependency.** A short note answers: what need; why not written in-house; licence; maintenance record; unpacked size and count of transitive packages; native code or install scripts (avoid both); any network or telemetry behaviour (must be none, or switched off and tested). `domain`, `terrain` and `sim` take no run-time dependencies beyond Zod in `domain`.

**STD-DEP-04 Licences.** An allow list (MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, CC0-1.0) is checked on every pull request; anything else needs the owner's decision. The third-party notice file is generated and shipped in the installer.

**STD-DEP-05 SBOM.** A CycloneDX 1.7 (ECMA-424) JSON document per release [S51], generated from the lockfile and including Electron, Chromium and Node as components. Check that the generator reads pnpm's two-document lockfile; a tool that reads only the first reports no dependencies [S20].

**STD-DEP-06 Updates.** Dependencies are updated in a planned batch once per milestone, behind the release-age gate; security fixes come out of band. Each batch reruns the full matrix.

**STD-DEP-07 Secure coding baseline.** Use OWASP ASVS 5.0 as the checklist, limited to the chapters that apply to an offline desktop app: encoding and sanitisation, validation and business logic, file handling, cryptography (SHA-256 for integrity, platform APIs only, nothing home-made), configuration, data protection, secure coding and architecture, and security logging and error handling. The chapters on authentication, sessions, tokens, OAuth and WebRTC do not apply while there are no accounts and no network. Requirement numbers must be read from the standard when cited (section 11).

---

## 8. Errors, logging, accessibility, languages, schemas

**STD-ERR-01 Error classes.** `UserError` (the person can fix it), `DataError` (a file is wrong; names file and field), `InvariantError` (a bug), `AbortError` (cancelled). Each has a stable `code`. The interface shows a translated message chosen by code, with an error id; never a stack trace.

**STD-ERR-02 Boundaries.** Each runtime has one top-level handler for uncaught errors and rejected promises: main, renderer, each worker, the utility process. A worker that fails an invariant stops the run, marks the log as incomplete and tells the interface. No empty `catch`; no catch that logs and carries on, except in those handlers.

**STD-LOG-01 Structured application log.** JSON lines: `{ ts, level, pkg, event, data }`. `event` is a stable dotted name (`pack.open.failed`). Levels: `error`, `warn`, `info`, `debug`. English only. Rotated, with a size cap, on local disk only. The application log (wall-clock, for support) and the simulation log (ticks, the record) are different files with different code paths and are never mixed. Engines do not log; they emit events through the log-sink port.

**STD-LOG-02 No content in logs.** Never log scenario content, coordinates, unit names, table values, file contents, user names or full paths. Log ids, counts, sizes, durations, codes and base names. A diagnostic bundle is an explicit export that the person can inspect before it leaves the machine.

**STD-A11Y-01 Level.** WCAG 2.2 level AA for all interface chrome. The map canvas cannot fully meet it, so every map fact needed for a task is also available in a panel, table or tree.

**STD-A11Y-02 Targets.** WCAG 2.2 AA (SC 2.5.8) asks for 24 by 24 CSS pixels; 44 by 44 is the enhanced criterion, SC 2.5.5 [S60]. The project's 44-pixel rule is therefore stricter than AA, and it stays: touch is an equal input. One token, `--size-target-min: 44px`, is used by every control, and a component test measures it.

**STD-A11Y-03 Other criteria that shape design.** Every drag has a tap or click alternative (SC 2.5.7). Every multi-finger gesture has a single-pointer alternative (SC 2.5.1). Nothing appears on hover only (project rule); content shown on hover or focus can be dismissed and stays while pointed at (SC 1.4.13). Everything works by keyboard, with visible focus that is not covered by panels (SC 2.1.1, 2.4.7, 2.4.11). Contrast: 4.5 to 1 for text, 3 to 1 for controls and graphics (SC 1.4.3, 1.4.11). Colour is never the only signal (SC 1.4.1). Status changes are announced (SC 4.1.3). The `lang` attribute follows the chosen language (SC 3.1.1). Motion respects `prefers-reduced-motion`. *Enforced by:* `eslint-plugin-jsx-a11y`, axe-core in component and end-to-end tests, the two input-mode projects.

**STD-I18N-01 Message format.** Decide at M0, because strings are externalised from M0. Recommended: ICU MessageFormat through `i18next-icu` [S61]. *Why:* Greek has three genders and four cases, so messages need `select` as well as `plural`, and ICU is what translation tools expect. *Cost:* with the plugin active, i18next's own suffix plurals, `{{name}}` interpolation, nesting and built-in formatting are not used [S61]. MessageFormat 2 has a plugin (`i18next-mf2`), but tool support should be confirmed before adopting it.

**STD-I18N-02 Keys.** One namespace per FSD slice or package. Keys are stable semantic ids (`measure.distance.label`), not English text. No key built at run time, so extraction and the missing-key check are complete. Keys are typed, so a wrong key is a compile error. Arguments are named. No markup inside messages; rich text uses the translation component.

**STD-I18N-03 Whole sentences.** Never join fragments or drop a noun into a sentence written for another noun: agreement in Greek will be wrong. One message per sentence, with `select` for variants.

**STD-I18N-04 Greek specifics.**

- Plural categories are `one` and `other`.
- Upper case drops the accent mark (tonos). Set `lang="el"` and use CSS `text-transform` or `toLocaleUpperCase('el')`; never plain `toUpperCase()`.
- Final sigma: use `toLocaleLowerCase('el')`.
- The Greek question mark looks like a semicolon; translators own punctuation.
- Numbers use a decimal comma and a dot for thousands; dates are day, month, year; time is 24-hour. Use `Intl` in the interface only.
- Grid references, date-time groups, bearings in mils and other technical formats are never localised.
- Search and sorting use `Intl.Collator('el', { sensitivity: 'base' })`, so accents do not block a match.
- Greek text is usually longer than English; layouts must grow, not clip. The pseudo-locale test checks this.
- The bundled interface font and the MapLibre local font must cover the Greek block.
- Doctrinal terms come from the owner's glossary (build plan, M3).

**STD-I18N-05 Engines are locale free.** `domain`, `terrain` and `sim` never format for people (build plan). They return codes and numbers; the interface formats them.

**STD-SCHEMA-01 Versioned files.** Every persisted file has `kind` and an integer `schemaVersion`. Zod schemas in `domain` are the single definition; JSON Schema is exported from them for the format documents.

**STD-SCHEMA-02 Migrations.** One pure function per step (`v3` to `v4`), chained, registered in one list. Each has a frozen input fixture and expected output. A released migration is never edited. The app reads every older version, writes only the current one, and writes to a new file, leaving the original in place. A file from a newer version is refused with a clear message.

**STD-SCHEMA-03 Canonical bytes.** Text formats: UTF-8 without a byte-order mark, LF, sorted keys, fixed number formatting, so files compare cleanly (M3). Binary formats: magic bytes, version, little-endian, header length, checksum; each is described in `docs/formats/` and has a dump tool (PA-4).

---

## 9. React (STD-REACT)

**STD-REACT-01 Compiler on, version pinned.** React Compiler 1.0 is stable [S31]. With Vite it runs as a Babel preset: `@vitejs/plugin-react` 6 or later with `reactCompilerPreset` and `@rolldown/plugin-babel` [S32]. Pin the exact compiler version, because a change in memoisation can change when effects fire [S31]. Lint with `eslint-plugin-react-hooks` using the `recommended-latest` flat preset, which carries the compiler's rules. Strict mode is on. That this chain works inside electron-vite 6 is an M0 spike item.

**STD-REACT-02 No manual memoisation by default.** New code does not use `useMemo`, `useCallback` or `React.memo`. Add one only with a `PERF:` comment naming the profile or benchmark, or to keep an effect dependency stable [S31].

**STD-REACT-03 Where state lives.**

| Kind | Example | Home |
|---|---|---|
| Hot simulation state | Positions, headings, 1,000 entities per frame | Shared buffers. Read by the map layer in `requestAnimationFrame`. Never in React |
| Engine-derived view state | Selected unit detail, tick, speed achieved, inspector rows | An external store, written at most once per frame |
| Document state | The scenario being edited | The command store in `entities/scenario`, with undo and redo |
| Interface state | Open panel, active tool, form fields | `useState` or `useReducer`, as local as possible |
| Loaded resources | Pack manifest, lazy pages | `use` with Suspense |

**STD-REACT-04 State library: Zustand vanilla stores.**

| Option | Fit for this app |
|---|---|
| **Zustand 5** | **Recommended.** A store is a plain object created outside React (`createStore` from `zustand/vanilla`), so worker-client code can write to it with no React in scope; components read through selectors; `subscribe` supports updates that skip rendering [S33]. Very small |
| Hand-written store on `useSyncExternalStore` | Works in about 30 lines and adds no dependency. Fallback if the dependency is refused |
| Jotai | Good for derived interface state as a graph of atoms. Awkward to drive from outside React. Not needed |
| Redux Toolkit | Strict structure and time-travel tools, but the event log and command store already give replay and undo; a second action log would duplicate them. Largest of the four |
| Signals | Fastest fine-grained updates in informal benchmarks [S34], but the React binding changes how components render and its fit with React Compiler is not established. Not adopted |

Rules: one small store per slice in its `model` segment, no global store; selectors return primitives or stable references; `useShallow` for tuples. React's own store proposal (`useStore`, `createStore`) is an open request for comments and has not shipped [S35]; do not wait for it.

**STD-REACT-05 `useSyncExternalStore` rules.** Snapshots are immutable and cached: `getSnapshot` returns the same reference until the store changes. `subscribe` is defined outside the component. Store updates are synchronous, so they cannot be transitions; never suspend on a value read from a store [S36].

**STD-REACT-06 High-rate data bypasses React.** The time slider thumb while scrubbing, the frame counter and map symbols update through a subscription and a ref, drawn directly. React renders at human rate, not tick rate. The worker client coalesces messages into one store write per frame (M9).

**STD-REACT-07 Effects.** Effects synchronise with things outside React (the map, workers, the window) and nothing else. Derived values are computed in render. Every effect has a cleanup and survives strict mode's double run. Use `useEffectEvent` for logic that reads the latest values without re-running the effect.

**STD-REACT-08 Suspense, transitions, Activity.** A Suspense boundary per page and per large panel. Promises are created outside render and cached. Page switches are transitions. `<Activity>` may keep a hidden page's state, but it unmounts effects while hidden, so long-lived objects such as the map must not be owned by an effect inside it (`STD-FSD-10`).

**STD-REACT-09 Error boundaries.** At the root, per page and per widget. The root uses React 19's `onCaughtError` and `onUncaughtError` to log. A fallback offers "reload this workspace" and "save a copy of the scenario". Errors in event handlers and async code go to the same reporter (`STD-ERR-02`).

**STD-REACT-10 Component rules.** Function components; one per file; props are a named, read-only interface. `ref` is a normal prop; no `forwardRef`, no `defaultProps`. No component defined inside another. No business logic in `ui` segments. Stable keys, never an array index for a list that changes. Lists over 100 rows are virtualised (synchronisation matrix, event inspector). Composition and slots before deep prop passing.

**STD-REACT-11 CSS.** CSS Modules with design tokens as CSS custom properties. Tokens are kept in one source file in the Design Tokens Community Group format (2025.10, its first stable version [S62]) and generated to CSS. No run-time CSS-in-JS: it costs frame time and needs a looser content security policy. Cascade layers fix the order: reset, tokens, base, components. Hover styles sit inside `@media (hover: hover)`. vanilla-extract is a sound typed alternative but adds a build plugin; not chosen. Because TypeScript 7 has no language-service plugins [S1], typings for CSS Modules are generated as `.d.ts` files by a build step.

**STD-REACT-12 Component workshop.** Storybook 10 is ESM-only and capable [S63], but it is a large dependency tree for an offline, vendored project. Start with Vitest browser-mode component tests and a development-only gallery page for `shared/ui`. Revisit if a designer needs a hosted workshop; if adopted, telemetry is disabled and tested.

---

## 10. Findings that the milestone plans must absorb

These came out of the research and are not yet in the build plan.

| # | Finding | Effect | Where |
|---|---|---|---|
| 1 | Playwright cannot drive a build whose `nodeCliInspect` fuse is off [S43] | Two build flavours that differ by one fuse; a fuse read-back test; a smoke test of the release artefact | M0, `STD-TEST-10`, `STD-SEC-10` |
| 2 | ASAR integrity checking exists on Windows and macOS, not Linux [S11], [S12] | Linux integrity rests on package signing and install location; say so in release notes | M0, M14 |
| 3 | TypeScript 7.0 has no API and no language-service plugins [S1] | Lint, API Extractor, TypeDoc and CSS Module typing all need the 6.0 package or a build step | M0 |
| 4 | `isolatedDeclarations` conflicts with exported Zod schemas | Schemas go in a sub-project with the flag off | M0, M3 |
| 5 | The 44-pixel rule is stricter than WCAG 2.2 AA (24 pixels) [S60] | Keep 44; describe the target as "AA, with enhanced target size" | M0 |
| 6 | The message format must be fixed before the first string is written [S61] | ICU decision at M0, not M3 | M0 |
| 7 | FSD v2.1 says start in pages; Steiger flags single-consumer slices [S7], [S8] | Planned slices are destinations; code may start in the page | M1 onward |
| 8 | `<Activity>` unmounts effects when hidden | One map instance owned by the app shell | M0, M1 |
| 9 | pnpm 12 blocks install scripts and young releases by default [S20] | `allowBuilds` must list Electron; the vendored store must hold its binary | M0 |
| 10 | React Compiler needs a Babel pass in the Vite chain [S32] | Spike inside electron-vite; measure build time | M0 |
| 11 | A request filter inside the app cannot see all Chromium traffic | The zero-request test observes from outside the process | M0 |
| 12 | The i18next page that documents the ICU plugin lists i18next 26.5.0; the plan pins 27.2.11 [S61] | Check plugin peer ranges before pinning | M0 |

## 11. Not verified, and where sources disagree

**Not verified today (stated from earlier knowledge or from a secondary page):**

- OWASP ASVS 5.0 chapter names in `STD-DEP-07`: the repository page refused automated reading. Read requirement numbers from the standard before citing them.
- That SC 2.5.5 is level AAA: the page read gives the 44-pixel figure and calls it the enhanced criterion, but does not print its level.
- ESLint 10 behaviour beyond the version in the build plan; the exact option names in `eslint-plugin-jsdoc` for export-only checking; the rule name `sonarjs/no-commented-code` and its ESLint 10 support.
- API Extractor and TypeDoc under the dual TypeScript 6 and 7 set-up; TypeDoc's `@includeCode` tag and its `tsdoc.json` tag set.
- That `electronFuses` exists in electron-builder 26.18.0: the page read documents the unreleased v27 line [S12].
- Stryker's Vitest runner with Vitest 5.
- MapLibre GL JS 6 under the strict policy in `STD-SEC-03`, and under Trusted Types.
- React Compiler through electron-vite 6 with Vite 8; Zustand's exact current version and any compiler notes.
- Whether CodSpeed's simulation mode can run with no hosted service.
- That `spellcheck: false` stops all dictionary downloads; the limits on `require` in a sandboxed preload. Both are from Electron documentation not re-read today.
- `erasableSyntaxOnly` and Node's native type stripping: from the TypeScript 5.8 and Node documentation, not re-read today. The TypeScript 7.0 announcement does not mention the flag.
- CycloneDX 1.7 with ECMA-424 second edition, the Design Tokens 2025.10 release and Conventional Commits 1.0.0: confirmed by page titles in search results only.
- Storybook 11's status. Storybook 10 said 11 was planned for spring 2026.
- The research papers [S73] to [S78] were read as abstracts or summaries, not in full. [S73] and [S74] are cited through [S72].
- The default value of pnpm's `trustPolicy`.

**Where sources disagree, and the position taken:**

- **`widgets` in FSD.** The official layer reference lists widgets as a normal layer [S6]. The official FSD skill file calls the layer "discouraged" for new projects [S7]. Position: keep widgets for blocks that several pages share (map canvas, time slider, order of battle panel).
- **Instruction files for agents.** One study found faster runs [S73]; another found no gain in success and more cost [S74]. Position: short, specific files; nothing a linter can enforce; reviewed each milestone.
- **Comments and agents.** Explanatory comments help bug fixing [S76]; removing comments helped one model and hurt another [S77]. Position: fewer, truer comments with fixed tags.
- **Google's TypeScript guide** bans `#private` and allows plain `enum` [S5]. This standard allows `#private` and bans `enum`, because the target is fixed and erasable syntax is wanted.
- **External stores.** React's documentation prefers built-in state where possible [S36]. Position: external stores only for state that starts outside React, which is the case the documentation allows.
- **Fuses and test tooling.** Electron advises turning `nodeCliInspect` off [S11]; Playwright needs it on [S43]. Position: finding 1 above.
- **Build-script settings in pnpm.** Older guides name `onlyBuiltDependencies`; pnpm 11 replaced it with `allowBuilds` [S21].

## 12. Sources

All read on 9 December 2026 unless marked.

Language and lint
- [S1] Announcing TypeScript 7.0. https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/
- [S2] typescript-eslint issue 12518, TypeScript 7.0.2 support. https://github.com/typescript-eslint/typescript-eslint/issues/12518
- [S3] TSDoc, tag kinds and standard tags. https://tsdoc.org/pages/spec/tag_kinds/
- [S4] eslint-plugin-jsdoc. https://github.com/gajus/eslint-plugin-jsdoc
- [S5] Google TypeScript Style Guide. https://google.github.io/styleguide/tsguide.html

Feature-Sliced Design
- [S6] FSD reference, Layers (v2.1). https://feature-sliced.design/docs/reference/layers
- [S7] Official FSD skill file (v2.1 rules). https://github.com/feature-sliced/skills/blob/master/feature-sliced-design/SKILL.md
- [S8] Steiger. https://github.com/feature-sliced/steiger

Electron
- [S10] Electron security tutorial. https://electronjs.org/docs/latest/tutorial/security
- [S11] Electron fuses. https://www.electronjs.org/docs/latest/tutorial/fuses
- [S12] electron-builder, adding Electron fuses. https://www.electron.build/docs/tutorials/adding-electron-fuses/
- [S13] Electron `protocol` API. https://www.electronjs.org/docs/latest/api/protocol
- [S14] Electron `utilityProcess` API. https://www.electronjs.org/docs/latest/api/utility-process

Dependencies
- [S20] pnpm, mitigating supply chain attacks (12.x). https://pnpm.io/supply-chain-security
- [S21] Socket, pnpm 11 supply chain defaults. https://socket.dev/blog/pnpm-11-adds-new-supply-chain-protection-defaults

React
- [S30] React 19.3. https://react.dev/blog/2026/09/09/react-19-3
- [S31] React Compiler v1.0. https://react.dev/blog/2025/10/07/react-compiler-1
- [S32] React Compiler installation. https://react.dev/learn/react-compiler/installation
- [S33] Zustand. https://github.com/pmndrs/zustand
- [S34] State management in 2026 (informal benchmark, one machine, React 18.2). https://dev.to/jsgurujobs/state-management-in-2026-zustand-vs-jotai-vs-redux-toolkit-vs-signals-2gge
- [S35] React request for comments, `useStore` and `createStore` (open). https://github.com/facebook/react/pull/35449
- [S36] `useSyncExternalStore` reference. https://react.dev/reference/react/useSyncExternalStore

Testing
- [S40] Vitest 5.0. https://vitest.dev/blog/vitest-5.html
- [S41] fast-check with Vitest. https://fast-check.dev/docs/tutorials/setting-up-your-test-environment/property-based-testing-with-vitest/
- [S42] fast-check, model-based testing. https://fast-check.dev/docs/advanced/model-based-testing/
- [S43] Playwright, Electron class. https://playwright.dev/docs/api/class-electron
- [S44] Stryker, Vitest runner. https://stryker-mutator.io/docs/stryker-js/vitest-runner/
- [S45] CodSpeed instruments. https://codspeed.io/docs/instruments

Process, accessibility, languages
- [S50] MADR. https://adr.github.io/madr/
- [S51] CycloneDX 1.7 (search result only). https://cyclonedx.org/news/cyclonedx-v1.7-released/
- [S60] WCAG 2.2, Understanding SC 2.5.8. https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- [S61] i18next, using ICU or MF2. https://www.i18next.com/how-to/using-icu-or-mf2
- [S62] Design Tokens Format Module 2025.10 (search result only). https://www.designtokens.org/tr/drafts/format/
- [S63] Storybook 10. https://storybook.js.org/blog/storybook-10/

Agents and comments
- [S70] AGENTS.md. https://agents.md/
- [S71] Claude Code, how Claude remembers your project. https://code.claude.com/docs/en/memory
- [S72] Agentic AI Foundation, writing an effective AGENTS.md (13 August 2026). https://aaif.io/blog/writing-an-effective-agents-md
- [S73] Lulla et al., arXiv:2601.20404 (through [S72]). https://arxiv.org/abs/2601.20404
- [S74] Gloaguen et al., arXiv:2602.11988 (through [S72]). https://arxiv.org/abs/2602.11988
- [S76] On the impact of code comments for automated bug-fixing. https://arxiv.org/abs/2601.23059
- [S77] Code comments as an alignment surface (NeurIPS 2026). https://neurips.cc/virtual/2026/176319
- [S78] Defective commented-out code and coding assistants. https://arxiv.org/abs/2512.20334v2
