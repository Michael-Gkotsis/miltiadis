/**
 * Which tiles the map will ask for next: those just outside the view, most of them where it is moving to
 * (shared decisions 2.17; M2 plan 1.6, T30).
 *
 * @remarks
 * Owns: the tiles of the margin for a view and its movement, nearest first.
 * Does not own: reading them (`protocol.ts`), or when (`../tile-memory.ts`).
 * Runs in: Electron renderer. Pure.
 */

/** A view in the square of the world, 0 to 1 eastward and southward. */
export interface WorldBox {
  readonly west: number;
  readonly north: number;
  readonly east: number;
  readonly south: number;
}

/** What is asked for an archive at one level of zoom. */
export interface AheadRequest {
  readonly view: WorldBox;
  /** The movement of the view in one second, in the same measure. */
  readonly perSecond: { readonly x: number; readonly y: number };
  readonly zoom: number;
  /** The ground that the pack covers. */
  readonly ground: WorldBox;
  /** Whether the tiles in the view are wanted too, as those of a level that is not on the screen are. */
  readonly isWithView: boolean;
}

/** A tile in its archive. */
export interface TileAt {
  readonly z: number;
  readonly x: number;
  readonly y: number;
}

/** Tiles beyond a view at rest on every side, and at most beyond a moving one on the side it moves to. */
const MARGIN = 1;
const MOST_AHEAD = 3;
/** The most tiles of one answer: a tilted view reaches far. */
const MOST = 20;

/** The tiles outside the view, the nearest to where the view will be in half a second first. */
export function tilesAhead({ view, perSecond, zoom, ground, isWithView }: AheadRequest): TileAt[] {
  const n = 2 ** zoom;
  const tile = (at: number): number => Math.min(n - 1, Math.max(0, Math.floor(at * n)));
  const { x, y } = perSecond;
  const isMoving = x !== 0 || y !== 0;
  // What lies beside a movement is not read: it would come before what the map needs next.
  const beyond = (speed: number): number => {
    if (isWithView) return 0;
    return isMoving ? Math.min(MOST_AHEAD, Math.max(0, Math.ceil(speed * n))) : MARGIN;
  };
  const [left, right] = [tile(view.west), tile(view.east)];
  const [top, bottom] = [tile(view.north), tile(view.south)];
  const first = Math.max(tile(ground.west), left - beyond(-x));
  const last = Math.min(tile(ground.east), right + beyond(x));
  const highest = Math.max(tile(ground.north), top - beyond(-y));
  const lowest = Math.min(tile(ground.south), bottom + beyond(y));
  const middleX = ((view.west + view.east + x) / 2) * n;
  const middleY = ((view.north + view.south + y) / 2) * n;
  const found: (TileAt & { readonly far: number })[] = [];
  for (let row = highest; row <= lowest; row += 1) {
    for (let col = first; col <= last; col += 1) {
      const isInView = col >= left && col <= right && row >= top && row <= bottom;
      const far = Math.hypot(col + 0.5 - middleX, row + 0.5 - middleY);
      if (isWithView || !isInView) found.push({ z: zoom, x: col, y: row, far });
    }
  }
  return found
    .sort((a, b) => a.far - b.far)
    .slice(0, MOST)
    .map(({ z, x: col, y: row }) => ({ z, x: col, y: row }));
}
