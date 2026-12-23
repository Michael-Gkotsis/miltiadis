/**
 * The record loop: a fixed 32-byte little-endian record written through a `DataView` (M0 plan 4.9; the
 * inner loop of the M8 event log).
 *
 * @remarks
 * Owns: a record of eight fields in the widths an event log uses, and the write.
 * Does not own: the event format of M8.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: the byte order is written out in every call, so the bytes are the same on every host.
 * The buffer is read back once per run, one pass in sixteen, so the reading weighs little.
 */
import { fold, type ProbeLoop } from './loop.ts';

const RECORDS = 4096;
const RECORD_BYTES = 32;
const PASSES = 16;
const EXPECTED = 0x4978_8bca;

/** Builds the loop. */
export function createRecordEncode(): ProbeLoop {
  const buffer = new ArrayBuffer(RECORDS * RECORD_BYTES);
  const view = new DataView(buffer);
  return {
    opsPerRun: RECORDS * PASSES,
    expected: EXPECTED,
    run() {
      for (let pass = 0; pass < PASSES; pass += 1) {
        for (let i = 0; i < RECORDS; i += 1) {
          const at = i * RECORD_BYTES;
          view.setUint32(at, pass * RECORDS + i, true);
          view.setUint16(at + 4, i & 0xffff, true);
          view.setUint8(at + 6, i & 0x3f);
          view.setUint8(at + 7, pass);
          view.setInt32(at + 8, i * 1000 - 2_000_000, true);
          view.setInt32(at + 12, 2_000_000 - i * 977, true);
          view.setInt32(at + 16, i ^ pass, true);
          view.setUint32(at + 20, i * 31, true);
          view.setUint32(at + 24, pass * 65_537, true);
          view.setUint32(at + 28, RECORDS - i, true);
        }
      }
      let h = 0;
      for (let at = 0; at < buffer.byteLength; at += 4) h = fold(h, view.getUint32(at, true));
      return h;
    },
  };
}
