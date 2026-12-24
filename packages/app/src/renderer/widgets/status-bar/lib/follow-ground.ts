/**
 * Height and slope of the ground at a place that moves (M2 plan 8).
 *
 * @remarks
 * Owns: asking the terrain service for the newest place, one question at a time, and the one slope tile
 * that is kept.
 * Does not own: which place (`../ui/ground-readout.tsx`), words, or working heights and slopes out.
 * Runs in: Electron renderer.
 */
import {
  GeoStatus,
  gridMmFromGeodetic,
  SLOPE_BAND_EDGES_V1,
  type Geodetic,
} from '@miltiadis/domain';
import type { TerrainClient } from '@/shared/worker-client/index.ts';

/** What is known of the ground at a place; null where it is not known. */
export interface Ground {
  readonly heightMm: number | null;
  /** Class of the slope, 0 to 15. */
  readonly band: number | null;
}

const UNKNOWN: Ground = { heightMm: null, band: null };
/** Cells on a side of a slope tile, row 0 in the south. */
const TILE_CELLS = 512;
/** Edges of the classes in whole degrees. */
const EDGES_DEG = SLOPE_BAND_EDGES_V1.map((edge) =>
  Math.round((Math.atan(edge / 1000) * 180) / Math.PI),
);

/** The edges of a class of slope in degrees; the lowest has no lower edge and the highest no upper one. */
export const bandDegrees = (
  band: number,
): { readonly from: number | undefined; readonly to: number | undefined } => ({
  from: EDGES_DEG[band - 1],
  to: EDGES_DEG[band],
});

/** Returns what to call with each new place; `show` hears of the ground there, soon after. */
export function followGround(
  terrain: Pick<TerrainClient, 'store' | 'heightsAt' | 'slopeTiles'>,
  show: (ground: Ground) => void,
): (place: Geodetic) => void {
  const mm = new Int32Array(2);
  let next: Geodetic | null = null;
  let isAsking = false;
  let tile: { readonly key: string; readonly bands: Uint8Array } | undefined;

  const groundAt = async ({ latDeg, lonDeg }: Geodetic): Promise<Ground> => {
    const state = terrain.store.getState();
    if (state.status !== 'ready') return UNKNOWN;
    if (gridMmFromGeodetic(state.frame, latDeg, lonDeg, mm) !== GeoStatus.Ok) return UNKNOWN;
    const [xMm = 0, yMm = 0] = mm;
    const heights = await terrain.heightsAt([{ xMm, yMm }]);
    if (!heights.ok) return UNKNOWN;
    const { level, cellMm, groundMm } = heights.value;
    const heightMm = groundMm[0] ?? null;
    if (heightMm === null) return UNKNOWN;
    const [x, y] = [Math.floor(xMm / cellMm), Math.floor(yMm / cellMm)];
    const [col, row] = [Math.floor(x / TILE_CELLS), Math.floor(y / TILE_CELLS)];
    const key = [state.manifest.contentHash, level, col, row].join('/');
    if (tile?.key !== key) {
      const tiles = await terrain.slopeTiles([{ level, col, row }]);
      const bands = tiles.ok ? tiles.value[0] : undefined;
      if (bands === undefined) return { heightMm, band: null };
      tile = { key, bands };
    }
    const band = tile.bands[(y % TILE_CELLS) * TILE_CELLS + (x % TILE_CELLS)] ?? 255;
    return { heightMm, band: band > SLOPE_BAND_EDGES_V1.length ? null : band };
  };

  const run = async (): Promise<void> => {
    if (isAsking) return;
    isAsking = true;
    while (next !== null) {
      const place = next;
      next = null;
      show(await groundAt(place));
    }
    isAsking = false;
  };
  return (place) => {
    next = place;
    void run();
  };
}
