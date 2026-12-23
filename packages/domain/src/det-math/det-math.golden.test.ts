import { expect, inject, test } from 'vitest';
import { fromHex, toHex } from '../bytes/hex.ts';
import { sha256 } from '../hash/sha256.ts';
import * as detMath from './index.ts';

declare module 'vitest' {
  /** Values that `vitest.config.ts` hands to the tests of `domain` (`test.provide`). */
  export interface ProvidedContext {
    /** The files `packages/domain/fixtures/det-math/<function>.vec` as hex, by function name. */
    detMathVectorsHex: Readonly<Record<string, string>>;
  }
}

/** The functions with a vector file, each over the numbers of one row before the expected value. */
const FUNCTIONS: Readonly<Record<string, (first: number, second: number) => number>> = {
  sin: detMath.sin,
  cos: detMath.cos,
  tan: detMath.tan,
  atan: detMath.atan,
  atan2: detMath.atan2,
  exp: detMath.exp,
  expm1: detMath.expm1,
  log: detMath.log,
  log1p: detMath.log1p,
  sinh: detMath.sinh,
  cosh: detMath.cosh,
  asinh: detMath.asinh,
  atanh: detMath.atanh,
};

/** One function's file, read, with what the function answers for each row. */
interface Answers {
  readonly name: string;
  readonly inputs: readonly (readonly [number, number])[];
  readonly expected: Float64Array;
  readonly actual: Float64Array;
}

/**
 * Reads a file of little-endian doubles: rows of an input and its correctly rounded result; the rows
 * of `atan2` start with two inputs, y and x (packages/tools/src/geo-data/gen-det-math-vectors.md).
 */
function answersOf(name: string): Answers {
  const bytes = fromHex(inject('detMathVectorsHex')[name] ?? '');
  if (!bytes.ok || bytes.value.length === 0) throw new Error(`no vector file of ${name}`);
  const view = new DataView(bytes.value.buffer, bytes.value.byteOffset, bytes.value.byteLength);
  const width = name === 'atan2' ? 3 : 2;
  const rows = view.byteLength / 8 / width;
  const at = (row: number, column: number): number =>
    view.getFloat64(8 * (row * width + column), true);
  const inputs = Array.from({ length: rows }, (_, row) => [at(row, 0), at(row, 1)] as const);
  const call = FUNCTIONS[name];
  if (call === undefined) throw new Error(`no function ${name}`);
  return {
    name,
    inputs,
    expected: Float64Array.from({ length: rows }, (_, row) => at(row, width - 1)),
    actual: Float64Array.from(inputs, ([first, second]) => call(first, second)),
  };
}

/** The place of each double in the order of all doubles, so that a difference counts units in the last place. */
function places(values: Float64Array): BigInt64Array {
  const bits = new BigInt64Array(values.buffer, values.byteOffset, values.length);
  return bits.map((b) => (b < 0n ? -0x8000_0000_0000_0000n - b : b));
}

test(
  'every float function is within one unit in the last place of the correctly rounded value, edges and hard cases included',
  { tags: ['hot:detmath'] },
  () => {
    expect(Object.keys(inject('detMathVectorsHex')).toSorted((a, b) => (a < b ? -1 : 1))).toEqual(
      Object.keys(FUNCTIONS).toSorted((a, b) => (a < b ? -1 : 1)),
    );
    for (const name of Object.keys(FUNCTIONS)) {
      const { inputs, expected, actual } = answersOf(name);
      expect.soft(inputs.length, name).toBe(2048);
      const want = places(expected);
      const have = places(actual);
      const wrong: string[] = [];
      want.forEach((place, row) => {
        const units = (have[row] ?? 0n) - place;
        // A zero has the sign of the exact value too: -0 and 0 lie in the same place.
        const isZeroWrong = place === 0n && !Object.is(actual[row], expected[row]);
        if (units > 1n || units < -1n || isZeroWrong) {
          wrong.push(
            `row ${String(row)}: ${name}(${String(inputs[row])}) is ${String(actual[row])}, not ${String(expected[row])}`,
          );
        }
      });
      expect.soft(wrong, name).toEqual([]);
    }
  },
);

test(
  'the float functions give the same bits on every runtime, and sinCos the bits of sin and cos',
  { tags: ['determinism'] },
  () => {
    const outputs = Object.keys(FUNCTIONS).map((name) => answersOf(name));
    const all = new Float64Array(outputs.reduce((sum, { actual }) => sum + actual.length, 0));
    let offset = 0;
    for (const { actual } of outputs) {
      all.set(actual, offset);
      offset += actual.length;
    }
    // The known answer was written by the first run, on Node 24 (Linux, x64), once the accuracy test
    // passed. No output is a NaN, so the bytes are the same wherever the values are (SIM-DET-08).
    expect(toHex(sha256(new Uint8Array(all.buffer)))).toBe(
      'c7ae646c2c47fec18fd4a95b1de5bdd3740acf77ab7f9c7a20b4176758cb879d',
    );

    const both = new Float64Array(2);
    const different = outputs
      .filter(({ name }) => name === 'sin' || name === 'cos')
      .flatMap(({ inputs }) => inputs)
      .filter(([x]) => {
        detMath.sinCos(x, both);
        return !Object.is(both[0], detMath.sin(x)) || !Object.is(both[1], detMath.cos(x));
      });
    expect(different).toEqual([]);
  },
);
