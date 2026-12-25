/**
 * Vector tiles for tests, written by the text of the specification.
 *
 * @remarks
 * Owns: `tileLayer`, one layer of a tile as bytes; the layers of a tile stand one after another.
 * Does not own: reading them (`vector-tile.ts`).
 * Runs in: Node 24 (Vitest).
 */
import type { TilePoint } from './vector-tile.ts';

interface FeatureToWrite {
  readonly type: 1 | 2 | 3;
  readonly paths: readonly (readonly TilePoint[])[];
  readonly properties?: Readonly<Record<string, string>>;
}

const varint = (value: number): number[] =>
  value < 128 ? [value] : [(value % 128) + 128, ...varint(Math.floor(value / 128))];
const zigzag = (value: number): number[] => varint(value < 0 ? -2 * value - 1 : 2 * value);
const part = (field: number, bytes: readonly number[]): number[] => [
  field * 8 + 2,
  ...varint(bytes.length),
  ...bytes,
];
const text = (field: number, value: string): number[] =>
  part(field, [...new TextEncoder().encode(value)]);

export function tileLayer(name: string, features: readonly FeatureToWrite[]): number[] {
  const keys: string[] = [];
  const values: string[] = [];
  const indexIn = (list: string[], value: string): number => {
    if (!list.includes(value)) list.push(value);
    return list.indexOf(value);
  };
  const written = features.flatMap(({ type, paths, properties = {} }) => {
    let [px, py] = [0, 0];
    const geometry = paths.flatMap((path) => {
      const steps = path.map(([x, y]) => {
        const step = [...zigzag(x - px), ...zigzag(y - py)];
        [px, py] = [x, y];
        return step;
      });
      const [first = [], ...others] = steps;
      const lines = others.length === 0 ? [] : [...varint(others.length * 8 + 2), ...others.flat()];
      return [9, ...first, ...lines, ...(type === 3 ? [15] : [])];
    });
    const tags = Object.entries(properties).flatMap(([key, value]) => [
      ...varint(indexIn(keys, key)),
      ...varint(indexIn(values, value)),
    ]);
    return part(2, [...part(2, tags), 24, type, ...part(4, geometry)]);
  });
  const names = keys.flatMap((key) => text(3, key));
  const texts = values.flatMap((value) => part(4, text(1, value)));
  return part(3, [120, 2, ...text(1, name), ...written, ...names, ...texts, 40, ...varint(4096)]);
}
