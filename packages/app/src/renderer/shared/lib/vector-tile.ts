/**
 * What the layers of one vector tile hold (Mapbox Vector Tile 2.1, which is a protocol buffer).
 *
 * @remarks
 * Owns: reading the features of the layers that are asked for: type, paths and properties; where a place
 * lies in the tiles of a zoom.
 * Does not own: fetching the tile (`shared/map-adapter`) or what its features mean.
 * Runs in: Electron renderer.
 *
 * The map library reads the same tiles in its worker, but gives back only what the present zoom shows,
 * simplified, and nothing of a layer that is switched off. What needs the data itself reads it here.
 *
 * SECURITY: a tile is data of a pack that somebody else may have made. Every read stays in its bytes,
 * and one that would not is an error of the pack.
 *
 * @see https://github.com/mapbox/vector-tile-spec/tree/master/2.1
 */
import { DataError, type Geodetic } from '@miltiadis/domain';

/** The units of a tile's side in what is read here, whatever the tile itself counts in. */
export const TILE_UNITS = 4096;

/** The types of a feature, as the format numbers them. */
export const FEATURE_TYPE = { point: 1, line: 2, area: 3 } as const;

/** A point in units of 1/4096 of the tile, from its north-western corner; it may lie over the edges. */
export type TilePoint = readonly [x: number, y: number];

/**
 * A place in units of 1/4096 of a tile of `zoom`, counted from the corner of the world (Web Mercator, as
 * the tiles are).
 */
export function tileUnitsOf({ latDeg, lonDeg }: Geodetic, zoom: number): TilePoint {
  const world = 2 ** zoom * TILE_UNITS;
  return [
    ((lonDeg + 180) / 360) * world,
    ((1 - Math.asinh(Math.tan((latDeg * Math.PI) / 180)) / Math.PI) / 2) * world,
  ];
}

/** The place at units of `tileUnitsOf`. */
export function placeOfTileUnits([x, y]: TilePoint, zoom: number): Geodetic {
  const world = 2 ** zoom * TILE_UNITS;
  return {
    latDeg: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / world))) * 180) / Math.PI,
    lonDeg: (x / world) * 360 - 180,
  };
}

/** A feature of a layer. */
export interface TileFeature {
  readonly type: number;
  /** The points, the lines or the rings; a ring does not repeat its first point. */
  readonly paths: readonly (readonly TilePoint[])[];
  /** Its texts and numbers; of numbers only those of the pack builder's kinds. */
  readonly properties: ReadonlyMap<string, string | number>;
}

const LAYERS = 3;
const LAYER = { name: 1, features: 2, keys: 3, values: 4, extent: 5 } as const;
const FEATURE = { tags: 2, type: 3, geometry: 4 } as const;
const VALUE = { text: 1, float: 2, double: 3, int: 4, uint: 5, sint: 6 } as const;
const MOVE_TO = 1;
const LINE_TO = 2;

const text = new TextDecoder();
const zigzag = (value: number): number => (value % 2 === 0 ? value / 2 : -(value + 1) / 2);

/** A 64-bit number whose highest bit is its sign. */
const signed = (value: number): number => (value < 2 ** 63 ? value : value - 2 ** 64);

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
    // Ten bytes at most, which is what a negative whole number takes.
    for (let scale = 1; scale < 2 ** 70; scale *= 128) {
      const byte = this.#bytes[this.#at];
      if (byte === undefined) break;
      this.#at += 1;
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) return value;
    }
    throw new DataError('pack.tile-unknown');
  }

  /** The next `length` bytes. */
  take(length: number): Uint8Array {
    const start = this.#at;
    this.#at += length;
    if (this.#at > this.#bytes.length) throw new DataError('pack.tile-unknown');
    return this.#bytes.subarray(start, this.#at);
  }

  part(): Uint8Array {
    return this.take(this.varint());
  }

  /** Passes over a field of the wire type `wire`. */
  skip(wire: number): void {
    if (wire === 0) this.varint();
    else if (wire === 2) this.part();
    else this.take(wire === 1 ? 8 : 4);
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

function pathsOf(packed: Uint8Array, scale: number): TilePoint[][] {
  const paths: TilePoint[][] = [];
  const commands = new Message(packed);
  let [x, y] = [0, 0];
  while (commands.isMore) {
    const command = commands.varint();
    const id = command & 7;
    if (id !== MOVE_TO && id !== LINE_TO) continue;
    for (let count = command >>> 3; count > 0; count -= 1) {
      x += zigzag(commands.varint());
      y += zigzag(commands.varint());
      if (id === MOVE_TO) paths.push([]);
      paths.at(-1)?.push([x * scale, y * scale]);
    }
  }
  return paths;
}

function valueOf(bytes: Uint8Array): string | number | undefined {
  let value: string | number | undefined;
  eachField(bytes, (field, message) => {
    const number = (size: 4 | 8): number => {
      const { buffer, byteOffset } = message.take(size);
      const view = new DataView(buffer, byteOffset, size);
      return size === 4 ? view.getFloat32(0, true) : view.getFloat64(0, true);
    };
    if (field === VALUE.text) value = text.decode(message.part());
    else if (field === VALUE.float) value = number(4);
    else if (field === VALUE.double) value = number(8);
    else if (field === VALUE.uint) value = message.varint();
    else if (field === VALUE.int) value = signed(message.varint());
    else if (field === VALUE.sint) value = zigzag(message.varint());
    else return false;
    return true;
  });
  return value;
}

interface Layer {
  readonly keys: string[];
  readonly values: (string | number | undefined)[];
  readonly scale: number;
}

function featureOf(bytes: Uint8Array, { keys, values, scale }: Layer): TileFeature {
  let type = 0;
  let paths: TilePoint[][] = [];
  const properties = new Map<string, string | number>();
  eachField(bytes, (field, message) => {
    if (field === FEATURE.type) type = message.varint();
    else if (field === FEATURE.geometry) paths = pathsOf(message.part(), scale);
    else if (field === FEATURE.tags) {
      const tags = new Message(message.part());
      while (tags.isMore) {
        const key = keys[tags.varint()];
        const value = values[tags.varint()];
        if (key !== undefined && value !== undefined) properties.set(key, value);
      }
    } else return false;
    return true;
  });
  return { type, paths, properties };
}

/** The features of the layers `names` of a tile, in the order in which the tile holds them. */
export function featuresOfTile<Name extends string>(
  bytes: Uint8Array,
  names: readonly Name[],
): ReadonlyMap<Name, readonly TileFeature[]> {
  const found = new Map<Name, TileFeature[]>();
  eachField(bytes, (field, tile) => {
    if (field !== LAYERS) return false;
    let name = '';
    let extent = TILE_UNITS;
    const parts: Uint8Array[] = [];
    const keys: string[] = [];
    const values: (string | number | undefined)[] = [];
    eachField(tile.part(), (inner, layer) => {
      if (inner === LAYER.name) name = text.decode(layer.part());
      else if (inner === LAYER.features) parts.push(layer.part());
      else if (inner === LAYER.keys) keys.push(text.decode(layer.part()));
      else if (inner === LAYER.values) values.push(valueOf(layer.part()));
      else if (inner === LAYER.extent) extent = layer.varint();
      else return false;
      return true;
    });
    const wanted = names.find((each) => each === name);
    if (wanted === undefined) return true;
    const layer = { keys, values, scale: TILE_UNITS / extent };
    const features = found.get(wanted) ?? [];
    for (const part of parts) features.push(featureOf(part, layer));
    found.set(wanted, features);
    return true;
  });
  return found;
}
