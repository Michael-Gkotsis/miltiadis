/**
 * The large areas that were begun and whose packs are not all built (M16 plan T14).
 *
 * @remarks
 * Owns: one small file for each such area in a folder of the application, and reading it back.
 * Does not own: the build (`area-build.ts`) or the packs, which lie in a folder of the library.
 * Runs in: Electron main.
 *
 * The files stand in the application's own folder and not beside the packs: they hold the paths of the person's
 * files, and a folder of packs may be handed on.
 */
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod/mini';
import {
  BuildingHeights,
  HeightsRole,
  LayerAnswers,
  Shapes,
  SourceText,
} from '../../ipc-contract/new-pack.ts';
import { isAbsent } from '../packs/pack-file.ts';

/** What the identifier of an area may hold: it is the name of a file. */
const AREA_ID = /^[a-z0-9-]{3,64}$/;

/** An area as it was begun. */
const UnfinishedArea = z.strictObject({
  version: z.literal(1),
  id: z.string().check(z.regex(AREA_ID)),
  /** The folder that its packs go into. */
  folder: z.string(),
  /** How many packs it has. */
  parts: z.number().check(z.int(), z.positive()),
  name: z.string(),
  area: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  verticalDatum: z.string(),
  verticalErrorMm: z.number(),
  isPublishedError: z.boolean(),
  quality: z.enum(['exact', 'smaller']),
  isKeepingFiles: z.boolean(),
  /** For the buildings of which only the outline is known. */
  buildingHeights: BuildingHeights,
  sideM: z.number().check(z.int(), z.positive()),
  /** What the person chose: files, folders and zips. */
  paths: z.array(z.string()),
  files: z.array(
    z.strictObject({
      /** The path of a file, or its name for one out of a zip, which is unpacked anew each time. */
      key: z.string(),
      source: SourceText,
      role: HeightsRole,
      crs: z.nullable(z.string()),
      shapes: z.nullable(Shapes),
      /** What single layers of a drawing show. */
      layers: LayerAnswers,
    }),
  ),
});
/** An area as it was begun. */
export type UnfinishedArea = z.infer<typeof UnfinishedArea>;

/** The unfinished areas of the application. */
export interface UnfinishedAreas {
  readonly list: () => Promise<UnfinishedArea[]>;
  readonly get: (id: string) => Promise<UnfinishedArea | null>;
  readonly put: (area: UnfinishedArea) => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
}

/** The areas whose files lie in `folder`, which is made with the first one. */
export function createUnfinishedAreas(folder: string): UnfinishedAreas {
  const pathOf = (id: string): string => join(folder, `${id}.json`);

  /** The area in one file; null for one that is gone, damaged or of a newer version. */
  async function read(path: string): Promise<UnfinishedArea | null> {
    try {
      const area = UnfinishedArea.safeParse(JSON.parse(await readFile(path, 'utf8')));
      return area.success ? area.data : null;
    } catch (error) {
      if (isAbsent(error) || error instanceof SyntaxError) return null;
      throw error;
    }
  }

  return {
    async list() {
      let names: string[];
      try {
        names = await readdir(folder);
      } catch (error) {
        if (isAbsent(error)) return [];
        throw error;
      }
      const files = names.filter((name) => name.endsWith('.json')).sort();
      const areas = await Promise.all(files.map((name) => read(join(folder, name))));
      return areas.filter((area) => area !== null);
    },
    get: (id) => (AREA_ID.test(id) ? read(pathOf(id)) : Promise.resolve(null)),
    async put(area) {
      await mkdir(folder, { recursive: true });
      const temporary = `${pathOf(area.id)}.tmp`;
      await writeFile(temporary, JSON.stringify(area, null, 1));
      await rename(temporary, pathOf(area.id));
    },
    async remove(id) {
      if (AREA_ID.test(id)) await rm(pathOf(id), { force: true });
    },
  };
}
