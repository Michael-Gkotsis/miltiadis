# shared/map-adapter

The one door to MapLibre and `pmtiles` (M0 plan 7.8; M1 plan 3.4, 3.5, 7.2, 7.3): the one canvas, the
style of the mounted terrain packs and the `pmtiles://` protocol, which reads ranges of the pack's
archives from `app://bundle/~pack/`. The application makes no network request: the style names no
glyphs, sprite or server, and MapLibre draws the names from the bundled Inter.

## Public interface

`createMapAdapter({ workerUrl, look })` gives a `MapAdapter` (`index.ts`): `mount`, `onFirstFrame`,
`onFrame` (the intervals of a movement, `frame-probe.ts`; a gap over 100 ms is a pause, except
between `holdMotion` and its release, where a scripted camera or animation never pauses and every
interval counts), `frameCount`, `repaint`,
`onMoveEnd` (given the `ViewState`), `onPackReadFailure` (the first read of a shown pack that fails, with its
mount, once for each opening; not an aborted read, nor one of a pack that was taken off), `setLabel`, `panBy`, `getCenterE7`, `getZoomMilli`,
`setBasePack`, `setGroupVisible`, `destroy`, and two parts of its own: `camera` (`camera.ts`; a
`jumpTo` that is `isUnderWay` ends no movement, so `onMoveEnd` is not called) and
`pointer` (`pointer.ts`: gestures with their places on the ground, the latest position, at most one
call a frame when it or the view changed, and the `draw` mode in which a one-pointer drag does not
pan). `live` (`live.ts`) is a canvas over the map for what changes while a drag is live (`preview` is a second one, for the sheet that is being placed),
`createGeoJsonOverlay(id, group, layers)` (`style/overlay.ts`) draws data that every later style has
again; its layers can be a function of the colours of the map, and then they follow the look. `palette` gives
those colours, `setLook` draws the map in others (ADR-0084), and `onLook` is for who writes colours into its
data or paints on `live`. A point path keeps the colours it was added with. `focus` gives the canvas the keyboard. `app/map-host` makes it; load it with a dynamic import,
so that MapLibre stays a chunk of its own.

On the canvas: drag, a drag of the middle button or with `Space` held (also while drawing) and arrows pan; wheel, pinch, double click, `+` and `-` zoom; right drag,
two-finger twist and `Shift` with a left or right arrow rotate; `Ctrl` drag (not in draw mode), two fingers dragged up or
down and `Shift` with an up or down arrow tilt, to 60 degrees, and to 80 in 3D.

**Names over lines.** On every map, flat, raised, printed or in a video, names lie over every line
and area (`inOrder` in `style/build-style.ts`): the pack, the grid and the drawings, then the names of the pack
and the grid, then the points, markers and words of the drawings. A point stays on top because it says exactly
where something is, and a name could hide it whole. Where drawings are written as shapes (`drawShapes`, for paper
and SVG), the names are a clear picture between them. What is just being drawn is on `live`, over everything, until
it is let go of.

## Several packs as one map

`setBasePack(pack, beside, overview)` draws the packs `beside` round the open one, and the `overview` under and
between them. What is read for work (`pmtiles://packs/...`) never comes from the overview. All share one set of sources, so what
the map keeps follows the screen and not the number of packs
([measurement](../../../../../../docs/performance/neighbouring-packs.md)). A source asks for
`pmtiles://map/<layer>/{z}/{x}/{y}`, and `pmtiles/pack-ground.ts` says which pack has which part of that tile:
the first in the order given whose frame holds the ground, for every layer alike.

- `setSheets(sheets)` lays map sheets over the packs. Each names the mount of its pack, is a source of its own
  (`pmtiles://sheet/<key>/{z}/{x}/{y}`) and is drawn while that pack is on the map.
- A tile that lies in one pack passes through as it is. One that a frame edge crosses is put together by
  `tile-join.worker.ts` with `@miltiadis/domain/tiles`: lines and areas are cut at the edge, pictures and
  heights taken by the pixel. A pack whose archive is coarser than its neighbour's is enlarged for that tile.
- `frame-ground.ts` has the ground of a frame as convex strips, since its sides are curved on the map.
- When the packs change, `fit-sources.ts` alters the sources in place and only the tiles over changed ground
  are read again. Working in another pack that is on the map already changes no style and moves no view,
  unless that pack is out of view.

## 3D

`relief` (`relief/relief.ts`) is the state of it: `set(times)` raises the ground of a pack with an elevation archive to its heights, 1 to 3 times; `null`
lays it flat (ADR-0073). The same style is drawn, with a source of the ground and a sky of the colour of the
workspace. What differs:

- **Which heights.** The archive `surface` (ground with trees and buildings) when the pack has it, else `elevation`
  (`raised` in `pmtiles/pack-ground.ts`; ADR-0089). `relief` is made of it: with estimated woods, and from zoom 13 on without
  the measured buildings that are bodies (ADR-0100). Added heights lie over either. The hillshade is always that of `elevation`.
- **On the ground.** MapLibre paints lines, fills and the rasters of the analysis into textures, one for each
  tile of the ground and each run of such layers. `build-style.ts` therefore makes two runs, the pack with the
  grid and the other overlays, with an empty layer between them (`DIVIDER_LAYER`), and puts what stands upright
  (names, points) after both; an overlay without a feature sleeps. A new overlay needs nothing more.
- **Words along lines.** Road names and the heights of contours stand up to the reader when the map is tilted,
  flat or raised. Painted on the ground they would be squashed at a low angle. From straight above it makes no
  difference.
- **Spare textures.** `relief/spare-ground.ts` has four textures of the ground ready whenever the map rests, so
  that the next turn of the wheel need not make new ones.
- **Sharp from a low angle.** `relief/sharp-ground.ts` tries whether the graphics card filters along the ground,
  and wraps `acquireRTT` of MapLibre's painter where it does not. Look at it at every update of MapLibre.
- **In the air.** `air` (`relief/air-layer.ts`) draws lines with a height, faint where a hill hides them.
- **Buildings and trees.** `relief.setObjects(isShown)` shows them on raised ground or leaves the ground bare: a
  measured surface and woods raise the ground itself, estimated buildings stand on it as blocks (`style/fragments/blocks.ts`),
  and measured ones with an outline as bodies (`relief/roof-layer.ts`). `relief/roof-tiles.ts` puts bodies only on ground
  that is without them, so look at it at every update of MapLibre.
  `blockAt` says which block is at a place in the window.
- **Added heights.** `relief.setHeights` gives the ground the better heights that lie over the pack:
  `relief/ground-tiles.ts` writes them into the tiles of the archive and goes deeper than it does.
  `app/map-host/show-heights.ts` calls it. Contours and hillshade stay those of the pack (ADR-0068).
- **The pose.** `camera.pose()` and `jumpTo` take and give the relief with the view, in one `CameraPose`: what
  keeps a view (saved views, printing, pictures) keeps that type.
- **Places.** `camera.project` and `projectPath` follow the hills and give nothing for a place behind the
  camera.

## Detail follows the screen

MapLibre draws and loads what is on the screen. `tile-memory.ts` adds the rest (shared decisions 2.17): at
most 64 tiles out of view for each source, whatever the size of the window; the coarse ones are given up
last, so that they fill in for a tile that is still loading; the bytes of the tiles just outside the view,
or where it moves to, are read before the map asks for them (`pmtiles/read-ahead.ts`, at most 8 MiB in
`pmtiles/tile-shelf.ts`); 20 s after the window is hidden, all of this is given back. Calculations never read
the map: the terrain service has the heights of the pack.

## Layer groups

A layer belongs to the group that `inGroup` (`style/group.ts`) writes on it. The groups and their
order, from the bottom, are `LAYER_GROUP_IDS` of `@miltiadis/domain`. In a pack with a photo, buildings and
the photo lie over the shading, under the contours:

| Group                    | Layers                                                                   | Archive     |
| ------------------------ | ------------------------------------------------------------------------ | ----------- |
| `imagery`                | the picture, when the pack has one                                       | `imagery`   |
| `landcover`              | land cover by `class`                                                    | `basemap`   |
| `water`                  | water areas, streams, intermittent streams                               | `basemap`   |
| `hillshade`              | hillshade, sun from 315°                                                 | `elevation` |
| `contours`               | `contour_5`, `contour_25`, `contour_100` and the heights of the last two | `contours`  |
| `roads`                  | tracks and paths, casing, bridges, carriageway                           | `basemap`   |
| `buildings`              | buildings                                                                | `basemap`   |
| `labels`                 | road names and places, `name_el` in Greek                                | `basemap`   |
| `mgrs-grid`              | the grid lines and their values (`widgets/map-canvas`)                   | GeoJSON     |
| `measure`, `range-rings` | the overlays of `features/measure`                                       | GeoJSON     |
| `analysis`               | the line and the places of `features/terrain-tools`                      | GeoJSON     |

`background` and the cover of the ground outside the pack's frame belong to no group. The cover lies
under the labels: the elevation is 0 m outside the frame, and the cover hides the slope that
hillshade would draw along its edge.

## Adding an overlay

`createGeoJsonOverlay` makes one: a GeoJSON source and layers of one group, which lie at the place
that the group has in `LAYER_GROUP_IDS` (above `labels` for the groups of overlays) and which
`setGroupVisible` shows and hides. The adapter keeps the data and puts it into every new style, since
`setStyle` drops what was only added to the map. Text is drawn in the one font of the map. Colours and type sizes come from the design tokens.

## Rasters of the terrain analysis

`analysis` (`analysis/`) draws what the terrain service worked out: `upsert(raster)` puts one on the map
or replaces the one of its `id`, `remove(id)` takes it away, `setStyle(kind, style)` says how each class
looks. All lie in one custom layer under the contours. A raster is a view of shared memory: it is held
until its `release` is called, which the adapter does when the raster is replaced or removed. The one before
stays on the map until the next is sent, 16 MB a frame. Classes of a viewshed are worked out on the graphics
card from the target height that a cell needs, so that another target height sends nothing. `setSmooth`
draws the edges between classes smooth or as the cells are; a raster with a `margin` holds cells of its
neighbours, so that the edges run on from one to the next. `setShares` says how much of each raster a video
shows: its opacity, and how far one with an `eye` has spread from it.

## Pictures of the map

`createPictureMap({ widthPx, heightPx, pixelRatio })` (`picture-map.ts`) makes a second, hidden map of a
fixed size with what is on the first one now: pack, groups shown, overlays and rasters. `draw(pose)` waits
until every tile, name and raster is in and gives the frame as a canvas, or rejects; `setData` changes an
overlay there alone. `hasGround: false` leaves the drawings on a clear ground, `without` leaves out layers
by id, and `grow` makes lines and letters larger for a view closer than its scale (`style/grown.ts`). It
shares the `pmtiles://` protocol and the worker with the first map; `destroy` it after the last picture, which also empties the canvas that `draw` gave. A
size above what the graphics card draws is refused before anything is made.

For a video, `setData`, `setShares` (analysis rasters), `setGroupShares` (layer groups and the map sheets, `style/group-shares.ts`)
and `setAir` (lines in the air) say what this map alone shows from the next `draw` on. A pose with
`isHeightHeld` keeps the middle of the view at `centerHeightM`, so that a flight over hills does not go up and
down with them.

`drawShapes(pose, prefix)` gives the same view in two parts for SVG: the ground as a picture, with the rasters
and without names, and over it all overlays as SVG nodes (`shapes/`), with the names as a clear picture among them. It asks MapLibre what it drew and with which values, so the
shapes look as on the map, and a label that gave way is left out there too. Only for a view from straight above. A label
repeated along a line may stand elsewhere on the line than on the map.

## Point paths

`addPointPath(kind, { origin, capacity })` draws moving points over everything, by `geojson` (path A:
one source and symbol layer, one `updateData` diff at a time) or `instanced` (path B: one custom
layer, one instanced draw call), behind one `PointPath` (`points/point-path.ts`); the choice between
them is made at M3 (M1 plan 4.12, PA-7; figures in `docs/performance/r1000-M1.md`). Both take the same
ticks: the buffer of [point-instance-buffer.md](../../../../../../docs/formats/point-instance-buffer.md),
which `instanceWriter(frame, rect)` writes from grid millimetres of a pack's frame. Both keep their
points through `setStyle` and a lost WebGL context (`points/point-paths.ts`).

## Must not import

`entities`, `features`, `widgets`, `pages`, `app`, React.
