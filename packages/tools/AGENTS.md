# @miltiadis/tools: instructions for coding agents

The development tools: lint rules, documentation and repository checks, the kernel build, packaging and the release checks, and the benchmark harness with its gate.
Runs in: Node 24 and 26 only. Never shipped with the application.

## Commands (run from the repository root)
- Fixtures: `pnpm tools lint-fixtures`.
- Documentation: `pnpm tools docs:check`; regenerate the index with `pnpm tools docs:index`.
- Export lists: after a change to what an engine package exports, `pnpm exec tsc --build`, then `pnpm tools api-report`, and commit `etc/<package>.api.md`.
- Design tokens: `pnpm tools tokens [--check]`.
- Licences and third-party notices: `pnpm tools licences [--check]` (the crate half runs on Linux only).
- Hardware profile report: `pnpm tools probe:report <profile> [--cloud <profile>...] [--out <folder>]`; after it writes `docs/performance/`, run `pnpm tools docs:index`.
- Benchmarks: `pnpm bench [filter]`, then `pnpm bench:gate`; the Electron cases (`app.`, `storage.`, `ipc.`, and `m1`, which takes `--pack <folder>`) need `pnpm package:e2e`; the counters of the running map need the `pnpm build` output, the Electron runtime (`node packages/app/node_modules/electron/install.js`) and a display or Xvfb; `--ref` runs on the reference machine only; `pnpm bench --ratio <base checkout>` compares two checkouts (the `ratio` part of `ci/full-check.sh`).
- Test suite: `pnpm tools test-budget [--slowest]` (after `pnpm check --group unit`), `pnpm tools coverage` (the changed lines of the hot paths), `pnpm tools fixtures:check`, `pnpm tools mutation` (about 2 minutes).
- Supply chain: `pnpm tools supply-chain [--online]`.
- Platform canaries: `pnpm spike <id>`, `pnpm test:spikes` (S-18 is `pnpm spike S-18`, after `pnpm package`); journeys: `pnpm test:e2e --project=mouse|touch` (after `pnpm package:e2e`; the network log of every start is scanned).
- Offline: `pnpm tools offline --static`; after `pnpm package`, `pnpm tools offline <artefact> [--netns] [--pack <folder>]` (about 2 minutes; the session opens the fixture pack, or `--pack`, and plays the camera path; `--netns` needs root; Windows needs an administrator and changes firewall and audit settings while it runs). It rewrites the S-18 record. The build without a network: `bash ci/offline-build.sh` (Linux, root; it proves the commit, not the working tree).
- Packaging: `pnpm package [--installer]`, `pnpm package:e2e`; then `pnpm tools release:check-fuses <artefact>` and `pnpm tools release:smoke <artefact>`.
- Pack builder: `pnpm tools pack build|verify|info|synth-inputs` (`src/pack/README.md`). `bash ci/gdal.sh install` gets the pinned GDAL of `ci/gdal.lock` (Linux, about 280 MB); `bash ci/gdal.sh run <program>` runs it. Without it the real builds of the tests are skipped. The fixture pack changes only through `pnpm golden:update`, which the owner decides; the pull request says why.
- Kernel module: `pnpm kernels:build [--check]`; tests: `pnpm --filter @miltiadis/tools test` (after `pnpm kernels:build`).
- Everything a task needs: `pnpm check`; before a merge: `pnpm check:full`.

## Boundaries
- Never imports `app`. Node only. The lint plugin is plain JavaScript so the configuration loads without a build.
- GDAL only through `GdalRunner` (`packages/packs/src/gdal/`). No step assumes a container or the pinned GDAL.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.
- A new rule needs a failing fixture in the same change.

## Ask the owner first
- A new licence or a new name in `src/licences/allow-list.json` or `dev-allow.json`.
- A change to a gate threshold or to `budgets.json` or `tests/budget.json`; a lint configuration, `ci/check.mjs`, `ci/full-check.sh`, `deny.toml` or `.claude/` change; any new dependency; a change to `ci/gdal.lock`.
