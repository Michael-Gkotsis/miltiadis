/**
 * The bytes of tiles that are read before the map asks for them (M2 plan 1.6, T30).
 *
 * @remarks
 * Owns: the bytes under a limit, the oldest given up first, until the map takes them.
 * Does not own: which tiles are read ahead (`read-ahead.ts`) or how (`protocol.ts`).
 * Runs in: Electron renderer.
 *
 * A tile leaves the shelf when it is taken: from then on the map has it, and nothing is held twice.
 */

/**
 * A tile as its archive gave it or, on the edge of a pack, put together: then its pixels are a picture that
 * is decoded. `null` for one that no archive holds.
 */
export type TileBytes = ArrayBuffer | ImageBitmap | null;

/** What a tile takes in memory. UNITS: a pixel has four bytes. */
const bytesOf = (tile: TileBytes | undefined): number => {
  if (tile === undefined || tile === null) return 0;
  return 'byteLength' in tile ? tile.byteLength : 4 * tile.width * tile.height;
};

export interface TileShelf {
  /** Reads a tile and keeps it; nothing when it is there or on its way. A read that fails leaves nothing. */
  put(url: string, read: () => Promise<TileBytes>): Promise<void>;
  /** The tile, now or once it is read; `undefined` when it is not here or could not be read. */
  take(url: string): Promise<TileBytes | undefined>;
  /** Gives everything up. */
  clear(): void;
  /** What is kept, in bytes. */
  readonly bytes: () => number;
}

/** An empty shelf for at most `limitBytes`. */
export function createTileShelf(limitBytes: number): TileShelf {
  // The first is the oldest.
  const kept = new Map<string, { readonly tile: Promise<TileBytes | undefined>; bytes: number }>();
  let total = 0;

  const drop = (url: string): void => {
    total -= kept.get(url)?.bytes ?? 0;
    kept.delete(url);
  };

  return {
    bytes: () => total,
    async put(url, read) {
      if (kept.has(url)) return;
      const entry = { tile: read().catch(() => undefined), bytes: 0 };
      kept.set(url, entry);
      const tile = await entry.tile;
      if (kept.get(url) !== entry) return;
      if (tile === undefined) kept.delete(url);
      entry.bytes = bytesOf(tile);
      total += entry.bytes;
      for (const [oldest] of kept) {
        if (total <= limitBytes) break;
        drop(oldest);
      }
    },
    async take(url) {
      const found = kept.get(url);
      drop(url);
      return found?.tile;
    },
    clear() {
      kept.clear();
      total = 0;
    },
  };
}
