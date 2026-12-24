/**
 * The figures of a catalogue row as a person reads them (M1 plan 8).
 *
 * @remarks
 * Owns: the size on the ground of a pack's box and the size of its files in a unit.
 * Does not own: the number format (`shared/lib`) or the unit names (the messages).
 * Runs in: Electron renderer.
 */
import { geodesicInverse, type ExtentE7 } from '@miltiadis/domain';

/** The length of the box's middle line from west to east, and of its west side, in metres. */
export function extentOnGround(extent: ExtentE7): { widthM: number; heightM: number } | null {
  const west = extent.minLonE7 / 1e7;
  const east = extent.maxLonE7 / 1e7;
  const south = extent.minLatE7 / 1e7;
  const north = extent.maxLatE7 / 1e7;
  const middle = (south + north) / 2;
  const width = geodesicInverse({ latDeg: middle, lonDeg: west }, { latDeg: middle, lonDeg: east });
  const height = geodesicInverse({ latDeg: south, lonDeg: west }, { latDeg: north, lonDeg: west });
  return width.ok && height.ok
    ? { widthM: width.value.distanceM, heightM: height.value.distanceM }
    : null;
}

/** A size in the largest decimal unit of which there is at least one, from kilobytes up. */
export function sizeInUnits(bytes: number): { value: number; unit: 'kb' | 'mb' | 'gb' } {
  if (bytes >= 1e9) return { value: bytes / 1e9, unit: 'gb' };
  if (bytes >= 1e6) return { value: bytes / 1e6, unit: 'mb' };
  return { value: bytes / 1e3, unit: 'kb' };
}
