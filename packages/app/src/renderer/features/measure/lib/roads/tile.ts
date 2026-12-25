/**
 * The road lines of one vector tile.
 *
 * @remarks
 * Owns: which features are roads, and their place in the world. Names and classes are passed over.
 * Does not own: reading the tile (`shared/lib/vector-tile.ts`), fetching it (`shared/map-adapter`) or
 * joining the lines (`graph.ts`).
 * Runs in: Electron renderer.
 */
import { FEATURE_TYPE, featuresOfTile, TILE_UNITS } from '@/shared/lib/index.ts';

export { TILE_UNITS };

/** A point in units of 1/4096 of a tile, counted from the corner of the world. */
export type Unit = readonly [x: number, y: number];

/** The lines of the layer `road` of the tile at `tileX`, `tileY`; they may run over its edges. */
export function roadsOfTile(bytes: Uint8Array, tileX: number, tileY: number): Unit[][] {
  const roads = featuresOfTile(bytes, ['road']).get('road') ?? [];
  return roads
    .filter(({ type }) => type === FEATURE_TYPE.line)
    .flatMap(({ paths }) =>
      paths.map((line) =>
        line.map(([x, y]): Unit => [tileX * TILE_UNITS + x, tileY * TILE_UNITS + y]),
      ),
    );
}
