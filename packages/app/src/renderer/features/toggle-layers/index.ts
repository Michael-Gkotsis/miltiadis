/**
 * Showing and hiding the layer groups of the map (M1 plan 8).
 *
 * @remarks
 * Owns: the public API of the `toggle-layers` slice: the store of the choice and the switch of one
 * group. Its consumer is `widgets/layers-panel`; the second will be `features/import-map-sheet`
 * (M15), whose sheets are switched the same way.
 * Does not own: where the switches stand, or the layers of a group (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
export { createLayerStore, type LayerStore } from './model/layer-store.ts';
export { LayerSwitch, type SwitchedGroup } from './ui/layer-switch.tsx';
export { followStrengths } from './model/follow-strengths.ts';
export { ImageryStrength } from './ui/imagery-strength.tsx';
