/**
 * The settings of the printed map, the entry `print.json` of a project file (`docs/plans/map-print.md`).
 *
 * @remarks
 * Owns: `PrintSettings`, version 1, with the scales and the most sheets of a map.
 * Does not own: the project file that carries it; the ground of each sheet (`print/sheet-layout.ts`); the
 * marking, which belongs to the project; the layers and the coordinate system, which are those of the map.
 * Runs in: every runtime. No DOM, no Node imports.
 */
import * as z from 'zod/mini';

/** The papers that a map is printed on. */
export const PRINT_PAPERS = ['a4', 'a3'] as const;
/** Whether the long side of the paper lies or stands. */
export const PRINT_TURNS = ['wide', 'tall'] as const;
/** The denominators of the scales that a sheet can have. */
export const PRINT_SCALES = [5_000, 10_000, 25_000, 50_000, 100_000, 250_000] as const;
/** The most sheets of one map in a row, across and down. */
export const MOST_SHEETS = 5;

const Count = z.number().check(z.int(), z.gte(1), z.lte(MOST_SHEETS));

/** What the print window was set to. */
export const PrintSettings = z.strictObject({
  kind: z.literal('map-print').check(z.describe('What the file is.')),
  schemaVersion: z.literal(1).check(z.describe('Version of this format.')),
  paper: z.enum(PRINT_PAPERS).check(z.describe('Size of the paper.')),
  turn: z.enum(PRINT_TURNS).check(z.describe('Whether the long side lies or stands.')),
  scale: z.literal(PRINT_SCALES).check(z.describe('Denominator of the scale.')),
  across: Count.check(z.describe('Sheets from west to east.')),
  down: Count.check(z.describe('Sheets from north to south.')),
  centre: z
    .strictObject({
      latE8: z.number().check(z.int(), z.gte(-90e8), z.lte(90e8), z.describe('Latitude.')),
      lonE8: z.number().check(z.int(), z.gte(-180e8), z.lte(180e8), z.describe('Longitude.')),
    })
    .check(z.describe('Middle of all sheets together, WGS 84, in 10^-8 degree.')),
  title: z.string().check(z.maxLength(80), z.describe('Title of the map.')),
  drawings: z.boolean().check(z.describe('Whether drawings and sight lines are printed.')),
  lighterHills: z.boolean().check(z.describe('Whether the shading of the hills is lighter.')),
  signs: z.boolean().check(z.describe('Whether the signs of the map are explained.')),
});
export type PrintSettings = z.infer<typeof PrintSettings>;
