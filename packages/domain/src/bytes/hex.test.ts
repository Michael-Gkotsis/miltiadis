import { expect, test } from 'vitest';
import { DataError } from '../core/errors.ts';
import { fromHex, toHex } from './hex.ts';

test(
  'toHex writes lower-case pairs and fromHex reads every byte value back',
  { tags: ['format'] },
  () => {
    // Expected text written by hand from the byte values.
    expect.soft(toHex(new Uint8Array([0x00, 0x01, 0x7f, 0x80, 0xab, 0xff]))).toBe('00017f80abff');
    expect.soft(toHex(new Uint8Array(0))).toBe('');
    const all = Uint8Array.from({ length: 256 }, (_, i) => i);
    const text = toHex(all);
    expect.soft(text).toMatch(/^[0-9a-f]{512}$/);
    const back = fromHex(text);
    expect.soft(back.ok && Array.from(back.value)).toEqual(Array.from(all));
  },
);

test(
  'fromHex refuses odd length, upper case and non-hex text with a DataError code',
  { tags: ['format'] },
  () => {
    const cases: readonly (readonly [string, string])[] = [
      ['abc', 'hex.odd-length'],
      ['AB', 'hex.bad-digit'], // the canonical form is lower case, so a file has one spelling
      ['0g', 'hex.bad-digit'],
      [' 0', 'hex.bad-digit'],
      ['0x00', 'hex.bad-digit'],
    ];
    for (const [input, code] of cases) {
      const result = fromHex(input);
      expect.soft(result.ok, JSON.stringify(input)).toBe(false);
      if (!result.ok) {
        expect.soft(result.error, JSON.stringify(input)).toBeInstanceOf(DataError);
        expect.soft(result.error.code, JSON.stringify(input)).toBe(code);
      }
    }
  },
);
