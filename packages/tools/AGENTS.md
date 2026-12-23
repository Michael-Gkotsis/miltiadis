# @miltiadis/tools: instructions for coding agents

The development tools: lint rules, documentation and CI checks, the kernel build, packaging and the release checks, and the benchmark harness with its gate.
Runs in: Node 24 and 26 only. Never shipped with the application.

## Commands (run from the repository root)
- Fixtures: `pnpm tools lint-fixtures`.
- Documentation: `pnpm tools docs:check`; regenerate the index with `pnpm tools docs:index`.
- Design tokens: `pnpm tools tokens [--check]`.
- Hardware profile report: `pnpm tools probe:report <profile> [--cloud <profile>...] [--out <folder>]`; after it writes `docs/performance/`, run `pnpm tools docs:index`.
- Benchmarks: `pnpm bench [filter]`, then `pnpm bench:gate`; the Electron cases (`app.`, `storage.`, `ipc.`) need `pnpm package:e2e`; `--ref` runs on the reference machine only; CI compares two checkouts with `pnpm bench --ratio <base checkout>`.
- Test suite: `pnpm tools test-budget [--slowest]` (after `pnpm check --group unit`), `pnpm tools fixtures:check`, `pnpm tools mutation` (about 2 minutes).
- Workflows: `pnpm tools workflow-lint`; supply chain: `pnpm tools supply-chain [--online]`.
- Spikes: `pnpm spike <id>`, `pnpm test:spikes`; journeys: `pnpm test:e2e --project=mouse|touch` (after `pnpm package:e2e`).
- Packaging: `pnpm package [--installer]`, `pnpm package:e2e`; then `pnpm tools release:check-fuses <artefact>` and `pnpm tools release:smoke <artefact>`.
- Kernel module: `pnpm kernels:build [--check]`; tests: `pnpm --filter @miltiadis/tools test` (after `pnpm kernels:build`).
- Everything a pull request needs: `pnpm check`.

## Boundaries
- Never imports `app`. Node only. The lint plugin is plain JavaScript so the configuration loads without a build.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.
- A new rule needs a failing fixture in the same change.

## Ask the owner first
- A change to a gate threshold or to `budgets.json` or `tests/budget.json`; a lint configuration, CI workflow, `deny.toml` or `.claude/` change; any new dependency.
