/**
 * The picture of a sheet that is being placed, as tiles (M15-T07).
 *
 * @remarks
 * Owns: which tiles show a part of the sheet at a scale.
 * Does not own: the tiles (main) or their addresses (`shared/api`).
 * Runs in: Electron renderer, without the DOM.
 */
import { SHEET_VIEW_TILE_PX, sheetTileUrl, type PreparedSheet } from '@/shared/api/index.ts';

/** A tile and the square of the sheet that it shows; at the edges the square reaches beyond the sheet. */
export interface ViewTile {
  readonly url: string;
  /** UNITS: pixels of the sheet. */
  readonly x: number;
  readonly y: number;
  readonly sizePx: number;
}

/** UNITS: pixels of the sheet. */
export interface SheetArea {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** The tiles of `zoom` that show `area`. */
export function tilesOver(
  { view, lastZoom, widthPx, heightPx }: PreparedSheet,
  zoom: number,
  area: SheetArea,
): readonly ViewTile[] {
  const sizePx = SHEET_VIEW_TILE_PX * 2 ** (lastZoom - zoom);
  const from = (edge: number): number => Math.max(0, Math.floor(edge / sizePx));
  const to = (edge: number, side: number): number => Math.ceil(Math.min(edge, side) / sizePx);
  const tiles: ViewTile[] = [];
  for (let row = from(area.top); row < to(area.bottom, heightPx); row += 1) {
    for (let column = from(area.left); column < to(area.right, widthPx); column += 1) {
      tiles.push({
        url: sheetTileUrl(view, zoom, column, row),
        x: column * sizePx,
        y: row * sizePx,
        sizePx,
      });
    }
  }
  return tiles;
}

/** The zoom whose tiles have at least the dots of a screen that shows a sheet pixel `scale` dots wide. */
export const zoomFor = ({ lastZoom }: PreparedSheet, scale: number): number =>
  Math.min(lastZoom, Math.max(0, Math.ceil(lastZoom + Math.log2(scale))));

/** The tiles of the whole sheet, not many: for laying it over the map. */
export function wholeSheet(sheet: PreparedSheet): readonly ViewTile[] {
  const { widthPx, heightPx, lastZoom } = sheet;
  const across = Math.max(widthPx, heightPx) / SHEET_VIEW_TILE_PX;
  const zoom = Math.min(
    lastZoom,
    Math.max(0, lastZoom - Math.ceil(Math.log2(across / MOST_ACROSS))),
  );
  return tilesOver(sheet, zoom, { left: 0, top: 0, right: widthPx, bottom: heightPx });
}
/** So many tiles along the longer side are as sharp as the window beside it is wide. */
const MOST_ACROSS = 4;
