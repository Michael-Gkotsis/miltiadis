/**
 * The area of a new pack as boxes in degrees: what the picture shows, what fits into a pack and a
 * corner that is pulled (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: `Box` and the arithmetic on it. Distances are rough, on a sphere; they place a frame on a picture
 * and are never a measurement.
 * Does not own: the frame of a pack, which the builder rounds on the ground (`@miltiadis/packs`).
 * Runs in: Electron renderer; pure.
 */

/** West, south, east and north, in WGS 84 degrees. */
export type Box = readonly [west: number, south: number, east: number, north: number];

/** A corner of a box. */
export type Corner = 'north-west' | 'north-east' | 'south-east' | 'south-west';

/** The corners, clockwise. */
export const CORNERS: readonly Corner[] = ['north-west', 'north-east', 'south-east', 'south-west'];

/** The picture's width to its height, on the ground and on the screen. */
export const VIEW_RATIO = 1.6;

const METRES_PER_DEGREE = 111_320;
/** The longest side offered by itself: a pack has 100 km at most, and its frame is a little larger. */
const LONGEST_M = 90_000;
/** The shortest side that a corner can be pulled to. */
const SHORTEST_M = 500;
/** The room round the files in the picture, for each side. */
const MARGIN = 0.06;

const metresEast = ([, south, , north]: Box): number =>
  METRES_PER_DEGREE * Math.cos((((south + north) / 2) * Math.PI) / 180);

/** The width and height of a box on the ground, in metres. */
export function sizeOf(box: Box): { readonly widthM: number; readonly heightM: number } {
  const [west, south, east, north] = box;
  return { widthM: (east - west) * metresEast(box), heightM: (north - south) * METRES_PER_DEGREE };
}

/** The box round all of `boxes`; `null` for none. */
export function around(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null;
  return [
    Math.min(...boxes.map(([west]) => west)),
    Math.min(...boxes.map(([, south]) => south)),
    Math.max(...boxes.map(([, , east]) => east)),
    Math.max(...boxes.map(([, , , north]) => north)),
  ];
}

/** The box of this size round the middle of `box`. */
function sized(box: Box, widthM: number, heightM: number): Box {
  const [west, south, east, north] = box;
  const [lon, lat] = [(west + east) / 2, (south + north) / 2];
  const [dx, dy] = [widthM / metresEast(box) / 2, heightM / METRES_PER_DEGREE / 2];
  return [
    Math.max(-180, lon - dx),
    Math.max(-90, lat - dy),
    Math.min(180, lon + dx),
    Math.min(90, lat + dy),
  ];
}

/** `box`, or the middle of it when it is longer than a pack may be. */
export function fitting(box: Box): Box {
  const { widthM, heightM } = sizeOf(box);
  if (widthM <= LONGEST_M && heightM <= LONGEST_M) return box;
  return sized(box, Math.min(widthM, LONGEST_M), Math.min(heightM, LONGEST_M));
}

/** `box`, or as much of it round `lon`, `lat` as a pack may be, when it is longer. */
export function fittingRound(box: Box, [lon, lat]: readonly [number, number]): Box {
  const { widthM, heightM } = sizeOf(box);
  const [dx, dy] = [
    Math.min(widthM, LONGEST_M) / metresEast(box) / 2,
    Math.min(heightM, LONGEST_M) / METRES_PER_DEGREE / 2,
  ];
  const x = Math.min(box[2] - dx, Math.max(box[0] + dx, lon));
  const y = Math.min(box[3] - dy, Math.max(box[1] + dy, lat));
  return [x - dx, y - dy, x + dx, y + dy];
}

/** What the picture shows so that `box` stands in it with room round it. */
export function viewOf(box: Box): Box {
  const { widthM, heightM } = sizeOf(box);
  const scale = 1 + 2 * MARGIN;
  const wide = Math.max(widthM * scale, heightM * scale * VIEW_RATIO, SHORTEST_M * 2);
  return sized(box, wide, wide / VIEW_RATIO);
}

/** How much larger than a small area the ground around it is that the picture shows. */
const AROUND = 2.2;

/** The view for `area` in the middle of files that cover `everything`: all of it, unless `area` is small in it. */
function viewFor(area: Box, everything: Box): Box {
  const { widthM, heightM } = sizeOf(area);
  const near = viewOf(sized(area, widthM * AROUND, heightM * AROUND));
  const far = viewOf(around([area, everything]) ?? area);
  return sizeOf(near).widthM < sizeOf(far).widthM ? near : far;
}

/**
 * `view` while `area` can be worked on in it, or a better one: the frame is too small to hold its corners,
 * or has come to the edge, where it could not be pulled further.
 */
export function keptView(view: Box | null, area: Box, everything: Box): Box {
  if (view === null) return viewFor(area, everything);
  const [whole, own] = [sizeOf(view), sizeOf(area)];
  const isSmall = Math.max(own.widthM / whole.widthM, own.heightM / whole.heightM) < 0.2;
  const [x, y] = [(view[2] - view[0]) / 50, (view[3] - view[1]) / 50];
  const isAtEdge =
    area[0] < view[0] + x ||
    area[1] < view[1] + y ||
    area[2] > view[2] - x ||
    area[3] > view[3] - y;
  return isSmall || isAtEdge ? viewFor(area, everything) : view;
}

/** `area` with one corner at `lon`, `lat`, inside `view` and never smaller than a pack is useful. */
export function pulled(area: Box, corner: Corner, lon: number, lat: number, view: Box): Box {
  const [west, south, east, north] = area;
  const least = { lon: SHORTEST_M / metresEast(area), lat: SHORTEST_M / METRES_PER_DEGREE };
  const inView = {
    lon: Math.min(view[2], Math.max(view[0], lon)),
    lat: Math.min(view[3], Math.max(view[1], lat)),
  };
  const isWest = corner.endsWith('west');
  const isSouth = corner.startsWith('south');
  return [
    isWest ? Math.min(inView.lon, east - least.lon) : west,
    isSouth ? Math.min(inView.lat, north - least.lat) : south,
    isWest ? east : Math.max(inView.lon, west + least.lon),
    isSouth ? north : Math.max(inView.lat, south + least.lat),
  ];
}

/** Whether two boxes share ground. */
export function overlaps(a: Box, b: Box): boolean {
  return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}
