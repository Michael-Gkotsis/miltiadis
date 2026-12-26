# widgets/side-panel

The lists at the left of the Map workspace ([where they stand](../../../../../../docs/plans/top-bar.md),
[groups and rows](../../../../../../docs/plans/left-panel.md)): one panel with four tabs. The button "Lists" of the bar
at the top opens and closes it; the cross and a drag of its edge to the edge of the window close it too. A drag the
other way widens it, up to half of the window.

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

`SidePanel({ map, packs, terrain, views, api })`. `shared/config/panel-setting.ts` keeps the open list, the width and
the folded groups in the setting `ui.sidePanel`; the bar opens the panel through it. Its texts are the namespace `side-panel`.

The map changes its size with the panel and keeps the ground in place: `shared/map-adapter/hold-ground.ts`.

## Must not import
`pages`, `app`, another widget; MapLibre.
