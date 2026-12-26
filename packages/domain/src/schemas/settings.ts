/**
 * The settings registry (M0 plan 3.6; `docs/formats/settings.md`).
 *
 * @remarks
 * Owns: `SettingSchemas`, the one definition of every setting key and the shape of its value,
 * `SettingDefaults`, the types `SettingKey` and `SettingValue<K>`, `LAYER_GROUP_IDS`, the layer
 * groups of the map in their draw order (M1 plan 7.2), and the ids of the panels at the left of the map
 * and of the sections of its layers (`docs/plans/left-panel.md`).
 * Does not own: storage. Settings are rows of the `setting` table, one key each, the value as JSON
 * (M00-T15); the port is `../ports/settings.ts`.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A stored value that fails its schema is replaced by the default and reported as `storage.rebuilt`
 * with the key name. Settings never go into a scenario file.
 *
 * @see docs/plans/M00-foundations.md section 3.6
 */
import * as z from 'zod/mini';
import { Sha256Hex } from './primitives.ts';

/**
 * The layer groups of the map, from the bottom of the drawing to the top (M1 plan 7.2): in this order they are
 * painted, and in this order once more their names lie over all that is painted.
 */
export const LAYER_GROUP_IDS = [
  'imagery',
  'landcover',
  'water',
  'hillshade',
  'contours',
  'roads',
  'buildings',
  'labels',
  'mgrs-grid',
  'measure',
  'range-rings',
  'analysis',
] as const;

/** A layer group of the map: what a person shows or hides as one. */
export type LayerGroupId = (typeof LAYER_GROUP_IDS)[number];

/** The sections in which the switches of the layer groups stand; each is hidden as one. */
export const LAYER_SECTION_IDS = ['ground', 'ways', 'names', 'drawings'] as const;

/** A section of the layer switches. */
export type LayerSectionId = (typeof LAYER_SECTION_IDS)[number];

/** The panels at the left of the map, in the order of their icons. */
export const SIDE_PANEL_IDS = ['drawings', 'layers', 'pack', 'views'] as const;

/** A panel at the left of the map. */
export type SidePanelId = (typeof SIDE_PANEL_IDS)[number];

/** A height above the ground, 0 to 500 m. */
const Strength = z.number().check(z.int(), z.gte(10), z.lte(100));
const HeightMm = z.number().check(z.int(), z.gte(0), z.lte(500_000));

/** The schema of each setting, by key. */
export const SettingSchemas = {
  'ui.locale': z.enum(['en', 'el']).check(z.describe('Interface language: English or Greek.')),
  'ui.look': z
    .enum(['dark', 'day', 'night'])
    .check(z.describe('The colours of the interface and of the map.')),
  'dev.overlay.visible': z.boolean().check(z.describe('Whether the performance overlay is shown.')),
  'window.bounds': z
    .strictObject({
      x: z.number().check(z.int(), z.describe('Left edge of the window, in screen pixels.')),
      y: z.number().check(z.int(), z.describe('Top edge of the window, in screen pixels.')),
      width: z
        .number()
        .check(z.int(), z.gte(800), z.describe('Window width, in pixels; at least 800.')),
      height: z
        .number()
        .check(z.int(), z.gte(600), z.describe('Window height, in pixels; at least 600.')),
      maximised: z.boolean().check(z.describe('Whether the window is maximised.')),
    })
    .check(z.describe('Position and size of the main window.')),
  'library.lastPack': z
    .nullable(
      z.strictObject({
        uid: z.string().check(z.maxLength(48), z.describe('The `id` of the pack in its manifest.')),
        contentHash: Sha256Hex.check(z.describe('The content hash of the pack.')),
      }),
    )
    .check(z.describe('The terrain pack that was on the map last, or null.')),
  'map.layers.visible': z
    .partialRecord(z.enum(LAYER_GROUP_IDS), z.boolean())
    .check(z.describe('Which layer groups of the map are shown; a group that is not named is.')),
  'map.layers.hiddenSections': z
    .array(z.enum(LAYER_SECTION_IDS))
    .check(
      z.maxLength(LAYER_SECTION_IDS.length),
      z.describe('Sections of layer groups that are hidden as one, whatever their groups are.'),
    ),
  'ui.sidePanel': z
    .strictObject({
      panel: z
        .enum(SIDE_PANEL_IDS)
        .check(z.describe('The open panel or, while none is, the one that was open last.')),
      isOpen: z.boolean().check(z.describe('Whether it is open.')),
      widthPx: z
        .nullable(z.number().check(z.int(), z.gte(280), z.lte(4000)))
        .check(z.describe('Its width in CSS pixels, or null until a person changes it.')),
      folded: z
        .array(z.string().check(z.maxLength(64)))
        .check(z.maxLength(500), z.describe('The groups that are folded, newest last.')),
    })
    .check(z.describe('The panel at the left of the map.')),
  'map.reference.system': z
    .enum(['wgs84-mgrs', 'ed50-mgrs', 'ggrs87-tm87'])
    .check(z.describe('The coordinate reference system that positions are read and written in.')),
  'map.mgrs.digits': z
    .union([z.literal(3), z.literal(4), z.literal(5)])
    .check(z.describe('Digits of each half of an MGRS reference on screen: 5 is one metre.')),
  'map.bearing.reference': z
    .enum(['grid', 'true', 'magnetic'])
    .check(z.describe('The north that bearings are counted from.')),
  'map.rings.radiiM': z
    .array(z.number().check(z.int(), z.gte(1), z.lte(100_000)))
    .check(z.maxLength(8), z.describe('Radii of the range rings that are put on the map, metres.')),
  'map.relief.times': z
    .union([z.literal(1), z.literal(2), z.literal(3)])
    .check(z.describe('How many times their height the hills of the 3D map are shown.')),
  'map.packs.hidden': z
    .array(z.string().check(z.minLength(1), z.maxLength(64)))
    .check(
      z.maxLength(1000),
      z.describe('The terrain packs that are not drawn beside the open one, by their id.'),
    ),
  'map.relief.objects': z
    .boolean()
    .check(z.describe('Whether the 3D map shows buildings and trees, or the bare ground.')),
  'map.strengths': z
    .strictObject({ slopes: Strength, viewshed: Strength, imagery: Strength })
    .check(z.describe('How strongly slopes, viewsheds and imagery are drawn, in percent.')),
  'keys.singleLetters': z
    .boolean()
    .check(z.describe('Whether a letter without Ctrl or Alt is a shortcut (WCAG 2.2, 2.1.4).')),
  'keys.onButtons': z
    .boolean()
    .check(z.describe('Whether buttons show the key that does the same.')),
  'keys.own': z
    .record(
      z.string().check(z.maxLength(32)),
      z.string().check(z.regex(/^((Shift\+|Ctrl\+|Ctrl\+Shift\+|Alt\+)?Key[A-Z])?$/)),
    )
    .check(
      z.describe(
        "The shortcuts with a key of the person's own, by the place of the letter on the keyboard: `KeyD`, or with `Shift+`, `Ctrl+`, `Ctrl+Shift+` or `Alt+` before it; empty for none.",
      ),
    ),
  'terrain.kernelSet': z
    .enum(['auto', 'wasm', 'ts'])
    .check(
      z.describe('Which version of the terrain calculations runs; both give the same answers.'),
    ),
  'terrain.memoryClass': z
    .enum(['auto', 'small', 'target', 'large'])
    .check(
      z.describe('How much memory the terrain calculations take; `auto` follows the machine.'),
    ),
  'analysis.heights': z
    .strictObject({ observerMm: HeightMm, targetMm: HeightMm })
    .check(z.describe('Heights above the ground of the observer and the target, in millimetres.')),
  'analysis.viewshed': z
    .strictObject({
      radiusM: z
        .number()
        .check(z.int(), z.gte(50), z.lte(10_000), z.describe('How far to look, in metres.')),
      showDeadGround: z.boolean().check(z.describe('Whether ground out of sight is tinted.')),
      blockMode: z
        .enum(['bare', 'surface', 'structures'])
        .check(z.describe('What blocks the view besides the ground.')),
    })
    .check(z.describe('What a new view from a position starts with.')),
  'analysis.curvature': z
    .boolean()
    .check(z.describe('Whether sight lines take in the curvature of the earth and refraction.')),
  'analysis.exactCells': z
    .boolean()
    .check(
      z.describe('Whether slopes and viewsheds are drawn as the squares they were worked out in.'),
    ),
  'diagnostics.captureKernelFaults': z
    .boolean()
    .check(z.describe('Whether a failed terrain calculation is kept in a file for a report.')),
} as const;

/** The key of a setting. */
export type SettingKey = keyof typeof SettingSchemas;

/** The value type of the setting with key `K`. */
export type SettingValue<K extends SettingKey> = z.infer<(typeof SettingSchemas)[K]>;

/** The value each setting has until a person changes it. */
export const SettingDefaults = {
  'ui.locale': 'en',
  'ui.look': 'dark',
  'dev.overlay.visible': false,
  'window.bounds': { x: 0, y: 0, width: 1440, height: 900, maximised: true },
  'library.lastPack': null,
  'map.layers.visible': {},
  'map.layers.hiddenSections': [],
  'ui.sidePanel': { panel: 'drawings', isOpen: true, widthPx: null, folded: [] },
  'map.reference.system': 'wgs84-mgrs',
  'map.mgrs.digits': 5,
  'map.bearing.reference': 'grid',
  'map.rings.radiiM': [300, 600],
  'map.relief.times': 1,
  'map.packs.hidden': [],
  'map.relief.objects': true,
  'map.strengths': { slopes: 60, viewshed: 60, imagery: 100 },
  'keys.singleLetters': true,
  'keys.onButtons': true,
  'keys.own': {},
  'terrain.kernelSet': 'auto',
  'terrain.memoryClass': 'auto',
  // Placeholders of the mock-up, not values of a unit: a person sets their own.
  'analysis.heights': { observerMm: 2000, targetMm: 1000 },
  'analysis.viewshed': { radiusM: 800, showDeadGround: true, blockMode: 'surface' },
  'analysis.curvature': true,
  'analysis.exactCells': false,
  'diagnostics.captureKernelFaults': false,
} as const satisfies { [K in SettingKey]: SettingValue<K> };
