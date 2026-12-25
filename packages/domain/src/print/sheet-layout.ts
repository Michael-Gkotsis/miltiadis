/**
 * The sheets of a printed map: paper, the part of it that the map takes, and the ground of each sheet
 * (`docs/plans/map-print.md`; ADR-0082).
 *
 * @remarks
 * Owns: the papers, the size of the map on a sheet, dividing ground into sheets that share a
 * strip, the smallest number of sheets and the largest scale that hold an area, and the lines of the grid
 * on a sheet with their figures.
 * Does not own: projections (`geo/crs.ts`: the caller turns places into the grid of the chosen system, all
 * sheets of a map in the zone of its centre); the list of scales (`schemas/print.ts`); drawing the sheet or
 * the look (`app`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A sheet stands on grid north, so its map is a rectangle of the grid and a grid line is a straight line
 * of the paper. The scale is that of the grid: at 1:25 000 a kilometre of the grid is 40 mm.
 *
 * UNITS: `Um` is a length on paper in micrometres; `Mm` on the ground is a grid coordinate in millimetres.
 */
import { ceil, floor, max } from '../det-math/exact.ts';
import {
  MOST_SHEETS,
  PRINT_SCALES,
  type PRINT_PAPERS,
  type PRINT_TURNS,
} from '../schemas/print.ts';

/** The papers that a map is printed on. */
export type PaperId = (typeof PRINT_PAPERS)[number];
/** Whether the long side of the paper lies or stands. */
export type PaperTurn = (typeof PRINT_TURNS)[number];

/** The denominator of the scale of a printed map. */
export type PrintScale = (typeof PRINT_SCALES)[number];

/** The strip that a sheet shares with its neighbour, on paper. */
export const SHARED_UM = 20_000;

/** The short and the long side of each paper (ISO 216). */
const PAPER_UM: Readonly<Record<PaperId, readonly [short: number, long: number]>> = {
  a4: [210_000, 297_000],
  a3: [297_000, 420_000],
};

/** What stands around the map: at each side the edge that printers leave blank and the figures of the grid. */
const SIDE_UM = 13_500;
/** The blank edge, the marking and the title. */
const HEAD_UM = 23_000;
/** The foot with scale bar, north and signs, and the blank edge; an A4 sheet standing up has it in two rows. */
const FOOT_UM = { oneRow: 41_000, twoRows: 66_000 } as const;

/** A rectangle on the paper, from its top left corner. */
export interface PaperRect {
  readonly xUm: number;
  readonly yUm: number;
  readonly widthUm: number;
  readonly heightUm: number;
}

/** The paper and the map on it. */
export interface SheetFormat {
  readonly widthUm: number;
  readonly heightUm: number;
  readonly map: PaperRect;
}

/** The size of a paper and the place of the map on it. */
export function sheetFormat(paper: PaperId, turn: PaperTurn): SheetFormat {
  const [short, long] = PAPER_UM[paper];
  const [widthUm, heightUm] = turn === 'wide' ? [long, short] : [short, long];
  const foot = paper === 'a4' && turn === 'tall' ? FOOT_UM.twoRows : FOOT_UM.oneRow;
  return {
    widthUm,
    heightUm,
    map: {
      xUm: SIDE_UM,
      yUm: HEAD_UM,
      widthUm: widthUm - 2 * SIDE_UM,
      heightUm: heightUm - HEAD_UM - foot,
    },
  };
}

/** A rectangle of the grid. */
export interface GridRectMm {
  readonly westMm: number;
  readonly southMm: number;
  readonly eastMm: number;
  readonly northMm: number;
}

/** How a map is cut into sheets. */
export interface SheetPlan {
  readonly format: SheetFormat;
  readonly scale: PrintScale;
  readonly across: number;
  readonly down: number;
}

/** One sheet of a map; a neighbour is the number of its sheet, or null at the edge. */
export interface Sheet {
  /** From 1, along each row from the west, the northern row first. */
  readonly number: number;
  readonly ground: GridRectMm;
  readonly north: number | null;
  readonly east: number | null;
  readonly south: number | null;
  readonly west: number | null;
}

/** A length of paper on the ground: a micrometre at 1:25 000 is 25 mm. */
const groundMm = (um: number, scale: PrintScale): number => (um / 1000) * scale;

/** The ground that `count` sheets in a row hold, whose maps are `sizeUm` long. */
const rowMm = (sizeUm: number, count: number, scale: PrintScale): number =>
  groundMm(count * sizeUm - (count - 1) * SHARED_UM, scale);

/** The ground of all sheets of a plan together, east to west and north to south. */
export function plannedGroundMm({ format, scale, across, down }: SheetPlan): {
  readonly widthMm: number;
  readonly heightMm: number;
} {
  return {
    widthMm: rowMm(format.map.widthUm, across, scale),
    heightMm: rowMm(format.map.heightUm, down, scale),
  };
}

/** The sheets of a map whose middle is at `eastingMm`, `northingMm` of the grid. */
export function sheetsOf(plan: SheetPlan, eastingMm: number, northingMm: number): Sheet[] {
  const { format, scale, across, down } = plan;
  const whole = plannedGroundMm(plan);
  const west = eastingMm - whole.widthMm / 2;
  const north = northingMm + whole.heightMm / 2;
  const [width, height] = [
    rowMm(format.map.widthUm, 1, scale),
    rowMm(format.map.heightUm, 1, scale),
  ];
  const shared = groundMm(SHARED_UM, scale);
  return Array.from({ length: across * down }, (_, index): Sheet => {
    const [column, row] = [index % across, floor(index / across)];
    const number = index + 1;
    const westMm = west + column * (width - shared);
    const northMm = north - row * (height - shared);
    return {
      number,
      ground: { westMm, northMm, eastMm: westMm + width, southMm: northMm - height },
      north: row > 0 ? number - across : null,
      south: row < down - 1 ? number + across : null,
      west: column > 0 ? number - 1 : null,
      east: column < across - 1 ? number + 1 : null,
    };
  });
}

/** The fewest sheets in a row that hold `lengthMm` of ground. */
const fewest = (lengthMm: number, sizeUm: number, scale: PrintScale): number =>
  max(1, ceil((lengthMm - groundMm(SHARED_UM, scale)) / groundMm(sizeUm - SHARED_UM, scale)));

/** The fewest sheets at `scale` that hold `area`, or null when they are more than `MOST_SHEETS` in a row. */
export function sheetsFor(
  area: GridRectMm,
  format: SheetFormat,
  scale: PrintScale,
): SheetPlan | null {
  const across = fewest(area.eastMm - area.westMm, format.map.widthUm, scale);
  const down = fewest(area.northMm - area.southMm, format.map.heightUm, scale);
  return across > MOST_SHEETS || down > MOST_SHEETS ? null : { format, scale, across, down };
}

/** The largest scale at which one sheet holds `area`, or null when none does. */
export function scaleForOneSheet(area: GridRectMm, format: SheetFormat): PrintScale | null {
  const fits = (scale: PrintScale): boolean => {
    const plan = sheetsFor(area, format, scale);
    return plan?.across === 1 && plan.down === 1;
  };
  return PRINT_SCALES.find(fits) ?? null;
}

/** The distance between two grid lines on paper of this scale, in metres. */
export const printGridSpacingM = (scale: PrintScale): number =>
  scale === 5_000 ? 100 : scale === 250_000 ? 10_000 : 1_000;

/** One grid line on a sheet. */
export interface SheetLine {
  /** The easting or northing of the line, in metres. */
  readonly valueM: number;
  /** Its distance from the western or the northern edge of the map. */
  readonly atUm: number;
  /** Every tenth line, which is drawn heavier. */
  readonly isMajor: boolean;
}

/** The lines between two coordinates; `atUm` counts from the one that `fromMm` names. */
function linesBetween(
  lowMm: number,
  highMm: number,
  fromMm: number,
  scale: PrintScale,
): SheetLine[] {
  const spacingM = printGridSpacingM(scale);
  const spacingMm = spacingM * 1000;
  const first = ceil(lowMm / spacingMm);
  const count = max(0, floor(highMm / spacingMm) - first + 1);
  return Array.from({ length: count }, (_, i) => {
    const valueM = (first + i) * spacingM;
    const awayMm = valueM * 1000 - fromMm;
    return {
      valueM,
      atUm: ((fromMm === lowMm ? awayMm : -awayMm) / scale) * 1000,
      isMajor: valueM % (10 * spacingM) === 0,
    };
  });
}

/** The lines of the grid on a sheet: eastings from the west, northings from the south. */
export function sheetGridLines(
  { westMm, eastMm, southMm, northMm }: GridRectMm,
  scale: PrintScale,
): { readonly eastings: SheetLine[]; readonly northings: SheetLine[] } {
  return {
    eastings: linesBetween(westMm, eastMm, westMm, scale),
    northings: linesBetween(southMm, northMm, northMm, scale),
  };
}

/** What stands beside a line in the margin: the whole kilometres, with small digits before and after. */
export interface LineFigure {
  readonly small: string;
  readonly main: string;
  /** The hundreds of metres of a line between two kilometres, small. */
  readonly tenth: string;
}

/**
 * The figure of a grid line. Every line has one, since a sheet at 1:5 000 can lie between two kilometres.
 *
 * @param valueM - The easting or northing of the line, in metres.
 * @param isMgrs - MGRS names a line by its last two digits of kilometres, and a line of whole tens
 *   of kilometres bears the digits before them, small. The Greek Grid writes all kilometres.
 */
export function figureOf(valueM: number, isMgrs: boolean): LineFigure {
  const km = floor(valueM / 1000);
  const hundreds = (valueM % 1000) / 100;
  const tenth = hundreds === 0 ? '' : String(hundreds);
  if (!isMgrs) return { small: '', main: String(km), tenth };
  const main = String(km % 100).padStart(2, '0');
  const isTens = tenth === '' && km % 10 === 0 && km >= 100;
  return { small: isTens ? String(floor(km / 100)) : '', main, tenth };
}
