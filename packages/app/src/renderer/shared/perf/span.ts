/**
 * A named duration on the User Timing timeline, for a trace (M0 plan 5.3; PERF-MSR-05).
 *
 * @remarks
 * Owns: `span`, and its removal from a production build.
 * Does not own: always-on numbers (`counter-block.ts`, `frame-ring.ts`).
 * Runs in: Electron renderer.
 *
 * Both packaged flavours come from one production build (`tools`, `release/package.ts`), so no
 * packaged application records a span; a build of any other mode, and the tests, do.
 */

const ignore = (): void => undefined;

/** Starts the measure `name`; the returned function ends and records it. */
export function span(name: string): () => void {
  // The bundler writes the mode in, so a production build keeps only this line.
  if (import.meta.env.MODE === 'production') return ignore;
  const start = performance.now();
  return () => {
    performance.measure(name, { start });
  };
}
