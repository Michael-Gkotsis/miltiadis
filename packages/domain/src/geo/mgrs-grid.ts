/**
 * The lines and labels of the MGRS grid over a map view (M1 plan 4.8, 7.1).
 *
 * @remarks
 * Owns: the spacing by zoom, the lines of each true zone in view as polylines in degrees, their labels,
 * and the exact counts of both.
 * Does not own: when to rebuild and how to draw (the map's grid controller); the padding of the view.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Method: the view is cut into the zones that it meets. In each, the lines on whole multiples of the
 * spacing are sampled in the zone's grid, projected back, and clipped to the zone and the view by linear
 * interpolation. Between two samples a line sags from its true curve, at latitude 39 by 0.016 m at 1 km,
 * 0.4 m at 5 km, 6 m at 20 km and 40 m at 50 km, each below a pixel at the zooms that use it.
 *
 * DETERMINISM: `det-math` in one fixed order; zones run from west to east in each strip of latitude,
 * eastings before northings. Test: `geo.golden.test.ts`.
 */
import { abs, ceil, floor, max, min } from '../det-math/exact.ts';
import { cos } from '../det-math/trig.ts';
import { longitudeDifference, RADIANS_PER_DEGREE } from './geodetic.ts';
import { squareLettersOf } from './mgrs.ts';
import {
  projectForward,
  projectInverse,
  SOUTH_FALSE_NORTHING_M,
  UTM_WGS84,
} from './transverse-mercator.ts';
import { centralMeridianOf, utmZoneOf, type UtmZone } from './utm.ts';

/** A rectangle of the map in degrees; `east` is above `west`, also past 180. */
export interface GridView {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}

/** The label of one line, at its southern or western end. */
export interface MgrsLineLabel {
  readonly kind: 'easting' | 'northing';
  /** The digits of the line inside its 100 km square: `395` at 100 m, `39` at 1 km, `3` at 10 km. */
  readonly text: string;
  /** The index of the line in `lineStart`. */
  readonly line: number;
  /** The easting or northing of the line in its zone, in metres. */
  readonly valueM: number;
  readonly latDeg: number;
  readonly lonDeg: number;
}

/** The two letters of a 100 km square, at its centre; only at the spacing of 100 km. */
export interface MgrsSquareLabel {
  readonly kind: 'square';
  readonly text: string;
  readonly latDeg: number;
  readonly lonDeg: number;
}

/** A label of the grid. */
export type MgrsGridLabel = MgrsLineLabel | MgrsSquareLabel;

/** Where `mgrsGridLines` writes. It replaces an array that is too small, so read the fields after a call. */
export interface MgrsGridBuffers {
  /** UNITS: longitude and latitude of each vertex in degrees, two numbers a vertex. */
  coords: Float64Array;
  /** UNITS: the first vertex of each line, and after the last line the number of all vertices. */
  lineStart: Uint32Array;
  labels: MgrsGridLabel[];
}

/** What `mgrsGridLines` wrote. */
export interface MgrsGridCounts {
  readonly lines: number;
  readonly vertices: number;
  /** The distance between lines in metres; 0 when no grid fits the view. */
  readonly levelM: number;
}

/** The spacings, the lowest zoom at which each stays 40 pixels apart, and the metres between samples. */
const LEVELS = [
  { levelM: 100, minZoom: 14.6, stepM: 1_000 },
  { levelM: 1_000, minZoom: 11.3, stepM: 5_000 },
  { levelM: 10_000, minZoom: 8, stepM: 20_000 },
  { levelM: 100_000, minZoom: 4.6, stepM: 50_000 },
] as const;

/**
 * A tilted map sees much farther than its zoom says. A spacing that needs more lines than this is passed
 * over for the next one. An untilted view of 3,840 pixels, padded by half, needs about 400 by the estimate.
 */
const MAX_LINES = 600;

const METRES_PER_DEGREE = 111_320;

/** The latitudes at which the zones change their edges: Norway and Svalbard. */
const STRIPS = [-80, 56, 64, 72, 84] as const;

/** Every zone edge is a multiple of this. */
const CELL_DEG = 3;

/** UNITS: the layouts of `projectForward` and `projectInverse`. */
const scratch = new Float64Array(4);

/** A part of the view in one zone, and the central meridian of the zone in the longitudes of the view. */
interface Region extends GridView {
  readonly zone: UtmZone;
  readonly lon0Deg: number;
}

/** The zones in view, each clipped to the view. */
function regionsOf(view: GridView): Region[] {
  const regions: Region[] = [];
  for (const [i, bottom] of STRIPS.slice(0, -1).entries()) {
    const south = max(view.south, bottom);
    const north = min(view.north, STRIPS[i + 1] ?? bottom);
    if (!(south < north)) continue;
    const inStrip: Region[] = [];
    for (let c = floor(view.west / CELL_DEG); c * CELL_DEG < view.east; c += 1) {
      const middle = longitudeDifference(0, (c + 0.5) * CELL_DEG);
      const zone = utmZoneOf({ latDeg: bottom, lonDeg: middle });
      if (!zone.ok) continue; // never: `bottom` is a latitude of UTM
      const west = max(view.west, c * CELL_DEG);
      const east = min(view.east, (c + 1) * CELL_DEG);
      const last = inStrip.at(-1);
      if (last?.zone === zone.value) {
        inStrip[inStrip.length - 1] = { ...last, east };
        continue;
      }
      const lon0Deg = west + longitudeDifference(west, centralMeridianOf(zone.value));
      inStrip.push({ west, south, east, north, zone: zone.value, lon0Deg });
    }
    regions.push(...inStrip);
  }
  return regions;
}

/** The smallest rectangle of the zone's grid that holds a region; northings count from the equator. */
function boundsOf(region: Region): GridView {
  // Along an edge the extremes lie at its ends, at the central meridian or on the equator.
  const lats = [region.south, region.north];
  if (region.south < 0 && region.north > 0) lats.push(0);
  const lons = [region.west - region.lon0Deg, region.east - region.lon0Deg];
  if (region.west < region.lon0Deg && region.east > region.lon0Deg) lons.push(0);
  const eastings: number[] = [];
  const northings: number[] = [];
  for (const latDeg of lats) {
    for (const dLonDeg of lons) {
      projectForward(UTM_WGS84, latDeg, dLonDeg, scratch);
      eastings.push(scratch[0] ?? 0); // SAFETY: `scratch` has four elements
      northings.push(scratch[1] ?? 0);
    }
  }
  return {
    west: min(...eastings),
    south: min(...northings),
    east: max(...eastings),
    north: max(...northings),
  };
}

/** Appends lines to the caller's buffers and grows them when they are full. */
class LineWriter {
  lines = 0;
  vertices = 0;
  private isOpen = false;
  private readonly out: MgrsGridBuffers;

  constructor(out: MgrsGridBuffers) {
    this.out = out;
    out.labels.length = 0;
  }

  /** Ends the current line, so that the next vertex starts another. */
  close(): void {
    this.isOpen = false;
  }

  /** Adds the part of a segment that lies in the region, from the share `t0` of its length to `t1`. */
  segment(region: Region, lon0: number, lat0: number, lon1: number, lat1: number): void {
    let t0 = 0;
    let t1 = 1;
    const clip = (from: number, change: number, low: number, high: number): void => {
      if (change === 0) {
        if (from < low || from > high) t1 = -1;
        return;
      }
      const a = (low - from) / change;
      const b = (high - from) / change;
      t0 = max(t0, min(a, b));
      t1 = min(t1, max(a, b));
    };
    clip(lon0, lon1 - lon0, region.west, region.east);
    clip(lat0, lat1 - lat0, region.south, region.north);
    if (t0 >= t1) {
      this.close();
      return;
    }
    const at = (t: number): void => {
      // The clip keeps rounding from carrying a vertex over the edge of the zone.
      const lon = max(region.west, min(region.east, lon0 + t * (lon1 - lon0)));
      this.vertex(t === 1 ? lon1 : lon, t === 1 ? lat1 : lat0 + t * (lat1 - lat0));
    };
    if (t0 > 0) this.close();
    if (!this.isOpen) at(t0);
    at(t1);
    if (t1 < 1) this.close();
  }

  /** Ends the list of line starts. */
  finish(): void {
    this.room();
    this.out.lineStart[this.lines] = this.vertices;
  }

  private vertex(lonDeg: number, latDeg: number): void {
    this.room();
    if (!this.isOpen) {
      this.out.lineStart[this.lines] = this.vertices;
      this.lines += 1;
      this.isOpen = true;
    }
    this.out.coords[2 * this.vertices] = lonDeg;
    this.out.coords[2 * this.vertices + 1] = latDeg;
    this.vertices += 1;
  }

  /** Makes room for one more vertex and one more line start with the end mark. */
  private room(): void {
    const { coords, lineStart } = this.out;
    if (2 * this.vertices + 2 > coords.length) {
      this.out.coords = new Float64Array(max(2048, 2 * coords.length));
      this.out.coords.set(coords);
    }
    if (this.lines + 2 > lineStart.length) {
      this.out.lineStart = new Uint32Array(max(256, 2 * lineStart.length));
      this.out.lineStart.set(lineStart);
    }
  }
}

/** The northing as a map shows it: south of the equator it counts down from 10,000,000 m. */
const shownNorthing = (northM: number): number =>
  northM < 0 ? northM + SOUTH_FALSE_NORTHING_M : northM;

/** The digits of a grid line inside its 100 km square, at a spacing below 100 km. */
const digitsOf = (valueM: number, levelM: number): string =>
  String((valueM % 100_000) / levelM).padStart(String(100_000 / levelM).length - 1, '0');

/** Writes every line of one direction in a region. */
function writeLines(
  region: Region,
  bounds: GridView,
  kind: MgrsLineLabel['kind'],
  level: (typeof LEVELS)[number],
  writer: LineWriter,
  out: MgrsGridBuffers,
): void {
  const { levelM, stepM } = level;
  const isEasting = kind === 'easting';
  const [from, to] = isEasting ? [bounds.west, bounds.east] : [bounds.south, bounds.north];
  const [start, end] = isEasting ? [bounds.south, bounds.north] : [bounds.west, bounds.east];
  const samples = ceil(end / stepM) - floor(start / stepM);
  for (let k = ceil(from / levelM); k * levelM <= to; k += 1) {
    const value = k * levelM;
    const firstLine = writer.lines;
    const firstVertex = writer.vertices;
    let lon0 = 0;
    let lat0 = 0;
    for (let s = 0; s <= samples; s += 1) {
      const along = (floor(start / stepM) + s) * stepM;
      projectInverse(UTM_WGS84, isEasting ? value : along, isEasting ? along : value, scratch);
      const lat1 = scratch[0] ?? 0; // SAFETY: `scratch` has four elements
      const lon1 = region.lon0Deg + (scratch[1] ?? 0);
      if (s > 0) writer.segment(region, lon0, lat0, lon1, lat1);
      lon0 = lon1;
      lat0 = lat1;
    }
    writer.close();
    if (levelM === 100_000 || writer.vertices === firstVertex) continue;
    const valueM = isEasting ? value : shownNorthing(value);
    for (let line = firstLine; line < writer.lines; line += 1) {
      const vertex = out.lineStart[line] ?? 0; // SAFETY: the line was just written
      out.labels.push({
        kind,
        text: digitsOf(valueM, levelM),
        line,
        valueM,
        latDeg: out.coords[2 * vertex + 1] ?? 0,
        lonDeg: out.coords[2 * vertex] ?? 0,
      });
    }
  }
}

/** Names the 100 km squares whose centres lie in a region. */
function writeSquares(region: Region, bounds: GridView, labels: MgrsGridLabel[]): void {
  const size = 100_000;
  for (let row = floor(bounds.south / size); row * size < bounds.north; row += 1) {
    for (let column = floor(bounds.west / size); column * size < bounds.east; column += 1) {
      projectInverse(UTM_WGS84, (column + 0.5) * size, (row + 0.5) * size, scratch);
      const latDeg = scratch[0] ?? 0; // SAFETY: `scratch` has four elements
      const lonDeg = region.lon0Deg + (scratch[1] ?? 0);
      const isInside =
        latDeg >= region.south &&
        latDeg < region.north &&
        lonDeg >= region.west &&
        lonDeg < region.east;
      if (!isInside) continue;
      const text = squareLettersOf(region.zone, column * size, shownNorthing(row * size));
      labels.push({ kind: 'square', text, latDeg, lonDeg });
    }
  }
}

/** The finest spacing that the zoom allows and that needs no more than `MAX_LINES` lines by an upper estimate. */
function levelOf(view: GridView, zoom: number): (typeof LEVELS)[number] | undefined {
  const equatorward = view.south < 0 && view.north > 0 ? 0 : min(abs(view.south), abs(view.north));
  const widthDeg = (view.east - view.west) * cos(equatorward * RADIANS_PER_DEGREE);
  // Each zone has northings of its own.
  const zones = ceil((view.east - view.west) / 6) + 1;
  const spanM = (widthDeg + zones * (view.north - view.south)) * METRES_PER_DEGREE;
  return LEVELS.find(({ levelM, minZoom }) => zoom >= minZoom && spanM / levelM <= MAX_LINES);
}

/**
 * Writes the MGRS grid of a view into `out`: the lines of each point's true zone, 100 m, 1 km, 10 km or
 * 100 km apart, clipped to the view, with their labels.
 *
 * @remarks
 * The cost is lines times samples: a view of 8 by 5 km at 100 m has about 130 lines and at most 1,170
 * inverse projections. The caller pads the view and calls again only when the padded view or the spacing
 * changed. Outside 80 S to 84 N there is no grid. A view that is empty or no rectangle gives none.
 *
 * DETERMINISM: see the module header.
 *
 * @param view - The rectangle of the map to cover.
 * @param zoom - The zoom of the map, with tiles of 512 pixels.
 * @param out - The buffers of the caller, overwritten; keep them for the next call.
 */
export function mgrsGridLines(view: GridView, zoom: number, out: MgrsGridBuffers): MgrsGridCounts {
  const writer = new LineWriter(out);
  const isRectangle =
    view.west < view.east &&
    view.south < view.north &&
    abs(view.west) <= 540 &&
    view.east - view.west <= 360;
  const inside = { ...view, south: max(view.south, -80), north: min(view.north, 84) };
  const level = isRectangle && inside.south < inside.north ? levelOf(inside, zoom) : undefined;
  if (level !== undefined) {
    for (const region of regionsOf(inside)) {
      const bounds = boundsOf(region);
      writeLines(region, bounds, 'easting', level, writer, out);
      writeLines(region, bounds, 'northing', level, writer, out);
      if (level.levelM === 100_000) writeSquares(region, bounds, out.labels);
    }
  }
  writer.finish();
  return { lines: writer.lines, vertices: writer.vertices, levelM: level?.levelM ?? 0 };
}
