/**
 * What can be done to whole drawings: move, turn, resize, part, join and convert them (ADR-0074).
 *
 * @remarks
 * Owns: how each of these leaves a drawing, as a new one.
 * Does not own: single points and legs (`shape.ts`), sizes that are typed (`figures.ts`) or the list and
 * its undo (`../model/arranging.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * Distances and directions are kept on the ellipsoid, so a drawing that is moved far to the north has the
 * same size on the ground and another one on the screen.
 */
import type { Geodetic } from '@miltiadis/domain';
import { hasFill, isEdge, isPath, type MeasureKind } from '../model/kinds.ts';
import type { Extent, Measurement } from '../model/measurement.ts';
import { coursePaths } from './course.ts';
import { edgesOf, madeOf, off, polar } from './figures.ts';
import { cutAt } from './marks.ts';
import { isSamePlace, pathsOf } from './shape.ts';
import { simplified } from './stroke.ts';

type Places = readonly Geodetic[];

/** `measurement` with each of its places where `to` puts it. */
function placed(measurement: Measurement, to: (at: Geodetic) => Geodetic): Measurement {
  const { points, branches, bends } = measurement;
  return {
    ...measurement,
    points: points.map(to),
    branches: branches.map((path) => path.map(to)),
    bends: bends.map(({ a, b, via }) => ({ a: to(a), b: to(b), via: to(via) })),
    // Along roads it is another way there.
    ways: [],
  };
}

/**
 * `measurement` with what lies at `from` at `to`, and the rest as far from there and in the same direction
 * as before: so it keeps its size, and drawings moved together stay joined.
 */
export function carried(measurement: Measurement, from: Geodetic, to: Geodetic): Measurement {
  if (isSamePlace(from, to)) return measurement;
  return placed(measurement, (at) => {
    const { deg, metres } = polar(from, at);
    return off(to, deg, metres);
  });
}

/** The middle of the ground that `measurements` cover, which they are turned and resized about. */
export function middleOf(measurements: readonly Measurement[]): Geodetic | undefined {
  const places = measurements.flatMap((each) => {
    const edges = each.extent?.kind === 'box' ? each.points : edgesOf(each).flat();
    return edges.length > 0 ? edges : pathsOf(each).flat();
  });
  if (places.length === 0) return undefined;
  const middle = (key: keyof Pick<Geodetic, 'latDeg' | 'lonDeg'>): number => {
    const all = places.map((at) => at[key]);
    const least = all.reduce((a, b) => Math.min(a, b));
    return (least + all.reduce((a, b) => Math.max(a, b))) / 2;
  };
  return { latDeg: middle('latDeg'), lonDeg: middle('lonDeg') };
}

export interface Box {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}

/** UNITS: degrees. The box round all that `measurements` reach on the map; null for none. */
export function boxOf(measurements: readonly Measurement[]): Box | null {
  const places = measurements.flatMap((each) => {
    const radiusM = Math.max(0, ...each.rings.map((ring) => ring.radiusM));
    const round = each.points.flatMap((at) =>
      radiusM === 0 ? [] : [0, 90, 180, 270].map((deg) => off(at, deg, radiusM)),
    );
    return [...edgesOf(each).flat(), ...coursePaths(each).flat(), ...each.points, ...round];
  });
  if (places.length === 0) return null;
  const [lats, lons] = [places.map(({ latDeg }) => latDeg), places.map(({ lonDeg }) => lonDeg)];
  const least = (all: readonly number[]): number => all.reduce((a, b) => Math.min(a, b));
  const most = (all: readonly number[]): number => all.reduce((a, b) => Math.max(a, b));
  return { west: least(lons), south: least(lats), east: most(lons), north: most(lats) };
}

const whole = (deg: number): number => Math.round((((deg % 360) + 360) % 360) * 1_000) / 1_000;

/** `measurement` turned clockwise by `deg` about `centre`. */
export function turnedBy(measurement: Measurement, centre: Geodetic, deg: number): Measurement {
  const turned = placed(measurement, (at) => {
    const from = polar(centre, at);
    return off(centre, from.deg + deg, from.metres);
  });
  const { extent } = measurement;
  if (extent?.kind === 'box') {
    return { ...turned, extent: { ...extent, turnDeg: whole(extent.turnDeg + deg) } };
  }
  if (extent?.kind !== 'sector') return turned;
  const { fromDeg, toDeg } = extent;
  return {
    ...turned,
    extent: { ...extent, fromDeg: whole(fromDeg + deg), toDeg: whole(toDeg + deg) },
  };
}

function extentTimes(extent: Extent, factor: number): Extent {
  if (extent.kind === 'box') {
    return { ...extent, lengthM: extent.lengthM * factor, widthM: extent.widthM * factor };
  }
  if (extent.kind === 'sector') {
    return { ...extent, nearM: extent.nearM * factor, farM: extent.farM * factor };
  }
  const { widthM, headM } = extent;
  return { ...extent, widthM: widthM * factor, headM: headM === null ? null : headM * factor };
}

/** UNITS: metres. No size is typed or made smaller or larger than these. */
const [LEAST_SIZE_M, MOST_SIZE_M] = [1, 1_000_000];

const sizesOf = ({ extent, rings }: Measurement): readonly number[] => {
  const radii = rings.map(({ radiusM }) => radiusM);
  if (extent === null) return radii;
  if (extent.kind === 'box') return [extent.lengthM, extent.widthM, ...radii];
  return [extent.kind === 'sector' ? extent.farM : extent.widthM, ...radii];
};

/** `factor`, or as much of it as leaves every size of `measurements` and their distances within the limits. */
export function factorWithin(
  measurements: readonly Measurement[],
  centre: Geodetic,
  factor: number,
): number {
  const sizes = measurements.flatMap(sizesOf);
  const reaches = measurements.flatMap((each) =>
    pathsOf(each).flatMap((path) => path.map((at) => polar(centre, at).metres)),
  );
  const farthest = reaches.reduce((a, b) => Math.max(a, b), 0);
  const least = sizes.reduce((a, b) => Math.min(a, b), farthest > 0 ? farthest : Infinity);
  const most = sizes.reduce((a, b) => Math.max(a, b), farthest);
  // What is beyond a limit already stays as it is, and does not go the other way.
  const smallest = Math.min(1, LEAST_SIZE_M / least);
  const largest = most === 0 ? factor : Math.max(1, MOST_SIZE_M / most);
  return Math.min(Math.max(factor, smallest), largest);
}

/** `measurement` made `factor` times as large on the ground, about `centre`. */
export function sizedBy(measurement: Measurement, centre: Geodetic, factor: number): Measurement {
  const { extent, rings } = measurement;
  return {
    ...placed(measurement, (at) => {
      const { deg, metres } = polar(centre, at);
      return off(centre, deg, metres * factor);
    }),
    extent: extent === null ? null : extentTimes(extent, factor),
    rings: rings.map((ring) => ({ ...ring, radiusM: ring.radiusM * factor })),
  };
}

/** The same line the other way: what stands at its end then stands where it began. */
export function reversed(measurement: Measurement): Measurement {
  const { points, branches, bends, ways } = measurement;
  return {
    ...measurement,
    points: points.toReversed(),
    branches: branches.map((path) => path.toReversed()),
    bends: bends.map(({ a, b, via }) => ({ a: b, b: a, via })),
    ways: ways.map((way) => ({ ...way, a: way.b, b: way.a, points: way.points.toReversed() })),
  };
}

/** One line without branches: what can be parted, joined, simplified and turned into something else. */
export const isPlainLine = ({ kind, branches }: Measurement): boolean =>
  isPath(kind) && branches.length === 0;

/** The bends whose legs are in `points`. */
const bendsIn = ({ bends }: Measurement, points: Places) =>
  bends.filter(({ a, b }) =>
    points.some((point, i) => isSamePlace(point, a) && isSamePlace(points[i + 1], b)),
  );

const withPoints = (measurement: Measurement, points: Places): Measurement => ({
  ...measurement,
  points,
  bends: bendsIn(measurement, points),
});

/** The two lines that `measurement` is parted into at its point `at`; null where it is no inner point. */
export function partedAt(
  measurement: Measurement,
  at: Geodetic,
): readonly [Measurement, Measurement] | null {
  if (!isPlainLine(measurement)) return null;
  const { points } = measurement;
  const i = points.findIndex((point) => isSamePlace(point, at));
  if (i <= 0 || i === points.length - 1) return null;
  return [
    withPoints(measurement, points.slice(0, i + 1)),
    withPoints(measurement, points.slice(i)),
  ];
}

/** `first` with `second` added at whichever of its ends lies nearest; it looks as `first` did. */
export function connected(first: Measurement, second: Measurement): Measurement | null {
  if (!isPlainLine(first) || !isPlainLine(second)) return null;
  const back = reversed(second);
  const ways = [
    { a: first, b: second },
    { a: first, b: back },
    { a: second, b: first },
    { a: back, b: first },
  ].map(({ a, b }) => {
    const [end, start] = [a.points.at(-1), b.points[0]];
    const gapM = end === undefined || start === undefined ? Infinity : polar(end, start).metres;
    return { a, b, gapM };
  });
  const { a, b } = ways.reduce((least, each) => (each.gapM < least.gapM ? each : least));
  const isTouching = isSamePlace(a.points.at(-1), b.points[0]);
  return {
    ...first,
    points: [...a.points, ...b.points.slice(isTouching ? 1 : 0)],
    bends: [...a.bends, ...b.bends],
    ways: [...a.ways, ...b.ways],
  };
}

/** Whether `simpler` would leave points out. */
export const canSimplify = (measurement: Measurement): boolean => {
  const { kind, points, bends } = measurement;
  return (
    (isPlainLine(measurement) || isEdge(kind)) &&
    bends.length === 0 &&
    points.length > (isEdge(kind) ? 3 : 2)
  );
};

/** UNITS: metres. Beyond this every line is one leg. */
const MOST_TOLERANCE_M = 1_000_000;

/** `measurement` with fewer points: without those that show least, from `toleranceM` on. */
export function simpler(measurement: Measurement, toleranceM: number): Measurement {
  if (!canSimplify(measurement)) return measurement;
  const { points, kind } = measurement;
  const least = isEdge(kind) ? 3 : 2;
  for (let tolerance = toleranceM; tolerance < MOST_TOLERANCE_M; tolerance *= 2) {
    const fewer = simplified(points, tolerance, points.length);
    if (fewer.length < least) return measurement;
    if (fewer.length < points.length) return { ...measurement, points: fewer };
  }
  return measurement;
}

/** What `measurement` can be turned into. */
export function conversionsOf(measurement: Measurement): readonly MeasureKind[] {
  const { kind, points } = measurement;
  if (isEdge(kind)) return ['line'];
  if (kind === 'corridor') return ['line'];
  if (isPlainLine(measurement) && kind !== 'wide-arrow') {
    return points.length >= 3 ? ['corridor', 'closed'] : ['corridor'];
  }
  // A figure becomes an area whose corners can be moved one by one.
  return hasFill(kind) ? ['closed'] : [];
}

/** `measurement` as a drawing of `kind`, one of `conversionsOf`, with the same colour and label. */
export function converted(measurement: Measurement, kind: MeasureKind): Measurement {
  const { points, shape } = measurement;
  const [edge = points] = edgesOf(measurement);
  const isFigure = kind === 'closed' && !isPath(measurement.kind);
  let places = points;
  if (isFigure || measurement.kind === 'wide-arrow') places = edge.slice(0, -1);
  if (kind === 'line' && isEdge(measurement.kind)) places = [...points, ...points.slice(0, 1)];
  const isDrawnThrough = places === points || kind === 'line';
  return {
    ...measurement,
    kind,
    points: places,
    extent: madeOf(kind, places, 0).extent,
    shape: isDrawnThrough && !(kind === 'closed' && shape === 'roads') ? shape : 'straight',
    bends: kind === 'closed' ? [] : measurement.bends,
  };
}

/** More markers along one line than are told apart. */
const MOST_MARKERS = 200;

const lengthOf = (course: Places): number =>
  course.slice(1).reduce((sum, b, i) => sum + polar(course[i] ?? b, b).metres, 0);

/** UNITS: metres. Markers that stand closer along the line than this would be too many. */
export const leastApartOf = (measurement: Measurement): number =>
  Math.max(1, Math.ceil(lengthOf(coursePaths(measurement)[0] ?? []) / MOST_MARKERS));

/** The places every `everyM` metres along the first path of a line, without its start. */
export function placesAlong(measurement: Measurement, everyM: number): Places {
  const [course = []] = coursePaths(measurement);
  const lengthM = lengthOf(course);
  const count = Math.min(MOST_MARKERS, Math.floor(lengthM / everyM + 1e-6));
  return Array.from({ length: count }, (_, i) => {
    return cutAt(course, Math.min(1, ((i + 1) * everyM) / lengthM)).at(-1);
  }).filter((at) => at !== undefined);
}

/** `all` with the drawings `ids` over or under the others; they keep their order among themselves. */
export function ordered(
  all: readonly Measurement[],
  ids: ReadonlySet<number>,
  to: 'front' | 'back',
): readonly Measurement[] {
  const chosen = all.filter(({ id }) => ids.has(id));
  const others = all.filter(({ id }) => !ids.has(id));
  return to === 'front' ? [...others, ...chosen] : [...chosen, ...others];
}
