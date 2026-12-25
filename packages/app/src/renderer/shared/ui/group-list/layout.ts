/**
 * Where the groups and the rows of a `GroupList` stand, without asking the page.
 *
 * @remarks
 * Owns: the heights, which rows are in sight, and where something that is dragged would be put.
 * Does not own: drawing them (`group-list.tsx`).
 * Runs in: Electron renderer, without the DOM.
 *
 * A header and a row each have one height, so that a list of a thousand draws only what is in sight.
 */

/** UNITS: CSS pixels. */
export const HEADER_PX = 48;
export const ROW_PX = 56;
/** Rows that are drawn beyond the edges, so that the keyboard finds the next one. */
const BEYOND = 3;

export interface GroupOfRows {
  readonly id: string;
  /** The keys of its rows, each once in the whole list; none while it is folded. */
  readonly rows: readonly string[];
  /** Other groups can be put before it, and it can be moved itself. */
  readonly canMove: boolean;
}

export interface PlacedGroup extends GroupOfRows {
  readonly topPx: number;
}

export function placed(groups: readonly GroupOfRows[]): readonly PlacedGroup[] {
  let topPx = 0;
  return groups.map((group) => {
    const its = { ...group, topPx };
    topPx += HEADER_PX + group.rows.length * ROW_PX;
    return its;
  });
}

/** The rows of `group` from `first` up to `end` that a window of `heightPx` at `scrollPx` shows. */
export function inSight(
  { topPx, rows }: PlacedGroup,
  scrollPx: number,
  heightPx: number,
): { readonly first: number; readonly end: number } {
  const fromPx = scrollPx - topPx - HEADER_PX;
  const first = Math.max(0, Math.floor(fromPx / ROW_PX) - BEYOND);
  const end = Math.min(rows.length, Math.ceil((fromPx + heightPx) / ROW_PX) + BEYOND);
  return { first: Math.min(first, rows.length), end: Math.max(end, 0) };
}

/** The top of the row `key`, or `null` if it is folded away. */
export function topOfRow(groups: readonly PlacedGroup[], key: string): number | null {
  for (const { topPx, rows } of groups) {
    const at = rows.indexOf(key);
    if (at >= 0) return topPx + HEADER_PX + at * ROW_PX;
  }
  return null;
}

/** Where what is dragged would be put; `beforeKey` or `beforeId` is `null` for the end. */
export type Drop =
  | {
      readonly of: 'row';
      readonly groupId: string;
      readonly beforeKey: string | null;
      readonly linePx: number;
    }
  | { readonly of: 'group'; readonly beforeId: string | null; readonly linePx: number };

/** Where a row would go that is let go of at `yPx`: before or after the row there, or into the group. */
export function rowDropAt(groups: readonly PlacedGroup[], yPx: number): Drop | null {
  const group = groups.findLast(({ topPx }) => topPx <= yPx) ?? groups[0];
  if (group === undefined) return null;
  const { id, topPx, rows } = group;
  const start = topPx + HEADER_PX;
  const at = Math.min(rows.length, Math.max(0, Math.round((yPx - start) / ROW_PX)));
  // On the header it goes to the end, as it does in a folded group, where the end is not seen.
  if (yPx < start)
    return { of: 'row', groupId: id, beforeKey: null, linePx: start + rows.length * ROW_PX };
  return { of: 'row', groupId: id, beforeKey: rows[at] ?? null, linePx: start + at * ROW_PX };
}

/** Where a group would go: before the one whose upper half is there. */
export function groupDropAt(groups: readonly PlacedGroup[], yPx: number): Drop | null {
  const movable = groups.filter(({ canMove }) => canMove);
  const last = movable.at(-1);
  if (last === undefined) return null;
  const heightOf = ({ rows }: PlacedGroup): number => HEADER_PX + rows.length * ROW_PX;
  const next = movable.find((each) => yPx < each.topPx + heightOf(each) / 2);
  return {
    of: 'group',
    beforeId: next?.id ?? null,
    linePx: next?.topPx ?? last.topPx + heightOf(last),
  };
}
