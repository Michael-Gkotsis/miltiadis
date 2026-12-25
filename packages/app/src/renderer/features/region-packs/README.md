# features/region-packs

The packs of the library as one map round the open pack: opened when the view comes near, closed when it
leaves (M16 plan T03).

## Public interface

`followRegion({ api, packs, map })` gives a `Region`: `store`, the packs of the library that can be drawn,
and `failed(mountId)`, which takes one off whose files stopped answering, until the library changes.

- A pack is opened within half a screen of the view and closed beyond a whole one, at most `MOST_BESIDE` at
  a time and none further out than their archives reach (`model/near-packs.ts`).
- Where packs overlap, the open one counts first, then the one with the finer heights, then the later one.
  One that lies wholly under another is not opened.
- Main keeps a pack that is opened beside out of the recent packs. Calculations see the open pack only.

It tells the store of `entities/terrain-pack` (`beside`); `app/map-host/show-pack.ts` gives that to the map.

## Must not import

`widgets`, `pages`, `app`, other features; MapLibre or `pmtiles`.
