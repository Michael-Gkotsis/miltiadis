/**
 * Writes an MP4 file with one H.264 track (M2 plan 1.11; ISO/IEC 14496-12, -14 and -15).
 *
 * @remarks
 * Owns: the boxes of the file: the frames first, then one table that says where each one lies.
 * Does not own: the encoding (`encode.ts`) or the writing to disk.
 * Runs in: Electron renderer. Pure, so its tests run in Node.
 *
 * INVARIANT: frames come in the order in which they are shown and at an even pace, so the file needs no
 * table of times; `encode.ts` refuses an encoder that does otherwise.
 */
import {
  ascii,
  bigEndian,
  joined,
  type EncodedFrame,
  type VideoFile,
  type VideoTrack,
} from './container.ts';

/** Parts of a second in the file: every usual number of frames a second divides it. */
const TIMESCALE = 90_000;
/** The size box of a file above 4 GiB: the size stands in eight bytes after the name. */
const LONG_BOX_HEAD = 16;

const u8 = (...values: readonly number[]): Uint8Array<ArrayBuffer> => Uint8Array.from(values);
const u16 = (value: number): Uint8Array<ArrayBuffer> => bigEndian(value, 2);
const u32 = (value: number): Uint8Array<ArrayBuffer> => bigEndian(value, 4);
/** Every number in four bytes. In one piece, since a long video has more than a call takes arguments. */
function allOf(numbers: readonly number[]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(numbers.length * 4);
  const view = new DataView(bytes.buffer);
  for (const [i, number] of numbers.entries()) view.setUint32(i * 4, number);
  return bytes;
}
const zeros = (length: number): Uint8Array<ArrayBuffer> => new Uint8Array(length);

const box = (name: string, ...body: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const content = joined(body);
  return joined([u32(content.byteLength + 8), ascii(name), content]);
};
/** A box that starts with its version, 0, and `flags`. */
const fullBox = (
  name: string,
  flags: number,
  ...body: readonly Uint8Array[]
): Uint8Array<ArrayBuffer> => box(name, u32(flags), ...body);

/** The matrix that leaves a picture as it is, in 16.16 and 2.30 fixed point. */
const UNTURNED = joined([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));

/** Makes the writer of one file. */
export function createMp4(track: VideoTrack): VideoFile {
  const { widthPx, heightPx, fps, description, colors } = track;
  if (description === null) throw new Error('an H.264 track needs its description');
  const frameTicks = TIMESCALE / fps;
  if (!Number.isInteger(frameTicks)) throw new Error('no even pace for this number of frames');
  const head = box('ftyp', ascii('isom'), u32(0x200), ascii('isomiso2avc1mp41'));
  const sizes: number[] = [];
  const keys: number[] = [];
  let dataBytes = 0;

  const sampleEntry = (): Uint8Array<ArrayBuffer> =>
    box(
      'avc1',
      zeros(6),
      u16(1),
      zeros(16),
      u16(widthPx),
      u16(heightPx),
      // 72 dots per inch both ways, which every file says.
      u32(0x480000),
      u32(0x480000),
      zeros(4),
      u16(1),
      zeros(32),
      u16(24),
      u16(0xffff),
      box('avcC', description),
      ...(colors === null
        ? []
        : [
            box(
              'colr',
              ascii('nclx'),
              u16(colors.primaries),
              u16(colors.transfer),
              u16(colors.matrix),
              u8(colors.isFullRange ? 0x80 : 0),
            ),
          ]),
    );
  const sampleTable = (): Uint8Array<ArrayBuffer> =>
    box(
      'stbl',
      fullBox('stsd', 0, u32(1), sampleEntry()),
      fullBox('stts', 0, u32(1), u32(sizes.length), u32(frameTicks)),
      fullBox('stss', 0, u32(keys.length), allOf(keys)),
      // All frames lie together, right after the head of `mdat`.
      fullBox('stsc', 0, u32(1), u32(1), u32(sizes.length), u32(1)),
      fullBox('stsz', 0, u32(0), u32(sizes.length), allOf(sizes)),
      fullBox('stco', 0, u32(1), u32(head.byteLength + LONG_BOX_HEAD)),
    );
  const movie = (): Uint8Array<ArrayBuffer> => {
    const ticks = sizes.length * frameTicks;
    return box(
      'moov',
      fullBox(
        'mvhd',
        0,
        zeros(8),
        u32(TIMESCALE),
        u32(ticks),
        u32(0x10000),
        u16(0x100),
        zeros(10),
        UNTURNED,
        zeros(24),
        u32(2),
      ),
      box(
        'trak',
        // Flags: the track is on, and part of the film.
        fullBox(
          'tkhd',
          3,
          zeros(8),
          u32(1),
          zeros(4),
          u32(ticks),
          zeros(16),
          UNTURNED,
          u32(widthPx * 0x10000),
          u32(heightPx * 0x10000),
        ),
        box(
          'mdia',
          // 0x55c4 is the language "und": not said.
          fullBox('mdhd', 0, zeros(8), u32(TIMESCALE), u32(ticks), u16(0x55c4), zeros(2)),
          fullBox('hdlr', 0, zeros(4), ascii('vide'), zeros(12), ascii('Video\0')),
          box(
            'minf',
            fullBox('vmhd', 1, zeros(8)),
            // Flag 1: the frames are in this file.
            box('dinf', fullBox('dref', 0, u32(1), fullBox('url ', 1))),
            sampleTable(),
          ),
        ),
      ),
    );
  };

  return {
    start: () => joined([head, u32(1), ascii('mdat'), bigEndian(LONG_BOX_HEAD, 8)]),
    add({ bytes, isKey }: EncodedFrame) {
      sizes.push(bytes.byteLength);
      if (isKey) keys.push(sizes.length);
      dataBytes += bytes.byteLength;
      return bytes;
    },
    finish: () => ({
      tail: movie(),
      patches: [{ offset: head.byteLength + 8, bytes: bigEndian(LONG_BOX_HEAD + dataBytes, 8) }],
    }),
  };
}
