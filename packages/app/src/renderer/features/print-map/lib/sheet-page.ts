/**
 * A page of a printed map as one SVG: a sheet, or the overview of all sheets
 * (`docs/plans/map-print.md` section 2).
 *
 * @remarks
 * Owns: the page, its head, the map in its frame, the grid with its figures, the names of the neighbours,
 * and the overview.
 * Does not own: the foot (`sheet-foot.ts`), the pictures of the map (`sheet-picture.ts`), the drawings
 * (the caller hands them over as shapes) or laying the page out (main).
 * Runs in: every runtime. No DOM.
 *
 * UNITS: millimetres of paper. The grid is drawn by calculation, not taken from the picture, so it is true
 * whatever the picture does.
 */
import {
  figureOf,
  geodeticFromGrid,
  GeoStatus,
  sheetGridLines,
  type Geodetic,
  type GridRectMm,
  type PaperRect,
  type Sheet,
  type SheetLine,
} from '@miltiadis/domain';
import { decimalYearOf, svg, type SvgNode } from '@/shared/lib/index.ts';
import { colorKey } from './color-key.ts';
import { northsAt } from './magnetic-north.ts';
import { INK, fitted, LETTER, lineBetween, mmOf, PAPER, textAt } from './paper.ts';
import { dateText, lengthText, scaleText, type PrintedMap } from './printed-map.ts';
import { creditLines, sheetFoot } from './sheet-foot.ts';

/** A picture of the map on the page. */
export interface PlacedPicture {
  /** The address by which the page finds it. */
  readonly href: string;
  readonly place: PaperRect;
  readonly piece: PaperRect;
  /** Drawings and sight lines on it; null when they are left out. */
  readonly shapes: PictureShapes | null;
}

/** Shapes over a whole picture. UNITS: its own pixels, `width` by `height`. */
export interface PictureShapes {
  readonly nodes: readonly SvgNode[];
  readonly width: number;
  readonly height: number;
}

/** UNITS: mm from the upper edge of the paper. */
const HEAD = { marking: 9.2, title: 16.4 };
/** The room of the scale and of the date before it, at the right. */
const SCALE_WIDTH = 34;
const HEAD_WIDTH = 82;
const FIGURE_COLOR = '#1c2f52';
/** A figure so near to a corner of the map would run into that of the other direction. */
const CORNER = 3;

const boxOf = ({ xUm, yUm, widthUm, heightUm }: PaperRect) => ({
  x: mmOf(xUm),
  y: mmOf(yUm),
  width: mmOf(widthUm),
  height: mmOf(heightUm),
});

/** A window on the page through which `inside` is seen, in the same millimetres. */
function clipped(rect: PaperRect, ...inside: readonly (SvgNode | null)[]): SvgNode {
  const box = boxOf(rect);
  const viewBox = [box.x, box.y, box.width, box.height].map((v) => v.toFixed(3)).join(' ');
  return svg('svg', { ...box, viewBox }, inside);
}

const picturesOf = (pictures: readonly PlacedPicture[]): SvgNode[] =>
  pictures.map(({ href, place, piece }) =>
    clipped(piece, svg('image', { href, ...boxOf(place), preserveAspectRatio: 'none' })),
  );

/** The shapes of the pictures, each cut where its piece ends, as the picture under it is. */
const shapesOf = (pictures: readonly PlacedPicture[]): SvgNode[] =>
  pictures.flatMap(({ shapes, place, piece }) => {
    if (shapes === null) return [];
    const viewBox = `0 0 ${String(shapes.width)} ${String(shapes.height)}`;
    const inside = { ...boxOf(place), viewBox, preserveAspectRatio: 'none' };
    return [clipped(piece, svg('svg', inside, shapes.nodes))];
  });

const frame = (rect: PaperRect, width: number): SvgNode =>
  svg('rect', { ...boxOf(rect), fill: 'none', stroke: INK, 'stroke-width': width });

/** The marking, the title, the date and which page it is; the overview has no scale to state. */
function head(map: PrintedMap, page: string, scale: number | null): SvgNode {
  const { format, title, marking } = map;
  const left = mmOf(format.map.xUm);
  const right = mmOf(format.widthUm) - left;
  const name = fitted(title, right - left - HEAD_WIDTH, LETTER.title, LETTER.strong);
  // However long: a marking is never cut. Bold letters are wider than `fitted` reckons.
  const mark = marking === null ? null : fitted(marking, 0.9 * (right - left), LETTER.strong, 0);
  return svg(
    'g',
    {},
    mark === null
      ? null
      : textAt(mmOf(format.widthUm) / 2, HEAD.marking, mark.text, {
          size: mark.size,
          weight: 700,
          anchor: 'middle',
        }),
    textAt(left, HEAD.title, name.text, { size: name.size, weight: 700 }),
    textAt(scale === null ? right : right - SCALE_WIDTH, HEAD.title, `${dateText(map)} · ${page}`, {
      size: 2.7,
      anchor: 'end',
      fill: '#444444',
    }),
    scale === null
      ? null
      : textAt(right, HEAD.title, scaleText(scale), {
          size: LETTER.title,
          weight: 700,
          anchor: 'end',
        }),
  );
}

/** The figure of a grid line, with its small digits. */
function figure(
  x: number,
  y: number,
  line: SheetLine,
  isMgrs: boolean,
  anchor: 'start' | 'middle' | 'end',
): SvgNode {
  const { small, main, tenth } = figureOf(line.valueM, isMgrs);
  const raised = (text: string): SvgNode | null =>
    text === '' ? null : svg('tspan', { 'font-size': 1.9, dy: -1 }, { text });
  return svg(
    'text',
    {
      x,
      y,
      'text-anchor': anchor,
      fill: FIGURE_COLOR,
      'font-size': LETTER.figure,
      'font-weight': 600,
    },
    raised(small),
    svg('tspan', { dy: small === '' ? undefined : 1 }, { text: main }),
    raised(tenth),
  );
}

/** The grid lines of a sheet, and their figures on all four sides. */
function gridOf(
  map: PrintedMap,
  ground: GridRectMm,
): { readonly lines: SvgNode; readonly figures: SvgNode } {
  const { x, y, width, height } = boxOf(map.format.map);
  const isMgrs = map.grid.utmZone !== null;
  const { eastings, northings } = sheetGridLines(ground, map.scale);
  const weight = ({ isMajor }: SheetLine): number => (isMajor ? 0.34 : 0.16);
  const color = map.colors['map-grid'];
  const isClear = (at: number, length: number): boolean => at > CORNER && at < length - CORNER;
  const across = eastings.map((line) => ({ line, at: mmOf(line.atUm) }));
  const up = northings.map((line) => ({ line, at: mmOf(line.atUm) }));
  return {
    lines: svg(
      'g',
      {},
      across.map(({ line, at }) =>
        lineBetween([x + at, y], [x + at, y + height], weight(line), color),
      ),
      up.map(({ line, at }) => lineBetween([x, y + at], [x + width, y + at], weight(line), color)),
    ),
    figures: svg(
      'g',
      {},
      across
        .filter(({ at }) => isClear(at, width))
        .map(({ line, at }) => [
          figure(x + at, y - 1.4, line, isMgrs, 'middle'),
          figure(x + at, y + height + 3.9, line, isMgrs, 'middle'),
        ]),
      up
        .filter(({ at }) => isClear(at, height))
        .map(({ line, at }) => [
          figure(x - 0.9, y + at + 1.1, line, isMgrs, 'end'),
          figure(x + width + 0.9, y + at + 1.1, line, isMgrs, 'start'),
        ]),
    ),
  };
}

/** In the margin of each side that another sheet joins: its number. */
function neighbours({ t, format }: PrintedMap, sheet: Sheet): SvgNode {
  const { x, y, width, height } = boxOf(format.map);
  const [middleX, middleY] = [x + width / 2, y + height / 2];
  const name = (number: number | null, atX: number, atY: number, turnDeg = 0): SvgNode | null =>
    number === null
      ? null
      : textAt(atX, atY, t('sheet.neighbour', { number }), {
          size: LETTER.small,
          weight: 600,
          anchor: 'middle',
          turnDeg,
        });
  return svg(
    'g',
    {},
    name(sheet.north, middleX, y - 5),
    name(sheet.south, middleX, y + height + 6.6),
    name(sheet.west, x - 7, middleY, -90),
    name(sheet.east, x + width + 7, middleY, 90),
  );
}

/** @throws When the middle of `ground` lies outside the grid. */
function middleOf({ grid }: PrintedMap, ground: GridRectMm): Geodetic {
  const place = new Float64Array(2);
  const [east, north] = [
    (ground.westMm + ground.eastMm) / 2000,
    (ground.southMm + ground.northMm) / 2000,
  ];
  if (geodeticFromGrid(grid, east, north, place) !== GeoStatus.Ok) {
    throw new Error('print: a sheet leaves its grid');
  }
  return { latDeg: place[0] ?? 0, lonDeg: place[1] ?? 0 };
}

const page = ({ format }: PrintedMap, ...inside: readonly SvgNode[]): SvgNode => {
  const [width, height] = [mmOf(format.widthUm), mmOf(format.heightUm)];
  return svg(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: `0 0 ${String(width)} ${String(height)}`,
      'font-family': 'Inter',
      fill: INK,
    },
    svg('rect', { width, height, fill: PAPER }),
    inside,
  );
};

/** The page of one sheet. */
export function sheetPage(
  map: PrintedMap,
  sheet: Sheet,
  pictures: readonly PlacedPicture[],
): SvgNode {
  const { t, format, count, date } = map;
  const centre = middleOf(map, sheet.ground);
  const { lines, figures } = gridOf(map, sheet.ground);
  const { x, y, height } = boxOf(format.map);
  return page(
    map,
    head(map, t('sheet.number', { number: sheet.number, count }), map.scale),
    svg('g', {}, picturesOf(pictures)),
    clipped(format.map, lines),
    svg('g', {}, shapesOf(pictures)),
    svg('g', {}, map.hasSigns ? colorKey(map.analysis, x, y + height) : null),
    frame(format.map, 0.35),
    figures,
    neighbours(map, sheet),
    sheetFoot(map, centre, northsAt(map.grid, centre, decimalYearOf(date))),
  );
}

/** The sheets of a map side by side on one page. */
export interface Overview {
  /** The ground of all sheets together. */
  readonly ground: GridRectMm;
  readonly sheets: readonly Sheet[];
  /** Where it lies on the paper, as `overviewRect` gives it. */
  readonly rect: PaperRect;
  /** UNITS: m. The strip that two neighbours share. */
  readonly sharedM: number;
}

/** The largest place on the paper for all of `ground`, in the middle of the room of a map. */
export function overviewRect({ format }: PrintedMap, ground: GridRectMm): PaperRect {
  const { xUm, yUm, widthUm, heightUm } = format.map;
  const [east, north] = [ground.eastMm - ground.westMm, ground.northMm - ground.southMm];
  const umPerMm = Math.min(widthUm / east, heightUm / north);
  const [width, height] = [east * umPerMm, north * umPerMm];
  return {
    xUm: xUm + (widthUm - width) / 2,
    yUm: yUm + (heightUm - height) / 2,
    widthUm: width,
    heightUm: height,
  };
}

/** The page that comes before several sheets: which sheet lies where. */
export function overviewPage(
  map: PrintedMap,
  { ground, sheets, rect, sharedM }: Overview,
  pictures: readonly PlacedPicture[],
): SvgNode {
  const { t, format } = map;
  const perMm = rect.widthUm / (ground.eastMm - ground.westMm);
  const outline = ({ number, ground: own }: Sheet): SvgNode => {
    const box: PaperRect = {
      xUm: rect.xUm + (own.westMm - ground.westMm) * perMm,
      yUm: rect.yUm + (ground.northMm - own.northMm) * perMm,
      widthUm: (own.eastMm - own.westMm) * perMm,
      heightUm: (own.northMm - own.southMm) * perMm,
    };
    const { x, y, width, height } = boxOf(box);
    return svg(
      'g',
      {},
      frame(box, 0.35),
      svg('circle', { cx: x + width / 2, cy: y + height / 2, r: 4, fill: INK }),
      textAt(x + width / 2, y + height / 2 + 1.4, String(number), {
        size: 4,
        weight: 700,
        anchor: 'middle',
        fill: PAPER,
      }),
    );
  };
  return page(
    map,
    head(map, t('sheet.overview'), null),
    svg('g', {}, picturesOf(pictures)),
    svg('g', {}, shapesOf(pictures)),
    svg('g', {}, sheets.map(outline)),
    textAt(
      mmOf(format.map.xUm),
      mmOf(format.map.yUm + format.map.heightUm) + 6,
      t('sheet.overviewNote', { scale: scaleText(map.scale), length: lengthText(map, sharedM) }),
    ),
    creditLines(map),
  );
}
