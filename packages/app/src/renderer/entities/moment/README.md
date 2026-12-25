# entities/moment

What of the map is there at one moment of a video (M2 plan 1.11, T105; ADR-0080). An entity, because the
studio makes it and every tool with things on the map paints by it.

## Public interface
- `momentOf(video, atMs, placeOn)`: how much of each thing is there, which changes have begun, and the view;
  `placeOn` gives the places of a drawn line that the view follows.
- `shownOf(moment, thing)`: what it says of one thing; all of it where no step is of the thing.
- `isSameOnMap(a, b)`: whether nothing but the view differs.
- `viewBetween(a, b, share)`: a view on the way from one to another; flat ground rises evenly to the heights of
  a raised view.
- `momentOnMapOf(map)`: where the studio says which moment the map of the window shows; `null` for none.

## Invariants
- A moment depends on the video and the time alone. Proved by `features/studio/model/videos.test.ts`.

## Must not import
`features`, `widgets`, `pages`, `app`; MapLibre. What a share looks like belongs to the tool that draws the
thing.
