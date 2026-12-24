/**
 * The road lines of one vector tile (Mapbox Vector Tile 2.1, which is a protocol buffer).
 *
 * @remarks
 * Owns: reading the geometry of the lines of one layer. Names, classes and every other layer are
 * passed over.
 * Does not own: fetching the tile (`shared/map-adapter`) or joining the lines (`graph.ts`).
 * Runs in: Electron renderer.
 *
 * The map library reads the same tiles in its worker, but gives back only what the present zoom shows,
 * simplified; a line that is to lie on a road needs the tiles of the largest zoom.
 *
 * SECURITY: a tile is data of a pack that somebody else may have made. Every read stays in its bytes,
 * and one that would not is an error of the pack.
 *
 * @see https://github.com/mapbox/vector-tile-spec/tree/master/2.1
 */
import { DataError } from '@miltiadis/domain';

/** A point in units of 1/4096 of a tile, counted from the corner of the world. */
export type Unit = readonly [x: number, y: number];

/** The units of a tile's side. */
export const TILE_UNITS = 4096;

const LAYERS = 3;
const NAME = 1;
const FEATURES = 2;
const EXTENT = 5;
const TYPE = 3;
const GEOMETRY = 4;
const LINE = 2;
const MOVE_TO = 1;
const LINE_TO = 2;

const text = new TextDecoder();

/** Reads the fields of one message. */
class Message {
  readonly #bytes: Uint8Array;
  #at = 0;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
  }

  get isMore(): boolean {
    return this.#at < this.#bytes.length;
  }

  varint(): number {
    let value = 0;
    for (let scale = 1; scale < 2 ** 50; scale *= 128) {
      const byte = this.#bytes[this.#at];
      if (byte === undefined) break;
      this.#at += 1;
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) return value;
    }
    throw new DataError('pack.tile-unknown');
  }

  part(): Uint8Array {
    const length = this.varint();
    const start = this.#at;
    this.#at += length;
    if (this.#at > this.#bytes.length) throw new DataError('pack.tile-unknown');
    return this.#bytes.subarray(start, this.#at);
  }

  /** Passes over a field of the wire type `wire`. */
  skip(wire: number): void {
    if (wire === 0) this.varint();
    else if (wire === 2) this.part();
    else this.#at += wire === 1 ? 8 : 4;
  }
}

/** Calls `onField` with each field of `bytes`; it reads the field or answers false to pass over it. */
function eachField(bytes: Uint8Array, onField: (field: number, message: Message) => boolean): void {
  const message = new Message(bytes);
  while (message.isMore) {
    const key = message.varint();
    if (!onField(key >>> 3, message)) message.skip(key & 7);
  }
}

/** The lines of a packed geometry; `place` puts a point of the tile in the world. */
function linesOf(packed: Uint8Array, place: (x: number, y: number) => Unit): Unit[][] {
  const lines: Unit[][] = [];
  const commands = new Message(packed);
  const step = (): number => {
    const value = commands.varint();
    return value % 2 === 0 ? value / 2 : -(value + 1) / 2;
  };
  let [x, y] = [0, 0];
  while (commands.isMore) {
    const command = commands.varint();
    const id = command & 7;
    if (id !== MOVE_TO && id !== LINE_TO) continue;
    for (let count = command >>> 3; count > 0; count -= 1) {
      x += step();
      y += step();
      if (id === MOVE_TO) lines.push([]);
      lines.at(-1)?.push(place(x, y));
    }
  }
  return lines;
}

/** The lines of the layer `road` of the tile at `tileX`, `tileY`; they may run over its edges. */
export function roadsOfTile(bytes: Uint8Array, tileX: number, tileY: number): Unit[][] {
  const found: Unit[][] = [];
  eachField(bytes, (field, tile) => {
    if (field !== LAYERS) return false;
    let name = '';
    let extent = TILE_UNITS;
    const features: Uint8Array[] = [];
    eachField(tile.part(), (inner, layer) => {
      if (inner === NAME) name = text.decode(layer.part());
      else if (inner === FEATURES) features.push(layer.part());
      else if (inner === EXTENT) extent = layer.varint();
      else return false;
      return true;
    });
    if (name !== 'road') return true;
    const place = (x: number, y: number): Unit => [
      tileX * TILE_UNITS + (x * TILE_UNITS) / extent,
      tileY * TILE_UNITS + (y * TILE_UNITS) / extent,
    ];
    for (const feature of features) {
      let type = 0;
      let packed = new Uint8Array(0);
      eachField(feature, (inner, message) => {
        if (inner === TYPE) type = message.varint();
        else if (inner === GEOMETRY) packed = new Uint8Array(message.part());
        else return false;
        return true;
      });
      if (type === LINE) for (const line of linesOf(packed, place)) found.push(line);
    }
    return true;
  });
  return found;
}
