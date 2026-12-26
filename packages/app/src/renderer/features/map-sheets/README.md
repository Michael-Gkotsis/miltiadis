# features/map-sheets

Map sheets over the terrain pack: maps saved as PDF or picture, placed by a few known points
([what is built](../../../../../../docs/progress/M15-reconcile.md); ADR-0097 to ADR-0099). Main reads, draws and
builds them (`src/main/sheets/`); `@miltiadis/domain/georef` works out their place; the map draws them
(`shared/map-adapter`, `setSheets`).

- `model/map-sheets.ts`: the list of sheets, what the map shows of it, its sources and markings;
  `model/sheets-part.ts`: `sheets.json` of a project. The project is the truth, so every change is undone there.
- `model/placing.ts`: the window "Import map sheet": its two steps and the one job;
  `model/placed-points.ts`: its points and margin, with their own undo.
- `lib/sheet-rows.ts`: which sheet of the pack each entry of the project means; `lib/sheet-layer.ts`: a sheet as
  the map draws it; `lib/sheet-points.ts`: what the points say of the place;
  `lib/points-file.ts`: the points as a file of QGIS, with the grid and the size of the sheet.
- `lib/view-tiles.ts` and `lib/paint-sheet.ts`: the sheet in the window, and over the map while it is placed, on
  the map's `preview` canvas.
- `ui/sheets-group.tsx`: the group in the Layers panel; `ui/sheets-part.tsx`: the group with its windows;
  `ui/sheets-status.tsx`: the topmost sheet in the bar at the foot; `ui/import-window.tsx` and its parts.

The window borrows the one map and gives it back where it stood.

## Must not import
`widgets`, `pages`, `app`, another feature; MapLibre.
