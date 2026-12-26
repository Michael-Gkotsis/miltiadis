/**
 * The heights of buildings and trees that nobody measured, before a pack is built (ADR-0094): what the files
 * of a planner say of them, and what is taken where they say nothing.
 *
 * @remarks
 * Owns: `estimatesOf`, the two typed heights and their first values.
 * Does not own: counting the buildings of a file (main) or their heights in the pack (`@miltiadis/packs`).
 * Runs in: Electron renderer.
 */
import type { NewPackFile } from '@/shared/api/index.ts';
import type { Box } from './area.ts';
import { errorMm, rolesOf, usableOf, type SaidRoles, type UsableFile } from './files.ts';

/** Buildings by what their files say of their height. */
export type BuildingCounts = NonNullable<Extract<NewPackFile, { kind: 'features' }>['buildings']>;

/** The two heights in metres, as they are typed. */
export interface TypedHeights {
  /** Of a building of which only the outline is known. */
  readonly typicalHeight: string;
  readonly floorHeight: string;
}

/** What is typed beforehand; the measurement behind it is in `docs/progress/M17-measurement.md`. */
export const USUAL_HEIGHTS: TypedHeights = { typicalHeight: '8', floorHeight: '3' };

/** The highest object that a pack holds. */
const MOST_MM = 63_500;

/** A typed height in whole millimetres; `null` when no building in a pack can have it. */
export function objectMm(text: string): number | null {
  const mm = errorMm(text);
  return mm !== null && mm <= MOST_MM ? mm : null;
}

/** The typed heights as a build takes them; `null` while one of them is wrong. */
export function buildingHeightsOf({ typicalHeight, floorHeight }: TypedHeights) {
  const [typicalMm, floorMm] = [objectMm(typicalHeight), objectMm(floorHeight)];
  return typicalMm === null || floorMm === null ? null : { typicalMm, floorMm };
}

/** Heights that a build took, as they are typed. */
export const typedHeightsOf = ({
  typicalMm,
  floorMm,
}: NonNullable<ReturnType<typeof buildingHeightsOf>>): TypedHeights => ({
  typicalHeight: String(typicalMm / 1000),
  floorHeight: String(floorMm / 1000),
});

/** What a pack will estimate. */
export interface Estimates {
  readonly hasBuildings: boolean;
  /** `null` when a file is too large to be counted beforehand. */
  readonly counts: BuildingCounts | null;
  /** The names of the files with the heights of trees. */
  readonly trees: readonly string[];
}

type WithBuildings = Extract<UsableFile, { kind: 'features' | 'drawing' }>;

const showsBuildings = (file: UsableFile): file is WithBuildings =>
  (file.kind === 'features' && file.holds.includes('building')) ||
  (file.kind === 'drawing' && file.layers.some(({ shapes }) => shapes === 'building'));

/**
 * What a pack of `files` in `area` will estimate; `null` for nothing: there are neither outlines of buildings
 * nor heights of trees, or the corners of a measured surface take in all of the area. Such a surface may still
 * have gaps, which the build fills with the usual heights.
 */
export function estimatesOf(
  files: readonly NewPackFile[],
  said: SaidRoles,
  area: Box | null,
): Estimates | null {
  const roles = rolesOf(files, said);
  const usable = usableOf(files);
  const isSurveyed = usable.some((file) => {
    const {
      id,
      box: [west, south, east, north],
    } = file;
    // Laser points give the heights of buildings and trees too.
    const isLaser = file.kind === 'heights' && file.from.startsWith('laser');
    return (
      (roles.get(id) === 'surface' || isLaser) &&
      area !== null &&
      west <= area[0] &&
      south <= area[1] &&
      east >= area[2] &&
      north >= area[3]
    );
  });
  const outlines = usable.flatMap((file) => (showsBuildings(file) ? [file.buildings] : []));
  const trees = usable.filter(({ id }) => roles.get(id) === 'canopy').map(({ name }) => name);
  if (isSurveyed || outlines.length + trees.length === 0) return null;
  const counted = outlines.filter((counts) => counts !== null);
  const sum = (key: keyof BuildingCounts): number =>
    counted.reduce((total, counts) => total + counts[key], 0);
  return {
    hasBuildings: outlines.length > 0,
    counts:
      counted.length < outlines.length
        ? null
        : {
            withHeight: sum('withHeight'),
            withFloors: sum('withFloors'),
            withNeither: sum('withNeither'),
          },
    trees,
  };
}
