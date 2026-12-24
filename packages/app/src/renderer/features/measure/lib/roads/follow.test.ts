import type { Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { followRoads } from './follow.ts';

/** The tile at zoom 15 with its north-western corner at the crossing of 24.0051 E and 38.0005 N. */
const ZOOM = 15;
const [TILE_X, TILE_Y] = [18_568, 12_638];
const WORLD = 2 ** ZOOM * 4096;

type Point = readonly [x: number, y: number];

/** The place of a point of the first tile, by the formulas of Web Mercator. */
const placeOf = ([x, y]: Point): Geodetic => ({
  lonDeg: ((TILE_X * 4096 + x) / WORLD) * 360 - 180,
  latDeg: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (TILE_Y * 4096 + y)) / WORLD))) * 180) / Math.PI,
});

const varint = (value: number): number[] =>
  value < 128 ? [value] : [(value % 128) + 128, ...varint(Math.floor(value / 128))];
const part = (field: number, bytes: readonly number[]): number[] => [
  field * 8 + 2,
  ...varint(bytes.length),
  ...bytes,
];

/** A vector tile with `lines` in the layer `name`, written by the text of the specification. */
function tileOf(name: string, lines: readonly (readonly Point[])[]): number[] {
  const zigzag = (value: number): number[] => varint(value < 0 ? -2 * value - 1 : 2 * value);
  const features = lines.map((line) => {
    const steps = line.map(([x, y], i) => {
      const [px, py] = line[i - 1] ?? [0, 0];
      return [...zigzag(x - px), ...zigzag(y - py)];
    });
    const [first = [], ...others] = steps;
    const geometry = [9, ...first, ...varint(others.length * 8 + 2), ...others.flat()];
    return part(2, [...part(2, [0, 0]), 24, 2, ...part(4, geometry)]);
  });
  const named = part(1, [...new TextEncoder().encode(name)]);
  return part(3, [120, 2, ...named, ...features.flat(), 40, ...varint(4096)]);
}

/** Two tiles beside each other; a road runs through both, a little over the edge in each. */
const ROAD: readonly Point[] = [
  [1000, 2000],
  [1500, 1700],
  [2000, 2000],
  [3000, 2000],
  [4176, 2000],
];
const SIDE: readonly Point[] = [
  [2500, 2000],
  [2500, 3000],
];
const BEYOND: readonly Point[] = [
  [-80, 2000],
  [100, 2000],
  [900, 2300],
];
/** Over the road without a common point, as on a bridge. */
const BRIDGE: readonly Point[] = [
  [3500, 1500],
  [3500, 3000],
];
const tiles = {
  zoom: ZOOM,
  read: (x: number, y: number) => {
    const isFirst = x === TILE_X;
    const lines = isFirst ? [ROAD, SIDE, BRIDGE] : [BEYOND];
    const bytes =
      y === TILE_Y && (isFirst || x === TILE_X + 1)
        ? [...tileOf('water', [SIDE]), ...tileOf('road', lines)]
        : [];
    return Promise.resolve(new Uint8Array(bytes).buffer);
  },
};

/** The way in units of the first tile, whole numbers. */
const unitsOf = (places: readonly Geodetic[]): Point[] =>
  places.map(({ latDeg, lonDeg }) => {
    const y = (1 - Math.asinh(Math.tan((latDeg * Math.PI) / 180)) / Math.PI) / 2;
    return [
      Math.round(((lonDeg + 180) / 360) * WORLD - TILE_X * 4096),
      Math.round(y * WORLD - TILE_Y * 4096),
    ];
  });

test(
  'a rough line takes the bends of its road, over the edge of a tile and into a side road',
  { tags: ['hot:view'] },
  async () => {
    const follow = (...points: Point[]) => followRoads(tiles, [points.map(placeOf)], 30);

    // From beside the start to beyond the edge: every corner of the road, and no gap at the edge.
    const [far] = await follow([1000, 2060], [4700, 2150]);
    expect.soft(far?.isRoad).toBe(true);
    const line = unitsOf(far?.points ?? []);
    for (const corner of ROAD.slice(1, 4)) expect.soft(line).toContainEqual(corner);
    expect.soft(line.filter(([x]) => x > 4096 - 5 && x < 4096 + 5)).toHaveLength(1);

    // The side road ends on the middle of the road, where neither has a point of the other.
    const [side] = await follow([2050, 1960], [2450, 2900]);
    expect.soft(unitsOf(side?.points ?? [])).toContainEqual([2500, 2000]);

    // A bridge is no crossing, so there is no way; the leg is straight and says so. The one after it
    // goes on where it ended.
    const [over, on] = await follow([3000, 2000], [3500, 2900], [3500, 2500]);
    expect.soft(over?.isRoad).toBe(false);
    expect.soft(over?.points).toHaveLength(2);
    expect.soft(on?.isRoad).toBe(true);
    expect.soft(over?.points.at(-1)).toEqual(on?.points[0]);
  },
);

test(
  'a tile whose bytes end too early is refused, and a line across the country is left as it was drawn',
  { tags: ['hot:view'] },
  async () => {
    const cut = {
      zoom: ZOOM,
      read: () => Promise.resolve(new Uint8Array(tileOf('road', [ROAD]).slice(0, -9)).buffer),
    };
    const ends = [placeOf([1000, 2000]), placeOf([2000, 2000])];
    await expect.soft(followRoads(cut, [ends], 30)).rejects.toMatchObject({
      code: 'pack.tile-unknown',
    });
    const [far] = await followRoads(tiles, [[placeOf([0, 0]), { latDeg: 41, lonDeg: 23 }]], 30);
    expect.soft(far).toMatchObject({ isRoad: false, points: { length: 2 } });
  },
);
