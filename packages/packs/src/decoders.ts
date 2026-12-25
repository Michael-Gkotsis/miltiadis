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

/** The module that `pnpm decoders:build` writes; an installed application has it elsewhere. */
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
}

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
}

/** Starts the decoders of the module `file`. */
export async function openDecoders(file: string = BUILT_MODULE): Promise<Decoders> {
  const module = await WebAssembly.compile(new Uint8Array(readFileSync(file)));
  // Reading from a file is for formats whose decoder walks through it; a tile comes whole.
  const { exports } = await WebAssembly.instantiate(module, { env: { read_file: () => 0 } });
  // SAFETY: `pnpm decoders:build` compares the names of the exports before it hands the module over.
  const own = exports as unknown as DecoderExports;
  let isBroken = false;
  return {
    jpeg2000Tile: (codestream, components, bytesPerSample, pixels) => {
      if (isBroken) return null;
      const length = pixels * components * bytesPerSample;
      try {
        const from = own.reserve(codestream.length) >>> 0;
        new Uint8Array(own.memory.buffer).set(codestream, from);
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
      } catch (error) {
        // A trap leaves the memory in no known state.
        isBroken = true;
        if (error instanceof WebAssembly.RuntimeError) return null;
        throw error;
      }
    },
  };
}
