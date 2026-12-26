# features/region-packs

The packs of the library as one map round the open pack: opened when the view comes near, closed when it
leaves (M16 plan T03).

## Public interface

`regionOf({ api, packs })` gives the one `Region` of a pack store: `store`, the packs of the library that can
be drawn, those that a person hid (setting `map.packs.hidden`) and the one whose card shows; `follow(map)`,
which draws those near the view; `setHidden` and `choose`; `cover(views)`, which also draws the packs of ground
that a picture, a print or a video shows. Those come before the packs of the window, and it throws
`TooManyPacksError` where its views together need more than are drawn at once; a view that alone shows more has the
nearest of them, as the window has, and `leftOut(view)` names the others. So have views further out than zoom 8,
which take only the places that the closer ones leave. `failed(mountId)` takes a pack off
whose files stopped answering, until the library changes. `join(wish)` asks for packs to be joined; the panel Pack listens
with `onJoin` and opens the dialog of `features/new-pack`.

`RegionList` is the list "On the map" of the panel Pack, with an eye for each pack but the open one.
`RegionOnMap` draws the outlines, all in one overlay (`OUTLINES`, left out of pictures and prints), and the card
of the pack that was tapped: "Work here" and "Zoom to it". Both show nothing while the library has one pack.
`WorkIn` offers, for places off the open pack, the pack that holds them all, or "Join with <pack>" where a view is
cut off or no single pack holds them.
Their texts are the namespace `region-packs`.

- A pack is opened within half a screen of the view and closed beyond a whole one, at most `MOST_BESIDE` at
  a time and none further out than their archives reach (`model/near-packs.ts`).
- Where packs overlap, the open one counts first, then the one with the finer heights, then the later one.
  One that lies wholly under another is not opened.
- One overview lies under them all: the latest that has ground in the view (`overviewFor`). Its eye hides it
  like a pack.
- Main keeps a pack that is opened beside out of the recent packs. Calculations see the open pack only.

It tells the store of `entities/terrain-pack` (`beside`); `app/map-host/show-pack.ts` gives that to the map.

## Must not import

`widgets`, `pages`, `app`, other features; MapLibre or `pmtiles`.
