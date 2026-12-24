---
status: proposed
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: the owner's requests of 24 December 2026 for ring sliders and tooltips; shared decisions section 2 item 11 (no DR or PA id)
---
# Build the slider and the tooltip on the browser's own controls, not on React Aria Components

## Context and Problem Statement
Every base component is built on React Aria Components. The slider of a ring's radius moves through round radii, so what it must say is "300 m" and not the number of the step. A tooltip must stand inside a landmark of the page, or the accessibility check of the journeys fails. Can the two be built on that library?

## Considered Options
- React Aria's `Slider` and `Tooltip`. The slider reads out a formatted number and takes no text for it. The tooltip is put at the end of the page; the property that changes this is deprecated, and what replaces it is in a package that is not a dependency.
- The browser's range input with `aria-valuetext`, and its `popover` for the tooltip.
- A new dependency on `react-aria`.

## Decision Outcome
Proposed: the browser's own controls for these two, in `shared/ui/slider` and `shared/ui/tooltip`, with the same tokens. All other components stay on React Aria Components.

### Consequences
- Good, because the radius is read aloud as it is shown, and no dependency is added.
- Good, because a tooltip lies over everything without a place in the stacking order.
- Bad, because the opening and closing of the tooltip is our own code to keep right.

### Confirmation
The measure journey moves a ring's slider by key, and runs the accessibility check with a tooltip open.
