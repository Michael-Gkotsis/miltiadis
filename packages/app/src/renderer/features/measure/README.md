# features/measure

Measuring on the map (M1 plan 4.5 to 4.7, 8): distance (also leg by leg), bearing with mils, area
and range rings.

- `model/tool-machine.ts`: a pure transition function over taps, drags and keys.
- `model/measure-session.ts`: one store for each map, kept in memory; finished measurements are
  GeoJSON overlays of the groups `measure` and `range-rings`, so a new style has them again.
- `lib/`: the figures (geodesic length, the grid length when it differs by 0.5 m or more, the bearing
  from grid, true or magnetic north), their words and the painting of what is being drawn. The grid is
  that of the chosen coordinate reference system, named where it is not that of WGS 84 (`TM87 grid`),
  so a bearing from grid north agrees with the grid lines on the map.
- `ui/`: the tool rail, the readout chip (in the bottom left corner of the map, off the ground being
  drawn on), the radii card and the list.

A drag moves or draws; while a tool is chosen a one-finger or left-button drag does not pan the map
(two fingers, the middle button, the wheel, the right button and the keys still move it). Keys: `V`, `D`, `B`, `A`, `R` choose a
tool; `Enter` or a double click finishes, `Backspace` or `Ctrl`+`Z` takes the last point, `Esc` cancels,
`L` goes on with the last distance and `Delete` removes the measurement whose readout is open. Who draws
by key puts a point at the centre of the map with `Enter` and finishes with a second one at the same
place, or with `Shift`+`Enter`. Every tap adds a leg to a distance; one drag is a whole one. The menu of
the map (right click, long press) has the same actions first, from `useMeasureMenu`.

## Public interface
`MeasureTools({ map, api })`, `MeasureList({ map, api })`, `measureSessionOf(map, settings)`,
`useMeasureMenu(session, at)`.

## Must not import
`widgets`, `pages`, `app`, another feature; MapLibre (`shared/map-adapter` is its door).
