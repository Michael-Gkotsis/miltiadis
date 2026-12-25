# features/open-pack

Opening a terrain pack: the dialog with the library, the section that says which pack is open, and the
reopening of the last pack at start (M1 plan 2.3, 2.5, 8).

## Public interface

`OpenPack`: the section of the open pack, whose credits and datum stand behind "Sources", with its dialog ("Open terrain pack": the number of packs and a
search in their names, without regard to accents or capitals; recent packs, all packs,
those that could not be read; add a library folder, open one pack folder or one zipped pack; a pack may also be dropped on the window,
as a folder or a zip). While main unpacks a zip the dialog shows how far it is and can cancel it. The pack used last is kept in
the setting `library.lastPack` and opened again at the next start. Its texts are the namespace `open-pack`.

`openPackOf(api, packs)`: the one model behind it. The message over the map about a pack whose files
stopped answering (`app/notices`) calls its `reopen` and `show`.

Each card has "Delete…", which asks once: the pack leaves the map if it is the open one, and main moves its
folder to the recycle bin. A pack whose folder is gone only leaves the list.

The dialog also leads to a new pack (`onNewPack`). Of what is dropped on the window, one folder or one zip
is tried as a pack; anything else, and a zip or folder without a pack in it, goes to `onMapFiles`. While a
new pack is put together (`isMakingPack`) everything dropped belongs to it, except one thing named `.tpack` or
`.tpack.zip`: that is a finished pack, and it is opened instead (`onFinishedPack`).

It asks `packs` and `library` of `shared/api` and tells the store of `entities/terrain-pack`. It sends ids
of catalogue items, never a path: main's own dialogs choose, and of a dropped file it passes the `File`,
whose place only the preload and main learn.

Opening a pack that is drawn beside the open one leaves both on the map: the mount before is closed only when
it is not drawn any more (`features/region-packs`).

## Must not import

`widgets`, `pages`, `app`; MapLibre or `pmtiles`. Where the section stands is `widgets/side-panel`.
