# widgets/layers-panel

The 272 px panel at the left of the Map workspace (M1 plan 8): "Base terrain" switches, "Imagery" when
the pack has it, and "Terrain pack" at the foot.

## Public interface
`LayersPanel({ map, packs, api })`. Its texts are the namespace `layers-panel`; the switches and their
texts are `features/toggle-layers`, the pack section is `features/open-pack`.

## Must not import
`pages`, `app`, another widget; MapLibre.
