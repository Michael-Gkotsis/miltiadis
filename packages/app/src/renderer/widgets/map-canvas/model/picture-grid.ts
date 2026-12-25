/**
 * The grid for a picture that shows another part of the map than the window (M2 plan 1.11, T104).
 *
 * @remarks
 * Owns: `gridForPicture`: the lines and labels of the grid for a frame round the middle of the window.
 * Does not own: the grid of the window or its look (`mgrs-grid-controller.ts`), or the picture
 * (`features/studio`).
 * Runs in: Electron renderer.
 */
import {
  referenceGridLines,
  type MgrsGridBuffers,
  type ReferenceSystemId,
} from '@miltiadis/domain';
import type { MapAdapter, OverlayData } from '@/shared/map-adapter/index.ts';
import { labelFeatures, lineFeatures } from '../lib/grid-features.ts';
import { GRID_LABELS, GRID_LINES } from './mgrs-grid-controller.ts';

/** No tool stands over a picture, only its credits at the foot. UNITS: CSS pixels. */
const INSET = { left: 30, top: 14, right: 30, bottom: 48 };
/** The scale of a picture, with the credits under it. */
const CORNER = { width: 200, height: 100 };

/**
 * The data of the overlays of the grid, by their ids. A tilted view keeps the lines of the window, and has
 * no labels: they stand along the edges of a view from straight above.
 */
export function gridForPicture(
  map: Pick<MapAdapter, 'camera' | 'getBox'>,
  { width, height }: { readonly width: number; readonly height: number },
  system: ReferenceSystemId,
): ReadonlyMap<string, OverlayData> {
  const { zoom, metresPerPixel, pitchDeg } = map.camera.view();
  if (pitchDeg !== 0) {
    return new Map([[GRID_LABELS, { type: 'FeatureCollection', features: [] }]]);
  }
  const box = map.getBox();
  /** From the corner of the picture to that of the window. */
  const [left, top] = [(box.width - width) / 2, (box.height - height) / 2];
  const camera: Pick<MapAdapter['camera'], 'project' | 'unproject'> = {
    project(lonDeg, latDeg, out) {
      map.camera.project(lonDeg, latDeg, out);
      out[0] = (out[0] ?? 0) - left;
      out[1] = (out[1] ?? 0) - top;
    },
    unproject(xPx, yPx, out) {
      map.camera.unproject(xPx + left, yPx + top, out);
    },
  };
  const corner = new Float64Array(2);
  const [lons, lats]: [number[], number[]] = [[], []];
  for (const [x, y] of [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ] as const) {
    camera.unproject(x, y, corner);
    lons.push(corner[0] ?? 0);
    lats.push(corner[1] ?? 0);
  }
  const view = {
    ...{ west: Math.min(...lons), east: Math.max(...lons) },
    ...{ south: Math.max(Math.min(...lats), -85), north: Math.min(Math.max(...lats), 85) },
  };
  const grid: MgrsGridBuffers = {
    ...{ coords: new Float64Array(0), lineStart: new Uint32Array(0), labels: [] },
  };
  const { lines, levelM } = referenceGridLines(system, view, zoom, grid);
  const screen = { width, height, metresPerPixel, camera, inset: INSET, corner: CORNER };
  return new Map([
    [GRID_LINES, lineFeatures(grid, lines, levelM)],
    [GRID_LABELS, labelFeatures(system, grid, levelM, screen)],
  ]);
}
