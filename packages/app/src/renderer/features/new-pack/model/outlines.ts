/**
 * Where the added heights lie, on the map (M2 plan 5: the seams are marked).
 *
 * @remarks
 * Owns: the outline of each rectangle of added heights, and the view that shows one.
 * Does not own: the overlay (`shared/map-adapter`) or what was added (`entities/terrain-pack`).
 * Runs in: Electron renderer.
 */
import type { PackFrame, TerrainPatch } from '@miltiadis/domain';
import { gridRing } from '@/entities/terrain-pack/index.ts';
import type {
  MapAdapter,
  MapPalette,
  OverlayData,
  OverlayLayerSpec,
} from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';

export const outlineLayers = (color: MapPalette): readonly OverlayLayerSpec[] => [
  {
    id: 'added-heights-edge',
    type: 'line',
    paint: { 'line-color': color['map-halo'], 'line-width': 4, 'line-opacity': 0.7 },
  },
  {
    id: 'added-heights',
    type: 'line',
    paint: {
      'line-color': color['map-planning-ink'],
      'line-width': 1.5,
      'line-dasharray': [5, 3],
    },
  },
];

/** The corners and sides of a rectangle of added heights, once round. */
const ringOf = (
  frame: PackFrame,
  cellMm: number,
  { footprint: { col0, row0, cols, rows } }: TerrainPatch,
) =>
  gridRing(frame, {
    ...{ westMm: col0 * cellMm, eastMm: (col0 + cols) * cellMm },
    ...{ southMm: row0 * cellMm, northMm: (row0 + rows) * cellMm },
  });

type Terrain = ReturnType<TerrainClient['store']['getState']>;

const ringsOf = (terrain: Terrain): Map<string, ReturnType<typeof ringOf>> => {
  if (terrain.status !== 'ready') return new Map();
  const { frame, manifest, patches } = terrain;
  const cellMm = manifest.analysisGrid?.frame.cellMm ?? 0;
  return new Map(patches.map((patch) => [patch.patchId, ringOf(frame, cellMm, patch)]));
};

/** The outlines of everything that lies over the open pack. */
export function outlinesOf(terrain: Terrain): OverlayData {
  return {
    type: 'FeatureCollection',
    features: [...ringsOf(terrain).values()].map((coordinates) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates },
    })),
  };
}

/** Metres that the 512 pixels of a tile show at zoom 0 on the equator, for each pixel. */
const METRES_PER_PIXEL = 78_271.517;
/** The size on the screen that the longer side of the outline is given. */
const SHOWN_PX = 420;

/** Brings the added heights `patchId` into view. */
export function showOutline(map: MapAdapter, terrain: Terrain, patchId: string): void {
  const ring = ringsOf(terrain).get(patchId) ?? [];
  const [first] = ring;
  if (first === undefined) return;
  const lons = ring.map(([lon]) => lon);
  const lats = ring.map(([, lat]) => lat);
  const [west, east] = [Math.min(...lons), Math.max(...lons)];
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const latDeg = (south + north) / 2;
  const shrink = Math.cos((latDeg * Math.PI) / 180);
  const longestM = Math.max((east - west) * shrink, north - south) * 111_320;
  const zoom = Math.log2((METRES_PER_PIXEL * shrink * SHOWN_PX) / longestM);
  map.camera.flyTo({ latDeg, lonDeg: (west + east) / 2 }, zoom);
}
