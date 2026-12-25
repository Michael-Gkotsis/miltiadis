/**
 * Stands the ground of the 3D map on the heights that were added to the open pack (M2 plan T42).
 *
 * @remarks
 * Owns: giving the map the areas of the added heights and the way to ask for them, at each change.
 * Does not own: the heights (`shared/worker-client`), adding them (`features/new-pack`) or the tiles of the
 * ground (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
import {
  geodeticFromGridMm,
  GeoStatus,
  gridMmFromGeodetic,
  type PackFrame,
  type TerrainPatch,
} from '@miltiadis/domain';
import type { GroundHeights, MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';

type Ready = Extract<ReturnType<TerrainClient['store']['getState']>, { status: 'ready' }>;

/** The sides of a rectangle of the grid in millimetres: from and to, to the east and to the north. */
const sidesOf = ({ footprint: { col0, row0, cols, rows } }: TerrainPatch, cellMm: number) =>
  [col0 * cellMm, (col0 + cols) * cellMm, row0 * cellMm, (row0 + rows) * cellMm] as const;

/** The box in degrees round a rectangle of the grid, whose sides are a little bent on the map. */
function boxOf(
  frame: PackFrame,
  [x0, x1, y0, y1]: ReturnType<typeof sidesOf>,
): [number, number, number, number] {
  const out = new Float64Array(2);
  const [lons, lats]: [number[], number[]] = [[], []];
  for (const u of [0, 0.5, 1]) {
    for (const v of [0, 0.5, 1]) {
      const [x, y] = [Math.round(x0 + (x1 - x0) * u), Math.round(y0 + (y1 - y0) * v)];
      if (geodeticFromGridMm(frame, x, y, out) !== GeoStatus.Ok) continue;
      lats.push(out[0] ?? 0);
      lons.push(out[1] ?? 0);
    }
  }
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}

function groundOf(
  { frame, manifest, patches }: Ready,
  terrain: Pick<TerrainClient, 'heightsAt'>,
): GroundHeights | null {
  const cellMm = manifest.analysisGrid?.frame.cellMm ?? 0;
  const sides = patches.map((patch) => sidesOf(patch, cellMm));
  if (sides.length === 0) return null;
  const levels = patches.flatMap(({ layers }) => layers.map(({ nativeLevel }) => nativeLevel));
  return {
    areas: sides.map((of) => boxOf(frame, of)),
    cellM: (cellMm * 2 ** Math.min(...levels)) / 1000,
    async heightsAt(lonLat) {
      const heights = new Float64Array(lonLat.length / 2).fill(Number.NaN);
      const mm = new Int32Array(2);
      const [points, places]: [{ xMm: number; yMm: number }[], number[]] = [[], []];
      for (const i of heights.keys()) {
        const [lon = 0, lat = 0] = [lonLat[i * 2], lonLat[i * 2 + 1]];
        if (gridMmFromGeodetic(frame, lat, lon, mm) !== GeoStatus.Ok) continue;
        const [xMm = 0, yMm = 0] = mm;
        if (!sides.some(([x0, x1, y0, y1]) => xMm >= x0 && xMm < x1 && yMm >= y0 && yMm < y1))
          continue;
        points.push({ xMm, yMm });
        places.push(i);
      }
      if (points.length === 0) return heights;
      const answer = await terrain.heightsAt(points, { class: 'background' });
      if (!answer.ok) return null;
      for (const [at, place] of places.entries()) {
        const height = answer.value.groundMm[at] ?? null;
        if (height !== null) heights[place] = height / 1000;
      }
      return heights;
    },
  };
}

/** Follows the heights of the open pack for as long as the application runs. */
export function showHeights(
  map: MapAdapter,
  terrain: Pick<TerrainClient, 'store' | 'heightsAt'>,
): void {
  let shown: readonly TerrainPatch[] = [];
  const show = (state: ReturnType<TerrainClient['store']['getState']>): void => {
    // While the same pack is opened once more with other heights, its ground stays.
    if (state.status === 'opening') return;
    const patches = state.status === 'ready' ? state.patches : [];
    if (patches === shown || (patches.length === 0 && shown.length === 0)) return;
    shown = patches;
    map.relief.setHeights(state.status === 'ready' ? groundOf(state, terrain) : null);
  };
  terrain.store.subscribe(show);
  show(terrain.store.getState());
}
