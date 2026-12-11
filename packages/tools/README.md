# @miltiadis/tools
The development tools: lint rules, documentation and CI checks, and later the benchmark harness, the kernel build and the release checks.

## Runs in
Node 24 and 26 only. Never shipped with the application.

## Public interface
- `pnpm tools <command>`: `src/cli.ts`. Commands today: `workflow-lint`, `supply-chain`, `compiler-pair`, `lint-fixtures`, `docs:check`, `docs:index`, `ci-times`.
- `eslint-plugin-local/`: the local lint rules, their data files (`tags.json`, `guard-tags.json`) and `fixtures/`.

## Depends on / must not import
- Imports every package except `app`; never `app`.
- Node only: no DOM, no network in the checks except `supply-chain --online` and `ci-times`.

## Invariants
- Every local lint rule has a fixture that must fail: `pnpm tools lint-fixtures`.
- Every documentation check has a failing tree: `pnpm tools docs:check`.
- `docs/INDEX.md` is current: `pnpm tools docs:index --check`.
- Comment tags come from one file, `eslint-plugin-local/tags.json`, for TypeScript and Rust.

## Test
`pnpm tools lint-fixtures`, `pnpm tools docs:check`, `pnpm tools workflow-lint`; the whole set is `pnpm check`.

## Decisions
The decision records are written by M00-T06; this section then lists the ones that govern the package, one line each.
