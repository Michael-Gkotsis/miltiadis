import { expect, test } from 'vitest';
import { joined, type EncodedFrame, type VideoFile, type VideoTrack } from './container.ts';
import { createMp4 } from './mp4.ts';
import { createWebm } from './webm.ts';

const FPS = 30;
/** Five frames of different sizes, the first and the fourth of them key frames. */
const FRAMES: readonly EncodedFrame[] = [3, 1, 2, 5, 4].map((length, i) => ({
  bytes: new Uint8Array(length).fill(0xa0 + i),
  isKey: i % 3 === 0,
}));
const track = (description: Uint8Array | null): VideoTrack => ({
  widthPx: 1280,
  heightPx: 720,
  fps: FPS,
  frameCount: FRAMES.length,
  description,
  colors: { primaries: 1, transfer: 1, matrix: 1, isFullRange: false },
});

/** The file as it lies on disk once the patches are written. */
function fileOf(file: VideoFile): Uint8Array {
  const parts = [file.start(), ...FRAMES.map((frame) => file.add(frame))];
  const { tail, patches } = file.finish();
  const bytes = joined([...parts, tail]);
  for (const patch of patches) bytes.set(patch.bytes, patch.offset);
  return bytes;
}
const uint = (bytes: Uint8Array): number => bytes.reduce((sum, byte) => sum * 256 + byte, 0);
const same = (bytes: Uint8Array, i: number): boolean => String(bytes) === String(FRAMES[i]?.bytes);

interface Part {
  readonly id: string;
  /** From the start of what it lies in. */
  readonly at: number;
  readonly body: Uint8Array;
}

/** The elements of `bytes`, read by the rules of RFC 8794. */
function elements(bytes: Uint8Array): Part[] {
  const found: Part[] = [];
  for (let at = 0; at < bytes.length;) {
    const idLength = Math.clz32(bytes[at] ?? 0) - 23;
    const sizeAt = at + idLength;
    // The writer gives every size eight bytes, of which the first only says so.
    if (bytes[sizeAt] !== 1) throw new Error(`no size at ${String(sizeAt)}`);
    const from = sizeAt + 8;
    const size = uint(bytes.subarray(sizeAt + 1, from));
    found.push({
      id: uint(bytes.subarray(at, sizeAt)).toString(16),
      at,
      body: bytes.subarray(from, from + size),
    });
    at = from + size;
  }
  return found;
}

test(
  'a WebM file holds every frame at its time, and its index leads to each key frame',
  { tags: ['format'] },
  () => {
    const [header, segment, ...rest] = elements(fileOf(createWebm(track(null))));
    expect([header?.id, segment?.id, rest]).toEqual(['1a45dfa3', '18538067', []]);
    const parts = elements(segment?.body ?? new Uint8Array());
    expect(parts.map(({ id }) => id)).toEqual([
      '114d9b74',
      '1549a966',
      '1654ae6b',
      '1f43b675',
      '1f43b675',
      '1c53bb6b',
    ]);
    const [seekHead, , , first, second, cues] = parts;
    const inside = (part: Part | undefined, ...ids: readonly string[]): Uint8Array =>
      ids.reduce(
        (body, id) => elements(body).find((one) => one.id === id)?.body ?? new Uint8Array(),
        part?.body ?? new Uint8Array(),
      );
    expect(uint(inside(seekHead, '4dbb', '53ac'))).toBe(cues?.at);
    expect(
      elements(cues?.body ?? new Uint8Array()).map((cue) => [
        uint(inside(cue, 'b3')),
        uint(inside(cue, 'b7', 'f1')),
      ]),
    ).toEqual([
      [0, first?.at],
      [100, second?.at],
    ]);
    // Frame i is shown at i / 30 s, in whole milliseconds.
    const blocks = [first, second].flatMap((cluster) =>
      elements(cluster?.body ?? new Uint8Array())
        .filter(({ id }) => id === 'a3')
        .map(({ body }) => ({
          ms: uint(inside(cluster, 'e7')) + uint(body.subarray(1, 3)),
          isKey: body[3] === 0x80,
          bytes: body.subarray(4),
        })),
    );
    expect(blocks.map(({ ms }) => ms)).toEqual([0, 33, 67, 100, 133]);
    expect(blocks.map(({ isKey }) => isKey)).toEqual(FRAMES.map(({ isKey }) => isKey));
    expect(blocks.every(({ bytes }, i) => same(bytes, i))).toBe(true);
  },
);

/** The boxes of `bytes`, read by the rules of ISO/IEC 14496-12. */
function boxes(bytes: Uint8Array): Part[] {
  const found: Part[] = [];
  for (let at = 0; at < bytes.length;) {
    const short = uint(bytes.subarray(at, at + 4));
    const size = short === 1 ? uint(bytes.subarray(at + 8, at + 16)) : short;
    if (size < 8) throw new Error(`no box at ${String(at)}`);
    const id = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    found.push({ id, at, body: bytes.subarray(at + (short === 1 ? 16 : 8), at + size) });
    at += size;
  }
  return found;
}

test(
  'an MP4 file says where each frame lies, which are key frames and how long it is',
  { tags: ['format'] },
  () => {
    const file = fileOf(createMp4(track(Uint8Array.of(1, 0x64, 0, 40))));
    const [type, data, movie, ...rest] = boxes(file);
    expect([type?.id, data?.id, movie?.id, rest]).toEqual(['ftyp', 'mdat', 'moov', []]);
    const inside = (...ids: readonly string[]): Uint8Array =>
      ids.reduce(
        (body, id) => boxes(body).find((one) => one.id === id)?.body ?? new Uint8Array(),
        movie?.body ?? new Uint8Array(),
      );
    const table = (name: string): number[] => {
      const body = inside('trak', 'mdia', 'minf', 'stbl', name).subarray(4);
      return Array.from({ length: body.length / 4 }, (_, i) =>
        uint(body.subarray(4 * i, 4 * i + 4)),
      );
    };
    const [, count, ...sizes] = table('stsz');
    expect(count).toBe(FRAMES.length);
    let at = table('stco')[1] ?? 0;
    sizes.forEach((size, i) => {
      expect(same(file.subarray(at, at + size), i)).toBe(true);
      at += size;
    });
    expect(table('stss')).toEqual([2, 1, 4]);
    // 5 frames of 1/30 s are 15,000 of 90,000 parts of a second.
    expect(table('stts')).toEqual([1, 5, 3_000]);
    expect(uint(inside('mvhd').subarray(16, 20))).toBe(15_000);
    expect(() => createMp4(track(null))).toThrow('description');
    // The longest video there is, an hour, has more frames than a call takes arguments.
    const long = createMp4(track(Uint8Array.of(1)));
    const none = { bytes: new Uint8Array(), isKey: false };
    for (let i = 0; i < 108_001; i += 1) long.add(none);
    expect(long.finish().tail.byteLength).toBeGreaterThan(4 * 108_001);
  },
);
