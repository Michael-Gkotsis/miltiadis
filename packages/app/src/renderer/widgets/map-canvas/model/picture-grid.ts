/**
 * The grid for a picture or a frame of a video, which show another part of the map than the window (M2 plan 1.11, T104).
 *
 * @remarks
 * Owns: `gridForPicture`: the lines and labels of the grid for a frame at any view.
 * Does not own: the grid of the window or its look (`mgrs-grid-controller.ts`), or the picture
 * (`features/studio`).
 * Runs in: Electron renderer.
 */
import {
  referenceGridLines,
  type MgrsGridBuffers,
  type ReferenceSystemId,
} from '@miltiadis/domain';
import {
  flatCamera,
  metresPerPixelAt,
  type CameraPose,
  type OverlayData,
} from '@/shared/map-adapter/index.ts';
import { labelFeatures, lineFeatures } from '../lib/grid-features.ts';
import { GRID_LABELS, GRID_LINES } from './mgrs-grid-controller.ts';

/** No tool stands over a picture, only its credits at the foot. UNITS: CSS pixels. */
const INSET = { left: 30, top: 14, right: 30, bottom: 48 };
/** A tilted view looks over so many times the ground of the same view from above, along each side. */
const TILTED_WIDER = 5;
/** The scale of a picture, with the credits under it. */
const CORNER = { width: 200, height: 100 };

/**
 * The data of the overlays of the grid for the view at `pose` in a frame of `size`, by their ids. A tilted
 * view has the lines of the wider ground that it looks over, and no labels: they stand along the edges of a
 * view from straight above.
 */
export function gridForPicture(
  pose: CameraPose,
  size: { readonly width: number; readonly height: number },
  system: ReferenceSystemId,
): ReadonlyMap<string, OverlayData> {
  const isTilted = pose.pitchDeg !== 0;
  const wider = isTilted ? TILTED_WIDER : 1;
  const [width, height] = [size.width * wider, size.height * wider];
  const { zoom } = pose;
  const metresPerPixel = metresPerPixelAt(pose.center.latDeg, zoom);
  const camera = flatCamera(pose, { width, height });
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
    west: Math.min(...lons),
    east: Math.max(...lons),
    south: Math.max(Math.min(...lats), -85),
    north: Math.min(Math.max(...lats), 85),
  };
  const grid: MgrsGridBuffers = {
    coords: new Float64Array(0),
    lineStart: new Uint32Array(0),
    labels: [],
  };
  const { lines, levelM } = referenceGridLines(system, view, zoom, grid);
  const screen = { width, height, metresPerPixel, camera, inset: INSET, corner: CORNER };
  return new Map([
    [GRID_LINES, lineFeatures(grid, lines, levelM)],
    [
      GRID_LABELS,
      isTilted
        ? { type: 'FeatureCollection', features: [] }
        : labelFeatures(system, grid, levelM, screen),
    ],
  ]);
}
