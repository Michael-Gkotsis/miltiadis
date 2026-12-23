# widgets/map-canvas

The map region of a workspace and what stands on it (M1 plan 8).

## Public interface
`MapCanvas({ map })`: the region that holds the one canvas; it carries the view as `data-lon-e7`,
`data-lat-e7` and `data-zoom-milli`, and keeps the MGRS grid on the map (`model/`, a chunk of its own). `ToolRail`, `MapControls` (zoom, north, tilt) and `ScaleBar`, each given
`MapPartProps` and placed by `pages/plan`. `ToolRail` is the measure tools
(`features/measure`) and the menu of a place (right click, long press, context-menu key): "Copy
MGRS", "Measure from here", "Range rings here" and "Centre here". Texts: namespace `map-canvas`.

## Must not import
`pages`, `app`, another widget; MapLibre (`shared/map-adapter` is its door).
