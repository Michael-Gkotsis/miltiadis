---
status: accepted
date: 2026-12-26
decision-makers: the owner (by card with pictures, 26 December 2026, 12:57 UTC)
source: the owner's request of 26 December 2026, 11:46 UTC; docs/plans/top-bar.md
---
# Every function under a word in one bar at the top, whose words open cards

## Context and Problem Statement
Functions stood in five places: a menu under the project's name, buttons in the top bar, a strip of icons, a rail of tools on the map, and controls at its right. Each milestone would have added to one of them. The owner asked for the style of a drawing application, with all functions sorted into categories in one bar at the top.

## Considered Options
- (a) Words with a row of tools under them, always shown.
- (b) One thin bar whose words open cards.
- (c) The strip and the rail as they were (ADR-0090).

## Decision Outcome
Option (b), chosen by the owner. The words are Project, Draw, Measure, View, Map data and Export; the tactical part adds Forces, Plan, Rehearse, Simulate, Review and Library. The lists stay one panel at the left, now with tabs and a button in the bar. This replaces the icon strip of ADR-0090; its groups, their format and the setting `ui.sidePanel` stay.

- A card is a named region with buttons, switches and choices, and no menu: a menu may hold only entries.
- Which card is open is one value of the window (`shared/lib/open-card.ts`), as the commands are.
- The tool used last stays in the bar, which takes the second press away from work that repeats.
- Commands may have no key; the search box finds them.

### Consequences
- Good, because each function has one place, and a later milestone knows where its own go.
- Good, because the map is wider by the 64 px of the strip, and nothing stands at its left edge.
- Bad, because a tool that is taken up for the first time needs two presses in place of one, and an open card covers a part of the map.
- Bad, because all twelve words together do not fit in Greek at 1280 px; M3 has to fold some.

### Confirmation
Unit tests of the way through a card by arrows and of the words with their cards. The journeys take their tools from the cards, by mouse and by touch, and look for cut-off texts in both languages.
