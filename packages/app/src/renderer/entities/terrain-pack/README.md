# entities/terrain-pack

The terrain pack as the window knows it: which pack is open, and the card of a pack of the library
(M1 plan 2.3, 8).

## Public interface
- `createPackStore()`: the state of the open pack (`PackState`, changed by `PackEvent`s); `usePackState`
  reads it in a component.
- `PackCard`: the facts of one pack (extent, grid zone, finest cell, vertical datum, licence, size) and the
  word for the state of its row. Its texts are the namespace `terrain-pack`.
- `datumName`: the name of a vertical datum for a person.

## Must not import
`features`, `widgets`, `pages`, `app`; MapLibre or `pmtiles`. Opening and closing a pack is
`features/open-pack`; the channels are `shared/api`.
