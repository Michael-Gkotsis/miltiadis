/**
 * The key of a cached layer: a hash of everything that its cells depend on (M2 plan 3.8).
 *
 * @remarks
 * Owns: `layerKey` and `TERRAIN_MODEL_VERSION`.
 * Does not own: the digest of the tiles (`../service/tile-list.ts`); the cache (`memory-tier.ts`).
 * Runs in: every runtime.
 *
 * The target height and the margins are not in it, because the cells of a viewshed by rays do not depend on them.
 */
import { createSha256, toHex } from '@miltiadis/domain';

/** Raised when a kernel or a `TER-*` assumption changes what comes out. */
export const TERRAIN_MODEL_VERSION = 1;
/** "TLK1", little-endian. */
const MAGIC = 0x314b_4c54;
/** Changes of the terrain by drawings; none before M5. */
const OVERLAY_REVISION = 0;

/** The key of the layer that kernel `kernelId` makes from `fields` and the tiles of `tiles`. */
export function layerKey(kernelId: number, fields: readonly number[], tiles: Uint8Array): string {
  const head = [MAGIC, kernelId, TERRAIN_MODEL_VERSION, OVERLAY_REVISION, fields.length, ...fields];
  return toHex(
    createSha256()
      .update(new Uint8Array(Uint32Array.from(head, (n) => n >>> 0).buffer))
      .update(tiles)
      .digest(),
  );
}
