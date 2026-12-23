---
status: accepted
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 10.4 (spike S-11) and risk R-16; ADR-0030 (no DR or PA id)
---
# Keep React Aria's injected style element out: the page holds its id and our style sheet carries its rule

## Context and Problem Statement
React Aria's `usePress` adds a `<style>` element at run time. The policy `style-src 'self'` refuses it (spike S-11, risk R-16). How does the rule apply without widening the policy?

## Decision Drivers
- Never `'unsafe-inline'`; no wider policy without need.
- An upgrade of the library must not break this silently.

## Considered Options
- Add the hash of the element's text to `style-src` (the plan's fallback a).
- Patch the library with pnpm (the plan's fallback b).
- Put an element with the library's id in `index.html` and its rule in `base.css`.

## Decision Outcome
Chosen option: "the id in the page and the rule in our style sheet". The library looks for that id and then adds nothing. Neither of the plan's fallbacks is taken.

### Consequences
- Good, because the policy is unchanged and no package is patched.
- Bad, because it relies on the library's own check for a duplicate, not on a documented option.

### Confirmation
`packages/tools/src/app/pressable-style.test.ts` compares the id and the rule with the pinned library, so an upgrade that changes either fails. Spike S-11: no `<style>` element from the library and no policy violation.

## Pros and Cons of the Options
### Hash source
- Bad, because it widens the policy for a text that changes with the library.

### Patch
- Bad, because a patch is carried and checked at every upgrade.

## More Information
Task M00-T16 (commit b45625a).
