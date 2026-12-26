/**
 * Showing and hiding the layer groups of the map (M1 plan 8).
 *
 * @remarks
 * Owns: the public API of the `toggle-layers` slice: the store of the choice, the sections of the groups, the
 * switch of one group for the panel "Layers" (`widgets/side-panel`) and the tiles of all of them for the card
 * "View" (`widgets/top-bar`).
 * Does not own: where the switches stand, or the layers of a group (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
export { LAYER_SECTIONS, layersOf, type LayerStore } from './model/layer-store.ts';
export { textsOf, type SwitchedGroup } from './lib/names.ts';
export { followLayersOfVideo, layersAt, VIDEO_LAYERS } from './model/layers-in-video.ts';
export { LayerTiles } from './ui/layer-tiles.tsx';
export { LayerSwitch } from './ui/layer-switch.tsx';
export { useLayerCommands } from './ui/use-layer-commands.ts';
export { followStrengths } from './model/follow-strengths.ts';
export { ObjectsSwitch, useObjectsIn3d } from './ui/objects-switch.tsx';
export { ImageryStrength } from './ui/imagery-strength.tsx';
