---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-16
---
# Enforce the offline rule and the supply chain by tests: vendored dependencies, a licence report, a no-network test

## Context and Problem Statement
The application makes no network request of any kind, and it is built from third-party code. How is the no-network rule kept true as dependencies change?

## Decision Drivers
- Turn the no-network rule into a test, not a promise.

## Considered Options
- Dependencies vendored, a licence report generated on every build, and an end-to-end test that fails on any network request.
- Manual review of dependencies.

## Decision Outcome
Chosen option: "enforcement by tests and generated reports", because it turns the no-network rule into a test, not a promise.

### Consequences
- The M0 plan realises the three parts as: Cargo crates vendored in `vendor/cargo/`; an archived pnpm store with an offline build job; `pnpm tools licences` over pnpm and cargo output, failing on any licence outside the allow-list (plan sections 11.4 and 11.5); and an offline zero-request test in three layers.
- On 11 December 2026 the owner added a supply-chain rule on top: every package, crate, action, image and tool is checked for compromise before use, and nothing younger than 7 days is admitted (ADR-0031).

### Confirmation
Present: `pnpm tools supply-chain` (offline part in `pnpm check`, online part in the weekly workflow), `pnpm tools workflow-lint`, and the vendored and locked cargo build (`--locked --offline`). Planned and not yet present: the offline zero-request test (M00-T26), the licence report (M00-T27).

## Pros and Cons of the Options
### Tests and generated reports
- Good, because the rule is checked on every build.

### Manual review
- Bad, because it depends on people noticing.

## More Information
Source: DR-16 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. The source names the rejected alternative without a reason, so the reason above is an inference from the chosen option's stated purpose. It gives no separate decision drivers or consulted and informed parties.
