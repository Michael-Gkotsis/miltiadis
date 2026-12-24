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
 * A line of 3 km among the streets of Athens takes about 0.1 s once its tiles are read.
 */
import { geodesicInverse, type Geodetic } from '@miltiadis/domain';
import type { BasemapTiles } from '@/shared/map-adapter/index.ts';
import type { Way } from '../../model/measurement.ts';
import { apart, cutToTile, nearestOn, networkOf, type Node } from './graph.ts';
import { roadsOfTile, TILE_UNITS, type Unit } from './tile.ts';

/** How far beside a leg roads are looked for: this, or a quarter of the leg up to the larger. */
const BESIDE_M = 300;
const BESIDE_MOST_M = 1500;
/** Beyond this the line is left as it was drawn: 400 tiles are about 350 square kilometres. */
const MOST_TILES = 400;
/** The roads that one point may mean. */
const MOST_ROADS = 8;
/** A way this many times as long as its leg is no way that the leg means. */
const LONGEST = 12;
/** At most so much dearer is ground far from the line than ground on it. */
const DEAREST = 3;

/** Longitude and latitude to units at the tiles' zoom, and back (Web Mercator, as the tiles are). */
function projection(zoom: number) {
  const world = 2 ** zoom * TILE_UNITS;
  return {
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
  if (read === undefined || read.size > MOST_TILES) {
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

/** The tiles beside the legs of `points`, or `null` if they are too many. */
function tilesBeside(points: readonly Unit[], unitsPerMetre: number): readonly Unit[] | null {
  const found = new Map<string, Unit>();
  for (const [i, b] of points.entries()) {
    const a = points[i - 1];
    if (a === undefined) continue;
    const length = apart(a, b);
    const beside = Math.min(
      BESIDE_MOST_M * unitsPerMetre,
      Math.max(BESIDE_M * unitsPerMetre, length / 4),
    );
    const stops = Math.ceil(length / (TILE_UNITS / 2)) + 1;
    if (stops > 2 * MOST_TILES) return null;
    for (let stop = 0; stop <= stops; stop += 1) {
      const x = a[0] + ((b[0] - a[0]) * stop) / stops;
      const y = a[1] + ((b[1] - a[1]) * stop) / stops;
      const tile = (unit: number): number => Math.floor(unit / TILE_UNITS);
      for (let tx = tile(x - beside); tx <= tile(x + beside); tx += 1) {
        for (let ty = tile(y - beside); ty <= tile(y + beside); ty += 1) {
          found.set(`${String(tx)}/${String(ty)}`, [tx, ty]);
        }
      }
    }
    if (found.size > MOST_TILES) return null;
  }
  return [...found.values()];
}

/** The nodes put on the roads within `reach` of `p`, nearest first; they become part of the network. */
function placesOn(nodes: readonly Node[], p: Unit, reach: number): Map<Node, number> {
  const near: { readonly away: number; readonly at: Unit; readonly a: Node; readonly b: Node }[] =
    [];
  const [x, y] = p;
  for (const a of nodes) {
    for (const b of a.next) {
      // Each road once: a pair of nodes knows each other both ways.
      if (a.at[0] > b.at[0] || (a.at[0] === b.at[0] && a.at[1] >= b.at[1])) continue;
      if (b.at[0] < x - reach || a.at[0] > x + reach) continue;
      if (Math.min(a.at[1], b.at[1]) > y + reach || Math.max(a.at[1], b.at[1]) < y - reach)
        continue;
      const at = nearestOn(p, a.at, b.at);
      const away = apart(at, p);
      if (away <= reach) near.push({ away, at, a, b });
    }
  }
  near.sort((one, other) => one.away - other.away);
  const places = new Map<Node, number>();
  for (const { away, at, a, b } of near.slice(0, MOST_ROADS)) {
    const node: Node = { at, next: [a, b] };
    places.set(node, away);
    a.next.push(node);
    b.next.push(node);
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

/** The way of each leg of `points`, `null` where no road leads along it. */
function waysAlong(
  nodes: readonly Node[],
  points: readonly Unit[],
  reach: number,
): readonly (readonly Unit[] | null)[] {
  const stages: Stage[] = [];
  for (const [i, point] of points.entries()) {
    const places = placesOn(nodes, point, reach);
    const [before, last] = [points[i - 1], stages.at(-1)];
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

/**
 * The course of every leg of `paths` along the roads of the map.
 *
 * @param tiles - The tiles of the pack that is on the map.
 * @param paths - Lines of points; a later one mostly begins at a point of an earlier one.
 * @param reachM - How far a point may lie from the road that it means.
 * @returns A way for each leg. Without a road it runs straight between the ends of its neighbours.
 */
export async function followRoads(
  tiles: BasemapTiles,
  paths: readonly (readonly Geodetic[])[],
  reachM: number,
): Promise<readonly Way[]> {
  const { toUnit, toPlace } = projection(tiles.zoom);
  const found: Way[] = [];
  /** Where a point went, so that a branch begins on the line that it leaves. */
  const wentTo = new Map<string, Geodetic>();
  const nameOf = ({ latDeg, lonDeg }: Geodetic): string => `${String(latDeg)} ${String(lonDeg)}`;
  for (const path of paths) {
    const places = path.map((place, i) => (i === 0 ? (wentTo.get(nameOf(place)) ?? place) : place));
    const points = places.map(toUnit);
    const [first, second] = places;
    if (first === undefined || second === undefined) continue;
    const metres = geodesicInverse(first, second);
    if (!metres.ok || metres.value.distanceM === 0) continue;
    const unitsPerMetre = apart(toUnit(first), toUnit(second)) / metres.value.distanceM;
    const beside = tilesBeside(points, unitsPerMetre);
    const read = await Promise.all((beside ?? []).map(([x, y]) => roadsAt(tiles, x, y)));
    const ways = waysAlong(networkOf(read.flat()), points, reachM * unitsPerMetre);
    for (const [i, b] of path.entries()) {
      const a = path[i - 1];
      if (a === undefined) continue;
      const way = ways[i - 1] ?? null;
      const start = ways[i - 2]?.at(-1) ?? points[i - 1];
      const end = ways[i]?.[0] ?? points[i];
      const line = (way ?? [start, end]).flatMap((at) => (at === undefined ? [] : [toPlace(at)]));
      found.push({ a, b, points: line, isRoad: way !== null });
      const [from, to] = [line[0], line.at(-1)];
      if (from !== undefined && i === 1) wentTo.set(nameOf(a), from);
      if (to !== undefined) wentTo.set(nameOf(b), to);
    }
  }
  return found;
}
