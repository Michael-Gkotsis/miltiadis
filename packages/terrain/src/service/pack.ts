/**
 * An open pack: which grid files it has, how good each source is, and the reading of their indexes (M2 plan
 * 2.5, 3.5).
 *
 * @remarks
 * Owns: `PackDescriptor`, and the one of a manifest (`packDescriptorOf`); `openGrid`, which reads the head of
 * every file; the margin of each rank (`marginsOf`).
 * Does not own: reading and checking the manifest (`domain`); reading tiles
 * (`../cache/grid-file-source.ts`).
 * Runs in: terrain workers and the thread of the service, Node. No DOM, no Node imports.
 *
 * SECURITY: a pack is hostile until the reader accepts its files. Their frame must be the one that the
 * descriptor states, so no index can name a tile outside the page table.
 *
 * ASSUMPTION(TER-OBJECT-V1): an estimated height has no margin: a tile knows only its worst source, so one
 * house would make every line in it uncertain. For ranking its error counts as 0 where only objects use it.
 *
 * ASSUMPTION(TER-MARGIN-V2): a gap is marginal within half the stated vertical error of the worst source.
 */
import {
  err,
  frameHashOf,
  min,
  ok,
  type GridFrame,
  type PackManifest,
  type Result,
  type TerrainPatch,
} from '@miltiadis/domain';
import { divFloor } from '@miltiadis/domain/det-math';
import type { OpenGridFile } from '../cache/grid-file-source.ts';
import type { OpenGrid, PatchArea } from '../cache/tile-cache.ts';
import { GRID_HEADER_BYTES, LAYER_KINDS } from '../gridstore/format.ts';
import { parseGridHeader, parseGridIndex } from '../gridstore/reader.ts';
import { RANK_NOT_STATED } from '../kernels/ts/los.ts';
import type { ByteSource, TerrainError } from '../ports/byte-source.ts';

/** One grid file of a pack. */
export interface GridFileRef {
  /** The name by which the byte source knows it. */
  readonly file: string;
  /** Bytes of the whole file. */
  readonly bytes: number;
  /** Finest level that it has everywhere. */
  readonly nativeLevel: number;
  /** Position of its first source in `errorsMm`; 0 when left out. */
  readonly firstSource?: number;
  /** For a patch, the part that it covers; its level is `nativeLevel`. */
  readonly patch?: Omit<PatchArea, 'level'>;
}

/** What a worker needs to read a pack. It crosses threads, so it is plain data. */
export interface PackDescriptor {
  readonly frame: GridFrame;
  /** The grid files; those that lie over others come first. */
  readonly files: readonly GridFileRef[];
  /** Stated vertical error of each source, in millimetres, by its number in the files; null when not stated. */
  readonly errorsMm: readonly (number | null)[];
  /** Whether objects stand on its ground whose heights nobody measured (`TER-OBJECT-V1`); not when left out. */
  readonly hasEstimates?: boolean;
}

/**
 * The description of a pack from its manifest; undefined for one that only shows a map. `patches` are in
 * the order in which they were added: a later one lies over the earlier ones.
 */
export function packDescriptorOf(
  { analysisGrid, sources }: Pick<PackManifest, 'analysisGrid' | 'sources'>,
  patches: readonly TerrainPatch[] = [],
): PackDescriptor | undefined {
  if (analysisGrid === null) return undefined;
  const ofGround = new Set(
    analysisGrid.layers.flatMap(({ key, sourceIxs }) => (key === 'elevation' ? sourceIxs : [])),
  );
  const hasEstimates = analysisGrid.objects !== null;
  return {
    ...(hasEstimates ? { hasEstimates } : {}),
    frame: analysisGrid.frame,
    files: [
      ...patches
        .flatMap(({ patchId, layers, footprint }, i) =>
          layers.map(({ file, bytes, nativeLevel }) => ({
            file: `patches/${patchId}/${file}`,
            bytes,
            nativeLevel,
            firstSource: sources.length + i,
            patch: footprint,
          })),
        )
        .reverse(),
      ...analysisGrid.layers.map(({ file, bytes, nativeLevel }) => ({
        file: `grid/${file}`,
        bytes,
        nativeLevel,
      })),
    ],
    errorsMm: [
      ...sources.map(({ verticalErrorMm, isEstimate }, i) =>
        isEstimate && !ofGround.has(i) ? 0 : verticalErrorMm,
      ),
      ...patches.map(({ source }) => source.verticalErrorMm),
    ],
  };
}

/** The rank of each source: 0 for the smallest error, equal errors alike, 15 when none is stated. */
export function ranksOf(errorsMm: PackDescriptor['errorsMm']): number[] {
  const steps = [...new Set(errorsMm.filter((mm) => mm !== null))].sort((a, b) => a - b);
  // Beyond 15 different errors the worst share a rank, whose margin is that of the worst.
  return errorsMm.map((mm) =>
    mm === null ? RANK_NOT_STATED : min(steps.indexOf(mm), RANK_NOT_STATED - 1),
  );
}

/** For each rank, the margin within which a gap is uncertain, in millimetres. */
export function marginsOf(errorsMm: PackDescriptor['errorsMm']): number[] {
  const margins = new Array<number>(RANK_NOT_STATED + 1).fill(0);
  ranksOf(errorsMm).forEach((rank, i) => {
    const margin = divFloor(errorsMm[i] ?? 0, 2);
    if (margin > (margins[rank] ?? 0)) margins[rank] = margin;
  });
  return margins;
}

/** Reads the header and the index of every file. */
export async function openGrid(
  { files, frame, errorsMm }: PackDescriptor,
  bytes: ByteSource,
): Promise<Result<OpenGrid, TerrainError>> {
  const sourceRanks = ranksOf(errorsMm);
  const frameHash = frameHashOf(frame);
  const nativeLevels = LAYER_KINDS.map(() => 0);
  const open: OpenGridFile[] = [];
  const patches: PatchArea[] = [];
  for (const { file, bytes: fileBytes, nativeLevel, firstSource = 0, patch } of files) {
    const head = new Uint8Array(GRID_HEADER_BYTES);
    const read = await bytes.read(file, 0, head);
    if (!read.ok) return read;
    const header = parseGridHeader(head, fileBytes);
    if (!header.ok || frameHashOf(header.value.frame) !== frameHash) {
      return err({ code: 'terrain.grid' });
    }
    const rows = new Uint8Array(header.value.dataOffset - GRID_HEADER_BYTES);
    const listed = await bytes.read(file, GRID_HEADER_BYTES, rows);
    if (!listed.ok) return listed;
    const index = parseGridIndex(header.value, rows);
    if (!index.ok) return err({ code: 'terrain.grid' });
    open.push({
      file,
      header: header.value,
      index: index.value,
      sourceRanks: sourceRanks.slice(firstSource),
    });
    if (patch !== undefined) {
      patches.push({ ...patch, level: nativeLevel });
      continue;
    }
    const kind = LAYER_KINDS.findIndex(({ key }) => key === header.value.layer);
    nativeLevels[kind] = nativeLevel;
  }
  // A patch lies over the heights of its pack and is none by itself.
  const hasGround = open.some(
    ({ header }, i) => files[i]?.patch === undefined && header.layer === 'elevation',
  );
  return hasGround ? ok({ files: open, patches, nativeLevels }) : err({ code: 'terrain.no-grid' });
}
