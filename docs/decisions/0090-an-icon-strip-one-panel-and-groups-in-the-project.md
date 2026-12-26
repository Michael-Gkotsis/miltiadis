---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: owner's card of 25 December 2026, 14:25 UTC; docs/plans/left-panel.md
---
# An icon strip with one panel at the left of the map, and groups of drawings in the project

> The icon strip and its places are replaced by [ADR-0101](0101-every-function-under-a-word-in-a-bar-at-the-top.md) (26 December 2026). The panel, the groups and their format stay.

## Context and Problem Statement
Layers, the pack, drawings, kept sight lines and named views had grown into one long column and a button beside the map controls. The owner asked for groups that can be opened, closed, shown, hidden, named, edited and removed, and for a panel that closes and widens.

## Considered Options
- (a) A strip of icons at the edge; each opens one panel, which closes, hides itself and widens.
- (b) One panel with two tabs, Drawings and Layers.
- (c) One long list with sections that fold.

## Decision Outcome
Option (a), chosen by the owner. The four panels are Drawings, Layers, Pack and Views.

- A group is an entry of its own, `groups.json`, with an id that is never given twice. Drawings and kept lines name their group by that id. Both parts become version 2 for it, and `groups.json` begins at 1.
- A test version that was handed out saves version 1, where a drawing has the name of its group. It is upgraded as it is read: each name becomes a group (`packages/domain/src/formats/named-groups.ts`), and the next save writes the groups. That test version says of a project from here on that a newer version made it.
- Hiding or locking a group changes no member. Whoever draws, exports or prints asks one function whether a drawing is off (`features/measure/model/in-groups.ts`).
- One action on drawings and kept lines together is one step of the undo.
- "Show only this" is a way of looking. It is not saved and no step of the undo.
- The open panel, its width and the folds belong to the person: the setting `ui.sidePanel`.
- The list draws only the rows in sight, with one height for all rows (`shared/ui/group-list`).

### Consequences
- Good, because a later part of the application gets an icon and leaves the others where they are.
- Good, because the map has the whole window when the panel is closed, and the ground stays in place.
- Good, because a group brought back by an undo has its members again.
- Bad, because only one panel shows at a time, so layers and drawings are not seen side by side.
- Bad, because a project saved from here on does not open in that test version.
- Bad, because the strip takes 64 px of the map, also while the panel is closed.

### Confirmation
Unit tests of the groups, the panel's width, the places in the list and the actions on both kinds. The journey of the drawings groups, drags, hides, locks and finds, by mouse and by touch. Tried with 1,000 drawings: the list draws 12 rows, and scrolling, choosing and finding gave no task over 50 ms.
