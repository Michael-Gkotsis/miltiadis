import type { TileArea } from '@miltiadis/domain/tiles';
import { expect, test } from 'vitest';
import { dressGround, type GroundParts } from './ground.ts';
import { ROOF_FLOATS, roofMesh, type RoofParts } from './roofs.ts';

/** A box as the ring of a tile, clockwise as it is drawn; a courtyard runs the other way. */
const box = (
  west: number,
  north: number,
  east: number,
  south: number,
): TileArea['rings'][number] => [
  [west, north],
  [east, north],
  [east, south],
  [west, south],
];
const area = (ring: TileArea['rings'][number], value: number | null = null): TileArea => ({
  rings: [ring],
  value,
});
/** UNITS: pixels on a side of a tile, each a metre. */
const SIDE = 128;
const grid = (heightAt: (x: number, y: number) => number): Float32Array =>
  Float32Array.from({ length: SIDE * SIDE }, (_, i) => heightAt(i % SIDE, Math.floor(i / SIDE)));

test(
  'woods are one smooth surface that meets the next tile, with no trees where a block stands',
  { tags: ['hot:tiles'] },
  () => {
    const dressed = (part: Partial<GroundParts>): Float32Array => {
      const parts = { ...EMPTY, heights: grid(() => 100), ...part };
      dressGround(parts);
      return parts.heights;
    };
    const EMPTY = { sidePx: SIDE, pixelM: 1, woods: [], blocks: [], measured: null, marginPx: 24 };
    expect.soft(dressed({})).toEqual(grid(() => 100));

    // Two pieces edge to edge, 12 m and 16 m high, over the eastern edge of the tile and into its margin.
    const pieces = [area(box(0.25, 0.25, 0.75, 0.75), 12), area(box(0.75, 0.25, 1.1875, 0.75), 16)];
    const house = area(box(0.4, 0.4, 0.5, 0.5));
    const wood = dressed({ woods: pieces, blocks: [house] });
    const row = Array.from({ length: SIDE }, (_, x) => (wood[70 * SIDE + x] ?? 0) - 100);
    expect.soft(row[5]).toBe(0);
    expect.soft(row[70]).toBeCloseTo(12, 1);
    // From one height to the other in many small steps, and never down between them.
    const steps = row.slice(70, 118).map((height, i, all) => height - (all[i - 1] ?? height));
    expect.soft(Math.min(...steps)).toBeGreaterThanOrEqual(-1e-4);
    expect.soft(Math.max(...steps)).toBeLessThan(0.4);
    expect.soft(wood[57 * SIDE + 57]).toBe(100);

    const east = dressed({ woods: [area(box(-0.1875, 0.25, 0.1875, 0.75), 16)] });
    const [last, first] = [row.at(-1) ?? 0, (east[70 * SIDE] ?? 0) - 100];
    expect.soft(Math.abs(last - first)).toBeLessThan(0.5);
  },
);

test(
  'a measured building with an outline goes off the ground with its ragged edge, and a tree beside it stays',
  { tags: ['hot:tiles'] },
  () => {
    const isIn = (x: number, y: number, [w, n, e, s]: readonly [number, number, number, number]) =>
      x >= w && x < e && y >= n && y < s;
    // The survey saw the house two metres further east than its outline, and a tree of eight metres near it.
    const heights = grid((x, y) => {
      if (isIn(x, y, [42, 40, 62, 60])) return 109;
      return isIn(x, y, [66, 44, 74, 52]) || isIn(x, y, [100, 100, 102, 102]) ? 106 : 100;
    });
    const outlines = [area(box(40 / SIDE, 40 / SIDE, 60 / SIDE, 60 / SIDE))];
    const measured = { outlines, bare: grid(() => 100) };
    dressGround({ heights, sidePx: SIDE, pixelM: 1, woods: [], blocks: [], measured, marginPx: 0 });
    const at = (x: number, y: number) => heights[y * SIDE + x];
    expect.soft([at(50, 50), at(61, 50)]).toEqual([100, 100]);
    expect.soft(at(70, 48)).toBe(106);
    // Far from every outline also what is narrow stays as it was measured.
    expect.soft(at(100, 100)).toBe(106);
  },
);

test(
  'a building stands with upright walls on its outline and a roof of the measured shape, once over two tiles',
  { tags: ['hot:tiles'] },
  () => {
    // A roof with its ridge in the middle, 6 m at the eaves and 10 m at the ridge; the survey blurs its edge.
    const ridge = (y: number): number => 10 - Math.abs(y + 0.5 - 50) * 0.4;
    const surface = grid((x, y) => {
      const isEdge = x === 30 || x === 69 || y === 40 || y === 59;
      if (x < 30 || x > 69 || y < 40 || y > 59) return 100;
      return isEdge ? 103 : 100 + ridge(y);
    });
    const outline: TileArea = {
      value: null,
      rings: [
        box(30 / SIDE, 40 / SIDE, 70 / SIDE, 60 / SIDE),
        box(0.36, 0.36, 0.42, 0.42).toReversed(),
      ],
    };
    const parts: RoofParts = {
      outlines: [outline],
      surface,
      bare: grid(() => 100),
      sidePx: SIDE,
      pixelM: 1,
      times: 1,
      from: [0, 0],
    };
    /** The triangles of roof and walls, in metres. */
    const read = (mesh: Float32Array | null) => {
      const [roofs, walls]: [number[][][], number[][][]] = [[], []];
      const corners = Array.from({ length: (mesh?.length ?? 0) / ROOF_FLOATS }, (_, i) =>
        Array.from(mesh?.subarray(i * ROOF_FLOATS, (i + 1) * ROOF_FLOATS) ?? []),
      );
      for (let i = 0; i < corners.length; i += 3) {
        const three = corners.slice(i, i + 3);
        const isUpright = areaM2(three) < 1e-6;
        // The hem at the edge of a tile has the light of a roof.
        if (!isUpright) roofs.push(three);
        else if (three.every(([, , , light = 0]) => light > 0)) walls.push(three);
      }
      return { roofs, walls };
    };
    const areaM2 = ([a = [], b = [], c = []]: number[][]): number => {
      const [ax = 0, ay = 0] = a;
      const [bx = 0, by = 0] = b;
      const [cx = 0, cy = 0] = c;
      return (Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2) * SIDE * SIDE;
    };
    const sum = (roofs: number[][][]): number => roofs.reduce((all, each) => all + areaM2(each), 0);

    const { roofs, walls } = read(roofMesh(parts));
    const builtM2 = 40 * 20 - (0.06 * SIDE) ** 2;
    expect.soft(sum(roofs)).toBeCloseTo(builtM2, 1);
    for (const [, y = 0, z = 0] of roofs.flat()) {
      // Not the 103 m of the blurred edge.
      expect(Math.abs(z - 100 - ridge(y * SIDE - 0.5))).toBeLessThan(1.1);
    }
    const onOutline = ([x = 0, y = 0]: number[]): boolean =>
      outline.rings.some((ring) => {
        const [[west, north] = [0, 0]] = ring.toSorted(([ax, ay], [bx, by]) => ax + ay - bx - by);
        const [east, south] = ring.toSorted(([ax, ay], [bx, by]) => bx + by - ax - ay)[0] ?? [0, 0];
        const near = (p: number, q: number): boolean => Math.abs(p - q) < 1e-6;
        return near(x, west) || near(x, east) || near(y, north) || near(y, south);
      });
    expect.soft(walls.length).toBeGreaterThan(100);
    expect.soft(walls.flat().every(onOutline)).toBe(true);
    expect.soft(Math.min(...walls.flat().map(([, , z = 0]) => z))).toBeLessThan(100);

    // Two of the four tiles inside this one have the same building between them, each its own part.
    const quarters = [0, 1].flatMap((x) =>
      [0, 1].map((y) => {
        const rings = outline.rings.map((ring) =>
          ring.map(([px, py]) => [px * 2 - x, py * 2 - y] as const),
        );
        return roofMesh({ ...parts, outlines: [{ rings, value: null }], times: 2, from: [x, y] });
      }),
    );
    const shares = quarters.map((mesh) => sum(read(mesh).roofs) / 4);
    expect.soft(shares.reduce((all, each) => all + each, 0)).toBeCloseTo(builtM2, 1);
    expect.soft(shares.map((share) => share > 0)).toEqual([true, false, true, false]);

    // A hall as large as the tile, whose outline goes on without end beyond it.
    const far = 2 ** 60;
    const hall = roofMesh({
      ...parts,
      outlines: [area(box(0, -far, 1, far))],
      surface: new Float32Array(400 * 400).fill(110),
      bare: new Float32Array(400 * 400).fill(100),
      sidePx: 400,
      pixelM: 8,
    });
    // Two triangles on each cell of the tile.
    expect.soft(hall?.length).toBeGreaterThanOrEqual(256 * 256 * 2 * 3 * ROOF_FLOATS);

    // A tile that was made to take minutes is refused.
    const zigzag = Array.from({ length: 8_000 }, (_, i) => [i % 2, 0.5 + i / 1e5] as const);
    expect
      .soft(() => roofMesh({ ...parts, surface: grid(() => 110), outlines: [area(zigzag)] }))
      .toThrow('pack.tile-unknown');

    // An outline with nothing on it is no building.
    expect.soft(roofMesh({ ...parts, surface: grid(() => 101) })).toBeNull();
    // Also right beside one that stands.
    const yard = area(box(70 / SIDE, 40 / SIDE, 90 / SIDE, 60 / SIDE));
    const both = roofMesh({ ...parts, outlines: [outline, yard] });
    expect.soft(sum(read(both).roofs)).toBeCloseTo(builtM2, 1);
    expect.soft(both?.every((each) => !Number.isNaN(each))).toBe(true);
  },
);
