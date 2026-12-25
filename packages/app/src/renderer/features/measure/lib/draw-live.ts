/**
 * What is being drawn, painted on the live canvas of the map (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the rubber band, the preview of range rings the mark at the centre for work by key and
 * the one round a point that is joined.
 * Does not own: the canvas (`shared/map-adapter`) or finished measurements (`overlay-layers.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { MapCamera } from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';
import type { MeasureKind } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import { DASHES } from './overlay-layers.ts';
import { edgeOf, PAINT_COLORS, PLAIN_COLOR } from './paints.ts';
import { positionOf, ringOf } from './features.ts';

const color = COLORS.dark;

/** A place in CSS pixels of the map. */
export type Pixel = readonly [number, number];

export function pixelOf(camera: MapCamera, at: Geodetic): Pixel {
  const out = new Float64Array(2);
  camera.project(...positionOf(at), out);
  return [out[0] ?? 0, out[1] ?? 0];
}

function trace(context: CanvasRenderingContext2D, pixels: readonly Pixel[]): void {
  context.beginPath();
  for (const [i, [x, y]] of pixels.entries()) {
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
}

function dot(context: CanvasRenderingContext2D, [x, y]: Pixel, fill: string, radius = 5): void {
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = 1.5;
  context.strokeStyle = color['paper-ink'];
  context.stroke();
}

export interface LiveDrawing {
  readonly kind: MeasureKind;
  readonly points: readonly Geodetic[];
  /** Where the line of a distance runs, if not straight from point to point. */
  readonly course?: readonly Geodetic[];
  readonly radiiM: readonly number[];
}

export function paintDrawing(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  { kind, points, course = points, radiiM }: LiveDrawing,
): void {
  const pixels = points.map((at) => pixelOf(camera, at));
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  const [centre] = points;
  if (kind === 'rings' && centre !== undefined) {
    context.setLineDash([8, 6]);
    context.lineWidth = 2;
    context.strokeStyle = color['map-key-terrain'];
    for (const radiusM of radiiM) {
      const corners = ringOf(centre, radiusM).map(([lonDeg, latDeg]) =>
        pixelOf(camera, { lonDeg, latDeg }),
      );
      trace(context, corners);
      context.stroke();
    }
    context.setLineDash([]);
    for (const pixel of pixels) dot(context, pixel, color['map-key-terrain']);
  } else {
    const isArea = kind === 'area' && pixels.length >= 3;
    const line = course.map((at) => pixelOf(camera, at));
    trace(context, isArea ? [...pixels, ...pixels.slice(0, 1)] : line);
    if (isArea) {
      context.globalAlpha = 0.18;
      context.fillStyle = color.accent;
      context.fill();
      context.globalAlpha = 1;
    }
    context.lineWidth = 4.5;
    context.strokeStyle = color['paper-ink'];
    context.stroke();
    context.setLineDash([6, 4]);
    context.lineWidth = 2;
    context.strokeStyle = color.accent;
    context.stroke();
    context.setLineDash([]);
    for (const pixel of pixels) dot(context, pixel, color.accent);
  }
  context.restore();
}

/** A drawing with a look of its own while it is drawn: its line and its fill as they will be. */
export function paintPreview(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  { look, paint }: Pick<Measurement, 'look' | 'paint'>,
  { edges, lines, points }: PreviewShape,
): void {
  const ink = paint === null ? PLAIN_COLOR : PAINT_COLORS[paint];
  const { widthPx } = look;
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  for (const edge of look.fill === 'none' ? [] : edges) {
    trace(
      context,
      edge.map((at) => pixelOf(camera, at)),
    );
    context.globalAlpha = look.strengthPct / 100;
    context.fillStyle = ink;
    context.fill();
    context.globalAlpha = 1;
  }
  const dash = DASHES[look.line]?.map((part) => part * widthPx) ?? [];
  for (const line of lines) {
    trace(
      context,
      line.map((at) => pixelOf(camera, at)),
    );
    context.setLineDash([]);
    context.lineWidth = widthPx + 2;
    context.strokeStyle = edgeOf(paint);
    context.stroke();
    context.lineCap = look.line === 'dotted' || dash.length === 0 ? 'round' : 'butt';
    context.setLineDash(dash);
    context.lineWidth = widthPx;
    context.strokeStyle = ink;
    context.stroke();
    context.lineCap = 'round';
  }
  context.setLineDash([]);
  for (const at of points) dot(context, pixelOf(camera, at), color.info);
  context.restore();
}

/** What there is of a drawing that is under way. */
export interface PreviewShape {
  readonly edges: readonly (readonly Geodetic[])[];
  readonly lines: readonly (readonly Geodetic[])[];
  /** The points that were put down. */
  readonly points: readonly Geodetic[];
}

/** The cross at the centre of the map, where `Enter` puts a point. */
export function paintCross(context: CanvasRenderingContext2D, [x, y]: Pixel): void {
  context.save();
  context.beginPath();
  context.moveTo(x - 12, y);
  context.lineTo(x + 12, y);
  context.moveTo(x, y - 12);
  context.lineTo(x, y + 12);
  context.lineWidth = 4;
  context.strokeStyle = color['map-halo'];
  context.stroke();
  context.lineWidth = 2;
  context.strokeStyle = color['paper-ink'];
  context.stroke();
  context.restore();
}

/** A ring round the point that the next one joins, before it is let go. */
export function paintJoin(context: CanvasRenderingContext2D, [x, y]: Pixel): void {
  context.save();
  context.beginPath();
  context.arc(x, y, 12, 0, 2 * Math.PI);
  context.lineWidth = 7;
  context.strokeStyle = color['map-halo'];
  context.stroke();
  context.lineWidth = 3;
  context.strokeStyle = color.info;
  context.stroke();
  context.restore();
}

/** The handles of bent legs: light with a blue edge, so that none is taken for a point. */
export function paintHandles(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  places: readonly Geodetic[],
): void {
  context.save();
  for (const at of places) {
    const [x, y] = pixelOf(camera, at);
    context.beginPath();
    context.arc(x, y, 8, 0, 2 * Math.PI);
    context.fillStyle = color['map-halo'];
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = color.info;
    context.stroke();
  }
  context.restore();
}

/** What is lit up: the lines of a drawing or of one leg, and the points that can be taken hold of. */
export interface Highlight {
  readonly outlines: readonly (readonly Geodetic[])[];
  readonly points: readonly Geodetic[];
  /** The one point that was chosen, if one was. */
  readonly chosen: Geodetic | null;
  /** Only pointed at in the list: as clear as can be. Chosen for editing: the ground stays in sight. */
  readonly isStrong: boolean;
}

/** Lights up a drawing: a solid line in a white border, which no other line on the map has. */
export function paintHighlight(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  { outlines, points, chosen, isStrong }: Highlight,
): void {
  const [border, line, radius] = isStrong ? [12, 6, 8] : [7, 3, 6];
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  const pixels = outlines.map((outline) => outline.map((at) => pixelOf(camera, at)));
  for (const [width, ink] of [
    [border, color['map-halo']],
    [line, color.info],
  ] as const) {
    context.lineWidth = width;
    context.strokeStyle = ink;
    for (const outline of pixels) {
      trace(context, outline);
      context.stroke();
    }
  }
  for (const at of points) dot(context, pixelOf(camera, at), color.accent, radius);
  if (chosen !== null) dot(context, pixelOf(camera, chosen), color.info, 10);
  context.restore();
}

/** A leg that is typed as numbers, before it is added, with its bearing and length beside its middle. */
export function paintTyped(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  { a, b }: { readonly a: Geodetic; readonly b: Geodetic },
  text: string,
): void {
  paintDrawing(context, camera, { kind: 'distance', points: [a, b], radiiM: [] });
  const [[ax, ay], [bx, by]] = [pixelOf(camera, a), pixelOf(camera, b)];
  const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
  // Beside the line on its lower right, or on its lower left where it falls to the right.
  const isFalling = (bx - ax) * (by - ay) > 0;
  context.save();
  context.font = '600 13px Inter';
  context.textAlign = isFalling ? 'right' : 'left';
  context.textBaseline = 'top';
  context.lineJoin = 'round';
  context.lineWidth = 4;
  context.strokeStyle = color['map-halo'];
  context.fillStyle = color['paper-ink'];
  const at = [x + (isFalling ? -10 : 10), y + 8] as const;
  context.strokeText(text, ...at);
  context.fillText(text, ...at);
  context.restore();
}
