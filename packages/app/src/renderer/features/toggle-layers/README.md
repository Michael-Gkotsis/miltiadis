# features/toggle-layers

Showing and hiding the layer groups of the map, kept in the setting `map.layers.visible`
([settings](../../../../../../docs/formats/settings.md); M1 plan 7.2, 8).

## Public interface
`createLayerStore(settings)`: the stored choice, `set(group, isVisible)` and `follow(map)`, which shows
it on a map. `LayerSwitch`: the switch of one group, with its texts (namespace `toggle-layers`).
A group that the setting does not name is shown. After `setHasPhoto(true)`, for a pack with a photo of the
ground, the groups that would cover it (land cover, water, shading, contours, buildings) are off while
`imagery` is on; the setting keeps the choice for the map without the photo. `followStrengths(map, settings)` draws slopes, viewsheds and imagery
as strongly as the setting `map.strengths` says; `ImageryStrength` is the slider of the last.

## Must not import
`widgets`, `pages`, `app`; MapLibre (it speaks to the map through `MapAdapter.setGroupVisible`).
