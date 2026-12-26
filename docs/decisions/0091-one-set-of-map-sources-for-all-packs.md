---
status: proposed
date: 2026-12-26
decision-makers: the M2 build, for the owner at the close of M2; the look is approved (owner's card, 25 December 2026, 21:34 UTC)
source: docs/design/neighbouring-packs.md; docs/plans/M16-neighbouring-packs.md
---
# Draw all packs with one set of map sources, and work in one of them

## Context and Problem Statement
A planner has several packs side by side and wants to see them as one map. Until now the map had the sources of the one open pack. How are more packs drawn without memory growing with each, and what do calculations do at a border?

## Considered Options
- (a) A set of sources for each pack.
- (b) One set of sources; the tile protocol asks the packs that cover a tile.
- (c) Calculations across packs as well.

## Decision Outcome
Option (b), and one working pack.

- **A tile address names the layer, not the pack.** `pack-ground.ts` says which pack gives which part of a tile: the first whose frame holds the ground, for every layer alike. The working pack comes first, then finer heights, then the later build.
- **A tile that an edge crosses is put together** in a worker: lines and areas are cut at the edge, pictures and heights taken by the pixel. Every other tile passes through as it is.
- **Packs near the view are open**, at most 12 beside the working one; from about zoom 4.5 outwards (7.5 for packs whose base map begins at zoom 8) only their outlines and an overview are drawn.
- **Calculations stop at the edge of the working pack**, and their cards say what is missing and offer the pack beyond, or joining.
- **An overview** is a kind of pack of its own, with coarse tiles and no heights for calculation, so it cannot be worked in by mistake.

### Consequences
- Good, because memory follows the screen: 8 packs used 0 to 24 MB more than 4 did ([measurement](../performance/neighbouring-packs.md)).
- Good, because scenarios and runs of later milestones still name one pack.
- Bad, because a border tile takes 9 to 23 ms to put together, off the window's thread.
- Bad, because a view near an edge needs a switch or a joined pack.

### Confirmation
`protocol.test.ts` and the tests of `@miltiadis/domain/tiles` hold who gives which ground; `region.test.ts` holds that a mount leaves the map before it is closed; the journey `region` goes over an edge.
