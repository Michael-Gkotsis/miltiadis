/**
 * Where a raster has values, as a few boxes (M16 plan T10).
 *
 * @remarks
 * Owns: `SquareMask`, which remembers the squares of cells with a value, and `boxesOf`, which puts them together.
 * Does not own: reading the raster (`pack-heights.ts`) or what is left out in the boxes (`join-packs.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * A survey may be a strip, or several corners of a pack. One box around all of it would take in ground that nobody
 * measured. The boxes take in every cell with a value, and at an edge up to one square more; the squares are larger where a long
 * edge would give too many boxes.
 *
 * DETERMINISM: the same cells give the same boxes in the same order.
 */

/** Cells along a square at least. */
const LEAST_SIDE = 8;
/** Squares along a side of the raster at most, for the memory. */
const MOST_SQUARES = 2048;
/** More boxes than this make the joining of tiles slow, so the squares become larger. */
const MOST_BOXES = 256;

/** Columns and rows, from the first to one past the last. */
type CellBox = readonly [col0: number, row0: number, col1: number, row1: number];

/** The squares of a raster in which some cell has a value. */
export class SquareMask {
  readonly cols: number;
  readonly rows: number;
  readonly side: number;
  readonly across: number;
  readonly squares: Uint8Array;

  constructor(cols: number, rows: number, side = LEAST_SIDE) {
    let own = side;
    while (Math.max(cols, rows) > own * MOST_SQUARES) own *= 2;
    [this.cols, this.rows, this.side] = [cols, rows, own];
    this.across = Math.ceil(cols / own);
    this.squares = new Uint8Array(this.across * Math.ceil(rows / own));
  }

  /** Says that the cell has a value. */
  add(col: number, row: number): void {
    const { side } = this;
    this.squares[Math.floor(row / side) * this.across + Math.floor(col / side)] = 1;
  }

  /** The same ground in squares of twice the side. */
  coarser(): SquareMask {
    const larger = new SquareMask(this.cols, this.rows, this.side * 2);
    this.squares.forEach((has, i) => {
      if (has === 0) return;
      larger.add((i % this.across) * this.side, Math.floor(i / this.across) * this.side);
    });
    return larger;
  }
}

/** The squares of `mask` with a value as boxes: runs along the rows, joined with equal ones in the next row. */
function runsOf({ squares, across, side, cols, rows }: SquareMask): CellBox[] {
  const boxes: CellBox[] = [];
  /** The runs of the row before, by their columns, with the row in which each began. */
  let open = new Map<string, readonly [from: number, to: number, start: number]>();
  const down = across === 0 ? 0 : squares.length / across;
  for (let row = 0; row <= down; row += 1) {
    const next: typeof open = new Map();
    for (let from = 0; row < down && from < across; from += 1) {
      if (squares[row * across + from] === 0) continue;
      let to = from;
      while (to < across && squares[row * across + to] === 1) to += 1;
      const key = `${String(from)} ${String(to)}`;
      next.set(key, [from, to, open.get(key)?.[2] ?? row]);
      from = to;
    }
    for (const [key, [from, to, start]] of open) {
      if (next.has(key)) continue;
      boxes.push([
        from * side,
        start * side,
        Math.min(cols, to * side),
        Math.min(rows, row * side),
      ]);
    }
    open = next;
  }
  return boxes;
}

/** Boxes that take in all of `mask`, `MOST_BOXES` at most; none when no cell has a value. */
export function boxesOf(mask: SquareMask): CellBox[] {
  let own = mask;
  let boxes = runsOf(own);
  while (boxes.length > MOST_BOXES) {
    own = own.coarser();
    boxes = runsOf(own);
  }
  return boxes;
}
