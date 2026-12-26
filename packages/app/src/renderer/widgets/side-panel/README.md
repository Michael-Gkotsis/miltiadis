# widgets/side-panel

The left side of the Map workspace ([plan](../../../../../../docs/plans/left-panel.md)): a strip of icons
at the edge, and the panel that a press on an icon opens. Pressing the icon again, the cross or a drag of
the edge to the strip closes it; a drag the other way widens it, up to half of the window.

- **Drawings**: what was drawn (`features/measure`) and kept (`features/terrain-tools`), in the groups of the
  project, with find, one menu for all rows (`ui/use-row-menu.ts`), several at once, and the card of the chosen
  one below the list. `model/list-actions.ts` does one thing to both kinds in one step of the undo.
- **Layers**: the switches in sections, each folded or hidden as one (`features/toggle-layers`).
- **Pack**: the packs on the map (`features/region-packs`), the open one and the ways to another
  (`features/open-pack`, `features/new-pack`). It
  goes on while it is closed, because it takes what is dropped on the window.
- **Views**: the views of the map with a name (`features/named-views`).

## Public interface
The keys of the panels, of find, group and hide work while the panel is closed too (`ui/use-panel-keys.ts`).

`SidePanel({ map, packs, terrain, views, api })`. `model/panel-store.ts` keeps the open panel, its width and the
folded groups in the setting `ui.sidePanel`. Its texts are the namespace `side-panel`.

The map changes its size with the panel and keeps the ground in place: `shared/map-adapter/hold-ground.ts`.

## Must not import
`pages`, `app`, another widget; MapLibre.
