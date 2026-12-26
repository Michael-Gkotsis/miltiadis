/**
 * How much of the box of a file its points cover, judged by a sample: with it, the count of all points gives
 * the usual distance between them.
 *
 * @remarks
 * Owns: `Coverage` and the two ways in which it goes on from the sample to the whole file.
 * Does not own: which points are looked at (`../from-files/point-files.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * Files keep their points in the order of the flight, whose stripes a sample meets in most places, or in blocks,
 * most of which a sample never meets. The squares that it met are then too few. Two bounds say how many more
 * there are: how seldom a square was met twice, and how dense the points lie in the blocks that were met.
 */
import { Cover, type Bounds } from './cells.ts';
import type { PointRun } from './las.ts';

/** Squares along each side of the box. */
const SQUARES = 64;
/** Pieces of a run whose own boxes say how dense its points lie. */
const PIECES = 4;

/** Collects runs of points spread over a file. */
export class Coverage {
  readonly #cover: Cover;
  /** The runs that met each square. */
  readonly #met = new Uint32Array(SQUARES * SQUARES);
  /** Points for each square unit in the pieces of the runs. */
  readonly #densities: number[] = [];
  readonly #area: number;
  readonly #count: number;
  #seen = 0;

  /** For a file with `count` points in the box `bounds`. */
  constructor(bounds: Bounds, count: number) {
    const [width, height] = [bounds[2] - bounds[0], bounds[3] - bounds[1]];
    this.#cover = new Cover(bounds, [width / SQUARES, height / SQUARES]);
    [this.#area, this.#count] = [width * height, count];
  }

  add(run: PointRun): void {
    this.#seen += run.count;
    const met = new Set<number>();
    const piece = Math.ceil(run.count / PIECES);
    for (let start = 0; start < run.count; start += piece) {
      const end = Math.min(run.count, start + piece);
      let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = start; i < end; i += 1) {
        const [x, y] = [run.coordinate(i, 0), run.coordinate(i, 1)];
        met.add(this.#cover.add(x, y));
        [west, east] = [Math.min(west, x), Math.max(east, x)];
        [south, north] = [Math.min(south, y), Math.max(north, y)];
      }
      const area = (east - west) * (north - south);
      if (area > 0) this.#densities.push((end - start) / area);
    }
    for (const at of met) this.#met[at] = (this.#met[at] ?? 0) + 1;
  }

  /** The part of the box that the points of the whole file cover, from 0 to 1. */
  get share(): number {
    const own = this.#cover.share;
    // Every point was looked at.
    if (this.#seen >= this.#count) return own;
    const metBy = (runs: number): number =>
      this.#met.reduce((sum, one) => sum + Number(one === runs), 0);
    const [once, twice] = [metBy(1), metBy(2)];
    // After Chao, "Nonparametric estimation of the number of classes in a population", 1984.
    const unmet = (once * once) / (2 * Math.max(1, twice)) / this.#met.length;
    const densities = this.#densities.toSorted((a, b) => a - b);
    const usual = densities[Math.floor(densities.length / 2)] ?? 0;
    const byDensity = usual > 0 ? this.#count / usual / this.#area : 1;
    return Math.max(own, Math.min(1, own + unmet, byDensity));
  }
}
