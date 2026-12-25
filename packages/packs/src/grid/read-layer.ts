/**
 * A grid file read back as a stranger would: every tile decoded, every value looked at, the content hash
 * computed again (M2 plan 3.2, 3.4).
 *
 * @remarks
 * Owns: `gridLayerFacts`, for `pack verify`, and `dumpGrid`, the text of `pack dump-grid`.
 * Does not own: comparing with a manifest (`../verify.ts`) or the checks of header and index
 * (`@miltiadis/terrain`).
 * Runs in: Node 24 and 26 only.
 *
 * SECURITY: a grid file comes from another person's machine. A damaged one is a `DataError`.
 */
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { GRID_TILE_CELLS, tileCountOf, tilesAtLevel } from '@miltiadis/domain';
import { cellFacts, GridContentHash, PLANE, TILE_FLAG, tileOfKey } from '@miltiadis/terrain';
import { sha256NodeFactory } from '../hash/sha256-node.ts';
import { GridFile } from './grid-file.ts';
import { GridKernels } from './kernels.ts';

/** The kernel module that `pnpm kernels:build` writes; an installed application has it elsewhere. */
const BUILT_MODULE = join(import.meta.dirname, '../../../terrain/dist/kernels/kernels.wasm');

/** The kernels of the module `file`, on a memory of their own. */
export const builtGridKernels = (file: string = BUILT_MODULE): Promise<GridKernels> =>
  GridKernels.of(new Uint8Array(readFileSync(file)));

/** What a grid file holds. */
export interface GridLayerFacts {
  readonly key: string;
  readonly bytes: number;
  readonly frameHash: string;
  readonly nativeLevel: number;
  /** In alphabetical order. */
  readonly planes: readonly string[];
  /** Computed from the tiles, not read from the header. */
  readonly contentHash: string;
  /** What the file says of itself and its tiles contradict. */
  readonly faults: readonly string[];
}

/** Reads every tile of the file at `path`, with the kernels of the module `kernelsFile`. */
export async function gridLayerFacts(path: string, kernelsFile?: string): Promise<GridLayerFacts> {
  const kernels = await builtGridKernels(kernelsFile);
  const file = GridFile.open(path);
  try {
    const { header, index } = file;
    const faults: string[] = [];
    const head = file.head();
    const hash = new GridContentHash(sha256NodeFactory.create(), head);
    let nativeLevel = header.frame.levelCount;
    for (let i = 0; i < header.tileCount; i += 1) {
      const key = index.keys[i] ?? 0;
      nativeLevel = Math.min(nativeLevel, tileOfKey(key).level);
      const cells = file.tile(i, kernels);
      const [minQ, maxQ, flags] = [index.minQs[i], index.maxQs[i], index.flags[i] ?? 0];
      const facts = cellFacts(cells, header.noData);
      const isRight =
        facts.minQ === minQ &&
        facts.maxQ === maxQ &&
        facts.hasNoData === ((flags & TILE_FLAG.hasNoData) !== 0);
      if (!isRight)
        faults.push(`tile ${nameOf(key, header.frame.cols)}: its range is not that of its cells`);
      const entry = {
        key,
        flags,
        shift: index.shifts[i] ?? 0,
        sourceIx: index.sourceIxs[i] ?? 0,
        base: index.bases[i] ?? 0,
      };
      const isConstant = (flags & TILE_FLAG.constant) !== 0;
      hash.add(entry, isConstant ? (minQ ?? 0) : new Uint8Array(cells.buffer));
    }
    const contentHash = hash.digest();
    if (contentHash !== header.contentHash)
      faults.push('its content hash is not that of its tiles');
    const planes = Object.entries(PLANE).filter(([, bit]) => (header.planeMask & (1 << bit)) !== 0);
    return {
      key: header.layer,
      bytes: file.bytes,
      frameHash: header.frameHash,
      nativeLevel,
      planes: planes.map(([name]) => name).sort(),
      contentHash,
      faults,
    };
  } finally {
    file.close();
  }
}

/** `plane L/x/y` of a tile key. */
function nameOf(key: number, cols: number): string {
  const { plane, level, index } = tileOfKey(key);
  const columns = tilesAtLevel(cols, level);
  const x = index % columns;
  return `${plane === PLANE.max ? 'max' : 'value'} ${[level, x, (index - x) / columns].join('/')}`;
}

/**
 * The header and index of a grid file as text, or the values of one tile.
 *
 * @param path - The file.
 * @param tile - `L/x/y` of a tile of the value plane: its rows are printed from north to south, a
 *   height in centimetres, `-` for no data.
 */
export async function dumpGrid(path: string, tile?: string): Promise<string[]> {
  const file = GridFile.open(path);
  try {
    const { header, index } = file;
    const { frame } = header;
    const names = Array.from(index.keys, (key) => nameOf(key, frame.cols));
    if (tile !== undefined) {
      const i = names.indexOf(`value ${tile}`);
      if (i < 0) return [`no tile ${tile}`];
      const cells = file.tile(i, await builtGridKernels());
      const [base, shift] = [index.bases[i] ?? 0, index.shifts[i] ?? 0];
      const text = Array.from(cells, (q) =>
        q === header.noData ? '-' : String(base + (q << shift)),
      );
      return Array.from({ length: GRID_TILE_CELLS }, (_, row) => {
        const from = (GRID_TILE_CELLS - 1 - row) * GRID_TILE_CELLS;
        return text.slice(from, from + GRID_TILE_CELLS).join(' ');
      });
    }
    const side = `${String(frame.cols)} by ${String(frame.rows)}`;
    return [
      `${basename(path)}: ${header.layer}, ${String(file.bytes)} bytes, content hash ${header.contentHash}`,
      `zone ${String(frame.utmZone)}${frame.hemisphere}, corner ${String(frame.originEastingMm)} E ${String(frame.originNorthingMm)} N mm`,
      `${side} cells of ${String(frame.cellMm)} mm, ${String(frame.levelCount)} levels, frame hash ${header.frameHash}`,
      `${String(header.tileCount)} tiles; a plane with every level has ${String(tileCountOf(frame))}`,
      ...names.map((name, i) => {
        const [base = 0, shift = 0] = [index.bases[i], index.shifts[i]];
        const flags = Object.entries(TILE_FLAG)
          .filter(([, bit]) => ((index.flags[i] ?? 0) & bit) !== 0)
          .map(([flag]) => ` ${flag}`);
        const range = [index.minQs[i] ?? 0, index.maxQs[i] ?? 0].map((q) =>
          q === header.noData ? '-' : String(base + (q << shift)),
        );
        return `${name}: ${range.join(' to ')}, shift ${String(shift)}, ${String(index.payloadBytes[i])} bytes${flags.join('')}`;
      }),
    ];
  } finally {
    file.close();
  }
}
