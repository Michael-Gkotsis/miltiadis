/**
 * The way along the roads that a roughly drawn line means (M1 plan 8, ADR-0058).
 *
 * @remarks
 * Owns: which tiles are read, and the way that costs least from point to point.
 * Does not own: the tiles (`shared/map-adapter`), the network (`graph.ts`) or what is drawn.
 * Runs in: Electron renderer, loaded when a line is first drawn along roads.
 *
 * Each point may lie on any road within reach of it. The cost of a way is its length, dearer the
 * further it runs from the drawn line, plus twice the distance of each point from its road; the least
 * of all points together is taken (the idea of map matching by hidden states: Newson and Krumm, 2009).
 * So a point set carelessly beside a crossing does not send the way into the side road.
 *
 * It says where the map's road runs, which can lie metres from the real one, and it plans no route:
 * how fast or how safe a road is plays no part.
 *
 * A line is matched in parts, each with its own network and the control given back between them, so
 * that a line across the pack neither stops the interface nor holds all its roads at once. A leg that
 * is known is kept; two legs on each side of a new one are matched again, since they may turn with it.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { BasemapTiles } from '@/shared/map-adapter/index.ts';
import type { Way } from '../../model/measurement.ts';
import { isSamePlace } from '../shape.ts';
import { apart, cutToTile, nearestOn, networkOf, type Node } from './graph.ts';
import { roadsOfTile, TILE_UNITS, type Unit } from './tile.ts';

/** How far beside a leg roads are looked for: this, or a quarter of the leg up to the larger. */
const BESIDE_M = 300;
const BESIDE_MOST_M = 1500;
/** The most tiles for one leg: one that needs more, from about 9 km on, is left as it was drawn. */
const MOST_TILES = 64;
/** A part takes in no further leg beyond so many tiles. */
const PART_TILES = 24;
/** The tiles that are read between two pauses. */
const AT_ONCE = 4;
/** The tiles whose roads are kept for the next question. */
const MOST_KEPT = 400;
/** The legs of one part, and those at its ends that are matched again with what comes next to them. */
const MOST_LEGS = 40;
const LOOK_BACK = 2;
/** A point that must go on from a known place is held to the roads there, in units. */
const PINNED = 1;
/** The roads that one point may mean. */
const MOST_ROADS = 8;
/** A way this many times as long as its leg is no way that the leg means. */
const LONGEST = 12;
/** At most so much dearer is ground far from the line than ground on it. */
const DEAREST = 3;

/** The length of the equator of WGS 84. */
const EQUATOR_M = 40_075_017;

/** Longitude and latitude to units at the tiles' zoom, and back (Web Mercator, as the tiles are). */
function projection(zoom: number) {
  const world = 2 ** zoom * TILE_UNITS;
  return {
    unitsPerMetre: (latDeg: number): number =>
      world / (EQUATOR_M * Math.cos((latDeg * Math.PI) / 180)),
    toUnit: ({ latDeg, lonDeg }: Geodetic): Unit => [
      ((lonDeg + 180) / 360) * world,
      ((1 - Math.asinh(Math.tan((latDeg * Math.PI) / 180)) / Math.PI) / 2) * world,
    ],
    toPlace: ([x, y]: Unit): Geodetic => ({
      latDeg: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / world))) * 180) / Math.PI,
      lonDeg: (x / world) * 360 - 180,
    }),
  };
}

/** The roads that were read of each opening of a pack, by tile. */
const roadsRead = new WeakMap<BasemapTiles, Map<string, readonly Unit[][]>>();

async function roadsAt(tiles: BasemapTiles, x: number, y: number): Promise<readonly Unit[][]> {
  let read = roadsRead.get(tiles);
  if (read === undefined || read.size > MOST_KEPT) {
    read = new Map();
    roadsRead.set(tiles, read);
  }
  const key = `${String(x)}/${String(y)}`;
  let found = read.get(key);
  if (found === undefined) {
    const corner: Unit = [x * TILE_UNITS, y * TILE_UNITS];
    const bytes = new Uint8Array(await tiles.read(x, y));
    found = roadsOfTile(bytes, x, y).flatMap((line) => cutToTile(line, corner));
    read.set(key, found);
  }
  return found;
}

/** Puts the tiles beside the leg from `a` to `b` in `found`; false if they are more than one part has. */
function addBeside(found: Map<string, Unit>, a: Unit, b: Unit, unitsPerMetre: number): boolean {
  const length = apart(a, b);
  const beside = Math.min(
    BESIDE_MOST_M * unitsPerMetre,
    Math.max(BESIDE_M * unitsPerMetre, length / 4),
  );
  const stops = Math.ceil(length / (TILE_UNITS / 2)) + 1;
  if (stops > 2 * MOST_TILES) return false;
  const tile = (unit: number): number => Math.floor(unit / TILE_UNITS);
  for (let stop = 0; stop <= stops; stop += 1) {
    const x = a[0] + ((b[0] - a[0]) * stop) / stops;
    const y = a[1] + ((b[1] - a[1]) * stop) / stops;
    for (let tx = tile(x - beside); tx <= tile(x + beside); tx += 1) {
      for (let ty = tile(y - beside); ty <= tile(y + beside); ty += 1) {
        found.set(`${String(tx)}/${String(ty)}`, [tx, ty]);
      }
    }
    if (found.size > MOST_TILES) return false;
  }
  return true;
}

/** One straight piece of road, and the places that were put on it. */
interface Piece {
  readonly a: Node;
  readonly b: Node;
  readonly places: Node[];
}

/** Each piece of the network once: a pair of nodes knows each other both ways. */
const piecesOf = (nodes: readonly Node[]): readonly Piece[] =>
  nodes.flatMap((a) =>
    a.next
      .filter((b) => a.at[0] < b.at[0] || (a.at[0] === b.at[0] && a.at[1] < b.at[1]))
      .map((b) => ({ a, b, places: [] })),
  );

/** The nodes put on the roads within `reach` of `p`, nearest first; they become part of the network. */
function placesOn(pieces: readonly Piece[], p: Unit, reach: number): Map<Node, number> {
  const near: { readonly away: number; readonly at: Unit; readonly piece: Piece }[] = [];
  const [x, y] = p;
  for (const piece of pieces) {
    const [a, b] = [piece.a.at, piece.b.at];
    if (b[0] < x - reach || a[0] > x + reach) continue;
    if (Math.min(a[1], b[1]) > y + reach || Math.max(a[1], b[1]) < y - reach) continue;
    const at = nearestOn(p, a, b);
    const away = apart(at, p);
    if (away <= reach) near.push({ away, at, piece });
  }
  near.sort((one, other) => one.away - other.away);
  const places = new Map<Node, number>();
  for (const { away, at, piece } of near.slice(0, MOST_ROADS)) {
    // Joined to the places that are on the piece already, not only to its ends: else the way to one
    // further on would first go back to an end.
    const node: Node = { at, next: [piece.a, piece.b, ...piece.places] };
    for (const other of node.next) other.next.push(node);
    piece.places.push(node);
    places.set(node, away);
  }
  return places;
}

/** The least of the costs that are waiting comes out first. */
class Queue {
  readonly #heap: (readonly [cost: number, node: Node])[] = [];

  push(cost: number, node: Node): void {
    const heap = this.#heap;
    let at = heap.length;
    heap.push([cost, node]);
    while (at > 0) {
      const above = (at - 1) >> 1;
      const parent = heap[above];
      if (parent === undefined || parent[0] <= cost) break;
      heap[at] = parent;
      at = above;
    }
    heap[at] = [cost, node];
  }

  pop(): readonly [cost: number, node: Node] | undefined {
    const heap = this.#heap;
    const least = heap[0];
    const last = heap.pop();
    if (last === undefined || heap.length === 0) return least;
    let at = 0;
    for (;;) {
      const left = 2 * at + 1;
      const [one, other] = [heap[left], heap[left + 1]];
      if (one === undefined) break;
      const isOther = other !== undefined && other[0] < one[0];
      const child = isOther ? other : one;
      if (child[0] >= last[0]) break;
      heap[at] = child;
      at = isOther ? left + 1 : left;
    }
    heap[at] = last;
    return least;
  }
}

/** How a place on a road is reached at least cost: the way from a place of the point before. */
interface Reached {
  readonly cost: number;
  /** From the place before to this one; `null` where the way starts anew. */
  readonly way: readonly Node[] | null;
}

type Stage = ReadonlyMap<Node, Reached>;

/** The least costs from the places of `stage` to `places`, for the leg from `a` to `b`. */
function goOn(
  stage: Stage,
  places: ReadonlyMap<Node, number>,
  [a, b]: readonly [Unit, Unit],
  reach: number,
): Stage {
  const costs = new Map<Node, number>();
  const cameFrom = new Map<Node, Node>();
  const queue = new Queue();
  let least = Infinity;
  for (const [node, { cost }] of stage) {
    costs.set(node, cost);
    queue.push(cost, node);
    least = Math.min(least, cost);
  }
  const most = least + LONGEST * apart(a, b) + 8 * reach;
  let missing = places.size;
  for (let next = queue.pop(); next !== undefined && missing > 0; next = queue.pop()) {
    const [cost, node] = next;
    if (cost > most) break;
    if (cost > (costs.get(node) ?? Infinity)) continue;
    if (places.has(node)) missing -= 1;
    for (const to of node.next) {
      const middle: Unit = [(node.at[0] + to.at[0]) / 2, (node.at[1] + to.at[1]) / 2];
      const away = apart(nearestOn(middle, a, b), middle) / reach;
      const sum = cost + apart(node.at, to.at) * (1 + Math.min(DEAREST, away));
      if (sum >= (costs.get(to) ?? Infinity)) continue;
      costs.set(to, sum);
      cameFrom.set(to, node);
      queue.push(sum, to);
    }
  }
  const reached = new Map<Node, Reached>();
  for (const [node, away] of places) {
    const cost = costs.get(node);
    if (cost === undefined || cost > most) continue;
    const way = [node];
    for (let at = cameFrom.get(node); at !== undefined; at = cameFrom.get(at)) way.unshift(at);
    reached.set(node, { cost: cost + 2 * away, way });
  }
  return reached;
}

const startAt = (places: ReadonlyMap<Node, number>): Stage =>
  new Map([...places].map(([node, away]) => [node, { cost: 2 * away, way: null }]));

/** A point of a part, and how far from it its road may lie. */
interface Stop {
  readonly at: Unit;
  readonly reach: number;
}

/** The way of each leg of `stops`, `null` where no road leads along it. */
function waysAlong(
  nodes: readonly Node[],
  stops: readonly Stop[],
  reach: number,
): readonly (readonly Unit[] | null)[] {
  const stages: Stage[] = [];
  const pieces = piecesOf(nodes);
  for (const [i, { at: point, reach: near }] of stops.entries()) {
    const places = placesOn(pieces, point, near);
    const [before, last] = [stops[i - 1]?.at, stages.at(-1)];
    const reached =
      before === undefined || last === undefined || last.size === 0
        ? undefined
        : goOn(last, places, [before, point], reach);
    stages.push(reached === undefined || reached.size === 0 ? startAt(places) : reached);
  }
  // Back from the last point, each time to the place that the way came from.
  const ways: (readonly Unit[] | null)[] = [];
  let at: Node | undefined;
  for (const stage of stages.toReversed()) {
    if (at === undefined || !stage.has(at)) {
      let least = Infinity;
      at = undefined;
      for (const [node, { cost }] of stage) {
        if (cost >= least) continue;
        least = cost;
        at = node;
      }
    }
    const way = at === undefined ? null : (stage.get(at)?.way ?? null);
    ways.unshift(way === null ? null : way.map((node) => node.at));
    at = way?.[0];
  }
  return ways.slice(1);
}

/** Lets the interface answer what came in the meantime. */
const pause = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve);
  });

/** What was found for a leg: a course along roads, `null` for none, `undefined` before it is asked. */
type Found = readonly Geodetic[] | null | undefined;

/** Which legs are matched: the new ones and those next to them. */
function asksAgain(known: readonly Found[]): readonly boolean[] {
  return known.map((_, i) =>
    known.slice(Math.max(0, i - LOOK_BACK), i + LOOK_BACK + 1).includes(undefined),
  );
}

/** What a question needs besides its line. */
export interface FollowOptions {
  /** How far a point may lie from the road that it means. */
  readonly reachM: number;
  /** What was found for legs before, on the same tiles. */
  readonly known?: readonly Way[];
  /** Asked between two parts: true gives the question up. */
  readonly isOver?: () => boolean;
}

/** Matches the legs of one path; `null` if it was given up. `start` is where its first point went. */
async function matchPath(
  tiles: BasemapTiles,
  path: readonly Geodetic[],
  start: Geodetic | undefined,
  known: readonly Found[],
  { reachM, isOver }: FollowOptions,
): Promise<readonly Found[] | null> {
  const { toUnit, toPlace, unitsPerMetre: scale } = projection(tiles.zoom);
  const unitsPerMetre = scale(path[0]?.latDeg ?? 0);
  const reach = reachM * unitsPerMetre;
  const points = path.map(toUnit);
  const again = asksAgain(known);
  const found: Found[] = known.map((each, i) => (again[i] === true ? undefined : each));

  for (let from = found.indexOf(undefined); from !== -1; from = found.indexOf(undefined, from)) {
    const beside = new Map<string, Unit>();
    let to = from;
    while (to < found.length && found[to] === undefined && to - from < MOST_LEGS) {
      const [a, b] = [points[to], points[to + 1]];
      const wider = new Map(beside);
      if (a === undefined || b === undefined || !addBeside(wider, a, b, unitsPerMetre)) break;
      if (to > from && wider.size > PART_TILES) break;
      for (const [key, tile] of wider) beside.set(key, tile);
      to += 1;
    }
    if (to === from) {
      // One leg alone is too long.
      found[from] = null;
      continue;
    }
    const roads: (readonly Unit[][])[] = [];
    const wanted = [...beside.values()];
    while (roads.length < wanted.length) {
      const some = wanted.slice(roads.length, roads.length + AT_ONCE);
      roads.push(...(await Promise.all(some.map(([x, y]) => roadsAt(tiles, x, y)))));
      await pause();
      if (isOver?.() === true) return null;
    }
    const nodes = networkOf(roads.flat());
    await pause();

    // It goes on where the leg before ended, and ends where the one after begins.
    const [before, after] = [from === 0 ? start : found[from - 1]?.at(-1), found[to]?.[0]];
    const stops = points.slice(from, to + 1).map((at, i): Stop => {
      const pin = i === 0 ? before : i === to - from ? after : undefined;
      return pin === undefined ? { at, reach } : { at: toUnit(pin), reach: PINNED };
    });
    const ways = waysAlong(nodes, stops, reach);
    const isCut = to < found.length && found[to] === undefined;
    const kept = isCut ? Math.max(1, ways.length - LOOK_BACK) : ways.length;
    for (const [i, way] of ways.slice(0, kept).entries()) {
      const line = way?.map(toPlace) ?? null;
      // The very same place, so that there is no gap of a rounding.
      if (line !== null && i === 0 && before !== undefined) line[0] = before;
      if (line !== null && i === ways.length - 1 && after !== undefined)
        line[line.length - 1] = after;
      found[from + i] = line;
    }
  }
  return found;
}

/**
 * The course of every leg of `paths` along the roads of the map.
 *
 * @param tiles - The tiles of the pack that is on the map.
 * @param paths - Lines of points; a later one mostly begins at a point of an earlier one.
 * @param options - The reach, and what is known already.
 * @returns A way for each leg, or `null` if it was given up. Without a road a leg runs straight
 *   between the ends of its neighbours.
 */
export async function followRoads(
  tiles: BasemapTiles,
  paths: readonly (readonly Geodetic[])[],
  options: FollowOptions,
): Promise<readonly Way[] | null> {
  const all: Way[] = [];
  const { toUnit, unitsPerMetre: scale } = projection(tiles.zoom);
  const nameOf = ({ latDeg, lonDeg }: Geodetic): string => `${String(latDeg)} ${String(lonDeg)}`;
  const before = new Map(
    (options.known ?? []).map((way) => [`${nameOf(way.a)} ${nameOf(way.b)}`, way]),
  );
  /** Where a point went, so that a branch begins on the line that it leaves. */
  const wentTo = new Map<string, Geodetic>();
  for (const path of paths) {
    const [first] = path;
    if (first === undefined) continue;
    const start = wentTo.get(nameOf(first));
    let end = start;
    const known = path.slice(1).map((b, i): Found => {
      const way = before.get(`${nameOf(path[i] ?? b)} ${nameOf(b)}`);
      // Found apart from the leg before, as when a line is drawn on, it may begin elsewhere on the roads
      // than that one ends: then it is asked again.
      const isGap = way?.isRoad === true && end !== undefined && !isSamePlace(way.points[0], end);
      end = way?.isRoad === true ? way.points.at(-1) : undefined;
      if (way === undefined || isGap) return undefined;
      return way.isRoad ? way.points : null;
    });
    const found = await matchPath(tiles, path, start, known, options);
    if (found === null) return null;
    for (const [i, b] of path.slice(1).entries()) {
      const a = path[i] ?? b;
      const way = found[i];
      const from = found[i - 1]?.at(-1) ?? (i === 0 ? start : undefined) ?? a;
      const points = way ?? [from, found[i + 1]?.[0] ?? b];
      const isTooLong = !way && !addBeside(new Map(), toUnit(a), toUnit(b), scale(a.latDeg));
      all.push({ a, b, points, isRoad: Boolean(way), ...(isTooLong ? { isTooLong } : {}) });
      const [begin, end] = [points[0], points.at(-1)];
      if (begin !== undefined && i === 0 && start === undefined) wentTo.set(nameOf(a), begin);
      if (end !== undefined) wentTo.set(nameOf(b), end);
    }
  }
  return all;
}
