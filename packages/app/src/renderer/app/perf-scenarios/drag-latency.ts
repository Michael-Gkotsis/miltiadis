/**
 * Input latency of a drag (M1 plan 5.5; PERF-UI-07): from each movement of a held pointer to the end
 * of the animation frame that follows it, in which the map's live drawing paints.
 *
 * @remarks
 * Owns: watching the pointer and the list of the times.
 * Does not own: what the drag does (`features/measure`).
 * Runs in: Electron renderer.
 *
 * The browser's Event Timing has no entry for `pointermove`, so the times are taken here. They end
 * when the frame is handed to the compositor; the display adds its own delay.
 */

/** Starts timing; the returned function stops and answers the times in milliseconds. */
export function startDragLatency(): () => readonly number[] {
  const times: number[] = [];
  // The movements since the last frame began.
  let waiting: number[] = [];
  const listening = new AbortController();
  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.buttons === 0) return;
      if (waiting.length === 0) {
        requestAnimationFrame(() => {
          const shown = waiting;
          waiting = [];
          // A task that is queued within a frame runs after that frame's rendering.
          setTimeout(() => {
            const nowMs = performance.now();
            for (const movedMs of shown) times.push(nowMs - movedMs);
          });
        });
      }
      waiting.push(event.timeStamp);
    },
    { capture: true, signal: listening.signal },
  );
  return () => {
    listening.abort();
    return times;
  };
}
