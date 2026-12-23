# widgets/map-canvas

The map region of a workspace and what stands on it (M1 plan 8).

## Public interface
`MapCanvas({ map })`: the region that holds the one canvas; it carries the view as `data-lon-e7`,
`data-lat-e7` and `data-zoom-milli`. `ToolRail`, `MapControls` and `ScaleBar` (M01-T21), each given
`MapPartProps` and placed by `pages/plan`; the last two draw nothing yet. `ToolRail` also holds the
menu of a place (right click, long press, context-menu key): "Copy MGRS" and "Centre here".

## Must not import
`pages`, `app`, another widget; MapLibre (`shared/map-adapter` is its door).
