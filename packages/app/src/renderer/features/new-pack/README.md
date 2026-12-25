# features/new-pack

What is made of a planner's own files: a terrain pack (M2 plan 1.6, T26), or better heights for a part of the
open one (4.16, T22).

## Public interface

`createNewPack({ api, now })`: the model. The files as main read them, the area and details with what is
filled in beforehand (name, the finest heights as the area, where the heights are measured from, their
error), the build and how it ended. A build belongs to the model: the dialog may be closed over it.

`NewPack`: the dialog "New pack from files" in its three steps (files; area and details, with the sources of
the files; build, with a problem or the finished pack), and a line in the layers panel while a build runs
behind the closed dialog. Its texts are the namespace `new-pack`.

`createAddHeights({ api, packs })` with `AddedHeights` and `AddHeightsButton`: the same for better heights. The model takes the files and
what is said about them, adds them to the open pack and takes them away; the component is a section of the
layers panel with what lies over the pack, its outlines on the map and the dialog "Add better heights". Its
texts are the namespace `add-heights`. What both share is in `model/files.ts`, `ui/steps.tsx`,
`ui/heights-fields.tsx` and `ui/area-picture.tsx`.

It asks `newPack`, `packs` and `library` of `shared/api` and names files by main's numbers, never by a path. The
estimate and the picture of the heights come from main; `model/area.ts` only places the frame on it.

## Must not import

`widgets`, `pages`, `app`, another feature; MapLibre; outlines go through
`shared/map-adapter`. The finished pack is opened by whoever passes
`onOpenPack`; what is dropped on the window comes through `takeDropped`.
