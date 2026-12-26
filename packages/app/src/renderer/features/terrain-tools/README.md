# features/terrain-tools

What the open pack's heights say, on the map (M2 plan 8): a sight line from A to B, the height profile
along a line, what can be seen from a place (viewshed), and slopes.

- `model/tool-points.ts`: a pure transition function over taps and drags: which places a tool has.
- `model/terrain-tools.ts`: one store for each map. It asks the terrain service (`shared/worker-client`)
  when a place or a setting changes, one question at a time and always the newest, and puts what can be
  seen on the map as rasters (`shared/map-adapter`, `analysis`).
- `model/answers.ts`: the questions to the terrain service and their answers as a section or as rasters.
- `model/kept.ts`: lines and views that were kept on the map with a label and names. An open one is the one
  the tools work on; a closed one keeps its own heights and is worked out anew when the pack or the way of
  reckoning changes. The rasters of closed views are copies (at most 256 MiB, then the oldest is left off the map)
  and leave dead ground out, so that several can be read together.
- `model/kept-part.ts`, `model/keep-in-project.ts`: what is kept as the part `terrain.json` of the project: what was
  asked is saved and can be undone, with a short form of the last answer and the pack that gave it.
- `model/drawn-lines.ts`, `lib/path.ts`: the heights along every distance that was drawn by measuring, all
  its legs and branches, straight, curved or along roads. Stations stand one cell of the heights apart (at
  most 8,000 on a line). The steepest part is the steepest stretch of 100 m; climb and descent are said
  rounded, because the errors of the heights add up along a line, and not at all where heights are missing.
- `model/area-figures.ts`, `lib/area-cells.ts`, `ui/drawn-figures.tsx`: what the ground under a drawing is like, in the
  drawing's card: lowest, highest and mean height, shares of the slope classes and of the kinds of ground. An area is
  read cell by cell, in coarser cells when it is large (at most 20,000), and the card says how large they are. A line
  has its climb and steepest part from `model/drawn-lines.ts`. A profile or a viewshed starts from the same card.
- `model/seen-from.ts`, `lib/seen-runs.ts`, `lib/seen-overlay.ts`, `ui/seen-from-card.tsx`: "Seen from…" on a drawn
  line: which of its stations a place sees, as lengths, in the heights along the line and on the map. The
  stations are asked in one question (`sightsFrom` of the terrain service).
- `model/overview.ts`, `lib/seen-steps.ts`, `ui/overview-card.tsx`, `ui/along-controls.tsx`: what several kept views
  see together, and what is seen along a drawn line: from one place, which a slider moves (the view of the
  tools), or from the whole line, looked from at most 32 places at even steps. The classes say from how many
  places a cell is seen for certain (ADR-0081). `model/eye-on-line.ts` keeps the eye on the line while it is moved. `model/areas.ts` holds both for a map.
- `model/slope-layer.ts`, `model/slope-tiles.ts`: the slope tiles in view, at the level whose cells are
  about as large as a pixel. They are there while the switch is on, or while the video in the studio has a step
  of theirs; `hold(views)` keeps the ground of many views on the map at once, in cells of one size. The edges between classes are smooth unless "Exact cells" is on
  (`analysis.exactCells`); the figures and the slope under the pointer are always those of the cells.
- `model/analysis-settings.ts`: heights of eye and target, range, dead ground (`analysis.*` settings).
- `lib/looks.ts`: the colours and patterns of the classes; `lib/section.ts`, `lib/paint-section.ts`: the
  chart along a line.
- `ui/use-section-view.ts`, `ui/section-view.tsx`, `ui/section-buttons.tsx`: what both cards show of a section.
  Its slopes in the classes of the slope layer, thicker where steeper, with the length of each class; a part
  of it with its own figures (by the mouse, by its two ends, or by keys on them); the kinds of ground as a
  strip; a view in true scale; the table. The part, the steepest stretch and the place that is read are
  marked on the map as well (`lib/section-overlay.ts`). Slopes start switched off on a sight line, where red
  says what is in the way.
- `lib/section-picture.ts`, `lib/section-csv.ts`: the chart as a PNG with its figures and the pack's credits, and every
  station as CSV. The page hands bytes and a name to main (`export:saveFile`); main asks where to save.
- `lib/edge.ts`, `ui/edge-notice.tsx`: a view that reaches over the edge of the open pack says which sides are cut off
  and how much is missing, and the rest of its circle is dashed on the map (M16 plan). A place off the pack has no
  answer; the card then shows what `wayOn` offers, and `terrainToolsOf(…).carryOver(open)` asks the same question of
  the pack that is opened.
- `ui/use-direction.ts`: the bearing from A to B, from the chosen north, and the angle up or down to the target.
- `model/things-on-map.ts`, `model/follow-tools.ts`, `lib/overlay.ts`, `lib/pieces.ts`: what the tools draw: the lines, the
  places and what is kept, on raised ground also in the air (`lib/air.ts`). `app/` starts it once for a map, so it
  is there on every page. While the studio shows a video, only what is kept and has a step is drawn, as far as the
  moment says: a line up to a part of its length, the colours of a view by their share. `toolsAt(…)` gives the same for
  one frame of a file, `profileBesideAt(…)` the profile that stands beside the map, and `thingsKept(…)` the list for
  the studio.
- `model/turned.ts`: what the steps of a video change of a kept one: its strength, the height of the target of a view,
  and the place that a line turns to, with the answer for each place on the way.
- `lib/names.ts`, `lib/under.ts`: what kept ones are called, and which is under the pointer.
- `lib/sources.ts`: what the heights rest on, for the line in both cards that names their sources and error.
- The kind of ground along a line is asked of `entities/ground`; what heights count from where they are read is
  `entities/height-origin`.
- `model/folds.ts`, `ui/card-header.tsx`: the cards fold to one line. On a screen under 1,600 by 900 pixels the card
  that opens folds the others.
- `ui/`: the buttons, the places for the keyboard (`place-handles.tsx`), the cards, the switch of the
  slopes. An end of a line moves by a drag, or by a tap on it and a tap on its new place.

`terrainToolsOf(…).pick(answer)` asks for one place, on the map or a kept one, for such a question; `Esc` or another
tool calls it off (`model/picking.ts`).

Keys: `W` sight line, `P` profile, `S` viewshed; `Enter` puts a place at the centre of the map; `Esc` lets
go of what was made, then of the tool. `Tab` reaches the places on the map: arrows move the one that has
the focus by a cell of the heights, `Shift` by ten, and `Enter` picks it up. What a tool made stays on the map until its card is closed, or
for good with "Keep on map"; a tap on a kept one opens its card again, and with no tool in use a drag moves
its places. Kept ones are saved with the project. Another pack takes away what is not kept, unless the way on led there; heights that are added to the pack or removed have it worked out anew.

A class is told by a pattern as well as by its colour. "Uncertain" is a gap within half the vertical
error that the pack states (ADR-0064).

A place of the pack is found by its name (`lib/place-search.ts`: without accents, in Greek or Latin letters; the
names are read from the map tiles at the first search, `model/pack-places.ts`). How strongly slopes and viewsheds are drawn is the
setting `map.strengths`; `features/toggle-layers` puts it on the map.

## Public interface

`TerrainInput` (the input of the map, always there), `TerrainTiles` and `useTerrainFace` (for the card Measure), `PlaceHandles`, `SectionCard`, `ViewCard`, `PathCard`, `useKeptRows` (`{ map, terrain, api }`), `createKeptArranging(document)`, `SlopeSwitch({ map, terrain })`,
`OverviewCard` and `SeenFromCard`, `terrainToolsOf(map, terrain, settings)`, `drawnLinesOf(terrain)` with `risesOf(answers)`, and
`useTerrainMenu(props, at, line, say)`: the items for a drawn line and for a place.
`KEPT_PART`, `keepInProject(tools, terrain, project, packOnMap)` and `keepQuestions(areas, tools, drawn, project)`: what is
kept, and what is asked of several places or of a drawn line (`areasOf`), as a part of the project.
`followTools(map, terrain, settings, i18n)` paints the tools on the map, or what a video shows of them;
`toolsAt(...)` gives the same for one moment of a picture, `profileBesideAt(...)` the kept profile that stands beside it, and `thingsKept(tools, i18n)` lists what can have steps.
In a video a kept line runs from its first place to the other, and a visible area spreads out from its eye.
`DrawnFigures({ map, terrain, api, drawing })`: what the ground under one drawing is like.

## Must not import

`widgets`, `pages`, `app`, another feature; MapLibre; run-time code of `@miltiadis/terrain`.
