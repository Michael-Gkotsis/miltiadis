# Keys and mouse of the whole product

Every key of M1 to M15 in one table, so that no letter is given twice (the owner's request, 24 December 2026). A plan that wants a new key adds it here first. In the application the one place is `packages/app/src/renderer/shared/lib/shortcuts.ts`. Letters go by their place on the keyboard, so a Greek layout has them too.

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
| `L` | Line of sight | M2 |
| `N` | Bearing (from north) | M1; was `B` |
| `P` | Elevation profile | M2 |
| `R` | Route | M5 |
| `S` | Viewshed | M2 |
| `T` | Text | M1 |
| `V` | Select | M1 |
| `W` | Follow the latest event in the inspector (watch) | M9; was `F` |
| `Y` | Accept the chosen outcome (yes), only in the adjudication panel | M10; was `A` |
| `O` | Override, only in the adjudication panel | M10 |
| `H` | A line along roads | M1 |
| `K` | Bend a line | M1 |
| `U` | A curved line | M1 |
| `Z` | Flat map and 3D (the height axis); `Ctrl+Z` stays undo | M2 |
| `M` | Marker | M2, the drawing standard |
| `Q` | Freehand | M2, the drawing standard |
| `X` | Opens the drawing tools | M2, the drawing standard |
| `J` | Free | |

## Other keys

| Key | Use | From |
|---|---|---|
| `Enter` | Ends a drawing, or adds a point at the cross-hair; in turn mode the next turn, when nothing is being drawn | M1; M9 |
| `Shift+Enter` | Ends a drawing by keyboard | M1 |
| `Ctrl+Enter` | Completes a step; applies and goes on | M6; M10 |
| `Backspace` | Takes the last point back | M1, M4 |
| `Delete` | Removes what is chosen: a drawing, vertex, unit, cell or condition | M1, M3, M4, M11 |
| `Esc` | Cancels | all |
| `Space` | Play and pause; on a button that has the focus it presses the button | M7, M9, M12 |
| `,` and `.` | Slower and faster | M9; was `−` and `+`, which zoom the map |
| `+` and `-` | Zoom | M1 |
| `[` and `]` | Previous and next event | M12 |
| `1` to `8` | Choose an outcome, only in the adjudication panel | M10 |
| `F1`, `?` | List of shortcuts | M1 |
| `F2` | Renames or edits what has the focus | M3, M4 |
| Menu key, `Shift+F10` | Menu at the focus | M1 |
| `Ctrl+Z` | Takes the last point back while drawing, else undoes the last change | M1; M2 for drawings; M3 |
| `Ctrl+Y`, `Ctrl+Shift+Z` | Redoes | M2 for drawings; M3 |
| `Ctrl+D` | Duplicates | M2 for drawings; M3 |
| `Ctrl+S` | Saves the project to its file | M2 |
| `Ctrl+O` | List of projects | M2 |
| `Ctrl+P` | Opens the print window | M2 |
| `Alt+1` to `Alt+4` | Whose picture is shown | M9 |
| `Alt` + arrows | Moves a unit or a rule in its list | M3, M11 |
| `Ctrl+Alt+D`, `Ctrl+Alt+P` | Diagnostics, performance overlay | M0 |
| Arrows | Move what has the focus (a point, a handle, a row, the slider), else the map | M1, M2, M3, M4, M5, M7, M12, M15 |
| `Shift` + arrows | Ten times the step for a handle; one source pixel on a map sheet; else turns and tilts the map | M1, M2, M4, M5; M15 |
| `Ctrl` + arrows | Moves the sheet or the map in the georeference workspace | M15 |
| `Page Up`, `Page Down`, `Home`, `End` | One minute, start and end on the time slider | M7, M12 |

## Keys held with the mouse

| Held | While drawing or moving a point | With Select |
|---|---|---|
| `Ctrl` | Fixed angles, in steps of 15 degrees from north (M1, the owner's request); the map does not turn or tilt | Pressed on a point: moves it at fixed angles (M1). Click adds to the selection (M2 for drawings, M3, M4). Dragging turns and tilts the map (M1) |
| `Alt` | No joining (M1) and no snapping (M4) | |
| `Shift` | Free; kept free for M4 | Drag selects several with a band (M4), so the map's own box zoom on `Shift` and drag goes at M4 |
| Middle button | Moves the map, in every tool | Same |
| Right button | A click opens the menu, a drag turns and tilts the map | Same |
