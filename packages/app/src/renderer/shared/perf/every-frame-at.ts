/**
 * One animation-frame callback on a slow rhythm, for a readout that writes the DOM itself
 * (M0 plan 8; PERF-UI-01).
 *
 * @remarks
 * Owns: the timer and the pending frame, and ending both.
 * Does not own: what the callback reads or writes.
 * Runs in: Electron renderer. A window that is not shown gets no frames, so nothing runs.
 *
 * A timer asks for each frame: an animation-frame loop would wake the compositor at every frame of
 * the display for a few writes a second.
 */

/** Calls `update` in the first frame after each `periodMs`; the returned function stops it. */
export function everyFrameAt(periodMs: number, update: () => void): () => void {
  let request = 0;
  const timer = setInterval(() => {
    // A window that is not shown keeps one call waiting, not one for every period it missed.
    cancelAnimationFrame(request);
    request = requestAnimationFrame(update);
  }, periodMs);
  return () => {
    clearInterval(timer);
    cancelAnimationFrame(request);
  };
}
