---
name: dependency-check
description: Check a package, crate or tool for compromise and known faults before it is added, updated or its release-age exception ends. Use before any dependency change and for a dated recheck.
---
1. Read `docs/security/supply-chain.md`. It is the procedure: section 1 for npm, 4 for downloaded tools, 5 for crates. Adding or updating anything is an owner decision; this check gives the facts for it.
2. Run what is automatic and keep the output: `pnpm tools supply-chain --require-online --list`, and for crates `bash ci/cargo-tools.sh advisories`.
3. Do what no command can judge: the exact name, the publisher and maintainers, install scripts, release notes, and a search of recent news for an attack on the package or its maintainers. Never run the package to check it.
4. For a release-age recheck: confirm that the version is still published and not withdrawn and that no newer fix release replaces it, repeat steps 2 and 3, then close the exception where it is recorded: its paragraph in `docs/security/supply-chain.md`, and for an npm package also its lines in `pnpm-workspace.yaml` and `ci/supply-chain.json`.
5. Record the date, commands, results and sources in the newest file of `docs/security/` whose name starts with `audit-`, and in the task's evidence.
6. Anything doubtful is a stop: do not use it, and ask the owner.
