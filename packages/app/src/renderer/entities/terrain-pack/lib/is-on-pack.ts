/**
 * Whether a place lies on a terrain pack.
 *
 * @remarks
 * Owns: the comparison with the box of the pack.
 * Does not own: whether the pack knows a height there.
 * Runs in: Electron renderer, without the DOM.
 */
import type { Geodetic, PackManifest } from '@miltiadis/domain';

export function isOnPack(
  { extentE7 }: Pick<PackManifest, 'extentE7'>,
  { latDeg, lonDeg }: Geodetic,
): boolean {
  const { minLatE7, maxLatE7, minLonE7, maxLonE7 } = extentE7;
  const [latE7, lonE7] = [latDeg * 1e7, lonDeg * 1e7];
  return latE7 >= minLatE7 && latE7 <= maxLatE7 && lonE7 >= minLonE7 && lonE7 <= maxLonE7;
}
