/**
 * The measured points in a file of contour lines or spot heights: brought into one coordinate system and
 * written one after another (M18 plan, T06).
 *
 * @remarks
 * Owns: the file of vertices, its records, and how far apart the lines or points of a file lie.
 * Does not own: which layer and column hold the heights (`../from-files/feature-rules.ts`) or the surface
 * through the points (`triangles.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * UNITS: metres. A record is four little-endian Float64: x, y, height and the number of its piece.
 *
 * A piece is one point, or up to {@link PIECE_VERTICES} vertices of a line. Whole pieces are left out to
 * measure the error: a vertex whose neighbours on the same line stay would always look right.
 */
import { closeSync, createReadStream, openSync, readSync, rmSync, writeSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { err, ok, UserError, type Result } from '@miltiadis/domain';
import type { GdalRunner } from '../gdal/runner.ts';

/** Where the heights of a file are. */
export interface HeightLayer {
  readonly name: string;
  /** The column with the height; null when every vertex carries its own. */
  readonly field: string | null;
  /** What a height is multiplied by to give metres. */
  readonly toMetres: number;
  /** The points beside the lines are labels and carry no height. */
  readonly isLinesOnly?: boolean;
  /** A height of exactly 0 was never entered. */
  readonly isZeroUnset?: boolean;
}

/** A file whose lines or points carry heights. */
export interface ShapesFile {
  readonly path: string;
  readonly openWith: readonly string[];
  readonly layers: readonly HeightLayer[];
}

/** What the vertices of a file have in common. */
export interface VertexFacts {
  readonly count: number;
  /** West, south, east and north. */
  readonly box: readonly [number, number, number, number];
  readonly minM: number;
  readonly maxM: number;
  /** The usual distance between neighbouring lines, or between neighbouring points. */
  readonly spacingM: number;
  readonly isLines: boolean;
}

/** Vertices of a line that are left out together. */
const PIECE_VERTICES = 50;
/** Numbers in a record. */
export const RECORD = 4;
const RECORDS_AT_ONCE = 16_384;
/** The most squares along a side of the box, by which the ground that the shapes cover is counted. */
const COVER_SQUARES = 64;
/** How wide such a square is, in the distance between lines or points: none between them may stay empty. */
const COVER_SPACINGS = 4;

/** Collects records and writes them in large blocks. */
export class VertexWriter {
  readonly #file: number;
  readonly #block = new Float64Array(RECORD * RECORDS_AT_ONCE);
  #filled = 0;

  constructor(path: string) {
    this.#file = openSync(path, 'w');
  }

  add(x: number, y: number, height: number, piece: number): void {
    this.#block.set([x, y, height, piece], this.#filled);
    this.#filled += RECORD;
    if (this.#filled === this.#block.length) this.#flush();
  }

  #flush(): void {
    const bytes = new Uint8Array(this.#block.buffer, 0, this.#filled * 8);
    for (let done = 0; done < bytes.length;) done += writeSync(this.#file, bytes, done);
    this.#filled = 0;
  }

  close(): void {
    this.#flush();
    closeSync(this.#file);
  }
}

/** Calls `each` with every record of the file at `path`. */
export function readVertices(
  path: string,
  each: (x: number, y: number, height: number, piece: number) => void,
): void {
  const block = new Float64Array(RECORD * RECORDS_AT_ONCE);
  const bytes = new Uint8Array(block.buffer);
  const file = openSync(path, 'r');
  try {
    for (;;) {
      let filled = 0;
      while (filled < bytes.length) {
        const read = readSync(file, bytes, filled, bytes.length - filled, null);
        if (read === 0) break;
        filled += read;
      }
      for (let i = 0; i < filled / 8; i += RECORD) {
        each(block[i] ?? 0, block[i + 1] ?? 0, block[i + 2] ?? 0, block[i + 3] ?? 0);
      }
      if (filled < bytes.length) return;
    }
  } finally {
    closeSync(file);
  }
}

/** Numbers that programs write where nothing was measured. */
const UNMEASURED = new Set([-9999, -32_767, -32_768, -99_999]);
/** Any number beyond this is one of them too, in every unit. */
const MOST = 100_000;

/** Whether something was measured where a file states the number `stated`. */
const isMeasured = (stated: number): boolean => Math.abs(stated) <= MOST && !UNMEASURED.has(stated);

/** The number that a cell of a table holds; NaN without one. Its commas part thousands, or one is a decimal comma. */
function numberIn(text: string, hasThousands: boolean): number {
  if (!/\d/.test(text)) return NaN;
  const plain = text.replaceAll('"', '').trim();
  return Number(hasThousands ? plain.replaceAll(',', '') : plain.replace(',', '.'));
}

/** A number and nothing else, and one whose commas can part thousands. */
const NUMBER = /^[+-]?[\d.,]+$/;
const PARTED = /^[+-]?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d*)?$/;

/**
 * Whether the commas in the numbers of one column part thousands. Numbers that can be read in one way decide,
 * the greater part of them: 1,200.5 or 1,234,567 against 50,25. Where all are like 1,200, other numbers with a
 * point show that the comma is not the decimal sign. Labels and what was not measured say nothing.
 */
export async function hasThousands(
  cells: Iterable<string> | AsyncIterable<string>,
): Promise<boolean> {
  let [parted, decimal, hasPoint] = [0, 0, false];
  for await (const cell of cells) {
    const plain = cell.replaceAll('"', '').trim();
    if (!NUMBER.test(plain)) continue;
    const commas = plain.split(',').length - 1;
    const isParted = PARTED.test(plain);
    if (commas > 1 || (commas === 1 && plain.includes('.'))) {
      if (isParted) parted += 1;
    } else if (commas === 1) {
      if (!isParted) decimal += 1;
    } else if (!hasPoint && /\.(?!\d{3}$)/.test(plain)) {
      // 52.125 may be parted by a point itself, and 0.0 often stands for no height.
      const value = Number(plain);
      hasPoint = value !== 0 && isMeasured(value);
    }
  }
  return parted + decimal > 0 ? parted > decimal : hasPoint;
}

/** The shape and the number in each row of the table at `path`. */
async function* rowsOf(path: string): AsyncGenerator<{ shape: string; cell: string }> {
  for await (const row of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    const [shape = '', cell = ''] = row.split('\t');
    yield { shape, cell };
  }
}

/** The numbers beside the shapes in the table at `path`. */
async function* cellsOf(path: string): AsyncGenerator<string> {
  for await (const { cell } of rowsOf(path)) yield cell;
}

/** The parts of a geometry as text: the coordinates between each pair of innermost brackets. */
const PARTS = /\(([^()]+)\)/g;

/**
 * Writes the vertices of `source`, in the system `crs` with metres, into the file at `to`.
 *
 * @param source - The file and where its heights are.
 * @param crs - The coordinate system to write in, such as `EPSG:32635`.
 * @param to - The file to write; a table lies beside it for as long as this runs.
 * @param runner - Starts the GDAL programs.
 * @returns What the vertices have in common, or null when no shape has a height.
 */
export async function writeVertices(
  source: ShapesFile,
  crs: string,
  to: string,
  runner: GdalRunner,
): Promise<Result<VertexFacts | null, UserError>> {
  const out = new VertexWriter(to);
  const table = `${to}.csv`;
  let [count, points, lengthM, pieces] = [0, 0, 0, 0];
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  let [minM, maxM] = [Infinity, -Infinity];

  const addPart = (part: string, isLine: boolean, own: number, layer: HeightLayer): void => {
    let [lastX, lastY, inPiece] = [NaN, NaN, 0];
    for (const vertex of part.split(',')) {
      const [x = NaN, y = NaN, z = NaN] = vertex.trim().split(' ').map(Number);
      const stated = Number.isNaN(own) ? z : own;
      if (!isMeasured(stated)) continue;
      if (layer.isZeroUnset === true && stated === 0) continue;
      const height = stated * layer.toMetres;
      if (!Number.isFinite(x + y + height)) continue;
      if (!isLine || inPiece === PIECE_VERTICES || Number.isNaN(lastX)) {
        pieces += 1;
        inPiece = 0;
      }
      if (isLine && !Number.isNaN(lastX)) lengthM += Math.hypot(x - lastX, y - lastY);
      out.add(x, y, height, pieces);
      [lastX, lastY] = [x, y];
      inPiece += 1;
      count += 1;
      if (!isLine) points += 1;
      [west, east] = [Math.min(west, x), Math.max(east, x)];
      [south, north] = [Math.min(south, y), Math.max(north, y)];
      [minM, maxM] = [Math.min(minM, height), Math.max(maxM, height)];
    }
  };

  try {
    for (const layer of source.layers) {
      const { name, field, isLinesOnly = false } = layer;
      const run = await runner.run('ogr2ogr', [
        ...['-q', '-f', 'CSV', '-t_srs', crs, '-lco', 'GEOMETRY=AS_WKT', '-lco', 'SEPARATOR=TAB'],
        ...['-select', field ?? '', ...source.openWith, table, source.path, name],
      ]);
      if (!run.ok) return run;
      const isParted = field !== null && (await hasThousands(cellsOf(table)));
      for await (const { shape, cell } of rowsOf(table)) {
        const isLine = shape.includes('LINESTRING');
        if (!isLine && (isLinesOnly || !shape.includes('POINT'))) continue;
        const own = field === null ? NaN : numberIn(cell, isParted);
        // A shape without a number in its column has no height, whatever its vertices say.
        if (field !== null && Number.isNaN(own)) continue;
        for (const [, part = ''] of shape.matchAll(PARTS)) addPart(part, isLine, own, layer);
      }
      rmSync(table, { force: true });
    }
  } catch (error) {
    const isFull = error instanceof Error && 'code' in error && error.code === 'ENOSPC';
    if (!isFull) throw error;
    return err(new UserError('pack.no-space', { message: 'the disk is full', cause: error }));
  } finally {
    out.close();
    rmSync(table, { force: true });
  }
  if (count === 0) return ok(null);

  const box = [west, south, east, north] as const;
  const isLines = points < count - points;
  const spacingIn = (areaM2: number): number =>
    isLines ? areaM2 / Math.max(lengthM, 1) : Math.sqrt(areaM2 / points);
  const spacingM = spacingIn(coveredArea(to, box, spacingIn));
  return ok({ count, box, minM, maxM, spacingM, isLines });
}

/**
 * The ground that the vertices at `path` cover, in square metres, counted in squares of their box.
 * `spacingIn` gives the distance between lines or points when they fill an area.
 */
function coveredArea(
  path: string,
  [west, south, east, north]: VertexFacts['box'],
  spacingIn: (areaM2: number) => number,
): number {
  const [width, height] = [Math.max(east - west, 1), Math.max(north - south, 1)];
  const across = COVER_SPACINGS * spacingIn(width * height);
  const squaresIn = (side: number): number =>
    Math.min(COVER_SQUARES, Math.max(1, Math.floor(side / across)));
  const [cols, rows] = [squaresIn(width), squaresIn(height)];
  const isCovered = new Uint8Array(cols * rows);
  readVertices(path, (x, y) => {
    const col = Math.min(cols - 1, Math.floor(((x - west) / width) * cols));
    const row = Math.min(rows - 1, Math.floor(((y - south) / height) * rows));
    isCovered[row * cols + col] = 1;
  });
  const covered = isCovered.reduce((sum, one) => sum + one, 0);
  return (covered / isCovered.length) * width * height;
}
