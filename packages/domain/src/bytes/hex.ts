/**
 * Hexadecimal text for bytes: digests, known-answer vectors and canonical files.
 *
 * @remarks
 * Owns: `toHex` and `fromHex`, and the canonical hex form: two lower-case digits per byte, no prefix,
 * no separators.
 * Does not own: other encodings (Base64 and the rest are not used in canonical files).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: one spelling per byte string, so text that holds hex is byte-stable on a round trip.
 * `fromHex` refuses upper case instead of accepting it. Test: `hex.test.ts`.
 */
import { DataError } from '../core/errors.ts';
import type { Result } from '../core/result.ts';
import { err, ok } from '../core/result.ts';

const DIGITS = '0123456789abcdef';

/** Writes `bytes` as lower-case hexadecimal, two digits per byte. An empty array gives `''`. */
export function toHex(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += DIGITS.charAt(byte >>> 4) + DIGITS.charAt(byte & 0xf);
  return text;
}

/** The value of one lower-case hex digit, or -1. */
function digit(code: number): number {
  if (code >= 0x30 && code <= 0x39) return code - 0x30; // 0-9
  if (code >= 0x61 && code <= 0x66) return code - 0x61 + 10; // a-f
  return -1;
}

/**
 * Reads lower-case hexadecimal text, two digits per byte.
 *
 * @returns The bytes, or a `DataError` with code `hex.odd-length` (an odd number of characters) or
 *   `hex.bad-digit` (any character other than `0-9` and `a-f`; its `data.index` is the position).
 */
export function fromHex(hex: string): Result<Uint8Array, DataError> {
  if (hex.length % 2 !== 0) {
    return err(new DataError('hex.odd-length', {}, { data: { length: hex.length } }));
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    const high = digit(hex.charCodeAt(2 * i));
    const low = digit(hex.charCodeAt(2 * i + 1));
    if (high < 0 || low < 0) {
      return err(
        new DataError('hex.bad-digit', {}, { data: { index: high < 0 ? 2 * i : 2 * i + 1 } }),
      );
    }
    bytes[i] = (high << 4) | low;
  }
  return ok(bytes);
}
