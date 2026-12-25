/**
 * Writes a WebM file with one VP9 track (M2 plan 1.11; RFC 8794 for EBML, RFC 9559 for Matroska).
 *
 * @remarks
 * Owns: the elements of the file, a cluster for each key frame, and the index of the clusters at the
 * end, which lets a player jump.
 * Does not own: the encoding (`encode.ts`) or the writing to disk.
 * Runs in: Electron renderer. Pure, so its tests run in Node.
 */
import {
  ascii,
  bigEndian,
  joined,
  type EncodedFrame,
  type VideoFile,
  type VideoTrack,
} from './container.ts';

const ID = {
  ebml: 0x1a45dfa3,
  ebmlVersion: 0x4286,
  ebmlReadVersion: 0x42f7,
  ebmlMaxIdLength: 0x42f2,
  ebmlMaxSizeLength: 0x42f3,
  docType: 0x4282,
  docTypeVersion: 0x4287,
  docTypeReadVersion: 0x4285,
  segment: 0x18538067,
  seekHead: 0x114d9b74,
  seek: 0x4dbb,
  seekId: 0x53ab,
  seekPosition: 0x53ac,
  info: 0x1549a966,
  timestampScale: 0x2ad7b1,
  duration: 0x4489,
  muxingApp: 0x4d80,
  writingApp: 0x5741,
  tracks: 0x1654ae6b,
  trackEntry: 0xae,
  trackNumber: 0xd7,
  trackUid: 0x73c5,
  trackType: 0x83,
  flagLacing: 0x9c,
  defaultDuration: 0x23e383,
  codecId: 0x86,
  video: 0xe0,
  pixelWidth: 0xb0,
  pixelHeight: 0xba,
  color: 0x55b0,
  matrix: 0x55b1,
  range: 0x55b9,
  transfer: 0x55ba,
  primaries: 0x55bb,
  cluster: 0x1f43b675,
  timestamp: 0xe7,
  simpleBlock: 0xa3,
  cues: 0x1c53bb6b,
  cuePoint: 0xbb,
  cueTime: 0xb3,
  cueTrackPositions: 0xb7,
  cueTrack: 0xf7,
  cueClusterPosition: 0xf1,
} as const;

/** The number of bytes that `value` takes, at least one. */
const lengthOf = (value: number): number => {
  let length = 1;
  while (value >= 256 ** length) length += 1;
  return length;
};
const uint = (value: number): Uint8Array<ArrayBuffer> => bigEndian(value, lengthOf(value));

/** An element size in eight bytes: a one in the eighth bit, then 56 bits. */
const sizeOf = (bytes: number): Uint8Array<ArrayBuffer> =>
  joined([Uint8Array.of(1), bigEndian(bytes, 7)]);

const element = (id: number, ...body: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const content = joined(body);
  return joined([uint(id), sizeOf(content.byteLength), content]);
};

const float = (value: number): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value);
  return bytes;
};

/** Makes the writer of one file. UNITS: times are in whole milliseconds, as is usual in WebM. */
export function createWebm(track: VideoTrack): VideoFile {
  const { widthPx, heightPx, fps, frameCount, colors } = track;
  const msOf = (index: number): number => Math.round((index * 1000) / fps);
  const header = element(
    ID.ebml,
    element(ID.ebmlVersion, uint(1)),
    element(ID.ebmlReadVersion, uint(1)),
    element(ID.ebmlMaxIdLength, uint(4)),
    element(ID.ebmlMaxSizeLength, uint(8)),
    element(ID.docType, ascii('webm')),
    element(ID.docTypeVersion, uint(4)),
    element(ID.docTypeReadVersion, uint(2)),
  );
  const info = element(
    ID.info,
    element(ID.timestampScale, uint(1_000_000)),
    element(ID.duration, float((frameCount * 1000) / fps)),
    element(ID.muxingApp, ascii('Miltiadis')),
    element(ID.writingApp, ascii('Miltiadis')),
  );
  const color =
    colors === null
      ? []
      : [
          element(
            ID.color,
            element(ID.matrix, uint(colors.matrix)),
            element(ID.range, uint(colors.isFullRange ? 2 : 1)),
            element(ID.transfer, uint(colors.transfer)),
            element(ID.primaries, uint(colors.primaries)),
          ),
        ];
  const tracks = element(
    ID.tracks,
    element(
      ID.trackEntry,
      element(ID.trackNumber, uint(1)),
      element(ID.trackUid, uint(1)),
      element(ID.trackType, uint(1)),
      element(ID.flagLacing, uint(0)),
      element(ID.defaultDuration, uint(Math.round(1_000_000_000 / fps))),
      element(ID.codecId, ascii('V_VP9')),
      element(
        ID.video,
        element(ID.pixelWidth, uint(widthPx)),
        element(ID.pixelHeight, uint(heightPx)),
        ...color,
      ),
    ),
  );
  /** Where the index lies, in eight bytes, so that the end can write it over. */
  const seekHead = (cuesAt: number): Uint8Array<ArrayBuffer> =>
    element(
      ID.seekHead,
      element(
        ID.seek,
        element(ID.seekId, uint(ID.cues)),
        element(ID.seekPosition, bigEndian(cuesAt, 8)),
      ),
    );
  const segmentSizeAt = header.byteLength + 4;
  // Positions within the segment count from the first byte after its size.
  const bodyAt = segmentSizeAt + 8;

  let written = 0;
  let count = 0;
  let open: { readonly startMs: number; readonly blocks: Uint8Array[] } | null = null;
  const cues: Uint8Array[] = [];
  /** The cluster that is complete, with its line of the index. */
  const closed = (): Uint8Array<ArrayBuffer> => {
    if (open === null) return new Uint8Array();
    const cluster = element(ID.cluster, element(ID.timestamp, uint(open.startMs)), ...open.blocks);
    cues.push(
      element(
        ID.cuePoint,
        element(ID.cueTime, uint(open.startMs)),
        element(
          ID.cueTrackPositions,
          element(ID.cueTrack, uint(1)),
          element(ID.cueClusterPosition, uint(written)),
        ),
      ),
    );
    written += cluster.byteLength;
    open = null;
    return cluster;
  };

  return {
    start() {
      const body = joined([seekHead(0), info, tracks]);
      written = body.byteLength;
      return joined([header, uint(ID.segment), sizeOf(0), body]);
    },
    add({ bytes, isKey }: EncodedFrame) {
      const ms = msOf(count);
      count += 1;
      const before = isKey ? closed() : new Uint8Array();
      open ??= { startMs: ms, blocks: [] };
      // Track 1, the time from the start of the cluster in 16 bits, and whether it is a key frame.
      const blockHead = joined([
        Uint8Array.of(0x81),
        bigEndian(ms - open.startMs, 2),
        Uint8Array.of(isKey ? 0x80 : 0),
      ]);
      open.blocks.push(element(ID.simpleBlock, blockHead, bytes));
      return before;
    },
    finish() {
      const cluster = closed();
      const index = element(ID.cues, ...cues);
      return {
        tail: joined([cluster, index]),
        patches: [
          { offset: segmentSizeAt, bytes: sizeOf(written + index.byteLength) },
          { offset: bodyAt, bytes: seekHead(written) },
        ],
      };
    },
  };
}
