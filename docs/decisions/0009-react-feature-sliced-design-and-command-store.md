---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-9
---
# Build the app with React and Feature-Sliced Design, on a document store where every edit is a command

## Context and Problem Statement
The map application needs a structure for its panels, editors and pages, and a way to change the scenario that supports undo and redo, feeds the tactics recorder, and becomes the order log in simulation.

## Decision Drivers
- Undo and redo.
- A recorder of tactics (capability 10) fed by the same edits.
- Orders in simulation that use the same mechanism.

## Considered Options
- React with Feature-Sliced Design inside the app package, and a document store where every edit is a command object.
- Ad hoc state mutation.

## Decision Outcome
Chosen option: "React with Feature-Sliced Design and a command store", because commands give undo and redo, feed the tactics recorder, and become the order log in simulation.

### Consequences
- The app uses the six Feature-Sliced Design layers: a layer may import only from layers below it, slices on the same layer never import each other, and every slice has a public `index.ts`. The headless engines stay separate packages that the app reaches through `shared/api` adapters.
- Later decisions: FSD governs only the renderer package `app`; state uses Zustand vanilla stores, and hot state never enters React (shared decisions 3.1, 3.8; ADR-0031).

### Confirmation
Steiger with the Feature-Sliced Design plugin checks the renderer's structure, public APIs and cross-imports (M00-T16, not yet present); the `local/package-boundaries` rule exists (M00-T04). From M3: any command sequence followed by its undos restores the same bytes.

## Pros and Cons of the Options
### React with FSD and a command store
- Good, because undo, redo, recording and the order log share one mechanism.

### Ad hoc state mutation
- Bad, because undo and recording would each need their own tracking.

## More Information
Source: DR-9 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. The source gives no separate decision drivers or consulted and informed parties.
