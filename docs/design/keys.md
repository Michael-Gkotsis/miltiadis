# Keys and mouse of the whole product

Every key of M1 to M15 in one table, so that no letter is given twice (the owner's request, 24 December 2026). A plan that wants a new key adds it here first, by the rule below ([ADR-0087](../decisions/0087-keys-in-families-that-a-planner-can-change.md)). In the application the one place is `packages/app/src/renderer/shared/lib/keys/shortcuts.ts`. Letters go by their place on the keyboard, so a Greek layout has them too.

The keys are those of a new installation. A planner can change every key that is on a letter, in the list of keys (`?`), except undo, redo and the two of the developer surfaces. So no text or code writes a key down: it asks `useKeyOf`.

## The rule for a new key

| Held | What it does | In the studio |
|---|---|---|
| Nothing | Takes up a tool, or acts on the line in hand | Letters of its own |
| `Shift` | How the map is seen: turn, tilt, layers, views | The same |
| `Ctrl` | The project, files, search and the drawings; with `Shift` too, the wider or opposite act | The same |
| `Alt` | The shape of the chosen drawing | Moves the chosen step in time |

- What is used most lies under the left hand, `Q` to `B`. The other hand holds the mouse.
- Every key has a place in a card of the bar at the top or in a menu too; `Ctrl+K` finds what has no key. In the code such a command stands in the same table with no key.
- What a key changes can be undone. Where the effect may not be seen, a short line says it, also why a key did nothing.
- A large family of tools takes a second letter from a card: `X` for drawings, `G` for tactical graphics. While that card is open its letters come first.
- **Never:** `Alt+Shift` (Windows can change the typed language by it), `Ctrl+Alt` with a letter (AltGr), and `Ctrl+W`, `Ctrl+Q`, `Ctrl+R`, which close or reload elsewhere and stay without use.

## Who gets a key press

The first that applies takes it, and nothing below sees it:

1. A text field, an open menu or a dialog.
2. The list, table, slider or panel that has the focus.
3. What is being drawn, then the chosen tool.
4. The page (the clock of a rehearsal, a run or a replay).
5. The map.

## Letters

| Key | Use | From |
|---|---|---|
| `A` | Area | M1 |
| `B` | Bookmark at the current time | M12 |
| `C` | Range rings (circles) | M1; was `R` |
| `D` | Distance | M1 |
| `E` | Add a leg (extend) | M1; was `L` |
| `F` | Whole map | M1 |
| `G` | Draw a tactical graphic | M4, proposed here; that plan named no key |
| `I` | Adds a point on the line under the pointer (insert) | M2, the owner's request |
| `N` | Bearing (from north) | M1; was `B` |
| `P` | Elevation profile | M2 |
| `R` | Route | M5 |
| `S` | Viewshed | M2 |
| `T` | Text | M1 |
| `V` | Select | M1 |
| `W` | Line of sight, above `S` | M2; was `L` |
| `Y` | Accept the chosen outcome (yes), only in the adjudication panel | M10; was `A` |
| `O` | Override, only in the adjudication panel | M10 |
| `H` | A line along roads | M1 |
| `K` | Bend a line | M1 |
| `U` | A curved line | M1 |
| `Z` | Flat map and 3D (the height axis); `Ctrl+Z` stays undo | M2 |
| `M` | Marker | M2, the drawing standard |
| `Q` | Freehand | M2, the drawing standard |
| `X` | Opens the drawing tools | M2, the drawing standard |
| `J`, `L` | Free | |

After `X`: `L` line, `Q` freehand, `A` arrow, `K` corridor, `P` area, `F` freehand area, `R` rectangle, `C` circle, `E` ellipse, `S` sector, `W` wide arrow, `M` marker, `T` text, `N` note (M2, after the drawing standard).

## `Shift` and a letter: how the map is seen

All of M2, unless the row says otherwise.

| Key | Use |
|---|---|
| `Shift+N`, `Shift+T` | North up, next tilt |
| `Shift+F` | The chosen drawing whole |
| `Shift+Z` | Heights ×1, ×2, ×3 in 3D |
| `Shift+V` | Keeps this view; `1` to `9` go to a kept view |
| `Shift+I`, `H`, `C`, `L`, `S` | Imagery, hillshade, contours, land cover, slopes |
| `Shift+R`, `W`, `B`, `P`, `G` | Roads, water, buildings, place names, grid |
| `Shift+M`, `Shift+O` | Drawings, range rings |
| `Shift+Y`, `Shift+E` | Day, Dark or Night, one after the other; what it means |
| `Shift+J` | Follows the latest event in the inspector (M9; was `W`) |

## `Ctrl`: the project and the drawings

All of M2, unless the row says otherwise.

| Key | Use |
|---|---|
| `Ctrl+S`, `Ctrl+Shift+S` | Saves the project; saves a version |
| `Ctrl+O`, `Ctrl+Shift+O` | Projects; opens a pack |
| `Ctrl+N`, `Ctrl+Shift+N` | New project; new pack |
| `Ctrl+E` | Opens the card Export: a print, a picture, a video, or drawings as a file |
| `Ctrl+I`, `Ctrl+P` | Brings drawings in; prints |
| `Ctrl+K`, `Ctrl+F` | Finds a command, a place or a position |
| `Ctrl+Shift+F` | Finds a drawing |
| `Ctrl+Z`; `Ctrl+Y`, `Ctrl+Shift+Z` | Takes the last point back while drawing, else undoes; redoes (M1; M2 for drawings) |
| `Ctrl+A`, `Ctrl+Shift+A` | Chooses all drawings; lets go |
| `Ctrl+X`, `Ctrl+C`, `Ctrl+V`, `Ctrl+D` | Cuts, copies, pastes at the pointer, duplicates (M3: units too) |
| `Ctrl+Shift+C`, `Ctrl+Shift+V` | Copies the look; uses it |
| `Ctrl+G`, `Ctrl+L`, `Ctrl+J`, `Ctrl+T` | Groups and asks for the name, locks, joins lines, gives a type |
| `Ctrl+H`, `Ctrl+Shift+H`, `Ctrl+Shift+X` | Hides what is chosen; shows everything; shows only what is chosen |
| `Ctrl+[`, `Ctrl+]` | Sends to the back, brings to the front |
| `Ctrl+B`; `Ctrl+1` to `Ctrl+4` | The panel with the lists on and off; Drawings, Layers, Pack, Views |

## `Alt` and a letter: the shape of the chosen drawing

| Key | Use |
|---|---|
| `Alt+L`, `Alt+A`, `Alt+C` | Makes it a line, an area, a corridor |
| `Alt+S`, `Alt+D`, `Alt+F` | Splits it, turns its direction round, fewer points |
| `Alt+T`, `Alt+B`, `Alt+M` | Turns it, resizes it, puts markers along it |

## In the studio

| Key | Use |
|---|---|
| `Space`; `J`, `K`, `L` | Plays and stops; back, stop, on, and faster when pressed again |
| `,` and `.` | Slower and faster |
| Left, right; with `Shift` | One frame; one second |
| `[` and `]`; `Home`, `End` | The edge of a step before or after; start and end |
| Up, down | The thing before or after in the list |
| `Q`, `W` | The chosen step begins at this moment and keeps its end; it ends here |
| `Alt` + left, right; `Alt` + `Page Up`, `Page Down` | Moves the step by a frame; by a second |
| `A`, `S`, `D` | Appears, Changes, Leaves |
| `C`, `V`, `G` | Adds a change at this moment; takes this view; the view follows the line |
| `T`, `N`, `R` | Adds words; adds a thing; repeats |
| `Delete`, `Shift+Delete` | Removes the step; and moves the later ones up |
| `Ctrl+D`; `Ctrl+Shift+C`, `Ctrl+Shift+V` | Duplicates the step; copies how a thing appears, and uses it |
| `Ctrl+E`, `Ctrl+Shift+E` | Saves the video; saves a picture |
| `F`, `+`, `-` | The map or the time line: what has the focus or was used last, else the map |
| `Ctrl` + arrows | Moves the map |

While a bar is dragged, `Alt` keeps it from snapping and `Shift` moves every later step along. `Esc` stops, then lets go; it never leaves the studio.

## Other keys

| Key | Use | From |
|---|---|---|
| `Enter` | Ends a drawing, or adds a point at the cross-hair; in turn mode the next turn, when nothing is being drawn | M1; M9 |
| `Shift+Enter` | Ends a drawing by keyboard | M1 |
| `Ctrl+Enter` | Completes a step; applies and goes on | M6; M10 |
| `Backspace` | Takes the last point back | M1, M4 |
| `Delete` | Removes what is chosen: a drawing, vertex, unit, cell or condition | M1, M3, M4, M11 |
| `Esc` | Cancels | all |
| `Space` | Play and pause; on a button that has the focus it presses the button; held, a drag moves the map | M7, M9, M12; held: M2 |
| `,` and `.` | Slower and faster | M9; was `−` and `+`, which zoom the map |
| `+` and `-` | Zoom | M1 |
| `[` and `]` | Previous and next event | M12 |
| `1` to `8` | Choose an outcome, only in the adjudication panel | M10 |
| `F1` | The guide, open and closed | M2; was the list of shortcuts |
| `?` | List of shortcuts, where a planner changes them | M1 |
| `F5` | Opens the studio, and goes back to the map | M2, the studio |
| `F11` | Full screen | M2 |
| `F2` | Renames or edits what has the focus | M3, M4 |
| Menu key, `Shift+F10` | Menu at the focus | M1 |
| `Alt+1` to `Alt+4` | Whose picture is shown | M9 |
| `Alt` + arrows | Moves a unit or a rule in its list | M3, M11 |
| `Ctrl+Alt+D`, `Ctrl+Alt+P` | Diagnostics, performance overlay | M0 |
| Arrows | Move what has the focus (a point, a handle, a row, the slider), else the map | M1, M2, M3, M4, M5, M7, M12, M15 |
| `Shift` + arrows | Ten times the step for a handle; one source pixel on a map sheet; else turns and tilts the map | M1, M2, M4, M5; M15 |
| `Ctrl` + arrows | Moves the sheet or the map in the georeference workspace | M15 |
| `Page Up`, `Page Down`, `Home`, `End` | One minute, start and end on the time slider | M7, M12 |

## Keys held with the mouse

A tool's key that is held only borrows the tool: once something was drawn, letting go ends it and brings the earlier tool back. A short press keeps the tool, and so does letting go when only the first point is down or a place has just been picked up. A terrain tool that comes back closes the readout of what was drawn; the drawing stays.

| Held | While drawing or moving a point | With Select |
|---|---|---|
| `Ctrl` | Fixed angles, in steps of 15 degrees from north (M1, the owner's request); the map does not turn or tilt | Pressed on a point: moves it at fixed angles (M1). Click adds to the selection (M2 for drawings, M3, M4). Dragging turns and tilts the map (M1) |
| `Alt` | No joining (M1) and no snapping (M4) | |
| `Shift` | Free; kept free for M4 | Drag selects several with a band (M4), so the map's own box zoom on `Shift` and drag goes at M4 |
| Middle button, or `Space` and the left | Moves the map, in every tool | Same |
| Right button | A click opens the menu, a drag turns and tilts the map | Same |
