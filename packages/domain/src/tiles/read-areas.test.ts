import { expect, test } from 'vitest';
import { readAreas } from './read-areas.ts';
import { WireWriter } from './wire.ts';

test(
  'the areas of a layer have their rings in the square of the tile, and the number of their attribute',
  { tags: ['hot:tiles'] },
  () => {
    const text = (value: string) => Uint8Array.from(value, (letter) => letter.charCodeAt(0));
    const message = (write: (out: WireWriter) => void): Uint8Array => {
      const out = new WireWriter();
      write(out);
      return out.bytes.slice();
    };
    /** Rings of steps from the corner before, as the format writes them. */
    const area = (type: number, tags: readonly number[], rings: readonly (readonly number[])[]) =>
      message((out) => {
        out.part(
          2,
          message((list) => {
            tags.forEach((tag) => {
              list.varint(tag);
            });
          }),
        );
        out.number(3, type);
        out.part(
          4,
          message((geometry) => {
            for (const [x = 0, y = 0, ...others] of rings) {
              geometry.varint(9);
              geometry.signed(x);
              geometry.signed(y);
              geometry.varint((others.length / 2) * 8 + 2);
              others.forEach((step) => {
                geometry.signed(step);
              });
              geometry.varint(15);
            }
          }),
        );
      });
    const layer = (name: string, features: readonly Uint8Array[]) =>
      message((out) => {
        out.part(
          3,
          message((of) => {
            of.part(1, text(name));
            for (const feature of features) of.part(2, feature);
            for (const key of ['basis', 'height_m']) of.part(3, text(key));
            of.part(
              4,
              message((value) => {
                value.part(1, text('withFloors'));
              }),
            );
            of.part(
              4,
              message((value) => {
                value.number(5, 12);
              }),
            );
            of.number(5, 100);
          }),
        );
      });
    const house = area(
      3,
      [0, 0, 1, 1],
      [
        [10, 20, 40, 0, 0, 40, -40, 0],
        [10, -30, 0, 10, 10, 0],
      ],
    );
    const bare = area(3, [0, 0], [[0, 0, 10, 0, 0, 10]]);
    const line = area(2, [], [[0, 0, 10, 0]]);
    const tile = Uint8Array.from([
      ...layer('road', [bare]),
      ...layer('buildings', [house, line, bare]),
    ]);

    const [first, second, ...others] = readAreas(tile, 'buildings', 'height_m');
    expect.soft(others).toEqual([]);
    expect.soft(first?.value).toBe(12);
    expect.soft(first?.rings).toEqual([
      [
        [0.1, 0.2],
        [0.5, 0.2],
        [0.5, 0.6],
        [0.1, 0.6],
      ],
      [
        [0.2, 0.3],
        [0.2, 0.4],
        [0.3, 0.4],
      ],
    ]);
    expect.soft(second?.value).toBeNull();
    expect.soft(readAreas(tile, 'woods')).toEqual([]);
    expect(() => readAreas(tile.subarray(0, 40), 'road')).toThrow('pack.tile-unknown');
  },
);
