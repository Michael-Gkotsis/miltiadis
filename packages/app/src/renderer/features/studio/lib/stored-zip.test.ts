import { expect, test } from 'vitest';
import { createStoredZip } from './stored-zip.ts';

const NAME = new TextEncoder().encode('Σ.png');
const u32 = (value: number): number[] => [0, 8, 16, 24].map((shift) => (value >>> shift) & 255);

test(
  'a ZIP written in pieces is, byte for byte, what its format says',
  { tags: ['format'] },
  () => {
    const zip = createStoredZip();
    const text = new TextEncoder().encode('123456789');
    const pieces = [...zip.add('Σ.png', text), ...zip.add('b', Uint8Array.of()), zip.end()];
    // Both headers say: version 2.0, UTF-8 names, stored, 1 January 1980, checksum, sizes, length of the name.
    const about = (crc: number, size: number, name: Uint8Array | number[]): number[] => [
      ...[20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0],
      ...[...u32(crc), ...u32(size), ...u32(size), name.length, 0, 0, 0],
    ];
    // The checksum of "123456789" is the check value of CRC-32/ISO-HDLC.
    const [first, second] = [about(0xcbf4_3926, 9, NAME), about(0, 0, [98])];
    const local = (head: number[], name: Iterable<number>) => [0x50, 0x4b, 3, 4, ...head, ...name];
    const listed = (head: number[], at: number, name: Iterable<number>) => [
      ...[0x50, 0x4b, 1, 2, 20, 0, ...head],
      ...[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(at), ...name],
    ];
    const files = [...local(first, NAME), ...text, ...local(second, [98])];
    const list = [...listed(first, 0, NAME), ...listed(second, 45, [98])];
    expect(pieces.flatMap((piece) => [...piece])).toEqual([
      ...files,
      ...list,
      ...[0x50, 0x4b, 5, 6, 0, 0, 0, 0, 2, 0, 2, 0],
      ...[...u32(list.length), ...u32(files.length), 0, 0],
    ]);
  },
);
