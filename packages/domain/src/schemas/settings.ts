/**
 * The settings registry (M0 plan 3.6; `docs/formats/settings.md`).
 *
 * @remarks
 * Owns: `SettingSchemas`, the one definition of every setting key and the shape of its value,
 * `SettingDefaults`, the types `SettingKey` and `SettingValue<K>`, and `LAYER_GROUP_IDS`, the layer
 * groups of the map in their draw order (M1 plan 7.2).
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

/** The layer groups of the map, from the bottom of the drawing to the top (M1 plan 7.2). */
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
] as const;

/** A layer group of the map: what a person shows or hides as one. */
export type LayerGroupId = (typeof LAYER_GROUP_IDS)[number];

/** The schema of each setting, by key. */
export const SettingSchemas = {
  'ui.locale': z.enum(['en', 'el']).check(z.describe('Interface language: English or Greek.')),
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
} as const;

/** The key of a setting. */
export type SettingKey = keyof typeof SettingSchemas;

/** The value type of the setting with key `K`. */
export type SettingValue<K extends SettingKey> = z.infer<(typeof SettingSchemas)[K]>;

/** The value each setting has until a person changes it. */
export const SettingDefaults = {
  'ui.locale': 'en',
  'dev.overlay.visible': false,
  'window.bounds': { x: 0, y: 0, width: 1440, height: 900, maximised: true },
  'library.lastPack': null,
  'map.layers.visible': {},
  'map.reference.system': 'wgs84-mgrs',
  'map.mgrs.digits': 5,
  'map.bearing.reference': 'grid',
  'map.rings.radiiM': [300, 600],
} as const satisfies { [K in SettingKey]: SettingValue<K> };
