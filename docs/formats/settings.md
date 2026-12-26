# Format: settings

The application settings: one key each, with a typed value. They are stored in the catalogue database, in the table `setting`, one row per key with the value as JSON. They are never part of a scenario file.

| | |
|---|---|
| Stored in | The `setting` table of [the catalogue database](catalogue-database.md) |
| Schema | [`SettingSchemas`](../../packages/domain/src/schemas/settings.ts), with `SettingDefaults`, `SettingKey` and `SettingValue<K>` |
| Port | [`Settings`](../../packages/domain/src/ports/settings.ts) |
| Plan | [M0 plan 3.6](../plans/M00-foundations.md) |
| Written and read by | The storage adapter in main (M00-T15) and the IPC adapter in the renderer |

## Keys

| Key | Value | Default |
|---|---|---|
| `ui.locale` | `en` or `el` | `en` |
| `ui.look` | `dark`, `day` or `night`: the colours of the interface and of the map; prints and exported pictures keep the colours of the day map | `dark` |
| `dev.overlay.visible` | boolean | `false` |
| `window.bounds` | `{ x, y, width, height, maximised }`, integers, `width` at least 800 and `height` at least 600 | `{ x: 0, y: 0, width: 1440, height: 900, maximised: true }` |
| `library.lastPack` | `null`, or `{ uid, contentHash }` of the pack to open at the next start: the pack opened last (M1) | `null` |
| `map.layers.visible` | object of booleans by layer group: `imagery`, `landcover`, `water`, `hillshade`, `contours`, `roads`, `buildings`, `labels`, `mgrs-grid`, `measure`, `range-rings`; a group that is not named is shown (M1) | `{}` |
| `map.layers.hiddenSections` | list of `ground`, `ways`, `names`, `drawings`: sections of layer groups that are hidden as one; the choice of each group in `map.layers.visible` stays (M2) | `[]` |
| `ui.sidePanel` | `{ panel, isOpen, widthPx, folded }`: `drawings`, `layers`, `pack` or `views`, open now or last; a boolean; 280 to 4000 or `null` until a person changes it; up to 500 ids of folded groups (M2) | `{ panel: 'drawings', isOpen: true, widthPx: null, folded: [] }` |
| `map.reference.system` | `wgs84-mgrs`, `ed50-mgrs` or `ggrs87-tm87`: the coordinate reference system of the pointer readout, go-to, "copy", the grid lines and grid bearings (M1) | `wgs84-mgrs` |
| `map.mgrs.digits` | `3`, `4` or `5`: digits of each half of an MGRS reference under the pointer, in "Copy MGRS" and in the centre reading, and how coarse TM87 coordinates are rounded; `5` is one metre (M1) | `5` |
| `map.bearing.reference` | `grid`, `true` or `magnetic`: the north that bearings are counted from (M1) | `grid` |
| `map.rings.radiiM` | up to 8 whole numbers from 1 to 100000: the radii in metres of the range rings that are put on the map (M1) | `[300, 600]` |
| `map.relief.times` | `1`, `2` or `3`: how many times their height the hills of the 3D map are shown; no calculation reads it (M2) | `1` |
| `map.relief.objects` | boolean: whether the 3D map shows buildings and trees, measured or estimated, or the bare ground; no calculation reads it (M2) | `true` |
| `map.strengths` | `{ slopes, viewshed, imagery }`, whole numbers from 10 to 100: how strongly each is drawn, in percent. The colours of slopes and viewsheds are as designed at 60, the imagery at 100 (M2) | `{ slopes: 60, viewshed: 60, imagery: 100 }` |
| `keys.singleLetters` | boolean: whether a letter without `Ctrl` or `Alt` is a shortcut (M2; WCAG 2.2, 2.1.4) | `true` |
| `keys.onButtons` | boolean: whether buttons show the key that does the same (M2) | `true` |
| `keys.own` | object of the planner's own keys by shortcut, each the place of a letter on the keyboard, such as `KeyD`, with `Shift+`, `Ctrl+`, `Ctrl+Shift+` or `Alt+` before it, or empty for no key; a name that is not known is kept and does nothing (M2) | `{}` |
| `terrain.kernelSet` | `auto`, `wasm` or `ts`: which version of the terrain calculations runs; both give the same answers (M2) | `auto` |
| `terrain.memoryClass` | `auto`, `small`, `target` or `large`: how much memory the terrain calculations take; `auto` follows the machine (M2) | `auto` |
| `analysis.heights` | `{ observerMm, targetMm }`, whole numbers from 0 to 500000: heights above the ground in millimetres (M2). The defaults are placeholders, not values of a unit | `{ observerMm: 2000, targetMm: 1000 }` |
| `analysis.viewshed` | `{ radiusM, showDeadGround, blockMode }`: 50 to 10000 metres, a boolean, and `bare`, `surface` or `structures` (M2) | `{ radiusM: 800, showDeadGround: true, blockMode: 'surface' }` |
| `analysis.curvature` | boolean: whether sight lines take in the curvature of the earth and refraction (M2) | `true` |
| `analysis.exactCells` | boolean: whether slopes and viewsheds are drawn as the squares they were worked out in, without smooth edges (M2) | `false` |
| `diagnostics.captureKernelFaults` | boolean: whether a failed terrain calculation is kept in a file for a report (M2) | `false` |

## Rules

- The registry is the single definition. A new key needs a schema and a default there.
- A stored value that fails its schema is replaced by the default and reported as `storage.rebuilt` with the key name.
- A `set` with a value that breaks the schema is refused and changes nothing.
- A setting has no `schemaVersion` of its own, because it is a row and not a file; a change to the schema of a key is a schema version change (an owner decision, `packages/domain/AGENTS.md`).
