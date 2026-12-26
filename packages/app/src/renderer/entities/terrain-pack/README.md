# entities/terrain-pack

The terrain pack as the window knows it: which pack is open, and the card of a pack of the library
(M1 plan 2.3, 8).

## Public interface
- `createPackStore()`: the state of the open pack (`PackState`, changed by `PackEvent`s), with whether its
  files stopped answering (`isUnreadable`) the packs drawn round it (`beside`) and the overview under them (`overview`); `usePackState` gives the word for the state of a row.
- `PackCard`: the facts of one pack (extent, grid zone, finest cell, vertical datum, licence, size) and the
  word for the state of its row. Its texts are the namespace `terrain-pack`.
- `isOnMap`, `creditsOf`: whether a place lies on any pack that is drawn, and the credits of all of them.
- `frameRing`, `gridRing`: the edge of a pack, and of a rectangle of its grid, as a ring on the map.
- `datumName`: the name of a vertical datum for a person.

## Must not import
`features`, `widgets`, `pages`, `app`; MapLibre or `pmtiles`. Opening and closing a pack is
`features/open-pack`; the channels are `shared/api`.
