# features/measure

Measuring and drawing on the map (M1 plan 4.5 to 4.7, 8; ADR-0074): distance (leg by leg, with branches),
bearing with mils, area, range rings and text; lines, arrows, areas, figures, markers and notes, each with a
look of its own; and the planner's own types with what they mean.

## How it is put together
- `model/drawings.ts` is the way to the drawings and the types, which are a part of the open project
  (`entities/map-project`): one way to change them (`apply`), which changes are one step, and the numbers it
  gives out. The undo is the project's. `model/drawings-part.ts` says how they are saved. Neither knows
  anything of tools, the map or the page.
- `model/exchange.ts` brings drawings in from a KML, GeoJSON or GPX file, after a preview
  (`ui/bring-in-window.tsx`), and sends them out; `lib/exchange.ts` says what another program sees of a
  drawing, and what a shape of another program becomes. A worker reads and writes the files.
- `model/measure-session.ts` holds what a person is doing with it on one map, put together from its parts:
  `drafting.ts` (something new), `pick.ts` (what lies under the pointer), `joining.ts` (where a point goes),
  `selecting.ts`, `holding.ts` (what a drag holds), `editing.ts` (one drawing), `arranging.ts` (whole
  drawings) and `type-keeping.ts`. `desk.ts` is what they share: it writes a change of the drawings and of
  the selection in one step. `tool-machine.ts` is a pure transition function over taps, drags and keys.
- `model/follow-drawings.ts` puts the drawings on the map as GeoJSON overlays of the groups `measure` and
  `range-rings`. It needs no tool bar; `widgets/map-canvas` starts it.
- `lib/drawn-look.ts`: `lookOf(drawing, palette)` gives colours, widths, dashes and fill as plain data, for
  everything that shows or writes a drawing. `lib/features.ts` turns a drawing into features from it, whole or
  a part of its line (`from`, `share`, `opacity`). `lib/paints.ts` is the one place that names the colours.
- `lib/strip-check.ts`: holds the drawn edge of a corridor or wide arrow against its ground; where they differ, the
  readout shows no area.
- `lib/figures.ts`, `lib/strip.ts` and `lib/marks.ts`: the outlines of figures, of corridors and wide arrows, and arrow heads and ticks as shapes on the
  ground, so that they lie on a slope in 3D as their line does. `lib/changes.ts`: moving, turning, sizing,
  splitting, joining and converting whole drawings.
- `lib/readout.ts` and `lib/compute.ts`: the figures (geodesic length, the grid length when it differs by
  0.5 m or more, the bearing from grid, true or magnetic north) and their words. The grid is that of the
  chosen coordinate reference system, named where it is not that of WGS 84 (`TM87 grid`).
- `config/official-meanings.json`: what the signs mean officially, with the source and its edition. None is
  given yet; a line of that file fills one in, without a change of the code.
- `ui/`: the tiles of the tools for the cards Draw and Measure (`DrawTiles`, `MeasureTiles`, `useToolFace`), the readout chip (in the bottom left corner, off
  the ground being drawn on), the rows of the drawings for a list, the card of the chosen drawing with its editor, and the card "What it means".

Drawings of one list lie over each other in its order, area over area and line over line of the same look;
every line lies over every area, and every label over both, since each is a layer of the map.

## How it is used

`ui/use-drawing-commands.ts` offers what the keys and the search box do with drawings (`docs/design/keys.md`);
`ui/use-input.ts` keeps only the keys of what is being drawn, which come first. `model/clipboard.ts` holds what
was cut or copied, inside the application and across projects.

A drag moves or draws; while a tool is chosen a one-finger or left-button drag does not pan the map
(two fingers, the middle button, `Space` with a drag, the wheel, the right button and the keys still move it). Keys: `V`, `D`, `N`, `A`, `C`, `T`, `Q` (freehand) and `M` (marker) choose a
tool, and `X` opens the card with the drawing tools; `Enter` or a double click finishes, `Backspace` or `Ctrl`+`Z` takes the last point, `Esc` cancels,
`E` starts a leg at the point nearest to the pointer, or at the chosen one, `I` puts a point on the
line under the pointer, and `Delete` removes
what is lit up, else the chosen leg or the shown drawing. A drawing whose layer is off takes none of
these. Who draws
by key puts a point at the centre of the map with `Enter` and finishes with a second one at the same
place, or with `Shift`+`Enter`. Every tap adds a leg to a distance; one drag is a whole one. The menu of
the map (right click, long press) has the same actions first, from `useMeasureMenu`.

A point that is placed or moved within 14 pixels of another (22 by touch) joins it: it takes exactly its
place, and a ring on the map says so before it is let go (`lib/join.ts`). An area ends at its first
corner. Zooming in keeps apart what should not meet, and so does `Alt`, or "No joining".

A distance has a shape: straight, curved (`U`) or along the roads of the pack (`H`, ADR-0058), and a leg of
it can be bent (`K`). `lib/course.ts` says where the line then runs; length, bearings and legs are read from
it, and the drawn points stay as they are. `lib/roads/` finds the way along roads and is loaded when first
used; `model/road-follower.ts` asks it again after a change of the line or of the pack, for the legs that changed. While `Ctrl` is held, or "Fixed angles" is on,
the next point goes to a step of 15 degrees from the north in use (`lib/fixed-angle.ts`); joining a point
comes before that. A label and a text have a `LabelStyle`: size, bold, italic, outline, colour and turn.

`useDistances` hands the finished distances to who asks (`widgets/map-canvas`, for their heights), and
`setRises` takes their climb and descent, which the label and the list then say beside the length.

A drag from a chosen drawing takes along all that are chosen, and `Esc` leaves them where they were; `Ctrl` with a
click, or "Choose several", chooses more than one; `Ctrl`+`D` makes copies.

One drawing can be hidden in the list: it stays there, faded, and takes no press. `Ctrl`+`Z` undoes any change
of the drawings, a removal too, and `Ctrl`+`Y` makes it again. "By numbers" gives the next leg as a bearing, from the north in use, and a length
(`lib/typed-leg.ts`, `ui/numbers-card.tsx`): it starts at the last point and joins nothing. A length reads in
kilometres from ten on.

## Public interface

`MeasureTools({ map, api })`, `useDrawingRows({ map, api, isOnMap })`, `bringDrawing(map, session, id)`, `SeveralLook({ map, api })`, `ChosenDrawing({ map, api, tells })` (`tells` says what other features know of the ground under the chosen drawing, a `DrawnGround`), `MeaningCard({ map, api })`,
`measureSessionOf(map, settings)`, `followDrawings(map, session, settings, i18n, moment)`,
`drawingsAt(session, settings, i18n, moment, metresPerPx)` for one frame of a video (`lib/at-moment.ts`) and for paper,
`drawnThings(session, i18n)` and `placeOnLine(session, id, share)` for the studio (`model/scene.ts`),
`useMeasureMenu(session, at, showOnly)`, `useDistances(session, give)`.

## Must not import

`widgets`, `pages`, `app`, another feature; MapLibre (`shared/map-adapter` is its door).
