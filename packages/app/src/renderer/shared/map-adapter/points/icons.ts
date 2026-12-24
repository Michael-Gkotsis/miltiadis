/**
 * The four marks of the point layer (M1 plan 3.10, 5.4): abstract test shapes that show a heading,
 * each 32 by 32 pixels, side by side in an atlas of 64 by 64.
 *
 * @remarks
 * Owns: the shapes and their pixels, which both point paths draw, so that the two compare.
 * Does not own: the colours, which the caller takes from the design tokens, or unit symbols (M3).
 * Runs in: Electron renderer. No DOM.
 */
import type { MapColor, MapPalette } from '../style/look.ts';

/** The pixels of one mark on each side, two of them to a CSS pixel. */
export const ICON_PX = 32;
export const ICON_CSS_PX = 16;
export const ICON_COUNT = 4;
export const ATLAS_PX = 2 * ICON_PX;

/** Samples of one pixel on each side. */
const SAMPLES = 4;
/** The inner fill is the outline drawn this much smaller, so a halo stands round it. */
const INNER = 0.68;

type Outline = readonly (readonly [number, number])[];

/** UNITS: pixels of a mark from its north-western corner; every mark points up. */
const OUTLINES: readonly { readonly colour: MapColor; readonly outline: Outline }[] = [
  {
    colour: 'map-friendly',
    outline: [
      [16, 2],
      [29, 29],
      [16, 23],
      [3, 29],
    ],
  },
  {
    colour: 'map-hostile',
    outline: [
      [16, 2],
      [28, 12],
      [28, 29],
      [4, 29],
      [4, 12],
    ],
  },
  {
    colour: 'map-key-terrain',
    outline: [
      [16, 2],
      [22, 11],
      [29, 17],
      [26, 27],
      [16, 30],
      [6, 27],
      [3, 17],
      [10, 11],
    ],
  },
  {
    colour: 'map-hazard-ink',
    outline: [
      [16, 2],
      [28, 19],
      [16, 30],
      [4, 19],
    ],
  },
];

/** Whether (x, y) lies inside the closed outline: an odd number of edges to its east. */
function isInside(x: number, y: number, outline: Outline): boolean {
  let isOdd = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i, i += 1) {
    const [ax, ay] = outline[i] ?? [0, 0];
    const [bx, by] = outline[j] ?? [0, 0];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) isOdd = !isOdd;
  }
  return isOdd;
}

/** The outline drawn `INNER` as large about the middle of the mark. */
const shrunk = (outline: Outline): Outline =>
  outline.map(([x, y]) => [16 + (x - 16) * INNER, 18 + (y - 18) * INNER] as const);

/** UNITS: `#rrggbb`, as the tokens write it, to bytes. */
const bytesOf = (colour: string): readonly number[] =>
  [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16));

/**
 * The pixels of mark `icon`, `ICON_PX` square.
 *
 * @returns RGBA rows from the top, colour not multiplied by alpha.
 */
export function iconPixels(icon: number, palette: MapPalette): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(ICON_PX * ICON_PX * 4);
  const mark = OUTLINES[icon % ICON_COUNT];
  if (mark === undefined) return pixels;
  const inner = shrunk(mark.outline);
  const fill = bytesOf(palette[mark.colour]);
  const halo = bytesOf(palette['map-halo']);
  for (let py = 0; py < ICON_PX; py += 1) {
    for (let px = 0; px < ICON_PX; px += 1) {
      let covered = 0;
      let filled = 0;
      for (let s = 0; s < SAMPLES * SAMPLES; s += 1) {
        const x = px + ((s % SAMPLES) + 0.5) / SAMPLES;
        const y = py + (Math.floor(s / SAMPLES) + 0.5) / SAMPLES;
        if (!isInside(x, y, mark.outline)) continue;
        covered += 1;
        if (isInside(x, y, inner)) filled += 1;
      }
      if (covered === 0) continue;
      const at = 4 * (py * ICON_PX + px);
      const share = filled / covered;
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[at + channel] = (fill[channel] ?? 0) * share + (halo[channel] ?? 0) * (1 - share);
      }
      pixels[at + 3] = (255 * covered) / (SAMPLES * SAMPLES);
    }
  }
  return pixels;
}

/** The four marks in one atlas, two by two, colour multiplied by alpha as the map blends. */
export function atlasPixels(palette: MapPalette): Uint8Array {
  const atlas = new Uint8Array(ATLAS_PX * ATLAS_PX * 4);
  for (let icon = 0; icon < ICON_COUNT; icon += 1) {
    const pixels = iconPixels(icon, palette);
    const left = (icon % 2) * ICON_PX;
    const top = Math.floor(icon / 2) * ICON_PX;
    for (let py = 0; py < ICON_PX; py += 1) {
      for (let px = 0; px < ICON_PX; px += 1) {
        const from = 4 * (py * ICON_PX + px);
        const to = 4 * ((top + py) * ATLAS_PX + left + px);
        const alpha = pixels[from + 3] ?? 0;
        for (let channel = 0; channel < 3; channel += 1) {
          atlas[to + channel] = Math.round(((pixels[from + channel] ?? 0) * alpha) / 255);
        }
        atlas[to + 3] = alpha;
      }
    }
  }
  return atlas;
}
