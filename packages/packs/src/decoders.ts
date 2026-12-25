/**
 * The decoders of picture and point formats that the GDAL of this application does not read (ADR-0095).
 *
 * @remarks
 * Owns: `openDecoders`, which starts the module `decoders.wasm`, and the memory that a call hands over.
 * Does not own: the decoders themselves (`decoders/` at the root of the repository) or what a file says of
 * itself (`jpeg2000/`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * SECURITY: a hostile file can at worst break the module: it has a memory of its own with a limit, no file, no
 * network and no clock, and everything that it can reach is what is written into that memory here. Every file
 * gets a module of its own, so nothing of one file is left for the next.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Bytes } from './open-file.ts';

/** The module that `pnpm kernels:build` writes; an installed application has it elsewhere. */
const BUILT_MODULE = join(import.meta.dirname, '../dist/decoders/decoders.wasm');

/** What the module gives (`decoders/src/exports.rs`). */
interface DecoderExports {
  readonly memory: WebAssembly.Memory;
  readonly reserve: (length: number) => number;
  readonly release: (at: number, length: number) => void;
  readonly decode_tile: (
    codestream: number,
    codestreamLength: number,
    components: number,
    bytesPerSample: number,
    out: number,
    outLength: number,
  ) => number;
  readonly open_points: (
    fileLength: number,
    start: number,
    description: number,
    descriptionLength: number,
    recordBytes: number,
  ) => number;
  readonly read_points: (points: number, out: number, outLength: number) => number;
  readonly seek_points: (points: number, record: number) => number;
}

/** The points of a compressed file, as records of the length that its header names. */
export interface PackedPoints {
  /** The next `count` records, at most {@link MOST_RECORDS}; they hold until the next call. Null when damaged. */
  readonly read: (count: number) => DataView | null;
  /** Goes to a record, counted from 0; false when the file has no list of its parts, or a damaged one. */
  readonly seek: (record: number) => boolean;
}

/** The most records of one call. */
export const MOST_RECORDS = 20_000;

/** The decoders on a memory of their own. */
export interface Decoders {
  /**
   * The samples of a JPEG 2000 codestream that holds one tile, pixel after pixel, two bytes little-endian;
   * null when it is damaged or needs more memory than the module may have.
   */
  readonly jpeg2000Tile: (
    codestream: Uint8Array,
    components: number,
    bytesPerSample: 1 | 2,
    pixels: number,
  ) => Uint8Array | null;
  /**
   * The points of the LAZ file `file`, which start at the byte `start`; `description` is the record that LASzip
   * puts into the header. Null when it is damaged. A second call ends the first.
   */
  readonly points: (
    file: Bytes,
    start: number,
    description: Uint8Array,
    recordBytes: number,
  ) => PackedPoints | null;
}

/** Starts the decoders of the module `file`. */
export async function openDecoders(file: string = BUILT_MODULE): Promise<Decoders> {
  const module = await WebAssembly.compile(new Uint8Array(readFileSync(file)));
  let source: Bytes | null = null;
  const readFile = (offset: number, to: number, length: number): number => {
    const count = Math.max(0, Math.min(length >>> 0, (source?.length ?? 0) - offset));
    if (source === null || count === 0) return 0;
    new Uint8Array(own.memory.buffer).set(source.read(offset, count), to >>> 0);
    return count;
  };
  const { exports } = await WebAssembly.instantiate(module, { env: { read_file: readFile } });
  // SAFETY: `pnpm kernels:build` compares the names of the exports before it hands the module over.
  const own = exports as unknown as DecoderExports;
  let isBroken = false;
  /** What `use` gives; null after a trap, which leaves the memory in no known state. */
  const guarded = <T>(use: () => T): T | null => {
    if (isBroken) return null;
    try {
      return use();
    } catch (error) {
      isBroken = true;
      if (error instanceof WebAssembly.RuntimeError) return null;
      throw error;
    }
  };
  const handOver = (bytes: Uint8Array): number => {
    const at = own.reserve(bytes.length) >>> 0;
    new Uint8Array(own.memory.buffer).set(bytes, at);
    return at;
  };
  return {
    jpeg2000Tile: (codestream, components, bytesPerSample, pixels) =>
      guarded(() => {
        const length = pixels * components * bytesPerSample;
        const from = handOver(codestream);
        const to = own.reserve(length) >>> 0;
        const status = own.decode_tile(
          ...([from, codestream.length, components, bytesPerSample] as const),
          ...([to, length] as const),
        );
        // The memory may have grown, which gives it a new buffer.
        const samples = new Uint8Array(own.memory.buffer).slice(to, to + length);
        own.release(to, length);
        own.release(from, codestream.length);
        return status === 0 ? samples : null;
      }),
    points: (file, start, description, recordBytes) => {
      source = file;
      const opened = guarded(() => {
        const from = handOver(description);
        const points = own.open_points(file.length, start, from, description.length, recordBytes);
        own.release(from, description.length);
        return { points, out: own.reserve(MOST_RECORDS * recordBytes) >>> 0 };
      });
      if (opened === null || opened.points === 0) return null;
      const { points, out } = opened;
      return {
        read: (count) => {
          const length = Math.min(count, MOST_RECORDS) * recordBytes;
          const status = guarded(() => own.read_points(points, out, length));
          return status === 0 ? new DataView(own.memory.buffer, out, length) : null;
        },
        seek: (record) => guarded(() => own.seek_points(points, record)) === 0,
      };
    },
  };
}
