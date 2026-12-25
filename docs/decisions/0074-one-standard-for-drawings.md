---
status: accepted
date: 2026-12-25
decision-makers: Michael Gkotsis (owner)
source: The owner's request of 25 December 2026, 11:34 to 11:37 UTC; his card "Build this drawing standard in M2?", 12:02 UTC; his word on meanings, 12:14 UTC
---
# Keep one standard for everything drawn on the map

## Context and Problem Statement
M1 could measure: distance, bearing, area, range rings and text, in five colours and one dashed line. The owner asks for every general kind of line and drawing, the same on the flat map and in 3D, that stands on its own and works with the other tools, before the tactical graphics of later milestones. How are they modelled, so that M4 can build on them?

## Considered Options
- (a) One kind of object for all drawings: points, a look, and a size on the ground where the kind has one.
- (b) A set of its own for free drawings beside the measurements.
- (c) Ready-made tactical graphics now.

## Decision Outcome
Option (a). What was a measurement becomes one kind of drawing among others.

- The **look** (line, ends, width, fill, strength) is apart from the form, so that every line can have every look.
- A figure with a size keeps its **middle and its size** in metres and degrees, not its corners: what was typed is what is kept.
- Dashes and widths are of the screen. Heads, dots and bars are **shapes on the ground**, made for the scale of the view, so that they lie on a slope in 3D as their line does.
- The features of a drawing depend on nothing but the drawing, its words and the scale (`drawingFeatures`), and can be asked for at any share of its length. The studio builds on this.
- No marker is a square, a rectangle or a diamond: on official overlays those are frames of units.
- An **official meaning** is shown only with its source. None is provided yet.

Official symbols of units (M3) and tactical graphics (M4, M5) are not part of this. A drawing can be turned into one there.

### Consequences
- Good, because joining, bending, following roads, heights along a line and undo work for every line without code of their own.
- Good, because the saved file has one kind of object.
- Bad, because the shapes at the ends of lines are worked out again when the zoom has changed.

### Confirmation
`features/measure/lib/figures.test.ts`; `drawings.journey`, by mouse and by touch.
