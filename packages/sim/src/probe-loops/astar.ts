/**
 * The route-search loop: A* with a binary heap and 16 neighbours over a cost grid (M0 plan 4.9; the
 * inner loop of the M5 kernel).
 *
 * @remarks
 * Owns: a seeded grid of 1,024 by 1,024 costs, seeded pairs of start and goal, and the search.
 * Does not own: the slope and tile costs, corridors or bucket queue of M5.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * An operation is one expanded node. A cell's scores are valid only under the stamp of the search that
 * wrote them, so a search clears nothing.
 *
 * DETERMINISM: integer lengths and costs; equal priorities are ordered by cell index, so every machine
 * expands the same nodes in the same order.
 */
import { abs, max, min } from '@miltiadis/domain';
import { fold, seededWords, type ProbeLoop } from './loop.ts';

const SIDE = 1024;
const CELLS = SIDE * SIDE;
const SEARCHES = 4;
/** Most cells between a start and its goal, on each axis. */
const REACH = 96;
/** Costs are 1 to 8. */
const COST_MASK = 7;
/** Moves as column, row and length; a cell is 10 long, a diagonal 14, a knight's move 22. */
const MOVES = [
  [1, 0, 10],
  [0, 1, 10],
  [-1, 0, 10],
  [0, -1, 10],
  [1, 1, 14],
  [-1, 1, 14],
  [-1, -1, 14],
  [1, -1, 14],
  [2, 1, 22],
  [1, 2, 22],
  [-1, 2, 22],
  [-2, 1, 22],
  [-2, -1, 22],
  [-1, -2, 22],
  [1, -2, 22],
  [2, -1, 22],
] as const;
const EXPECTED = 0xe70c_41cf;
/** Expanded nodes in the four searches together. */
const EXPANSIONS = 20_153;

/** The least cost between two cells `dx` and `dy` apart: the shortest moves over cells of cost 1. */
function leastCost(dx: number, dy: number): number {
  const long = max(abs(dx), abs(dy));
  const short = min(abs(dx), abs(dy));
  const length =
    short * 2 <= long
      ? (long - short * 2) * 10 + short * 22
      : (short * 2 - long) * 14 + (long - short) * 22;
  return length * 2;
}

/** Builds the grid, the searches and the search state. */
export function createAstar(): ProbeLoop {
  const next = seededWords(0xa5_7a_12);
  const cost = new Uint8Array(CELLS);
  for (let i = 0; i < CELLS; i += 1) cost[i] = 1 + (next() & COST_MASK);
  const ends = Int32Array.from({ length: SEARCHES * 4 }, (_, i) =>
    i % 4 < 2 ? REACH + (next() % (SIDE - 2 * REACH)) : (next() % (2 * REACH + 1)) - REACH,
  );

  const score = new Int32Array(CELLS);
  const seen = new Uint32Array(CELLS);
  const closed = new Uint32Array(CELLS);
  const heapCell = new Int32Array(CELLS);
  const heapPriority = new Int32Array(CELLS);
  let stamp = 0;
  let size = 0;

  const before = (i: number, priority: number, cell: number): boolean => {
    const other = heapPriority[i] ?? 0;
    return other < priority || (other === priority && (heapCell[i] ?? 0) < cell);
  };
  const push = (cell: number, priority: number): void => {
    let i = size;
    size += 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (before(parent, priority, cell)) break;
      heapCell[i] = heapCell[parent] ?? 0;
      heapPriority[i] = heapPriority[parent] ?? 0;
      i = parent;
    }
    heapCell[i] = cell;
    heapPriority[i] = priority;
  };
  const pop = (): number => {
    const top = heapCell[0] ?? 0;
    size -= 1;
    const cell = heapCell[size] ?? 0;
    const priority = heapPriority[size] ?? 0;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= size) break;
      if (child + 1 < size && before(child + 1, heapPriority[child] ?? 0, heapCell[child] ?? 0)) {
        child += 1;
      }
      if (!before(child, priority, cell)) break;
      heapCell[i] = heapCell[child] ?? 0;
      heapPriority[i] = heapPriority[child] ?? 0;
      i = child;
    }
    heapCell[i] = cell;
    heapPriority[i] = priority;
    return top;
  };

  /** Searches from `start` to `goal`; folds the cost found and the nodes expanded into `h`. */
  const search = (h: number, start: number, goal: number): number => {
    stamp += 1;
    size = 0;
    score[start] = 0;
    seen[start] = stamp;
    push(start, 0);
    const goalX = goal % SIDE;
    const goalY = (goal - goalX) / SIDE;
    let expanded = 0;
    while (size > 0) {
      const cell = pop();
      if (closed[cell] === stamp) continue;
      closed[cell] = stamp;
      expanded += 1;
      if (cell === goal) break;
      const x = cell % SIDE;
      const y = (cell - x) / SIDE;
      const here = score[cell] ?? 0;
      const ground = cost[cell] ?? 0;
      for (const [dx, dy, length] of MOVES) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= SIDE || ny >= SIDE) continue;
        const to = ny * SIDE + nx;
        if (closed[to] === stamp) continue;
        const total = here + length * (ground + (cost[to] ?? 0));
        if (seen[to] === stamp && total >= (score[to] ?? 0)) continue;
        seen[to] = stamp;
        score[to] = total;
        push(to, total + leastCost(goalX - nx, goalY - ny));
      }
    }
    return fold(fold(h, score[goal] ?? 0), expanded);
  };

  return {
    opsPerRun: EXPANSIONS,
    expected: EXPECTED,
    run() {
      let h = 0;
      for (let i = 0; i < ends.length; i += 4) {
        const x = ends[i] ?? 0;
        const y = ends[i + 1] ?? 0;
        const goal = (y + (ends[i + 3] ?? 0)) * SIDE + x + (ends[i + 2] ?? 0);
        h = search(h, y * SIDE + x, goal);
      }
      return h;
    },
  };
}
