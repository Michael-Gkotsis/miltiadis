---
status: accepted
date: 2026-12-25
decision-makers: Michael Gkotsis (owner)
source: M2 plan section 1.6 (T26); the owner's card "Let the app use our existing pack-making code?", 25 December 2026, 06:14 UTC
---
# Keep one pack builder for the tools and the application

## Context and Problem Statement
The steps that make a terrain pack were part of `tools`. "New pack from files" needs the same steps inside the application, and `app` may not import `tools`. The steps need Node, so they fit neither `domain` nor `terrain`. Where do they go?

## Considered Options
- (a) A package of their own, `packs`, that `tools` and `app` import.
- (b) A second version of the steps in `app`.
- (c) Let `app` import `tools`.

## Decision Outcome
Option (a). The import direction (STD-TS-11) gains `terrain <- packs`; `app` and `tools` may import `packs`. In `app` its run-time code is loaded only below `src/main/pack-builder/`, which runs in a process of its own.

What holds for shipped code now holds for `packs` too: its dependencies are in the licence and network checks, and its source may open no socket.

### Consequences
- Good, because a pack made in the application is the same as one made by the tools.
- Good, because a fault is fixed once.
- Bad, because a change made for the tools can change the application, so its journeys must run as well.

### Confirmation
`local/package-boundaries` with failing fixtures; `pnpm tools offline --static`; `pnpm tools licences --check`; `new-pack.journey`.
