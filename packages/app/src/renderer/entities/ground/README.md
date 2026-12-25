# entities/ground

What the ground of the open pack is, and what its places are called (M2 plan, T38 and T61; ADR-0072).

## Public interface
- `groundOf(map, terrain)`: the kind of ground at places. The map's own data is asked first, because people
  drew it; the land cover, which a satellite saw, fills what it leaves open (the `landcover` layer of a pack).
- `AreaReadout`: the line of the status bar for the place under the pointer: kind of ground, shape of the land
  within 1 km, nearest named place.
- `usePlaceSearch`, `FoundPlaces`: the places of the pack whose name fits a text, and their list. Greek
  without accents finds Greek with accents.
- `useKindWord`: what a kind is called. The texts are the namespace `ground`.

## Must not import
`features`, `widgets`, `pages`, `app`, another entity; MapLibre. Tiles come from `shared/map-adapter`,
heights and land cover from `shared/worker-client`.
