/**
 * The byte-order check of SIM-DET-08: typed arrays use the host's byte order, and every target is
 * little-endian.
 *
 * @remarks
 * Owns: `assertLittleEndian`, called once at the start of every runtime that writes typed arrays
 * into hashed or recorded bytes.
 * Does not own: multi-byte file fields; those are written with `DataView` and an explicit flag.
 * Runs in: every runtime. No DOM, no Node imports.
 */
import { InvariantError } from '../core/errors.ts';

/**
 * Checks that the host stores multi-byte numbers little-endian.
 *
 * @throws InvariantError `det.endian` on a big-endian host, where typed-array bytes would differ from
 *   every other runtime's.
 */
export function assertLittleEndian(): void {
  // INVARIANT: the low byte of the 16-bit value 1 comes first only on a little-endian host.
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) {
    throw new InvariantError('det.endian');
  }
}
