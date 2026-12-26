import { expect, test } from 'vitest';
import { abs, floor, max, round } from '../det-math/exact.ts';
import { boxOf, boxShape, cut, outsideOf, type Convex } from './convex.ts';
import { enlargeHeights, fillHeights, layPixels } from './join-pixels.ts';
import { frameGround, sharesOf } from './ground.ts';
import { joinVectorTiles } from './join-vector.ts';
import { eachField, WireWriter } from './wire.ts';

const west = boxShape({ west: -1, north: -1, east: 0.5, south: 2 });
const east = boxShape({ west: 0.5, north: -1, east: 2, south: 2 });

type Path = readonly (readonly [number, number])[];

/** A tile of one layer `road` whose features have one attribute, `name`. */
function tile(features: readonly { type: number; path: Path; name: string }[]): Uint8Array {
  const text = (value: string) => Uint8Array.from(value, (letter) => letter.charCodeAt(0));
  const layer = new WireWriter();
  layer.part(1, text('road'));
  for (const [i, { type, path }] of features.entries()) {
    const [feature, tags, geometry] = [new WireWriter(), new WireWriter(), new WireWriter()];
    tags.varint(0);
    tags.varint(i);
    let [x, y] = [0, 0];
    for (const [j, [px, py]] of path.entries()) {
      if (j === 0) geometry.varint(9);
      if (j === 1) geometry.varint((path.length - 1) * 8 + 2);
      geometry.signed(px - x);
      geometry.signed(py - y);
      [x, y] = [px, py];
    }
    if (type === 3) geometry.varint(15);
    feature.part(2, tags.bytes);
    feature.number(3, type);
    feature.part(4, geometry.bytes);
    layer.part(2, feature.bytes);
  }
  layer.part(3, text('name'));
  for (const { name } of features) {
    const value = new WireWriter();
    value.part(1, text(name));
    layer.part(4, value.bytes);
  }
  layer.number(5, 4096);
  const out = new WireWriter();
  out.part(3, layer.bytes);
  return out.bytes.slice();
}

/** What a tile holds: of each feature its name, and the points of its one path. */
function read(bytes: Uint8Array): readonly (readonly [string, Path])[] {
  const [names, found]: [string[], [number, Path][]] = [[], []];
  eachField(bytes, (_, message) => {
    eachField(message.part(), (field, layer) => {
      if (field === 4) {
        eachField(layer.part(), (__, value) => {
          names.push(String.fromCharCode(...value.part()));
          return true;
        });
      } else if (field === 2) {
        let name = -1;
        const path: [number, number][] = [];
        eachField(layer.part(), (part, feature) => {
          if (part === 2) name = feature.part()[1] ?? -1;
          else if (part === 4) {
            const steps: number[] = [];
            eachVarint(feature.part(), (value) => steps.push(value));
            let [x, y, i] = [0, 0, 0];
            while (i < steps.length) {
              const command = steps[i] ?? 0;
              i += 1;
              for (let n = command & 7 & 3 ? command >> 3 : 0; n > 0 && command !== 15; n -= 1) {
                const [dx = 0, dy = 0] = steps
                  .slice(i, i + 2)
                  .map((v) => (v % 2 ? -(v + 1) / 2 : v / 2));
                [x, y, i] = [x + dx, y + dy, i + 2];
                path.push([x, y]);
              }
            }
          } else return false;
          return true;
        });
        found.push([name, path]);
      } else return false;
      return true;
    });
    return true;
  });
  return found.map(([name, path]) => [names[name] ?? '', path]);
}

function eachVarint(bytes: Uint8Array, onValue: (value: number) => void): void {
  let [value, scale] = [0, 1];
  for (const byte of bytes) {
    value += (byte & 127) * scale;
    scale *= 128;
    if (byte < 128) {
      onValue(value);
      [value, scale] = [0, 1];
    }
  }
}

test(
  'features of two packs are cut where their ground meets, and keep their attributes',
  { tags: ['hot:tiles'] },
  () => {
    const line = (y: number): Path => [
      [0, y],
      [4096, y],
    ];
    const whole: Path = [
      [100, 900],
      [200, 950],
    ];
    const square: Path = [
      [1024, 1024],
      [3072, 1024],
      [3072, 3072],
      [1024, 3072],
    ];
    const first = tile([
      { type: 2, path: line(100), name: 'north' },
      { type: 2, path: whole, name: 'whole' },
      { type: 1, path: [[3000, 5]], name: 'gone' },
    ]);
    const second = tile([
      { type: 2, path: line(100), name: 'NORTH' },
      { type: 3, path: square, name: 'wood' },
    ]);
    const parts = [
      { bytes: first, depth: 0, place: [0, 0], areas: [west] },
      { bytes: second, depth: 0, place: [0, 0], areas: [east] },
    ] as const;
    const [north, copied, other, wood, ...none] = read(joinVectorTiles(parts));
    // One road goes on where the other ends: no gap, and nothing twice.
    expect.soft(north).toEqual([
      'north',
      [
        [0, 100],
        [2048, 100],
      ],
    ]);
    expect.soft(copied).toEqual(['whole', whole]);
    expect.soft(other).toEqual([
      'NORTH',
      [
        [2048, 100],
        [4096, 100],
      ],
    ]);
    expect.soft(wood?.[0]).toBe('wood');
    expect
      .soft(new Set(wood?.[1].map(String)))
      .toEqual(new Set(['2048,1024', '3072,1024', '3072,3072', '2048,3072']));
    expect.soft(none).toEqual([]);

    // A part of a coarser tile: the south-east quarter, twice as large.
    const [part] = read(joinVectorTiles([{ bytes: second, depth: 1, place: [1, 1], areas: null }]));
    expect.soft(part?.[0]).toBe('wood');
    // It reaches over the edges by 1/16 of the tile, so that no outline shows there.
    expect
      .soft(boxOf(part?.[1] ?? []))
      .toEqual({ west: -256, north: -256, east: 2048, south: 2048 });

    // SECURITY: a part that says it is longer than the tile.
    const cutShort = {
      bytes: first.subarray(0, 40),
      depth: 0,
      place: [0, 0],
      areas: null,
    } as const;
    expect(() => joinVectorTiles([cutShort])).toThrow('pack.tile-unknown');
    // And one whose layer has a name longer than a call takes arguments.
    const [layer, long] = [new WireWriter(), new WireWriter()];
    layer.part(1, new Uint8Array(200_000));
    long.part(3, layer.bytes);
    const named = { ...cutShort, bytes: long.bytes };
    expect(joinVectorTiles([named])).toHaveLength(0);
    // Nor is a road of so many points one, which only a cut looks at whole.
    const winding = Array.from({ length: 150_000 }, (_, i) => [i % 4096, i % 7] as const);
    const road = tile([{ type: 2, path: winding, name: 'long' }]);
    const cutRoad = { bytes: road, depth: 0, place: [0, 0], areas: [west] } as const;
    expect(joinVectorTiles([cutRoad]).length).toBeGreaterThan(100_000);
  },
);

const areaOf = (shape: Convex): number =>
  abs(
    shape.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = shape[(i + 1) % shape.length] ?? [x, y];
      return sum + (x * nextY - nextX * y) / 2;
    }, 0),
  );

test(
  'ground is shared out without gap or overlap, and pixels, heights and what lies beyond follow it',
  { tags: ['hot:tiles'] },
  () => {
    // Two frames that lean over a tile and share ground: each pixel is of one of them or of none.
    const box = { west: 0, north: 0, east: 1, south: 1 };
    const left: Convex = [
      [-0.2, -0.1],
      [0.55, 0.05],
      [0.45, 0.8],
      [-0.3, 0.7],
    ];
    const right: Convex = [
      [0.4, 0.02],
      [1.3, 0.1],
      [1.2, 0.9],
      [0.35, 0.75],
    ];
    const ofLeft = cut([boxShape(box)], [left]);
    const ofRight = cut(ofLeft.outside, [right]);
    const side = 64;
    const count = new Uint32Array(side * side);
    for (const areas of [ofLeft.inside, ofRight.inside, outsideOf(box, [left, right])]) {
      const laid = new Uint32Array(side * side);
      for (const area of areas) {
        const one = new Uint32Array(side * side);
        layPixels(one, new Uint32Array(side * side).fill(1), side, [area]);
        for (const [i, value] of one.entries()) laid[i] = (laid[i] ?? 0) + value;
      }
      for (const [i, value] of laid.entries()) count[i] = (count[i] ?? 0) + value;
    }
    expect(new Set(count)).toEqual(new Set([1]));

    // Packs that share a side of the zone, one of them only a part of it: no strip between them, though the side is
    // bent on the map by 165 m.
    const frame = { utmZone: 34, hemisphere: 'N', widthM: 99_840, heightM: 99_840 } as const;
    const [south, north] = [
      { ...frame, originEastingM: 700_416, originNorthingM: 4_200_448 },
      { ...frame, originEastingM: 712_704, originNorthingM: 4_300_288, widthM: 61_440 },
    ].map((each) => frameGround({ frame: each })(18));
    if (south === undefined || north === undefined) throw new Error('two frames');
    const z = 18;
    const uncovered = north.slice(0, 12).map(([from = [0, 0], to = [0, 0]]) => {
      const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] as const;
      const at = [z, floor(middle[0] * (1 << z)), floor(middle[1] * (1 << z))] as const;
      const all = sharesOf([south, north], at).flatMap(({ areas }) => areas ?? [boxShape(box)]);
      return outsideOf(box, all).reduce((sum, piece) => sum + areaOf(piece), 0);
    });
    // In shares of a tile that is some 120 m wide. Where only one of them has a corner, half a metre of it.
    expect(uncovered[0]).toBeLessThan(0.5 / 120);
    expect(max(...uncovered.slice(1))).toBeLessThan(1e-8);

    // 100 m and one metre more with each pixel eastward, in the terrarium code.
    const code = (metres: number): number => {
      const value = round((metres + 32_768) * 256);
      return (0xff000000 | ((value & 255) << 16) | (value & 0xff00) | (value >> 16)) >>> 0;
    };
    const slope = Uint32Array.from({ length: 64 }, (_, i) => code(100 + (i % 8)));
    const part = enlargeHeights(slope, 8, { depth: 1, place: [1, 0] });
    expect([...part.subarray(0, 3)]).toEqual([103.75, 104.25, 104.75].map(code));

    // Beyond the ground the heights go on for two pixels, then lie at 0 m.
    const cutOff = new Uint32Array(64);
    layPixels(cutOff, slope, 8, [west]);
    fillHeights(cutOff, 8);
    expect([...cutOff.subarray(0, 8)]).toEqual([100, 101, 102, 103, 103, 103, 0, 0].map(code));
  },
);
