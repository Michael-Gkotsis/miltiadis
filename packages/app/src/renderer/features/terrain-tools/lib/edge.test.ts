import { packFrameOf, type Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { gridPointOf, placeOf } from '@/shared/lib/index.ts';
import { arcsBeyond, cutsOf, groundOfViews } from './edge.ts';

const frame = packFrameOf({
  frame: {
    utmZone: 35,
    hemisphere: 'N',
    originEastingM: 500_000,
    originNorthingM: 4_200_000,
    widthM: 10_000,
    heightM: 6000,
  },
});
const at = (eastM: number, northM: number): Geodetic => {
  const place = placeOf(frame, { xMm: eastM * 1000, yMm: northM * 1000 });
  if (place === null) throw new Error('not on the grid');
  return place;
};
const cuts = (places: readonly Geodetic[], radiusM: number) =>
  Object.fromEntries(
    [...cutsOf(frame, places, radiusM)].map(([side, missing]) => [side, Math.round(missing)]),
  );

test(
  'a view that reaches over the edge of the pack names each side and what is missing there',
  { tags: ['hot:view'] },
  () => {
    expect.soft(cuts([at(5000, 3000)], 2900)).toEqual({});
    expect.soft(cuts([at(1000, 1500)], 3500)).toEqual({ south: 2000, west: 2500 });
    // Of several places the most that is missing at each side; one off the pack has no view.
    const several = [at(1000, 3000), at(9500, 3000), at(12_000, 3000)];
    expect.soft(cuts(several, 2000)).toEqual({ east: 1500, west: 1000 });

    expect.soft(arcsBeyond(frame, at(5000, 3000), 2900)).toEqual([]);
    const arcs = arcsBeyond(frame, at(5000, 1500), 3500);
    // The south alone is cut, so the rest of the circle is one piece, all of it off the pack.
    expect.soft(arcs).toHaveLength(1);
    expect(arcs.flat().every((place) => gridPointOf(frame, place) === null)).toBe(true);

    // Another pack is offered when it holds the whole view, not only the part that is missing here.
    const [middle, south] = [at(5000, 3000), at(5000, 1500)];
    expect.soft(groundOfViews(frame, [middle], 2900)).toEqual([]);
    const ground = groundOfViews(frame, [middle, south], 2900);
    expect.soft(ground[0]).toEqual(south);
    const isHere = (place: Geodetic) => gridPointOf(frame, place) !== null;
    expect(new Set(ground.map(isHere))).toEqual(new Set([true, false]));
    expect(ground).toEqual(
      expect.arrayContaining([middle, ...arcsBeyond(frame, south, 2900).flat()]),
    );
  },
);
