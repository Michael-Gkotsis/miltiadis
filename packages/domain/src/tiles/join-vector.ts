/**
 * One vector tile from those of several packs (Mapbox Vector Tile 2.1).
 *
 * @remarks
 * Owns: writing the layers of one name as one, cutting every feature at the ground of its pack, and taking the
 * part of a coarser tile where a pack has no finer one.
 * Does not own: which pack gives which ground (the caller), the bytes of a message (`wire.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A feature that lies whole in its ground is copied with its bytes. One that is cut keeps its attributes on
 * every piece.
 *
 * SECURITY: see `wire.ts`: a tile that cannot be read is a `DataError`.
 *
 * @see https://github.com/mapbox/vector-tile-spec/tree/master/2.1
 */
import { max, min, round } from '../det-math/exact.ts';
import { boxOf, boxShape, meets, sideOf, turned, type Convex, type SquarePoint } from './convex.ts';
import { eachField, WireReader, WireWriter } from './wire.ts';

/** The tile that one pack gives. */
export interface VectorPart {
  readonly bytes: Uint8Array;
  /** How many zooms coarser it is than the tile that is made. */
  readonly depth: number;
  /** Which part of it that tile is, counted eastward and southward; 0, 0 at the depth 0. */
  readonly place: readonly [column: number, row: number];
  /** The ground of the pack in the square of the tile that is made; `null` for all of it. */
  readonly areas: readonly Convex[] | null;
  /** Names of layers that are left out. */
  readonly without?: ReadonlySet<string>;
}

/** UNITS: tiles. What is drawn at the edge of a tile, such as a wide line, starts this far outside it. */
export const TILE_MARGIN: number = 1 / 16;

/** The fields of a tile, a layer and a feature, and the kind of an area, as the format numbers them. */
export const LAYERS = 3;
export const LAYER = { name: 1, features: 2, keys: 3, values: 4, extent: 5, version: 15 } as const;
export const FEATURE = { id: 1, tags: 2, type: 3, geometry: 4 } as const;
const POINTS = 1;
const LINES = 2;
export const AREAS = 3;
const MOVE_TO = 1;
const LINE_TO = 2;
const CLOSE = 7;
export const DEFAULT_EXTENT = 4096;

type Path = readonly SquarePoint[];

const WHOLE_TILE: Convex = boxShape({
  west: -TILE_MARGIN,
  north: -TILE_MARGIN,
  east: 1 + TILE_MARGIN,
  south: 1 + TILE_MARGIN,
});

/** The paths of a packed geometry, each point as `at` gives it. */
export function readPaths(
  packed: Uint8Array,
  at: (x: number, y: number) => SquarePoint,
): SquarePoint[][] {
  const paths: SquarePoint[][] = [];
  const commands = new WireReader(packed);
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
      if (id === MOVE_TO) paths.push([]);
      paths.at(-1)?.push(at(x, y));
    }
  }
  return paths;
}

/** The packed geometry of `paths` in a tile of `extent` units; empty when nothing of them is left. */
function writePaths(paths: readonly Path[], type: number, extent: number): Uint8Array {
  const out = new WireWriter();
  let [x, y] = [0, 0];
  for (const path of paths) {
    const units: [number, number][] = [];
    for (const [px, py] of path) {
      const next: [number, number] = [round(px * extent), round(py * extent)];
      const last = units.at(-1);
      if (type === POINTS || last?.[0] !== next[0] || last[1] !== next[1]) units.push(next);
    }
    const [first, end] = [units[0], units.at(-1)];
    if (type === AREAS && units.length > 1 && first?.[0] === end?.[0] && first?.[1] === end?.[1])
      units.pop();
    // Rounded to the units of the tile, a short piece may be no line and a narrow one no area.
    if (units.length < type) continue;
    for (const [i, [ux, uy]] of units.entries()) {
      if (i === 0) out.varint(8 + MOVE_TO);
      if (i === 1) out.varint((units.length - 1) * 8 + LINE_TO);
      out.signed(ux - x);
      out.signed(uy - y);
      [x, y] = [ux, uy];
    }
    if (type === AREAS) out.varint(8 + CLOSE);
  }
  return out.bytes;
}

/** The place where the line from `from` to `to` crosses that from `a` to `b`. */
function crossing(from: SquarePoint, to: SquarePoint, a: SquarePoint, b: SquarePoint): SquarePoint {
  const [here, there] = [sideOf(from, a, b), sideOf(to, a, b)];
  const share = here / (here - there);
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
}

/** The pieces of a line on the positive side of the line from `a` to `b`. */
function lineOver(path: Path, a: SquarePoint, b: SquarePoint): SquarePoint[][] {
  const pieces: SquarePoint[][] = [];
  let piece: SquarePoint[] = [];
  let before: SquarePoint | undefined;
  for (const point of path) {
    const isIn = sideOf(point, a, b) >= 0;
    if (before !== undefined && isIn !== sideOf(before, a, b) >= 0)
      piece.push(crossing(before, point, a, b));
    if (isIn) piece.push(point);
    else if (piece.length > 0) {
      pieces.push(piece);
      piece = [];
    }
    before = point;
  }
  if (piece.length > 0) pieces.push(piece);
  return pieces.filter((each) => each.length > 1);
}

/** The part of a ring on that side; where it was cut, it runs along the line. */
function ringOver(path: Path, a: SquarePoint, b: SquarePoint): SquarePoint[] {
  const out: SquarePoint[] = [];
  for (const [i, from] of path.entries()) {
    const to = path[(i + 1) % path.length] ?? from;
    const isIn = sideOf(from, a, b) >= 0;
    if (isIn) out.push(from);
    if (isIn !== sideOf(to, a, b) >= 0) out.push(crossing(from, to, a, b));
  }
  return out;
}

/** What of `paths` lies in the convex `area`, whose corners are in the sense of `turned`. */
function clipped(paths: readonly Path[], type: number, area: Convex): readonly Path[] {
  let left = paths;
  for (const [i, a] of area.entries()) {
    const b = area[(i + 1) % area.length] ?? a;
    if (type === LINES) left = left.flatMap((path) => lineOver(path, a, b));
    else if (type === AREAS) {
      left = left.map((path) => ringOver(path, a, b)).filter((ring) => ring.length > 2);
    } else left = left.filter(([point]) => point !== undefined && sideOf(point, a, b) >= 0);
  }
  return left;
}

/** Whether every point of `paths` lies in the box round `area` and on its inner side. */
function isIn(paths: readonly Path[], area: Convex): boolean {
  let [west, north, east, south] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const path of paths) {
    for (const [x, y] of path) {
      west = min(west, x);
      north = min(north, y);
      east = max(east, x);
      south = max(south, y);
    }
  }
  if (west > east) return true;
  // The area is convex, so a box whose corners lie in it lies in it whole.
  return boxShape({ west, north, east, south }).every((corner) =>
    area.every((a, i) => sideOf(corner, a, area[(i + 1) % area.length] ?? a) >= 0),
  );
}

/** A layer of the tile that is made. */
interface JoinedLayer {
  readonly name: Uint8Array;
  readonly extent: number;
  readonly version: number;
  readonly features: Uint8Array[];
  readonly keys: Uint8Array[];
  readonly values: Uint8Array[];
}

/** Adds one layer of the tile of `part`. */
function addLayer(bytes: Uint8Array, part: VectorPart, into: Map<string, JoinedLayer>): void {
  let name: Uint8Array = new Uint8Array(0);
  let extent = DEFAULT_EXTENT;
  let version = 2;
  const [features, keys, values]: [Uint8Array[], Uint8Array[], Uint8Array[]] = [[], [], []];
  eachField(bytes, (field, layer) => {
    if (field === LAYER.name) name = layer.part();
    else if (field === LAYER.features) features.push(layer.part());
    else if (field === LAYER.keys) keys.push(layer.part());
    else if (field === LAYER.values) values.push(layer.part());
    else if (field === LAYER.extent) extent = max(1, layer.varint());
    else if (field === LAYER.version) version = layer.varint();
    else return false;
    return true;
  });
  // Only compared: names of the pack builder are plain letters.
  const key = name.reduce((text, letter) => text + String.fromCharCode(letter), '');
  if (part.without?.has(key) === true) return;
  const joined = into.get(key) ?? { name, extent, version, features: [], keys: [], values: [] };
  into.set(key, joined);
  const [firstKey, firstValue] = [joined.keys.length, joined.values.length];
  // One by one: a tile of somebody else may hold more than a call takes.
  for (const each of keys) joined.keys.push(each);
  for (const each of values) joined.values.push(each);

  const { depth, place, areas } = part;
  const times = 1 << depth;
  const at = (x: number, y: number): SquarePoint => [
    (x / extent) * times - place[0],
    (y / extent) * times - place[1],
  ];
  const isSame = depth === 0 && extent === joined.extent;
  const grounds = (areas ?? (isSame ? [] : [WHOLE_TILE])).map(turned);
  for (const feature of features) {
    let id: number | undefined;
    let type = 0;
    let tags: Uint8Array = new Uint8Array(0);
    let packed: Uint8Array = new Uint8Array(0);
    eachField(feature, (field, message) => {
      if (field === FEATURE.id) id = message.varint();
      else if (field === FEATURE.type) type = message.varint();
      else if (field === FEATURE.tags) tags = message.part();
      else if (field === FEATURE.geometry) packed = message.part();
      else return false;
      return true;
    });
    // One for each piece of ground, so that a road cut in two is still one road on each side.
    let geometries: readonly Uint8Array[] = [packed];
    if (grounds.length > 0) {
      const paths = readPaths(packed, at);
      const whole = grounds.some((area) => isIn(paths, area));
      if (!whole) {
        const box = boxOf(paths.flat());
        geometries = grounds
          .filter((area) => type === POINTS || meets(boxOf(area), box))
          .map((area) => writePaths(clipped(paths, type, area), type, joined.extent));
      } else if (!isSame) geometries = [writePaths(paths, type, joined.extent)];
    }
    for (const geometry of geometries) {
      if (geometry.length === 0) continue;
      const out = new WireWriter();
      if (id !== undefined) out.number(FEATURE.id, id);
      const [old, renumbered] = [new WireReader(tags), new WireWriter()];
      while (old.isMore) {
        renumbered.varint(old.varint() + firstKey);
        renumbered.varint(old.varint() + firstValue);
      }
      out.part(FEATURE.tags, renumbered.bytes);
      out.number(FEATURE.type, type);
      out.part(FEATURE.geometry, geometry);
      joined.features.push(out.bytes);
    }
  }
}

/** One tile with the features of `parts`, each on the ground of its pack; empty when there are none. */
export function joinVectorTiles(parts: readonly VectorPart[]): Uint8Array<ArrayBuffer> {
  const layers = new Map<string, JoinedLayer>();
  for (const part of parts) {
    eachField(part.bytes, (field, tile) => {
      if (field !== LAYERS) return false;
      addLayer(tile.part(), part, layers);
      return true;
    });
  }
  const out = new WireWriter();
  for (const { name, extent, version, features, keys, values } of layers.values()) {
    if (features.length === 0) continue;
    const layer = new WireWriter();
    layer.number(LAYER.version, version);
    layer.part(LAYER.name, name);
    for (const feature of features) layer.part(LAYER.features, feature);
    for (const key of keys) layer.part(LAYER.keys, key);
    for (const value of values) layer.part(LAYER.values, value);
    layer.number(LAYER.extent, extent);
    out.part(LAYERS, layer.bytes);
  }
  return out.bytes;
}
