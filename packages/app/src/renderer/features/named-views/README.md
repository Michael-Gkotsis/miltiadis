# features/named-views

Views of the map with a name, and the view that a project is opened with. The design is
`docs/plans/map-finish.md` section 4 and `docs/plans/map-projects.md` section 2.

- `model/map-part.ts`: the entry `map.json` as a part of the project, and a view between its saved form and the
  camera's. All of it is integers, so a view that was not touched is saved with the same bytes.
- `model/named-views.ts`: the list: keep, rename, put the present view in its place, order, delete, go there.
  Each change is one step of the undo.
- `model/present-view.ts`: where the map stands is noted after each movement and is no step of the undo. An
  opened project is shown from there once its pack is on the map.
- `ui/views-list.tsx`: the list and "Keep this view…", which can stand anywhere; `ui/name-view.tsx`: the window for
  a name; `ui/views-button.tsx`: the button under the map controls that opens both.

## Public interface
`createNamedViews(document, mapNow)`, `keepPresentView(map, project, packId)`, `MAP_PART`, `ViewsButton`.

## Must not import
`pages`, `widgets`, `app`, another feature; MapLibre.
