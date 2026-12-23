/**
 * MGRS references of WGS 84 positions, in each point's true zone: formatting and parsing (M1 plan 4.3,
 * 7.1).
 *
 * @remarks
 * Owns: the letters of the 100 km squares, truncation, the text of a reference and its parser.
 * Does not own: the zone and band rules (`utm.ts`); the projection (`transverse-mercator.ts`); the polar
 * grid (bands A, B, Y and Z), which is out of scope; the wording of an error for people.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: a reference names the grid cell that contains the point. Digits are truncated, never
 * rounded, and nothing is rounded before the truncation; the readout, the go-to field and the grid lines
 * rely on it. Systems built on GEOTRANS round to the millimetre first, so they name the next metre for a
 * point less than 0.5 mm below it.
 *
 * DETERMINISM: projection goes through `det-math`; the rest is whole metres below 10^8, exact in a
 * double. Test: `geo.golden.test.ts`.
 */
import { err, ok, type Result } from '../core/result.ts';
import { floor, max, min } from '../det-math/exact.ts';
import { normalizeLongitude, type Geodetic, type GeoError } from './geodetic.ts';
import {
  GeoStatus,
  projectInverse,
  SOUTH_FALSE_NORTHING_M,
  tmForward,
  UTM_WGS84,
} from './transverse-mercator.ts';
import {
  BAND_LETTERS,
  bandLetterOf,
  centralMeridianOf,
  utmZone,
  utmZoneOf,
  type UtmZone,
} from './utm.ts';

/** A reference in parts. */
export interface MgrsRef {
  readonly zone: UtmZone;
  /** The letter of the latitude band, C to X. */
  readonly band: string;
  /** The two letters of the 100 km square: column, then row. */
  readonly square: string;
  /** The easting inside the square, in cells of the size that `digits` names. */
  readonly easting: number;
  /** The northing inside the square, in the same cells. */
  readonly northing: number;
  /** Digits on each axis: 5 names a cell of 1 m, 0 only the 100 km square. */
  readonly digits: 0 | 1 | 2 | 3 | 4 | 5;
}

/** The cell that a reference names. */
export interface MgrsCell {
  readonly ref: MgrsRef;
  /** The south-west corner in the grid of the zone; it can lie past the edge of the zone or band. */
  readonly southWest: Geodetic;
  /** The edge of the cell, in metres. */
  readonly sizeM: number;
}

/**
 * Why a text is no reference: `mgrs.syntax` for its form, `mgrs.zone` for a zone outside 1 to 60,
 * `mgrs.band` for a letter that is no band or a square that does not lie in it, `mgrs.letters` for a
 * square that the zone does not have, `mgrs.digits` for an odd or too long number, `mgrs.polar` for the
 * bands of the polar grid.
 */
export interface MgrsParseError {
  /** The stable code. */
  readonly code:
    'mgrs.syntax' | 'mgrs.zone' | 'mgrs.band' | 'mgrs.letters' | 'mgrs.digits' | 'mgrs.polar';
}

/** Column letters from 100 km east, by zone modulo 3; I and O are not used. */
const COLUMN_SETS = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'] as const;

/** Row letters from the equator; they repeat every 2,000 km. */
const ROW_LETTERS = 'ABCDEFGHJKLMNPQRSTUV';
const ROW_CYCLE_M = 2_000_000;

const SQUARE_M = 100_000;

/** The edge of a cell in metres, by the digits on each axis. */
const CELL_M = [100_000, 10_000, 1_000, 100, 10, 1] as const;

/** What rounding may move the edge of a cell against the edge of a band: about 0.1 mm. */
const BAND_SLACK_DEG = 1e-9;

/** Longer texts are refused unread; the longest reference has 15 characters without spaces. */
const MAX_TEXT_LENGTH = 40;

/** Zone, band, square, and the digits in one group or two. */
const REFERENCE = /^\s*(\d{1,2})\s*([a-z])\s*([a-z])([a-z])\s*(\d*)\s*(\d*)\s*$/i;

/** The polar grid has no zone number: a band letter, the square and the digits. */
const POLAR_REFERENCE = /^\s*[abyz]\s*[a-z]{2}[\d\s]*$/i;

/** UNITS: the layouts of `tmForward` and `projectInverse`. */
const scratch = new Float64Array(4);

/** Even zones start the row letters at F. */
const rowShiftOf = (zone: UtmZone): number => (zone % 2 === 0 ? 5 : 0);

/** The column letters of a zone, from 100 km east. */
const columnsOf = (zone: UtmZone): string => COLUMN_SETS[(zone - 1) % 3] ?? '';

/**
 * The two letters of the 100 km square that holds a whole easting from 100,000 to 899,999 m and a whole
 * northing.
 *
 * DETERMINISM: whole numbers only. Test: see the module header.
 */
export const squareLettersOf = (zone: UtmZone, eastingM: number, northingM: number): string =>
  columnsOf(zone).charAt(floor(eastingM / SQUARE_M) - 1) +
  ROW_LETTERS.charAt((floor(northingM / SQUARE_M) + rowShiftOf(zone)) % 20);

/**
 * Computes the MGRS reference of a position, in its true zone whatever zone a terrain pack is forced into.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `mgrs.polar` outside 80 S to 84 N; `geo.range` for numbers that are no position.
 */
export function mgrsFromGeodetic(
  p: Geodetic,
  digits: MgrsRef['digits'],
): Result<MgrsRef, GeoError> {
  const zone = utmZoneOf(p);
  if (!zone.ok) return zone;
  const south = p.latDeg < 0;
  const status = tmForward(centralMeridianOf(zone.value), south, p.latDeg, p.lonDeg, scratch);
  if (status !== GeoStatus.Ok) return err({ code: 'geo.range' });

  // INVARIANT: the projected value itself is floored. Rounding to the millimetre first would move a
  // point that lies less than 0.5 mm below a metre line into the next cell.
  // SAFETY: `scratch` has four elements, so `?? 0` never applies.
  const e = floor(scratch[0] ?? 0);
  // A point less than a nanometre south of the equator has the northing 10,000,000, which is north of it.
  const n = south
    ? min(floor(scratch[1] ?? 0), SOUTH_FALSE_NORTHING_M - 1)
    : floor(scratch[1] ?? 0);
  const cell = CELL_M[digits];
  return ok({
    zone: zone.value,
    band: bandLetterOf(p.latDeg),
    square: squareLettersOf(zone.value, e, n),
    easting: floor((e % SQUARE_M) / cell),
    northing: floor((n % SQUARE_M) / cell),
    digits,
  });
}

/** The text of a reference: `34SGH3951106160`, or `34S GH 39511 06160` when `spaced`. */
export function mgrsToText(ref: MgrsRef, spaced: boolean): string {
  const number = (value: number): string =>
    ref.digits === 0 ? '' : String(value).padStart(ref.digits, '0');
  const zone = `${String(ref.zone).padStart(2, '0')}${ref.band}`;
  const parts = [zone, ref.square, number(ref.easting), number(ref.northing)];
  return parts.filter((part) => part !== '').join(spaced ? ' ' : '');
}

/** The latitude of a point of the zone's grid; metres from the equator, no false northing. */
function latitudeAt(eastingM: number, northM: number): number {
  projectInverse(UTM_WGS84, eastingM, northM, scratch);
  return scratch[0] ?? 0; // SAFETY: element 0 was just written
}

/**
 * Whether a cell of the zone's grid and a latitude band meet. A line of equal northing comes nearest to
 * the pole at the central meridian, so the extremes of the cell lie where it is nearest to that meridian
 * and farthest from it.
 */
function isInBand(band: number, eastingM: number, northM: number, sizeM: number): boolean {
  const centre = UTM_WGS84.falseEastingM;
  const near = max(eastingM, min(centre, eastingM + sizeM));
  const far = eastingM + sizeM / 2 > centre ? eastingM + sizeM : eastingM;
  const isSouth = band < 10;
  const south = latitudeAt(isSouth ? near : far, northM);
  const north = latitudeAt(isSouth ? far : near, northM + sizeM);
  const from = (band - 10) * 8;
  const to = band === 19 ? 84 : from + 8;
  return north >= from - BAND_SLACK_DEG && south < to + BAND_SLACK_DEG;
}

/** The cell's northing from the equator: the one of the repeating rows that lies in the band. */
function northOf(band: number, eastingM: number, rowM: number, sizeM: number): number | undefined {
  for (let k = 0; k < 5; k += 1) {
    const north = rowM + k * ROW_CYCLE_M - (band < 10 ? SOUTH_FALSE_NORTHING_M : 0);
    // A cell of a southern band ends at the equator, one of a northern band starts there.
    const isOnItsSide = band < 10 ? north < 0 : north >= 0;
    if (isOnItsSide && isInBand(band, eastingM, north, sizeM)) return north;
  }
  return undefined;
}

/**
 * Reads a reference, in capitals or not, with or without spaces between its parts.
 *
 * @remarks
 * Accepts a square that lies past the edge of its zone, as systems with one forced zone write it. Two
 * groups of digits must have the same length, so that a lost digit is an error and not another place.
 */
export function parseMgrs(text: string): Result<MgrsCell, MgrsParseError> {
  const parts = text.length <= MAX_TEXT_LENGTH ? REFERENCE.exec(text) : null;
  if (parts === null) {
    const isPolar = text.length <= MAX_TEXT_LENGTH && POLAR_REFERENCE.test(text);
    return err({ code: isPolar ? 'mgrs.polar' : 'mgrs.syntax' });
  }
  const [, zoneText = '', bandText = '', column = '', row = '', first = '', second = ''] = parts;
  const zoneNumber = Number(zoneText);
  if (zoneNumber < 1 || zoneNumber > 60) return err({ code: 'mgrs.zone' });
  const zone = utmZone(zoneNumber);
  const letter = bandText.toUpperCase();
  if ('ABYZ'.includes(letter)) return err({ code: 'mgrs.polar' });
  const band = BAND_LETTERS.indexOf(letter);
  if (band < 0) return err({ code: 'mgrs.band' });

  const square = (column + row).toUpperCase();
  const columnIndex = columnsOf(zone).indexOf(square.charAt(0));
  const rowIndex = ROW_LETTERS.indexOf(square.charAt(1));
  if (columnIndex < 0 || rowIndex < 0) return err({ code: 'mgrs.letters' });

  const numbers = first + second;
  const half = numbers.length / 2;
  const isUneven = second !== '' && first.length !== second.length;
  const cell = isUneven ? undefined : CELL_M[half];
  if (cell === undefined) return err({ code: 'mgrs.digits' });
  const easting = Number(numbers.slice(0, half));
  const northing = Number(numbers.slice(half));

  const eastingM = (columnIndex + 1) * SQUARE_M + easting * cell;
  const rowM = ((rowIndex + 20 - rowShiftOf(zone)) % 20) * SQUARE_M + northing * cell;
  const north = northOf(band, eastingM, rowM, cell);
  if (north === undefined) return err({ code: 'mgrs.band' });
  projectInverse(UTM_WGS84, eastingM, north, scratch);
  // SAFETY: `scratch` has four elements, so `?? 0` never applies.
  const southWest = {
    latDeg: scratch[0] ?? 0,
    lonDeg: normalizeLongitude(centralMeridianOf(zone) + (scratch[1] ?? 0)),
  };
  // SAFETY: `CELL_M[half]` exists only for the whole numbers 0 to 5.
  const digits = half as MgrsRef['digits'];
  const ref = { zone, band: letter, square, easting, northing, digits };
  return ok({ ref, southWest, sizeM: cell });
}
