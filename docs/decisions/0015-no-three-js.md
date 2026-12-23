---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-15
---
# Do not use three.js; the tilted view uses MapLibre terrain, hillshade and building extrusion

## Context and Problem Statement
Planners need to see relief in a tilted view. Is a separate 3D engine needed?

## Decision Drivers
- Meet the relief-viewing need with one engine.

## Considered Options
- No three.js: MapLibre terrain, hillshade and building extrusion for the tilted view.
- A separate 3D engine.

## Decision Outcome
Chosen option: "no three.js", because MapLibre meets the relief-viewing need with one engine.

### Consequences
- Revisit only for an observer view at eye height if MapLibre's maximum pitch proves too low for briefings.

### Confirmation
No `three` dependency exists, and adding one is a new dependency, which needs the owner's agreement (`AGENTS.md`, "Ask the owner first") and the supply-chain procedure (`docs/security/supply-chain.md`). No dedicated check exists.

## Pros and Cons of the Options
### MapLibre only
- Good, because one engine serves the need.

### A separate 3D engine
- Bad, because it adds a second engine; the proposal would revisit it only for an observer view at eye height.

## More Information
Source: DR-15 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. The source gives no separate decision drivers or consulted and informed parties.
