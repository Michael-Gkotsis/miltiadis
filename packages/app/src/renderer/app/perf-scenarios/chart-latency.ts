/**
 * The time from a movement of the pointer until the height profile is drawn for it (M2 plan 5.1).
 *
 * @remarks
 * Owns: watching the pointer and the canvas of the chart, and the list of the times.
 * Does not own: the chart (`features/terrain-tools`) or moving the pointer, which must rest long enough
 * between two movements for the chart to follow each.
 * Runs in: Electron renderer.
 *
 * The chart sets the size of its canvas each time it draws, which clears it and shows as a change of the
 * attribute. The time ends when it has drawn; the display adds its own delay.
 */

/** Starts timing the chart in the region with this name; the returned function stops and answers in ms. */
export function startChartLatency(region: string): () => readonly number[] {
  const times: number[] = [];
  let movedMs: number | null = null;
  const listening = new AbortController();
  window.addEventListener(
    'pointermove',
    (event) => {
      movedMs ??= event.timeStamp;
    },
    { capture: true, signal: listening.signal },
  );
  const watching = new MutationObserver((changes) => {
    const isChart = changes.some(
      ({ target }) =>
        target instanceof HTMLCanvasElement &&
        target.closest('section')?.getAttribute('aria-label') === region,
    );
    if (!isChart || movedMs === null) return;
    times.push(performance.now() - movedMs);
    movedMs = null;
  });
  watching.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['width'],
  });
  return () => {
    listening.abort();
    watching.disconnect();
    return times;
  };
}
