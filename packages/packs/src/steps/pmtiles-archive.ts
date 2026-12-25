/**
 * A vector archive of a pack, written by GDAL's PMTiles driver from the layers of a GeoPackage
 * (M1 plan 3.4).
 *
 * @remarks
 * Owns: the options of the PMTiles driver.
 * Does not own: the layers and their zooms (`contours.ts`, `basemap.ts`, `blocks.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The driver drops features, silently and with status 0, from a tile that passes its limits of size
 * (500,000 bytes by default) or of features (200,000). Both limits are set out of reach, so a tile
 * holds what the layers hold; how large a tile may be is for `pack verify` to report.
 *
 * DETERMINISM: with one thread (`process-runner.ts`) the same GeoPackage gives the same bytes. Test:
 * `gdal-build.test.ts`.
 */
import { rmSync } from 'node:fs';
import { ok, type Result } from '@miltiadis/domain';
import type { GdalRunner } from '../gdal/runner.ts';
import type { PackError } from './validate.ts';

/** More bytes and more features than any tile has. */
const OUT_OF_REACH = '1000000000';

/** A vector archive of a pack. */
export interface VectorArchive {
  readonly path: string;
  /** The names of the layers in its tiles. */
  readonly vectorLayers: readonly string[];
}

/** What one archive holds. */
export interface ArchiveSpec {
  readonly path: string;
  readonly name: string;
  readonly zooms: { readonly min: number; readonly max: number };
  /** The layers of the GeoPackage, each with the zoom it starts at. */
  readonly layers: Readonly<Record<string, number>>;
}

/** Writes the archive of `spec` from the GeoPackage `source`. */
export async function writeArchive(
  runner: GdalRunner,
  source: string,
  spec: ArchiveSpec,
): Promise<Result<VectorArchive, PackError>> {
  const { path, name, zooms, layers } = spec;
  const conf = Object.fromEntries(
    Object.entries(layers).map(([layer, minzoom]) => [layer, { minzoom, maxzoom: zooms.max }]),
  );
  rmSync(path, { force: true });
  const options = [
    `NAME=${name}`,
    `MINZOOM=${String(zooms.min)}`,
    `MAXZOOM=${String(zooms.max)}`,
    `CONF=${JSON.stringify(conf)}`,
    `MAX_SIZE=${OUT_OF_REACH}`,
    `MAX_FEATURES=${OUT_OF_REACH}`,
  ];
  const run = await runner.run('ogr2ogr', [
    '-f',
    'PMTiles',
    path,
    source,
    ...options.flatMap((option) => ['-dsco', option]),
  ]);
  return run.ok ? ok({ path, vectorLayers: Object.keys(layers) }) : run;
}
