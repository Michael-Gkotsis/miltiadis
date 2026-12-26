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
type Place = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

const middle = ({ left, top, width, height }: Place) => ({
  x: left + width / 2,
  y: top + height / 2,
});

/** The index of the nearest of `places` in `direction` from the one at `from`; null where there is none. */
export function neighbourOf(
  places: readonly Place[],
  from: number,
  direction: Direction,
): number | null {
  const start = places[from];
  if (start === undefined) return null;
  const at = middle(start);
  const isSideways = direction === 'left' || direction === 'right';
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;
  let best: { readonly index: number; readonly cost: number } | null = null;
  for (const [index, place] of places.entries()) {
    const to = middle(place);
    const along = sign * (isSideways ? to.x - at.x : to.y - at.y);
    const across = Math.abs(isSideways ? to.y - at.y : to.x - at.x);
    // Sideways only within the row; up and down to the next row first, then to the nearest place in it.
    const reach = (isSideways ? place.width : place.height) / 2;
    if (index === from || along < Math.min(reach, 1)) continue;
    if (isSideways && across > Math.max(place.height, start.height) / 2) continue;
    if (!isSideways && along < (start.height + place.height) / 4) continue;
    const cost = isSideways ? along : along * 1000 + across;
    if (best === null || cost < best.cost) best = { index, cost };
  }
  return best?.index ?? null;
}
