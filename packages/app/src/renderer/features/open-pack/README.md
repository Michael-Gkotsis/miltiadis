# features/open-pack

Opening a terrain pack: the dialog with the library, the section that says which pack is open, and the
reopening of the last pack at start (M1 plan 2.3, 2.5, 8).

## Public interface
`OpenPack`: the section of the open pack with its dialog ("Open terrain pack": the number of packs and a
search in their names, without regard to accents or capitals; recent packs, all packs,
those that could not be read; add a library folder, open one pack folder). The pack used last is kept in
the setting `library.lastPack` and opened again at the next start. Its texts are the namespace `open-pack`.

`openPackOf(api, packs)`: the one model behind it. The message over the map about a pack whose files
stopped answering (`app/notices`) calls its `reopen` and `show`.

It asks `packs` and `library` of `shared/api` and tells the store of `entities/terrain-pack`. It sends ids
of catalogue items, never a path: main's own dialog chooses folders.

## Must not import
`widgets`, `pages`, `app`; MapLibre or `pmtiles`. Where the section stands is `widgets/layers-panel`.
