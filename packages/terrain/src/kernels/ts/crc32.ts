/**
 * CRC-32 as zlib and PNG compute it: the TypeScript twin of `crates/tk-core/src/crc32.rs` (M2 plan 3.2).
 *
 * @remarks
 * Owns: `crc32Ts`.
 * Does not own: a content hash, which is SHA-256: a CRC finds damage, not intent.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: integers only. Test: `tile-codec.parity.test.ts`.
 */

const TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let c = byte;
  for (let bit = 0; bit < 8; bit += 1) c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

/** The CRC-32 of `bytes`: `0xCBF43926` for the ASCII digits 1 to 9. */
export function crc32Ts(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ (TABLE[(crc ^ byte) & 0xff] ?? 0);
  return ~crc >>> 0;
}
