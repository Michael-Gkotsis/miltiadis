/**
 * Reading typed coordinates: MGRS, easting and northing, and degrees, in the grid that the caller names
 * (M1 plan 4.13, 7.6).
 *
 * @remarks
 * Owns: `parseCoordinateText` and `parseReferenceText`, the forms they accept and the rules for commas,
 * letters and names.
 * Does not own: the MGRS rules (`mgrs.ts`); the grids and the names of the systems (`crs.ts`); the wording
 * of an error for people.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: a text is read on one datum, known from the call: that of the grid, but in
 * `parseReferenceText` typed degrees are on WGS 84. A text that names another datum or lies in another zone
 * is an error and never a position some hundred metres off; the go-to field and the control points of a
 * sheet rely on it. Where a text has two meanings it is refused.
 *
 * DETERMINISM: the numbers are read by `Number`, whose rounding the language fixes; the rest is that of
 * `crs.ts`. Test: `geo.golden.test.ts`.
 */
import { err, ok, type Result } from '../core/result.ts';
import { abs, max } from '../det-math/exact.ts';
import {
  geodeticFromTm,
  GRID_DEFINITIONS,
  gridFromDegrees,
  gridFromGeodetic,
  REFERENCE_SYSTEMS,
  sheetGrid,
  type GridDefinition,
  type ReferenceSystemId,
  type SheetGrid,
} from './crs.ts';
import { datumFromWgs84, wgs84FromDatum, type DatumId } from './datum.ts';
import type { Geodetic } from './geodetic.ts';
import { mgrsCellOnGrid, type MgrsParseError } from './mgrs.ts';
import { GeoStatus, SOUTH_FALSE_NORTHING_M, UTM_WGS84 } from './transverse-mercator.ts';
import { BAND_LETTERS, bandLetterOf, centralMeridianOf, utmZone, type UtmZone } from './utm.ts';

/**
 * Why a text is no position in the grid: `coord.syntax` for its form, `coord.range` for numbers that no
 * position has or that lie where the datum is not used, `coord.zone` for a zone that is missing, that does
 * not exist or whose band letter does not fit, `coord.grid-mismatch` for a text of another datum, of another
 * zone or in a form that the grid does not have. A text in the form of MGRS gives the codes of `parseMgrs`.
 * `coord.degrees-datum` is that of `parseReferenceText` for degrees that name a datum other than WGS 84.
 */
export interface CoordError {
  /** The stable code. */
  readonly code:
    | 'coord.syntax'
    | 'coord.range'
    | 'coord.zone'
    | 'coord.grid-mismatch'
    | 'coord.degrees-datum'
    | MgrsParseError['code'];
}

/** A text that was read. */
export interface CoordinateText {
  /** The position on WGS 84; for an MGRS reference the centre of its cell. */
  readonly position: Geodetic;
  /** The same point in the grid, laid out as `gridFromGeodetic` writes it. */
  readonly grid: readonly [number, number];
  /** Half of the last digit or half the edge of the MGRS cell, in metres, without the datum's own accuracy. */
  readonly uncertaintyM: number;
}

/** Longer texts are refused unread. */
const MAX_TEXT_LENGTH = 80;

const METRES_PER_DEGREE = 111_320;

/** No angle is larger, and no easting or northing that a map bears is smaller. */
const LARGEST_ANGLE = 360;

/** The names of the datums, before the text or in brackets after it; EGSA is the Greek name of GGRS87. */
const NAME = String.raw`(WGS ?84|ED ?50|(?:TM|GGRS|EGSA|ΕΓΣΑ) ?'?87)`;
const NAME_BEFORE = new RegExp(String.raw`^${NAME}(?!\d)\s*:?\s*`);
const NAME_AFTER = new RegExp(String.raw`\s*\(${NAME}\)$`);

/** The start of an MGRS reference, polar ones included; `mgrsCellOnGrid` judges the rest. */
const MGRS_START = /^(?:\d{1,2}\s*[A-Z]\s*[A-Z]{2}|[ABYZ]\s*[A-Z]{2})[\d\s]*$/;

/** A number, a mark of degrees, minutes or seconds, or a letter; anything else is no token. */
const TOKEN = /[+-]?\d+(?:\.\d+)?|[°'"]|[A-ZΑ-Ω]/g;

/** UNITS: the layout of `gridFromGeodetic`, or latitude and longitude in degrees. */
const scratch = new Float64Array(2);

type Answer = Result<CoordinateText, CoordError>;

const fail = (code: CoordError['code']): Result<never, CoordError> => err({ code });

/** The text in capitals, with one sign for each mark and without the name of its datum. */
function withoutName(text: string): { readonly body: string; readonly named: DatumId | null } {
  const plain = text
    .toUpperCase()
    .replace(/[º˚]/g, '°')
    .replace(/″|”|“|ʺ|''|′′|’’/g, '"')
    .replace(/[′’‘ʹ]/g, "'")
    .replace(/−/g, '-')
    .trim();
  const found = NAME_BEFORE.exec(plain) ?? NAME_AFTER.exec(plain);
  if (found === null) return { body: plain, named: null };
  const name = found[1] ?? '';
  const other = name.startsWith('ED') ? 'ed50' : 'ggrs87';
  return {
    body: plain.replace(found[0], '').trim(),
    named: name.startsWith('WGS') ? 'wgs84' : other,
  };
}

/**
 * Settles what a comma means: between two digits it is a decimal sign, unless the text has decimal points
 * or that comma is all that parts its two numbers. Every other comma parts numbers.
 */
function withDecimalPoints(body: string): string {
  const apart = body.replace(/;/g, ' ').replace(/(?<!\d),|,(?!\d)/g, ' ');
  const isSeparator = /\d\.\d/.test(apart) || /^\D*\d+,\d+\D*$/.test(apart);
  return apart.replace(/,/g, isSeparator ? ' ' : '.');
}

/** The parts of a text, or undefined when something in it is none; the unit m after a number is dropped. */
function tokensOf(body: string): readonly string[] | undefined {
  const text = withDecimalPoints(body).replace(/(\d)\s*[MΜ](?![A-ZΑ-Ω])/g, '$1');
  const rest = text.replace(TOKEN, ' ');
  // A point is left over from 4.202.400, where it parts thousands.
  if (rest.trim() !== '' || /\d[+-]/.test(text)) return undefined;
  return text.match(TOKEN) ?? [];
}

const isNumber = (token: string): boolean => /\d/.test(token);

/** What one letter at a number says. */
type Direction = 'north' | 'south' | 'east' | 'west';

const DIRECTIONS: ReadonlyMap<string, Direction> = new Map([
  ['N', 'north'],
  ['Β', 'north'], // Greek beta, and the Latin letter that looks the same
  ['B', 'north'],
  ['S', 'south'],
  ['E', 'east'],
  ['Ε', 'east'], // Greek epsilon, typed for the Latin letter
  ['Α', 'east'], // Greek alpha, and the Latin letter that looks the same
  ['A', 'east'],
  ['W', 'west'],
  ['Δ', 'west'],
]);

/**
 * The direction of a letter beside another. The Greek letter nu means south (Νότος), but on a Greek
 * keyboard it is also typed for the N of north, which looks the same. The letter at the other number shows
 * which alphabet is meant; without a sign of it the text is refused.
 */
function directionOf(letter: string, other: string): Direction | undefined {
  const isGreek = 'ΑAΔ'.includes(other);
  if (letter === 'Ν') {
    if (isGreek) return 'south';
    return 'EΕW'.includes(other) ? 'north' : undefined;
  }
  return letter === 'N' && isGreek ? undefined : DIRECTIONS.get(letter);
}

/** Half of the last digit of a number. */
function halfDigitOf(number: string): number {
  const point = number.indexOf('.');
  let half = 0.5;
  for (let i = point < 0 ? 0 : number.length - point - 1; i > 0; i -= 1) half /= 10;
  return half;
}

/** Whether a zone is one that the sheet is not drawn in. The frame of a pack takes places of any zone. */
const isOtherZone = (grid: SheetGrid, zone: UtmZone): boolean =>
  grid.id !== 'pack-frame' && grid.utmZone !== null && grid.utmZone !== zone;

/** Coordinates in metres in a zone of UTM, or in a grid without zones when `zone` is null. */
interface Metres {
  readonly zone: UtmZone | null;
  readonly south: boolean;
  readonly eastingM: number;
  readonly northingM: number;
  readonly uncertaintyM: number;
}

/** The answer for coordinates that were typed in metres. */
function fromMetres(grid: SheetGrid, definition: GridDefinition, point: Metres): Answer {
  const { zone, south, eastingM, northingM, uncertaintyM } = point;
  const lon0Deg = zone === null ? (definition.lon0Deg ?? 0) : centralMeridianOf(zone);
  const tm = definition.tm ?? UTM_WGS84;
  if (
    geodeticFromTm(definition.datum, tm, lon0Deg, south, eastingM, northingM, scratch) !==
    GeoStatus.Ok
  ) {
    return fail('coord.range');
  }
  // SAFETY: `scratch` has two elements here and below, so `?? 0` never applies.
  const position = { latDeg: scratch[0] ?? 0, lonDeg: scratch[1] ?? 0 };
  const isInGrid = definition.tm !== null && (grid.utmZone === null || grid.utmZone === zone);
  if (isInGrid) return ok({ position, grid: [eastingM, northingM], uncertaintyM });
  if (gridFromGeodetic(grid, position.latDeg, position.lonDeg, scratch) !== GeoStatus.Ok) {
    return fail('coord.range');
  }
  return ok({ position, grid: [scratch[0] ?? 0, scratch[1] ?? 0], uncertaintyM });
}

/** Whether tokens that are no MGRS reference are coordinates in metres: no angle is so large. */
const areMetres = (tokens: readonly string[]): boolean =>
  tokens.some((token) => isNumber(token) && abs(Number(token)) > LARGEST_ANGLE);

/** Reads a text in the form of MGRS. */
function readMgrs(grid: SheetGrid, definition: GridDefinition, body: string): Answer {
  if (definition.lon0Deg !== null) return fail('coord.grid-mismatch');
  const cell = mgrsCellOnGrid(definition.tm ?? UTM_WGS84, body);
  if (!cell.ok) return cell;
  const { ref, eastingM, northM, sizeM } = cell.value;
  if (isOtherZone(grid, ref.zone)) return fail('coord.grid-mismatch');
  const south = northM < 0;
  return fromMetres(grid, definition, {
    zone: ref.zone,
    south,
    eastingM: eastingM + sizeM / 2,
    northingM: northM + sizeM / 2 + (south ? SOUTH_FALSE_NORTHING_M : 0),
    uncertaintyM: sizeM / 2,
  });
}

/** Where the zone (0 or 1 number), its band (0 or 1 letter) and the pair stand, by the kinds of the tokens. */
const METRE_FORMS: ReadonlyMap<string, readonly [zone: 0 | 1, band: 0 | 1]> = new Map([
  ['nn', [0, 0]],
  ['LnLn', [0, 0]],
  ['nLnL', [0, 0]],
  ['nnn', [1, 0]],
  ['nLnLn', [1, 0]],
  ['nnLnL', [1, 0]],
  ['nLnn', [1, 1]],
  ['nLLnLn', [1, 1]],
  ['nLnLnL', [1, 1]],
]);

/** The easting and the northing of a pair with or without letters, as they were typed. */
function pairOf(pair: readonly string[]): readonly [string, string] | undefined {
  const [a = '', b = ''] = pair.filter(isNumber);
  const [first, second] = pair.filter((token) => !isNumber(token));
  if (first === undefined || second === undefined) return [a, b];
  const directions = `${directionOf(first, second) ?? ''} ${directionOf(second, first) ?? ''}`;
  if (directions === 'east north') return [a, b];
  return directions === 'north east' ? [b, a] : undefined;
}

/** Reads easting and northing, with the zone before them or without. */
function readMetres(
  grid: SheetGrid,
  definition: GridDefinition,
  tokens: readonly string[],
): Answer {
  const form = METRE_FORMS.get(tokens.map((token) => (isNumber(token) ? 'n' : 'L')).join(''));
  if (form === undefined) return fail('coord.syntax');
  const [hasZone, hasBand] = form;
  const pair = pairOf(tokens.slice(hasZone + hasBand));
  if (pair === undefined) return fail('coord.syntax');
  const [easting, northing] = pair;

  let zone: UtmZone | null = null;
  if (hasZone === 1) {
    if (definition.lon0Deg !== null) return fail('coord.grid-mismatch');
    const typed = Number(tokens[0]);
    if (!Number.isInteger(typed) || typed < 1 || typed > 60) return fail('coord.zone');
    zone = utmZone(typed);
    if (isOtherZone(grid, zone)) return fail('coord.grid-mismatch');
  } else if (definition.lon0Deg === null) {
    zone = grid.utmZone;
    if (zone === null) return fail('coord.zone');
  }
  const band = hasBand === 1 ? (tokens[1] ?? '') : '';
  if (band !== '' && !BAND_LETTERS.includes(band)) return fail('coord.zone');
  const answer = fromMetres(grid, definition, {
    zone,
    south: band !== '' && band < 'N',
    eastingM: Number(easting),
    northingM: Number(northing),
    uncertaintyM: max(halfDigitOf(easting), halfDigitOf(northing)),
  });
  // N is also written for the northern hemisphere. S is the band from 32 to 40 degrees north.
  if (!answer.ok || band === '' || band === 'N') return answer;
  const { latDeg, lonDeg } = answer.value.position;
  datumFromWgs84(definition.datum, latDeg, lonDeg, scratch);
  const own = scratch[0] ?? 0;
  return own >= -80 && own <= 84 && bandLetterOf(own) === band ? answer : fail('coord.zone');
}

/** An angle as it was typed: one to three numbers with their marks, and its letter. */
interface TypedAngle {
  readonly numbers: string[];
  readonly marks: string[];
  letter: string;
}

const newAngle = (letter = ''): TypedAngle => ({ numbers: [], marks: [], letter });

/**
 * Parts the tokens into angles: at the letters, else at the marks of degrees, else in the middle.
 * The marks of an angle are held at the index of their number.
 */
function anglesOf(tokens: readonly string[]): readonly TypedAngle[] {
  const count = tokens.filter(isNumber).length;
  const hasLetters = tokens.some((token) => /[A-ZΑ-Ω]/.test(token));
  const isLetterFirst = /[A-ZΑ-Ω]/.test(tokens[0] ?? '');
  const hasMarks = tokens.includes('°');
  const angles: TypedAngle[] = [];
  let angle: TypedAngle | undefined;
  let seen = 0;
  const open = (letter?: string): TypedAngle => {
    const next = newAngle(letter);
    angles.push(next);
    return next;
  };
  for (const [i, token] of tokens.entries()) {
    if (isNumber(token)) {
      const isNext = hasMarks ? tokens[i + 1] === '°' : 2 * seen === count;
      if (angle === undefined || (!hasLetters && isNext)) angle = open();
      angle.numbers.push(token);
      seen += 1;
    } else if (/[°'"]/.test(token)) {
      angle ??= open();
      angle.marks[max(angle.numbers.length - 1, 0)] = token;
    } else if (isLetterFirst) {
      angle = open(token);
    } else {
      angle ??= open();
      angle.letter = token;
      angle = undefined;
    }
  }
  return angles;
}

/** How many degrees, minutes and seconds a degree has. */
const PARTS_OF_DEGREE = [1, 60, 3600] as const;

/** The size of an angle and of half its last digit, in degrees; undefined when it is no angle. */
function sizeOf({ numbers, marks, letter }: TypedAngle): readonly [number, number] | undefined {
  if (numbers.length < 1 || numbers.length > 3) return undefined;
  let size = 0;
  let half = 0;
  for (const [i, number] of numbers.entries()) {
    const unit = PARTS_OF_DEGREE[i] ?? 1;
    const isWrong =
      (marks[i] !== undefined && marks[i] !== '°\'"'.charAt(i)) ||
      (i < numbers.length - 1 && number.includes('.')) ||
      (/^[+-]/.test(number) && (i > 0 || letter !== '')) ||
      (i > 0 && Number(number) >= 60);
    if (isWrong) return undefined;
    size += abs(Number(number)) / unit;
    half = halfDigitOf(number) / unit;
  }
  return [(numbers[0] ?? '').startsWith('-') ? -size : size, half];
}

/** Reads latitude and longitude on the datum of the grid. */
function readDegrees(
  grid: SheetGrid,
  definition: GridDefinition,
  tokens: readonly string[],
): Answer {
  const angles = anglesOf(tokens);
  const [first, second] = angles;
  if (first === undefined || second === undefined || angles.length > 2) return fail('coord.syntax');
  const a = sizeOf(first);
  const b = sizeOf(second);
  if (a === undefined || b === undefined) return fail('coord.syntax');

  let latDeg = a[0];
  let lonDeg = b[0];
  if (first.letter !== '' || second.letter !== '') {
    const one = directionOf(first.letter, second.letter);
    const two = directionOf(second.letter, first.letter);
    const isLat = (direction?: Direction): boolean =>
      direction === 'north' || direction === 'south';
    if (one === undefined || two === undefined || isLat(one) === isLat(two)) {
      return fail('coord.syntax');
    }
    const signed = (size: number, direction: Direction): number =>
      direction === 'south' || direction === 'west' ? -size : size;
    const [x, y] = [signed(a[0], one), signed(b[0], two)];
    [latDeg, lonDeg] = isLat(one) ? [x, y] : [y, x];
  }
  // SAFETY: `scratch` has two elements, so `?? 0` never applies.
  if (wgs84FromDatum(definition.datum, latDeg, lonDeg, scratch) !== GeoStatus.Ok) {
    return fail('coord.range');
  }
  const position = { latDeg: scratch[0] ?? 0, lonDeg: scratch[1] ?? 0 };
  if (gridFromDegrees(grid, latDeg, lonDeg, scratch) !== GeoStatus.Ok) return fail('coord.range');
  return ok({
    position,
    grid: [scratch[0] ?? 0, scratch[1] ?? 0],
    uncertaintyM: max(a[1], b[1]) * METRES_PER_DEGREE,
  });
}

/**
 * Reads a position that a person typed or pasted, in the grid `grid`.
 *
 * @remarks
 * Accepts, in capitals or not:
 * - MGRS, in a grid of UTM or of WGS 84 degrees: `34S GH 39511 06160`;
 * - easting and northing in this order, or in any order with letters: `E 475846 N 4202400`. A grid of UTM
 *   without a zone needs the zone before them: `34S 739574 4206343`. The letter is a latitude band; N is
 *   also taken for the northern hemisphere, S never for the southern one;
 * - latitude and longitude in this order, or in any order with letters, in degrees, minutes and seconds
 *   with or without marks: `37.9715, 23.7267`, `37,9715 23,7267`, `37°58′17.4″Β 23°43′36.1″Α`.
 *
 * Letters are N, S, E, W or the Greek Β, Ν, Α, Δ. The name of a system may stand before the text or in
 * brackets after it; the name of another datum gives `coord.grid-mismatch`.
 *
 * Degrees are degrees on the datum of the grid, as the margin of a map sheet prints them. For what a person
 * types into the application under the coordinate reference setting use `parseReferenceText`.
 *
 * DETERMINISM: see the module header.
 */
export function parseCoordinateText(text: string, grid: SheetGrid): Answer {
  if (text.length > MAX_TEXT_LENGTH) return fail('coord.syntax');
  const definition = GRID_DEFINITIONS[grid.id];
  const { body, named } = withoutName(text);
  if (named !== null && named !== definition.datum) return fail('coord.grid-mismatch');
  if (MGRS_START.test(body)) return readMgrs(grid, definition, body);
  const tokens = tokensOf(body);
  if (tokens === undefined) return fail('coord.syntax');
  return areMetres(tokens)
    ? readMetres(grid, definition, tokens)
    : readDegrees(grid, definition, tokens);
}

/**
 * Reads a position that a person typed while the coordinate reference setting is `system`.
 *
 * @remarks
 * A grid reference or coordinates in metres are those of the system, in the forms of `parseCoordinateText`.
 * Latitude and longitude are read on WGS 84 whatever the system is, because phones and GPS units give
 * WGS 84; they may name WGS 84 and no other datum. So they are a position anywhere, also outside the area
 * of the system.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `coord.degrees-datum` for degrees with the name of another datum; else as `parseCoordinateText`.
 */
export function parseReferenceText(
  text: string,
  system: ReferenceSystemId,
): Result<Pick<CoordinateText, 'position' | 'uncertaintyM'>, CoordError> {
  const { grid } = REFERENCE_SYSTEMS[system];
  if (text.length > MAX_TEXT_LENGTH) return fail('coord.syntax');
  const { body, named } = withoutName(text);
  const tokens = MGRS_START.test(body) ? undefined : tokensOf(body);
  if (tokens === undefined || !tokens.some(isNumber) || areMetres(tokens)) {
    return parseCoordinateText(text, grid);
  }
  if (named !== null && named !== 'wgs84') return fail('coord.degrees-datum');
  return parseCoordinateText(body, sheetGrid('wgs84-geo'));
}
