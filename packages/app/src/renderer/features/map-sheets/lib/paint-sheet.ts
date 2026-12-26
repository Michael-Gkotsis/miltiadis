/**
 * The sheet that is being placed, painted over the map with its points (M15-T07).
 *
 * @remarks
 * Owns: `sheetGround`, which finds the ground under a place of the sheet, and `paintSheet`.
 * Does not own: the canvas and when it is painted (`shared/map-adapter`), the fit or the tiles.
 * Runs in: Electron renderer.
 *
 * The map is flat here and a tile covers little of it, so a tile is laid down as a parallelogram.
 */
import { GeoStatus, geodeticFromGrid } from '@miltiadis/domain';
import type { Place } from '@miltiadis/domain/georef';
import type { PreparedSheet } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { cornersOf, groundPlace } from './sheet-layer.ts';
import {
  gridOf,
  valueOf,
  type GridChoice,
  type Judgement,
  type SheetPoint,
} from './sheet-points.ts';
import type { ViewTile } from './view-tiles.ts';

type Camera = MapAdapter['camera'];
/** The ground, longitude and latitude, under a place of the sheet; null where there is none. */
export type GroundOf = (at: Place) => Place | null;

/** Where the points, or the file itself, put the sheet; null while nothing does. */
export function sheetGround(
  { own, widthPx, heightPx }: PreparedSheet,
  { placement }: Judgement,
  isByFile: boolean,
  isSouth: boolean,
): GroundOf | null {
  if (!isByFile) {
    return placement && ((at) => groundPlace(placement, at, isSouth));
  }
  if (own?.by !== 'file') return null;
  const [a, b, c, d] = own.corners;
  if (!a || !b || !c || !d) return null;
  return ([x, y]) => {
    const [u, v] = [x / widthPx, y / heightPx];
    const mix = (i: 0 | 1): number =>
      (1 - v) * ((1 - u) * a[i] + u * b[i]) + v * ((1 - u) * d[i] + u * c[i]);
    return [mix(0), mix(1)];
  };
}

/** Where a point was said to be, longitude and latitude. */
export function saidGround(point: SheetPoint, choice: GridChoice, isSouth: boolean): Place | null {
  if (point.said.by === 'map') return point.said.place;
  const grid = gridOf(choice);
  const value = valueOf(point, grid);
  if (value === null) return null;
  const out = new Float64Array(2);
  if (geodeticFromGrid(grid, value[0], value[1], out, isSouth) !== GeoStatus.Ok) return null;
  return [out[1] ?? 0, out[0] ?? 0];
}

/** A tile with its picture and the ground under three of its corners. */
interface LaidTile {
  readonly image: HTMLImageElement;
  readonly sizePx: number;
  readonly corners: readonly [Place, Place, Place];
}

/** What stands on the map while a sheet is placed. */
export interface PaintedSheet {
  readonly tiles: readonly LaidTile[];
  /** The edge of what is kept, on the ground. */
  readonly outline: readonly Place[];
  /** From 0 to 1. */
  readonly strength: number;
  readonly isWhiteClear: boolean;
  readonly points: readonly {
    readonly id: number;
    readonly ground: Place;
    readonly isOdd: boolean;
  }[];
}

/** `tiles` on the ground; those that are not loaded yet are left out. */
export function laidTiles(
  tiles: readonly ViewTile[],
  images: ReadonlyMap<string, HTMLImageElement>,
  groundOf: GroundOf,
): readonly LaidTile[] {
  return tiles.flatMap(({ url, x, y, sizePx }) => {
    const image = images.get(url);
    const [a, b, d] = [groundOf([x, y]), groundOf([x + sizePx, y]), groundOf([x, y + sizePx])];
    if (image?.complete !== true || image.naturalWidth === 0 || !a || !b || !d) return [];
    return [{ image, sizePx, corners: [a, b, d] as const }];
  });
}

/** The edge of the sheet, or of what its margin keeps, on the ground. */
export const outlineOn = (
  { widthPx, heightPx }: PreparedSheet,
  margin: readonly Place[] | null,
  groundOf: GroundOf,
): readonly Place[] =>
  (margin ?? cornersOf(widthPx, heightPx)).flatMap((corner) => {
    const ground = groundOf(corner);
    return ground === null ? [] : [ground];
  });

/** UNITS: CSS pixels. */
const RING_PX = 7;
const DISC_PX = 13;
const DISC_AWAY_PX = 17;
const LINE_PX = 2;

/** The colours of the tokens as the page has them now. */
const color = (name: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name);

function paintPoints(
  ctx: CanvasRenderingContext2D,
  points: PaintedSheet['points'],
  px: (ground: Place) => Place,
): void {
  const [accent, ink, odd, oddInk] = [
    color('--accent'),
    color('--on-accent'),
    color('--map-hostile'),
    color('--map-halo'),
  ];
  ctx.lineWidth = LINE_PX;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${String(DISC_PX - 1)}px Inter`;
  for (const { id, ground, isOdd } of points) {
    const [x, y] = px(ground);
    ctx.beginPath();
    ctx.arc(x, y, RING_PX, 0, 2 * Math.PI);
    ctx.strokeStyle = odd;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + DISC_AWAY_PX, y - DISC_AWAY_PX, DISC_PX, 0, 2 * Math.PI);
    ctx.fillStyle = isOdd ? odd : accent;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.fillStyle = isOdd ? oddInk : ink;
    ctx.fillText(String(id), x + DISC_AWAY_PX, y - DISC_AWAY_PX);
  }
}

export function paintSheet(
  ctx: CanvasRenderingContext2D,
  camera: Pick<Camera, 'project'>,
  { tiles, outline, strength, isWhiteClear, points }: PaintedSheet,
): void {
  const out = new Float64Array(2);
  const px = ([lon, lat]: Place): Place => {
    camera.project(lon, lat, out);
    return [out[0] ?? 0, out[1] ?? 0];
  };
  const edge = new Path2D();
  outline.forEach((ground, i) => {
    const [x, y] = px(ground);
    if (i === 0) edge.moveTo(x, y);
    else edge.lineTo(x, y);
  });
  edge.closePath();
  if (outline.length > 2) {
    ctx.save();
    ctx.clip(edge);
    ctx.globalAlpha = strength;
    if (isWhiteClear) ctx.globalCompositeOperation = 'multiply';
    for (const { image, corners } of tiles) {
      const [a, b, d] = [px(corners[0]), px(corners[1]), px(corners[2])];
      const side = image.naturalWidth;
      ctx.save();
      ctx.transform(
        ...([(b[0] - a[0]) / side, (b[1] - a[1]) / side] as const),
        ...([(d[0] - a[0]) / side, (d[1] - a[1]) / side] as const),
        ...a,
      );
      ctx.drawImage(image, 0, 0);
      ctx.restore();
    }
    ctx.restore();
    ctx.strokeStyle = color('--map-friendly');
    ctx.lineWidth = LINE_PX;
    ctx.stroke(edge);
  }
  paintPoints(ctx, points, px);
}
