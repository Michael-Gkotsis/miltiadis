/**
 * Where the added heights lie, on the map (M2 plan 5: the seams are marked).
 *
 * @remarks
 * Owns: the outline of each rectangle of added heights, and the view that shows one.
 * Does not own: the overlay (`shared/map-adapter`) or what was added (`entities/terrain-pack`).
 * Runs in: Electron renderer.
 */
import {
  geodeticFromGridMm,
  GeoStatus,
  type PackFrame,
  type TerrainPatch,
} from '@miltiadis/domain';
import type { MapAdapter, OverlayData, OverlayLayerSpec } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { COLORS } from '@/shared/ui/index.ts';

const color = COLORS.dark;

export const OUTLINE_LAYERS: readonly OverlayLayerSpec[] = [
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

/** Points along each side: a straight side of the grid is bent on the map. */
const SIDE_STEPS = 8;

/** The corners and sides of a rectangle of added heights, once round. */
function ringOf(
  frame: PackFrame,
  cellMm: number,
  { footprint: { col0, row0, cols, rows } }: TerrainPatch,
): [number, number][] {
  const out = new Float64Array(2);
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    [0, 0],
  ] as const;
  const ring: [number, number][] = [];
  for (const [i, [x, y]] of corners.entries()) {
    const [nextX, nextY] = corners[i + 1] ?? [x, y];
    const steps = i === corners.length - 1 ? 1 : SIDE_STEPS;
    for (let step = 0; step < steps; step += 1) {
      const [u, v] = [x + ((nextX - x) * step) / steps, y + ((nextY - y) * step) / steps];
      const [xMm, yMm] = [
        Math.round((col0 + cols * u) * cellMm),
        Math.round((row0 + rows * v) * cellMm),
      ];
      if (geodeticFromGridMm(frame, xMm, yMm, out) === GeoStatus.Ok) {
        ring.push([out[1] ?? 0, out[0] ?? 0]);
      }
    }
  }
  return ring;
}

type Terrain = ReturnType<TerrainClient['store']['getState']>;

const ringsOf = (terrain: Terrain): Map<string, [number, number][]> => {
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
