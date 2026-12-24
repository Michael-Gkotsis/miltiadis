import { expect, test } from 'vitest';
import { heightCmOf, heightTile, NO_HEIGHT_CM } from './quantise.ts';

test(
  'a height tile is exact to 1 cm below 655.35 m of relief, and to half its step above',
  { tags: ['determinism'] },
  () => {
    // Halves go up, also below zero.
    expect([1.004, 0.125, -0.125, -0.135].map(heightCmOf)).toEqual([100, 13, -12, -13]);

    const low = -12_345;
    const flat = heightTile(Int32Array.of(low, NO_HEIGHT_CM, low + 65_534, low + 1));
    expect(flat).toMatchObject({ base: low, shift: 0 });
    expect([...flat.cells]).toEqual([0, 0xffff, 65_534, 1]);

    // One centimetre more needs steps of 2 cm, because 65,535 says "no data".
    const heights = Int32Array.of(low, low + 65_535, NO_HEIGHT_CM, low + 3);
    const steep = heightTile(heights);
    expect(steep).toMatchObject({ base: low, shift: 1 });
    expect([...steep.cells]).toEqual([0, 32_768, 0xffff, 2]);
    expect(heightTile(Int32Array.of(-100_000, 900_000)).shift).toBe(4);

    const empty = heightTile(Int32Array.of(NO_HEIGHT_CM));
    expect(empty).toEqual({ cells: Uint16Array.of(0xffff), base: 0, shift: 0 });
    expect(() => heightTile(Int32Array.of(900_001))).toThrow('grid.height');
  },
);
