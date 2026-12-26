/**
 * What stands below the map of a printed sheet (`docs/plans/map-print.md` section 2).
 *
 * @remarks
 * Owns: the scale bar, the line to check with a ruler, the figure of the norths, the explanation of the
 * signs, the facts on grid and heights, and the credits.
 * Does not own: the room for them (`print/sheet-layout.ts` of the domain) or the angles
 * (`magnetic-north.ts`).
 * Runs in: every runtime. No DOM.
 *
 * UNITS: millimetres of paper; each part is drawn from its own top left corner.
 */
import {
  printGridSpacingM,
  REFERENCE_SYSTEMS,
  referenceText,
  type Geodetic,
  type PrintScale,
} from '@miltiadis/domain';
import { formatMeasure, svg, type SvgNode } from '@/shared/lib/index.ts';
import type { Norths } from './magnetic-north.ts';
import {
  FAINT_INK,
  fitted,
  INK,
  LETTER,
  lineBetween,
  mmOf,
  PAPER,
  textAt,
  wrapped,
  type TextLook,
} from './paper.ts';
import { lengthText, scaleText, type PrintedMap, type SignColor } from './printed-map.ts';

/** From the lower edge of the map to the first part, with the figures of the grid between them. */
const FOOT_TOP = 7.7;
/** From the lower edge of the paper to the last line of the credits. */
const CREDITS_BOTTOM = 6.4;
const CREDITS_LINE = 2.2;
const CREDITS_ROWS = 2;
/** From one line to the next, in heights of its letters. */
const CREDITS_PITCH = CREDITS_LINE / LETTER.credit;
const LEAST_CREDIT = 0.8;
/** From one row of parts to the next, on paper that is too narrow for one row. */
const ROW = 25;
/** The room of each part beside the next. */
const WIDTH = { scale: 125, north: 58.5, signs: 41.5, facts: 45 };
const PARTS_WIDTH = WIDTH.scale + WIDTH.north + WIDTH.signs + WIDTH.facts;

/** UNITS: metres on the ground: a step of the bar, and how many follow the zero. At most 120 mm. */
const BAR: Readonly<Record<PrintScale, readonly [stepM: number, count: number]>> = {
  5_000: [200, 2],
  10_000: [200, 5],
  25_000: [1000, 2],
  50_000: [1000, 5],
  100_000: [2000, 5],
  250_000: [5000, 5],
};

const RULER_MM = 100;

function scaleBar(map: PrintedMap): SvgNode {
  const { t, scale } = map;
  const [stepM, count] = BAR[scale];
  const step = (stepM * 1000) / scale;
  const box = (x: number, width: number, isDark: boolean): SvgNode =>
    svg('rect', {
      x,
      y: 9,
      width,
      height: 1.6,
      fill: isDark ? INK : PAPER,
      stroke: INK,
      'stroke-width': 0.15,
    });
  const figure = (i: number): SvgNode =>
    textAt(step * (i + 1), 7.9, i === count ? lengthText(map, i * stepM) : kmOrM(map, i * stepM), {
      size: LETTER.small,
      anchor: 'middle',
    });
  return svg(
    'g',
    {},
    textAt(0, 4.2, t('sheet.scale', { scale: scaleText(scale) }), {
      size: LETTER.strong,
      weight: 700,
    }),
    textAt(36, 4.2, t('sheet.centimetre', { length: lengthText(map, scale / 100) })),
    textAt(0, 7.9, lengthText(map, stepM), { size: LETTER.small }),
    // The step before the zero is cut into ten.
    Array.from({ length: 10 }, (_, i) => box((i * step) / 10, step / 10, i % 2 === 0)),
    Array.from({ length: count }, (_, i) => box(step * (i + 1), step, i % 2 === 1)),
    Array.from({ length: count + 1 }, (_, i) => figure(i)),
  );
}

/** The figure alone; its unit stands with the last one of the bar. */
function kmOrM({ locale, scale }: PrintedMap, metres: number): string {
  const [stepM, count] = BAR[scale];
  const isInKm = stepM * count >= 1000;
  const value = isInKm ? metres / 1000 : metres;
  return formatMeasure(locale, value, Number.isInteger(value) ? 0 : 1);
}

/** A line of a known length: a printer that shrinks the page shrinks it too. */
function ruler({ t }: PrintedMap): SvgNode {
  const y = 18.4;
  const ticks = Array.from({ length: RULER_MM / 10 + 1 }, (_, i) =>
    lineBetween([i * 10, y - (i % 5 === 0 ? 2 : 1.2)], [i * 10, y], 0.2),
  );
  return svg(
    'g',
    {},
    lineBetween([0, y], [RULER_MM, y], 0.25),
    ticks,
    textIn(WIDTH.scale - 5, 0, y + 3.6, t('sheet.ruler')),
  );
}

/** `text` in a room of `width`: smaller where it is long, and cut off before it runs into its neighbour. */
function textIn(width: number, x: number, y: number, text: string, look: TextLook = {}): SvgNode {
  const shown = fitted(text, width, look.size ?? LETTER.text);
  return textAt(x, y, shown.text, { ...look, size: shown.size });
}

/**
 * From the left of its room to the foot of the arms. Magnetic north to the west leans 5 mm over the scale
 * bar, whose last figure ends 3 mm before the room, so the arms stand further right then.
 */
const ARMS_AT = { west: 6.3, east: 1.2 };

/** The room of the words beside the arms. */
const NORTH_TEXT = 46;

const sideOf = (deg: number): 'west' | 'east' => (deg < 0 ? 'west' : 'east');

/** Three arms from one point, spread for the eye, and the angles in words. */
function norths(map: PrintedMap, angles: Norths): SvgNode {
  const { t, locale, date } = map;
  const { gridToTrueDeg, gridToMagneticDeg, yearlyDeg, isOutOfDate } = angles;
  const degrees = (deg: number, digits: number): string =>
    formatMeasure(locale, Math.abs(deg), digits);
  const arm = (deg: number, length: number, name: string): SvgNode => {
    const turn = (deg * Math.PI) / 180;
    const [x, y] = [Math.sin(turn) * length, 20 - Math.cos(turn) * length];
    return svg(
      'g',
      {},
      lineBetween([0, 20], [x, y], 0.25),
      textAt(x + Math.sign(deg), y - 0.8, name, { weight: 600, anchor: 'middle' }),
    );
  };
  // Both arms are spread for the eye: which of them lies nearer to grid north is said in words.
  const trueArm = arm(9 * Math.sign(gridToTrueDeg), 12, '★');
  const lines: readonly (readonly [y: number, text: string, isStrong?: boolean])[] = [
    [5, t('north.title'), true],
    [
      8.6,
      t('north.angle', {
        degrees: degrees(gridToMagneticDeg, 1),
        mils: formatMeasure(locale, (Math.abs(gridToMagneticDeg) * 6400) / 360),
        side: sideOf(gridToMagneticDeg),
        date,
      }),
    ],
    [12.2, t('north.change', { degrees: degrees(yearlyDeg, 2), side: sideOf(yearlyDeg) })],
    [16.6, t('north.true', { degrees: degrees(gridToTrueDeg, 1), side: sideOf(gridToTrueDeg) })],
  ];
  return svg(
    'g',
    {},
    at(ARMS_AT[sideOf(gridToMagneticDeg)], 0, [
      arm(0, 15.5, t('north.gridLetter')),
      trueArm,
      arm(21 * Math.sign(gridToMagneticDeg), 14, t('north.magneticLetter')),
    ]),
    lines.map(([y, text, isStrong]) =>
      textIn(NORTH_TEXT, 10.5, y, text, isStrong === true ? { weight: 600 } : {}),
    ),
    textIn(NORTH_TEXT, 10.5, 20.2, isOutOfDate ? t('north.old') : t('north.figure'), {
      size: LETTER.small,
      ...(isOutOfDate ? { weight: 600 } : { fill: FAINT_INK }),
    }),
  );
}

/** One sign and its word. */
interface Sign {
  readonly draw: (y: number) => SvgNode;
  readonly word: string;
}

/** The signs of the groups that are drawn, in two columns. */
function signs({ t, groups, colors }: PrintedMap): SvgNode {
  const stroke = (color: SignColor, width: number, dash?: string) => (y: number) =>
    svg('path', {
      d: `M0 ${String(y)}h7`,
      stroke: colors[color],
      'stroke-width': width,
      'stroke-dasharray': dash,
    });
  const area = (color: SignColor) => (y: number) =>
    svg('rect', {
      x: 0,
      y: y - 1.3,
      width: 7,
      height: 2.6,
      fill: colors[color],
      stroke: '#777777',
      'stroke-width': 0.1,
    });
  const road = (y: number): SvgNode =>
    svg('g', {}, stroke('map-road-casing', 1.3)(y), stroke('map-road', 0.9)(y));
  const lines: Sign[] = [
    ...(groups.has('roads')
      ? [
          { draw: road, word: t('signs.road') },
          { draw: stroke('map-track', 0.4, '1.4 .8'), word: t('signs.track') },
        ]
      : []),
    ...(groups.has('water')
      ? [{ draw: stroke('map-water-ink', 0.4), word: t('signs.stream') }]
      : []),
    ...(groups.has('contours')
      ? [{ draw: stroke('map-contour-index', 0.4), word: t('signs.contour') }]
      : []),
  ];
  const areas: Sign[] = groups.has('landcover')
    ? [
        { draw: area('map-wood'), word: t('signs.wood') },
        { draw: area('map-field'), word: t('signs.field') },
        { draw: area('map-scrub'), word: t('signs.scrub') },
        { draw: area('map-built'), word: t('signs.built') },
      ]
    : [];
  const column = (all: readonly Sign[], x: number, room: number): SvgNode =>
    at(
      x,
      0,
      all.map(({ draw, word }, i) => {
        const y = 4 + i * 4.6;
        return svg('g', {}, draw(y), textIn(room, 8.4, y + 0.9, word));
      }),
    );
  return svg('g', {}, column(lines, 0, 12.6), column(areas, 22, 10.4));
}

/** The grid, the contours, the heights and the map, in words. */
function facts(map: PrintedMap, centre: Geodetic): SvgNode {
  const { t, system, grid, scale, contourM, pack } = map;
  const { name } = REFERENCE_SYSTEMS[system];
  const place = referenceText(system, centre, 3);
  const rows: readonly (readonly [name: string, value: string | null])[] = [
    [
      t('facts.grid'),
      grid.utmZone === null
        ? t('facts.greek', { system: name })
        : t('facts.utm', { system: name, zone: String(grid.utmZone) }),
    ],
    [t('facts.lines'), t('facts.linesEach', { length: lengthText(map, printGridSpacingM(scale)) })],
    [t('facts.centre'), place.ok ? place.value : null],
    [
      t('facts.contours'),
      contourM === null ? null : t('facts.contoursEach', { metres: String(contourM) }),
    ],
    [t('facts.heights'), pack.heights],
    [t('facts.map'), t('facts.pack', { name: pack.name, date: pack.builtOn })],
  ];
  const shown = rows.flatMap(([label, value]) => (value === null ? [] : [{ label, value }]));
  return svg(
    'g',
    {},
    shown.map(({ label, value }, i) => {
      const y = 4.9 + i * 3.5;
      return svg(
        'g',
        {},
        textIn(11, 0, y, label, { fill: FAINT_INK }),
        textIn(WIDTH.facts - 12.5, 12.5, y, value),
      );
    }),
  );
}

const at = (x: number, y: number, inside: readonly SvgNode[] | SvgNode): SvgNode =>
  svg('g', { transform: `translate(${x.toFixed(3)} ${y.toFixed(3)})` }, inside);

/**
 * The notice of the sources, above the edge that printers leave blank. It is never cut: a long one gets
 * smaller letters, which keeps up to about 1,600 letters in the room of two lines.
 */
export function creditLines({ format, pack }: PrintedMap): SvgNode {
  const width = mmOf(format.map.widthUm);
  const room = CREDITS_ROWS * CREDITS_LINE;
  let size = LETTER.credit;
  let lines = wrapped(pack.credits, width, size);
  while (lines.length * size * CREDITS_PITCH > room + 0.001 && size > LEAST_CREDIT) {
    size -= 0.1;
    lines = wrapped(pack.credits, width, size);
  }
  const pitch = size * CREDITS_PITCH;
  const last = mmOf(format.heightUm) - CREDITS_BOTTOM;
  return svg(
    'g',
    { fill: '#444444' },
    lines.map((line, i) =>
      textAt(mmOf(format.map.xUm), last - (lines.length - 1 - i) * pitch, line, {
        size,
      }),
    ),
  );
}

/** The whole foot of a sheet around `centre`. */
export function sheetFoot(map: PrintedMap, centre: Geodetic, angles: Norths): SvgNode {
  const { widthUm, xUm, yUm, heightUm } = map.format.map;
  const [width, left, top] = [mmOf(widthUm), mmOf(xUm), mmOf(yUm + heightUm) + FOOT_TOP];
  const isOneRow = width >= PARTS_WIDTH - 1;
  // What a wider paper has over goes between the parts.
  const more = isOneRow ? Math.max(0, width - PARTS_WIDTH) / 3 : 0;
  const northAt = WIDTH.scale + more;
  const signsAt = isOneRow ? northAt + WIDTH.north + more : 0;
  const factsAt = signsAt + WIDTH.signs + (isOneRow ? more : 10);
  const second = isOneRow ? 0 : ROW;
  return svg(
    'g',
    {},
    at(left, top, [scaleBar(map), ruler(map)]),
    at(left + northAt, top, norths(map, angles)),
    map.hasSigns ? at(left + signsAt, top + second, signs(map)) : null,
    at(left + factsAt, top + second, facts(map, centre)),
    creditLines(map),
  );
}
