# widgets/map-canvas

The map region of a workspace and what stands on it (M1 plan 8).

## Public interface

`MapCanvas({ map, settings })`: the region that holds the one canvas; it carries the view as `data-lon-e7`,
`data-lat-e7` and `data-zoom-milli`, and keeps the grid of the coordinate reference system on the map
(`model/`, a chunk of its own). `MapTools`, `MapControls` (zoom, north and 3D; it offers the commands
of the whole map, the tilt and the heights too, whose buttons are in the bar at the top) and `ScaleBar`, each given
`MapPartProps` and placed by `pages/plan`. `MapOverlays` is the list of every shortcut, where a planner changes keys (`ui/shortcuts-help.tsx`,
`ui/own-key.tsx`), the search box (`Ctrl+K`, `ui/find-box.tsx`: a
command, a place or a position) and the short line that says what a key did, or what an
estimated block in 3D is when it is tapped (`ui/said-line.tsx`, `ui/use-tapped-block.ts`). `MapTools` is what the tool in hand
needs over the map (`features/measure`, `features/terrain-tools`; the tools are chosen in `widgets/top-bar`) and the menu of a place (right click, long press, context-menu key): first the
heights of the drawn line there, then what
can be done to the drawing (`useMeasureMenu`: add or start a leg, move the chosen point, edit,
label, remove), then "Copy
MGRS" (in the words of the chosen system, disabled with the reason where it has no reference),
"Measure from here", "Range rings here" and "Centre here". What was copied is said in a short notice
at the top of the map. `use-drawn-heights.ts` hands the drawn distances to `features/terrain-tools` and
their climb and descent back to `features/measure`, since the two may not import each other. `TerrainResults`
holds the cards along the foot of the map: those of the terrain tools, and that of a neighbouring pack
(`features/region-packs`), which a tap shows where it hits nothing drawn and no tool has the pointer. A tool's
key that is held only borrows the tool, in either set (`model/borrow-tool.ts`, ADR-0087). Texts: namespace `map-canvas`.

## Must not import

`pages`, `app`, another widget; MapLibre (`shared/map-adapter` is its door).
