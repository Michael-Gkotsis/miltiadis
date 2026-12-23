# widgets/map-canvas

The map region of a workspace and what stands on it (M1 plan 8).

## Public interface
`MapCanvas({ map })`: the region that holds the one canvas; it carries the view as `data-lon-e7`,
`data-lat-e7` and `data-zoom-milli`. `ToolRail` (M01-T20), `MapControls` and `ScaleBar` (M01-T21),
each given `MapPartProps` and placed by `pages/plan`; they draw nothing yet.

## Must not import
`pages`, `app`, another widget; MapLibre (`shared/map-adapter` is its door).
