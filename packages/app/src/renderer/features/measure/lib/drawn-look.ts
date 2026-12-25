/**
 * What the look of a drawing comes to in colours and widths (ADR-0074).
 *
 * @remarks
 * Owns: the one reading of a look, as plain data, that everything takes that shows or writes a drawing:
 * the map, pictures, print and the files of other programs.
 * Does not own: the look as the planner chose it (`../model/look.ts`) or the colours (`paints.ts`).
 * Runs in: Electron renderer, without the DOM or the map.
 */
import type { Fill, LineLook } from '../model/look.ts';
import type { LabelStyle, Measurement } from '../model/measurement.ts';
import { colorOf, edgeOf, type Palette } from './paints.ts';

/** The dashes and gaps of the lines that have them, in widths of the line. */
export const DASHES: Readonly<Partial<Record<LineLook, readonly number[]>>> = {
  dashed: [3, 2],
  dotted: [0, 2],
  'dash-dot': [4, 1.6, 1, 1.6],
  'dash-dot-dot': [4, 1.6, 1, 1.6, 1, 1.6],
};

/** UNITS: CSS pixels, of every width here. */
export interface DrawnStroke {
  readonly color: string;
  /** Drawn under the line, `edgePx` wide, so that it stands off the ground. */
  readonly edge: string;
  readonly edgePx: number;
  /** The width of the line, or of each of the two lines that `gapPx` keeps apart. */
  readonly px: number;
  readonly gapPx: number;
  /** In widths of the line; empty for an unbroken one. */
  readonly dash: readonly number[];
}

export interface DrawnFill {
  readonly pattern: Exclude<Fill, 'none'>;
  readonly color: string;
  /** How much of the ground its colour covers, 0 to 1. */
  readonly strength: number;
}

export interface DrawnLabel {
  readonly ink: string;
  readonly halo: string;
  readonly haloPx: number;
  readonly sizePx: number;
  readonly isBold: boolean;
  readonly isItalic: boolean;
}

export interface DrawnLook {
  readonly stroke: DrawnStroke;
  readonly fill: DrawnFill | null;
  readonly label: DrawnLabel;
}

/** How far the edge of a line stands out on each side. */
export const EDGE_PX = 1;
const OUTLINE_PX = 1.5;

/** Two thin lines and what lies between them, or one. */
function widthsOf(line: LineLook, widthPx: number): Pick<DrawnStroke, 'px' | 'gapPx' | 'edgePx'> {
  if (line !== 'double') return { px: widthPx, gapPx: 0, edgePx: widthPx + 2 * EDGE_PX };
  const px = Math.max(1, widthPx / 3);
  const gapPx = Math.max(2, widthPx - 2 * px);
  return { px, gapPx, edgePx: gapPx + 2 * px + 2 * EDGE_PX };
}

/** How a text is written that has the ink `ink` where it was given no colour. */
export function labelLookOf(
  { sizePx, isBold, isItalic, outline, paint }: LabelStyle,
  palette: Palette,
  ink = palette.ink,
): DrawnLabel {
  const isLightInk = outline === 'dark';
  return {
    ink: paint === null ? (isLightInk ? palette.paints.white : ink) : palette.paints[paint],
    halo: isLightInk ? palette.lightsEdge : palette.halo,
    // Larger letters need a wider edge to stand off the ground.
    haloPx: outline === 'none' ? 0 : Math.max(OUTLINE_PX, sizePx / 8),
    sizePx,
    isBold,
    isItalic,
  };
}

export function lookOf(
  { look, paint, labelStyle }: Pick<Measurement, 'look' | 'paint' | 'labelStyle'>,
  palette: Palette,
): DrawnLook {
  const { line, widthPx, fill, strengthPct } = look;
  const color = colorOf(paint, palette);
  // A stripe covers little of the ground, so that a faint one would not be seen.
  const strength =
    fill === 'even' ? strengthPct / 100 : Math.min(1, 0.4 + (0.75 * strengthPct) / 100);
  return {
    stroke: {
      color,
      edge: edgeOf(paint, palette),
      ...widthsOf(line, widthPx),
      dash: DASHES[line] ?? [],
    },
    fill: fill === 'none' ? null : { pattern: fill, color, strength },
    label: labelLookOf(labelStyle, palette),
  };
}
