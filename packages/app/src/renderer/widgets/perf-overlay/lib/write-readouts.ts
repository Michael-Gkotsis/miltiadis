/**
 * The figures of the overlay that change at frame rate, written straight into the DOM
 * (M0 plan 8; PERF-UI-01).
 *
 * @remarks
 * Owns: reading the frame ring and the counter block and writing the text nodes and the spark line,
 * whose bars are two paths, one of each colour.
 * Does not own: when this runs or which nodes there are (`../ui/overlay-panel.tsx`).
 * Runs in: Electron renderer. None of these numbers passes through React state.
 */
import { FRAME_BUDGET_MS, type PerfStats } from '@/shared/perf/index.ts';

/** The nodes that React leaves empty for these writes. */
export interface ReadoutNodes {
  readonly percentiles: Element;
  readonly over: Element;
  readonly mapFrames: Element;
  /** The bars of the spark line within the frame budget, and those over it. */
  readonly bars: Element;
  readonly longBars: Element;
}

/** The messages and number formats of the language. */
export interface ReadoutTexts {
  readonly percentiles: (figures: Readonly<Record<'p50' | 'p95' | 'p99', number>>) => string;
  readonly over: (over: number, total: number) => string;
  readonly count: (value: number) => string;
  readonly noFrames: string;
}

/** The spark line: the frames it shows, the width of each and its height; a unit up is 1 ms. */
export const SPARK = { bars: 40, step: 4, height: 28 } as const;

function write(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

/** Writes the path data of the newest frames, the newest rightmost. */
function writeSpark(nodes: ReadoutNodes, newest: Float32Array, length: number): void {
  let within = '';
  let long = '';
  for (let i = 0; i < length; i += 1) {
    const intervalMs = newest[i] ?? 0;
    const height = Math.min(SPARK.height, intervalMs).toFixed(1);
    const x = String((SPARK.bars - length + i) * SPARK.step);
    const bar = `M${x} ${String(SPARK.height)}v-${height}h${String(SPARK.step - 1)}v${height}z`;
    if (intervalMs > FRAME_BUDGET_MS) long += bar;
    else within += bar;
  }
  nodes.bars.setAttribute('d', within);
  nodes.longBars.setAttribute('d', long);
}

/**
 * Returns the writer of one update. It writes nothing when the map has drawn no frame since the last
 * one, so an overlay over a still map costs next to nothing.
 */
export function createReadoutWriter(
  nodes: ReadoutNodes,
  { frames, counters }: PerfStats,
  texts: ReadoutTexts,
): () => void {
  // Scratch of one interval for each bar, so that an update makes no array.
  const newest = new Float32Array(SPARK.bars);
  let written: number | null = null;
  return () => {
    const drawn = counters.read('mapFrames');
    if (drawn === written) return;
    written = drawn;
    const { count, p50Ms, p95Ms, p99Ms, overBudget } = frames.summary();
    write(
      nodes.percentiles,
      count === 0 ? texts.noFrames : texts.percentiles({ p50: p50Ms, p95: p95Ms, p99: p99Ms }),
    );
    write(nodes.over, texts.over(overBudget, count));
    nodes.over.toggleAttribute('data-over', overBudget > 0);
    write(nodes.mapFrames, texts.count(drawn));
    writeSpark(nodes, newest, frames.latest(newest));
  };
}
