import { expectTypeOf, test } from 'vitest';
import type { Brand } from './brand.ts';
import type { Result } from './result.ts';
import { err, ok } from './result.ts';

// Two units for the check; real brands are declared by the module that owns their casts (STD-TS-05).
type Mm = Brand<number, 'Mm'>;
type Cm = Brand<number, 'Cm'>;

test('brands do not mix and a Result narrows on ok', { tags: ['hot:detmath'] }, () => {
  expectTypeOf<Mm>().not.toExtend<Cm>();
  expectTypeOf<Cm>().not.toExtend<Mm>();
  expectTypeOf<number>().not.toExtend<Mm>();
  expectTypeOf<Mm>().toExtend<number>();

  const value = 3 as Mm;
  // @ts-expect-error: a plain number is not a branded unit
  const fromPlain: Mm = 3;
  // @ts-expect-error: millimetres are not centimetres
  const crossed: Cm = value;
  expectTypeOf(fromPlain).toEqualTypeOf<Mm>();
  expectTypeOf(crossed).toEqualTypeOf<Cm>();

  const result: Result<Mm, 'too-far'> = Number(value) > 0 ? ok(value) : err('too-far');
  if (result.ok) expectTypeOf(result.value).toEqualTypeOf<Mm>();
  else expectTypeOf(result.error).toEqualTypeOf<'too-far'>();
});
