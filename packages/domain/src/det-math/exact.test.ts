import { expect, test } from 'vitest';
import { InvariantError } from '../core/errors.ts';
import * as exact from './exact.ts';

// The project's set-up file (packages/domain/src/testing/vitest-setup.ts) has installed the guard
// before this file runs, as for every test of an engine package (M0 plan 4.3, 10.1).

// eslint-disable-next-line local/exact-math-only-in-det-math -- SAFETY: this test reaches banned members on purpose, to prove that the guard makes each of them throw (M0 plan 10.1); nothing here computes a result.
const host: object = Math;

/** Calls the member `name` of `Math` with two arguments, as an engine that slipped past lint would. */
function callMath(name: string): unknown {
  const member: unknown = Reflect.get(host, name);
  if (typeof member !== 'function') throw new TypeError(`Math.${name} is not a function`);
  return Reflect.apply(member, host, [0.5, 2]);
}

test(
  'the 12 exact members give their exact results while the guard is installed',
  { tags: ['hot:detmath'] },
  () => {
    // Expected values follow from the definitions in ECMA-262, sections 21.3.2.x: each is exact.
    expect.soft(exact.abs(-3)).toBe(3);
    expect.soft(exact.sign(-0.5)).toBe(-1);
    expect.soft(exact.min(4, -2, 7)).toBe(-2);
    expect.soft(exact.max(4, -2, 7)).toBe(7);
    expect.soft(exact.floor(-1.5)).toBe(-2);
    expect.soft(exact.ceil(-1.5)).toBe(-1);
    expect.soft(exact.round(-1.5)).toBe(-1); // rounds half towards +Infinity
    expect.soft(exact.round(2.5)).toBe(3);
    expect.soft(exact.trunc(-1.7)).toBe(-1);
    expect.soft(exact.fround(0.1)).toBe(0.10000000149011612); // the nearest float32, widened
    expect.soft(exact.imul(0xffffffff, 5)).toBe(-5); // (2^32 - 1) * 5 mod 2^32 as int32
    expect.soft(exact.clz32(1)).toBe(31);
    expect.soft(exact.sqrt(2)).toBe(1.4142135623730951); // correctly rounded (IEEE 754)
    expect
      .soft(Object.keys(exact).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
      .toEqual([
        'abs',
        'ceil',
        'clz32',
        'floor',
        'fround',
        'imul',
        'max',
        'min',
        'round',
        'sign',
        'sqrt',
        'trunc',
      ]);
  },
);

test(
  'a banned Math member throws InvariantError det.math.banned under the guard',
  { tags: ['hot:detmath'] },
  () => {
    for (const name of ['sin', 'pow', 'hypot', 'random']) {
      let thrown: unknown;
      try {
        callMath(name);
      } catch (error) {
        thrown = error;
      }
      expect.soft(thrown, `Math.${name}`).toBeInstanceOf(InvariantError);
      expect
        .soft((thrown as InvariantError | undefined)?.code, `Math.${name}`)
        .toBe('det.math.banned');
    }
  },
);
