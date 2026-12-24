/**
 * The identity goldens: what the float code of `domain` gives for fixed inputs, as three SHA-256
 * digests with one known answer each on every runtime (M1 plan 14, exit item 2; SIM-DET-08).
 *
 * @remarks
 * Owns: the inputs, the digests and `IDENTITY_ANSWERS`: the functions of `det-math` over their
 * vector files, the geodesy of `src/geo`, and the other reference systems.
 * Does not own: whether the outputs are right (`det-math.golden.test.ts`, `reference.golden.test.ts`,
 * `crs.test.ts`) or reading the vector files, which each host hands over as hex.
 * Runs in: Node 24 and 26 (`det-math.golden.test.ts`, `geo.golden.test.ts`), and the window, a Web
 * Worker and the utility process of Electron (canaries S-08 and S-04 of `packages/app`).
 *
 * DETERMINISM: no number under a digest is a NaN, so the bytes are the same wherever the values are.
 * Test: `det-math.golden.test.ts` and `geo.golden.test.ts`.
 */
import { fromHex, toHex } from '../bytes/hex.ts';
import { InvariantError } from '../core/errors.ts';
import type { Result } from '../core/result.ts';
import * as detMath from '../det-math/index.ts';
import { polygonArea } from '../geo/area.ts';
import { gridBearing, trueBearingFromDegrees } from '../geo/bearing.ts';
import { parseCoordinateText } from '../geo/coordinate-text.ts';
import { gridFromGeodetic, REFERENCE_SYSTEMS, referenceText, sheetGrid } from '../geo/crs.ts';
import { geodesicDirect, geodesicInverse } from '../geo/geodesic.ts';
import { mgrsGridLines, referenceGridLines, type MgrsGridBuffers } from '../geo/mgrs-grid.ts';
import { mgrsFromGeodetic, mgrsToText, parseMgrs } from '../geo/mgrs.ts';
import { frameExtentE7, frameGrid, gridMmFromGeodetic } from '../geo/pack-frame.ts';
import { tmForward, tmInverse } from '../geo/transverse-mercator.ts';
import { utmZone, utmZoneOf } from '../geo/utm.ts';
import { sha256 } from '../hash/sha256.ts';
import { seededInts } from './seeded-ints.ts';

/** One digest for each part, as lower-case hex. */
export interface IdentityDigests {
  /** The float functions of `det-math` over every row of their vector files. */
  readonly detMath: string;
  /** Projection, references, geodesics, areas, a pack frame and the grid lines on WGS 84. */
  readonly geo: string;
  /** ED50 MGRS and Greek Grid TM87: coordinates, texts read back and grid lines. */
  readonly referenceSystems: string;
}

/**
 * The known answers. The first run wrote each, on Node 24 (Linux, x64), once the tests of accuracy and
 * against the reference files had passed.
 */
export const IDENTITY_ANSWERS: IdentityDigests = {
  detMath: 'c7ae646c2c47fec18fd4a95b1de5bdd3740acf77ab7f9c7a20b4176758cb879d',
  geo: 'dca9f41c1a1753ceeb60ab4f6dfee31575a6c55c95764e5fc9d0d879351aa8b6',
  referenceSystems: '81d7e1993aec1ef4688e090139e33f7324f85834079897df4908574399e5a336',
};

/** The files `packages/domain/fixtures/det-math/<function>.vec` as hex, by function name. */
export type DetMathVectorsHex = Readonly<Record<string, string>>;

/** The functions with a vector file, each over the numbers of one row before the expected value. */
const DET_MATH_FUNCTIONS: Readonly<Record<string, (first: number, second: number) => number>> = {
  sin: detMath.sin,
  cos: detMath.cos,
  tan: detMath.tan,
  atan: detMath.atan,
  atan2: detMath.atan2,
  exp: detMath.exp,
  expm1: detMath.expm1,
  log: detMath.log,
  log1p: detMath.log1p,
  sinh: detMath.sinh,
  cosh: detMath.cosh,
  asinh: detMath.asinh,
  atanh: detMath.atanh,
};

/** One function's vector file, read, with what the function answers for each row. */
export interface DetMathAnswers {
  readonly name: string;
  readonly inputs: readonly (readonly [number, number])[];
  readonly expected: Float64Array;
  readonly actual: Float64Array;
}

/**
 * Calls each function on every row of its file. A file holds little-endian doubles: rows of an input
 * and its correctly rounded result; the rows of `atan2` start with two inputs, y and x
 * (packages/tools/src/geo-data/gen-det-math-vectors.md).
 *
 * @throws InvariantError `identity.bad-vectors` when a function has no file.
 */
export function detMathAnswers(vectorsHex: DetMathVectorsHex): DetMathAnswers[] {
  return Object.entries(DET_MATH_FUNCTIONS).map(([name, call]) => {
    const bytes = fromHex(vectorsHex[name] ?? '');
    if (!bytes.ok || bytes.value.length === 0) {
      throw new InvariantError('identity.bad-vectors', { data: { name } });
    }
    const view = new DataView(bytes.value.buffer, bytes.value.byteOffset, bytes.value.byteLength);
    const width = name === 'atan2' ? 3 : 2;
    const rows = view.byteLength / 8 / width;
    const at = (row: number, column: number): number =>
      view.getFloat64(8 * (row * width + column), true);
    const inputs = Array.from({ length: rows }, (_, row) => [at(row, 0), at(row, 1)] as const);
    return {
      name,
      inputs,
      expected: Float64Array.from({ length: rows }, (_, row) => at(row, width - 1)),
      actual: Float64Array.from(inputs, ([first, second]) => call(first, second)),
    };
  });
}

/**
 * The digest of `numbers` as doubles.
 *
 * @throws InvariantError `identity.not-finite` for a NaN or an infinity.
 */
function digestOf(numbers: readonly number[]): string {
  if (!numbers.every((value) => Number.isFinite(value))) {
    throw new InvariantError('identity.not-finite');
  }
  return toHex(sha256(new Uint8Array(Float64Array.from(numbers).buffer)));
}

/**
 * The value of a result that cannot fail here.
 *
 * @throws InvariantError with the code of the failure.
 */
function valueOf<T>(result: Result<T, { readonly code: string }>): T {
  if (!result.ok) throw new InvariantError(result.error.code);
  return result.value;
}

/** The digest of everything the float functions answer for `vectorsHex`. */
export function detMathDigest(vectorsHex: DetMathVectorsHex): string {
  return digestOf(detMathAnswers(vectorsHex).flatMap(({ actual }) => [...actual]));
}

const POINTS = 10_000;

/**
 * The digest of 10,000 places on WGS 84 with what is computed from each.
 *
 * @throws InvariantError `identity.few-lines` when the view no longer makes the grid buffers grow.
 */
export function geoDigest(): string {
  const random = seededInts(5);
  const numbers: number[] = [];
  const out = new Float64Array(4);
  for (let i = 0; i < POINTS; i += 1) {
    // Half of the points over Greece, half anywhere between 80 S and 84 N; whole units of 10^-8 degrees.
    const isNear = i % 2 === 0;
    const latDeg = (isNear ? 34e8 + random.below(8e8) : -80e8 + 4 * random.below(41e8)) / 1e8;
    const lonDeg = (isNear ? 19e8 + random.below(11e8) : -180e8 + 9 * random.below(4e9)) / 1e8;
    const p = { latDeg, lonDeg };
    const lon0 = valueOf(utmZoneOf(p)) * 6 - 183;
    tmForward(lon0, latDeg < 0, latDeg, lonDeg, out);
    numbers.push(...out);
    tmInverse(lon0, latDeg < 0, out[0] ?? 0, out[1] ?? 0, out);
    numbers.push(...out);

    const text = mgrsToText(valueOf(mgrsFromGeodetic(p, 5)), false);
    for (let k = 0; k < text.length; k += 1) numbers.push(text.charCodeAt(k));
    const { southWest } = valueOf(parseMgrs(text));
    numbers.push(southWest.latDeg, southWest.lonDeg);

    const bearing = trueBearingFromDegrees(random.below(3600) / 10);
    const q = valueOf(geodesicDirect(p, bearing, random.below(200_000_000) / 1000));
    const { distanceM, initial, final } = valueOf(geodesicInverse(p, q));
    numbers.push(q.latDeg, q.lonDeg, distanceM, initial, final);
    if (isNear) {
      const r = valueOf(geodesicDirect(p, trueBearingFromDegrees(100), 5000));
      const { areaM2, perimeterM } = valueOf(polygonArea([p, q, r]));
      numbers.push(valueOf(gridBearing(p, r)), areaM2, perimeterM);
    }
  }

  // A frame in zone 34 and a view, both across 24 degrees east.
  const frame = {
    utmZone: utmZone(34),
    hemisphere: 'N',
    originEastingM: 755_200,
    originNorthingM: 4_300_800,
    widthM: 20_480,
    heightM: 20_480,
  } as const;
  const { convergence, maxScaleErrorPpm } = valueOf(frameGrid(frame));
  numbers.push(...Object.values(convergence), maxScaleErrorPpm);
  numbers.push(...Object.values(valueOf(frameExtentE7(frame))));
  const mm = new Int32Array(2);
  gridMmFromGeodetic(frame, 38.9, 24.1, mm);
  numbers.push(...mm);
  const grid: MgrsGridBuffers = {
    coords: new Float64Array(0),
    lineStart: new Uint32Array(0),
    labels: [],
  };
  const view = { west: 23.9, south: 38.8, east: 24.1, north: 38.9 };
  const { lines, vertices } = mgrsGridLines(view, 15, grid);
  // The buffers grow while they are written.
  if (lines <= 256) throw new InvariantError('identity.few-lines');
  numbers.push(...grid.coords.subarray(0, 2 * vertices));
  numbers.push(...grid.lineStart.subarray(0, lines + 1));
  return digestOf(numbers);
}

/** The digest of 2,000 places over Greece in each of the other two reference systems. */
export function referenceSystemsDigest(): string {
  const random = seededInts(28);
  const numbers: number[] = [];
  const out = new Float64Array(2);
  const grid: MgrsGridBuffers = {
    coords: new Float64Array(0),
    lineStart: new Uint32Array(0),
    labels: [],
  };
  const view = { west: 23.98, south: 38.88, east: 24.02, north: 38.9 };
  for (const id of ['ed50-mgrs', 'ggrs87-tm87'] as const) {
    const system = REFERENCE_SYSTEMS[id];
    const sheet = sheetGrid(system.grid.id, utmZone(34));
    for (let i = 0; i < 2000; i += 1) {
      // Greece, in whole units of 10^-8 degrees.
      const latDeg = (34.5e8 + random.below(7e8)) / 1e8;
      const lonDeg = (19.5e8 + random.below(7e8)) / 1e8;
      gridFromGeodetic(sheet, latDeg, lonDeg, out);
      const text = valueOf(referenceText(id, { latDeg, lonDeg }, 5));
      const { position } = valueOf(parseCoordinateText(text, system.grid));
      numbers.push(...out, position.latDeg, position.lonDeg);
    }
    const { lines, vertices } = referenceGridLines(id, view, 15, grid);
    numbers.push(lines, ...grid.coords.subarray(0, 2 * vertices));
  }
  return digestOf(numbers);
}

/** All three, as this runtime computes them. */
export function identityDigests(vectorsHex: DetMathVectorsHex): IdentityDigests {
  return {
    detMath: detMathDigest(vectorsHex),
    geo: geoDigest(),
    referenceSystems: referenceSystemsDigest(),
  };
}
