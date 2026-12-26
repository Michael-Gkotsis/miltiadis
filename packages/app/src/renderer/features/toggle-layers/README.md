# features/toggle-layers

Showing and hiding the layer groups of the map, kept in the setting `map.layers.visible`
([settings](../../../../../../docs/formats/settings.md); M1 plan 7.2, 8).

## Public interface

`layersOf(settings)`: the one store of the choice, `set(group, isVisible)` and `follow(map)`, which shows
it on a map. `LayerSwitch`: the switch of one group, with its texts (namespace `toggle-layers`).
`LayerTiles`: all of them as tiles, for the card View of the bar at the top.
A group that the setting does not name is shown. `LAYER_SECTIONS` says which groups stand together, and
`setSection(section, isVisible)` hides or shows them as one (setting `map.layers.hiddenSections`); each group
keeps its own choice. After `setHasPhoto(true)`, for a pack with a photo of the ground, contours are off while
`imagery` is on, unless they are laid over it; the setting keeps the choice for the map without the photo. The
map itself draws the photo over land cover, water, shading and buildings.
`followStrengths(map, settings)` draws slopes, viewsheds and imagery
as strongly as the setting `map.strengths` says; `ImageryStrength` is the slider of the last.
`textsOf(t, system)` has the name of each layer. In a video, `VIDEO_LAYERS` can have steps, among them the map sheets
and the estimated buildings and trees of the map in 3D (`blocks`); slopes are the terrain tools': `layersAt(moment)`
says how much of each is there, and `followLayersOfVideo(map)` shows that on the map of the window. A layer
without a step stays as it is on the map.

`ObjectsSwitch` and `useObjectsIn3d(map, settings)`: whether the map in 3D shows buildings and trees, measured
or estimated, kept in the setting `map.relief.objects`; the switch is not there for a pack without any.

## Must not import

`widgets`, `pages`, `app`; MapLibre (it speaks to the map through `MapAdapter.setGroupVisible` and
`setGroupShares`).
