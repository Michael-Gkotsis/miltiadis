import { expect, test } from 'vitest';
import { InvariantError } from '../core/errors.ts';
import * as detMath from './index.ts';

test(
  'an argument outside the domain of a float function throws det.domain and answers nothing',
  { tags: ['hot:detmath'] },
  () => {
    // The domains of M1 plan 4.1. The end of each domain itself is a row of the vector files.
    const beyond = { angle: 1_000_000.0000000001, power: 700.0000000000001 };
    const out = new Float64Array([7, 8]);
    const outside: Readonly<Record<string, readonly (readonly [number, number?])[]>> = {
      sin: [[beyond.angle], [-beyond.angle]],
      cos: [[beyond.angle], [-beyond.angle]],
      tan: [[beyond.angle], [-beyond.angle]],
      sinCos: [[beyond.angle], [-beyond.angle]],
      atan: [[-Infinity]],
      atan2: [
        [1, Infinity],
        [-Infinity, 1],
        [1, NaN],
      ],
      exp: [[beyond.power], [-beyond.power]],
      expm1: [[beyond.power], [-beyond.power]],
      log: [[0], [-0], [-5e-324]],
      log1p: [[-1], [-2]],
      sinh: [[beyond.power], [-beyond.power]],
      cosh: [[beyond.power], [-beyond.power]],
      asinh: [[beyond.power], [-beyond.power]],
      atanh: [[1], [-1]],
    };
    for (const [name, cases] of Object.entries(outside)) {
      // SAFETY: `sinCos` takes the array, `atan2` two numbers and every other function one; the case has them.
      const call = Reflect.get(detMath, name) as (a: number, b?: number | Float64Array) => unknown;
      for (const [a, b] of [...cases, [Infinity, 1] as const, [NaN, 1] as const]) {
        let thrown: unknown;
        try {
          call(a, name === 'sinCos' ? out : b);
        } catch (error) {
          thrown = error;
        }
        const row = `${name}(${String(a)}, ${String(b)})`;
        expect.soft(thrown, row).toBeInstanceOf(InvariantError);
        // The error names the function and never the argument, which may come from a coordinate.
        expect.soft(thrown, row).toMatchObject({ code: 'det.domain', data: { function: name } });
      }
    }
    expect([...out]).toEqual([7, 8]);
  },
);
