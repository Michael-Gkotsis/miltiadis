---
status: accepted
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 10.4 (spike S-18), 10.6 and 11.6; STD-SEC-04 (no DR or PA id)
---
# Read the advisories from the network, and watch the application from outside in three layers

## Context and Problem Statement
Spike S-18 asked that `cargo deny` run against a vendored advisory database, so that the check needs no network. The application must also make no request, and a filter inside it does not see all of Chromium's traffic.

## Decision Drivers
- An advisory database is useful only when it is new.
- `pnpm check` runs with no network for the Rust checks.
- "No request" is observed, not assumed.

## Considered Options
- Vendor the RustSec database.
- Read it from the network in a separate, non-blocking job (the spike's fallback).

## Decision Outcome
Chosen option: "read it from the network". No database is vendored. `pnpm check` keeps `cargo deny` for bans, licences and sources. The advisories were read by a weekly job; since ADR-0043 the `supply-chain` part of `ci/full-check.sh` reads them before every merge (`bash ci/cargo-tools.sh advisories`, beside `pnpm tools supply-chain` for npm).

The offline test has three layers:
1. Inside: the session cancels every non-local request and logs `net.blocked`; the count is zero.
2. Outside, both systems: Chromium's network log of a 60 s session of the release, after a control start whose planted requests the log must hold. The journeys scan the log of every start.
3. Outside, per system: Linux starts the application in a network namespace; Windows runs the session under a firewall audit. No check runs the Windows one since ADR-0043.

Static checks complete it: no updater or network client in what ships, and no socket of Node, which the network log never sees.

### Consequences
- Good, because the database is never old and the repository does not carry it.
- Bad, because nothing runs on a schedule: a new advisory shows at the next full check, and a full check needs the network.

### Confirmation
`pnpm tools offline` and its record S-18; `netlog-scan.test.ts`; `static-checks.test.ts`.

## Pros and Cons of the Options
### Vendored database
- Good, because every check runs offline.
- Bad, because it is as old as its last update, and each update is a commit to review.

## More Information
Tasks M00-T26 (commit 5577324). ADR-0016 sets the offline and supply-chain rules.
