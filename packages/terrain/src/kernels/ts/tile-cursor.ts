/**
 * Heights along a ray, read straight from the tiles of the pool: the TypeScript twin of
 * `crates/tk-core/src/tile_cursor.rs` (M2 plan 4.4).
 *
 * @remarks
 * Owns: `Heights`, what every ray walk reads from; `Tiles`, the pinned tiles that a caller has; and
 * `TileCursor`, which joins the two and keeps the tile that each lane of a ray is in.
 * Does not own: the walk (`los.ts`); where a tile lies in memory (`pinned-tiles.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-BLOCK-V1): what blocks a line is the ground and, if the caller names a surface layer,
 * what stands on it; if it names a canopy layer too, only where no tree stands.
 *
 * UNITS: heights in millimetres; tiles hold centimetres, and quarter metres above the ground.
 * DETERMINISM: integers; the same values and the same count of tiles as the kernel. Test:
 * `los.parity.test.ts`.
 */
import { GRID_TILE_CELLS, max } from '@miltiadis/domain';

/** Heights that a tile's base may have, in centimetres, and the largest shift (`pyramid.rs`). */
export const MIN_BASE = -100_000;
export const MAX_BASE = 900_000;
export const MAX_SHIFT = 4;

/** Where no height is known; no height is this low. */
export const NO_HEIGHT = -0x8000_0000;

/** Millimetres in one step of a height above the ground. */
export const OBJECT_MM = 250;
const TILE_BITS = 9;
const WITHIN = GRID_TILE_CELLS - 1;

/** A tile: its cells, row 0 south, or the one value of all of them. */
export interface TileValues {
  readonly cells: Uint16Array | Uint8Array | null;
  readonly value: number;
  /** Place of its source by vertical error. */
  readonly rank: number;
}

/** A tile of ground heights: a value is `base + (q << shift)` centimetres. */
export interface GroundTile extends TileValues {
  readonly base: number;
  readonly shift: number;
}

/** The pinned tiles of a call, numbered row by row from the south-west; null for one that is not pinned. */
export interface Tiles {
  ground(index: number): GroundTile | null;
  /** Null when the call has no such layer. */
  readonly surface: ((index: number) => TileValues | null) | null;
  readonly canopy: ((index: number) => TileValues | null) | null;
}

/** What a ray walk reads. A lane is one of the two cells beside the ray. */
export interface Heights {
  /** Height of the ground, in millimetres, or `NO_HEIGHT`. */
  groundMm(lane: 0 | 1, col: number, row: number): number;
  /** Height of what blocks a line, in millimetres, or `NO_HEIGHT`. */
  blockingMm(lane: 0 | 1, col: number, row: number): number;
  /** Largest source rank read since the last call. */
  takeRank(): number;
}

interface Lane {
  tile: number;
  ground: GroundTile;
  surface: TileValues | null;
  canopy: TileValues | null;
  /** Largest rank of the three. */
  rank: number;
}

const NOTHING: GroundTile = { cells: null, value: 0xffff, base: 0, shift: 0, rank: 0 };
const emptyLane = (tile: number): Lane => ({
  tile,
  ground: NOTHING,
  surface: null,
  canopy: null,
  rank: 0,
});

/** The value of cell number `cell` of a tile. */
export const valueAt = ({ cells, value }: TileValues, cell: number): number =>
  cells === null ? value : (cells[cell] ?? 0);

/** Reads heights from tiles, looking a tile up only when a lane enters it. */
export class TileCursor implements Heights {
  /** Tiles looked up. */
  switches = 0;
  /** Whether a tile was not pinned; what the walk gave is then worth nothing. */
  isMissing = false;
  readonly #tiles: Tiles;
  readonly #tileCols: number;
  readonly #lanes: [Lane, Lane] = [emptyLane(-1), emptyLane(-1)];
  #rank = 0;

  /** A cursor on a frame of `cols` cells from west to east. */
  constructor(tiles: Tiles, cols: number) {
    this.#tiles = tiles;
    this.#tileCols = (cols + WITHIN) >> TILE_BITS;
  }

  groundMm(lane: 0 | 1, col: number, row: number): number {
    const { ground } = this.#at(lane, col, row);
    const q = valueAt(ground, ((row & WITHIN) << TILE_BITS) + (col & WITHIN));
    return q === 0xffff ? NO_HEIGHT : 10 * (ground.base + (q << ground.shift));
  }

  blockingMm(lane: 0 | 1, col: number, row: number): number {
    const { ground, surface, canopy } = this.#at(lane, col, row);
    const cell = ((row & WITHIN) << TILE_BITS) + (col & WITHIN);
    const q = valueAt(ground, cell);
    if (q === 0xffff) return NO_HEIGHT;
    const mm = 10 * (ground.base + (q << ground.shift));
    if (surface === null) return mm;
    const above = valueAt(surface, cell);
    const trees = canopy === null ? 0 : valueAt(canopy, cell);
    if (above === 0xff || trees === 0xff) return NO_HEIGHT;
    return trees === 0 ? mm + OBJECT_MM * above : mm;
  }

  takeRank(): number {
    const rank = this.#rank;
    this.#rank = 0;
    return rank;
  }

  #at(lane: 0 | 1, col: number, row: number): Lane {
    const tile = (row >> TILE_BITS) * this.#tileCols + (col >> TILE_BITS);
    let found = this.#lanes[lane];
    if (found.tile !== tile) {
      found = this.#enter(tile);
      this.#lanes[lane] = found;
    }
    if (found.rank > this.#rank) this.#rank = found.rank;
    return found;
  }

  #enter(tile: number): Lane {
    this.switches += 1;
    const ground = this.#tiles.ground(tile);
    const surface = this.#tiles.surface?.(tile);
    const canopy = this.#tiles.canopy?.(tile);
    const isHeight =
      ground !== null &&
      ground.base >= MIN_BASE &&
      ground.base <= MAX_BASE &&
      ground.shift <= MAX_SHIFT;
    if (!isHeight || surface === null || canopy === null) {
      this.isMissing = true;
      return emptyLane(tile);
    }
    return {
      tile,
      ground,
      surface: surface ?? null,
      canopy: canopy ?? null,
      rank: max(ground.rank, surface?.rank ?? 0, canopy?.rank ?? 0),
    };
  }
}
