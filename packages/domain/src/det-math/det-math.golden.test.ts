import { expect, inject, test } from 'vitest';
import { detMathAnswers, detMathDigest, IDENTITY_ANSWERS } from '../testing/identity.ts';
import * as detMath from './index.ts';

declare module 'vitest' {
  /** Values that `vitest.config.ts` hands to the tests of `domain` (`test.provide`). */
  export interface ProvidedContext {
    /** The files `packages/domain/fixtures/det-math/<function>.vec` as hex, by function name. */
    detMathVectorsHex: Readonly<Record<string, string>>;
  }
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
    const answers = detMathAnswers(inject('detMathVectorsHex'));
    expect(Object.keys(inject('detMathVectorsHex')).toSorted((a, b) => (a < b ? -1 : 1))).toEqual(
      answers.map(({ name }) => name).toSorted((a, b) => (a < b ? -1 : 1)),
    );
    for (const { name, inputs, expected, actual } of answers) {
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
    expect(detMathDigest(inject('detMathVectorsHex'))).toBe(IDENTITY_ANSWERS.detMath);

    const both = new Float64Array(2);
    const different = detMathAnswers(inject('detMathVectorsHex'))
      .filter(({ name }) => name === 'sin' || name === 'cos')
      .flatMap(({ inputs }) => inputs)
      .filter(([x]) => {
        detMath.sinCos(x, both);
        return !Object.is(both[0], detMath.sin(x)) || !Object.is(both[1], detMath.cos(x));
      });
    expect(different).toEqual([]);
  },
);
