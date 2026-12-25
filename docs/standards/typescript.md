# TypeScript standard

The TypeScript rules of this repository, restated from STD-TS-01 to STD-TS-18 (`docs/plans/research/R1-engineering-standards.md` section 2) and `docs/plans/M00-foundations.md` section 9.1. "Enforced" says what stops a violation today; "review" means a person or the reviewer agent. Rules that a later task enforces are marked with the task.

## Compiler

- One base configuration, every strict flag on, set explicitly (STD-TS-01): `tsconfig.base.json` holds `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`, `noUncheckedSideEffectImports`, `verbatimModuleSyntax`, `isolatedModules`, `erasableSyntaxOnly`. Each project sets its own `lib` and `types`; engines have no `dom` lib. Enforced by `tsc --build`.
- Two compilers, one truth (STD-TS-02): `tsc` is TypeScript 7 and builds; ESLint reads the same files through TypeScript 6, installed under the name `typescript`. `pnpm tools compiler-pair` shows that both report the same diagnostics.
- Project references (STD-TS-12): one `tsconfig.json` per package with `composite`, one solution file at the root. Engine packages turn `isolatedDeclarations` on; `domain/src/schemas` is a sub-project with it off.

## Types

- No `any` (STD-TS-03). Use `unknown` at every boundary and narrow it with a Zod parse or a type guard. Enforced by typescript-eslint `strictTypeChecked`.
- Erasable syntax only (STD-TS-04): no `enum`, `namespace`, parameter properties or decorators. Use a `const` object and a union. Enforced by `erasableSyntaxOnly`.
- Branded types for units and ids (STD-TS-05). One module per brand owns the casts; arithmetic across brands goes through a named conversion. Typed arrays carry a `UNITS:` comment. A type test proves each brand rejects the wrong unit (from M00-T07).
- Discriminated unions with a literal `kind`, and an exhaustive `switch` (STD-TS-06). Enforced by `@typescript-eslint/switch-exhaustiveness-check`.
- `readonly` by default (STD-TS-07): `ReadonlyArray`, `ReadonlyMap`, `ReadonlySet`; constants `as const satisfies T`. Review; `prefer-readonly` is not in the lint set.
- `Result<T, E>` for expected failures, exceptions only for bugs (STD-TS-08). Only `Error` subclasses are thrown, with `cause` when wrapping. Errors that cross IPC or a worker are plain data. Enforced by `only-throw-error`, `no-floating-promises` and related rules of `strictTypeChecked`.
- Zod at trust boundaries only (STD-TS-17): file read, IPC, CSV import, worker start-up. Never inside the tick. Types come from schemas.

## Names, exports, imports

- Files `kebab-case.ts`; tests `*.test.ts`, `*.prop.test.ts`, `*.golden.test.ts`; benchmarks `*.bench.ts`. Types and components `PascalCase` with no `I` prefix; values and functions `camelCase`, booleans start `is`, `has`, `can` or `should`; primitive module constants `UPPER_SNAKE_CASE`; a unit not carried by a brand is a suffix (`timeoutMs`) (STD-TS-09). Review; no naming rule is configured yet.
- Named exports only; a default export only where a tool demands one (config files). No `export *` in a public API. No barrel files except the one `index.ts` per package or slice (STD-TS-10).
- `import type` for types. No import cycles. Package direction: domain <- terrain <- sim; domain <- symbology; terrain <- packs; all five <- app; all but app <- tools (STD-TS-11, ADR-0071). The map part of `app` never imports the tactical part (`local/map-part`, ADR-0076). `app` loads run-time code of the engines only in its workers and `main/probe/`, and of `packs` only in `main/pack-builder/`. Enforced by `local/package-boundaries` and each package's `exports` map.

## Engines

- `domain`, `terrain` and `sim` are deterministic (STD-TS-13, -14): no `Date`, `performance`, `Intl`, `toLocale*`, timers, `crypto`, `WeakRef`, `for...in`, `sort` without a comparator, `**`; `Math` only through `domain/src/det-math/exact.ts`. State is integer; use `Math.imul`, `| 0` and `>>> 0` to state intent. Enforced by the determinism block of `packages/tools/eslint-plugin-local/config.js` and `local/exact-math-only-in-det-math`, each with a failing fixture.
- In a kernel, `arr[i]!` with one `SAFETY:` comment per loop; never `?? 0` (STD-TS-15).
- Data and functions first (STD-TS-16): plain data and pure functions; a class only for a long-lived service with identity; private state with `#private` fields.

## Lint

ESLint 10 flat config, typed through the project service, every rule `error`, `--max-warnings 0` (STD-TS-18). Formatting is Prettier's job and is not linted. Comment rules are in `docs/standards/comments.md`.
