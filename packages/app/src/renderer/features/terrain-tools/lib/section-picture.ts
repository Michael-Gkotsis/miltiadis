/**
 * A section as a picture to pass on (M2 plan, T60).
 *
 * @remarks
 * Owns: what stands in the picture and where, its size and its bytes as PNG.
 * Does not own: the chart (`paint-section.ts`) or saving it (`export:saveFile`).
 * Runs in: Electron renderer.
 */
import { colorsOf, type ColorToken } from '@/shared/ui/index.ts';
import { paintSection, type SectionMarks } from './paint-section.ts';
import { layoutOf } from './section-layout.ts';
import type { Section } from './section.ts';

/** A picture is passed on, so it is the same whatever look is in use. */
const color = colorsOf('dark');
/** UNITS: CSS pixels, each of them two of the picture. */
const WIDTH = 1200;
const CHART_HEIGHT = 420;
const EDGE = 24;
const LINE = 20;
const RATIO = 2;
const TITLE_FONT = '600 18px Inter';
const TEXT_FONT = '14px Inter';

export interface SectionPicture {
  readonly title: string;
  readonly lines: readonly string[];
  readonly section: Section;
  readonly marks: SectionMarks;
  readonly isTrueScale: boolean;
  /** The sentence on how heights are drawn against lengths. */
  readonly scale: (stretch: number) => string;
  readonly legend: readonly {
    readonly color: ColorToken;
    readonly width: number;
    readonly text: string;
  }[];
  /** Below everything: whose data it is. */
  readonly foot: readonly string[];
}

/** `text` in lines of at most `width`, cut between words. */
function wrapped(
  context: OffscreenCanvasRenderingContext2D,
  text: string,
  width: number,
): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines.at(-1);
    const longer = `${last ?? ''} ${word}`;
    if (last !== undefined && context.measureText(longer).width <= width) {
      lines[lines.length - 1] = longer;
    } else lines.push(word);
  }
  return lines;
}

/** @throws When the picture cannot be made, such as for want of memory. */
export async function sectionPicture(picture: SectionPicture): Promise<Uint8Array> {
  const { title, lines, section, marks, isTrueScale, scale, legend, foot } = picture;
  const layout = layoutOf(section, { width: WIDTH - 2 * EDGE, height: CHART_HEIGHT }, isTrueScale);
  const ruler = new OffscreenCanvas(1, 1).getContext('2d');
  if (layout === null || ruler === null) throw new Error('nothing to draw');
  ruler.font = TEXT_FONT;
  const above = [...lines, scale(layout.stretch)].flatMap((text) =>
    wrapped(ruler, text, WIDTH - 2 * EDGE),
  );
  const below = foot.flatMap((text) => wrapped(ruler, text, WIDTH - 2 * EDGE));
  const chartTop = EDGE + 30 + above.length * LINE + 8;
  const legendTop = chartTop + CHART_HEIGHT + 8;
  const footTop = legendTop + (legend.length === 0 ? 0 : LINE + 12);
  const height = footTop + below.length * LINE + EDGE;

  const canvas = new OffscreenCanvas(WIDTH * RATIO, height * RATIO);
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('no canvas');
  context.scale(RATIO, RATIO);
  context.fillStyle = color.surface;
  context.fillRect(0, 0, WIDTH, height);
  context.textBaseline = 'top';
  context.fillStyle = color['ink-strong'];
  context.font = TITLE_FONT;
  context.fillText(title, EDGE, EDGE);
  context.font = TEXT_FONT;
  context.fillStyle = color['ink-2'];
  for (const [i, text] of above.entries()) context.fillText(text, EDGE, EDGE + 30 + i * LINE);
  let x = EDGE;
  for (const { color: name, width, text } of legend) {
    context.fillStyle = color[name];
    context.fillRect(x, legendTop + 8 - width / 2, 20, width);
    context.fillStyle = color['ink-2'];
    context.fillText(text, x + 28, legendTop);
    x += 28 + context.measureText(text).width + 24;
  }
  context.fillStyle = color.muted;
  for (const [i, text] of below.entries()) context.fillText(text, EDGE, footTop + i * LINE);
  context.translate(EDGE, chartTop);
  paintSection(context, layout, section, marks, color);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}
