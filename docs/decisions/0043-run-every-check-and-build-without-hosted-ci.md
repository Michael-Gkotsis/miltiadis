---
status: accepted
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: the owner's words in the project thread, 23 December 2026; replaces the CI parts of ADR-0016 and of M0 plan 11.6 (no DR or PA id)
---
# Run every check and build in the agent's session, without hosted CI

## Context and Problem Statement
M0 ran its checks and builds as GitHub Actions workflows, on Linux and Windows. On 23 December 2026 the owner decided: "remove the CI from github totally, we will produce here the installers and the portables". "Here" is the agent's cloud session, which runs Linux. Where do the checks and builds run?

## Decision Drivers
- The owner's decision above.
- A check that stops running protects nothing: what CI did must have a place, or be named as lost.

## Considered Options
- Keep GitHub Actions.
- Remove the hosted CI and run every check and build in the agent's session.

## Decision Outcome
Chosen option: "remove the hosted CI", as the owner decided. The repository has no workflow and no action. What replaces them:

- `pnpm check` for each task.
- `pnpm check:full` (`ci/full-check.sh`) before each merge: it takes a clean tree, runs in parts, and stops at the first failure. Its summary lines and the commit they are of go into the pull request.
- `pnpm package --installer --system windows`: the Windows installer and the portable zip, made on Linux from the same build. Electron's Windows runtime comes from the locked `electron` package's own downloader and is held to its SHA-256 list; `makensis` has a Linux build. The uninstaller is read out of the first installer, not made by running it under Wine, and its checksum is corrected (`cross-windows.ts`).
- The owner's try-out of the Windows build at each milestone. For M0: installer and portable zip worked on the owner's PC (23 Dec 2026).

It replaces the CI parts of ADR-0016 and of M0 plan 11.6, and those of ADR-0031 (a Linux build on every run, the pins of actions and of the container image). Accepted records and plans are not edited: every other "CI" or "workflow" in them reads as the two commands above (shared decisions 2, item 12).

### Consequences
- Good, because nothing is built or published on GitHub.
- Good, because there is no waiting for a hosted run.
- Bad, because there is no automatic check on Windows any more. Windows builds are cross-built on Linux and only started by hand, by the owner: no test, journey, canary or firewall audit of the offline test runs on Windows. The last green run on Windows was at commit a5cd79a for the build and the static checks, and at a09a488 for everything.
- Bad, because a pull request shows no check results. Nothing stops a merge but the agent's rule.
- Bad, because nothing runs at night or on a schedule: a new advisory, or a change in a registry or a tool, shows at the next full check.
- Bad, because nothing measures the time of a tier any more (`tiers` in `tests/budget.json` stays as the target), and the cloud machine's hardware profiles stay in `test-results/full-check/` of the session, not with a run.
- Bad, because the checks run on whatever system the session has, not on the Ubuntu 22.04 container that held the Linux floor, and not on a fresh machine each time.

### Confirmation
`ci/full-check.sh`; `.github/` holds no workflow and no action.

## Pros and Cons of the Options
### Keep GitHub Actions
- Good, because both systems are checked on fresh machines, and a pull request shows the result.

### Remove the hosted CI
- Good and bad as under Consequences.

## More Information
The required status checks of the `main` ruleset, if any were added, name jobs that no longer exist; only the owner can change the ruleset.
