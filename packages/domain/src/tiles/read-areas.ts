/**
 * The areas of one layer of a vector tile, for who works on their shapes (M17; ADR-0100).
 *
 * @remarks
 * Owns: `readAreas`: the rings of every area and one number of its attributes.
 * Does not own: which tile is read or what the areas mean (the tile worker of `app`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: see `wire.ts`: a tile that cannot be read is a `DataError`.
 *
 * @see https://github.com/mapbox/vector-tile-spec/tree/master/2.1
 */
import { max } from '../det-math/exact.ts';
import type { SquarePoint } from './convex.ts';
import { AREAS, DEFAULT_EXTENT, FEATURE, LAYER, LAYERS, readPaths } from './join-vector.ts';
import { eachField, WireReader } from './wire.ts';

/** An area by its outer rings and holes, which count by turns: a place is in it when an odd number holds it. */
export interface TileArea {
  /** In the square of the tile, where 1 is its side; they may reach over its edges. */
  readonly rings: readonly (readonly SquarePoint[])[];
  /** The attribute that was asked for; null where it is missing or no number. */
  readonly value: number | null;
}

/** The kinds of a number in a tile. */
const VALUE = { float: 2, double: 3, int: 4, uint: 5, sint: 6 } as const;

/** Bytes of the longest number with its field; anything longer is a text, or no number that a pack writes. */
const NUMBER_BYTES = 16;

function numberOf(bytes: Uint8Array): number | null {
  if (bytes.length > NUMBER_BYTES) return null;
  let value: number | null = null;
  eachField(bytes, (field, message) => {
    if (field === VALUE.float || field === VALUE.double) {
      const { buffer, byteOffset, byteLength } = message.take(field === VALUE.float ? 4 : 8);
      const view = new DataView(buffer, byteOffset, byteLength);
      value = field === VALUE.float ? view.getFloat32(0, true) : view.getFloat64(0, true);
    } else if (field === VALUE.int || field === VALUE.uint) value = message.varint();
    else if (field === VALUE.sint) {
      const code = message.varint();
      value = code % 2 === 0 ? code / 2 : -(code + 1) / 2;
    } else return false;
    return true;
  });
  return value;
}

/** Only compared: names of the pack builder are plain letters. */
const nameOf = (bytes: Uint8Array): string =>
  bytes.reduce((text, letter) => text + String.fromCharCode(letter), '');

/**
 * The areas of the layer `name` of a tile, each with its attribute `attribute`.
 *
 * @throws DataError `pack.tile-unknown` when the tile cannot be read.
 */
export function readAreas(bytes: Uint8Array, name: string, attribute = ''): TileArea[] {
  const found: TileArea[] = [];
  eachField(bytes, (field, tile) => {
    if (field !== LAYERS) return false;
    const layer = tile.part();
    let own = '';
    let extent = DEFAULT_EXTENT;
    let key = -1;
    let keys = 0;
    const [features, values]: [Uint8Array[], Uint8Array[]] = [[], []];
    eachField(layer, (inner, message) => {
      if (inner === LAYER.name) own = nameOf(message.part());
      else if (inner === LAYER.features) features.push(message.part());
      else if (inner === LAYER.keys) {
        if (nameOf(message.part()) === attribute) key = keys;
        keys += 1;
      } else if (inner === LAYER.values) values.push(message.part());
      else if (inner === LAYER.extent) extent = max(1, message.varint());
      else return false;
      return true;
    });
    if (own !== name) return true;
    for (const feature of features) {
      let type = 0;
      let valued: Uint8Array = new Uint8Array(0);
      let packed: Uint8Array = new Uint8Array(0);
      eachField(feature, (inner, message) => {
        if (inner === FEATURE.type) type = message.varint();
        else if (inner === FEATURE.geometry) packed = message.part();
        else if (inner === FEATURE.tags) {
          const tags = new WireReader(message.part());
          while (tags.isMore) {
            const isIt = tags.varint() === key;
            const of = values[tags.varint()];
            if (isIt && of !== undefined) valued = of;
          }
        } else return false;
        return true;
      });
      if (type !== AREAS) continue;
      found.push({
        rings: readPaths(packed, (x, y) => [x / extent, y / extent]),
        // Read once, however often a damaged feature names it.
        value: numberOf(valued),
      });
    }
    return true;
  });
  return found;
}
