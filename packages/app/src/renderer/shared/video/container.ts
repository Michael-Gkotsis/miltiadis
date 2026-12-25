/**
 * What the two video files have in common: the track, the frames and how a file is written in pieces
 * (M2 plan 1.11).
 *
 * @remarks
 * Owns: the types that `webm.ts` and `mp4.ts` share, the numbers that name colours in both, and the
 * joining of bytes.
 * Does not own: either file format or the encoder (`encode.ts`).
 * Runs in: Electron renderer. Pure, so its tests run in Node.
 */

/** One encoded frame, in the order in which it is shown. */
export interface EncodedFrame {
  readonly bytes: Uint8Array;
  /** A frame that needs no earlier one; the first of a file is one. */
  readonly isKey: boolean;
}

/** How the encoder turned the colours of a picture into those of the video. */
export interface VideoColors {
  readonly primaries: number;
  readonly transfer: number;
  readonly matrix: number;
  readonly isFullRange: boolean;
}

/** The one track of a video: all that a file says of it before its first frame. */
export interface VideoTrack {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly fps: number;
  readonly frameCount: number;
  /** What a player needs to know of an H.264 stream (the avcC record); none for VP9. */
  readonly description: Uint8Array | null;
  /** `null` when the encoder does not say. */
  readonly colors: VideoColors | null;
}

/** Bytes to write again over what is in the file, at `offset` from its start. */
export interface Patch {
  readonly offset: number;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

/** A video file that is made in pieces: what the calls return, one after the other, is the file. */
export interface VideoFile {
  /** The start of the file. Called once, first. */
  start(): Uint8Array;
  /** Takes the next frame; may return nothing yet. */
  add(frame: EncodedFrame): Uint8Array;
  /** The end of the file, and what only the end tells. */
  finish(): { readonly tail: Uint8Array; readonly patches: readonly Patch[] };
}

/** `parts` one after the other. */
export function joined(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(parts.reduce((sum, { byteLength }) => sum + byteLength, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return all;
}

/** `value` in `length` bytes, the highest first; whole, not negative and below 2^53. */
export function bigEndian(value: number, length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length);
  let left = value;
  for (let i = length - 1; i >= 0; i -= 1) {
    bytes[i] = left % 256;
    left = Math.floor(left / 256);
  }
  return bytes;
}

/** `text` in ASCII. */
export const ascii = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);

// The code points of ITU-T H.273, which both file formats use, for the names of WebCodecs.
const PRIMARIES: Readonly<Record<string, number>> = {
  bt709: 1,
  bt470bg: 5,
  smpte170m: 6,
  bt2020: 9,
  smpte432: 12,
};
const TRANSFERS: Readonly<Record<string, number>> = {
  bt709: 1,
  smpte170m: 6,
  linear: 8,
  'iec61966-2-1': 13,
};
const MATRICES: Readonly<Record<string, number>> = {
  rgb: 0,
  bt709: 1,
  bt470bg: 5,
  smpte170m: 6,
  'bt2020-ncl': 9,
};

/** The colours as the files name them; `null` if the encoder leaves one out. */
export function colorsOf(space: VideoColorSpaceInit | undefined): VideoColors | null {
  const primaries = PRIMARIES[space?.primaries ?? ''];
  const transfer = TRANSFERS[space?.transfer ?? ''];
  const matrix = MATRICES[space?.matrix ?? ''];
  if (primaries === undefined || transfer === undefined || matrix === undefined) return null;
  return { primaries, transfer, matrix, isFullRange: space?.fullRange === true };
}
