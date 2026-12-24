import { expect, test } from 'vitest';
import { InvariantError } from '../core/errors.ts';
import { toHex } from '../bytes/hex.ts';
import { encodeDirectory } from './directory.ts';
import { encodeHeader, type PmHeader } from './header.ts';

test(
  'a directory and a header are written as the bytes of the specification, past 2^32 too',
  { tags: ['format'] },
  () => {
    // Worked by hand from the specification, sections 3 and 4.
    const directory = encodeDirectory([
      { tileId: 0, offset: 0, length: 1, runLength: 1 },
      { tileId: 5, offset: 1, length: 300, runLength: 3 }, // follows the entry before: offset 0
      { tileId: 8_589_934_599, offset: 0, length: 1, runLength: 1 }, // 2^33 + 7; a payload stored earlier
      { tileId: 8_589_934_600, offset: 4_294_967_301, length: 2, runLength: 0 }, // a leaf, its offset 2^32 + 5
    ]);
    expect.soft(toHex(directory)).toBe(
      [
        '04', // entries
        '00' + '05' + '8280808020' + '01', // id differences: 0, 5, 2^33 + 2, 1
        '01' + '03' + '01' + '00', // run lengths
        '01' + 'ac02' + '01' + '02', // lengths: 1, 300, 1, 2
        '01' + '00' + '01' + '8680808010', // offsets + 1: 1, "follows", 1, 2^32 + 6
      ].join(''),
    );

    const header: PmHeader = {
      rootOffset: 127,
      rootLength: 258,
      metadataOffset: 385,
      metadataLength: 40,
      leavesOffset: 425,
      leavesLength: 0,
      dataOffset: 425,
      dataLength: 4_294_967_301,
      addressedTiles: 1_099_511_627_776,
      tileEntries: 1000,
      tileContents: 7,
      clustered: true,
      internalCompression: 'gzip',
      tileCompression: 'none',
      tileType: 'png',
      minZoom: 8,
      maxZoom: 15,
      minLonE7: -1,
      minLatE7: 340_000_000,
      maxLonE7: 237_000_000,
      maxLatE7: 420_000_000,
      centerZoom: 12,
      centerLonE7: -237_000_000,
      centerLatE7: 380_000_000,
    };
    expect.soft(toHex(encodeHeader(header))).toBe(
      [
        '504d54696c657303', // "PMTiles", 3
        '7f00000000000000' + '0201000000000000', // root directory
        '8101000000000000' + '2800000000000000', // metadata
        'a901000000000000' + '0000000000000000', // leaf directories
        'a901000000000000' + '0500000001000000', // tile data
        '0000000000010000' + 'e803000000000000' + '0700000000000000', // counts
        '01' + '02' + '01' + '02' + '08' + '0f', // clustered, compressions, type, zooms
        'ffffffff' + '00fd4314', // south-west corner: longitude, latitude
        '4055200e' + '00b10819', // north-east corner
        '0c' + 'c0aadff1' + '0057a616', // centre zoom and centre
      ].join(''),
    );

    expect.soft(() => encodeDirectory([])).toThrow(InvariantError);
    expect
      .soft(() => encodeDirectory([{ tileId: 1, offset: 0, length: 0, runLength: 1 }]))
      .toThrow(InvariantError);
    expect.soft(() => encodeHeader({ ...header, maxLonE7: 2_147_483_648 })).toThrow(InvariantError);
  },
);
