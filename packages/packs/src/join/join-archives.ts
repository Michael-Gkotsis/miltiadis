/**
 * The map tiles of several packs written as those of one (M16 plan T10).
 *
 * @remarks
 * Owns: `joinFeatures` and `joinPictures`: which tiles are copied, which are put together, and the archives.
 * Does not own: which pack has which ground (`tile-shares.ts`), cutting features (`@miltiadis/domain/tiles`),
 * laying photos (`picture-tiles.ts`), or the tiles of heights, which the build makes of the joined heights.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * INVARIANT: a tile that lies whole in one pack is that of its archive with the same content: a photo keeps its
 * bytes, and nothing is encoded twice.
 *
 * DETERMINISM: the same packs in the same order give the same bytes.
 */
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  ok,
  type PackLayer,
  type PackManifest,
  type Result,
  type UserError,
} from '@miltiadis/domain';
import { frameGround, joinVectorTiles, type VectorPart } from '@miltiadis/domain/tiles';
import { PMTiles, SharedPromiseCache } from 'pmtiles';
import { BOUNDARY_LAYER } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { NodeFileSource } from '../pmtiles/node-file-source.ts';
import { PmtilesWriter, type PmtilesOptions } from '../pmtiles/writer.ts';
import { RASTER_MIN_ZOOM } from '../raster/mercator.ts';
import type { PackFraming } from '../steps/frame.ts';
import type { ImageryFormat } from '../raster/tile-archive.ts';
import type { VectorArchive } from '../steps/pmtiles-archive.ts';
import { laidTogether, SHEET_TILES, type PicturePart } from './picture-tiles.ts';
import { tilesOf, type SharedTile } from './tile-shares.ts';

/** A pack whose tiles are joined. */
export interface TilePack {
  readonly folder: string;
  readonly manifest: Pick<PackManifest, 'frame' | 'layers'>;
}

/** An open archive of a pack; null for a pack without that layer. */
interface OpenArchive {
  readonly layer: PackLayer;
  readonly tiles: PMTiles;
  readonly close: () => Promise<void>;
}

async function opened(path: string, layer: PackLayer): Promise<OpenArchive> {
  const source = await NodeFileSource.open(path);
  return {
    layer,
    tiles: new PMTiles(source, new SharedPromiseCache()),
    close: () => source.close(),
  };
}

/** Runs `use` with the archives `key` of `packs`, in their order, and closes them. */
async function withArchives<T>(
  packs: readonly TilePack[],
  key: PackLayer['key'],
  use: (archives: readonly (OpenArchive | null)[]) => Promise<T>,
): Promise<T> {
  const archives: (OpenArchive | null)[] = [];
  try {
    for (const { folder, manifest } of packs) {
      const layer = manifest.layers.find((each) => each.key === key);
      archives.push(layer === undefined ? null : await opened(join(folder, layer.path), layer));
    }
    return await use(archives);
  } finally {
    for (const archive of archives) await archive?.close();
  }
}

/** The tile of `archive` that holds `at`, which may be a coarser one; null where it has none. */
async function read({ tiles, layer }: OpenArchive, [z, x, y]: SharedTile['at']) {
  if (z < layer.minZoom) return null;
  const depth = Math.max(0, z - layer.maxZoom);
  const times = 2 ** depth;
  const tile = await tiles.getZxy(z - depth, Math.floor(x / times), Math.floor(y / times));
  if (tile === undefined) return null;
  return {
    bytes: new Uint8Array(tile.data),
    depth,
    place: [x % times, y % times] as readonly [number, number],
  };
}

const placeOf = ({ extentE7 }: PackFraming) => ({
  bounds: extentE7,
  center: {
    lonE7: Math.round((extentE7.minLonE7 + extentE7.maxLonE7) / 2),
    latE7: Math.round((extentE7.minLatE7 + extentE7.maxLatE7) / 2),
    zoom: RASTER_MIN_ZOOM,
  },
});

/**
 * The first zoom that every one of `archives` has, `least` at least: for the base map and the photo, which cover
 * the whole of a pack. Packs of before begin at zoom 8: farther out, the sea of the others alone would make
 * theirs look like land.
 */
const firstZoom = (archives: readonly (OpenArchive | null)[], least: number): number =>
  Math.max(least, ...archives.map((archive) => archive?.layer.minZoom ?? least));

/** The outline of a pack is not that of the joined one. */
const NO_OUTLINE: ReadonlySet<string> = new Set([BOUNDARY_LAYER]);

/** An archive of features and its zooms. */
export interface FeatureKind {
  readonly key: 'basemap' | 'contours' | 'objects';
  readonly zooms: { readonly min: number; readonly max: number };
}

/**
 * Writes the features of `packs` into `path`, the first pack on top: roads, names and areas, contours, or
 * blocks.
 * `outline` is an archive with the outline of the joined pack alone, whose tiles are added; null for none.
 *
 * @returns The archive, or null when no pack has a feature here; then there is no file either.
 */
export async function joinFeatures(
  packs: readonly TilePack[],
  framing: PackFraming,
  { key, zooms }: FeatureKind,
  outline: string | null,
  path: string,
): Promise<VectorArchive | null> {
  const frames = packs.map(({ manifest }) => frameGround(manifest));
  return withArchives(packs, key, async (archives) => {
    const named = archives.flatMap((archive) => archive?.layer.vectorLayers ?? []);
    const own = outline === null ? [] : [BOUNDARY_LAYER];
    const names = [...new Set([...named, ...own])].sort();
    const outlineSource = outline === null ? null : await NodeFileSource.open(outline);
    const outlineTiles = outlineSource && new PMTiles(outlineSource, new SharedPromiseCache());
    const fields = new Map<string, unknown>();
    for (const tiles of [...archives.map((archive) => archive?.tiles), outlineTiles]) {
      if (!tiles) continue;
      const metadata = (await tiles.getMetadata()) as { vector_layers?: { id: string }[] };
      for (const layer of metadata.vector_layers ?? []) {
        if (!fields.has(layer.id)) fields.set(layer.id, layer);
      }
    }
    const options: PmtilesOptions = {
      tileType: 'mvt',
      tileCompression: 'gzip',
      ...placeOf(framing),
      metadata: {
        name: key,
        vector_layers: names.map((id) => fields.get(id) ?? { id, fields: {} }),
      },
    };
    const writer = new PmtilesWriter(path, options);
    let isAny = false;
    // Contours and blocks begin at their first tile, which on flat ground is that of the finest lines.
    const first = key === 'basemap' ? firstZoom(archives, zooms.min) : zooms.min;
    try {
      for (let z = first; z <= zooms.max; z += 1) {
        for (const { id, at, shares } of tilesOf(frames, framing.extentE7, z)) {
          const parts: VectorPart[] = [];
          for (const { index, areas } of shares) {
            const archive = archives[index];
            const tile = archive ? await read(archive, at) : null;
            if (tile !== null) parts.push({ ...tile, areas, without: NO_OUTLINE });
          }
          const line = await outlineTiles?.getZxy(...at);
          if (line !== undefined) {
            parts.push({
              bytes: new Uint8Array(line.data),
              depth: 0,
              place: [0, 0],
              areas: null,
            });
          }
          const joined = joinVectorTiles(parts);
          if (joined.length === 0) continue;
          isAny = true;
          writer.add(id, gzipSync(joined));
        }
      }
      if (!isAny) return null;
      await writer.finish();
    } finally {
      writer.abort();
      await outlineSource?.close();
    }
    return { path, vectorLayers: names };
  });
}

/** The photo of several packs as one archive. */
export interface JoinedPictures {
  readonly path: string;
  readonly format: ImageryFormat;
  readonly tileSizePx: number;
  readonly sourceCellMm: number | null;
}

/**
 * Writes the photos of `packs` into `path`, the first pack on top; null when none has one here. Where a pack
 * has no such fine photo as another, its deeper tiles are left out: the map enlarges the coarser ones.
 */
export async function joinPictures(
  packs: readonly TilePack[],
  framing: PackFraming,
  isExact: boolean,
  path: string,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<JoinedPictures | null, UserError>> {
  const frames = packs.map(({ manifest }) => frameGround(manifest));
  return withArchives(packs, 'imagery', async (archives) => {
    const layers = archives.flatMap((archive) => archive?.layer ?? []);
    const finest = layers.reduce<PackLayer | null>(
      (best, layer) => (best === null || layer.maxZoom > best.maxZoom ? layer : best),
      null,
    );
    const format = finest?.encoding;
    if (finest === null || (format !== 'webp' && format !== 'jpeg' && format !== 'png')) {
      return ok(null);
    }
    let count = 0;
    const options: PmtilesOptions = {
      tileType: format,
      tileCompression: 'none',
      ...placeOf(framing),
      metadata: { name: 'imagery' },
    };
    const writer = new PmtilesWriter(path, options);
    try {
      /** Tiles in order; those that are still to be laid together wait with those after them. */
      let waiting: { id: number; bytes: Uint8Array | null; parts: PicturePart[] }[] = [];
      let toLay = 0;
      const flush = async (): Promise<Result<null, UserError>> => {
        const mixed = waiting.filter(({ bytes }) => bytes === null);
        if (mixed.length > 0) {
          const laid = await laidTogether(
            mixed.map(({ parts }) => parts),
            { format, isExact },
            runner,
            workDir,
          );
          if (!laid.ok) return laid;
          mixed.forEach((tile, i) => {
            tile.bytes = laid.value[i] ?? null;
          });
        }
        for (const { id, bytes } of waiting) {
          if (bytes === null) continue;
          count += 1;
          writer.add(id, bytes);
        }
        waiting = [];
        toLay = 0;
        return ok(null);
      };
      const deepest = Math.max(...layers.map(({ maxZoom }) => maxZoom));
      for (let z = firstZoom(archives, RASTER_MIN_ZOOM); z <= deepest; z += 1) {
        for (const { id, at, shares } of tilesOf(frames, framing.extentE7, z)) {
          const isCoarser = (index: number): boolean =>
            (archives[index]?.layer.maxZoom ?? Infinity) < z;
          // The photo of one pack alone goes on in its coarser tiles.
          if (shares.every(({ index }) => archives[index] === null || isCoarser(index))) continue;
          const parts: PicturePart[] = [];
          let isWhole = shares[0]?.areas === null;
          for (const { index, areas } of shares) {
            const archive = archives[index];
            const tile = archive ? await read(archive, at) : null;
            if (tile === null) continue;
            parts.push({ ...tile, areas });
            isWhole &&= tile.depth === 0 && archive?.layer.encoding === format;
          }
          const [first] = parts;
          if (first === undefined) continue;
          waiting.push({ id, bytes: isWhole ? first.bytes : null, parts: isWhole ? [] : parts });
          if (!isWhole) toLay += 1;
          if (toLay === SHEET_TILES || waiting.length >= MOST_WAITING) {
            const flushed = await flush();
            if (!flushed.ok) return flushed;
          }
        }
      }
      const flushed = await flush();
      if (!flushed.ok) return flushed;
      if (count === 0) return ok(null);
      await writer.finish();
    } finally {
      writer.abort();
    }
    const cells = layers.flatMap(({ sourceCellMm }) => sourceCellMm ?? []);
    return ok({
      path,
      format,
      tileSizePx: finest.tileSizePx ?? 256,
      sourceCellMm: cells.length > 0 ? Math.min(...cells) : null,
    });
  });
}

/** Tiles that wait in memory for one that is laid together: some 100 MB of photo. */
const MOST_WAITING = 4096;
