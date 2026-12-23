---
status: accepted
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: shared decisions 2.10; M0 plan 11.5; STD-DEP-04 (no DR or PA id)
---
# Allow development-only licences by package name, check the bundle against the notices and build the AppImage without GPL libraries

## Context and Problem Statement
Shipped code may carry the licences of STD-DEP-04 plus `Zlib`; development-only tools may carry a few more, and never reach the installer (shared decisions 2.10). A list of installed packages does not show what a bundler or a packager really puts into the application (M00-T27).

## Decision Drivers
- A new package under a development licence is a decision, not a silence.
- What ships matches the notices that ship with it.
- No GPL code in an installer.

## Considered Options
- Allow each development licence for every package.
- Allow it for named packages only.
- For the AppImage: keep electron-builder's bundled libraries, or build it without them.

## Decision Outcome
Chosen options:
- `dev-allow.json` names, for each development licence, the packages that may use it.
- The packaging compares what the bundler took with the shipped packages; a module of any other package fails it.
- The AppImage is made without the libraries that electron-builder copies into every AppImage (among them `libindicator3` and `libappindicator3`, GPL-3, which the application never used), and `release:check-fuses` fails for an AppImage that holds one.

Four development packages carry licences that shared decision 2.10 does not list: `argparse` (PSF-2.0), `prexit` (WTFPL), `spdx-exceptions` (CC-BY-3.0) and `truncate-utf8-bytes` (WTFPL). The owner allowed these four by name, for development only (23 Dec 2026). The same licence on any other package still fails.

### Consequences
- Good, because the lists, the bundle and the notices are checked by machine.
- Bad, because a new or renamed package under a development licence stops the check until someone adds it.
- Bad, because `useAppImageToolsOnly` in `package.ts` reaches into electron-builder's internals and is checked at each upgrade.

### Confirmation
`pnpm tools licences --check` in `pnpm check`; `report.test.ts`; the packaging and `release:check-fuses` in `pnpm check:full` (ADR-0043).

## Pros and Cons of the Options
### A licence allowed for every development package
- Good, because it needs less upkeep.
- Bad, because a new package under it arrives unseen.

## More Information
Task M00-T27 (commit 6b931a3); `packages/tools/src/licences/`.
