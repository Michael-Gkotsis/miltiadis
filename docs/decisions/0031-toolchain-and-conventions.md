---
status: accepted
date: 2026-12-11
decision-makers: Michael Gkotsis (owner)
source: shared decisions 2.11, 3.2, 3.8 and 6.1; M0 plan 9.1, 11.3 to 11.6 (plan; no DR or PA id)
---
# Fix the toolchain and conventions: TypeScript 7 to compile and 6 to lint, ICU messages, Zustand, React Compiler, React Aria Components, SHA-256 behind a port, and the release-age rule

## Context and Problem Statement
M0 fixes the choices that every later milestone builds on: how code is compiled and linted, how strings, state and interface behaviour are written, how the run digest is computed, and how a dependency is admitted. The build plan's review found that TypeScript 7.0 has no API for type-aware lint, so a single compiler cannot serve both build and lint. This record also lists the real pins made so far, because several differ from the plan's table under the release-age rule. It is dated, and is meant to be superseded in parts (the two-compiler set-up when typescript-eslint supports the new API).

## Decision Drivers
- One compiler truth for build and for type-aware lint.
- Greek needs `select` as well as `plural` in messages, and the message format must be fixed before the first string is written.
- Hot state never enters React; the compiler's memoisation replaces manual memoisation.
- Every control works by mouse and by touch at least 44 px, with behaviour that is proven accessible.
- SHA-256 is reached differently in each runtime, but engines must see one interface.
- A dependency must not be compromised, young or unexplained (the owner's rule of 11 December 2026).

## Considered Options
- Compiler: TypeScript 7 to build and TypeScript 6 to lint; or TypeScript 6 for everything until the tools catch up (the S-16 fallback).
- Messages: ICU MessageFormat through `i18next-icu`; or i18next's own suffix plurals; MessageFormat 2 was noted but its tool support is unconfirmed.
- State: Zustand 5 vanilla stores; or a hand-written store on `useSyncExternalStore` (the fallback if the dependency is refused), Jotai, Redux Toolkit, signals.
- UI behaviour: React Aria Components; or base components with no library.
- Digest: SHA-256 behind the `Hasher` port; or a fast non-cryptographic hash (XXH3) as a vendored WebAssembly module.
- Admission: pin each dependency to its newest version at least 7 days old, with checks before use; or newest versions.

## Decision Outcome
Chosen option: "the set below", because each part is the recommendation of the research (R1, R3) and the owner's decisions of 9 to 11 December 2026.

- **Compilers.** `tsc --build` runs TypeScript 7.0.2 (`typescript-7`). ESLint and typescript-eslint read TypeScript 6 through the alias `typescript` = `@typescript/typescript6` 6.0.2. A CI step (`pnpm tools compiler-pair`) compares the diagnostics of the two compilers on a probe file. This part is dated: it is to be superseded when typescript-eslint supports the new API.
- **Messages.** ICU MessageFormat through `i18next-icu`, keys as stable semantic ids, one namespace per slice, whole sentences. The plugin is pinned at M00-T19 after spike S-19.
- **State.** Zustand 5 vanilla stores read with `useSyncExternalStore`; one small store per slice; hot simulation state stays in shared buffers and never enters React.
- **React Compiler on** (version pinned exactly), no manual memoisation by default (a `PERF:` comment is needed to add one).
- **UI behaviour.** React Aria Components (owner's card, 10 December 2026) for behaviour, with our own tokens and CSS Modules in `shared/ui`; every control at least 44 by 44 px. Its injected `<style>` element must pass `style-src 'self'` (spike S-11).
- **Digest.** The run digest is SHA-256 over uncompressed canonical bytes, behind the `Hasher` port in `domain`. There are three implementations of it: the TypeScript reference (`domain`), Rust/Wasm (`sim`) and Node `crypto` (`tools`, `app` main). Fast non-cryptographic hashes are for cache keys only. Which implementation computes the run digest in each host is decided at M8 on the M0 benchmark numbers.
- **Admission.** The release-age rule (below) and the owner's supply-chain rule.

### Consequences
- **Release-age rule** (shared decisions 6.1). Each dependency is pinned to its newest version at least 7 days old on the day of the task that adds it. `minimumReleaseAge: 10080` enforces it at install, with no exclusions. `pnpm-workspace.yaml` also sets `blockExoticSubdeps`, `strictDepBuilds`, `trustPolicy: no-downgrade` and exact versions (`savePrefix: ''`), and has one catalog for every version.
- **Owner decisions of 11 December 2026.**
  - Supply-chain rule: before any package, crate, action, image or tool is used, it is checked for compromise (`docs/security/supply-chain.md`; `pnpm tools supply-chain`). Results go in the task evidence and in `docs/security/audit-2026-12-11.md`.
  - The ChainDrop incident entry in `ci/supply-chain.json` blocks the exact compromised versions (`@cacheable/utils` 2.5.1, `@cacheable/memory` 2.2.1, `@cacheable/node-cache` 3.1.2, `@cacheable/net` 2.1.1), not the whole `@cacheable` scope.
  - `cargo-deny` 0.22.3 and `cargo-about` 0.9.3 are deferred. Their locked sets carry `serde_json` 1.0.154 (RUSTSEC-2026-0649, -0650, -0659) and a yanked `serde` 1.0.229, and the fixes were under 7 days old on 11 December. They are admitted in a follow-up of about 16 December 2026 (`serde_json` 1.0.157 is 7 days old on 14 December, `serde` 1.0.230 on 15 December). Until then no `deny.toml` or `about.toml` exists, and `ci/check.mjs` carries a placeholder.
  - `eslint-plugin-tsdoc` is not admitted, because it pulls `minimatch` 10.2.6 with GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4. A local rule, `local/tsdoc-syntax`, over `@microsoft/tsdoc` (the plugin's own parser) replaces it.
  - CI produces a Linux build on every run, not only on the full tier: the unpacked Linux app uploaded as a workflow artifact from M00-T13, and the Linux installer from M00-T17.
- **Real pins made so far** (each checked under `docs/security/supply-chain.md`, with `pnpm tools supply-chain --online` for npm packages and the Cargo procedure for Rust, and recorded in `docs/security/audit-2026-12-11.md`; "plan" is the version the M0 plan names):

| Name | Pin | Published or dated | Note |
|---|---|---|---|
| typescript (compiler) | 7.0.2 | 8 Jul 2026 | catalog entry `typescript-7`; M00-T01 |
| @typescript/typescript6 | 6.0.2 | 6 Jul 2026 | catalog entry `typescript` (alias), resolves TypeScript 6.0.3; M00-T03 |
| pnpm | 12.26.0 | 2 Dec 2026 | plan 12.28.0 (published 7 Dec) was under 7 days old; 12.27.0 likewise |
| Node | 24.23.0 | 30 Nov 2026 | `ci/node-checksums.txt` equals the official `SHASUMS256.txt`, whose GPG signature was verified |
| prettier | 3.10.2 | 3 Dec 2026 | M00-T02 |
| @commitlint/cli | 21.3.0 | 28 Nov 2026 | M00-T02 |
| eslint | 10.16.0 | 27 Nov 2026 | M00-T03 |
| typescript-eslint | 8.74.0 | 23 Nov 2026 | plan 8.75.0 (published 7 Dec) was under 7 days old |
| eslint-plugin-jsdoc | 65.7.0 | 4 Dec 2026 | later releases were under 7 days old; M00-T05 |
| @microsoft/tsdoc | 0.17.1 | 29 Sep 2026 | M00-T05 |
| @microsoft/tsdoc-config | 0.18.3 | 29 Sep 2026 | M00-T05 |
| Rust | 1.100.1 | 27 Nov 2026 | release manifest PGP-verified; `rust-toolchain.toml`; M00-T10 |
| rustup | 1.29.3 | 2 Nov 2026 | checksum from the official site; no signature exists |
| proptest | =1.12.0 | 10 Oct 2026 | the only third-party crate; a dev-dependency of `kernels-check`; a tree of 16 crates, vendored |
| actions/checkout | v7.0.1, `3d3c42e5aac5ba805825da76410c181273ba90b1` | 17 Jul 2026 | pinned by commit hash; equals the official tag |
| actions/setup-node | v7.2.0, `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | commit of 1 Dec 2026 | equals the official tag |
| actions/cache | v6.1.0, `55cc8345863c7cc4c66a329aec7e433d2d1c52a9` | commit of 23 Jun 2026 | equals the official tag |
| ubuntu:22.04 (CI container) | `sha256:b000e69a50ff940390233025e7a337fb8469b509e2334fa4d018ac30f3e18cdb` | pushed 23 Nov 2026 | equals Docker Hub `library/ubuntu:22.04`; on the `ubuntu-24.04` runner, Windows on `windows-2022` |

- Versions the plan names that are not pinned yet: Zustand 5.1.0, `babel-plugin-react-compiler` 1.0.0, `react-aria-components` 1.23.0, `i18next-icu`, Electron, Vite, MapLibre, Zod and others. Each is pinned by its own task under the release-age rule, and the real pin is in that task's evidence. The plan asks for them in this record too; how a later pin is added to an accepted record, which is not edited, is not settled and is put to the owner.
- Any new dependency, lockfile change or gate change remains an owner decision (`AGENTS.md`).

### Confirmation
Present, in `pnpm check`: `pnpm tools compiler-pair` (S-16, compiler part, passed with no fallback), `pnpm tools supply-chain` (offline; the online form runs in the weekly workflow and by hand), `pnpm tools workflow-lint` (actions pinned by commit hash, image by digest, runners from `ci/images.json`) and the pinned-tools step. `pnpm install` refuses anything younger than 7 days. Planned and not yet present: the `Hasher` port, the TypeScript SHA-256 and its known-answer tests (M00-T08), the Wasm `Hasher` and its parity test (M00-T12), the language tooling (M00-T19), the renderer with React Compiler and React Aria (M00-T16), and the three-way SHA-256 test on Node 24, Node 26 and Electron.

## Pros and Cons of the Options
### TypeScript 7 to build, TypeScript 6 to lint
- Good, because it uses the native compiler for the build and keeps type-aware lint working.
- Bad, because it is two compilers; a divergence is possible, so a CI step compares them. The S-16 fallback, TypeScript 6 for everything, was not needed for the compiler.

### ICU MessageFormat
- Good, because Greek has three genders and four cases, so messages need `select` as well as `plural`, and translation tools expect ICU.
- Bad, because with the plugin active i18next's own suffix plurals, `{{name}}` interpolation, nesting and built-in formatting are not used.

### Zustand vanilla stores
- Good, because a store is a plain object that workers can write without React in scope, and `subscribe` allows updates that skip rendering.
- Bad, because it is a dependency; the fallback is a hand-written store of about 30 lines. Jotai, Redux Toolkit and signals were rejected or not adopted for fit.

### React Aria Components
- Good, because it supplies tested accessible behaviour, and our own tokens give the look.
- Bad, because it injects a `<style>` element that has to pass the content security policy (spike S-11), and its tooltips do not show on touch.

### SHA-256 behind a port
- Good, because the digest is cryptographic and engines see one interface over three implementations.
- Bad, because SHA-256 is reached differently in each runtime, so three implementations need a parity test. A vendored XXH3 module was dropped.

### Release-age rule and supply-chain checks
- Good, because nearly every incident listed in `docs/security/supply-chain.md` was withdrawn within hours to a few days.
- Bad, because the real pin can be one release older than the plan's table.

## More Information
Sources: shared decisions 2.11, 3.2, 3.8 and 6.1 (`docs/plans/00-shared-decisions.md`); M0 plan sections 9.1, 11.3 to 11.6 and 1.4 (items 4, 5, 13, 19, 21); research R1 (STD-TS-02, STD-REACT-01 to -06, STD-I18N-01); the task evidence and notes of M00-T01 to M00-T05 and M00-T10 in `docs/progress/milestones/M00.tasks.json`; `docs/security/audit-2026-12-11.md`; `docs/security/supply-chain.md`. The record supersedes nothing; it is itself the one the plan expects to be superseded in part. Consulted and informed parties are not stated in the sources.
