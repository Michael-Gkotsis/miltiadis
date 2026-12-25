/**
 * What the heights of the open pack rest on: their cell, their sources and what stands on the ground.
 *
 * @remarks
 * Owns: reading them from the manifests of the pack and of the heights added to it.
 * Does not own: the words (`../ui/data-line.tsx`) or the manifests (`@miltiadis/domain`).
 * Runs in: Electron renderer.
 */
import type { PackManifest, TerrainPatch } from '@miltiadis/domain';

/** A source of heights. `errorMm` is null when it states none. */
export interface HeightSource {
  readonly title: string;
  readonly errorMm: number | null;
  /** A rule or a model gave them; nobody measured them. */
  readonly isEstimate: boolean;
}

/** Side of a cell of the finest heights that the pack holds, in millimetres. */
export function heightCellMm(manifest: PackManifest): number {
  const grid = manifest.analysisGrid;
  const heights = grid?.layers.find(({ key }) => key === 'elevation');
  return (grid?.frame.cellMm ?? 1000) * 2 ** (heights?.nativeLevel ?? 0);
}

/** Heights that were added stand first, the newest before all, since they lie on top. */
export function heightSources(
  manifest: PackManifest,
  patches: readonly TerrainPatch[],
): HeightSource[] {
  const heights = manifest.analysisGrid?.layers.find(({ key }) => key === 'elevation');
  const own = manifest.sources;
  const of = ({
    title,
    verticalErrorMm,
    isEstimate = false,
  }: Pick<(typeof own)[number], 'title' | 'verticalErrorMm'> & {
    readonly isEstimate?: boolean;
  }): HeightSource => ({ title, errorMm: verticalErrorMm, isEstimate });
  return [
    ...patches.map(({ source }) => of(source)).reverse(),
    ...(heights?.sourceIxs ?? []).flatMap((ix) => (own[ix] === undefined ? [] : [of(own[ix])])),
  ];
}

/** Whether the pack knows the heights of what stands on the ground. */
export function hasObjects(manifest: PackManifest): boolean {
  return manifest.analysisGrid?.layers.some(({ key }) => key === 'surface') ?? false;
}
