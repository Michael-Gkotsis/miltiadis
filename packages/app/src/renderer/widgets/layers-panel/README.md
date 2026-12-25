# widgets/layers-panel

The 272 px panel at the left of the Map workspace (M1 plan 8): "Base terrain" switches, "Imagery" when
the pack has it, "Overlays" (the switches of the measurements and range rings, and the list of them,
each with "Remove"), and "Terrain pack" at the foot.

## Public interface

`LayersPanel({ map, packs, api })`. Its texts are the namespace `layers-panel`; the switches and their
texts are `features/toggle-layers`, the list is `features/measure`, the pack section is `features/open-pack`.

## Must not import

`pages`, `app`, another widget; MapLibre.
