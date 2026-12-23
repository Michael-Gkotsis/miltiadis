/**
 * The MGRS grid on the map: two overlays of the group `mgrs-grid`, drawn again as the view moves
 * (M1 plan 4.8, 5.2).
 *
 * @remarks
 * Owns: the system whose grid is drawn, when the lines are built again and the look of lines and
 * labels.
 * Does not own: the lines (`@miltiadis/domain`), the places of the labels (`../lib/grid-features.ts`)
 * or whether the group is shown (`features/toggle-layers`).
 * Runs in: Electron renderer. `ui/map-canvas.tsx` loads it with a dynamic import, so that the
 * projections stay out of the entry chunk.
 *
 * The lines are built only as a movement ends, over the view padded by half its size on each side,
 * and only when the view has left what was built or the spacing for it changed. The labels, which
 * follow the edges of the view, are placed at the end of every movement.
 */
import {
  gridSpacingM,
  referenceGridLines,
  type GridView,
  type MgrsGridBuffers,
  type ReferenceSystemId,
} from '@miltiadis/domain';
import type { MapAdapter, OverlayLayerSpec, ViewState } from '@/shared/map-adapter/index.ts';
import { COLORS, TYPE } from '@/shared/ui/index.ts';
import { labelFeatures, lineFeatures } from '../lib/grid-features.ts';

/** The system whose grid is drawn until another is set (M01-T39). */
const GRID_SYSTEM: ReferenceSystemId = 'wgs84-mgrs';

/** The colours of the map are the same in every theme. */
const { 'map-grid': INK, 'map-halo': HALO } = COLORS.dark;

/** Thin and faint, so that the ground and its names read through; every tenth line heavier. */
const LINES: readonly OverlayLayerSpec[] = [
  {
    id: 'mgrs-grid-line',
    type: 'line',
    paint: {
      'line-color': INK,
      'line-width': ['case', ['get', 'major'], 1.5, 0.8],
      'line-opacity': ['case', ['get', 'major'], 0.65, 0.35],
    },
  },
];

const LABELS: readonly OverlayLayerSpec[] = [
  {
    id: 'mgrs-grid-label',
    type: 'symbol',
    layout: {
      'text-field': ['get', 'text'],
      'text-size': ['match', ['get', 'kind'], 'minor', TYPE.micro.sizePx, TYPE.title.sizePx],
      // A square's name runs from its place into its square.
      'text-anchor': ['match', ['get', 'kind'], 'square', 'bottom-left', 'center'],
      // They are spaced already, and a name of a place is not dropped for one of them.
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: { 'text-color': INK, 'text-halo-color': HALO, 'text-halo-width': 2 },
  },
];

/** A view grown by half its size on each side, within the latitudes of the map. */
function padded({ west, south, east, north }: ViewState): GridView {
  const [dx, dy] = [(east - west) / 2, (north - south) / 2];
  return {
    west: west - dx,
    south: Math.max(south - dy, -85),
    east: east + dx,
    north: Math.min(north + dy, 85),
  };
}

const covers = (outer: GridView, inner: GridView): boolean =>
  outer.west <= inner.west &&
  outer.south <= inner.south &&
  outer.east >= inner.east &&
  outer.north >= inner.north;

export interface GridController {
  /** Draws the grid of another system. */
  setSystem(system: ReferenceSystemId): void;
  stop(): void;
}

/** Keeps the grid on `map`, whose size on the screen is that of `surface`. */
export function followGrid(
  map: Pick<MapAdapter, 'camera' | 'createGeoJsonOverlay' | 'onMoveEnd'>,
  surface: { readonly clientWidth: number; readonly clientHeight: number },
): GridController {
  let system = GRID_SYSTEM;
  const lines = map.createGeoJsonOverlay('mgrs-grid-lines', 'mgrs-grid', LINES);
  const labels = map.createGeoJsonOverlay('mgrs-grid-labels', 'mgrs-grid', LABELS);
  const grid: MgrsGridBuffers = {
    coords: new Float64Array(0),
    lineStart: new Uint32Array(0),
    labels: [],
  };
  let built: { readonly view: GridView; readonly spacingM: number } | null = null;

  const draw = (view: ViewState): void => {
    const around = padded(view);
    const isKept =
      built !== null &&
      covers(built.view, view) &&
      gridSpacingM(around, view.zoom) === built.spacingM;
    if (!isKept) {
      const counts = referenceGridLines(system, around, view.zoom, grid);
      built = { view: around, spacingM: counts.levelM };
      lines.setData(lineFeatures(grid, counts.lines, counts.levelM));
    }
    const screen = {
      width: surface.clientWidth,
      height: surface.clientHeight,
      metresPerPixel: view.metresPerPixel,
      camera: map.camera,
    };
    labels.setData(labelFeatures(system, grid, built?.spacingM ?? 0, screen));
  };

  const stopMoves = map.onMoveEnd(draw);
  draw(map.camera.view());
  return {
    setSystem(next) {
      system = next;
      built = null;
      draw(map.camera.view());
    },
    stop() {
      stopMoves();
      lines.remove();
      labels.remove();
    },
  };
}
