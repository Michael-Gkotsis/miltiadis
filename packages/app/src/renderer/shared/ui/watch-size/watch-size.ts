/**
 * Calls `look` now, and in the frame after each change of the size of `element`. Not in the call of the
 * observer itself: a new layout from there would make Chromium report a loop as an uncaught error.
 *
 * @returns Ends it.
 */
export function watchSize(element: Element, look: () => void): () => void {
  let frame = 0;
  const watching = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(look);
  });
  watching.observe(element);
  look();
  return () => {
    cancelAnimationFrame(frame);
    watching.disconnect();
  };
}
