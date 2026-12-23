---
status: proposed
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 10.1, 11.4 and 11.5; shared decisions 6.1 (no DR or PA id)
---
# Admit the versions that M0 pinned after ADR-0031

## Context and Problem Statement
ADR-0031 records the pins of the tasks up to M00-T10. The later tasks of M0 added the application, the build and test tools and the second Node, and some early pins moved. ADR-0031 is accepted and is not edited. Which versions does the repository pin at the end of M0?

## Decision Drivers
- Every pin is at least 7 days old when admitted, and exact (shared decisions 6.1); an exception is the owner's and names one version.
- The plan's version is taken where it passes; where it does not, the reason is written.
- One place to read, without going through every addendum of the audit.

## Considered Options
- Add to ADR-0031.
- A successor record that lists what changed since it.

## Decision Outcome
Chosen option: "a successor record". `package.json`, `pnpm-workspace.yaml` (the catalog and the overrides), `Cargo.lock`, `ci/tools/` and the two Node files are what is pinned; this record says why each is admitted. The checks of each are in the addenda of `docs/security/audit-2026-12-11.md`, under the task named below.

Pins of ADR-0031 that moved:

| Component | From | To | Why |
|---|---|---|---|
| pnpm | 12.26.0 | 12.28.0 | fixes in bundled code (22 Dec) |
| typescript-eslint | 8.74.0 | 8.75.0 | the plan's version, old enough on 22 Dec |
| Node (`.node-version`) | 24.23.0 | 24.24.0 | security release; signature verified (owner, 22 Dec) |

Everything else in ADR-0031 is unchanged: TypeScript, Prettier, commitlint, ESLint, the JSDoc and TSDoc packages, Rust 1.100.1, rustup, proptest, the three actions and the `ubuntu:22.04` digest.

Admitted since:

| Task | Component | Version |
|---|---|---|
| T07 | vitest; vite | 5.1.2; 8.4.2 (the plan's, moved from 8.4.1 on 22 Dec) |
| T09 | zod | 4.6.7 |
| T10 | cargo-deny; cargo-about (built from `ci/tools/`) | 0.22.3; 0.9.3 (owner's 7-day exception for four crates of their lockfiles, rechecked 15 Dec) |
| T13 | electron; electron-vite; @types/node; actions/upload-artifact | 45.8.2 (owner's 7-day exception, to remove on 25 Dec); 6.0.0; 24.19.4; v7.0.2 `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| T16 | react, react-dom; @types/react; @types/react-dom; maplibre-gl; react-aria-components; zustand | 19.3.1; 19.3.4; 19.3.0; 6.21.0; 1.23.0; 5.1.0 |
| T16 | @vitejs/plugin-react; @rolldown/plugin-babel; @babel/core; babel-plugin-react-compiler; eslint-plugin-react-hooks; steiger; @feature-sliced/steiger-plugin | 6.3.1; 0.3.2; 7.29.17; 1.0.0; 7.1.1; 0.10.0; 0.8.2 |
| T17 | electron-builder; @electron/fuses | 26.18.1 (the plan names 26.18.0); 2.1.3 |
| T18 | @playwright/test; axe-core; actions/download-artifact | 1.65.2; 4.14.1; v8.0.2 `9000827ccba6bdab643e8b6fd33ac0654aef8333` |
| T19 | i18next; react-i18next; i18next-icu; intl-messageformat; eslint-plugin-i18next; Inter; JetBrains Mono | 27.2.13; 18.0.3; 2.7.1; 12.2.1; 6.1.5; 4.1; 2.304 |
| T25 | tinybench; @stryker-mutator/core and vitest-runner | 6.2.5; 10.1.1 |
| plan 10.1 | @vitest/coverage-v8 (owner, 23 Dec) | 5.1.2 |
| exit item X04 | Node for the second run of the known answers (`ci/second-node-version`) | 26.15.1 (owner's 7-day exception, to recheck on 25 Dec) |

Overrides in `pnpm-workspace.yaml`, each for the reason beside it there: steiger takes `chokidar` 5.0.0 (provenance); electron-builder takes `tar` 8.1.8, `plist` 5.2.2, `semver` 7.8.6 and `minimatch` 11.0.13 (advisories) and leaves out its macOS, Squirrel, Flatpak and native-module parts; Stryker takes `minimatch` 11.0.13, `rxjs` 7.8.1 and, through `typed-rest-client`, `qs` 6.16.3.

### Consequences
- Good, because the versions and the two open exceptions are in one record.
- Bad, because the two dates of 25 Dec 2026 need a recheck that no check of the repository reminds anyone of.

### Confirmation
`pnpm tools supply-chain` (in `pnpm check`), `bash ci/setup.sh --check`, `pnpm install --frozen-lockfile` with `minimumReleaseAge`, and `pnpm tools workflow-lint` for the action pins.

## Pros and Cons of the Options
### Add to ADR-0031
- Good, because one record holds all pins.
- Bad, because an accepted record is not edited.

## More Information
Task M00-T30. The audit's addenda hold hashes, publishers, the incident searches and what was refused.
