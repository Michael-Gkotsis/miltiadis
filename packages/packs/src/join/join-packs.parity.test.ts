/**
 * Two packs joined into one, cell for cell and pixel for pixel those of its parts, with a real GDAL. Skipped, with a note, where no GDAL is installed.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { parseTerrainPatch, type PackManifest } from '@miltiadis/domain';
import { PMTiles } from 'pmtiles';
import { expect, onTestFinished, test } from 'vitest';
import { inspectFile, type InspectedFile } from '../from-files/inspect.ts';
import { makePack, sourceTextOf, type PackWishes } from '../from-files/make-pack.ts';
import { createProcessRunner } from '../gdal/process-runner.ts';
import { dumpGrid } from '../grid/read-layer.ts';
import { makePatch } from '../patch/make-patch.ts';
import { NodeFileSource } from '../pmtiles/node-file-source.ts';
import { tileRange } from '../raster/mercator.ts';
import { verifyPack } from '../verify.ts';
import { joinPacks, type JoinedPack } from './join-packs.ts';

/** The GDAL of `MILTIADIS_GDAL_BIN`, or else the pinned one of `ci/gdal.sh` when it is installed. */
function gdalBin(): string | undefined {
  const named = process.env['MILTIADIS_GDAL_BIN'];
  if (named !== undefined) return named;
  const script = resolve(import.meta.dirname, '../../../..', 'ci/gdal.sh');
  const pinned = spawnSync('bash', [script, 'bin'], { encoding: 'utf8' });
  return pinned.status === 0 ? pinned.stdout.trim() : undefined;
}

/** A raster of 2 m cells in UTM zone 34, as ENVI: `cols` by `rows` from the north-west corner. */
function writeUtm(
  path: string,
  [west, north, cols, rows]: readonly [number, number, number, number],
  bands: readonly (Uint8Array | Float32Array)[],
): string {
  const place = ['UTM', 1, 1, west, north, 2, 2, 34, 'North', 'WGS-84'].join(', ');
  const header = ['ENVI', `samples = ${String(cols)}`, `lines = ${String(rows)}`];
  header.push(`bands = ${String(bands.length)}`, 'interleave = bsq', 'byte order = 0');
  header.push(`data type = ${bands[0] instanceof Uint8Array ? '1' : '4'}`);
  header.push(`map info = {${place}}`, '');
  writeFileSync(path.replace(/bin$/, 'hdr'), header.join('\n'));
  writeFileSync(path, Buffer.concat(bands.map((band) => new Uint8Array(band.buffer))));
  return path;
}

/** The tiles of the photo of a pack in the box of `within`, by `z/x/y`, at the deepest zoom. */
async function photoTiles(folder: string, within: PackManifest): Promise<Map<string, Buffer>> {
  const source = await NodeFileSource.open(join(folder, 'imagery.pmtiles'));
  onTestFinished(() => source.close());
  const archive = new PMTiles(source);
  const { maxZoom: z } = await archive.getHeader();
  const { minX, maxX, minY, maxY } = tileRange(within.extentE7, z);
  const found = new Map<string, Buffer>();
  for (let x = minX; x <= maxX; x += 1) {
    for (let y = minY; y <= maxY; y += 1) {
      const tile = await archive.getZxy(z, x, y);
      if (tile !== undefined) found.set([z, x, y].join('/'), Buffer.from(tile.data));
    }
  }
  return found;
}

const DATUM = 'EPSG:5716';
/** Rough ground in whole centimetres, by the place of a cell. */
const heightCm = (east: number, north: number): number =>
  ((east * 31 + north * 17) % 4001) + 10_000;
/** What the ground of the eastern pack lies higher, so that every height says which pack it is of. */
const STEP_CM = 5000;

test(
  'packs of one zone join without a changed height or photo pixel, and what was added to them comes along',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'join-packs-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const runner = createProcessRunner({ binDir, env: process.env });
    const scratch = (name: string): string => {
      const made = join(folder, 'work', name);
      mkdirSync(made, { recursive: true });
      return made;
    };
    const inspected = async (raw: string): Promise<InspectedFile> => {
      const path = raw.replace(/bin$/, 'tif');
      // The system by its number, as files have it: that of ENVI is only like it, and the cells would be moved.
      const crs = ['-s_srs', 'EPSG:32634', '-t_srs', 'EPSG:32634'];
      const made = await runner.run('gdalwarp', ['-q', ...crs, raw, path]);
      if (!made.ok) throw made.error;
      return inspectFile(
        { path, shownName: basename(path) },
        runner,
        scratch(`inspect-${basename(raw)}`),
      );
    };

    /** Ground and photo of 3 by 1.6 km; the pack is the part of them in `box`. */
    const [fromEast, fromNorth, cols, rows] = [759_000, 4_211_400, 1500, 800] as const;
    const pack = async (name: string, box: PackWishes['box'], step: number) => {
      const ground = Float32Array.from({ length: cols * rows }, (_, i) => {
        const [x, y] = [i % cols, Math.floor(i / cols)];
        return (heightCm(fromEast + x * 2, fromNorth - (y + 1) * 2) + step) / 100;
      });
      const colours = [3, 5, 7].map((times) =>
        Uint8Array.from({ length: cols * rows }, (_, i) => ((i * times) >> 3) + step),
      );
      const place = [fromEast, fromNorth, cols, rows] as const;
      const files = [
        await inspected(writeUtm(join(folder, `${name}-ground.bin`), place, [ground])),
        await inspected(writeUtm(join(folder, `${name}-photo.bin`), place, colours)),
      ];
      const outDir = join(folder, `${name}.tpack`);
      const built = await makePack(
        {
          name,
          box,
          quality: 'exact',
          verticalDatum: DATUM,
          verticalErrorMm: step === 0 ? 100 : 300,
          verticalErrorBasis: 'declared-by-user',
          builtOn: step === 0 ? '2026-12-25' : '2026-12-24',
          files: files.map((file) => ({ file, source: sourceTextOf(file) })),
        },
        { runner, workDir: scratch(name), outDir },
      );
      if (!built.ok) throw built.error;
      return { folder: outDir, manifest: built.value.manifest, patches: [] };
    };
    const [left, right] = await Promise.all([
      pack('left', [23.963, 37.998, 23.972, 38.005], 0),
      pack('right', [23.973, 37.998, 23.982, 38.005], STEP_CM),
    ]);

    // Better heights that were added to the eastern pack: 100 m square, all at 77 m.
    const flat = new Float32Array(50 * 50).fill(77);
    const hill = await inspected(
      writeUtm(join(folder, 'hill.bin'), [761_500, 4_210_300, 50, 50], [flat]),
    );
    if (hill.kind !== 'heights') throw new Error('no heights');
    const patchDir = join(folder, 'patches', 'p0001');
    const patch = await makePatch(
      right.folder,
      {
        patchId: 'p0001',
        name: 'Hill',
        source: sourceTextOf(hill),
        acquiredOn: null,
        verticalDatum: DATUM,
        verticalErrorMm: 200,
        verticalErrorBasis: 'declared-by-user',
        files: [hill],
      },
      { runner, workDir: scratch('patch'), outDir: patchDir },
    );
    if (!patch.ok) throw patch.error;

    const outDir = join(folder, 'joined.tpack');
    const patched: JoinedPack = { ...right, patches: [{ folder: patchDir, patch: patch.value }] };
    const joined = await joinPacks(
      {
        name: 'Joined',
        box: [23.965, 37.999, 23.98, 38.004],
        builtOn: '2026-12-25',
        packs: [patched, left],
      },
      { runner, workDir: scratch('join'), outDir },
    );
    if (!joined.ok) throw joined.error;
    const { manifest } = joined.value;
    expect((await verifyPack(outDir)).problems).toEqual([]);
    expect(manifest.quality).toBe('exact');
    expect(manifest.joinedFrom.map(({ name }) => name)).toEqual(['left', 'right']);
    // Nothing was changed, so the error is the larger of the two and no more.
    expect(manifest.analysisGrid?.layers[0]?.verticalErrorMm).toBe(300);

    // The later pack counts where both have ground.
    const [own, edgeM] = [
      manifest.frame,
      left.manifest.frame.originEastingM + left.manifest.frame.widthM,
    ];
    const wrong: string[] = [];
    const seen = new Set<number>();
    const cellsX = own.widthM / 2;
    for (let tile = 0; tile * 512 < cellsX; tile += 1) {
      const lines = await dumpGrid(join(outDir, 'grid', 'elevation.tgs'), `1/${String(tile)}/0`);
      lines.forEach((line, fromTop) => {
        const y = own.originNorthingM + (511 - fromTop) * 2;
        line.split(' ').forEach((cm, col) => {
          if (cm === '-') return;
          const x = own.originEastingM + (tile * 512 + col) * 2;
          const step = x < edgeM ? 0 : STEP_CM;
          seen.add(step);
          if (Number(cm) !== heightCm(x, y) + step) wrong.push(`${String(x)} ${String(y)} ${cm}`);
        });
      });
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect([...seen]).toEqual([0, STEP_CM]);

    // A photo tile that lies in one pack keeps its bytes; at the border every pixel is that of one of the two.
    const [ours, west, east] = [
      await photoTiles(outDir, manifest),
      await photoTiles(left.folder, manifest),
      await photoTiles(right.folder, manifest),
    ];
    const pixels = async (bytes: Buffer | undefined): Promise<Uint32Array> => {
      if (bytes === undefined) return new Uint32Array(256 * 256);
      const [from, to] = [join(folder, 'tile.webp'), join(folder, 'tile.bin')];
      writeFileSync(from, bytes);
      const made = await runner.run('gdal', [
        ...[
          'raster',
          'pipeline',
          '--quiet',
          '!',
          'read',
          from,
          '!',
          'select',
          '--band',
          '1,2,3,mask',
        ],
        ...['!', 'write', '--overwrite', '--of', 'ENVI', '--co', 'INTERLEAVE=BIP', to],
      ]);
      if (!made.ok) throw made.error;
      return new Uint32Array(new Uint8Array(readFileSync(to)).buffer);
    };
    let [copied, mixed] = [0, 0];
    for (const [at, bytes] of ours) {
      if ([west, east].some((tiles) => tiles.get(at)?.equals(bytes))) {
        copied += 1;
        continue;
      }
      const [made, a, b] = [
        await pixels(bytes),
        await pixels(west.get(at)),
        await pixels(east.get(at)),
      ];
      // Beyond the frames of both packs nothing is drawn.
      const drawn = [...made.keys()].filter((i) => (made[i] ?? 0) >>> 24 !== 0);
      expect(drawn.filter((i) => made[i] !== a[i] && made[i] !== b[i])).toEqual([]);
      const isOfBoth = drawn.some((i) => made[i] !== a[i]) && drawn.some((i) => made[i] !== b[i]);
      if (isOfBoth && drawn.length === made.length) mixed += 1;
    }
    expect(copied).toBeGreaterThan(3);
    expect(mixed).toBeGreaterThan(0);

    const brought = join(outDir, 'patches', 'p0001');
    const read = parseTerrainPatch(readFileSync(join(brought, 'patch.json')));
    if (!read.ok) throw read.error;
    expect(read.value.source.verticalErrorMm).toBe(200);
    const level = String(read.value.layers[0]?.nativeLevel);
    const heights = (await dumpGrid(join(brought, 'elevation.tgs')))
      .filter((line) => line.startsWith(`value ${level}/`))
      .map((line) => line.split(/[:,]/)[1]?.trim());
    expect(new Set(heights)).toEqual(new Set(['7700 to 7700']));
  },
);
