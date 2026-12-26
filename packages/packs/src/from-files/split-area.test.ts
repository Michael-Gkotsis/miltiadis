import { GeoStatus, tmForward, utmZoneOf } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { frame, type Frame } from '../steps/frame.ts';
import { leastGridCellMm } from '../steps/grid.ts';
import type { Box } from './inspect.ts';
import { largestSideM, splitArea, type AreaPart } from './split-area.ts';

function split(area: Box, mostM = largestSideM(2000)): AreaPart[] {
  const parts = splitArea(area, mostM);
  if (!parts.ok) throw parts.error;
  return parts.value;
}

/** Whether `part` holds the place, which lies in the zone of the part. */
function holds({ frame: own }: AreaPart, latDeg: number, lonDeg: number): boolean {
  const zone = utmZoneOf({ latDeg, lonDeg });
  if (!zone.ok || zone.value !== own.utmZone || latDeg < 0 !== (own.hemisphere === 'S'))
    return false;
  const out = new Float64Array(4);
  if (tmForward(zone.value * 6 - 183, latDeg < 0, latDeg, lonDeg, out) !== GeoStatus.Ok)
    return false;
  const [x = 0, y = 0] = out;
  const [east, north] = [x - own.originEastingM, y - own.originNorthingM];
  return east >= 0 && east <= own.widthM && north >= 0 && north <= own.heightM;
}

/** The ground that two frames of one grid share, in square metres. */
function shared(a: Frame, b: Frame): number {
  const along = (from: number, side: number, other: number, otherSide: number): number =>
    Math.max(0, Math.min(from + side, other + otherSide) - Math.max(from, other));
  return (
    along(a.originEastingM, a.widthM, b.originEastingM, b.widthM) *
    along(a.originNorthingM, a.heightM, b.originNorthingM, b.heightM)
  );
}

test(
  'packs of a large area cover all of it in its zones, none larger than asked for and none over another of its zone',
  { tags: ['hot:geo'] },
  () => {
    const areas: readonly (readonly [Box, number, readonly number[]])[] = [
      // Over a border of zones.
      [[22.9, 40.4, 25.1, 41.75], largestSideM(2000), [34, 35]],
      // A long one, whose western edge leans over 20 km in its grid.
      [[18.1, 34, 23.9, 42], largestSideM(2000), [34]],
      // The zone of south-west Norway reaches over that beside it.
      [[4, 55, 7, 65], largestSideM(2000), [31, 32]],
      // Over the equator.
      [[30.5, -1.2, 31.9, 0.9], largestSideM(2000), [36]],
      // Fine heights: smaller packs.
      [[23, 38, 23.99, 38.9], largestSideM(1000), [34]],
    ];
    for (const [area, mostM, zones] of areas) {
      const parts = split(area, mostM);
      expect([...new Set(parts.map(({ frame: own }) => own.utmZone))].sort()).toEqual(zones);
      for (const { frame: own, box } of parts) {
        expect(Math.max(own.widthM, own.heightM)).toBeLessThanOrEqual(mostM);
        const [minLon, minLat, maxLon, maxLat] = box;
        const again = frame({ extent: { minLon, minLat, maxLon, maxLat }, utmZone: own.utmZone });
        // The origin and sides, all multiples of 512 m, are those that the build finds again.
        expect(again.ok && again.value.frame).toEqual(own);
      }
      const [west, south, east, north] = area;
      const uncovered: string[] = [];
      for (let i = 0; i <= 40; i += 1) {
        for (let j = 0; j <= 40; j += 1) {
          const at = [south + ((north - south) * j) / 40, west + ((east - west) * i) / 40] as const;
          if (!parts.some((part) => holds(part, ...at))) uncovered.push(at.join(' '));
        }
      }
      expect(uncovered).toEqual([]);
      const one = parts.filter(
        ({ frame: own }) => own.utmZone === zones[0] && own.hemisphere === 'N',
      );
      if (zones[0] === 31) continue; // Two pieces of this zone lie one above the other.
      for (const [i, a] of one.entries()) {
        for (const b of one.slice(i + 1)) expect(shared(a.frame, b.frame)).toBe(0);
      }
    }

    // What fits stays one pack, over a border of zones too, and is framed as it always was.
    const small: Box = [23.6, 40.8, 24.4, 41.4];
    expect(split(small)).toMatchObject([{ box: small, frame: { utmZone: 35 } }]);
    // The side that has room for the cells of the files.
    expect(largestSideM(2000)).toBe(99_840);
    const side = largestSideM(1000);
    const square = (sideM: number): Frame =>
      ({
        ...split(small)[0]?.frame,
        widthM: sideM,
        heightM: sideM,
      }) as Frame;
    expect([leastGridCellMm(square(side)), leastGridCellMm(square(side + 512))]).toEqual([
      1000, 2000,
    ]);

    const code = (area: Box, mostM = 99_840) => {
      const refused = splitArea(area, mostM);
      return refused.ok ? null : refused.error.code;
    };
    expect(code([20, 83, 26, 85])).toBe('pack.extent-out-of-zone');
    // At the outer edge of that wider zone no pack can be, and the area is not left with a hole.
    expect(code([2, 55, 7, 65])).toBe('pack.extent-out-of-zone');
    expect(code([0, 35, 30, 55], 20_480)).toBe('pack.extent-too-large');
  },
);
