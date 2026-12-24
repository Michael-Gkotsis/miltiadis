# widgets/map-canvas

The map region of a workspace and what stands on it (M1 plan 8).

## Public interface
`MapCanvas({ map, settings })`: the region that holds the one canvas; it carries the view as `data-lon-e7`,
`data-lat-e7` and `data-zoom-milli`, and keeps the grid of the coordinate reference system on the map
(`model/`, a chunk of its own). `ToolRail`, `MapControls` (zoom, whole map, north, tilt, and the
help with every shortcut) and `ScaleBar`, each given
`MapPartProps` and placed by `pages/plan`. `ToolRail` is the measure tools
(`features/measure`) and the menu of a place (right click, long press, context-menu key): first what
can be done to the drawing there (`useMeasureMenu`: add or start a leg, move the chosen point, edit,
label, remove), then "Copy
MGRS" (in the words of the chosen system, disabled with the reason where it has no reference),
"Measure from here", "Range rings here" and "Centre here". What was copied is said in a short notice
at the top of the map. Texts: namespace `map-canvas`.

## Must not import
`pages`, `app`, another widget; MapLibre (`shared/map-adapter` is its door).
