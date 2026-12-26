/**
 * What a pack of a planner's files would be before it is built: its zone and sides, its size on the disk
 * and the time that it takes.
 *
 * @remarks
 * Owns: `estimatePack` and the measured costs it adds up.
 * Does not own: the frame (`../steps/frame.ts`) or the free space.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * The figures are rough on purpose: how rugged the ground is changes a size by half, and a slower computer
 * takes longer. They are there to tell a minute from an hour and 100 MB from 10 GB.
 */
import { statSync } from 'node:fs';
import { GRID_CELL_LADDER_MM } from '@miltiadis/domain';
import { exactCellMm, type PackQuality } from '../quality.ts';
import { frame } from '../steps/frame.ts';
import { leastGridCellMm } from '../steps/grid.ts';
import { objectCellMm } from '../steps/objects.ts';
import {
  partsOf,
  type Box,
  type HeightsFile,
  type InspectedFile,
  type PictureFile,
} from './inspect.ts';
import { contoursFor } from './make-pack.ts';
import { filesOfSet } from './planner-files.ts';

/** What a pack of one quality costs. */
export interface PackCost {
  readonly packBytes: number;
  /** Needed while it is built, the pack included. */
  readonly workBytes: number;
  readonly seconds: number;
}

/** What is known of a pack before it is built: its area, and its cost by how much of the files it keeps. */
export interface PackEstimate extends Readonly<Record<PackQuality, PackCost>> {
  readonly utmZone: number;
  readonly widthM: number;
  readonly heightM: number;
  /** The files themselves, which a pack may keep beside what is made of them. */
  readonly originalBytes: number;
}

/**
 * Measured on packs of 1.5 to 84 million cells (M02-T26): bytes and seconds for each cell of heights. The
 * time is half as long again as measured, for a slower computer.
 */
const HEIGHTS = { packBytes: 2.3, workBytes: 9, seconds: 1.8e-6 } as const;
/** For each square metre: the contours and the map of coarse heights. */
const GROUND = { packBytes: 0.01, workBytes: 0.02, seconds: 4e-9 } as const;
/** The same for contours of every metre, measured on a drone survey of rough ground (M02-T184). */
const CLOSE_CONTOURS = { packBytes: 0.75, workBytes: 4, seconds: 1e-6 } as const;
/** The same for land cover on those cells, measured in woods and fields on cells of 4 m (M02-T186). */
const COVER = { packBytes: 0.07, workBytes: 5, seconds: 0.8e-6 } as const;
/** The same for each pixel of a picture. */
const PICTURE = { packBytes: 0.35, workBytes: 3, seconds: 0.25e-6 } as const;
/** The same in an exact pack, whose cells are smaller and pictures lose nothing. */
const EXACT_HEIGHTS = { packBytes: 1.1, workBytes: 9, seconds: 1.8e-6 } as const;
const EXACT_PICTURE = { packBytes: 4.2, workBytes: 3, seconds: 4e-6 } as const;
/** For each byte of a file of map features inside the area. */
const FEATURES = { packBytes: 0.5, workBytes: 3, seconds: 0.2e-6 } as const;
/** The same for each pixel of a picture that is unpacked first: its file of plain pixels is made whole. */
const UNPACKED = { packBytes: 0, workBytes: 6, seconds: 0.5e-6 } as const;
/** The same for each laser point; points that nobody sorted are read three times more. */
const POINTS = { packBytes: 0, workBytes: 0, seconds: 1.5e-6 } as const;
const UNSORTED_POINTS = { ...POINTS, seconds: 5e-6 } as const;
const START_SECONDS = 4;

/** The part of `own` that lies in `area`, from 0 to 1. */
export function shareIn(own: Box, area: Box): number {
  const along = (low: number, high: number): number => {
    const [from, to] = [own[low] ?? 0, own[high] ?? 0];
    const inside = Math.min(to, area[high] ?? 0) - Math.max(from, area[low] ?? 0);
    return to > from ? Math.max(0, inside) / (to - from) : Number(inside >= 0);
  };
  return along(0, 2) * along(1, 3);
}

/** The ground of `picture` in a pack, of whose box the part `share` lies there, in square millimetres. */
function squareMmOf({ box }: PictureFile, share: number): number {
  const [west, south, east, north] = box;
  const metres = 111_320;
  const alongM = (east - west) * metres * Math.cos((((south + north) / 2) * Math.PI) / 180);
  return alongM * (north - south) * metres * share * 1e6;
}

/** The cell of the grid of an exact pack in a zone. Heights in the zone of the pack count as lying on its cells. */
export function exactCell(
  heights: readonly HeightsFile[],
  utmZone: number,
  [, south]: Box,
): number {
  const zone = `zone ${String(utmZone)}${south < 0 ? 'S' : 'N'}`;
  const cells = heights.map(({ cellMm, crs }) => {
    const own = GRID_CELL_LADDER_MM.find((cell) => cell === cellMm);
    const isInZone = crs.startsWith('WGS 84') && crs.endsWith(zone);
    return { cellMm, lattice: own && isInZone ? { crs: zone, cellMm: own } : null };
  });
  return exactCellMm(cells, zone);
}

/**
 * The estimate for a pack of `files` in `area`, of which `trees` say how high trees stand; `null` when no
 * pack can have this area: it is over 100 km long, or no file has heights in it. `zone` is that of the
 * pack; left out, that of the middle of the area.
 */
export function estimatePack(
  files: readonly InspectedFile[],
  area: Box,
  trees: readonly InspectedFile[] = [],
  zone: number | 'auto' = 'auto',
): PackEstimate | null {
  const [minLon, minLat, maxLon, maxLat] = area;
  const framing = frame({ extent: { minLon, minLat, maxLon, maxLat }, utmZone: zone });
  if (!framing.ok) return null;
  const { utmZone, widthM, heightM } = framing.value.frame;
  const squareMm = widthM * heightM * 1e6;
  const shares = files.flatMap(partsOf).flatMap((file) => {
    if (file.kind === 'unusable') return [];
    const share = shareIn(file.box, area);
    return share === 0 ? [] : [{ file, share }];
  });
  const heights = shares.flatMap(({ file }) => (file.kind === 'heights' ? [file] : []));
  const pictures = shares.flatMap(({ file, share }) =>
    file.kind === 'picture' ? [{ file, squareMm: squareMmOf(file, share) }] : [],
  );
  if (heights.length === 0) return null;
  const finest = Math.min(...heights.map(({ cellMm }) => cellMm));
  const coarsest = Math.max(...heights.map(({ cellMm }) => cellMm));
  const hasCloseContours = contoursFor(finest, coarsest).intervalM === 1;
  const least = leastGridCellMm(framing.value.frame);
  // Pictures that lie over each other are stored once.
  const pictured = Math.min(
    squareMm,
    pictures.reduce((sum, picture) => sum + picture.squareMm, 0),
  );
  const treesHere = trees.filter((file) => file.kind !== 'unusable' && shareIn(file.box, area) > 0);
  const hasObjects =
    treesHere.length > 0 ||
    shares.some(({ file }) => file.kind === 'features' && file.holds.includes('building'));
  const hasCover = shares.some(({ file }) => file.kind === 'cover');
  const pixels = pictured / Math.min(...pictures.map(({ file }) => file.cellMm)) ** 2;
  const unpacked = pictures.reduce(
    (sum, { file: { packed, size } }) => sum + (packed === 'pixels' ? size[0] * size[1] : 0),
    0,
  );
  const featureBytes = shares.reduce(
    (sum, { file, share }) =>
      file.kind === 'features' ? sum + statSync(file.path).size * share : sum,
    0,
  );

  const pointsOf = (isEstimate: boolean): number =>
    heights.reduce(
      (sum, { points }) => sum + (points?.isEstimate === isEstimate ? points.count : 0),
      0,
    );

  const costOf = (quality: PackQuality): PackCost => {
    const isExact = quality === 'exact';
    // The map of heights of a smaller pack has no cells below a metre (`../steps/dem-utm.ts`), its grid does.
    const ownMm = isExact ? exactCell(heights, utmZone, area) : Math.max(1000, finest);
    const cellMm = hasObjects ? Math.min(ownMm, objectCellMm(quality, framing.value.frame)) : ownMm;
    const cells = squareMm / Math.max(least, cellMm) ** 2;
    const fineCells = isExact || finest >= 1000 ? 0 : squareMm / Math.max(least, finest) ** 2;
    const parts = [
      [GROUND, widthM * heightM],
      [CLOSE_CONTOURS, hasCloseContours ? widthM * heightM : 0],
      [isExact ? EXACT_HEIGHTS : HEIGHTS, cells],
      [EXACT_HEIGHTS, fineCells],
      [COVER, hasCover ? cells : 0],
      [isExact ? EXACT_PICTURE : PICTURE, pixels],
      [UNPACKED, unpacked],
      [FEATURES, featureBytes],
      [POINTS, pointsOf(false)],
      [UNSORTED_POINTS, pointsOf(true)],
    ] as const;
    const sum = (key: keyof typeof GROUND): number =>
      parts.reduce((total, [cost, amount]) => total + cost[key] * amount, 0);
    const packBytes = Math.round(2_000_000 + sum('packBytes'));
    return {
      packBytes,
      workBytes: packBytes + Math.round(sum('workBytes')),
      seconds: Math.round(START_SECONDS + sum('seconds')),
    };
  };
  // A file that only names others is not kept.
  const used = new Set(
    [...shares.map(({ file }) => file), ...treesHere].flatMap((file) =>
      file.isList ? [] : filesOfSet(file),
    ),
  );
  return {
    utmZone,
    widthM,
    heightM,
    exact: costOf('exact'),
    smaller: costOf('smaller'),
    originalBytes: [...used].reduce((sum, path) => sum + statSync(path).size, 0),
  };
}
