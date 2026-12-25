/**
 * What is being drawn, painted on the live canvas of the map (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the rubber band, the preview of range rings the mark at the centre for work by key and
 * the one round a point that is joined.
 * Does not own: the canvas and the colours in use (`shared/map-adapter`) or finished measurements (`overlay-layers.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { MapCamera } from '@/shared/map-adapter/index.ts';
import type { MeasureKind } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import { lookOf } from './drawn-look.ts';
import type { Palette } from './paints.ts';
import { positionOf } from './features.ts';
import { ringOf } from './ring-features.ts';

/** The map that is painted over: where places are, and its colours. */
export interface LiveScene {
  readonly camera: MapCamera;
  readonly palette: Palette;
}

/** A place in CSS pixels of the map. */
export type Pixel = readonly [number, number];

export function pixelOf(camera: MapCamera, at: Geodetic): Pixel {
  const out = new Float64Array(2);
  camera.project(...positionOf(at), out);
  return [out[0] ?? 0, out[1] ?? 0];
}

/** The line through `places` as it lies on the ground; it breaks where it runs behind the camera. */
function trace(
  context: CanvasRenderingContext2D,
  camera: MapCamera,
  places: readonly Geodetic[],
): void {
  context.beginPath();
  let isDown = false;
  for (const pixel of camera.projectPath(places)) {
    if (pixel !== null && isDown) context.lineTo(...pixel);
    else if (pixel !== null) context.moveTo(...pixel);
    isDown = pixel !== null;
  }
}

function dot(
  context: CanvasRenderingContext2D,
  [x, y]: Pixel,
  { fill, edge, radius = 5 }: { fill: string; edge: string; radius?: number },
): void {
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fillStyle = fill;
  context.fill();
  context.lineWidth = 1.5;
  context.strokeStyle = edge;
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
  { camera, palette }: LiveScene,
  { kind, points, course = points, radiiM }: LiveDrawing,
): void {
  const { lightsEdge: edge } = palette;
  const pixels = points.map((at) => pixelOf(camera, at));
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  const [centre] = points;
  if (kind === 'rings' && centre !== undefined) {
    context.setLineDash([8, 6]);
    context.lineWidth = 2;
    context.strokeStyle = palette.ring;
    for (const radiusM of radiiM) {
      const ring = ringOf(centre, radiusM).map(([lonDeg, latDeg]) => ({ lonDeg, latDeg }));
      trace(context, camera, ring);
      context.stroke();
    }
    context.setLineDash([]);
    for (const pixel of pixels) dot(context, pixel, { fill: palette.ring, edge });
  } else {
    const isArea = kind === 'area' && points.length >= 3;
    trace(context, camera, isArea ? [...points, ...points.slice(0, 1)] : course);
    if (isArea) {
      context.globalAlpha = 0.18;
      context.fillStyle = palette.plain;
      context.fill();
      context.globalAlpha = 1;
    }
    context.lineWidth = 4.5;
    context.strokeStyle = edge;
    context.stroke();
    context.setLineDash([6, 4]);
    context.lineWidth = 2;
    context.strokeStyle = palette.plain;
    context.stroke();
    context.setLineDash([]);
    for (const pixel of pixels) dot(context, pixel, { fill: palette.plain, edge });
  }
  context.restore();
}

/** A drawing with a look of its own while it is drawn: its line and its fill as they will be. */
export function paintPreview(
  context: CanvasRenderingContext2D,
  { camera, palette }: LiveScene,
  drawing: Pick<Measurement, 'look' | 'paint' | 'labelStyle'>,
  { edges, lines, points }: PreviewShape,
): void {
  const { stroke, fill } = lookOf(drawing, palette);
  const { look } = drawing;
  const { widthPx } = look;
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  for (const edge of fill === null ? [] : edges) {
    trace(context, camera, edge);
    context.globalAlpha = look.strengthPct / 100;
    context.fillStyle = stroke.color;
    context.fill();
    context.globalAlpha = 1;
  }
  const dash = stroke.dash.map((part) => part * widthPx);
  for (const line of lines) {
    trace(context, camera, line);
    context.setLineDash([]);
    context.lineWidth = widthPx + 2;
    context.strokeStyle = stroke.edge;
    context.stroke();
    context.lineCap = look.line === 'dotted' || dash.length === 0 ? 'round' : 'butt';
    context.setLineDash(dash);
    context.lineWidth = widthPx;
    context.strokeStyle = stroke.color;
    context.stroke();
    context.lineCap = 'round';
  }
  context.setLineDash([]);
  for (const at of points)
    dot(context, pixelOf(camera, at), { fill: palette.chosen, edge: palette.lightsEdge });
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
export function paintCross(
  context: CanvasRenderingContext2D,
  { palette }: LiveScene,
  [x, y]: Pixel,
): void {
  context.save();
  context.beginPath();
  context.moveTo(x - 12, y);
  context.lineTo(x + 12, y);
  context.moveTo(x, y - 12);
  context.lineTo(x, y + 12);
  context.lineWidth = 4;
  context.strokeStyle = palette.halo;
  context.stroke();
  context.lineWidth = 2;
  context.strokeStyle = palette.ink;
  context.stroke();
  context.restore();
}

/** A ring round the point that the next one joins, before it is let go. */
export function paintJoin(
  context: CanvasRenderingContext2D,
  { palette }: LiveScene,
  [x, y]: Pixel,
): void {
  context.save();
  context.beginPath();
  context.arc(x, y, 12, 0, 2 * Math.PI);
  context.lineWidth = 7;
  context.strokeStyle = palette.halo;
  context.stroke();
  context.lineWidth = 3;
  context.strokeStyle = palette.chosen;
  context.stroke();
  context.restore();
}

/** The handles of bent legs: light with a blue edge, so that none is taken for a point. */
export function paintHandles(
  context: CanvasRenderingContext2D,
  { camera, palette }: LiveScene,
  places: readonly Geodetic[],
): void {
  context.save();
  for (const at of places) {
    const [x, y] = pixelOf(camera, at);
    context.beginPath();
    context.arc(x, y, 8, 0, 2 * Math.PI);
    context.fillStyle = palette.halo;
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = palette.chosen;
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

/** Lights up a drawing: a solid line in a border, which no other line on the map has. */
export function paintHighlight(
  context: CanvasRenderingContext2D,
  { camera, palette }: LiveScene,
  { outlines, points, chosen, isStrong }: Highlight,
): void {
  const { lightsEdge: edge } = palette;
  const [border, line, radius] = isStrong ? [12, 6, 8] : [7, 3, 6];
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  for (const [width, ink] of [
    [border, palette.halo],
    [line, palette.chosen],
  ] as const) {
    context.lineWidth = width;
    context.strokeStyle = ink;
    for (const outline of outlines) {
      trace(context, camera, outline);
      context.stroke();
    }
  }
  for (const at of points) dot(context, pixelOf(camera, at), { fill: palette.plain, edge, radius });
  if (chosen !== null)
    dot(context, pixelOf(camera, chosen), { fill: palette.chosen, edge, radius: 10 });
  context.restore();
}

/** A leg that is typed as numbers, before it is added, with its bearing and length beside its middle. */
export function paintTyped(
  context: CanvasRenderingContext2D,
  { camera, palette }: LiveScene,
  { a, b }: { readonly a: Geodetic; readonly b: Geodetic },
  text: string,
): void {
  paintDrawing(context, { camera, palette }, { kind: 'distance', points: [a, b], radiiM: [] });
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
  context.strokeStyle = palette.halo;
  context.fillStyle = palette.ink;
  const at = [x + (isFalling ? -10 : 10), y + 8] as const;
  context.strokeText(text, ...at);
  context.fillText(text, ...at);
  context.restore();
}
