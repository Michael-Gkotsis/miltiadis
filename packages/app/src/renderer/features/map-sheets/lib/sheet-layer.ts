/**
 * A map sheet as the map draws it (M15-T08).
 *
 * @remarks
 * Owns: `sheetLayer`, with the outline of the sheet on the ground.
 * Does not own: the fit (`@miltiadis/domain/georef`) or drawing (`shared/map-adapter`).
 * Runs in: Electron renderer, without the DOM.
 */
import { GeoStatus, geodeticFromGrid, type MapSheet } from '@miltiadis/domain';
import { placeSheet, type Place, type SheetPlacement } from '@miltiadis/domain/georef';
import type { OpenPack } from '@/entities/terrain-pack/index.ts';
import type { MapSheetLayer } from '@/shared/map-adapter/index.ts';
import type { SheetRow } from './sheet-rows.ts';

type LonLat = readonly [number, number];
type Bounds = MapSheetLayer['bounds'];

const E7 = 10_000_000;
/** Places along an edge of a bent sheet, whose edges are no straight lines on the ground. */
const BENT_STEPS = 8;

/** The WGS 84 place of a place on a sheet, longitude first; null for one outside its grid. */
export function groundPlace(
  { fit, grid, isSouth: ownSide }: Pick<SheetPlacement, 'fit' | 'grid' | 'isSouth'>,
  place: Place,
  isSouth: boolean,
): LonLat | null {
  const out = new Float64Array(2);
  const [e, n] = fit.toGrid(place);
  if (geodeticFromGrid(grid, e, n, out, ownSide ?? isSouth) !== GeoStatus.Ok) return null;
  const [lat = 0, lon = 0] = out;
  return [lon, lat];
}

/** The corners of a sheet of this size, from the upper left one round. */
export const cornersOf = (width: number, height: number): readonly Place[] => [
  [0, 0],
  [width, 0],
  [width, height],
  [0, height],
];

/** `corners` with places between them where the sheet is bent. */
function along(corners: readonly Place[], steps: number): readonly Place[] {
  return corners.flatMap(([x, y], i) => {
    const [toX, toY] = corners[(i + 1) % corners.length] ?? [x, y];
    return Array.from({ length: steps }, (_, step): Place => {
      const share = step / steps;
      return [x + share * (toX - x), y + share * (toY - y)];
    });
  });
}

function outlineOf(
  { file, margin, placed }: MapSheet,
  bounds: Bounds,
  isSouth: boolean,
): readonly LonLat[] {
  const [west, south, east, north] = bounds;
  const box: readonly LonLat[] = [
    [west, north],
    [east, north],
    [east, south],
    [west, south],
  ];
  if (placed.by === 'file') return box;
  const found = placeSheet(placed);
  if (!found.ok) return box;
  const corners =
    margin?.map(({ xMilli, yMilli }): Place => [xMilli / 1000, yMilli / 1000]) ??
    cornersOf(file.widthPx, file.heightPx);
  const steps = found.value.fit.model === 'poly2' ? BENT_STEPS : 1;
  const places = along(corners, steps).map((place) => groundPlace(found.value, place, isSouth));
  return places.every((place) => place !== null) ? places : box;
}

type Fixed = Omit<MapSheetLayer, 'mountId' | 'strength' | 'hidesMap'>;
/** What does not change with the strength, since a slider asks many times a second. */
const known = new WeakMap<MapSheet, Fixed>();

function fixedOf(sheet: MapSheet, isSouth: boolean): Fixed {
  const before = known.get(sheet);
  if (before !== undefined) return before;
  const { sheetId, picture } = sheet;
  const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = picture.extentE7;
  const bounds: Bounds = [minLonE7 / E7, minLatE7 / E7, maxLonE7 / E7, maxLatE7 / E7];
  const fixed: Fixed = {
    // A sheet that was placed anew keeps its number and has other tiles.
    key: `${sheetId}-${picture.sha256.slice(0, 8)}`,
    path: `sheets/${sheetId}/sheet.pmtiles`,
    minZoom: picture.minZoom,
    maxZoom: picture.maxZoom,
    bounds,
    outline: outlineOf(sheet, bounds, isSouth),
  };
  known.set(sheet, fixed);
  return fixed;
}

/** The sheet of `row` for the map, where `open` is the open pack; null for one that is missing. */
export function sheetLayer(
  { sheet, shown, beside }: SheetRow,
  open: OpenPack,
): MapSheetLayer | null {
  if (sheet === null) return null;
  const { mountId, manifest } = beside ?? open;
  const fixed = fixedOf(sheet, manifest.frame.hemisphere === 'S');
  return {
    ...fixed,
    // Two packs can have the same sheet under the same number.
    key: `${fixed.key}-${mountId}`,
    mountId,
    strength: shown.strengthPct / 100,
    hidesMap: shown.hidesMap && !sheet.isWhiteClear,
  };
}
