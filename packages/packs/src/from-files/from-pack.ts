/**
 * The planner's files that a finished pack kept, to make another pack of them (M2 plan 1.9, T187).
 *
 * @remarks
 * Owns: which kept files belong together, whether they may be read, and the answers that the pack was made
 * with: the area, the source and system of each file, its role, the reference and the error of the heights.
 * Does not own: what a file holds (`inspect.ts`) or how files are kept (`../steps/originals.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * SECURITY: the pack may come from another person's machine, and GDAL reads its files. So before that every
 * file has to be a regular file inside the pack with the size and hash of the manifest, and none may be of a
 * format that names other files, which GDAL would then open: a path of this machine or of a server.
 * Test: `from-files.test.ts`.
 */
import { closeSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { join, sep } from 'node:path';
import type { PackManifest } from '@miltiadis/domain';
import { isInDataset } from '../file-names.ts';
import type { BuildContext } from '../pipeline.ts';
import { extentOf } from '../steps/frame.ts';
import { hashFile } from '../steps/originals.ts';
import { errorBeforeMm } from './above-sea.ts';
import { coarsestFirst } from './gather-rasters.ts';
import { ELLIPSOID } from './file-facts.ts';
import { inspectFile, partsOf, type Box, type InspectedFile } from './inspect.ts';
import type { HeightsRole, SourceText } from './make-pack.ts';
import type { FileAnswer, PlannerFile } from './planner-files.ts';

type Original = PackManifest['originals'][number];

/** A kept file, or files that belong together, with what the pack says of it. */
interface KeptFile {
  readonly file: PlannerFile;
  readonly originals: readonly Original[];
  readonly source: SourceText;
  readonly role: HeightsRole;
}

/** The answers with which a pack was made, for another one of the same files. */
export interface KeptAnswers {
  readonly area: Box;
  /** From where heights count whose files do not say so; null when all say it. */
  readonly verticalDatum: string | null;
  /** The error of the finest heights as the planner stated it; null when the pack states none. */
  readonly verticalErrorMm: number | null;
  /** The heights that were taken for buildings without one of their own; null in a pack without estimates. */
  readonly buildingHeights: { readonly typicalMm: number; readonly floorMm: number } | null;
}

/** What a pack kept: its files, looked at again, and the answers of its planner. */
export interface KeptInPack {
  readonly files: readonly (Pick<KeptFile, 'source' | 'role'> & {
    readonly file: InspectedFile;
  })[];
  readonly answers: KeptAnswers;
}

/** What the planner said of a kept file, as it is said of a new one. */
const answerOf = ({ crs, shapes, layers }: NonNullable<Original['said']>): FileAnswer => ({
  ...{ crs, shapes },
  ...(layers === undefined
    ? {}
    : { layers: Object.fromEntries(layers.map((layer) => [layer.name, layer.shapes])) }),
});

/** The kept files of the pack with this manifest in `folder`; none when it kept none. */
function keptFiles(manifest: PackManifest, folder: string): KeptFile[] {
  const sets = Map.groupBy(manifest.originals, ({ path }) => path.split('/')[1]);
  return [...sets.values()].flatMap((originals) => {
    // The main file of a set is named first: `originals/3/roads.shp`, or `originals/3/roads.gdb/gdb` for a
    // folder that is one data set.
    const [main] = originals;
    const source = manifest.sources[main?.sourceIx ?? -1];
    if (main === undefined || source === undefined) return [];
    const { name, said } = main;
    const { id, title, licence, attribution } = source;
    const isFolder = isInDataset(main.path) && !main.path.endsWith('.adf');
    const path = isFolder ? main.path.split('/').slice(0, 3).join('/') : main.path;
    return {
      file: {
        path: join(folder, path),
        shownName: name,
        ...(said === null ? {} : { said: answerOf(said) }),
      },
      originals,
      source: { title, licence, attribution },
      role: id === 'dsm' ? 'surface' : id === 'canopy' ? 'canopy' : 'ground',
    };
  });
}

/** What the start of a file says that names other files: lists of rasters or layers, services, overlays. */
const NAMES_OTHERS =
  /<(?:VRTDataset|OGRVRTDataSource|GDALTileIndexDataset|GDAL_WMS|GroundOverlay|NetworkLink)\b|gdal_streamed_alg/i;
/** Names by which GDAL takes a file for a list of others. */
const LIST_NAME = /\.(?:vrt|ovf|gti|gdalg\.json)(?:\.[a-z0-9]+)?$|\.kmz$/i;
const START_BYTES = 1024 * 1024;

/** Whether the file at `path` may name others that GDAL would open. */
function namesOthers(path: string): boolean {
  if (LIST_NAME.test(path)) return true;
  const bytes = Buffer.alloc(START_BYTES);
  const file = openSync(path, 'r');
  try {
    const count = readSync(file, bytes, 0, bytes.length, 0);
    return NAMES_OTHERS.test(bytes.toString('latin1', 0, count));
  } finally {
    closeSync(file);
  }
}

/** Whether every one of `originals` in the pack at `folder` is what the manifest says and safe to read. */
async function isTrusted(originals: readonly Original[], folder: string): Promise<boolean> {
  const inside = realpathSync(folder) + sep;
  for (const { path, bytes, sha256 } of originals) {
    const file = join(folder, path);
    const found = lstatSync(file, { throwIfNoEntry: false });
    if (found?.isFile() !== true || found.size !== bytes) return false;
    // A folder on the way may be a link too.
    if (!realpathSync(file).startsWith(inside) || namesOthers(file)) return false;
    if ((await hashFile(file)) !== sha256) return false;
  }
  return true;
}

/** The answers with which the pack of `manifest` was made, whose ground files are `ground`. */
function answersOf(manifest: PackManifest, ground: readonly InspectedFile[]): KeptAnswers {
  const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = manifest.extentE7;
  const { minLon, minLat, maxLon, maxLat } = extentOf(manifest.frame, {
    minLon: minLonE7 / 1e7,
    minLat: minLatE7 / 1e7,
    maxLon: maxLonE7 / 1e7,
    maxLat: maxLatE7 / 1e7,
  });
  const verticalDatum =
    manifest.originals.flatMap(({ said }) => said?.verticalDatum ?? [])[0] ?? null;
  const layers = manifest.analysisGrid?.layers ?? [];
  const stated = layers.find(({ key }) => key === 'elevation')?.verticalErrorMm ?? null;
  const finest = coarsestFirst(
    ground.flatMap(partsOf).filter((file) => file.kind === 'heights'),
  ).at(-1);
  // The error in the pack holds that of the geoid for converted heights.
  const isConverted = (finest?.verticalDatum ?? verticalDatum) === ELLIPSOID;
  const { typicalMm = null, floorMm = null } = manifest.analysisGrid?.objects ?? {};
  return {
    area: [minLon, minLat, maxLon, maxLat],
    buildingHeights: typicalMm === null || floorMm === null ? null : { typicalMm, floorMm },
    verticalDatum,
    verticalErrorMm: stated !== null && isConverted ? errorBeforeMm(stated) : stated,
  };
}

/**
 * Looks at the files that the pack of `manifest` in `folder` kept. A file that may not be read comes back as
 * unreadable. `onFile` hears of each before it is read.
 */
export async function inspectKept(
  manifest: PackManifest,
  folder: string,
  context: Pick<BuildContext, 'runner' | 'workDir' | 'decodersFile'>,
  onFile: (done: number, total: number) => void = () => undefined,
): Promise<KeptInPack> {
  const kept = keptFiles(manifest, folder);
  const files: KeptInPack['files'][number][] = [];
  for (const { file, originals, source, role } of kept) {
    onFile(files.length, kept.length);
    const inspected: InspectedFile = (await isTrusted(originals, folder))
      ? await inspectFile(file, context, file.said)
      : { ...file, kind: 'unusable', reason: 'unreadable', mayBe: [] };
    files.push({ file: inspected, source, role });
  }
  const ground = files.filter(({ role }) => role === 'ground').map(({ file }) => file);
  return { files, answers: answersOf(manifest, ground) };
}
