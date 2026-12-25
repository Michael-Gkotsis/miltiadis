# widgets/side-panel

The left side of the Map workspace ([plan](../../../../../../docs/plans/left-panel.md)): a strip of icons
at the edge, and the panel that a press on an icon opens. Pressing the icon again, the cross or a drag of
the edge to the strip closes it; a drag the other way widens it, up to half of the window.

- **Drawings**: what was drawn (`features/measure`) and kept (`features/terrain-tools`).
- **Layers**: the switches in sections, each folded or hidden as one (`features/toggle-layers`).
- **Pack**: the open terrain pack and the ways to another (`features/open-pack`, `features/new-pack`). It
  stays on the page while it is closed, because it takes what is dropped on the window.

## Public interface
`SidePanel({ map, packs, terrain, api })`. `model/panel-store.ts` keeps the open panel, its width and the
folded groups in the setting `ui.sidePanel`. Its texts are the namespace `side-panel`.

The map changes its size with the panel and keeps the ground in place: `shared/map-adapter/hold-ground.ts`.

## Must not import
`pages`, `app`, another widget; MapLibre.
