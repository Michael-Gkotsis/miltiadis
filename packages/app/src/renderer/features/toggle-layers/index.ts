/**
 * Showing and hiding the layer groups of the map (M1 plan 8).
 *
 * @remarks
 * Owns: the public API of the `toggle-layers` slice: the store of the choice, the sections of the groups and
 * the switch of one group. Its consumer is `widgets/side-panel`; the second will be
 * `features/import-map-sheet` (M15), whose sheets are switched the same way.
 * Does not own: where the switches stand, or the layers of a group (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
export { createLayerStore, LAYER_SECTIONS, type LayerStore } from './model/layer-store.ts';
export { textsOf, type SwitchedGroup } from './lib/names.ts';
export { followLayersOfVideo, layersAt, VIDEO_LAYERS } from './model/layers-in-video.ts';
export { LayerSwitch } from './ui/layer-switch.tsx';
export { useLayerCommands } from './ui/use-layer-commands.ts';
export { followStrengths } from './model/follow-strengths.ts';
export { ObjectsSwitch, useObjectsIn3d } from './ui/objects-switch.tsx';
export { ImageryStrength } from './ui/imagery-strength.tsx';
