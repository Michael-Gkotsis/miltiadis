/**
 * The overview of a large area, made of the files that its packs are made of (M16 plan T16).
 *
 * @remarks
 * Owns: `makeAreaOverview`: which files it takes, in which order, and what its manifest says of them.
 * Does not own: writing an overview (`../overview/make-overview.ts`) or gathering files (`make-pack.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import {
  PACK_ATTRIBUTION_MAX,
  type OverviewManifest,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import {
  makeOverview,
  type OverviewContext,
  type OverviewSource,
} from '../overview/make-overview.ts';
import type { PackError } from '../steps/validate.ts';
import {
  heightsOf,
  idOf,
  ofKind,
  orNoSpace,
  together,
  type GatheredFiles,
  type PackFile,
  type PackWishes,
} from './make-pack.ts';
import { filesOfSet } from './planner-files.ts';

/** One source for all of `files`, as the manifest of an overview names it. */
function sourceOf(role: OverviewSource['role'], files: readonly PackFile[]): OverviewSource {
  const texts = (key: 'title' | 'licence' | 'attribution', most: number): string =>
    together(
      files.map(({ source }) => source[key]),
      most,
    );
  return {
    id: role,
    role,
    title: texts('title', 200),
    licence: texts('licence', 120),
    attribution: texts('attribution', PACK_ATTRIBUTION_MAX),
    acquiredOn: null,
    files: files.flatMap(({ file }) => filesOfSet(file)),
  };
}

/**
 * Makes the overview of the whole area of `wishes` in `context.outDir`.
 *
 * @param wishes - What the packs of the area have in common; the box is that of the area.
 * @param gathered - The files as `gatherFiles` left them.
 * @param area - The identifier that the packs of the area name too, and its name.
 * @param context - Where it is made, and with what.
 */
export function makeAreaOverview(
  wishes: PackWishes,
  gathered: GatheredFiles,
  area: Pick<NonNullable<PackManifest['area']>, 'id' | 'name'>,
  context: OverviewContext,
): Promise<Result<OverviewManifest, PackError>> {
  const { files, name, box, builtOn } = wishes;
  const [minLonE7, minLatE7, maxLonE7, maxLatE7] = box.map((degrees) => Math.round(degrees * 1e7));
  const isGround = ({ role = 'ground' }: PackFile): boolean => role === 'ground';
  const features = ofKind(files, 'features');
  return orNoSpace(() =>
    makeOverview(
      {
        id: idOf(name),
        name,
        description: 'For orientation between terrain packs; nothing is calculated from it.',
        fictional: false,
        builtOn,
        extentE7: {
          minLonE7: minLonE7 ?? 0,
          minLatE7: minLatE7 ?? 0,
          maxLonE7: maxLonE7 ?? 0,
          maxLatE7: maxLatE7 ?? 0,
        },
        licence: together(
          files.map(({ source }) => source.licence),
          200,
        ),
        area: { id: area.id, name: area.name },
        // The finest last: it lies over the others.
        heights: heightsOf(files, 'ground').map(
          (file) => gathered.rasters[files.findIndex((entry) => entry.file === file)] ?? file.path,
        ),
        features: { ...gathered.features, isLonLat: true },
        sources: [
          sourceOf('elevation', ofKind(files, 'heights').filter(isGround)),
          ...(features.length === 0 ? [] : [sourceOf('vector', features)]),
        ],
      },
      context,
    ),
  );
}
