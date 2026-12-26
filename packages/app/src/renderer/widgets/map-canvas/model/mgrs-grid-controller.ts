/**
 * The grid of the reference system on the map (MGRS, or the Greek Grid): two overlays of the group
 * `mgrs-grid`, drawn again as the view moves
 * (M1 plan 4.8, 5.2).
 *
 * @remarks
 * Owns: when the lines are built again, the look of lines and labels, and drawing the grid of the
 * chosen system as the setting changes.
 * Does not own: the lines (`@miltiadis/domain`), the places of the labels (`../lib/grid-features.ts`),
 * the setting (`shared/config`) or whether the group is shown (`features/toggle-layers`).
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
  type Settings,
} from '@miltiadis/domain';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type {
  MapAdapter,
  MapPalette,
  OverlayLayerSpec,
  ViewState,
} from '@/shared/map-adapter/index.ts';
import { TYPE } from '@/shared/ui/index.ts';
import { labelFeatures, lineFeatures } from '../lib/grid-features.ts';

/** The ids of its overlays. */
export const GRID_LINES = 'mgrs-grid-lines';
export const GRID_LABELS = 'mgrs-grid-labels';

/** Thin and faint, so that the ground and its names read through; every tenth line heavier. */
const lineLayers = (color: MapPalette): readonly OverlayLayerSpec[] => [
  {
    id: 'mgrs-grid-line',
    type: 'line',
    paint: {
      'line-color': color['map-grid'],
      'line-width': ['case', ['get', 'major'], 1.5, 0.8],
      'line-opacity': ['case', ['get', 'major'], 0.65, 0.35],
    },
  },
];

const labelLayers = (color: MapPalette): readonly OverlayLayerSpec[] => [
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
    paint: {
      'text-color': color['map-grid'],
      'text-halo-color': color['map-halo'],
      'text-halo-width': 2,
    },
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

type GridMap = Pick<
  MapAdapter,
  'camera' | 'createGeoJsonOverlay' | 'onMoveEnd' | 'relief' | 'frameBoxes' | 'onBasePack'
>;

/** The size of the map on the screen, as its element says it. */
interface Surface {
  readonly clientWidth: number;
  readonly clientHeight: number;
}

/** Keeps the grid of `first` on `map`, whose size on the screen is that of `surface`. */
export function followGrid(
  map: GridMap,
  surface: Surface,
  first: ReferenceSystemId = 'wgs84-mgrs',
): GridController {
  let system = first;
  const lines = map.createGeoJsonOverlay(GRID_LINES, 'mgrs-grid', lineLayers);
  const labels = map.createGeoJsonOverlay(GRID_LABELS, 'mgrs-grid', labelLayers);
  const grid: MgrsGridBuffers = {
    coords: new Float64Array(0),
    lineStart: new Uint32Array(0),
    labels: [],
  };
  // `askedM` is the spacing that the view asked for; a datum's area may leave none of it (`spacingM` 0).
  let built: {
    readonly view: GridView;
    readonly askedM: number;
    readonly spacingM: number;
  } | null = null;

  const draw = (view: ViewState): void => {
    const around = padded(view);
    const askedM = gridSpacingM(around, view.zoom);
    if (built === null || !covers(built.view, view) || built.askedM !== askedM) {
      const counts = referenceGridLines(system, around, view.zoom, grid);
      built = { view: around, askedM, spacingM: counts.levelM };
      lines.setData(lineFeatures(grid, counts.lines, counts.levelM));
    }
    const screen = {
      width: surface.clientWidth,
      height: surface.clientHeight,
      metresPerPixel: view.metresPerPixel,
      camera: map.camera,
    };
    const all = labelFeatures(system, grid, built.spacingM, screen);
    const boxes = map.relief.get() === null ? null : map.frameBoxes();
    // In 3D the edges of the view look past the packs, where the values would hang in the air.
    const isOn = ({ geometry }: (typeof all.features)[number]): boolean => {
      if (boxes === null || geometry.type !== 'Point') return true;
      const [lon, lat] = geometry.coordinates;
      return boxes.some(
        ([west, south, east, north]) => lon > west && lat > south && lon < east && lat < north,
      );
    };
    labels.setData({ ...all, features: all.features.filter(isOn) });
  };

  const stopMoves = map.onMoveEnd(draw);
  const stopPacks = map.onBasePack(() => {
    if (map.relief.get() !== null) draw(map.camera.view());
  });
  const stopRelief = map.relief.onChange(() => {
    draw(map.camera.view());
  });
  draw(map.camera.view());
  return {
    setSystem(next) {
      if (next === system) return;
      system = next;
      built = null;
      draw(map.camera.view());
    },
    stop() {
      stopMoves();
      stopPacks();
      stopRelief();
      lines.remove();
      labels.remove();
    },
  };
}

/** As `followGrid`, with the grid of the coordinate reference setting, as it is and as it changes. */
export function followChosenGrid(
  map: GridMap,
  surface: Surface,
  settings: Settings,
): Pick<GridController, 'stop'> {
  const { store } = mapSettingsOf(settings);
  const grid = followGrid(map, surface, store.getState().system);
  const stopSetting = store.subscribe(({ system }) => {
    grid.setSystem(system);
  });
  return {
    stop() {
      stopSetting();
      grid.stop();
    },
  };
}
