# The bar at the top: every function under a word

Written 26 December 2026. Binding on M2 to M14 for where functions stand in the window. Where it and an earlier plan differ, this page wins. It replaces sections 1 and 2 of [left-panel.md](left-panel.md); the groups and rows of that page stay as they are.

**The owner's words, 26 December 2026, 11:46 UTC.** The interface "in the style of design/drawing app": "all the functionalities will be sorted in different categories and go at a common bar at the top of the screen". From pictures on a card he chose words that open cards, and that it is built inside M2, before its review (12:57 UTC).

## 1. Where everything stands

| Place | What stands there |
|---|---|
| Bar at the top, 48 px | Mark, Lists, the six words, the tool in hand; at its right end the project's name, whether it is saved, undo, redo, find, guide |
| Card under a word | Everything of that category |
| Panel at the left, closed or open | The lists: Drawings, Layers, Pack, Views, as tabs |
| Right of the map | What is wanted at any moment: zoom, north, 3D |
| Over the map | The cards of the tool in hand and of results |
| Right column | One thing at a time: guide, versions, later forces and events |
| Status bar | Position, height, ground, scale, system, north |

| Word | Its card |
|---|---|
| Project | Projects, new, name and marking, save to a file, versions, bring drawings in, keys, about; the look and the language |
| Draw | Lines, areas, places and words; the planner's own types; the list of drawings |
| Measure | On the map: select, distance, bearing, area, rings. Terrain: line of sight, profile, viewshed, slopes. Find |
| View | 3D, heights, tilt, whole map; the layers as switches; keep a view; coordinate system and north |
| Map data | Open, make, join packs, better heights; map sheets |
| Export | Print, picture, studio; drawings for other programs |

What begins at a thing on the map stays there and in the card of that thing: seen along a line, seen by several, the heights that count from a place. The strength and the order of layers, and exact slope cells, stay in the list Layers.

## 2. How the bar works

- A press on a word opens its card, a second press closes it. With a card open, the pointer on another word opens that one, and the press that follows keeps it.
- The card closes when something in it was chosen, at a press beside it, by `Esc`, and when a key takes up a tool. Switches leave it open.
- The tool used last stands in the bar beside the words. One press puts it down, one takes it up again, so a tool that is used over and over needs its card once.
- By keys: `Tab` to the words, the arrows go through the words, down into the card, through it, and past its edge to the next word. They only go: in a card no arrow changes a choice, `Space` does. In Project, down stays in its half and sideways goes to the other. `Esc` closes the card wherever the focus is, and leaves the tool in hand; a window, menu or list over the card closes first. A closed card gives the focus back to where it was before; after a press by the pointer that is the map, so that `Space` with a drag moves it.
- For a screen reader the words are a toolbar, a word says whether its card is open, and the card is a region with the name of its word. It is no menu, because it holds switches and choices.
- Every target is at least 44 px. The bar fits 1280 px in Greek; a long name of a tool takes two lines.
- `Ctrl+K` finds everything that a card holds, also what has no key.

## 3. The panel with the lists

- The button Lists, `Ctrl+B`, or a key of a list opens it; the button, the cross, or a drag of its edge to the edge of the window closes it. A closed panel gives the focus to the button.
- It is dragged between 280 px and half of the window, and starts at 320 px. The arrow keys move the edge, and a double press puts it back.
- Opening, closing and widening leave the ground where it is on the screen.
- The open list, the width and the folded groups are settings of the person (`ui.sidePanel`), as before.

## 4. The tactical part

With the switch on, six more words follow, from M3 to M14. Each milestone adds its functions to a card here, and no bar, rail or strip of its own.

| Word | Its card | From |
|---|---|---|
| Forces | Units, opposing force, order of battle, templates, capability tables, labels | M3 |
| Plan | Courses of action, tactical graphics, routes, fire control, decision points, matrix, troop leading, products | M4 to M6 |
| Rehearse | Play, timing, script, notes | M7 |
| Simulate | New run, many runs, umpire, red cell, whose picture, assumptions | M9 to M13 |
| Review | Runs, bookmarks, branches, notes, outcomes, comparison | M12, M13 |
| Library | Tactics, recording, tags | M14 |

- Twelve words do not fit beside a tool and a project's name in Greek at 1280 px. M3 draws how the last words fold, and shows it to the owner first.
- The switch itself stands at the right end of the bar ([map-projects.md](map-projects.md)).
- The section "Plan" stands above "My drawings" in the list Drawings; forces and events stay in the right column.
- Where M3 to M14 name a tool rail, a palette at the left or an entry of the top bar, the card of its word takes that place. Lists stay lists.

## 5. In the code

- `shared/ui/word-bar`: the words, the card and its tiles and rows. It knows no function of the application.
- `shared/lib/open-card.ts`: which card is open, one value of the window, so that keys, the guide and tools open and close cards without knowing the bar.
- `widgets/top-bar`: which function stands under which word. Features give tiles, rows or commands; none imports the bar.
- A row or a tile does what its command does (`useCommandOf`). A command may have no key (`shortcuts.ts`).
- `widgets/map-canvas` keeps what the tool in hand needs over the map (`MapTools`); `widgets/side-panel` keeps the lists.
- **A new function:** offer a command, add its tile or row to a card, name it in the guide.
