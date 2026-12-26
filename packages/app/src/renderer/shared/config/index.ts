/**
 * The settings that more than one part of the renderer follows (M0 plan 8; STD-REACT-04).
 *
 * @remarks
 * Owns: the public API of the `config` segment of `shared`.
 * Does not own: the settings schemas (`@miltiadis/domain`) or their storage (main).
 * Runs in: Electron renderer.
 */
export { createOverlaySetting } from './overlay-setting.ts';
export type { OverlaySetting } from './overlay-setting.ts';
export { lookSettingOf } from './look-setting.ts';
export type { LookId, LookSetting } from './look-setting.ts';
export { followKeysOnButtons, keymapSettingsOf } from './keymap-settings.ts';
export type { KeymapSettings } from './keymap-settings.ts';
export { mapSettingsOf } from './map-settings.ts';
export { LEAST_STRENGTH, strengthsOf } from './strengths.ts';
export type { Strengths, StrengthStore } from './strengths.ts';
export type { BearingReference, MapSettings, MapSettingsStore } from './map-settings.ts';
export { LEAST_WIDTH_PX, panelsOf } from './panel-setting.ts';
export type { PanelId, PanelStore } from './panel-setting.ts';
