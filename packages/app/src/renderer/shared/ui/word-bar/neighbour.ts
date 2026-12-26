/**
 * Which control of a card an arrow key goes to.
 *
 * @remarks
 * Owns: finding the nearest place in a direction, for tiles in rows and for rows under one another.
 * Does not own: the focus, or what happens where a card ends (`word-bar.tsx`).
 * Runs in: every runtime. No DOM.
 */

export type Direction = 'up' | 'down' | 'left' | 'right';

/** The bounds of a place, in CSS pixels. */
type Bounds = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

export interface Place {
  readonly bounds: Bounds;
  /** The half of the card that it stands in, for a card that has two beside one another. */
  readonly half?: unknown;
}

const middle = ({ left, top, width, height }: Bounds) => ({
  x: left + width / 2,
  y: top + height / 2,
});

/**
 * The index of the nearest of `places` in `direction` from the one at `from`; null where there is none. Up and
 * down stay within a half of the card; sideways goes on to the other half, whatever stands at the same height.
 */
export function neighbourOf(
  places: readonly Place[],
  from: number,
  direction: Direction,
): number | null {
  const start = places[from];
  if (start === undefined) return null;
  const at = middle(start.bounds);
  const isSideways = direction === 'left' || direction === 'right';
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;
  let best: { readonly index: number; readonly cost: number } | null = null;
  for (const [index, { bounds, half }] of places.entries()) {
    const to = middle(bounds);
    const isOtherHalf = half !== start.half;
    if (isOtherHalf && !isSideways) continue;
    const along = sign * (isSideways ? to.x - at.x : to.y - at.y);
    const across = Math.abs(isSideways ? to.y - at.y : to.x - at.x);
    // Sideways only within the row; up and down to the next row first, then to the nearest place in it.
    const reach = (isSideways ? bounds.width : bounds.height) / 2;
    if (index === from || along < Math.min(reach, 1)) continue;
    const isInRow = across <= Math.max(bounds.height, start.bounds.height) / 2;
    if (isSideways && !isInRow && !isOtherHalf) continue;
    if (!isSideways && along < (start.bounds.height + bounds.height) / 4) continue;
    let cost = isSideways ? along : along * 1000 + across;
    // The row comes first, then the other half at the height that is nearest.
    if (isOtherHalf) cost = 1_000_000 + across * 1000 + along;
    if (best === null || cost < best.cost) best = { index, cost };
  }
  return best?.index ?? null;
}
