---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: owner's cards of 25 December 2026, 13:14 and 13:28 UTC; docs/plans/map-finish.md, section 6
---
# Three looks from one set of colour names, and a map that is drawn again in the chosen one

## Context and Problem Statement
The application had one look: dark panels and a light map. In bright surroundings light panels read better, and in the dark a light map blinds. The colours of the map are used in four places that work differently: the page (CSS), the style of the map, the layers and pictures that features put on it, and canvases such as the profile.

## Considered Options
- (a) A filter over the whole window that darkens it.
- (b) Three sets of values for one set of names. The page names a colour to CSS. Whatever paints takes the values as an argument, and is painted again when the look changes.
- (c) As (b), but the page is loaded again after a change.

## Decision Outcome
Option (b). The setting `ui.look` is `day`, `dark` or `night`. `dark` holds every name; the other two hold only what differs. A drawing stores the name of its colour, never the value. Layers on the map are functions of its colours (`InColors`), so that each new style has the right ones. Who writes a colour into data on the map writes it again when the look changes. The map adapter has `palette()`, `setLook()` and `onLook()`.

Prints, pictures and files that leave the application always have the usual colours, whatever the look.

### Consequences
- Good, because a change shows at once, and the view, the drawings and the results stay as they are.
- Good, because a new colour that is missing in a theme falls back to `dark` and the type check finds a name that does not exist.
- Bad, because the style of the map is set whole, so the map loads its tiles into the new style again, which takes a moment.
- Bad, because moving points (M7) keep the colours that they were added with until they are taught to follow.
- Bad, because the window starts dark for the instant before the setting is read, also in Day.
- Option (a) dims the lines as much as the ground and leaves white paper grey. Option (c) would lose what is being drawn.

### Confirmation
`colors.test.ts` (contrast in each look), `paints.test.ts`, `follow-look.test.ts`, `build-style.test.ts`. In the packaged application the drawings journey chooses Night and Dark again, and looks at the ground and at a drawing; the terrain journey does so with the graph of heights, and the 3D journey with the raised ground. `air-layer.test.ts` holds the line in the air. Colours for colour-blind readers were measured once; the figures are in the evidence of M02-T150.
