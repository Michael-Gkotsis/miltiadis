# features/new-pack

Making a terrain pack from a planner's own files (M2 plan 1.6, T26).

## Public interface
`createNewPack({ api, now })`: the model. The files as main read them, the area and details with what is
filled in beforehand (name, the finest heights as the area, where the heights are measured from, their
error), the build and how it ended. A build belongs to the model: the dialog may be closed over it.

`NewPack`: the dialog "New pack from files" in its three steps (files; area and details, with the sources of
the files; build, with a problem or the finished pack), and a line in the layers panel while a build runs
behind the closed dialog. Its texts are the namespace `new-pack`.

It asks `newPack` and `library` of `shared/api` and names files by main's numbers, never by a path. The
estimate and the picture of the heights come from main; `model/area.ts` only places the frame on it.

## Must not import
`widgets`, `pages`, `app`, another feature; MapLibre. The finished pack is opened by whoever passes
`onOpenPack`; what is dropped on the window comes through `takeDropped`.
