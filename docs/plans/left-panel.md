# The left side of the map: icon strip, side panel and groups

Written 25 December 2026. **Sections 1 and 2 and the first two sentences of section 5 are replaced by [top-bar.md](top-bar.md)** (the owner's card, 26 December 2026): the strip and the tool rail are gone, and the panels are tabs of one panel. Sections 3 and 4, on groups and rows, are binding on M2 to M14.

**The owner's words, 25 December 2026.** "The layers and the lines and how they are grouped, different groups, we should pay attention to that now that we have many stuff going on" (14:19 UTC). "Open, close, view them, remove them, edit them, group them, name them, do all the stuff we want to do, but perfectly well" (14:20 UTC). Of three pictures on a card he chose the strip of icons at the edge, with a side panel "closable or extendable", that can "close and hide itself" (14:25 UTC).

## 1. Where everything stands

| Place | What stands there |
|---|---|
| Icon strip, 64 px, always there | Drawings, Layers, Pack, Views, each an icon with its word |
| Side panel, beside the strip | The panel of the chosen icon |
| Tool rail on the map | Select; distance, bearing, area, rings; draw; line of sight, profile, view. Text is in the Draw card and keeps its key |
| Right of the map | How the map is looked at: zoom, whole map, compass, 3D, tilt |
| Right column | One thing at a time: guide, versions, later forces and events |
| Top bar | Project, pages, undo, export, guide, the Tactical switch |

| Panel | What it holds |
|---|---|
| Drawings | Find, New group, Choose several, fold all; the groups with drawings, rings, texts, kept sight lines, profiles and views; the chosen one below the list |
| Layers | Ground: hillshade, contours, land cover, picture from above with its strength. Roads, water, buildings. Names and grid. Slopes with strength and exact cells. All drawings |
| Pack | The open pack, open another, new pack from files, better heights, sources |
| Views | Keep this view, and the named views of T129. They leave the button under the map controls, so that they stand in one place |

The icon of Drawings is a list, not the pencil of the Draw tool, because the strip and the rail can stand side by side.

## 2. The strip and the panel

- A press on an icon opens its panel. A press on the icon of the open panel, the cross in its header, or a drag of its edge to the strip closes it.
- The edge is dragged between 280 px and half of the window, and starts at 320 px. The arrow keys move it when it has the focus, and a double press puts it back.
- Opening, closing and widening leave the ground where it is on the screen: the map changes its size, not its place.
- The open panel, its width and the folded groups are settings. They belong to the person and not to the project.
- In a window up to 1100 px wide the panel opens at 280 px; the application's own window is at least 1280 px. The strip, the rail and every row work by touch, with targets of at least 44 px.
- The strip is a toolbar for a screen reader, with the icon of the open panel pressed; closing a panel gives the focus back to its icon.

## 3. Groups

- A group has an id, a name, an order, and whether it is hidden and locked. Drawings and kept lines or views name their group by id. All of it is in the project file, changed only by commands, so undo takes back every step.
- A drawing that is brought in stands in no group. A project from before this part (version 1 of its drawings) opens with a group for each name that its drawings had.
- Groups have one level. What has no group stands under "Not in a group", which is always last and cannot be renamed or removed.
- Hiding a group leaves the choice of each member as it was, and showing it again brings back what was shown before. The same holds for a group of layers, which has a switch like its layers.
- Removing a group asks nothing, because undo brings it back. Its menu offers both: remove with its drawings, or take apart and keep them.
- With a group chosen, a new drawing goes into it, and the panel says so.

## 4. Rows and the chosen one

- A row shows the look of the drawing, its name, one figure, an eye and a menu. A lock shows only when it is on.
- A press chooses it and moves the map there if it is out of sight. Choosing on the map opens its group and brings its row into view; it does not open a closed panel.
- One menu, by its button, a right click or a long press: show on the map, rename, show only this, move to a group, duplicate, lock, remove. On the map the menu of a drawing has hide, show only this, duplicate, lock and remove too.
- "Show only this" is not saved. A line above the list says that the rest is hidden, with the way back.
- Rows and groups are dragged to a place or into a group. "Move to a group" does the same without a drag, for touch and keyboard.
- Below the list stands the chosen one: name, look and type, meaning, figures, heights, what is seen, points, remove. It takes at most half of the panel in a low window, scrolls, folds, and can be dragged taller.
- With several chosen, that place holds what suits all of them: make a group, move, hide, look, lock, remove.
- The list draws only the rows in sight, so that a project with 1,000 drawings scrolls as one with ten.

## 5. The tactical part

With the switch on, the Drawings panel has a section "Plan" above "My drawings", with groups of the same kind for each course of action and for the opposing force as known. Each later list of the map part gets a tab; forces and events stay in the right column, as approved.

## 6. In the code

- `widgets/side-panel` takes the place of `widgets/layers-panel`: the strip, the open panel, its width.
- `shared/ui` gets the grouped list. `features/measure` and `features/terrain-tools` each give it rows, and neither imports the other.
- Groups are in `entities/map-project`, their schema in `@miltiadis/domain`.
- What a hidden group hides is worked out where drawings are painted (`follow-drawings.ts`), so that pictures, print and the studio leave out the same.

## 7. Tests

Eight were allowed and six are written, at the lowest level that can show it: groups through save, open and undo; a project of the first version with the names of its groups; drawings and kept lines acted on together; a hidden or locked group and its members; the width and the closed panel kept; the rows in sight and where a drop goes. The groups of layers are in the test of the layer store, find is in the journey of the drawings, and so are steps by mouse and touch.
